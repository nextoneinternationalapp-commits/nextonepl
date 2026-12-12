import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, settlements, skuCosts, adsReports } from "@/db/schema";

export interface PnlOptions {
  accountId: string;
  startDate?: string;
  endDate?: string;
  dateMode?: "order" | "settlement";
  adsMode?: "sku" | "payment";
  verifiedCostOnly?: boolean;
  platform?: "all" | "flipkart" | "shopsy";
  includeTax?: boolean;
  settledOnly?: boolean;
}

export interface CohortMaturity {
  totalActiveOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  pendingExpectedGross: number;
  payoutByMonth: { month: string; count: number; amount: number }[];
}

export interface OrderDetailItem {
  orderId: string;
  orderItemId: string;
  orderDate: string;
  status: string;
  quantity: number;
  netSales: number;
  settlement: number;
}

export interface SkuPnlRow {
  sku: string;
  productName: string;
  totalDispatched: number;
  deliveredQty: number;
  rtoQty: number;
  returnQty: number;
  replacementQty: number;
  cancelQty: number;
  grossSales: number;
  returnSales: number;
  netSales: number;
  mpFees: number;
  ordersSettlement: number;
  claimPayment: number;
  netSettlement: number;
  adsCost: number;
  adGstCredit: number;
  tcs: number;
  tds: number;
  flipkartGstCredit: number;
  cogs: number | null;
  netPnl: number | null; // cash-realized verified (settlement - ads - cogs)
  // Phase 2 layers
  returnLoss: number; // COGS attributed to returned+RTO units (transparent; already included in cogs)
  netPnlAfterLoss: number | null; // conservative explicit = netPnl (loss already included in cogs)
  estimatedOutputGst: number;
  estimatedInputGstCredit: number; // fee GST + ads GST + purchase/packaging GST credit estimate
  netPnlAfterGstEstimate: number | null; // informational estimate only (NOT cash)
  ordersList: OrderDetailItem[];
}

export interface ReconciliationRow {
  month: string; // YYYY-MM (order month)
  orderGross: number;
  orderReturn: number;
  orderNet: number;
  settledValue: number;
  claimPayment: number;
  marketplaceFees: number;
  gstOnFees: number;
  tcs: number;
  tds: number;
  bankNet: number;
  feeComponentTotal: number;
  activeOrderCount: number;
  settledOrderCount: number;
  status: "ok" | "pending_settlement" | "missing_fee_breakup" | "no_orders";
  note: string;
}

export interface ProfitStatus {
  level: "verified" | "partial" | "pending";
  label: string;
  reasons: string[];
}

export interface OverdueOrderItem {
  orderId: string;
  orderItemId: string;
  orderDate: string;
  sku: string;
  status: string;
  daysOverdue: number;
  priority: "high" | "medium" | "low";
  expectedGross: number;
}

export interface WeightOverchargeItem {
  orderId: string;
  orderItemId: string;
  sku: string;
  actualWeightGrams: number;
  chargedWeightGrams: number;
  excessGrams: number;
  shippingFee: number;
}

