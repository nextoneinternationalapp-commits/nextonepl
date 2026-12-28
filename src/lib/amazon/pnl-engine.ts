import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  amzOrders,
  amzSettlementLines,
  amzReturns,
  amzAds,
  amzSkuCosts,
  amzInventoryLedger,
  amzUploadBatches,
} from "@/db/schema";

export interface AmzOrderDrilldownItem {
  orderId: string;
  orderDate: string | null;
  postedDate: string | null;
  status: string;
  quantity: number;
  grossSales: number;
  refunds: number;
  netSales: number;
  fees: number;
  settlement: number;
}

export interface AmzSkuPnlRow {
  sku: string;
  asin: string | null;
  productName: string;
  fulfilmentType: string;
  unitsSold: number;
  unitsReturned: number;
  unitsCancelled: number;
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
  ordersList: AmzOrderDrilldownItem[];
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

export interface AmzProfitStatus {
  level: "verified" | "partial" | "pending";
  label: string;
  reasons: string[];
}

export interface AmzDataDiagnostics {
  hasData: boolean;
  dateMode: "order" | "settlement";
  totalActiveOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  totalSkus: number;
  costedSkus: number;
  missingCostSkus: number;
  costCoveragePct: number;
  uncostedNetSales: number;
  uncostedSettlement: number;
  uncostedProfitBeforeCogs: number;
  verifiedNetProfit: number;
  isProfitIncomplete: boolean;
  unmappedCount: number;
  unmappedTotal: number;
  missingSettlementData: boolean;
  missingOrdersData: boolean;
  missingAdsData: boolean;
  settlementExceedsNetSales: boolean;
  profitAccuracyNotes: string[];
}

export interface AmzSettlementReconRow {
  settlementId: string;
  depositDate: string | null;
  rowCount: number;
  principal: number;
  refunds: number;
  feesAndGst: number;
  taxesTcsTds: number;
  otherAndReimbursements: number;
  totalAmount: number;
  unmappedCount: number;
}

export interface AmzCohortSkuRow {
  sku: string;
  asin: string | null;
  productName: string;
  fulfilmentType: string;
  totalOrders: number;
  unitsSold: number;
  unitsReturned: number;
  unitsCancelled: number;
  netSales: number;
  settlement: number;
  feesTotal: number;
  adsCost: number;
  cogs: number | null;
  netPnl: number | null;
}

export interface AmzCohortMonthRow {
  month: string;
  totalOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  pendingExpectedGross: number;
  paidSameMonth: number;
  paidPlus1: number;
  paidPlus2Plus: number;
  unitsSold: number;
  unitsReturned: number;
  unitsCancelled: number;
  grossSales: number;
  refunds: number;
  netSales: number;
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
  cogs: number;
  netPnl: number;
  marginPct: number;
  uncostedSkus: number;
  skuRows: AmzCohortSkuRow[];
}

function collectMonth(set: Set<string>, d: string | null | undefined) {
  if (!d) return;
  const m = d.slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
}

function monthDiff(fromYm: string, toYm: string): number {
  const [fy, fm] = fromYm.split("-").map(Number);
  const [ty, tm] = toYm.split("-").map(Number);
  if (!fy || !fm || !ty || !tm) return 0;
  return (ty - fy) * 12 + (tm - fm);
}

export function buildCostPicker(costs: (typeof amzSkuCosts.$inferSelect)[]) {
  const costMap = new Map<string, (typeof amzSkuCosts.$inferSelect)[]>();
  for (const c of costs) {
    const k = c.sku.toLowerCase().trim();
    const arr = costMap.get(k) ?? [];
    arr.push(c);
    costMap.set(k, arr);
  }
  return (sku: string, date?: string | null) => {
    const arr = costMap.get(sku.toLowerCase().trim());
    if (!arr || arr.length === 0) return undefined;
    const d = (date ?? "").slice(0, 10);
    if (d && arr.some((x) => x.validFrom || x.validTo)) {
      const inRange = (x: (typeof arr)[number]) =>
        (!x.validFrom || x.validFrom <= d) && (!x.validTo || d <= x.validTo);
      return (
        arr.find((x) => (x.validFrom || x.validTo) && inRange(x)) ??
        arr.find((x) => !x.validFrom && !x.validTo) ??
        arr[0]
      );
    }
    return arr[0];
  };
}

export function computeLandedExGst(c: typeof amzSkuCosts.$inferSelect) {
  const prodEx = c.isCostWithGst
    ? c.productCost / (1 + (c.purchaseGstPct || 18) / 100)
    : c.productCost;
  const pkgEx = c.isCostWithGst
    ? c.packagingCost / (1 + (c.packagingGstPct || 18) / 100)
    : c.packagingCost;
  return {
    prodEx,
    pkgEx,
    landed: prodEx + pkgEx + c.freightIn + c.labourCost + c.otherCost,
  };
}

export async function computeAmazonPnl(
  accountId: string,
  month?: string,
  opts?: { dateMode?: "order" | "settlement"; hideUncosted?: boolean }
) {
  const dateMode = opts?.dateMode ?? "order";
  const db = getDb();
  const [orders, lines, returns, ads, costs, ledger, batches] = await Promise.all([
    db.select().from(amzOrders).where(eq(amzOrders.accountId, accountId)),
    db.select().from(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
    db.select().from(amzReturns).where(eq(amzReturns.accountId, accountId)),
    db.select().from(amzAds).where(eq(amzAds.accountId, accountId)),
    db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId)),
    db.select().from(amzInventoryLedger).where(eq(amzInventoryLedger.accountId, accountId)),
    db.select().from(amzUploadBatches).where(eq(amzUploadBatches.accountId, accountId)),
  ]);

