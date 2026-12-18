import {
  computeAccountPnl,
  fetchAccountRawData,
  type DetailedOrderItem,
  type SkuPnlRow,
} from "@/lib/pnl-engine";

export type AdVerdict = "scale" | "optimize" | "stop" | "monitor";

export interface DecisionThresholds {
  maxReturnPct: number;
  minProfitMarginPct: number;
  zeroSalesSpend: number;
}

export interface NetEarningsOptions {
  accountId: string;
  month?: string; // "all" or "YYYY-MM"
  dateMode?: "order" | "settlement";
  settledOnly?: boolean;
  thresholds?: Partial<DecisionThresholds>;
}

export interface SkuEarningRow {
  sku: string;
  fsn: string | null;
  productName: string;
  hasCost: boolean;
  totalDispatched: number;
  deliveredQty: number;
  rtoQty: number;
  returnQty: number;
  cancelQty: number;
  returnRatePct: number;
  grossSales: number;
  returnSales: number;
  netSales: number;
  bankSettlement: number;
  claimPayment: number;
  mpFees: number;
  taxCredits: number;
  adsCost: number;
  adGstCredit: number;
  adViews: number;
  adClicks: number;
  adUnits: number;
  adRevenue: number;
  tacosPct: number;
  roas: number;
  cogs: number | null;
  preCogsEarning: number;
  netProfit: number | null;
  marginPct: number;
  shareOfEarningsPct: number;
  paidOrdersCount: number;
  organicOrdersCount: number;
  isPositive: boolean;
}

export interface FsnEarningRow {
  fsnKey: string;
  displayFsn: string;
  fsnMissing: boolean;
  productTitle: string;
  skus: string[];
  skuCount: number;
  totalDispatched: number;
  deliveredQty: number;
  rtoQty: number;
  returnQty: number;
  cancelQty: number;
  returnRatePct: number;
  grossSales: number;
  returnSales: number;
  netSales: number;
  bankSettlement: number;
  claimPayment: number;
  taxCredits: number;
  adsCost: number;
  adViews: number;
  adClicks: number;
  adUnits: number;
  adRevenue: number;
  tacosPct: number;
  roas: number;
  cogs: number | null;
  hasAllCosts: boolean;
  costedSkus: number;
  totalSkus: number;
  preCogsEarning: number;
  netProfit: number | null;
  marginPct: number;
  isPositive: boolean;
}

export interface OrderEarningRow {
  orderId: string;
  orderItemId: string;
  orderDate: string;
  sku: string;
  fsn: string | null;
  productTitle: string | null;
  status: string;
  quantity: number;
  fulfilmentSource: string | null;
  state: string | null;
  grossSales: number;
  returnSales: number;
  netSales: number;
  settled: boolean;
  settlementDate: string | null;
  bankSettlement: number;
  claimPayment: number;
  mpFees: number;
  taxCredits: number;
  outputGst: number;
  cogs: number | null;
  allocatedAdsCost: number;
  isAdAttributed: boolean;
  adAttributionMode: "campaign_order_report" | "allocated_sku_avg" | "none";
  attributionType: string | null;
  adCampaigns: string[];
  reportedAdRevenue: number;
  preCogsNetEarning: number;
  netProfit: number | null;
  isPositive: boolean;
}

export interface AdSkuDeepRow {
  sku: string;
  fsn: string | null;
  productName: string;
  hasCost: boolean;
  views: number;
  clicks: number;
  ctrPct: number;
  adUnits: number;
  cvrPct: number;
  cpc: number;
  adSpend: number;
  adGstCredit: number;
  adRevenue: number;
  directRoas: number;
  acosPct: number;
  tacosPct: number;
  totalOrders: number;
  deliveredQty: number;
  returnRtoQty: number;
  returnRatePct: number;
  skuNetSales: number;
  skuBankSettlement: number;
  skuTaxCredits: number;
  skuCogs: number | null;
  preCogsAfterAds: number;
  trueNetAfterAds: number | null;
  effectiveProfit: number;
  marginPct: number;
  paidOrdersCount: number;
  organicOrdersCount: number;
  verdict: AdVerdict;
  verdictLabel: string;
  reason: string;
}

export interface AdCampaignDeepRow {
  campaignName: string;
  reportType: string;
  skuCount: number;
  skus: string[];
  views: number;
  clicks: number;
  ctrPct: number;
  adUnits: number;
  cvrPct: number;
  adSpend: number;
  adRevenue: number;
  roas: number;
  acosPct: number;
  avgReturnRatePct: number;
  zeroSalesSpend: number;
  linkedSkuProfit: number;
  hasCostCoverage: boolean;
  paidOrdersCount: number;
  verdict: AdVerdict;
  verdictLabel: string;
  reason: string;
}

function normKey(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^SKU:\s*/i, "")
    .trim()
    .toLowerCase();
}

function normId(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^"+|"+$/g, "")
    .replace(/^(OI|OD):\s*/i, "")
    .trim();
}

