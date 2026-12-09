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
  netPnl: number | null;
  ordersList: OrderDetailItem[];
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
  const mergedOrderMap = new Map<string, (typeof rawCombined)[number]>();
  for (const o of rawCombined) {
    const itemKey = normOrderItemId(o.orderItemId);
    const prev = mergedOrderMap.get(itemKey);
    if (!prev) {
      mergedOrderMap.set(itemKey, { ...o, orderItemId: itemKey });
    } else {
      const nextGross = prev.grossSales + o.grossSales;
      const nextReturn = prev.returnSales + o.returnSales;
      const oUpper = o.status.toUpperCase();
      const prevUpper = prev.status.toUpperCase();
      let mergedStatus = prev.status;
      if (
        oUpper === "RTO" ||
        oUpper === "CANCELLED" ||
        oUpper === "RETURNED" ||
        oUpper === "RETURN"
      ) {
        mergedStatus = o.status;
      } else if (
        nextGross > 0 &&
        Math.abs(nextReturn) >= nextGross &&
        prevUpper === "DELIVERED"
      ) {
        mergedStatus = "RETURNED";
      }

      mergedOrderMap.set(itemKey, {
        ...prev,
        orderItemId: itemKey,
        grossSales: nextGross,
        returnSales: nextReturn,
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

    // Only charge full DELIVERED COGS when the order actually has Gross Sales > 0 (never charge ₹500+ product COGS on a ₹14 cashback-only row with ₹0 sales!)
    const hasSaleOrReturn = o.grossSales > 0 || Math.abs(o.returnSales) > 0;
    if (cost && row.cogs !== null && (hasSaleOrReturn || Boolean(settle))) {
      const baseProduct =
        includeTax && !cost.isCostWithGst
          ? cost.productCost * (1 + cost.purchaseGstPct / 100)
          : !includeTax && cost.isCostWithGst
          ? cost.productCost / (1 + cost.purchaseGstPct / 100)
          : cost.productCost;

      let orderCogs = 0;
      if ((status === "DELIVERED" || status === "REPLACEMENT") && o.grossSales > 0) {
        orderCogs = (baseProduct + cost.packagingCost) * o.quantity;
      } else if (status === "RTO" || status === "RETURNED" || status === "RETURN") {
        orderCogs =
          (baseProduct * (cost.returnLossPct / 100) + cost.rtoPackagingLoss) *
          o.quantity;
      }
      row.cogs += orderCogs;

      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? {
        month: dateKey,
        netSales: 0,
        netProfit: 0,
      };
      tPrev.netSales += orderNetSales;
      tPrev.netProfit +=
        (settle ? settle.settlementValue + settle.claimPayment : 0) - orderCogs;
      trendMap.set(dateKey, tPrev);
    } else {
      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? {
        month: dateKey,
        netSales: 0,
        netProfit: 0,
      };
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
      acc.cogs += r.cogs ?? 0;
      acc.verifiedNetProfit += r.netPnl ?? 0;
      acc.totalDispatched += r.totalDispatched;
      acc.deliveredQty += r.deliveredQty;
      acc.rtoQty += r.rtoQty;
      acc.returnQty += r.returnQty;
      acc.replacementQty += r.replacementQty;
      acc.tcs += r.tcs;
      acc.tds += r.tds;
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
      totalDispatched: 0,
      deliveredQty: 0,
      rtoQty: 0,
      returnQty: 0,
      replacementQty: 0,
      tcs: 0,
      tds: 0,
    }
  );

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
    dataDiagnostics: {
      settledOnly,
      totalActiveOrders,
      settledOrders,
      pendingOrders,
      settledPct: cohortMaturity.settledPct,
      fullAccountAds: totalAccountAds,
      missingCostSkus: Math.max(0, totalSkus - costedSkus),
      missingMpFees: summary.netSettlement > 0 && summary.mpFees === 0,
    },
  };
}
