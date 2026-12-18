import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
} from "@/db/schema";

export interface AmzSkuPnlRow {
  sku: string;
  asin: string | null;
  productName: string;
  fulfilmentType: string;
  unitsSold: number;
  unitsReturned: number;
  returnRatePct: number;
  grossSales: number;
  refunds: number;
  netSales: number;
  avgSellingPrice: number;
  settlement: number;
  referralFee: number;
  closingFee: number;
  shippingFee: number;
  fbaFee: number;
  gstOnFees: number;
  tcs: number;
  tds: number;
  claims: number;
  reimbursements: number;
  storageFee: number;
  outputGst: number;
  adsCost: number;
  cogs: number | null;
  landedCostPerUnit: number | null;
  netPnl: number | null;
  netPnlPerUnit: number | null;
  marginPct: number | null;
  breakEvenPrice: number | null;
  sellingGstPct: number;
  hasCost: boolean;
  buyBoxPct: number;
  unitSessionPct: number;
  sessions: number;
}

export interface AmzStuckItem {
  type: "stuck_in_transit" | "unreturned_refund";
  orderId: string;
  sku: string;
  date: string | null;
  amount: number;
  daysPending: number;
  note: string;
}

function collectMonth(set: Set<string>, d: string | null | undefined) {
  if (!d) return;
  const m = d.slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
}