function monthRange(ym: string): { startDate?: string; endDate?: string } {
  if (!ym || ym === "all" || !/^\d{4}-\d{2}$/.test(ym)) return {};
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    startDate: `${ym}-01`,
    endDate: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

function evaluateAdVerdict(params: {
  adSpend: number;
  adUnits: number;
  skuNetSales: number;
  preAdsProfit: number;
  effectiveProfit: number;
  returnRatePct: number;
  marginPct: number;
  hasCost: boolean;
  thresholds: DecisionThresholds;
}): { verdict: AdVerdict; label: string; reason: string } {
  const {
    adSpend,
    adUnits,
    skuNetSales,
    preAdsProfit,
    effectiveProfit,
    returnRatePct,
    marginPct,
    hasCost,
    thresholds,
  } = params;
  const basisNote = hasCost ? "" : " (Pre-COGS estimate)";

  if (adSpend <= 0) {
    if (effectiveProfit > 0) {
      return {
        verdict: "monitor",
        label: "No Ad Spend (Organic +)",
        reason: `₹0 ad spend; generated +₹${Math.round(effectiveProfit).toLocaleString("en-IN")} organically${basisNote}.`,
      };
    }
    return {
      verdict: "monitor",
      label: "No Ad Spend",
      reason: `₹0 ad spend recorded in this period (no ad budget burned).`,
    };
  }

  if (adSpend >= thresholds.zeroSalesSpend && adUnits === 0 && skuNetSales <= 0) {
    return {
      verdict: "stop",
      label: "Stop / Pause",
      reason: `₹${Math.round(adSpend).toLocaleString("en-IN")} spent with 0 attributed orders and ₹0 net sales.`,
    };
  }
  if (adSpend >= thresholds.zeroSalesSpend && adUnits === 0 && effectiveProfit < 0) {
    return {
      verdict: "stop",
      label: "Stop / Pause",
      reason: `Zero-sales ad burn (₹${Math.round(adSpend).toLocaleString("en-IN")} spend, 0 ad units) on a losing SKU${basisNote}.`,
    };
  }
  if (returnRatePct >= thresholds.maxReturnPct && effectiveProfit < 0) {
    return {
      verdict: "stop",
      label: "Stop / Pause",
      reason: `High Return/RTO trap (${returnRatePct.toFixed(0)}% returns) is turning ad spend into net loss${basisNote}.`,
    };
  }
  if (preAdsProfit <= 0 && effectiveProfit < 0) {
    if (adUnits === 0 && skuNetSales <= 0 && adSpend < thresholds.zeroSalesSpend) {
      return {
        verdict: "optimize",
        label: "Optimize / Watch",
        reason: `Early zero-sales spend (₹${Math.round(adSpend).toLocaleString("en-IN")}, below ₹${Math.round(thresholds.zeroSalesSpend)} limit) — watch or pause if no conversions.`,
      };
    }
    return {
      verdict: "stop",
      label: "Stop / Pause",
      reason: hasCost
        ? `Product loses money even before Ads (${marginPct.toFixed(1)}% net margin) — fix pricing/COGS before running ads.`
        : `Negative before Ads (${returnRatePct.toFixed(0)}% Return/RTO) plus ₹${Math.round(adSpend).toLocaleString("en-IN")} Ad Spend${basisNote}.`,
    };
  }
  if (effectiveProfit < 0) {
    return {
      verdict: "optimize",
      label: "Optimize / Lower Bids",
      reason: `Positive before Ads (+₹${Math.round(preAdsProfit).toLocaleString("en-IN")}), but ₹${Math.round(adSpend).toLocaleString("en-IN")} Ad Spend pushed net negative${basisNote}.`,
    };
  }
  if (returnRatePct >= thresholds.maxReturnPct) {
    return {
      verdict: "optimize",
      label: "Optimize / Watch Returns",
      reason: `Currently positive${basisNote}, but ${returnRatePct.toFixed(0)}% Return/RTO is above your ${thresholds.maxReturnPct}% safety limit.`,
    };
  }
  if (marginPct >= thresholds.minProfitMarginPct && effectiveProfit > 0) {
    return {
      verdict: "scale",
      label: "Continue / Scale",
      reason: `Winner${basisNote}: +₹${Math.round(effectiveProfit).toLocaleString("en-IN")} earning (${marginPct.toFixed(1)}% margin, ${returnRatePct.toFixed(0)}% returns).`,
    };
  }
  return {
    verdict: "monitor",
    label: "Continue (Tight Margin)",
    reason: `Slightly positive${basisNote} (${marginPct.toFixed(1)}% margin, target ${thresholds.minProfitMarginPct}%+). Keep daily budget capped.`,
  };
}

/** Computes month-scoped Net Earnings breakdown (SKU, FSN, Order) and deep Ads Continue/Stop analysis. */
export async function computeNetEarningsDeepDive(opts: NetEarningsOptions) {
  const selectedMonth = opts.month || "all";
  const dateMode = opts.dateMode === "settlement" ? "settlement" : "order";
  const settledOnly = Boolean(opts.settledOnly);
  const thresholds: DecisionThresholds = {
    maxReturnPct: Math.max(5, Math.min(90, Number(opts.thresholds?.maxReturnPct ?? 30))),
    minProfitMarginPct: Math.max(0, Math.min(60, Number(opts.thresholds?.minProfitMarginPct ?? 5))),
    zeroSalesSpend: Math.max(50, Number(opts.thresholds?.zeroSalesSpend ?? 500)),
  };

  const { startDate, endDate } = monthRange(selectedMonth);
  const preloaded = await fetchAccountRawData(opts.accountId);

  const base = await computeAccountPnl({
    accountId: opts.accountId,
    startDate,
    endDate,
    dateMode,
    adsMode: "sku",
    settledOnly,
    includeOrderDetails: true,
    preloaded,
  });

  // Resolve SKU alias lookup & SKU -> FSN enrichment across all loaded orders + ad orders
  const aliasMap = new Map<string, string>();
  for (const a of preloaded.aliasRows || []) {
    const from = normKey(a.aliasSku);
    const to = normKey(a.canonicalSku);
    if (from && to) aliasMap.set(from, to);
  }
  const resolveSku = (sku: string | null | undefined) => {
    const k = normKey(sku);
    return k ? aliasMap.get(k) || k : "";
  };

  const skuToFsn = new Map<string, string>();
  const skuToTitle = new Map<string, string>();
  for (const o of preloaded.allRawOrders) {
    const k = resolveSku(o.sku);
    if (!k) continue;
    if (o.fsn && !skuToFsn.has(k)) skuToFsn.set(k, String(o.fsn).trim().toUpperCase());
    if (o.productTitle && !skuToTitle.has(k)) skuToTitle.set(k, String(o.productTitle).trim());
  }
  for (const ao of preloaded.allAdOrders || []) {
    const k = resolveSku(ao.sku);
    if (k && ao.fsn && !skuToFsn.has(k)) {
      skuToFsn.set(k, String(ao.fsn).trim().toUpperCase());
    }
  }

  // Index Campaign Order Report rows (`fk_ad_orders`) filtered to same date window when possible, or matching order IDs
  const adOrdersByItem = new Map<string, (typeof preloaded.allAdOrders)[number][]>();
  const adOrdersByOrder = new Map<string, (typeof preloaded.allAdOrders)[number][]>();
  for (const ao of preloaded.allAdOrders || []) {
    if (ao.orderItemId) {
      const k = normId(ao.orderItemId);
      const arr = adOrdersByItem.get(k) ?? [];
      arr.push(ao);
      adOrdersByItem.set(k, arr);
    }
    if (ao.orderId) {
      const k = normId(ao.orderId);
      const arr = adOrdersByOrder.get(k) ?? [];
      arr.push(ao);
      adOrdersByOrder.set(k, arr);
    }
  }

  // Per-SKU traffic/funnel rollup from PLA + PCA adsReports inside the active period
  const adReportRows = base.filteredAdRows ?? [];
  const adTrafficBySku = new Map<
    string,
    { views: number; clicks: number; units: number; spend: number; revenue: number; gstCredit: number }
  >();
  const campaignBuckets = new Map<
    string,
    {
      campaignName: string;
      reportType: string;
      skus: Set<string>;
      views: number;
      clicks: number;
      units: number;
      spend: number;
      revenue: number;
      zeroSalesSpend: number;
    }
  >();

  let plaReportSpend = 0;
  let pcaReportSpend = 0;
  let plaAdGstCredit = 0;

  for (const a of adReportRows) {
    if (a.reportType === "PCA") pcaReportSpend += a.adSpend;
    else plaReportSpend += a.adSpend;
    plaAdGstCredit += a.adGstCredit || 0;

    const cName = a.campaignName || "Unnamed Campaign";
    const cPrev = campaignBuckets.get(cName) ?? {
      campaignName: cName,
      reportType: a.reportType || "PLA",
      skus: new Set<string>(),
      views: 0,
      clicks: 0,
      units: 0,
      spend: 0,
      revenue: 0,
      zeroSalesSpend: 0,
    };
    cPrev.views += a.views;
    cPrev.clicks += a.clicks;
    cPrev.units += a.unitsSold;
    cPrev.spend += a.adSpend;
    cPrev.revenue += a.adRevenue;
    if (a.adSpend > 0 && a.unitsSold === 0 && a.adRevenue <= 0) {
      cPrev.zeroSalesSpend += a.adSpend;
    }
    if (a.sku) {
      const sk = resolveSku(a.sku);
      if (sk) cPrev.skus.add(sk);
      const tPrev = adTrafficBySku.get(sk) ?? {
        views: 0,
        clicks: 0,
        units: 0,
        spend: 0,
        revenue: 0,
        gstCredit: 0,
      };
      tPrev.views += a.views;
      tPrev.clicks += a.clicks;
      tPrev.units += a.unitsSold;
      tPrev.spend += a.adSpend;
      tPrev.revenue += a.adRevenue;
      tPrev.gstCredit += a.adGstCredit;
      adTrafficBySku.set(sk, tPrev);
    }
    campaignBuckets.set(cName, cPrev);
  }

  // Group raw order details by SKU so we allocate SKU ads + clamp output GST identically to SkuPnlRow
  const skuByKey = new Map<string, SkuPnlRow>();
  for (const s of base.skuRows) {
    skuByKey.set(resolveSku(s.sku), s);
  }

  const ordersBySku = new Map<string, DetailedOrderItem[]>();
  for (const d of base.detailedOrders ?? []) {
    const arr = ordersBySku.get(d.skuKey) ?? [];
    arr.push(d);
    ordersBySku.set(d.skuKey, arr);
  }

  const orderEarnings: OrderEarningRow[] = [];
  const paidCountBySku = new Map<string, number>();
  const organicCountBySku = new Map<string, number>();
  const paidCountByCampaign = new Map<string, number>();
  let totalMatchedAdOrders = 0;

  for (const [skuKey, items] of ordersBySku.entries()) {
    const skuRow = skuByKey.get(skuKey);
    const totalSkuAds = skuRow?.adsCost ?? 0;

    // Match fk_ad_orders to each order item
    const matchedMeta = items.map((item) => {
      const byItem = adOrdersByItem.get(normId(item.orderItemId)) ?? [];
      const byOrder = adOrdersByOrder.get(normId(item.orderId)) ?? [];
      const candidates = byItem.length > 0 ? byItem : byOrder;
      const filteredCandidates = candidates.filter((ao) => {
        if (byItem.length > 0) return true;
        if (!ao.sku && !ao.fsn) return true;
        if (ao.sku && resolveSku(ao.sku) === skuKey) return true;
        if (ao.fsn && item.fsn && ao.fsn.toUpperCase() === item.fsn.toUpperCase()) return true;
        return false;
      });
      const activeMatches = filteredCandidates.length > 0 ? filteredCandidates : byOrder.filter((ao) => !ao.sku);
      return {
        item,
        matches: activeMatches,
      };
    });

    const skuHasOrderAdData = matchedMeta.some((m) => m.matches.length > 0);

    // Compute weights so sum(allocatedAdsCost across items) === totalSkuAds (100% reconciliation)
    const weights = matchedMeta.map(({ item, matches }) => {
      if (item.isCancelled) return 0;
      if (skuHasOrderAdData) {
        if (matches.length === 0) return 0;
        const explicitSpend = matches.reduce((s, a) => s + Math.max(0, a.adSpend || 0), 0);
        if (explicitSpend > 0) return explicitSpend;
        const rev = matches.reduce((s, a) => s + Math.max(0, a.adRevenue || 0), 0);
        if (rev > 0) return rev;
        return Math.max(1, item.grossSales || item.quantity);
      }
      return Math.max(0, item.grossSales) > 0 ? item.grossSales : Math.max(1, item.quantity);
    });
    const weightSum = weights.reduce((a, b) => a + b, 0);

    // Output GST reconciliation matches SkuPnlRow.estimatedOutputGst (>= 0 clamp)
    const rawOutGstSum = items.reduce((a, it) => a + (it.outputGst || 0), 0);
    const skuOutGst = skuRow?.estimatedOutputGst ?? Math.max(0, rawOutGstSum);
    const outGstScale = rawOutGstSum > 0 ? skuOutGst / rawOutGstSum : 0;

    for (let idx = 0; idx < matchedMeta.length; idx++) {
      const { item, matches } = matchedMeta[idx];
      const isPaid = matches.length > 0;
      if (isPaid) {
        totalMatchedAdOrders += 1;
        paidCountBySku.set(skuKey, (paidCountBySku.get(skuKey) ?? 0) + 1);
      } else if (!item.isCancelled) {
        organicCountBySku.set(skuKey, (organicCountBySku.get(skuKey) ?? 0) + 1);
      }

      const campaigns = Array.from(
        new Set(matches.map((m) => m.campaignName).filter(Boolean) as string[])
      );
      for (const c of campaigns) {
        paidCountByCampaign.set(c, (paidCountByCampaign.get(c) ?? 0) + 1);
      }

      const allocatedAdsCost =
        totalSkuAds > 0
          ? weightSum > 0
            ? totalSkuAds * (weights[idx] / weightSum)
            : totalSkuAds / Math.max(1, items.length)
          : 0;
      const adjOutGst = rawOutGstSum > 0 ? item.outputGst * outGstScale : 0;
      const preCogsNetEarning = item.bankSettlement + item.taxCredits - allocatedAdsCost;
      const netProfit =
        item.cogs !== null
          ? item.bankSettlement + item.taxCredits - adjOutGst - allocatedAdsCost - item.cogs
          : null;

      const resolvedFsn = item.fsn || matches.find((m) => m.fsn)?.fsn || skuToFsn.get(skuKey) || null;
      const resolvedTitle = item.productTitle || skuToTitle.get(skuKey) || null;
      const effective = netProfit ?? preCogsNetEarning;

      orderEarnings.push({
        orderId: item.orderId,
        orderItemId: item.orderItemId,
        orderDate: item.orderDate,
        sku: item.sku,
        fsn: resolvedFsn,
        productTitle: resolvedTitle,
        status: item.status,
        quantity: item.quantity,
        fulfilmentSource: item.fulfilmentSource,
        state: item.state,
        grossSales: item.grossSales,
        returnSales: item.returnSales,
        netSales: item.netSales,
        settled: item.settled,
        settlementDate: item.settlementDate,
        bankSettlement: item.bankSettlement,
        claimPayment: item.claimPayment,
        mpFees: item.mpFees,
        taxCredits: item.taxCredits,
        outputGst: adjOutGst,
        cogs: item.cogs,
        allocatedAdsCost,
        isAdAttributed: isPaid,
        adAttributionMode: isPaid
          ? "campaign_order_report"
          : allocatedAdsCost > 0
          ? "allocated_sku_avg"
          : "none",
        attributionType: isPaid
          ? matches[0]?.attributionType || "Paid"
          : !skuHasOrderAdData && allocatedAdsCost > 0
          ? "SKU Avg"
          : "Organic",
        adCampaigns: campaigns,
        reportedAdRevenue: matches.reduce((s, m) => s + (m.adRevenue || 0), 0),
        preCogsNetEarning,
        netProfit,
        isPositive: effective >= 0,
      });
    }
  }

  // Sort orders: newest first, or highest impact
  orderEarnings.sort((a, b) => (b.orderDate || "").localeCompare(a.orderDate || ""));

  // Build SKU Earnings Leaderboard
  const totalPositivePreCogs = Math.max(
    1,
    base.skuRows.reduce((acc, r) => {
      const tc = -(r.tcs || 0) - (r.tds || 0) + (r.flipkartGstCredit || 0);
      const val = r.netPnl ?? (r.netSettlement + tc - r.adsCost);
      return acc + (val > 0 ? val : 0);
    }, 0)
  );

  const skuEarnings: SkuEarningRow[] = base.skuRows.map((r) => {
    const skuKey = resolveSku(r.sku);
    const fsn = r.fsn || skuToFsn.get(skuKey) || null;
    const productName = r.productName || skuToTitle.get(skuKey) || "";
    const taxCredits = -(r.tcs || 0) - (r.tds || 0) + (r.flipkartGstCredit || 0);
    const preCogsEarning = r.netSettlement + taxCredits - r.adsCost;
    const effective = r.netPnl ?? preCogsEarning;
    const traffic = adTrafficBySku.get(skuKey);
    const adRevenue = traffic?.revenue ?? 0;
    const adSpendUsed = r.adsCost;
    const returnRatePct =
      r.totalDispatched > 0 ? ((r.rtoQty + r.returnQty) / r.totalDispatched) * 100 : 0;

    return {
      sku: r.sku,
      fsn,
      productName,
      hasCost: r.cogs !== null,
      totalDispatched: r.totalDispatched,
      deliveredQty: r.deliveredQty,
      rtoQty: r.rtoQty,
      returnQty: r.returnQty,
      cancelQty: r.cancelQty,
      returnRatePct,
      grossSales: r.grossSales,
      returnSales: r.returnSales,
      netSales: r.netSales,
      bankSettlement: r.netSettlement,
      claimPayment: r.claimPayment,
      mpFees: r.mpFees,
      taxCredits,
      adsCost: adSpendUsed,
      adGstCredit: r.adGstCredit,
      adViews: traffic?.views ?? 0,
      adClicks: traffic?.clicks ?? 0,
      adUnits: traffic?.units ?? 0,
      adRevenue,
      tacosPct: r.netSales > 0 ? (adSpendUsed / r.netSales) * 100 : 0,
      roas: adSpendUsed > 0 ? adRevenue / adSpendUsed : 0,
      cogs: r.cogs,
      preCogsEarning,
      netProfit: r.netPnl,
      marginPct: r.netSales > 0 ? (effective / r.netSales) * 100 : 0,
      shareOfEarningsPct: effective > 0 ? (effective / totalPositivePreCogs) * 100 : 0,
      paidOrdersCount: paidCountBySku.get(skuKey) ?? 0,
      organicOrdersCount: organicCountBySku.get(skuKey) ?? 0,
      isPositive: effective >= 0,
    };
  });

  skuEarnings.sort((a, b) => (b.netProfit ?? b.preCogsEarning) - (a.netProfit ?? a.preCogsEarning));

  // Build FSN Rollup (merges Flipkart + Shopsy / variant SKUs sharing one FSN)
  const fsnMap = new Map<
    string,
    {
      fsnKey: string;
      displayFsn: string;
      fsnMissing: boolean;
      productTitle: string;
      skus: Set<string>;
      totalDispatched: number;
      deliveredQty: number;
      rtoQty: number;
      returnQty: number;
      cancelQty: number;
      grossSales: number;
      returnSales: number;
      netSales: number;
      bankSettlement: number;
      claimPayment: number;
      taxCredits: number;
      adsCost: number;
      adViews: number;
      adClicks: number;
      adUnits: number;
      adRevenue: number;
      cogsSum: number;
      costedSkus: number;
      totalSkus: number;
      netProfitSum: number;
      preCogsEarning: number;
    }
  >();

  for (const s of skuEarnings) {
    const fsnKey = s.fsn ? `FSN:${s.fsn}` : `UNMAPPED:${normKey(s.sku)}`;
    const prev = fsnMap.get(fsnKey) ?? {
      fsnKey,
      displayFsn: s.fsn || `No FSN (${s.sku})`,
      fsnMissing: !s.fsn,
      productTitle: s.productName || s.sku,
      skus: new Set<string>(),
      totalDispatched: 0,
      deliveredQty: 0,
      rtoQty: 0,
      returnQty: 0,
      cancelQty: 0,
      grossSales: 0,
      returnSales: 0,
      netSales: 0,
      bankSettlement: 0,
      claimPayment: 0,
      taxCredits: 0,
      adsCost: 0,
      adViews: 0,
      adClicks: 0,
      adUnits: 0,
      adRevenue: 0,
      cogsSum: 0,
      costedSkus: 0,
      totalSkus: 0,
      netProfitSum: 0,
      preCogsEarning: 0,
    };
    prev.skus.add(s.sku);
    if (!prev.productTitle && s.productName) prev.productTitle = s.productName;
    prev.totalDispatched += s.totalDispatched;
    prev.deliveredQty += s.deliveredQty;
    prev.rtoQty += s.rtoQty;
    prev.returnQty += s.returnQty;
    prev.cancelQty += s.cancelQty;
    prev.grossSales += s.grossSales;
    prev.returnSales += s.returnSales;
    prev.netSales += s.netSales;
    prev.bankSettlement += s.bankSettlement;
    prev.claimPayment += s.claimPayment;
    prev.taxCredits += s.taxCredits;
    prev.adsCost += s.adsCost;
    prev.adViews += s.adViews;
    prev.adClicks += s.adClicks;
    prev.adUnits += s.adUnits;
    prev.adRevenue += s.adRevenue;
    prev.preCogsEarning += s.preCogsEarning;
    prev.totalSkus += 1;
    if (s.hasCost && s.cogs !== null && s.netProfit !== null) {
      prev.costedSkus += 1;
      prev.cogsSum += s.cogs;
      prev.netProfitSum += s.netProfit;
    }
    fsnMap.set(fsnKey, prev);
  }

  const fsnEarnings: FsnEarningRow[] = Array.from(fsnMap.values())
    .map((f) => {
      const hasAllCosts = f.totalSkus > 0 && f.costedSkus === f.totalSkus;
      const netProfit = f.costedSkus > 0 ? f.netProfitSum : null;
      const effective = hasAllCosts && netProfit !== null ? netProfit : f.preCogsEarning;
      const returnRatePct =
        f.totalDispatched > 0 ? ((f.rtoQty + f.returnQty) / f.totalDispatched) * 100 : 0;
      return {
        fsnKey: f.fsnKey,
        displayFsn: f.displayFsn,
        fsnMissing: f.fsnMissing,
        productTitle: f.productTitle,
        skus: Array.from(f.skus),
        skuCount: f.skus.size,
        totalDispatched: f.totalDispatched,
        deliveredQty: f.deliveredQty,
        rtoQty: f.rtoQty,
        returnQty: f.returnQty,
        cancelQty: f.cancelQty,
        returnRatePct,
        grossSales: f.grossSales,
        returnSales: f.returnSales,
        netSales: f.netSales,
        bankSettlement: f.bankSettlement,
        claimPayment: f.claimPayment,
        taxCredits: f.taxCredits,
        adsCost: f.adsCost,
        adViews: f.adViews,
        adClicks: f.adClicks,
        adUnits: f.adUnits,
        adRevenue: f.adRevenue,
        tacosPct: f.netSales > 0 ? (f.adsCost / f.netSales) * 100 : 0,
        roas: f.adsCost > 0 ? f.adRevenue / f.adsCost : 0,
        cogs: f.costedSkus > 0 ? f.cogsSum : null,
        hasAllCosts,
        costedSkus: f.costedSkus,
        totalSkus: f.totalSkus,
        preCogsEarning: f.preCogsEarning,
        netProfit: hasAllCosts ? netProfit : null,
        marginPct: f.netSales > 0 ? (effective / f.netSales) * 100 : 0,
        isPositive: effective >= 0,
      };
    })
    .sort((a, b) => (b.netProfit ?? b.preCogsEarning) - (a.netProfit ?? a.preCogsEarning));

  // Build Deep Ads SKU Matrix (all SKUs present in Ads Reports OR having allocated adsCost > 0)
  const skuEarningMap = new Map(skuEarnings.map((r) => [resolveSku(r.sku), r]));
  const allAdSkuKeys = new Set<string>([
    ...adTrafficBySku.keys(),
    ...skuEarnings.filter((r) => r.adsCost > 0).map((r) => resolveSku(r.sku)),
  ]);

  const skuAds: AdSkuDeepRow[] = Array.from(allAdSkuKeys)
    .map((sk) => {
      const sRow = skuEarningMap.get(sk);
      const tRow = adTrafficBySku.get(sk);
      const views = tRow?.views ?? 0;
      const clicks = tRow?.clicks ?? 0;
      const adUnits = tRow?.units ?? 0;
      const adSpend = (tRow?.spend ?? 0) > 0 ? tRow!.spend : sRow?.adsCost ?? 0;
      const adRevenue = tRow?.revenue ?? 0;
      const adGstCredit = tRow?.gstCredit ?? sRow?.adGstCredit ?? adSpend * 0.18;
      const skuNetSales = sRow?.netSales ?? 0;
      const skuBankSettlement = sRow?.bankSettlement ?? 0;
      const skuTaxCredits = sRow?.taxCredits ?? 0;
      const skuCogs = sRow?.cogs ?? null;
      const hasCost = Boolean(sRow?.hasCost);
      const returnRtoQty = (sRow?.rtoQty ?? 0) + (sRow?.returnQty ?? 0);
      const totalOrders = sRow?.totalDispatched ?? 0;
      const returnRatePct = sRow?.returnRatePct ?? 0;

      // For orphan ad SKUs with 0 orders in period, their net after ads is -adSpend!
      const preCogsAfterAds = sRow ? sRow.preCogsEarning : -adSpend;
      const trueNetAfterAds = sRow?.netProfit ?? (totalOrders === 0 ? -adSpend : null);
      const effectiveProfit = hasCost && trueNetAfterAds !== null ? trueNetAfterAds : preCogsAfterAds;
      const preAdsProfit = effectiveProfit + adSpend;
      const denom = Math.max(skuNetSales, adRevenue, 1);
      const marginPct = skuNetSales > 0 || adRevenue > 0 ? (effectiveProfit / denom) * 100 : -100;

      const decision = evaluateAdVerdict({
        adSpend,
        adUnits,
        skuNetSales,
        preAdsProfit,
        effectiveProfit,
        returnRatePct,
        marginPct,
        hasCost,
        thresholds,
      });

      return {
        sku: sRow?.sku || sk.toUpperCase(),
        fsn: sRow?.fsn || skuToFsn.get(sk) || null,
        productName: sRow?.productName || skuToTitle.get(sk) || "",
        hasCost,
        views,
        clicks,
        ctrPct: views > 0 ? (clicks / views) * 100 : 0,
        adUnits,
        cvrPct: clicks > 0 ? (adUnits / clicks) * 100 : 0,
        cpc: clicks > 0 ? adSpend / clicks : 0,
        adSpend,
        adGstCredit,
        adRevenue,
        directRoas: adSpend > 0 ? adRevenue / adSpend : 0,
        acosPct: adRevenue > 0 ? (adSpend / adRevenue) * 100 : adSpend > 0 ? 999 : 0,
        tacosPct: skuNetSales > 0 ? (adSpend / skuNetSales) * 100 : adSpend > 0 ? 999 : 0,
        totalOrders,
        deliveredQty: sRow?.deliveredQty ?? 0,
        returnRtoQty,
        returnRatePct,
        skuNetSales,
        skuBankSettlement,
        skuTaxCredits,
        skuCogs,
        preCogsAfterAds,
        trueNetAfterAds,
        effectiveProfit,
        marginPct,
        paidOrdersCount: paidCountBySku.get(sk) ?? 0,
        organicOrdersCount: organicCountBySku.get(sk) ?? 0,
        verdict: decision.verdict,
        verdictLabel: decision.label,
        reason: decision.reason,
      };
    })
    .filter((r) => r.adSpend > 0 || r.views > 0 || r.clicks > 0)
    .sort((a, b) => b.adSpend - a.adSpend);

  // Build Campaign Decision Table
  const campaignAds: AdCampaignDeepRow[] = Array.from(campaignBuckets.values())
    .map((c) => {
      const skuList = Array.from(c.skus);
      const linked = skuList.map((k) => skuEarningMap.get(k)).filter(Boolean) as SkuEarningRow[];
      const dispatchedSum = linked.reduce((a, r) => a + r.totalDispatched, 0);
      const returnedSum = linked.reduce((a, r) => a + r.rtoQty + r.returnQty, 0);
      const avgReturnRatePct = dispatchedSum > 0 ? (returnedSum / dispatchedSum) * 100 : 0;
      const linkedSales = linked.reduce((a, r) => a + r.netSales, 0);
      const linkedSkuProfit = linked.reduce(
        (a, r) => a + (r.netProfit ?? r.preCogsEarning),
        0
      );
      const hasCostCoverage = linked.length > 0 && linked.every((r) => r.hasCost);
      const effectiveProfit = linked.length > 0 ? linkedSkuProfit : c.revenue - c.spend;
      const denom = Math.max(linkedSales, c.revenue, 1);
      const marginPct = linkedSales > 0 || c.revenue > 0 ? (effectiveProfit / denom) * 100 : -100;

      const decision = evaluateAdVerdict({
        adSpend: c.spend,
        adUnits: c.units,
        skuNetSales: linkedSales > 0 ? linkedSales : c.revenue,
        preAdsProfit: effectiveProfit + c.spend,
        effectiveProfit,
        returnRatePct: avgReturnRatePct,
        marginPct,
        hasCost: hasCostCoverage,
        thresholds,
      });

      return {
        campaignName: c.campaignName,
        reportType: c.reportType,
        skuCount: skuList.length,
        skus: skuList.map((k) => skuEarningMap.get(k)?.sku || k.toUpperCase()),
        views: c.views,
        clicks: c.clicks,
        ctrPct: c.views > 0 ? (c.clicks / c.views) * 100 : 0,
        adUnits: c.units,
        cvrPct: c.clicks > 0 ? (c.units / c.clicks) * 100 : 0,
        adSpend: c.spend,
        adRevenue: c.revenue,
        roas: c.spend > 0 ? c.revenue / c.spend : 0,
        acosPct: c.revenue > 0 ? (c.spend / c.revenue) * 100 : c.spend > 0 ? 999 : 0,
        avgReturnRatePct,
        zeroSalesSpend: c.zeroSalesSpend,
        linkedSkuProfit,
        hasCostCoverage,
        paidOrdersCount: paidCountByCampaign.get(c.campaignName) ?? 0,
        verdict: decision.verdict,
        verdictLabel: decision.label,
        reason: decision.reason,
      };
    })
    .sort((a, b) => b.adSpend - a.adSpend);

  // Paid vs Organic Order comparison
  const hasCampaignOrderReport = (preloaded.allAdOrders || []).length > 0;
  const activeOrders = orderEarnings.filter((o) => o.status.toUpperCase() !== "CANCELLED");
  const paidOrdersList = activeOrders.filter((o) => o.isAdAttributed);
  const organicOrdersList = activeOrders.filter((o) => !o.isAdAttributed);
  const calcSplitStats = (list: OrderEarningRow[]) => {
    const count = list.length;
    const netSales = list.reduce((a, o) => a + o.netSales, 0);
    const settlement = list.reduce((a, o) => a + o.bankSettlement, 0);
    const returns = list.filter((o) => {
      const st = o.status.toUpperCase();
      return st === "RTO" || st === "RETURNED" || st === "RETURN" || st === "RETURN_REQUESTED";
    }).length;
    const earning = list.reduce((a, o) => a + (o.netProfit ?? o.preCogsNetEarning), 0);
    return {
      count,
      netSales,
      settlement,
      returnRatePct: count > 0 ? (returns / count) * 100 : 0,
      earning,
    };
  };
  const paidSplit = calcSplitStats(paidOrdersList);
  const organicSplit = calcSplitStats(organicOrdersList);

  const verdictCounts = skuAds.reduce(
    (acc, r) => {
      acc[r.verdict] += 1;
      return acc;
    },
    { scale: 0, optimize: 0, stop: 0, monitor: 0 }
  );

  // Previous month delta when viewing a single month
  let monthDelta: {
    prevMonth: string;
    netSalesDelta: number;
    actualEarningsDelta: number;
    ordersDelta: number;
    returnRatePct: number;
    prevReturnRatePct: number;
    returnRateDelta: number;
    adsSpendDelta: number;
  } | null = null;

  const activeReturnRatePct =
    base.summary.totalDispatched > 0
      ? ((base.summary.rtoQty + base.summary.returnQty) / base.summary.totalDispatched) * 100
      : 0;

  if (selectedMonth !== "all") {
    const ascMonths = [...base.availableMonths].sort((a, b) => a.localeCompare(b));
    const idx = ascMonths.indexOf(selectedMonth);
    if (idx > 0) {
      const prevMo = ascMonths[idx - 1];
      const prevRange = monthRange(prevMo);
      const prevRes = await computeAccountPnl({
        accountId: opts.accountId,
        startDate: prevRange.startDate,
        endDate: prevRange.endDate,
        dateMode,
        adsMode: "sku",
        settledOnly,
        preloaded,
      });
      const prevRetRate =
        prevRes.summary.totalDispatched > 0
          ? ((prevRes.summary.rtoQty + prevRes.summary.returnQty) / prevRes.summary.totalDispatched) * 100
          : 0;
      monthDelta = {
        prevMonth: prevMo,
        netSalesDelta: base.summary.netSales - prevRes.summary.netSales,
        actualEarningsDelta: base.summary.actualEarnings - prevRes.summary.actualEarnings,
        ordersDelta: base.summary.totalDispatched - prevRes.summary.totalDispatched,
        returnRatePct: activeReturnRatePct,
        prevReturnRatePct: prevRetRate,
        returnRateDelta: activeReturnRatePct - prevRetRate,
        adsSpendDelta: base.summary.adsCost - prevRes.summary.adsCost,
      };
    }
  }

  const returnLeakageValue = activeOrders
    .filter((o) => {
      const st = o.status.toUpperCase();
      return st === "RTO" || st === "RETURNED" || st === "RETURN" || st === "RETURN_REQUESTED";
    })
    .reduce((acc, o) => acc + Math.max(0, o.grossSales), 0);

  return {
    hasData: base.hasData,
    availableMonths: base.availableMonths,
    selectedMonth,
    dateMode,
    waterfall: {
      grossSales: base.summary.grossSales,
      returnSales: base.summary.returnSales,
      netSales: base.summary.netSales,
      mpFees: base.summary.mpFees,
      claimPayment: base.summary.claimPayment,
      ordersSettlement: base.summary.netSettlement,
      walletAdsCost: base.summary.walletAdsCost,
      walletAdsGst: base.summary.walletAdsGst,
      accountFines: base.summary.accountFines,
      accountStorageRecall: base.summary.accountStorageRecall,
      accountNonOrderSpf: base.summary.accountNonOrderSpf,
      accountOtherCharges: base.summary.accountOtherCharges,
      accountAdjustmentsTotal: base.summary.accountAdjustmentsTotal,
      actualBankCash: base.summary.actualBankCash,
      orderTaxCredits: base.summary.orderTaxCredits,
      accountTaxCredits: base.summary.accountTaxCredits,
      inputTaxCreditsTotal: base.summary.inputTaxCreditsTotal,
      actualEarnings: base.summary.actualEarnings,
      adsCost: base.summary.adsCost,
      cogs: base.summary.cogs,
      verifiedNetProfit: base.summary.verifiedNetProfit,
      uncostedProfitBeforeCogs: base.dataDiagnostics.uncostedProfitBeforeCogs,
      costedSkuCount: base.summary.costedSkuCount,
      uncostedSkuCount: base.summary.uncostedSkuCount,
      totalSkus: base.totalSkus,
      costCoveragePct: base.costCoveragePct,
      totalDispatched: base.summary.totalDispatched,
      deliveredQty: base.summary.deliveredQty,
      rtoQty: base.summary.rtoQty,
      returnQty: base.summary.returnQty,
      returnRatePct: activeReturnRatePct,
      returnLeakageValue,
      cohortMaturity: base.cohortMaturity,
      profitStatus: base.profitStatus,
    },
    monthDelta,
    profitConcentration: {
      positiveSkuCount: skuEarnings.filter((r) => r.isPositive).length,
      negativeSkuCount: skuEarnings.filter((r) => !r.isPositive).length,
      positiveSkuTotal: skuEarnings
        .filter((r) => r.isPositive)
        .reduce((a, r) => a + (r.netProfit ?? r.preCogsEarning), 0),
      negativeSkuTotal: skuEarnings
        .filter((r) => !r.isPositive)
        .reduce((a, r) => a + (r.netProfit ?? r.preCogsEarning), 0),
      positiveOrderCount: activeOrders.filter((o) => o.isPositive).length,
      negativeOrderCount: activeOrders.filter((o) => !o.isPositive).length,
      positiveOrderTotal: activeOrders
        .filter((o) => o.isPositive)
        .reduce((a, o) => a + (o.netProfit ?? o.preCogsNetEarning), 0),
      negativeOrderTotal: activeOrders
        .filter((o) => !o.isPositive)
        .reduce((a, o) => a + (o.netProfit ?? o.preCogsNetEarning), 0),
      missingFsnOrders: orderEarnings.filter((o) => !o.fsn).length,
      totalOrders: orderEarnings.length,
      hasCampaignOrderReport,
      matchedAdOrdersCount: totalMatchedAdOrders,
    },
    skuEarnings,
    fsnEarnings,
    orderEarnings,
    adsDeepDive: {
      thresholds,
      reconciliation: {
        plaSpend: plaReportSpend,
        pcaSpend: pcaReportSpend,
        totalReportSpend: plaReportSpend + pcaReportSpend,
        plaAdGstCredit,
        walletAdsCost: base.summary.walletAdsCost,
        walletAdsGst: base.summary.walletAdsGst,
        walletTotalDeducted: base.summary.walletAdsCost + base.summary.walletAdsGst,
        variance: plaReportSpend + pcaReportSpend - base.summary.walletAdsCost,
      },
      verdictCounts,
      paidVsOrganic: {
        hasCampaignOrderReport,
        paid: paidSplit,
        organic: organicSplit,
        attributedRevenue: paidOrdersList.reduce((a, o) => a + o.reportedAdRevenue, 0),
      },
      skuAds,
      campaignAds,
      adOrdersLedger: hasCampaignOrderReport
        ? paidOrdersList
        : activeOrders.filter((o) => o.allocatedAdsCost > 0),
    },
  };
}