function normSku(val: string | null | undefined): string {
  return String(val ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

function normOrderItemId(val: string | null | undefined): string {
  return String(val ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^OI:\s*/i, "")
    .trim();
}

export async function fetchAccountRawData(accountId: string) {
  const db = getDb();
  const [allRawOrders, allRawSettlements, costRows, allAdRows] = await Promise.all([
    db.select().from(orders).where(eq(orders.accountId, accountId)),
    db.select().from(settlements).where(eq(settlements.accountId, accountId)),
    db.select().from(skuCosts).where(eq(skuCosts.accountId, accountId)),
    db.select().from(adsReports).where(eq(adsReports.accountId, accountId)),
  ]);
  return { allRawOrders, allRawSettlements, costRows, allAdRows };
}

export async function computeAccountPnl(
  opts: PnlOptions & {
    preloaded?: Awaited<ReturnType<typeof fetchAccountRawData>>;
  }
) {
  const adsMode = opts.adsMode ?? "sku";
  const dateMode = opts.dateMode ?? "order";
  const platform = opts.platform ?? "all";
  const includeTax = opts.includeTax ?? false;

  const { allRawOrders, allRawSettlements, costRows, allAdRows } =
    opts.preloaded ?? (await fetchAccountRawData(opts.accountId));

  // Collect all available YYYY-MM months across orders & settlements
  const monthSet = new Set<string>();
  for (const o of allRawOrders) {
    if (o.orderDate && /^\d{4}-\d{2}/.test(o.orderDate)) {
      monthSet.add(o.orderDate.slice(0, 7));
    }
  }
  for (const s of allRawSettlements) {
    if (s.settlementDate && /^\d{4}-\d{2}/.test(s.settlementDate)) {
      monthSet.add(s.settlementDate.slice(0, 7));
    }
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  // Filter settlements if in "settlement" dateMode; otherwise keep ALL settlements (for Cohort matching!)
  const settlementRows =
    dateMode === "settlement" && (opts.startDate || opts.endDate)
      ? allRawSettlements.filter((s) => {
          const d = s.settlementDate ?? "";
          if (opts.startDate && d < opts.startDate) return false;
          if (opts.endDate && d > opts.endDate) return false;
          return true;
        })
      : allRawSettlements;

  const settledItemIdFilter =
    dateMode === "settlement" && (opts.startDate || opts.endDate)
      ? new Set(settlementRows.map((s) => normOrderItemId(s.orderItemId)))
      : null;

  // Filter orders by orderDate (in Cohort mode) or by settledItemIdFilter (in Settlement mode)
  const rawOrderRows = allRawOrders.filter((o) => {
    if (settledItemIdFilter) {
      return settledItemIdFilter.has(normOrderItemId(o.orderItemId));
    }
    if (opts.startDate && o.orderDate < opts.startDate) return false;
    if (opts.endDate && o.orderDate > opts.endDate) return false;
    return true;
  });

  // Filter ads by reportDate if date filter is active
  const adRows =
    opts.startDate || opts.endDate
      ? allAdRows.filter((a) => {
          if (!a.reportDate) return true;
          if (opts.startDate && a.reportDate < opts.startDate) return false;
          if (opts.endDate && a.reportDate > opts.endDate) return false;
          return true;
        })
      : allAdRows;

  const rawCombined =
    platform === "all"
      ? rawOrderRows
      : rawOrderRows.filter((o) => {
          const src = (o.fulfilmentSource ?? "flipkart").toLowerCase();
          return platform === "shopsy"
            ? src.includes("shopsy")
            : !src.includes("shopsy");
        });

  // Merge Order.xlsx + Payment.xlsx (Sales Report) by normalized orderItemId so quantities are NEVER double-counted!
  // IMPORTANT: same orderItemId = same physical order line. Never SUM gross/return across duplicates
  // (duplicate DB rows / overlapping reports would inflate Net Sales). Prefer the most complete record.
  const mergedOrderMap = new Map<string, (typeof rawCombined)[number]>();
  for (const o of rawCombined) {
    const itemKey = normOrderItemId(o.orderItemId);
    const prev = mergedOrderMap.get(itemKey);
    if (!prev) {
      mergedOrderMap.set(itemKey, { ...o, orderItemId: itemKey });
    } else {
      const prevHasSales = prev.grossSales > 0 || Math.abs(prev.returnSales) > 0;
      const nextHasSales = o.grossSales > 0 || Math.abs(o.returnSales) > 0;
      const preferNextSales =
        (!prevHasSales && nextHasSales) ||
        (nextHasSales &&
          (o.grossSales > prev.grossSales ||
            (o.grossSales === prev.grossSales && Math.abs(o.returnSales) >= Math.abs(prev.returnSales))));
      const chosenGross = preferNextSales ? o.grossSales : prev.grossSales;
      const chosenReturn =
        Math.abs(o.returnSales) > 0 || Math.abs(prev.returnSales) === 0
          ? (preferNextSales ? o.returnSales : prev.returnSales || o.returnSales)
          : prev.returnSales;
      const oUpper = o.status.toUpperCase();
      const prevUpper = prev.status.toUpperCase();
      let mergedStatus = prev.status;
      if (oUpper === "RTO" || oUpper === "CANCELLED" || oUpper === "RETURNED" || oUpper === "RETURN") {
        mergedStatus = o.status;
      } else if (chosenGross > 0 && Math.abs(chosenReturn) >= chosenGross && prevUpper === "DELIVERED") {
        mergedStatus = "RETURNED";
      } else if (oUpper === "DELIVERED" && prevUpper === "READY_TO_SHIP") {
        mergedStatus = o.status;
      }
      mergedOrderMap.set(itemKey, {
        ...prev,
        orderItemId: itemKey,
        sku: prev.sku || o.sku,
        orderDate: prev.orderDate || o.orderDate,
        grossSales: chosenGross,
        returnSales: chosenReturn,
        offerAmount: Math.max(prev.offerAmount, o.offerAmount),
        sellerOfferShare: Math.max(prev.sellerOfferShare, o.sellerOfferShare),
        state: o.state || prev.state,
        pincode: o.pincode || prev.pincode,
        fulfilmentSource: prev.fulfilmentSource || o.fulfilmentSource,
        status: mergedStatus,
      });
    }
  }
  const orderRows = Array.from(mergedOrderMap.values());

  const hasData = rawOrderRows.length > 0 || settlementRows.length > 0;

  const settleByItem = new Map<
    string,
    {
      settlementValue: number;
      mpFee: number;
      gstOnFees: number;
      tcs: number;
      tds: number;
      claimPayment: number;
      chargedWeightGrams: number | null;
      shippingFee: number;
      payoutMonths: { month: string; amount: number }[];
    }
  >();

  for (const s of settlementRows) {
    const sKey = normOrderItemId(s.orderItemId);
    const prev = settleByItem.get(sKey) ?? {
      settlementValue: 0,
      mpFee: 0,
      gstOnFees: 0,
      tcs: 0,
      tds: 0,
      claimPayment: 0,
      chargedWeightGrams: null,
      shippingFee: 0,
      payoutMonths: [],
    };
    prev.settlementValue += s.settlementValue;
    prev.mpFee +=
      s.marketplaceFee ||
      s.commissionFee +
        s.fixedFee +
        s.collectionFee +
        s.shippingFee +
        s.reverseShippingFee;
    prev.gstOnFees += s.gstOnFees;
    prev.tcs += s.tcs;
    prev.tds += s.tds;
    prev.claimPayment += s.claimPayment;
    prev.shippingFee += s.shippingFee;
    if (s.settlementDate && /^\d{4}-\d{2}/.test(s.settlementDate)) {
      prev.payoutMonths.push({
        month: s.settlementDate.slice(0, 7),
        amount: s.settlementValue + s.claimPayment,
      });
    }
    if (s.chargedWeightGrams != null) {
      prev.chargedWeightGrams = Math.max(
        prev.chargedWeightGrams ?? 0,
        s.chargedWeightGrams
      );
    }
    settleByItem.set(sKey, prev);
  }

  const costMap = new Map(costRows.map((c) => [normSku(c.sku), c]));
  const skuMap = new Map<string, SkuPnlRow>();
  const overdueOrders: OverdueOrderItem[] = [];
  const weightOvercharges: WeightOverchargeItem[] = [];
  const stateRtoMap = new Map<
    string,
    { state: string; total: number; rto: number; returned: number }
  >();
  const trendMap = new Map<
    string,
    { month: string; netSales: number; netProfit: number }
  >();
  let totalActiveOrders = 0;
  let settledOrders = 0;
  let pendingOrders = 0;
  let pendingExpectedGross = 0;
  const payoutMonthMap = new Map<
    string,
    { month: string; count: number; amount: number }
  >();
  const skuOrderCounts = new Map<string, { active: number; settled: number }>();
  const settledOnly = Boolean(opts.settledOnly);
  const nowMs = Date.now();

  for (const o of orderRows) {
    const skuKey = normSku(o.sku);
    const displaySku = o.sku.replace(/^"+|"+$/g, "").replace(/^SKU:\s*/i, "").trim();
    const rawCost = costMap.get(skuKey);
    const cost = rawCost && rawCost.productCost > 0 ? rawCost : undefined;
    const itemKey = normOrderItemId(o.orderItemId);
    const settle = settleByItem.get(itemKey);
    const status = o.status.toUpperCase();

    if (status !== "CANCELLED") {
      totalActiveOrders += 1;
      const sc = skuOrderCounts.get(skuKey) ?? { active: 0, settled: 0 };
      sc.active += o.quantity;
      if (settle) {
        settledOrders += 1;
        sc.settled += o.quantity;
        for (const pm of settle.payoutMonths) {
          const prevPm = payoutMonthMap.get(pm.month) ?? {
            month: pm.month,
            count: 0,
            amount: 0,
          };
          prevPm.count += 1;
          prevPm.amount += pm.amount;
          payoutMonthMap.set(pm.month, prevPm);
        }
      } else {
        pendingOrders += 1;
        pendingExpectedGross += o.grossSales;
        if (status === "DELIVERED") {
          const orderMs = Date.parse(o.orderDate);
          const days = Number.isNaN(orderMs)
            ? 0
            : Math.max(0, Math.floor((nowMs - orderMs) / 86400000));
          overdueOrders.push({
            orderId: o.orderId,
            orderItemId: o.orderItemId,
            orderDate: o.orderDate,
            sku: o.sku,
            status: o.status,
            daysOverdue: days,
            priority: days >= 15 ? "high" : days >= 7 ? "medium" : "low",
            expectedGross: o.grossSales,
          });
        }
      }
      skuOrderCounts.set(skuKey, sc);
    }

    // In Settled-Only Mode, exclude unsettled orders from P&L, Funnel, and SKU table
    if (settledOnly && !settle) {
      continue;
    }

    // State RTO Aggregation
    if (o.state) {
      const st = stateRtoMap.get(o.state) ?? {
        state: o.state,
        total: 0,
        rto: 0,
        returned: 0,
      };
      st.total += o.quantity;
      if (status === "RTO") st.rto += o.quantity;
      if (status === "RETURNED" || status === "RETURN")
        st.returned += o.quantity;
      stateRtoMap.set(o.state, st);
    }

    const row = skuMap.get(skuKey) ?? {
      sku: displaySku,
      productName: rawCost?.productName ?? "",
      totalDispatched: 0,
      deliveredQty: 0,
      rtoQty: 0,
      returnQty: 0,
      replacementQty: 0,
      cancelQty: 0,
      grossSales: 0,
      returnSales: 0,
      netSales: 0,
      mpFees: 0,
      ordersSettlement: 0,
      claimPayment: 0,
      netSettlement: 0,
      adsCost: 0,
      adGstCredit: 0,
      tcs: 0,
      tds: 0,
      flipkartGstCredit: 0,
      cogs: cost ? 0 : null,
      netPnl: cost ? 0 : null,
      returnLoss: 0,
      netPnlAfterLoss: cost ? 0 : null,
      estimatedOutputGst: 0,
      estimatedInputGstCredit: 0,
      netPnlAfterGstEstimate: cost ? 0 : null,
      ordersList: [],
    };

    if (status === "CANCELLED") {
      row.cancelQty += o.quantity;
    } else {
      row.totalDispatched += o.quantity;
      if (status === "DELIVERED") row.deliveredQty += o.quantity;
      else if (status === "RTO") row.rtoQty += o.quantity;
      else if (status === "RETURNED" || status === "RETURN")
        row.returnQty += o.quantity;
      else if (status === "REPLACEMENT") row.replacementQty += o.quantity;
    }

    const orderNetSales = o.grossSales - Math.abs(o.returnSales);
    row.grossSales += o.grossSales;
    row.returnSales += o.returnSales;
    row.netSales += orderNetSales;

    row.ordersList.push({
      orderId: o.orderId,
      orderItemId: o.orderItemId,
      orderDate: o.orderDate,
      status: o.status,
      quantity: o.quantity,
      netSales: orderNetSales,
      settlement: settle ? settle.settlementValue + settle.claimPayment : 0,
    });

    if (settle) {
      row.ordersSettlement += settle.settlementValue;
      row.claimPayment += settle.claimPayment;
      row.netSettlement += settle.settlementValue + settle.claimPayment;
      row.mpFees += settle.mpFee;
      row.flipkartGstCredit += settle.gstOnFees;
      row.tcs += settle.tcs;
      row.tds += settle.tds;

      if (
        rawCost?.actualWeightGrams &&
        settle.chargedWeightGrams &&
        settle.chargedWeightGrams > rawCost.actualWeightGrams + 50
      ) {
        weightOvercharges.push({
          orderId: o.orderId,
          orderItemId: o.orderItemId,
          sku: o.sku,
          actualWeightGrams: rawCost.actualWeightGrams,
          chargedWeightGrams: settle.chargedWeightGrams,
          excessGrams: settle.chargedWeightGrams - rawCost.actualWeightGrams,
          shippingFee: settle.shippingFee,
        });
      }
    } else if (status === "DELIVERED") {
      const orderMs = Date.parse(o.orderDate);
      const days = Number.isNaN(orderMs)
        ? 0
        : Math.max(0, Math.floor((nowMs - orderMs) / 86400000));
      overdueOrders.push({
        orderId: o.orderId,
        orderItemId: o.orderItemId,
        orderDate: o.orderDate,
        sku: o.sku,
        status: o.status,
        daysOverdue: days,
        priority: days >= 15 ? "high" : days >= 7 ? "medium" : "low",
        expectedGross: o.grossSales,
      });
    }

    // Only charge COGS when order actually has sales/settlement evidence (no fake COGS on cashback-only zero-sale rows)
    const hasSaleOrReturn = o.grossSales > 0 || Math.abs(o.returnSales) > 0;
    if (cost && row.cogs !== null && (hasSaleOrReturn || Boolean(settle))) {
      const baseProduct =
        includeTax && !cost.isCostWithGst
          ? cost.productCost * (1 + cost.purchaseGstPct / 100)
          : !includeTax && cost.isCostWithGst
          ? cost.productCost / (1 + cost.purchaseGstPct / 100)
          : cost.productCost;

      let orderCogs = 0;
      let orderReturnLoss = 0;
      if ((status === "DELIVERED" || status === "REPLACEMENT") && o.grossSales > 0) {
        orderCogs = (baseProduct + cost.packagingCost) * o.quantity;
      } else if (status === "RTO" || status === "RETURNED" || status === "RETURN") {
        orderCogs = (baseProduct * (cost.returnLossPct / 100) + cost.rtoPackagingLoss) * o.quantity;
        orderReturnLoss = orderCogs; // this COGS is the return/RTO loss component
      }
      row.cogs += orderCogs;
      row.returnLoss += orderReturnLoss;

      // Phase 2: GST estimate (informational only). Output GST on net sales (inclusive assumption when selling GST% present).
      const sellingGstPct = Math.max(0, Number(cost.sellingGstPct || 0));
      if (orderNetSales > 0 && sellingGstPct > 0) {
        row.estimatedOutputGst += orderNetSales * (sellingGstPct / (100 + sellingGstPct));
      }
      // Input credit estimate on product+packaging (based on configured purchase/packaging GST%)
      const purchaseGstPct = Math.max(0, Number(cost.purchaseGstPct || 0));
      const packagingGstPct = Math.max(0, Number(cost.packagingGstPct || 0));
      if (orderCogs > 0) {
        const productComponent = (status === "DELIVERED" || status === "REPLACEMENT") ? baseProduct * o.quantity : (baseProduct * (cost.returnLossPct / 100) * o.quantity);
        const packagingComponent = (status === "DELIVERED" || status === "REPLACEMENT") ? cost.packagingCost * o.quantity : cost.rtoPackagingLoss * o.quantity;
        row.estimatedInputGstCredit += productComponent * (purchaseGstPct / (100 + purchaseGstPct));
        row.estimatedInputGstCredit += packagingComponent * (packagingGstPct / (100 + packagingGstPct));
      }

      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? { month: dateKey, netSales: 0, netProfit: 0 };
      tPrev.netSales += orderNetSales;
      tPrev.netProfit += (settle ? settle.settlementValue + settle.claimPayment : 0) - orderCogs;
      trendMap.set(dateKey, tPrev);
    } else {
      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? { month: dateKey, netSales: 0, netProfit: 0 };
      tPrev.netSales += orderNetSales;
      trendMap.set(dateKey, tPrev);
    }

    skuMap.set(skuKey, row);
  }

  // Ads Allocation
  const skuAdsMap = new Map<string, { spend: number; gst: number }>();
  let totalAccountAds = 0;
  let totalAccountAdsGst = 0;
  let unattributedAds = 0;
  let unattributedAdsGst = 0;

  for (const a of adRows) {
    totalAccountAds += a.adSpend;
    totalAccountAdsGst += a.adGstCredit;
    if (a.sku) {
      const adKey = normSku(a.sku);
      const prev = skuAdsMap.get(adKey) ?? { spend: 0, gst: 0 };
      prev.spend += a.adSpend;
      prev.gst += a.adGstCredit;
      skuAdsMap.set(adKey, prev);
    } else {
      unattributedAds += a.adSpend;
      unattributedAdsGst += a.adGstCredit;
    }
  }

  // Robustness: SKU-level ads whose SKU has no order row in this view would be lost from totals.
  // Fold them into the unattributed pool so total ads remain fully accounted for.
  let orphanSkuAds = 0;
  let orphanSkuAdsGst = 0;
  let orphanSkuCount = 0;
  for (const [adSku, v] of Array.from(skuAdsMap.entries())) {
    if (!skuMap.has(adSku)) {
      orphanSkuAds += v.spend;
      orphanSkuAdsGst += v.gst;
      orphanSkuCount += 1;
      unattributedAds += v.spend;
      unattributedAdsGst += v.gst;
      skuAdsMap.delete(adSku);
    }
  }

  const allRows = Array.from(skuMap.values());
  const positiveNetSalesTotal = allRows.reduce(
    (acc, r) => acc + (r.netSales > 0 ? r.netSales : 0),
    0
  );
  const globalSettledRatio =
    settledOnly && totalActiveOrders > 0 ? settledOrders / totalActiveOrders : 1;

  for (const row of allRows) {
    const share =
      positiveNetSalesTotal > 0 && row.netSales > 0
        ? row.netSales / positiveNetSalesTotal
        : 0;
    if (adsMode === "sku") {
      const ad = skuAdsMap.get(normSku(row.sku));
      const counts = skuOrderCounts.get(normSku(row.sku));
      const skuScale = settledOnly
        ? counts && counts.active > 0
          ? Math.min(1, counts.settled / counts.active)
          : globalSettledRatio
        : 1;
      row.adsCost =
        (ad?.spend ?? 0) * skuScale +
        unattributedAds * globalSettledRatio * share;
      row.adGstCredit =
        (ad?.gst ?? 0) * skuScale +
        unattributedAdsGst * globalSettledRatio * share;
    } else {
      row.adsCost = totalAccountAds * globalSettledRatio * share;
      row.adGstCredit = totalAccountAdsGst * globalSettledRatio * share;
    }

    row.netPnl =
      row.cogs !== null ? row.netSettlement - row.adsCost - row.cogs : null;
    // Phase 2: after-loss is explicit (return/RTO loss already inside COGS in this model).
    row.netPnlAfterLoss = row.netPnl;
    // Add fee GST credit + ad GST credit into informational input credit estimate.
    row.estimatedInputGstCredit += (row.flipkartGstCredit || 0) + (row.adGstCredit || 0);
    row.netPnlAfterGstEstimate =
      row.netPnl !== null
        ? row.netPnl + row.estimatedInputGstCredit - row.estimatedOutputGst
        : null;
  }

  const filteredRows = opts.verifiedCostOnly
    ? allRows.filter((r) => r.cogs !== null)
    : allRows;

  const totalSkus = allRows.length;
  const costedSkus = allRows.filter((r) => r.cogs !== null).length;
  const costCoveragePct = totalSkus > 0 ? (costedSkus / totalSkus) * 100 : 100;

  const summary = filteredRows.reduce(
    (acc, r) => {
      acc.grossSales += r.grossSales;
      acc.returnSales += r.returnSales;
      acc.netSales += r.netSales;
      acc.mpFees += r.mpFees;
      acc.ordersSettlement += r.ordersSettlement;
      acc.claimPayment += r.claimPayment;
      acc.netSettlement += r.netSettlement;
      acc.adsCost += r.adsCost;
      acc.tcs += r.tcs;
      acc.tds += r.tds;
      acc.totalDispatched += r.totalDispatched;
      acc.deliveredQty += r.deliveredQty;
      acc.rtoQty += r.rtoQty;
      acc.returnQty += r.returnQty;
      acc.replacementQty += r.replacementQty;
      acc.returnLoss += r.returnLoss || 0;
      acc.estimatedOutputGst += r.estimatedOutputGst || 0;
      acc.estimatedInputGstCredit += r.estimatedInputGstCredit || 0;

      if (r.cogs !== null && r.netPnl !== null) {
        acc.cogs += r.cogs;
        acc.verifiedNetProfit += r.netPnl;
        acc.verifiedNetProfitAfterLoss += (r.netPnlAfterLoss ?? r.netPnl);
        acc.verifiedNetProfitAfterGstEstimate += (r.netPnlAfterGstEstimate ?? r.netPnl);
        acc.costedSkuCount += 1;
        acc.costedNetSales += r.netSales;
        acc.costedSettlement += r.netSettlement;
        acc.costedAds += r.adsCost;
      } else {
        acc.uncostedSkuCount += 1;
        acc.uncostedNetSales += r.netSales;
        acc.uncostedSettlement += r.netSettlement;
        acc.uncostedAds += r.adsCost;
      }
      return acc;
    },
    {
      grossSales: 0,
      returnSales: 0,
      netSales: 0,
      mpFees: 0,
      ordersSettlement: 0,
      claimPayment: 0,
      netSettlement: 0,
      adsCost: 0,
      cogs: 0,
      verifiedNetProfit: 0,
      verifiedNetProfitAfterLoss: 0,
      verifiedNetProfitAfterGstEstimate: 0,
      totalDispatched: 0,
      deliveredQty: 0,
      rtoQty: 0,
      returnQty: 0,
      replacementQty: 0,
      tcs: 0,
      tds: 0,
      returnLoss: 0,
      estimatedOutputGst: 0,
      estimatedInputGstCredit: 0,
      costedSkuCount: 0,
      costedNetSales: 0,
      costedSettlement: 0,
      costedAds: 0,
      uncostedSkuCount: 0,
      uncostedNetSales: 0,
      uncostedSettlement: 0,
      uncostedAds: 0,
    }
  );

  // Profit clarity: for uncosted SKUs we know settlement+ads but NOT COGS.
  // This is an upper-bound before missing COGS (actual profit will be lower once costs are filled).
  const uncostedProfitBeforeCogs = summary.uncostedSettlement - summary.uncostedAds;

  // Ads Summary (PAL vs PCA) + Top Campaigns & Top Ad SKUs
  const campaignMap = new Map<
    string,
    {
      campaignName: string;
      reportType: string;
      views: number;
      clicks: number;
      units: number;
      spend: number;
      revenue: number;
    }
  >();
  const adSkuTopMap = new Map<
    string,
    {
      sku: string;
      views: number;
      clicks: number;
      units: number;
      spend: number;
      revenue: number;
    }
  >();

  const adsSummary = adRows.reduce(
    (acc, a) => {
      const bucket = a.reportType === "PCA" ? acc.pca : acc.pal;
      bucket.views += a.views;
      bucket.clicks += a.clicks;
      bucket.units += a.unitsSold;
      bucket.spend += a.adSpend;
      bucket.revenue += a.adRevenue;

      const cName = a.campaignName || "Unnamed Campaign";
      const cPrev = campaignMap.get(cName) ?? {
        campaignName: cName,
        reportType: a.reportType,
        views: 0,
        clicks: 0,
        units: 0,
        spend: 0,
        revenue: 0,
      };
      cPrev.views += a.views;
      cPrev.clicks += a.clicks;
      cPrev.units += a.unitsSold;
      cPrev.spend += a.adSpend;
      cPrev.revenue += a.adRevenue;
      campaignMap.set(cName, cPrev);

      if (a.sku) {
        const sKey = normSku(a.sku);
        const sPrev = adSkuTopMap.get(sKey) ?? {
          sku: a.sku,
          views: 0,
          clicks: 0,
          units: 0,
          spend: 0,
          revenue: 0,
        };
        sPrev.views += a.views;
        sPrev.clicks += a.clicks;
        sPrev.units += a.unitsSold;
        sPrev.spend += a.adSpend;
        sPrev.revenue += a.adRevenue;
        adSkuTopMap.set(sKey, sPrev);
      }

      return acc;
    },
    {
      pal: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
      pca: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
    }
  );

  const topCampaigns = Array.from(campaignMap.values())
    .map((c) => ({
      ...c,
      roi: c.spend > 0 ? c.revenue / c.spend : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const topAdSkus = Array.from(adSkuTopMap.values())
    .map((s) => ({
      ...s,
      roi: s.spend > 0 ? s.revenue / s.spend : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const stateRtoList = Array.from(stateRtoMap.values())
    .sort((a, b) => b.rto + b.returned - (a.rto + a.returned))
    .slice(0, 12);

  const trendData = Array.from(trendMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const cohortMaturity: CohortMaturity = {
    totalActiveOrders,
    settledOrders,
    pendingOrders,
    settledPct:
      totalActiveOrders > 0 ? (settledOrders / totalActiveOrders) * 100 : 100,
    pendingExpectedGross,
    payoutByMonth: Array.from(payoutMonthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    ),
  };

  // Phase 2: reconciliation panel (month-wise, order-month based, cash truth from settlement rows)
  const reconMap = new Map<string, ReconciliationRow>();
  for (const o of orderRows) {
    const month = (o.orderDate || "").slice(0,7) || "Unknown";
    const row = reconMap.get(month) ?? {
      month,
      orderGross: 0, orderReturn: 0, orderNet: 0,
      settledValue: 0, claimPayment: 0, marketplaceFees: 0, gstOnFees: 0, tcs: 0, tds: 0,
      bankNet: 0, feeComponentTotal: 0, activeOrderCount: 0, settledOrderCount: 0,
      status: "no_orders" as const, note: "",
    };
    const status = o.status.toUpperCase();
    const active = status !== "CANCELLED";
    if (active) row.activeOrderCount += 1;
    row.orderGross += o.grossSales;
    row.orderReturn += Math.abs(o.returnSales);
    row.orderNet += (o.grossSales - Math.abs(o.returnSales));
    const settle = settleByItem.get(normOrderItemId(o.orderItemId));
    if (settle) {
      row.settledOrderCount += 1;
      row.settledValue += settle.settlementValue;
      row.claimPayment += settle.claimPayment;
      row.marketplaceFees += settle.mpFee;
      row.gstOnFees += settle.gstOnFees;
      row.tcs += settle.tcs;
      row.tds += settle.tds;
      row.bankNet += settle.settlementValue + settle.claimPayment;
      row.feeComponentTotal += settle.mpFee + settle.gstOnFees + settle.tcs + settle.tds;
    }
    reconMap.set(month, row);
  }
  const reconciliation: ReconciliationRow[] = Array.from(reconMap.values())
    .sort((a,b)=>a.month.localeCompare(b.month))
    .map((r) => {
      if (r.activeOrderCount === 0) return { ...r, status: "no_orders" as const, note: "No active orders." };
      if (r.settledOrderCount === 0) return { ...r, status: "pending_settlement" as const, note: "No settlement received yet for these orders." };
      if (r.marketplaceFees === 0 && r.bankNet > 0) return { ...r, status: "missing_fee_breakup" as const, note: "Settlement received but fee breakup missing (upload detailed settlement report)." };
      if (r.settledOrderCount < r.activeOrderCount) return { ...r, status: "pending_settlement" as const, note: `${r.activeOrderCount - r.settledOrderCount} order(s) still pending settlement.` };
      return { ...r, status: "ok" as const, note: "Settled and fee breakup present." };
    });

  // Phase 2: profit status (truth label)
  const profitStatusReasons: string[] = [];
  if (summary.uncostedSkuCount > 0) profitStatusReasons.push(`${summary.uncostedSkuCount} SKU(s) missing cost (profit understated/unknown for them).`);
  if (pendingOrders > 0) profitStatusReasons.push(`${pendingOrders} order(s) pending settlement.`);
  if (summary.mpFees === 0 && summary.netSettlement > 0) profitStatusReasons.push("Marketplace fee breakup missing in payment report.");
  if (orphanSkuAds > 0) profitStatusReasons.push(`Rs.${Math.round(orphanSkuAds).toLocaleString("en-IN")} ads could not be SKU-mapped to orders in this view.`);
  const profitStatus: ProfitStatus = {
    level: summary.uncostedSkuCount > 0 ? "partial" : (pendingOrders > 0 ? "pending" : "verified"),
    label: summary.uncostedSkuCount > 0 ? "Partial (missing costs)" : (pendingOrders > 0 ? "Pending settlement" : "Verified (cash-realized)"),
    reasons: profitStatusReasons,
  };

  return {
    hasData,
    availableMonths,
    cohortMaturity,
    costCoveragePct,
    costedSkus,
    totalSkus,
    summary,
    skuRows: filteredRows,
    overdueOrders,
    weightOvercharges,
    adsSummary,
    topCampaigns,
    topAdSkus,
    stateRtoList,
    trendData,
    reconciliation,
    profitStatus,
    dataDiagnostics: {
      settledOnly,
      totalActiveOrders,
      settledOrders,
      pendingOrders,
      settledPct: cohortMaturity.settledPct,
      fullAccountAds: totalAccountAds,
      missingCostSkus: Math.max(0, totalSkus - costedSkus),
      missingMpFees: summary.netSettlement > 0 && summary.mpFees === 0,
      settlementExceedsNetSales: summary.netSettlement > summary.netSales + 100,
      duplicateOrderRowsMerged: Math.max(0, rawOrderRows.length - mergedOrderMap.size),
      duplicateSaleAmountAvoided: Math.max(
        0,
        rawOrderRows.reduce((a, r) => a + (r.grossSales - Math.abs(r.returnSales)), 0) -
          allRows.reduce((a, r) => a + r.netSales, 0)
      ),
      orphanSkuAdSpend: orphanSkuAds,
      orphanSkuCount,
      costedSkuCount: summary.costedSkuCount,
      uncostedSkuCount: summary.uncostedSkuCount,
      uncostedNetSales: summary.uncostedNetSales,
      uncostedSettlement: summary.uncostedSettlement,
      uncostedAds: summary.uncostedAds,
      uncostedProfitBeforeCogs,
      verifiedNetProfit: summary.verifiedNetProfit,
      verifiedNetProfitAfterLoss: summary.verifiedNetProfitAfterLoss,
      verifiedNetProfitAfterGstEstimate: summary.verifiedNetProfitAfterGstEstimate,
      returnLoss: summary.returnLoss,
      isProfitIncomplete: summary.uncostedSkuCount > 0 || pendingOrders > 0,
      profitAccuracyNotes: [
        summary.uncostedSkuCount > 0
          ? `${summary.uncostedSkuCount} SKU(s) missing cost: real profit will be lower by their COGS.`
          : null,
        summary.mpFees === 0 && summary.netSettlement > 0
          ? "Payment report missing MP fee breakup; settlement may not reflect exact fee components."
          : null,
        orphanSkuAds > 0
          ? `Rs.${Math.round(orphanSkuAds).toLocaleString("en-IN")} ads could not be SKU-mapped to orders in this view (allocated safely).`
          : null,
        pendingOrders > 0
          ? `${pendingOrders} order(s) are pending settlement (profit is pending for them).`
          : null,
      ].filter(Boolean),
    },
  };
}