  const monthSet = new Set<string>();
  const allOrderDateMap = new Map<string, string>();
  for (const o of orders) {
    collectMonth(monthSet, o.orderDate);
    if (o.orderId && o.orderDate && !allOrderDateMap.has(o.orderId)) {
      allOrderDateMap.set(o.orderId, o.orderDate);
    }
  }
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

  // Map orderId -> earliest settlement payout month + deposit total
  const orderPayoutMonthMap = new Map<string, string>();
  const orderSettledAmtMap = new Map<string, number>();
  for (const l of lines) {
    if (!l.orderId) continue;
    orderSettledAmtMap.set(l.orderId, (orderSettledAmtMap.get(l.orderId) ?? 0) + l.amount);
    const payDate = l.depositDate ?? l.postedDate ?? "";
    if (/^\d{4}-\d{2}/.test(payDate) && !orderPayoutMonthMap.has(l.orderId)) {
      orderPayoutMonthMap.set(l.orderId, payDate.slice(0, 7));
    }
  }

  const filteredOrders = orders.filter((o) => {
    if (!month || month === "all") return true;
    if (dateMode === "settlement") {
      const pYm = orderPayoutMonthMap.get(o.orderId);
      return pYm ? pYm === month : false;
    }
    return inMonth(o.orderDate);
  });

  const filteredLines = lines.filter((l) => {
    if (!month || month === "all") return true;
    if (dateMode === "settlement") {
      return inMonth(l.depositDate ?? l.postedDate);
    }
    if (l.orderId && allOrderDateMap.has(l.orderId)) {
      return inMonth(allOrderDateMap.get(l.orderId));
    }
    return inMonth(l.postedDate ?? l.depositDate);
  });

  const filteredReturns = returns.filter((r) => {
    if (!month || month === "all") return true;
    if (dateMode === "order" && r.orderId && allOrderDateMap.has(r.orderId)) {
      return inMonth(allOrderDateMap.get(r.orderId));
    }
    return inMonth(r.returnDate);
  });
  const filteredAds = ads.filter((a) => inMonth(a.reportDate));

  const pickCost = buildCostPicker(costs);
  const refDate = month && month !== "all" ? `${month}-15` : null;

  const ledgerMap = new Map<string, (typeof ledger)[number]>();
  for (const l of ledger) ledgerMap.set(l.sku.toLowerCase().trim(), l);

  const adsBySku = new Map<string, number>();
  let totalAds = 0;
  let totalAdSales = 0;
  let unattributedAds = 0;
  for (const a of filteredAds) {
    totalAds += a.adSpend;
    totalAdSales += a.adSales;
    if (a.sku) {
      const k = a.sku.toLowerCase().trim();
      adsBySku.set(k, (adsBySku.get(k) ?? 0) + a.adSpend);
    } else {
      unattributedAds += a.adSpend;
    }
  }

  const skuMap = new Map<string, AmzSkuPnlRow>();
  const unmappedMap = new Map<
    string,
    { amountType: string; amountDescription: string; count: number; totalAmount: number }
  >();
  const reconMap = new Map<string, AmzSettlementReconRow>();
  const orderDrillMap = new Map<string, Map<string, AmzOrderDrilldownItem>>();

  let totalStorageFee = 0;
  let unattributedStorage = 0;
  let unattributedOther = 0;

  const formula = {
    principal: 0,
    refunds: 0,
    referralFee: 0,
    closingFee: 0,
    shippingFee: 0,
    fbaFee: 0,
    gstOnFees: 0,
    tcs: 0,
    tds: 0,
    claims: 0,
    reimbursements: 0,
    storageFee: 0,
    other: 0,
    totalSettlement: 0,
  };

  const ensureSku = (sku: string): AmzSkuPnlRow => {
    const k = sku.toLowerCase().trim();
    let row = skuMap.get(k);
    if (!row) {
      const c = pickCost(sku, refDate);
      const lg = ledgerMap.get(k);
      row = {
        sku,
        asin: c?.asin ?? lg?.asin ?? null,
        productName: c?.productName ?? sku,
        fulfilmentType: c?.fulfilmentType ?? "FBA",
        unitsSold: 0,
        unitsReturned: 0,
        unitsCancelled: 0,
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
        ordersList: [],
      };
      skuMap.set(k, row);
    }
    return row;
  };

