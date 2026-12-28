import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzInventoryLedger,
} from "@/db/schema";
import { computeAmazonPnl } from "./pnl-engine";

export type AmzAdVerdict = "scale" | "optimize" | "stop" | "monitor";

export interface AmzAdThresholds {
  maxReturnPct: number;
  minProfitMarginPct: number;
  zeroSalesSpend: number;
}

export async function computeAmazonAdsDeepDive(
  accountId: string,
  month?: string,
  thresholdsInput?: Partial<AmzAdThresholds>
) {
  const thresholds: AmzAdThresholds = {
    maxReturnPct: thresholdsInput?.maxReturnPct ?? 20,
    minProfitMarginPct: thresholdsInput?.minProfitMarginPct ?? 5,
    zeroSalesSpend: thresholdsInput?.zeroSalesSpend ?? 500,
  };

  const db = getDb();
  const [adRows, lines, pnl] = await Promise.all([
    db.select().from(amzAds).where(eq(amzAds.accountId, accountId)),
    db.select().from(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
    computeAmazonPnl(accountId, month),
  ]);

  const monthSet = new Set<string>(pnl.availableMonths);
  for (const r of adRows) {
    const m = (r.reportDate ?? "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) monthSet.add(m);
  }
  const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const inMonth = (d: string | null | undefined) => {
    if (!month || month === "all") return true;
    return (d ?? "").startsWith(month);
  };

  const filteredAds = adRows.filter((r) => inMonth(r.reportDate));
  const filteredLines = lines.filter((l) => inMonth(l.postedDate ?? l.depositDate));

  // Advertising charges deducted directly inside Settlement V2 (vs Credit Card billed)
  let settlementAdsDeducted = 0;
  for (const l of filteredLines) {
    const desc = (l.amountDescription ?? "").toLowerCase();
    const at = (l.amountType ?? "").toLowerCase();
    if (desc.includes("advertising") || at.includes("advertising") || desc.includes("sponsored")) {
      settlementAdsDeducted += Math.abs(l.amount);
    }
  }

  const pnlBySku = new Map(pnl.rows.map((r) => [r.sku.toLowerCase().trim(), r]));

  const bySku = new Map<
    string,
    {
      sku: string;
      campaigns: Set<string>;
      impressions: number;
      clicks: number;
      orders: number;
      adSpend: number;
      adSales: number;
    }
  >();

  const byCampaign = new Map<
    string,
    {
      campaignName: string;
      skus: Set<string>;
      impressions: number;
      clicks: number;
      orders: number;
      adSpend: number;
      adSales: number;
    }
  >();

  let totalSpend = 0;
  let totalSales = 0;
  let totalImpressions = 0;
  let totalClicks = 0;
  let totalOrders = 0;

  for (const r of filteredAds) {
    totalSpend += r.adSpend;
    totalSales += r.adSales;
    totalImpressions += r.impressions;
    totalClicks += r.clicks;
    totalOrders += r.orders;

    const skuKey = (r.sku || "UNATTRIBUTED").trim();
    const sEntry = bySku.get(skuKey.toLowerCase()) ?? {
      sku: skuKey,
      campaigns: new Set<string>(),
      impressions: 0,
      clicks: 0,
      orders: 0,
      adSpend: 0,
      adSales: 0,
    };
    if (r.campaignName) sEntry.campaigns.add(r.campaignName);
    sEntry.impressions += r.impressions;
    sEntry.clicks += r.clicks;
    sEntry.orders += r.orders;
    sEntry.adSpend += r.adSpend;
    sEntry.adSales += r.adSales;
    bySku.set(skuKey.toLowerCase(), sEntry);

    const campKey = (r.campaignName || "Unnamed Campaign").trim();
    const cEntry = byCampaign.get(campKey.toLowerCase()) ?? {
      campaignName: campKey,
      skus: new Set<string>(),
      impressions: 0,
      clicks: 0,
      orders: 0,
      adSpend: 0,
      adSales: 0,
    };
    if (r.sku) cEntry.skus.add(r.sku);
    cEntry.impressions += r.impressions;
    cEntry.clicks += r.clicks;
    cEntry.orders += r.orders;
    cEntry.adSpend += r.adSpend;
    cEntry.adSales += r.adSales;
    byCampaign.set(campKey.toLowerCase(), cEntry);
  }

  const verdictCounts = { scale: 0, optimize: 0, stop: 0, monitor: 0 };

  const skuAds = Array.from(bySku.values())
    .map((s) => {
      const pRow = pnlBySku.get(s.sku.toLowerCase().trim());
      const ctr = s.impressions > 0 ? (s.clicks / s.impressions) * 100 : 0;
      const cvr = s.clicks > 0 ? (s.orders / s.clicks) * 100 : 0;
      const cpc = s.clicks > 0 ? s.adSpend / s.clicks : 0;
      const roas = s.adSpend > 0 ? s.adSales / s.adSpend : 0;
      const acos = s.adSales > 0 ? (s.adSpend / s.adSales) * 100 : null;
      const skuNetSales = pRow?.netSales ?? 0;
      const tacos = skuNetSales > 0 ? (s.adSpend / skuNetSales) * 100 : 0;
      const returnRatePct = pRow?.returnRatePct ?? 0;
      const marginPct = pRow?.marginPct ?? null;
      const trueNetAfterAds = pRow?.netPnl ?? null;

      let verdict: AmzAdVerdict = "monitor";
      let verdictLabel = "Monitor";
      let reason = "Need more data / cost sheet to classify.";

      if (s.adSales <= 0 && s.adSpend >= thresholds.zeroSalesSpend) {
        verdict = "stop";
        verdictLabel = "Stop / Pause";
        reason = `Spent ₹${Math.round(s.adSpend)} with ₹0 Ad Sales`;
      } else if (returnRatePct > thresholds.maxReturnPct && s.adSpend > 0) {
        verdict = "stop";
        verdictLabel = "Stop / High Returns";
        reason = `Return rate ${returnRatePct.toFixed(1)}% exceeds ${thresholds.maxReturnPct}%`;
      } else if (trueNetAfterAds !== null && trueNetAfterAds < 0) {
        verdict = "stop";
        verdictLabel = "Stop / Loss-Making";
        reason = `Net loss ₹${Math.round(trueNetAfterAds)} after ads & COGS`;
      } else if (marginPct !== null && marginPct >= thresholds.minProfitMarginPct && roas >= 3) {
        verdict = "scale";
        verdictLabel = "Continue / Scale";
        reason = `Healthy ${marginPct.toFixed(1)}% net margin & ${roas.toFixed(2)}x ROAS`;
      } else if (s.adSpend > 0 && (roas < 2.5 || (marginPct !== null && marginPct < thresholds.minProfitMarginPct))) {
        verdict = "optimize";
        verdictLabel = "Optimize / Lower Bids";
        reason = `ROAS ${roas.toFixed(2)}x or margin tight`;
      }

      verdictCounts[verdict]++;

      return {
        sku: s.sku,
        asin: pRow?.asin ?? null,
        productName: pRow?.productName ?? s.sku,
        hasCost: pRow?.hasCost ?? false,
        campaignCount: s.campaigns.size,
        impressions: s.impressions,
        clicks: s.clicks,
        ctr: Number(ctr.toFixed(2)),
        cvr: Number(cvr.toFixed(2)),
        cpc: Number(cpc.toFixed(2)),
        orders: s.orders,
        adSpend: Number(s.adSpend.toFixed(2)),
        adSales: Number(s.adSales.toFixed(2)),
        acos: acos !== null ? Number(acos.toFixed(1)) : null,
        tacos: Number(tacos.toFixed(1)),
        roas: Number(roas.toFixed(2)),
        skuNetSales: Number(skuNetSales.toFixed(2)),
        returnRatePct: Number(returnRatePct.toFixed(1)),
        marginPct: marginPct !== null ? Number(marginPct.toFixed(1)) : null,
        trueNetAfterAds: trueNetAfterAds !== null ? Number(trueNetAfterAds.toFixed(2)) : null,
        verdict,
        verdictLabel,
        reason,
      };
    })
    .sort((a, b) => b.adSpend - a.adSpend);

  const campaignAds = Array.from(byCampaign.values())
    .map((c) => {
      const ctr = c.impressions > 0 ? (c.clicks / c.impressions) * 100 : 0;
      const cvr = c.clicks > 0 ? (c.orders / c.clicks) * 100 : 0;
      const roas = c.adSpend > 0 ? c.adSales / c.adSpend : 0;
      const acos = c.adSales > 0 ? (c.adSpend / c.adSales) * 100 : null;
      let linkedProfit = 0;
      let hasCost = false;
      for (const sk of c.skus) {
        const p = pnlBySku.get(sk.toLowerCase().trim());
        if (p?.netPnl !== null && p?.netPnl !== undefined) {
          linkedProfit += p.netPnl;
          hasCost = true;
        }
      }

      let verdict: AmzAdVerdict = "monitor";
      let verdictLabel = "Monitor";
      if (c.adSales <= 0 && c.adSpend >= thresholds.zeroSalesSpend) {
        verdict = "stop";
        verdictLabel = "Stop / Zero Sales";
      } else if (roas >= 3 && (!hasCost || linkedProfit > 0)) {
        verdict = "scale";
        verdictLabel = "Scale";
      } else if (roas < 2) {
        verdict = "optimize";
        verdictLabel = "Optimize Bids";
      }

      return {
        campaignName: c.campaignName,
        skuCount: c.skus.size,
        impressions: c.impressions,
        clicks: c.clicks,
        ctr: Number(ctr.toFixed(2)),
        cvr: Number(cvr.toFixed(2)),
        orders: c.orders,
        adSpend: Number(c.adSpend.toFixed(2)),
        adSales: Number(c.adSales.toFixed(2)),
        acos: acos !== null ? Number(acos.toFixed(1)) : null,
        roas: Number(roas.toFixed(2)),
        linkedProfit: Number(linkedProfit.toFixed(2)),
        verdict,
        verdictLabel,
      };
    })
    .sort((a, b) => b.adSpend - a.adSpend);

  const zeroSalesWaste = skuAds
    .filter((s) => s.adSales <= 0 && s.adSpend > 0)
    .reduce((sum, s) => sum + s.adSpend, 0);

  return {
    ok: true,
    month: month || "all",
    availableMonths,
    thresholds,
    verdictCounts,
    reconciliation: {
      reportAdSpend: Number(totalSpend.toFixed(2)),
      settlementAdsDeducted: Number(settlementAdsDeducted.toFixed(2)),
      billingMode:
        settlementAdsDeducted > 0
          ? "Mixed / Settlement Deducted"
          : totalSpend > 0
            ? "Credit Card / Separate Invoice"
            : "No Ads Synced",
      zeroSalesWaste: Number(zeroSalesWaste.toFixed(2)),
    },
    summary: {
      totalSpend: Number(totalSpend.toFixed(2)),
      totalSales: Number(totalSales.toFixed(2)),
      totalImpressions,
      totalClicks,
      totalOrders,
      ctr: totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
      cvr: totalClicks > 0 ? Number(((totalOrders / totalClicks) * 100).toFixed(2)) : 0,
      acos: totalSales > 0 ? Number(((totalSpend / totalSales) * 100).toFixed(1)) : 0,
      tacos: pnl.summary.netSales > 0 ? Number(((totalSpend / pnl.summary.netSales) * 100).toFixed(1)) : 0,
      roas: totalSpend > 0 ? Number((totalSales / totalSpend).toFixed(2)) : 0,
    },
    skuAds,
    campaignAds,
  };
}

export async function computeAmazonActionRequired(accountId: string) {
  const db = getDb();
  const [orders, lines, returns, ledger] = await Promise.all([
    db.select().from(amzOrders).where(eq(amzOrders.accountId, accountId)),
    db.select().from(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
    db.select().from(amzReturns).where(eq(amzReturns.accountId, accountId)),
    db.select().from(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, accountId)),
  ]);

  const settledOrderIds = new Set(lines.filter((l) => l.orderId).map((l) => l.orderId!));
  const returnedOrderIds = new Set(returns.map((r) => r.orderId));
  const nowMs = Date.now();

  const highPriorityOverdue: {
    orderId: string;
    orderDate: string | null;
    sku: string;
    status: string;
    daysOverdue: number;
    expectedGross: number;
  }[] = [];

  const mediumPriorityOverdue: typeof highPriorityOverdue = [];

  const stateMap = new Map<string, { state: string; total: number; returned: number; cancelled: number }>();

  for (const o of orders) {
    const st = (o.state || "Unknown").trim() || "Unknown";
    const sRec = stateMap.get(st.toLowerCase()) ?? { state: st, total: 0, returned: 0, cancelled: 0 };
    if (o.status.toLowerCase().includes("cancel")) sRec.cancelled += o.quantity;
    else sRec.total += o.quantity;
    stateMap.set(st.toLowerCase(), sRec);

    if (
      !o.status.toLowerCase().includes("cancel") &&
      !settledOrderIds.has(o.orderId) &&
      !returnedOrderIds.has(o.orderId)
    ) {
      const dMs = o.orderDate ? Date.parse(o.orderDate) : nowMs;
      const days = Math.max(0, Math.floor((nowMs - dMs) / 86400000));
      const item = {
        orderId: o.orderId,
        orderDate: o.orderDate,
        sku: o.sku,
        status: o.status,
        daysOverdue: days,
        expectedGross: o.itemPrice * o.quantity,
      };
      if (days >= 15) highPriorityOverdue.push(item);
      else if (days >= 7) mediumPriorityOverdue.push(item);
    }
  }

  // Attribute returns to order state where available
  const orderStateById = new Map(orders.map((o) => [o.orderId, (o.state || "Unknown").trim() || "Unknown"]));
  for (const r of returns) {
    const st = orderStateById.get(r.orderId);
    if (st) {
      const rec = stateMap.get(st.toLowerCase());
      if (rec) rec.returned += r.quantity;
    }
  }

  const unreturnedRefunds: {
    orderId: string;
    sku: string;
    refundDate: string | null;
    daysPending: number;
    refundAmount: number;
    note: string;
  }[] = [];

  for (const l of lines) {
    if (l.bucket === "refund_principal" && l.orderId && !returnedOrderIds.has(l.orderId)) {
      const dMs = l.postedDate ? Date.parse(l.postedDate) : nowMs;
      const days = Math.max(0, Math.floor((nowMs - dMs) / 86400000));
      if (days >= 30) {
        unreturnedRefunds.push({
          orderId: l.orderId,
          sku: l.sku ?? "UNKNOWN",
          refundDate: l.postedDate,
          daysPending: days,
          refundAmount: Math.abs(l.amount),
          note: "Eligible for SAFE-T / FBA Unreturned Refund Claim",
        });
      }
    }
  }

  // FBA Warehouse Damaged / Unfulfillable vs Reimbursed gaps
  const fbaReimbursementGaps = ledger
    .filter((l) => l.warehouseDamagedQty + l.unfulfillableQty > l.reimbursedQty)
    .map((l) => ({
      sku: l.sku,
      asin: l.asin,
      fnsku: l.fnsku,
      warehouseDamagedQty: l.warehouseDamagedQty,
      unfulfillableQty: l.unfulfillableQty,
      reimbursedQty: l.reimbursedQty,
      unclaimedUnits: Math.max(0, l.warehouseDamagedQty + l.unfulfillableQty - l.reimbursedQty),
      reimbursedAmount: l.reimbursedAmount,
    }));

  // Shipping / FBA fee anomalies (>35% above SKU median fee per order)
  const shipByOrderSku = new Map<string, { orderId: string; sku: string; fee: number }>();
  const feesBySku = new Map<string, number[]>();
  for (const l of lines) {
    if ((l.bucket === "shipping_fee" || l.bucket === "fba_fee") && l.orderId && l.sku) {
      const k = `${l.orderId}|${l.sku.toLowerCase()}`;
      const prev = shipByOrderSku.get(k) ?? { orderId: l.orderId, sku: l.sku, fee: 0 };
      prev.fee += Math.abs(l.amount);
      shipByOrderSku.set(k, prev);
    }
  }
  for (const v of shipByOrderSku.values()) {
    const arr = feesBySku.get(v.sku.toLowerCase()) ?? [];
    arr.push(v.fee);
    feesBySku.set(v.sku.toLowerCase(), arr);
  }
  const medianBySku = new Map<string, number>();
  for (const [k, arr] of feesBySku.entries()) {
    if (arr.length < 3) continue;
    arr.sort((a, b) => a - b);
    medianBySku.set(k, arr[Math.floor(arr.length / 2)]);
  }
  const feeAnomalies: { orderId: string; sku: string; expectedMedian: number; chargedFee: number; excessFee: number }[] = [];
  for (const v of shipByOrderSku.values()) {
    const med = medianBySku.get(v.sku.toLowerCase());
    if (med && med > 0 && v.fee > med * 1.35 && v.fee - med >= 20) {
      feeAnomalies.push({
        orderId: v.orderId,
        sku: v.sku,
        expectedMedian: Number(med.toFixed(2)),
        chargedFee: Number(v.fee.toFixed(2)),
        excessFee: Number((v.fee - med).toFixed(2)),
      });
    }
  }

  const stateRtoList = Array.from(stateMap.values())
    .map((s) => ({
      ...s,
      returnRatePct: s.total > 0 ? Number(((s.returned / s.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.returned - a.returned || b.total - a.total);

  return {
    hasData: orders.length > 0 || lines.length > 0 || ledger.length > 0,
    counts: {
      highOverdue: highPriorityOverdue.length,
      mediumOverdue: mediumPriorityOverdue.length,
      unreturnedRefunds: unreturnedRefunds.length,
      fbaClaimUnits: fbaReimbursementGaps.reduce((s, x) => s + x.unclaimedUnits, 0),
      feeAnomalies: feeAnomalies.length,
    },
    highPriorityOverdue: highPriorityOverdue.sort((a, b) => b.daysOverdue - a.daysOverdue),
    mediumPriorityOverdue: mediumPriorityOverdue.sort((a, b) => b.daysOverdue - a.daysOverdue),
    unreturnedRefunds: unreturnedRefunds.sort((a, b) => b.daysPending - a.daysPending),
    fbaReimbursementGaps,
    feeAnomalies: feeAnomalies.sort((a, b) => b.excessFee - a.excessFee),
    stateRtoList,
    ledger,
  };
}