export async function computeAmazonPnl(accountId: string, month?: string) {
  const db = getDb();
  const [orders, lines, returns, ads, costs, ledger] = await Promise.all([
    db.select().from(amzOrders).where(eq(amzOrders.accountId, accountId)),
    db.select().from(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
    db.select().from(amzReturns).where(eq(amzReturns.accountId, accountId)),
    db.select().from(amzAds).where(eq(amzAds.accountId, accountId)),
    db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId)),
    db.select().from(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, accountId)),
  ]);

  const monthSet = new Set<string>();
  for (const o of orders) collectMonth(monthSet, o.orderDate);
  for (const l of lines) {
    collectMonth(monthSet, l.postedDate);
    collectMonth(monthSet, l.depositDate);
  }
  for (const r of returns) collectMonth(monthSet, r.returnDate);
  for (const a of ads) collectMonth(monthSet, a.reportDate);
  const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const inMonth = (d: string | null | undefined) => {
    if (!month || month === "all") return true;
    return (d ?? "").startsWith(month);
  };

  const filteredOrders = orders.filter((o) => inMonth(o.orderDate));
  const orderIdSet = new Set(filteredOrders.map((o) => o.orderId));
  const filteredLines = lines.filter((l) =>
    month && month !== "all" ? (l.orderId ? orderIdSet.has(l.orderId) : inMonth(l.postedDate ?? l.depositDate)) : true
  );
  const filteredAds = ads.filter((a) => inMonth(a.reportDate));

  // Cost lookup (prefer dated rows)
  const costMap = new Map<string, (typeof costs)[number][]>();
  for (const c of costs) {
    const k = c.sku.toLowerCase().trim();
    const arr = costMap.get(k) ?? [];
    arr.push(c);
    costMap.set(k, arr);
  }
  const pickCost = (sku: string, date?: string | null) => {
    const arr = costMap.get(sku.toLowerCase().trim());
    if (!arr || arr.length === 0) return undefined;
    const d = (date ?? "").slice(0, 10);
    if (d && arr.some((x) => x.validFrom || x.validTo)) {
      const inRange = (x: (typeof arr)[number]) => (!x.validFrom || x.validFrom <= d) && (!x.validTo || d <= x.validTo);
      return arr.find((x) => (x.validFrom || x.validTo) && inRange(x)) ?? arr.find((x) => !x.validFrom && !x.validTo) ?? arr[0];
    }
    return arr[0];
  };

  // Ledger lookup
  const ledgerMap = new Map<string, (typeof ledger)[number]>();
  for (const l of ledger) ledgerMap.set(l.sku.toLowerCase().trim(), l);

  // Ads by SKU
  const adsBySku = new Map<string, number>();
  let totalAds = 0;
  let unattributedAds = 0;
  for (const a of filteredAds) {
    totalAds += a.adSpend;
    if (a.sku) {
      const k = a.sku.toLowerCase().trim();
      adsBySku.set(k, (adsBySku.get(k) ?? 0) + a.adSpend);
    } else {
      unattributedAds += a.adSpend;
    }
  }

  // Group settlement lines by SKU & collect unmapped
  const skuMap = new Map<string, AmzSkuPnlRow>();
  const unmappedMap = new Map<string, { amountType: string; amountDescription: string; count: number; totalAmount: number }>();
  let totalStorageFee = 0;

  const ensureSku = (sku: string): AmzSkuPnlRow => {
    const k = sku.toLowerCase().trim();
    let row = skuMap.get(k);
    if (!row) {
      const c = pickCost(sku);
      const lg = ledgerMap.get(k);
      row = {
        sku,
        asin: c?.asin ?? lg?.asin ?? null,
        productName: c?.productName ?? sku,
        fulfilmentType: c?.fulfilmentType ?? "FBA",
        unitsSold: 0,
        unitsReturned: 0,
        returnRatePct: 0,
        grossSales: 0,
        refunds: 0,
        netSales: 0,
        avgSellingPrice: 0,
        settlement: 0,
        referralFee: 0,
        closingFee: 0,
        shippingFee: 0,
        fbaFee: 0,
        gstOnFees: 0,
        tcs: 0,
        tds: 0,
        claims: 0,
        reimbursements: 0,
        storageFee: lg?.storageFeeEst ?? 0,
        outputGst: 0,
        adsCost: 0,
        cogs: null,
        landedCostPerUnit: null,
        netPnl: null,
        netPnlPerUnit: null,
        marginPct: null,
        breakEvenPrice: null,
        sellingGstPct: c?.sellingGstPct ?? 18,
        hasCost: Boolean(c && c.productCost > 0),
        buyBoxPct: lg?.buyBoxPct ?? 0,
        unitSessionPct: lg?.unitSessionPct ?? 0,
        sessions: lg?.sessions ?? 0,
      };
      skuMap.set(k, row);
    }
    return row;
  };

  // Seed SKUs from cost sheet / ledger so extension overlay knows about SKUs even before orders arrive
  for (const c of costs) {
    ensureSku(c.sku);
  }

  for (const o of filteredOrders) {
    const row = ensureSku(o.sku);
    if (!row.asin && o.asin) row.asin = o.asin;
    if (o.status.toLowerCase().includes("cancel")) continue;
    row.unitsSold += o.quantity;
  }

  for (const r of returns) {
    if (!inMonth(r.returnDate)) continue;
    const row = ensureSku(r.sku);
    row.unitsReturned += r.quantity;
  }

  for (const l of filteredLines) {
    if (l.bucket === "unmapped") {
      const uk = `${l.amountType}|${l.amountDescription}`;
      const prev = unmappedMap.get(uk) ?? { amountType: l.amountType, amountDescription: l.amountDescription, count: 0, totalAmount: 0 };
      prev.count++;
      prev.totalAmount += l.amount;
      unmappedMap.set(uk, prev);
    }
    if (l.bucket === "storage_fee" && !l.sku) {
      totalStorageFee += Math.abs(l.amount);
      continue;
    }
    const skuKey = l.sku || "UNATTRIBUTED";
    const row = ensureSku(skuKey);
    row.settlement += l.amount;
    if (l.bucket === "principal") row.grossSales += l.amount;
    else if (l.bucket === "refund_principal") row.refunds += Math.abs(l.amount);
    else if (l.bucket === "referral_fee") row.referralFee += Math.abs(l.amount);
    else if (l.bucket === "closing_fee") row.closingFee += Math.abs(l.amount);
    else if (l.bucket === "shipping_fee") row.shippingFee += Math.abs(l.amount);
    else if (l.bucket === "fba_fee") row.fbaFee += Math.abs(l.amount);
    else if (l.bucket === "gst_on_fees") row.gstOnFees += Math.abs(l.amount);
    else if (l.bucket === "tcs") row.tcs += Math.abs(l.amount);
    else if (l.bucket === "tds") row.tds += Math.abs(l.amount);
    else if (l.bucket === "claim") row.claims += Math.abs(l.amount);
    else if (l.bucket === "reimbursement") row.reimbursements += l.amount;
    else if (l.bucket === "storage_fee") row.storageFee += Math.abs(l.amount);
  }

  const allRows = Array.from(skuMap.values());
  const totalNetSalesAll = allRows.reduce((s, r) => s + (r.grossSales - r.refunds), 0);

  for (const row of allRows) {
    row.netSales = row.grossSales - row.refunds;
    const keptUnits = Math.max(0, row.unitsSold - row.unitsReturned);
    row.returnRatePct = row.unitsSold > 0 ? (row.unitsReturned / row.unitsSold) * 100 : 0;
    row.avgSellingPrice = keptUnits > 0 && row.netSales > 0
      ? row.netSales / keptUnits
      : row.unitsSold > 0 && row.grossSales > 0
        ? row.grossSales / row.unitsSold
        : 0;

    const c = pickCost(row.sku);
    const g = (c?.sellingGstPct ?? 18) / 100;
    row.sellingGstPct = c?.sellingGstPct ?? 18;
    row.outputGst = row.netSales > 0 ? (row.netSales * g) / (1 + g) : 0;

    const k = row.sku.toLowerCase().trim();
    const share = totalNetSalesAll > 0 ? Math.max(0, row.netSales) / totalNetSalesAll : 0;
    row.adsCost = (adsBySku.get(k) ?? 0) + unattributedAds * share;
    if (totalStorageFee > 0) row.storageFee += totalStorageFee * share;

    if (c && c.productCost > 0) {
      const prodEx = c.isCostWithGst ? c.productCost / (1 + (c.purchaseGstPct || 18) / 100) : c.productCost;
      const pkgEx = c.isCostWithGst ? c.packagingCost / (1 + (c.packagingGstPct || 18) / 100) : c.packagingCost;
      const landed = prodEx + pkgEx + c.freightIn + c.labourCost + c.otherCost;
      row.landedCostPerUnit = landed;
      row.hasCost = true;

      const returnLoss = row.unitsReturned * ((prodEx * (c.returnLossPct || 0)) / 100 + (c.rtoPackagingLoss || 0));
      row.cogs = keptUnits * landed + returnLoss;
      row.netPnl = row.settlement + row.tcs + row.tds + row.gstOnFees - row.outputGst - row.adsCost - row.cogs;
      row.netPnlPerUnit = keptUnits > 0 ? row.netPnl / keptUnits : null;

      const taxableSales = row.netSales - row.outputGst;
      row.marginPct = taxableSales > 0 ? (row.netPnl / taxableSales) * 100 : null;

      // Break-even selling price incl. GST per kept unit:
      // Net revenue ex GST at price P = P / (1 + g)
      // Variable referral rate rf = referralFee / grossSales (default 0.08 if no sales yet)
      // Fixed per-unit costs = fixedFeesPerUnit + adsPerUnit + landed + returnDragPerKeptUnit
      const denomUnits = Math.max(1, keptUnits || row.unitsSold || 1);
      const rfRate = row.grossSales > 0 ? Math.min(0.45, Math.max(0, row.referralFee / row.grossSales)) : 0.08;
      const fixedFeesPerUnit = (row.closingFee + row.shippingFee + row.fbaFee) / denomUnits;
      const adsPerUnit = row.adsCost / denomUnits;
      const retLossPerUnit = keptUnits > 0 ? returnLoss / keptUnits : 0;
      const fixedCostExGst = landed + fixedFeesPerUnit + adsPerUnit + retLossPerUnit;
      const slope = 1 / (1 + g) - rfRate;
      row.breakEvenPrice = slope > 0.05 ? Math.ceil(fixedCostExGst / slope) : null;
    } else {
      row.cogs = null;
      row.netPnl = null;
      row.netPnlPerUnit = null;
      row.marginPct = null;
      row.breakEvenPrice = null;
    }
  }

  // Stuck parcels & unreturned refunds
  const settledOrderIds = new Set(lines.filter((l) => l.orderId).map((l) => l.orderId!));
  const returnedOrderIds = new Set(returns.map((r) => r.orderId));
  const nowMs = Date.now();
  const stuckItems: AmzStuckItem[] = [];

  for (const o of filteredOrders) {
    if (o.status.toLowerCase() === "shipped" && !settledOrderIds.has(o.orderId) && !returnedOrderIds.has(o.orderId)) {
      const dMs = o.orderDate ? Date.parse(o.orderDate) : nowMs;
      const days = Math.max(0, Math.floor((nowMs - dMs) / 86400000));
      if (days >= 15) {
        stuckItems.push({
          type: "stuck_in_transit",
          orderId: o.orderId,
          sku: o.sku,
          date: o.orderDate,
          amount: o.itemPrice,
          daysPending: days,
          note: "Shipped >15 days ago with no settlement or return",
        });
      }
    }
  }

  for (const l of filteredLines) {
    if (l.bucket === "refund_principal" && l.orderId && !returnedOrderIds.has(l.orderId)) {
      const dMs = l.postedDate ? Date.parse(l.postedDate) : nowMs;
      const days = Math.max(0, Math.floor((nowMs - dMs) / 86400000));
      if (days >= 30) {
        stuckItems.push({
          type: "unreturned_refund",
          orderId: l.orderId,
          sku: l.sku ?? "UNKNOWN",
          date: l.postedDate,
          amount: Math.abs(l.amount),
          daysPending: days,
          note: "Refunded >30 days ago; unit not in Returns report",
        });
      }
    }
  }

  const summary = {
    grossSales: allRows.reduce((s, r) => s + r.grossSales, 0),
    refunds: allRows.reduce((s, r) => s + r.refunds, 0),
    netSales: totalNetSalesAll,
    settlement: allRows.reduce((s, r) => s + r.settlement, 0),
    totalAds,
    cogs: allRows.reduce((s, r) => s + (r.cogs ?? 0), 0),
    netPnl: allRows.reduce((s, r) => s + (r.netPnl ?? 0), 0),
    unmappedCount: Array.from(unmappedMap.values()).reduce((s, u) => s + u.count, 0),
    unmappedTotal: Array.from(unmappedMap.values()).reduce((s, u) => s + u.totalAmount, 0),
    stuckCount: stuckItems.length,
    stuckValue: stuckItems.reduce((s, i) => s + i.amount, 0),
  };

  return {
    summary,
    availableMonths,
    rows: allRows.sort((a, b) => b.netSales - a.netSales),
    unmapped: Array.from(unmappedMap.values()),
    stuckItems,
    ledger,
  };
}