  const ensureDrillOrder = (sku: string, orderId: string, init?: Partial<AmzOrderDrilldownItem>) => {
    const sk = sku.toLowerCase().trim();
    let oMap = orderDrillMap.get(sk);
    if (!oMap) {
      oMap = new Map();
      orderDrillMap.set(sk, oMap);
    }
    let item = oMap.get(orderId);
    if (!item) {
      item = {
        orderId,
        orderDate: init?.orderDate ?? null,
        postedDate: init?.postedDate ?? null,
        status: init?.status ?? "Settled",
        quantity: init?.quantity ?? 0,
        grossSales: 0,
        refunds: 0,
        netSales: 0,
        fees: 0,
        settlement: 0,
      };
      oMap.set(orderId, item);
    }
    return item;
  };

  for (const c of costs) ensureSku(c.sku);

  for (const o of filteredOrders) {
    const row = ensureSku(o.sku);
    if (!row.asin && o.asin) row.asin = o.asin;
    const isCancelled = o.status.toLowerCase().includes("cancel");
    if (isCancelled) {
      row.unitsCancelled += o.quantity;
    } else {
      row.unitsSold += o.quantity;
    }
    ensureDrillOrder(o.sku, o.orderId, {
      orderDate: o.orderDate,
      status: o.status,
      quantity: o.quantity,
    });
  }

  for (const r of filteredReturns) {
    const row = ensureSku(r.sku);
    row.unitsReturned += r.quantity;
  }

  const settlementUnitsBySku = new Map<string, number>();

  for (const l of filteredLines) {
    formula.totalSettlement += l.amount;
    if (l.bucket === "principal") formula.principal += l.amount;
    else if (l.bucket === "refund_principal") formula.refunds += l.amount;
    else if (l.bucket === "referral_fee") formula.referralFee += l.amount;
    else if (l.bucket === "closing_fee") formula.closingFee += l.amount;
    else if (l.bucket === "shipping_fee") formula.shippingFee += l.amount;
    else if (l.bucket === "fba_fee") formula.fbaFee += l.amount;
    else if (l.bucket === "gst_on_fees") formula.gstOnFees += l.amount;
    else if (l.bucket === "tcs") formula.tcs += l.amount;
    else if (l.bucket === "tds") formula.tds += l.amount;
    else if (l.bucket === "claim") formula.claims += l.amount;
    else if (l.bucket === "reimbursement") formula.reimbursements += l.amount;
    else if (l.bucket === "storage_fee") formula.storageFee += l.amount;
    else formula.other += l.amount;

    const sid = l.settlementId || "UNKNOWN";
    const recon = reconMap.get(sid) ?? {
      settlementId: sid,
      depositDate: l.depositDate,
      rowCount: 0,
      principal: 0,
      refunds: 0,
      feesAndGst: 0,
      taxesTcsTds: 0,
      otherAndReimbursements: 0,
      totalAmount: 0,
      unmappedCount: 0,
    };
    if (!recon.depositDate && l.depositDate) recon.depositDate = l.depositDate;
    recon.rowCount++;
    recon.totalAmount += l.amount;
    if (l.bucket === "principal") recon.principal += l.amount;
    else if (l.bucket === "refund_principal") recon.refunds += l.amount;
    else if (["referral_fee", "closing_fee", "shipping_fee", "fba_fee", "gst_on_fees"].includes(l.bucket)) {
      recon.feesAndGst += l.amount;
    } else if (l.bucket === "tcs" || l.bucket === "tds") {
      recon.taxesTcsTds += l.amount;
    } else {
      recon.otherAndReimbursements += l.amount;
    }
    if (l.bucket === "unmapped") recon.unmappedCount++;
    reconMap.set(sid, recon);

    if (l.bucket === "unmapped") {
      const uk = `${l.amountType}|${l.amountDescription}`;
      const prev = unmappedMap.get(uk) ?? {
        amountType: l.amountType,
        amountDescription: l.amountDescription,
        count: 0,
        totalAmount: 0,
      };
      prev.count++;
      prev.totalAmount += l.amount;
      unmappedMap.set(uk, prev);
    }

    if (l.bucket === "storage_fee" && !l.sku) {
      totalStorageFee += Math.abs(l.amount);
      unattributedStorage += l.amount;
      continue;
    }
    if (!l.sku && !l.orderId && l.bucket === "other") {
      unattributedOther += l.amount;
      continue;
    }

    const skuKey = l.sku || "UNATTRIBUTED";
    const row = ensureSku(skuKey);
    row.settlement += l.amount;
    if (l.bucket === "principal") {
      row.grossSales += l.amount;
      if (l.quantity > 0) {
        const sk = skuKey.toLowerCase().trim();
        settlementUnitsBySku.set(sk, (settlementUnitsBySku.get(sk) ?? 0) + l.quantity);
      }
    } else if (l.bucket === "refund_principal") row.refunds += Math.abs(l.amount);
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

    if (l.orderId) {
      const dItem = ensureDrillOrder(skuKey, l.orderId, {
        orderDate: allOrderDateMap.get(l.orderId) ?? null,
        postedDate: l.postedDate ?? l.depositDate,
      });
      if (!dItem.postedDate) dItem.postedDate = l.postedDate ?? l.depositDate;
      dItem.settlement += l.amount;
      if (l.bucket === "principal") {
        dItem.grossSales += l.amount;
        if (dItem.quantity === 0 && l.quantity > 0) dItem.quantity = l.quantity;
      } else if (l.bucket === "refund_principal") {
        dItem.refunds += Math.abs(l.amount);
      } else if (["referral_fee", "closing_fee", "shipping_fee", "fba_fee", "gst_on_fees"].includes(l.bucket)) {
        dItem.fees += Math.abs(l.amount);
      }
      dItem.netSales = dItem.grossSales - dItem.refunds;
    }
  }

  for (const [sk, u] of settlementUnitsBySku.entries()) {
    const row = skuMap.get(sk);
    if (row && row.unitsSold === 0) row.unitsSold = u;
  }

  const allRows = Array.from(skuMap.values());
  const totalNetSalesAll = allRows.reduce((s, r) => s + (r.grossSales - r.refunds), 0);

  let costedSkus = 0;
  let uncostedSkus = 0;
  let uncostedNetSales = 0;
  let uncostedSettlement = 0;
  let uncostedProfitBeforeCogs = 0;

  for (const row of allRows) {
    row.netSales = row.grossSales - row.refunds;
    const keptUnits = Math.max(0, row.unitsSold - row.unitsReturned);
    row.returnRatePct = row.unitsSold > 0 ? (row.unitsReturned / row.unitsSold) * 100 : 0;
    row.avgSellingPrice =
      keptUnits > 0 && row.netSales > 0
        ? row.netSales / keptUnits
        : row.unitsSold > 0 && row.grossSales > 0
          ? row.grossSales / row.unitsSold
          : 0;

    const k = row.sku.toLowerCase().trim();
    const oMap = orderDrillMap.get(k);
    if (oMap) {
      row.ordersList = Array.from(oMap.values())
        .sort((a, b) => (b.orderDate ?? b.postedDate ?? "").localeCompare(a.orderDate ?? a.postedDate ?? ""))
        .slice(0, 150);
    }

    const c = pickCost(row.sku, refDate);
    const g = (c?.sellingGstPct ?? 18) / 100;
    row.sellingGstPct = c?.sellingGstPct ?? 18;
    row.outputGst = row.netSales > 0 ? (row.netSales * g) / (1 + g) : 0;

    const share = totalNetSalesAll > 0 ? Math.max(0, row.netSales) / totalNetSalesAll : 0;
    row.adsCost = (adsBySku.get(k) ?? 0) + unattributedAds * share;
    if (totalStorageFee > 0) row.storageFee += totalStorageFee * share;

    const storageAndOtherAdj = (unattributedStorage + unattributedOther) * share;

    if (c && c.productCost > 0) {
      costedSkus++;
      const { prodEx, landed } = computeLandedExGst(c);
      row.landedCostPerUnit = landed;
      row.hasCost = true;

      const returnLoss =
        row.unitsReturned * ((prodEx * (c.returnLossPct || 0)) / 100 + (c.rtoPackagingLoss || 0));
      row.cogs = keptUnits * landed + returnLoss;
      row.netPnl =
        row.settlement + storageAndOtherAdj + row.tcs + row.tds + row.gstOnFees - row.outputGst - row.adsCost - row.cogs;
      row.netPnlPerUnit = keptUnits > 0 ? row.netPnl / keptUnits : null;

      const taxableSales = row.netSales - row.outputGst;
      row.marginPct = taxableSales > 0 ? (row.netPnl / taxableSales) * 100 : null;

      const denomUnits = Math.max(1, keptUnits || row.unitsSold || 1);
      const rfRate = row.grossSales > 0 ? Math.min(0.45, Math.max(0, row.referralFee / row.grossSales)) : 0.08;
      const fixedFeesPerUnit = (row.closingFee + row.shippingFee + row.fbaFee) / denomUnits;
      const adsPerUnit = row.adsCost / denomUnits;
      const retLossPerUnit = keptUnits > 0 ? returnLoss / keptUnits : 0;
      const fixedCostExGst = landed + fixedFeesPerUnit + adsPerUnit + retLossPerUnit;
      const slope = 1 / (1 + g) - rfRate;
      row.breakEvenPrice = slope > 0.05 ? Math.ceil(fixedCostExGst / slope) : null;
    } else {
      if (row.unitsSold > 0 || row.netSales > 0 || row.settlement !== 0) {
        uncostedSkus++;
        uncostedNetSales += row.netSales;
        uncostedSettlement += row.settlement;
        uncostedProfitBeforeCogs +=
          row.settlement + storageAndOtherAdj + row.tcs + row.tds + row.gstOnFees - row.outputGst - row.adsCost;
      }
      row.cogs = null;
      row.netPnl = null;
      row.netPnlPerUnit = null;
      row.marginPct = null;
      row.breakEvenPrice = null;
    }
  }

  // Cohort maturity for current filter
  const activeOrders = filteredOrders.filter((o) => !o.status.toLowerCase().includes("cancel"));
  const uniqueActiveOrderIds = new Set(activeOrders.map((o) => o.orderId));
  let settledOrders = 0;
  let pendingExpectedGross = 0;
  const payoutBuckets = new Map<string, { count: number; amount: number }>();

  for (const oid of uniqueActiveOrderIds) {
    const pYm = orderPayoutMonthMap.get(oid);
    if (pYm) {
      settledOrders++;
      const prev = payoutBuckets.get(pYm) ?? { count: 0, amount: 0 };
      prev.count++;
      prev.amount += orderSettledAmtMap.get(oid) ?? 0;
      payoutBuckets.set(pYm, prev);
    } else {
      const ordSum = activeOrders
        .filter((o) => o.orderId === oid)
        .reduce((s, o) => s + o.itemPrice * o.quantity, 0);
      pendingExpectedGross += ordSum;
    }
  }
  const totalActiveOrders = uniqueActiveOrderIds.size;
  const pendingOrders = Math.max(0, totalActiveOrders - settledOrders);
  const settledPct = totalActiveOrders > 0 ? (settledOrders / totalActiveOrders) * 100 : lines.length > 0 ? 100 : 0;

  const cohortMaturity = {
    totalActiveOrders,
    settledOrders,
    pendingOrders,
    settledPct,
    pendingExpectedGross,
    payoutByMonth: Array.from(payoutBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([m, v]) => ({ month: m, count: v.count, amount: v.amount })),
  };

  // Trend chart (by date/month from settlement lines)
  const trendMap = new Map<string, { netSales: number; settlement: number }>();
  for (const l of filteredLines) {
    const d = (l.postedDate ?? l.depositDate ?? "").slice(0, month && month !== "all" ? 10 : 7);
    if (!d) continue;
    const prev = trendMap.get(d) ?? { netSales: 0, settlement: 0 };
    if (l.bucket === "principal") prev.netSales += l.amount;
    else if (l.bucket === "refund_principal") prev.netSales += l.amount; // negative
    prev.settlement += l.amount;
    trendMap.set(d, prev);
  }
  const trendData = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, v]) => ({
      month: label,
      netSales: Math.round(v.netSales),
      netProfit: Math.round(v.settlement),
    }));

  // Stuck parcels & unreturned refunds
  const settledOrderIds = new Set(lines.filter((l) => l.orderId).map((l) => l.orderId!));
  const returnedOrderIds = new Set(returns.map((r) => r.orderId));
  const nowMs = Date.now();
  const stuckItems: AmzStuckItem[] = [];

  for (const o of filteredOrders) {
    if (
      o.status.toLowerCase() === "shipped" &&
      !settledOrderIds.has(o.orderId) &&
      !returnedOrderIds.has(o.orderId)
    ) {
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

  const totalFees = allRows.reduce(
    (s, r) => s + r.referralFee + r.closingFee + r.shippingFee + r.fbaFee,
    0
  );
  const totalGstOnFees = allRows.reduce((s, r) => s + r.gstOnFees, 0);
  const totalTcsTds = allRows.reduce((s, r) => s + r.tcs + r.tds, 0);
  const totalOutputGst = allRows.reduce((s, r) => s + r.outputGst, 0);
  const totalUnitsSold = allRows.reduce((s, r) => s + r.unitsSold, 0);
  const totalUnitsReturned = allRows.reduce((s, r) => s + r.unitsReturned, 0);
  const totalUnitsCancelled = allRows.reduce((s, r) => s + r.unitsCancelled, 0);
  const verifiedNetPnl = allRows.reduce((s, r) => s + (r.netPnl ?? 0), 0);
  const taxableTotal = totalNetSalesAll - totalOutputGst;
  const unmappedCount = Array.from(unmappedMap.values()).reduce((s, u) => s + u.count, 0);
  const unmappedTotal = Array.from(unmappedMap.values()).reduce((s, u) => s + u.totalAmount, 0);

  const totalTrackedSkus = costedSkus + uncostedSkus;
  const costCoveragePct = totalTrackedSkus > 0 ? (costedSkus / totalTrackedSkus) * 100 : 0;

  // Profit Status ("TRUE OR NOT" verification)
  const profitReasons: string[] = [];
  if (lines.length === 0) profitReasons.push("No Settlement V2 / Date Range reports synced yet.");
  if (orders.length === 0) profitReasons.push("All Orders report not synced yet (order cohort timing & pending payouts incomplete).");
  if (uncostedSkus > 0) profitReasons.push(`${uncostedSkus} active SKU(s) missing Product Cost in Cost Sheet.`);
  if (unmappedCount > 0) profitReasons.push(`${unmappedCount} unmapped settlement row(s) (${Math.round(unmappedTotal)} INR) need bucket audit.`);
  if (pendingOrders > 0) profitReasons.push(`${pendingOrders} active order(s) still awaiting Amazon settlement.`);
  if (ads.length === 0) profitReasons.push("Sponsored Products Ads report not synced yet (ads cost = ₹0).");

  const hasData = orders.length > 0 || lines.length > 0 || ads.length > 0 || costs.length > 0;
  const profitStatus: AmzProfitStatus =
    lines.length === 0
      ? { level: "pending", label: "Awaiting Settlement Data", reasons: profitReasons }
      : uncostedSkus > 0 || unmappedCount > 0
        ? { level: "partial", label: "Partial (Missing Costs / Unmapped)", reasons: profitReasons }
        : pendingOrders > 0
          ? { level: "pending", label: "Pending Settlement", reasons: profitReasons }
          : { level: "verified", label: "Verified (100% True & Reconciled)", reasons: profitReasons };

  const dataDiagnostics: AmzDataDiagnostics = {
    hasData,
    dateMode,
    totalActiveOrders,
    settledOrders,
    pendingOrders,
    settledPct,
    totalSkus: totalTrackedSkus,
    costedSkus,
    missingCostSkus: uncostedSkus,
    costCoveragePct,
    uncostedNetSales,
    uncostedSettlement,
    uncostedProfitBeforeCogs,
    verifiedNetProfit: verifiedNetPnl,
    isProfitIncomplete: uncostedSkus > 0 || unmappedCount > 0,
    unmappedCount,
    unmappedTotal,
    missingSettlementData: lines.length === 0,
    missingOrdersData: orders.length === 0,
    missingAdsData: ads.length === 0,
    settlementExceedsNetSales: formula.totalSettlement > totalNetSalesAll + 100,
    profitAccuracyNotes: profitReasons,
  };

  // Sync checklist per report type for extension UI
  const syncedTypes = new Set(batches.map((b) => b.uploadType));
  const syncChecklist = {
    catalog: syncedTypes.has("catalog_sync") || costs.length > 0 || ledger.length > 0,
    settlement: syncedTypes.has("settlement") || lines.length > 0,
    orders: syncedTypes.has("orders") || orders.length > 0,
    returns: syncedTypes.has("returns") || returns.length > 0,
    ads: syncedTypes.has("ads") || ads.length > 0,
  };

  const displayRows = opts?.hideUncosted ? allRows.filter((r) => r.hasCost) : allRows;

  const summary = {
    grossSales: allRows.reduce((s, r) => s + r.grossSales, 0),
    refunds: allRows.reduce((s, r) => s + r.refunds, 0),
    netSales: totalNetSalesAll,
    settlement: formula.totalSettlement,
    totalFees,
    totalGstOnFees,
    totalTcsTds,
    totalOutputGst,
    totalAds,
    totalAdSales,
    adsRoas: totalAds > 0 ? totalAdSales / totalAds : 0,
    adsAcos: totalAdSales > 0 ? (totalAds / totalAdSales) * 100 : 0,
    cogs: allRows.reduce((s, r) => s + (r.cogs ?? 0), 0),
    netPnl: verifiedNetPnl,
    marginPct: taxableTotal > 0 ? (verifiedNetPnl / taxableTotal) * 100 : 0,
    totalUnitsSold,
    totalUnitsReturned,
    totalUnitsCancelled,
    deliveredUnits: Math.max(0, totalUnitsSold - totalUnitsReturned),
    returnRatePct: totalUnitsSold > 0 ? (totalUnitsReturned / totalUnitsSold) * 100 : 0,
    unmappedCount,
    unmappedTotal,
    stuckCount: stuckItems.length,
    stuckValue: stuckItems.reduce((s, i) => s + i.amount, 0),
  };

  return {
    hasData,
    summary,
    profitStatus,
    dataDiagnostics,
    cohortMaturity,
    trendData,
    settlementFormula: formula,
    syncChecklist,
    availableMonths,
    rows: displayRows.sort((a, b) => b.netSales - a.netSales),
    unmapped: Array.from(unmappedMap.values()),
    stuckItems,
    ledger,
    settlementReconciliation: Array.from(reconMap.values()).sort((a, b) =>
      (b.depositDate ?? "").localeCompare(a.depositDate ?? "")
    ),
  };
}

export async function computeAmazonCohorts(accountId: string) {
  const db = getDb();
  const [orders, lines, returns, ads, costs] = await Promise.all([
    db.select().from(amzOrders).where(eq(amzOrders.accountId, accountId)),
    db.select().from(amzSettlementLines).where(eq(amzSettlementLines.accountId, accountId)),
    db.select().from(amzReturns).where(eq(amzReturns.accountId, accountId)),
    db.select().from(amzAds).where(eq(amzAds.accountId, accountId)),
    db.select().from(amzSkuCosts).where(eq(amzSkuCosts.accountId, accountId)),
  ]);

  const pickCost = buildCostPicker(costs);
  const orderMonthById = new Map<string, string>();
  const ordersByMonth = new Map<string, (typeof orders)[number][]>();

  for (const o of orders) {
    const m = (o.orderDate ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) continue;
    if (!orderMonthById.has(o.orderId)) orderMonthById.set(o.orderId, m);
    const arr = ordersByMonth.get(m) ?? [];
    arr.push(o);
    ordersByMonth.set(m, arr);
  }

  const linesByMonth = new Map<string, (typeof lines)[number][]>();
  const settledOrderTiming = new Map<string, string>();

  for (const l of lines) {
    const payDate = l.depositDate ?? l.postedDate ?? "";
    const payYm = /^\d{4}-\d{2}/.test(payDate) ? payDate.slice(0, 7) : "";
    if (l.orderId && payYm && !settledOrderTiming.has(l.orderId)) {
      settledOrderTiming.set(l.orderId, payYm);
    }
    const cohortYm =
      (l.orderId ? orderMonthById.get(l.orderId) : undefined) ??
      (l.postedDate ? l.postedDate.slice(0, 7) : "") ??
      (l.depositDate ? l.depositDate.slice(0, 7) : "");
    if (!/^\d{4}-\d{2}$/.test(cohortYm)) continue;
    const arr = linesByMonth.get(cohortYm) ?? [];
    arr.push(l);
    linesByMonth.set(cohortYm, arr);
  }

  const returnsByMonth = new Map<string, (typeof returns)[number][]>();
  for (const r of returns) {
    const cohortYm = orderMonthById.get(r.orderId) ?? (r.returnDate ? r.returnDate.slice(0, 7) : "");
    if (!/^\d{4}-\d{2}$/.test(cohortYm)) continue;
    const arr = returnsByMonth.get(cohortYm) ?? [];
    arr.push(r);
    returnsByMonth.set(cohortYm, arr);
  }

  const adsByMonth = new Map<string, (typeof ads)[number][]>();
  for (const a of ads) {
    const m = (a.reportDate ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) continue;
    const arr = adsByMonth.get(m) ?? [];
    arr.push(a);
    adsByMonth.set(m, arr);
  }

  const allMonths = Array.from(
    new Set([
      ...ordersByMonth.keys(),
      ...linesByMonth.keys(),
      ...returnsByMonth.keys(),
      ...adsByMonth.keys(),
    ])
  ).sort((a, b) => b.localeCompare(a));

  const matrix: AmzCohortMonthRow[] = [];

  for (const ym of allMonths) {
    const mOrders = ordersByMonth.get(ym) ?? [];
    const mLines = linesByMonth.get(ym) ?? [];
    const mReturns = returnsByMonth.get(ym) ?? [];
    const mAds = adsByMonth.get(ym) ?? [];

    const activeOrderIds = new Set(
      mOrders.filter((o) => !o.status.toLowerCase().includes("cancel")).map((o) => o.orderId)
    );
    let settledOrders = 0;
    let paidSameMonth = 0;
    let paidPlus1 = 0;
    let paidPlus2Plus = 0;
    let pendingExpectedGross = 0;

    for (const oid of activeOrderIds) {
      const payYm = settledOrderTiming.get(oid);
      if (payYm) {
        settledOrders++;
        const diff = monthDiff(ym, payYm);
        if (diff <= 0) paidSameMonth++;
        else if (diff === 1) paidPlus1++;
        else paidPlus2Plus++;
      } else {
        pendingExpectedGross += mOrders
          .filter((o) => o.orderId === oid)
          .reduce((s, o) => s + o.itemPrice * o.quantity, 0);
      }
    }

    const totalOrders = activeOrderIds.size;
    const pendingOrders = Math.max(0, totalOrders - settledOrders);
    const settledPct = totalOrders > 0 ? (settledOrders / totalOrders) * 100 : 100;

    const skuMap = new Map<
      string,
      AmzCohortSkuRow & {
        grossSales: number;
        refunds: number;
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
      }
    >();

    const ensure = (sku: string) => {
      const k = sku.toLowerCase().trim();
      let r = skuMap.get(k);
      if (!r) {
        const c = pickCost(sku, `${ym}-15`);
        r = {
          sku,
          asin: c?.asin ?? null,
          productName: c?.productName ?? sku,
          fulfilmentType: c?.fulfilmentType ?? "FBA",
          totalOrders: 0,
          unitsSold: 0,
          unitsReturned: 0,
          unitsCancelled: 0,
          grossSales: 0,
          refunds: 0,
          netSales: 0,
          settlement: 0,
          feesTotal: 0,
          referralFee: 0,
          closingFee: 0,
          shippingFee: 0,
          fbaFee: 0,
          gstOnFees: 0,
          tcs: 0,
          tds: 0,
          claims: 0,
          reimbursements: 0,
          storageFee: 0,
          outputGst: 0,
          adsCost: 0,
          cogs: null,
          netPnl: null,
        };
        skuMap.set(k, r);
      }
      return r;
    };

    for (const o of mOrders) {
      const r = ensure(o.sku);
      if (!r.asin && o.asin) r.asin = o.asin;
      r.totalOrders++;
      if (o.status.toLowerCase().includes("cancel")) r.unitsCancelled += o.quantity;
      else r.unitsSold += o.quantity;
    }

    for (const ret of mReturns) {
      const r = ensure(ret.sku);
      r.unitsReturned += ret.quantity;
    }

    let unattributedStorage = 0;
    const settleUnits = new Map<string, number>();

    for (const l of mLines) {
      if (l.bucket === "storage_fee" && !l.sku) {
        unattributedStorage += l.amount;
        continue;
      }
      const sk = l.sku || "UNATTRIBUTED";
      const r = ensure(sk);
      r.settlement += l.amount;
      if (l.bucket === "principal") {
        r.grossSales += l.amount;
        if (l.quantity > 0) {
          const k = sk.toLowerCase().trim();
          settleUnits.set(k, (settleUnits.get(k) ?? 0) + l.quantity);
        }
      } else if (l.bucket === "refund_principal") r.refunds += Math.abs(l.amount);
      else if (l.bucket === "referral_fee") r.referralFee += Math.abs(l.amount);
      else if (l.bucket === "closing_fee") r.closingFee += Math.abs(l.amount);
      else if (l.bucket === "shipping_fee") r.shippingFee += Math.abs(l.amount);
      else if (l.bucket === "fba_fee") r.fbaFee += Math.abs(l.amount);
      else if (l.bucket === "gst_on_fees") r.gstOnFees += Math.abs(l.amount);
      else if (l.bucket === "tcs") r.tcs += Math.abs(l.amount);
      else if (l.bucket === "tds") r.tds += Math.abs(l.amount);
      else if (l.bucket === "claim") r.claims += Math.abs(l.amount);
      else if (l.bucket === "reimbursement") r.reimbursements += l.amount;
      else if (l.bucket === "storage_fee") r.storageFee += Math.abs(l.amount);
    }

    for (const [k, u] of settleUnits.entries()) {
      const r = skuMap.get(k);
      if (r && r.unitsSold === 0) r.unitsSold = u;
    }

    const adsBySku = new Map<string, number>();
    let unattributedAds = 0;
    for (const a of mAds) {
      if (a.sku) {
        const k = a.sku.toLowerCase().trim();
        adsBySku.set(k, (adsBySku.get(k) ?? 0) + a.adSpend);
      } else {
        unattributedAds += a.adSpend;
      }
    }

    const skuList = Array.from(skuMap.values());
    const monthNetSalesTotal = skuList.reduce((s, r) => s + (r.grossSales - r.refunds), 0);

    let uncostedSkus = 0;
    for (const r of skuList) {
      r.netSales = r.grossSales - r.refunds;
      r.feesTotal = r.referralFee + r.closingFee + r.shippingFee + r.fbaFee + r.gstOnFees;
      const share = monthNetSalesTotal > 0 ? Math.max(0, r.netSales) / monthNetSalesTotal : 0;
      r.adsCost = (adsBySku.get(r.sku.toLowerCase().trim()) ?? 0) + unattributedAds * share;
      const storageAdj = unattributedStorage * share;
      if (storageAdj < 0) r.storageFee += Math.abs(storageAdj);

      const c = pickCost(r.sku, `${ym}-15`);
      const g = (c?.sellingGstPct ?? 18) / 100;
      r.outputGst = r.netSales > 0 ? (r.netSales * g) / (1 + g) : 0;

      if (c && c.productCost > 0) {
        const { prodEx, landed } = computeLandedExGst(c);
        const kept = Math.max(0, r.unitsSold - r.unitsReturned);
        const retLoss = r.unitsReturned * ((prodEx * (c.returnLossPct || 0)) / 100 + (c.rtoPackagingLoss || 0));
        r.cogs = kept * landed + retLoss;
        r.netPnl = r.settlement + storageAdj + r.tcs + r.tds + r.gstOnFees - r.outputGst - r.adsCost - r.cogs;
      } else {
        if (r.unitsSold > 0 || r.netSales > 0) uncostedSkus++;
      }
    }

    const totalAdsM = mAds.reduce((s, a) => s + a.adSpend, 0);
    const totalSettlementM = skuList.reduce((s, r) => s + r.settlement, 0) + unattributedStorage;
    const totalOutputGstM = skuList.reduce((s, r) => s + r.outputGst, 0);
    const totalCogsM = skuList.reduce((s, r) => s + (r.cogs ?? 0), 0);
    const totalNetPnlM = skuList.reduce((s, r) => s + (r.netPnl ?? 0), 0);
    const taxableSalesM = monthNetSalesTotal - totalOutputGstM;

    matrix.push({
      month: ym,
      totalOrders,
      settledOrders,
      pendingOrders,
      settledPct,
      pendingExpectedGross,
      paidSameMonth,
      paidPlus1,
      paidPlus2Plus,
      unitsSold: skuList.reduce((s, r) => s + r.unitsSold, 0),
      unitsReturned: skuList.reduce((s, r) => s + r.unitsReturned, 0),
      unitsCancelled: skuList.reduce((s, r) => s + r.unitsCancelled, 0),
      grossSales: skuList.reduce((s, r) => s + r.grossSales, 0),
      refunds: skuList.reduce((s, r) => s + r.refunds, 0),
      netSales: monthNetSalesTotal,
      settlement: totalSettlementM,
      referralFee: skuList.reduce((s, r) => s + r.referralFee, 0),
      closingFee: skuList.reduce((s, r) => s + r.closingFee, 0),
      shippingFee: skuList.reduce((s, r) => s + r.shippingFee, 0),
      fbaFee: skuList.reduce((s, r) => s + r.fbaFee, 0),
      gstOnFees: skuList.reduce((s, r) => s + r.gstOnFees, 0),
      tcs: skuList.reduce((s, r) => s + r.tcs, 0),
      tds: skuList.reduce((s, r) => s + r.tds, 0),
      claims: skuList.reduce((s, r) => s + r.claims, 0),
      reimbursements: skuList.reduce((s, r) => s + r.reimbursements, 0),
      storageFee: skuList.reduce((s, r) => s + r.storageFee, 0),
      outputGst: totalOutputGstM,
      adsCost: totalAdsM,
      cogs: totalCogsM,
      netPnl: totalNetPnlM,
      marginPct: taxableSalesM > 0 ? (totalNetPnlM / taxableSalesM) * 100 : 0,
      uncostedSkus,
      skuRows: skuList.sort((a, b) => b.netSales - a.netSales),
    });
  }

  return { availableMonths: allMonths, matrix };
}
