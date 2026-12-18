import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, settlements, skuCosts, adsReports, skuAliases, fkAccountAdjustments, fkAdOrders } from "@/db/schema";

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
  includeOrderDetails?: boolean;
}

export interface DetailedOrderItem {
  orderId: string;
  orderItemId: string;
  orderDate: string;
  sku: string;
  skuKey: string;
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
  tcs: number;
  tds: number;
  gstOnFees: number;
  taxCredits: number;
  cogs: number | null;
  returnLoss: number;
  outputGst: number;
  isCancelled: boolean;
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
  fsn: string | null;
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

const RAW_CACHE_TTL_MS = 25_000;
type RawAccountData = {
  allRawOrders: {
    id: string;
    accountId: string;
    batchId: string;
    orderId: string;
    orderItemId: string;
    sku: string;
    fsn: string | null;
    productTitle: string | null;
    orderDate: string;
    status: string;
    quantity: number;
    grossSales: number;
    returnSales: number;
    offerAmount: number;
    sellerOfferShare: number;
    fulfilmentSource: string | null;
    state: string | null;
    pincode: string | null;
  }[];
  allRawSettlements: {
    id: string;
    accountId: string;
    batchId: string;
    orderItemId: string;
    orderId: string | null;
    settlementDate: string | null;
    settlementValue: number;
    saleAmount: number;
    refundAmount: number;
    totalOfferAmount: number;
    myShare: number;
    customerAddons: number;
    offerAdjustments: number;
    marketplaceFee: number;
    commissionFee: number;
    fixedFee: number;
    collectionFee: number;
    shippingFee: number;
    reverseShippingFee: number;
    gstOnFees: number;
    tcs: number;
    tds: number;
    claimPayment: number;
    chargedWeightGrams: number | null;
  }[];
  costRows: (typeof skuCosts.$inferSelect)[];
  allAdRows: {
    id: string;
    accountId: string;
    batchId: string;
    reportType: string;
    campaignName: string | null;
    sku: string | null;
    reportDate: string | null;
    views: number;
    clicks: number;
    unitsSold: number;
    adSpend: number;
    adRevenue: number;
    adGstCredit: number;
  }[];
  aliasRows: (typeof skuAliases.$inferSelect)[];
  allAdjustments: (typeof fkAccountAdjustments.$inferSelect)[];
  allAdOrders: (typeof fkAdOrders.$inferSelect)[];
};

const rawDataCache = new Map<string, { ts: number; data: RawAccountData }>();

export function invalidateAccountRawCache(accountId?: string) {
  if (!accountId) rawDataCache.clear();
  else rawDataCache.delete(accountId);
}

export async function fetchAccountRawData(accountId: string): Promise<RawAccountData> {
  const hit = rawDataCache.get(accountId);
  if (hit && Date.now() - hit.ts < RAW_CACHE_TTL_MS) {
    return hit.data;
  }
  const db = getDb();
  // Alias table may not exist on an older deployment DB; never break the P&L because of it.
  const loadAliases = async () => {
    try {
      return await db.select().from(skuAliases).where(eq(skuAliases.accountId, accountId));
    } catch {
      return [];
    }
  };
  const loadAdjustments = async () => {
    try {
      return await db
        .select()
        .from(fkAccountAdjustments)
        .where(eq(fkAccountAdjustments.accountId, accountId));
    } catch {
      return [];
    }
  };
  const loadAdOrders = async () => {
    try {
      return await db
        .select()
        .from(fkAdOrders)
        .where(eq(fkAdOrders.accountId, accountId));
    } catch {
      return [];
    }
  };
  // Select only required columns (skip unused rawJson blobs to keep Turso transfer & memory fast)
  const [allRawOrders, allRawSettlements, costRows, allAdRows, aliasRows, allAdjustments, allAdOrders] = await Promise.all([
    db
      .select({
        id: orders.id,
        accountId: orders.accountId,
        batchId: orders.batchId,
        orderId: orders.orderId,
        orderItemId: orders.orderItemId,
        sku: orders.sku,
        fsn: orders.fsn,
        productTitle: orders.productTitle,
        orderDate: orders.orderDate,
        status: orders.status,
        quantity: orders.quantity,
        grossSales: orders.grossSales,
        returnSales: orders.returnSales,
        offerAmount: orders.offerAmount,
        sellerOfferShare: orders.sellerOfferShare,
        fulfilmentSource: orders.fulfilmentSource,
        state: orders.state,
        pincode: orders.pincode,
      })
      .from(orders)
      .where(eq(orders.accountId, accountId)),
    db
      .select({
        id: settlements.id,
        accountId: settlements.accountId,
        batchId: settlements.batchId,
        orderItemId: settlements.orderItemId,
        orderId: settlements.orderId,
        settlementDate: settlements.settlementDate,
        settlementValue: settlements.settlementValue,
        saleAmount: settlements.saleAmount,
        refundAmount: settlements.refundAmount,
        totalOfferAmount: settlements.totalOfferAmount,
        myShare: settlements.myShare,
        customerAddons: settlements.customerAddons,
        offerAdjustments: settlements.offerAdjustments,
        marketplaceFee: settlements.marketplaceFee,
        commissionFee: settlements.commissionFee,
        fixedFee: settlements.fixedFee,
        collectionFee: settlements.collectionFee,
        shippingFee: settlements.shippingFee,
        reverseShippingFee: settlements.reverseShippingFee,
        gstOnFees: settlements.gstOnFees,
        tcs: settlements.tcs,
        tds: settlements.tds,
        claimPayment: settlements.claimPayment,
        chargedWeightGrams: settlements.chargedWeightGrams,
      })
      .from(settlements)
      .where(eq(settlements.accountId, accountId)),
    db.select().from(skuCosts).where(eq(skuCosts.accountId, accountId)),
    db
      .select({
        id: adsReports.id,
        accountId: adsReports.accountId,
        batchId: adsReports.batchId,
        reportType: adsReports.reportType,
        campaignName: adsReports.campaignName,
        sku: adsReports.sku,
        reportDate: adsReports.reportDate,
        views: adsReports.views,
        clicks: adsReports.clicks,
        unitsSold: adsReports.unitsSold,
        adSpend: adsReports.adSpend,
        adRevenue: adsReports.adRevenue,
        adGstCredit: adsReports.adGstCredit,
      })
      .from(adsReports)
      .where(eq(adsReports.accountId, accountId)),
    loadAliases(),
    loadAdjustments(),
    loadAdOrders(),
  ]);
  const data: RawAccountData = { allRawOrders, allRawSettlements, costRows, allAdRows, aliasRows, allAdjustments, allAdOrders };
  rawDataCache.set(accountId, { ts: Date.now(), data });
  return data;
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

  const pre = opts.preloaded ?? (await fetchAccountRawData(opts.accountId));
  const { allRawOrders, allRawSettlements, costRows, allAdRows, aliasRows } = pre;
  const allAdjustments = (pre as { allAdjustments?: (typeof fkAccountAdjustments.$inferSelect)[] }).allAdjustments ?? [];

  // SKU alias map (normalized alias -> normalized canonical SKU)
  const aliasMap = new Map<string, string>();
  for (const a of (aliasRows || []) as any[]) {
    const from = normSku(a.aliasSku || "");
    const to = normSku(a.canonicalSku || "");
    if (from && to) aliasMap.set(from, to);
  }
  const resolveSku = (sku: string | null | undefined) => {
    const n = normSku(sku || "");
    if (!n) return "";
    return aliasMap.get(n) || n;
  };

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
      if (oUpper === "RTO" || oUpper === "CANCELLED" || oUpper === "RETURNED" || oUpper === "RETURN" || oUpper === "RETURN_REQUESTED") {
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
        fsn: prev.fsn || o.fsn,
        productTitle: prev.productTitle || o.productTitle,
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
      saleAmount: number;
      refundAmount: number;
      totalOfferAmount: number;
      myShare: number;
      customerAddons: number;
      offerAdjustments: number;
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
      saleAmount: 0,
      refundAmount: 0,
      totalOfferAmount: 0,
      myShare: 0,
      customerAddons: 0,
      offerAdjustments: 0,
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
    prev.saleAmount += s.saleAmount || 0;
    prev.refundAmount += s.refundAmount || 0;
    prev.totalOfferAmount += s.totalOfferAmount || 0;
    prev.myShare += s.myShare || 0;
    prev.customerAddons += s.customerAddons || 0;
    prev.offerAdjustments += s.offerAdjustments || 0;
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
        amount: s.settlementValue, // bank settlement value (SPF already included)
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

  // Cost rows can have multiple entries per SKU (dated cost history via validFrom/validTo).
  const costBySku = new Map<string, typeof costRows>();
  for (const c of costRows) {
    const k = normSku(c.sku);
    const arr = costBySku.get(k) ?? [];
    arr.push(c);
    costBySku.set(k, arr);
  }
  const costMap = new Map<string, (typeof costRows)[number]>();
  for (const [k, arr] of costBySku) {
    const sorted = [...arr].sort((a, b) =>
      String(b.validFrom || "").localeCompare(String(a.validFrom || ""))
    );
    costMap.set(k, sorted[0] ?? arr[0]);
  }
  // ensure aliases point to an existing cost row when canonical exists
  for (const [from, to] of aliasMap.entries()) {
    if (!costMap.has(from) && costMap.has(to)) costMap.set(from, costMap.get(to)!);
  }
  // Date-aware cost lookup: only changes behavior when a SKU has dated cost rows.
  const getCostForSkuDate = (sku: string, date: string | null | undefined) => {
    const arr = costBySku.get(sku);
    if (!arr || arr.length === 0) return undefined;
    const d = (date || "").slice(0, 10);
    if (d && arr.some((x) => x.validFrom || x.validTo)) {
      // Prefer dated rows over undated fallback rows (undated rows match every date).
      const inRange = (x: (typeof arr)[number]) =>
        (!x.validFrom || x.validFrom <= d) && (!x.validTo || d <= x.validTo);
      const match =
        arr.find((x) => (x.validFrom || x.validTo) && inRange(x)) ??
        arr.find((x) => !x.validFrom && !x.validTo);
      if (match) return match;
    }
    return costMap.get(sku);
  };
  const skuMap = new Map<string, SkuPnlRow>();
  const rawOrderDetailsBySku = new Map<string, DetailedOrderItem[]>();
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
  const seenItemsPerPayoutMonth = new Map<string, Set<string>>();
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

  const computeItemSales = (
    o: { grossSales: number; returnSales: number },
    settle: ReturnType<typeof settleByItem.get>,
    mode: "order" | "settlement"
  ) => {
    const settledSale = settle ? settle.saleAmount || 0 : 0;
    const settledRefund = settle ? Math.abs(settle.refundAmount || 0) : 0;
    const settleOfferAdj = settle
      ? (settle.totalOfferAmount || 0) +
        (settle.myShare || 0) +
        (settle.offerAdjustments || 0) +
        (settle.customerAddons || 0)
      : 0;
    const hasSettledSales =
      mode === "settlement" ||
      settledSale !== 0 ||
      settledRefund !== 0 ||
      settleOfferAdj !== 0;
    if (hasSettledSales) {
      const gross = settledSale + (settleOfferAdj > 0 ? settleOfferAdj : 0);
      const ret = settledRefund + (settleOfferAdj < 0 ? Math.abs(settleOfferAdj) : 0);
      return { itemGross: gross, itemReturn: ret, orderNetSales: gross - ret };
    }
    const gross = o.grossSales || 0;
    const ret = Math.abs(o.returnSales || 0);
    return { itemGross: gross, itemReturn: ret, orderNetSales: gross - ret };
  };

  for (const o of orderRows) {
    const skuKey = resolveSku(o.sku);
    const displaySku = o.sku.replace(/^"+|"+$/g, "").replace(/^SKU:\s*/i, "").trim();
    const rawCost = getCostForSkuDate(skuKey, o.orderDate);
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
          const seenMo = seenItemsPerPayoutMonth.get(pm.month) ?? new Set<string>();
          if (!seenMo.has(itemKey)) {
            seenMo.add(itemKey);
            seenItemsPerPayoutMonth.set(pm.month, seenMo);
            prevPm.count += 1;
          }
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
      if (status === "RETURNED" || status === "RETURN" || status === "RETURN_REQUESTED")
        st.returned += o.quantity;
      stateRtoMap.set(o.state, st);
    }

    const row = skuMap.get(skuKey) ?? {
      sku: displaySku,
      fsn: o.fsn ?? null,
      productName: rawCost?.productName ?? o.productTitle ?? "",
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
    if (!row.fsn && o.fsn) row.fsn = o.fsn;
    if (!row.productName && o.productTitle) row.productName = o.productTitle;

    if (status === "CANCELLED") {
      row.cancelQty += o.quantity;
    } else {
      row.totalDispatched += o.quantity;
      if (status === "DELIVERED") row.deliveredQty += o.quantity;
      else if (status === "RTO") row.rtoQty += o.quantity;
      else if (status === "RETURNED" || status === "RETURN" || status === "RETURN_REQUESTED")
        row.returnQty += o.quantity;
      else if (status === "REPLACEMENT") row.replacementQty += o.quantity;
    }

    // Accounted Seller Price: Sale + Refund + Total Offer + My Share + Offer Adj + Customer Add-ons (matches Flipkart P&L Report).
    // Orders-report values are used only for items not settled yet.
    const { itemGross, itemReturn, orderNetSales } = computeItemSales(o, settle, dateMode);
    row.grossSales += itemGross;
    row.returnSales += itemReturn;
    row.netSales += orderNetSales;

    row.ordersList.push({
      orderId: o.orderId,
      orderItemId: o.orderItemId,
      orderDate: o.orderDate,
      status: o.status,
      quantity: o.quantity,
      netSales: orderNetSales,
      settlement: settle ? settle.settlementValue : 0, // bank settlement value
    });

    if (settle) {
      row.ordersSettlement += settle.settlementValue;
      row.claimPayment += settle.claimPayment;
      // Bank settlement (Flipkart settlement value) already reflects SPF/protection-fund outcome.
      // Keep claimPayment as a visible component, but do NOT add it again (would double-count).
      row.netSettlement += settle.settlementValue;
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
    let itemCogsForDetail: number | null = cost ? 0 : null;
    let itemReturnLossForDetail = 0;
    let itemOutGstForDetail = 0;
    if (cost && row.cogs !== null && (hasSaleOrReturn || Boolean(settle))) {
      const baseProduct =
        includeTax && !cost.isCostWithGst
          ? cost.productCost * (1 + cost.purchaseGstPct / 100)
          : !includeTax && cost.isCostWithGst
          ? cost.productCost / (1 + cost.purchaseGstPct / 100)
          : cost.productCost;

      const extraUnitCost = (Number((cost as any).freightIn || 0) + Number((cost as any).labourCost || 0) + Number((cost as any).otherCost || 0));
      const landedUnit = baseProduct + cost.packagingCost + extraUnitCost;
      let orderCogs = 0;
      let orderReturnLoss = 0;
      if ((status === "DELIVERED" || status === "REPLACEMENT") && o.grossSales > 0) {
        orderCogs = landedUnit * o.quantity;
      } else if (status === "RTO" || status === "RETURNED" || status === "RETURN" || status === "RETURN_REQUESTED") {
        // Return/RTO loss: configurable % of product + packaging loss + proportional inbound/other cost by returnLossPct (conservative)
        const productLoss = baseProduct * (cost.returnLossPct / 100);
        const extraLoss = extraUnitCost * (cost.returnLossPct / 100);
        orderCogs = (productLoss + (Number(cost.rtoPackagingLoss || 0)) + extraLoss) * o.quantity;
        orderReturnLoss = orderCogs; // this COGS is the return/RTO loss component
      }
      row.cogs += orderCogs;
      row.returnLoss += orderReturnLoss;
      itemCogsForDetail = orderCogs;
      itemReturnLossForDetail = orderReturnLoss;

      // Output GST on Accounted Net Sales (inclusive rate); negative item net sales reverse prior output GST credit.
      const sellingGstPct = Math.max(0, Number(cost.sellingGstPct || 0));
      const itemOutGst =
        orderNetSales !== 0 && sellingGstPct > 0
          ? orderNetSales * (sellingGstPct / (100 + sellingGstPct))
          : 0;
      row.estimatedOutputGst += itemOutGst;
      itemOutGstForDetail = itemOutGst;
      // Input credit estimate on product+packaging (based on configured purchase/packaging GST%)
      const purchaseGstPct = Math.max(0, Number(cost.purchaseGstPct || 0));
      const packagingGstPct = Math.max(0, Number(cost.packagingGstPct || 0));
      if (orderCogs > 0) {
        const productComponent = (status === "DELIVERED" || status === "REPLACEMENT") ? baseProduct * o.quantity : (baseProduct * (cost.returnLossPct / 100) * o.quantity);
        const packagingComponent = (status === "DELIVERED" || status === "REPLACEMENT") ? cost.packagingCost * o.quantity : cost.rtoPackagingLoss * o.quantity;
        row.estimatedInputGstCredit += productComponent * (purchaseGstPct / (100 + purchaseGstPct));
        row.estimatedInputGstCredit += packagingComponent * (packagingGstPct / (100 + packagingGstPct));
      }

      const itemTaxCredit = settle ? -(settle.tcs || 0) - (settle.tds || 0) + (settle.gstOnFees || 0) : 0;
      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? { month: dateKey, netSales: 0, netProfit: 0 };
      tPrev.netSales += orderNetSales;
      tPrev.netProfit += (settle ? settle.settlementValue : 0) + itemTaxCredit - itemOutGst - orderCogs;
      trendMap.set(dateKey, tPrev);
    } else {
      const dateKey = (o.orderDate || "").slice(0, 10) || "Unknown";
      const tPrev = trendMap.get(dateKey) ?? { month: dateKey, netSales: 0, netProfit: 0 };
      tPrev.netSales += orderNetSales;
      trendMap.set(dateKey, tPrev);
    }

    if (opts.includeOrderDetails) {
      const itemTaxCredit = settle ? -(settle.tcs || 0) - (settle.tds || 0) + (settle.gstOnFees || 0) : 0;
      const lastPayoutDate = settle && settle.payoutMonths.length > 0
        ? settle.payoutMonths[settle.payoutMonths.length - 1].month
        : null;
      const dList = rawOrderDetailsBySku.get(skuKey) ?? [];
      dList.push({
        orderId: o.orderId,
        orderItemId: o.orderItemId,
        orderDate: o.orderDate,
        sku: displaySku,
        skuKey,
        fsn: o.fsn ?? null,
        productTitle: o.productTitle ?? rawCost?.productName ?? null,
        status: o.status,
        quantity: o.quantity,
        fulfilmentSource: o.fulfilmentSource ?? null,
        state: o.state ?? null,
        grossSales: itemGross,
        returnSales: itemReturn,
        netSales: orderNetSales,
        settled: Boolean(settle),
        settlementDate: lastPayoutDate,
        bankSettlement: settle ? settle.settlementValue : 0,
        claimPayment: settle ? settle.claimPayment : 0,
        mpFees: settle ? settle.mpFee : 0,
        tcs: settle ? settle.tcs : 0,
        tds: settle ? settle.tds : 0,
        gstOnFees: settle ? settle.gstOnFees : 0,
        taxCredits: itemTaxCredit,
        cogs: itemCogsForDetail,
        returnLoss: itemReturnLossForDetail,
        outputGst: itemOutGstForDetail,
        isCancelled: status === "CANCELLED",
      });
      rawOrderDetailsBySku.set(skuKey, dList);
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
      const adKey = resolveSku(a.sku);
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
      const ad = skuAdsMap.get(resolveSku(row.sku));
      const counts = skuOrderCounts.get(resolveSku(row.sku));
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

    row.estimatedOutputGst = Math.max(0, row.estimatedOutputGst);
    const taxCredits = -(row.tcs || 0) - (row.tds || 0) + (row.flipkartGstCredit || 0);
    row.netPnl =
      row.cogs !== null
        ? row.netSettlement + taxCredits - row.estimatedOutputGst - row.adsCost - row.cogs
        : null;
    // Phase 2: after-loss is explicit (return/RTO loss already inside COGS in this model).
    row.netPnlAfterLoss = row.netPnl;
    // Add fee GST credit + ad GST credit into informational input credit estimate.
    row.estimatedInputGstCredit += (row.flipkartGstCredit || 0) + (row.adGstCredit || 0);
    row.netPnlAfterGstEstimate = row.netPnl;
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
      acc.flipkartGstCredit += r.flipkartGstCredit || 0;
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
      saleAmountSettled: 0,
      refundAmountSettled: 0,
      totalOfferAmount: 0,
      myShare: 0,
      customerAddons: 0,
      offerAdjustments: 0,
      taxesTotal: 0,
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
      flipkartGstCredit: 0,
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

  // Add HTML-formula settlement components (from settlement rows mapped to selected orders)
  // This helps explain: Bank Net = Sale + Offer + MyShare + Add-ons + MPFee(-) + Taxes(-) + OfferAdj + SPF + Refund(-)
  // Compute components directly from settleByItem for the selected/settled scope
  const seenItems = new Set<string>();
  for (const o of orderRows) {
    const itemKey = normOrderItemId(o.orderItemId);
    if (seenItems.has(itemKey)) continue;
    seenItems.add(itemKey);
    const settle = settleByItem.get(itemKey);
    if (!settle) continue;
    // if verifiedCostOnly filter is on, include only costed SKUs
    if (opts.verifiedCostOnly) {
      const rawCost = getCostForSkuDate(resolveSku(o.sku), o.orderDate);
      if (!(rawCost && rawCost.productCost > 0)) continue;
    }
    // date/platform filtering already applied by orderRows selection; settlement-mode uses settledItemIdFilter
    if (dateMode === "settlement" && settledItemIdFilter && !settledItemIdFilter.has(itemKey)) continue;
    summary.saleAmountSettled += settle.saleAmount || 0;
    summary.refundAmountSettled += settle.refundAmount || 0; // signed (negative)
    summary.totalOfferAmount += settle.totalOfferAmount || 0;
    summary.myShare += settle.myShare || 0;
    summary.customerAddons += settle.customerAddons || 0;
    summary.offerAdjustments += settle.offerAdjustments || 0;
    // Net tax deduction as it affects cash: GST on fees is a deduction, TCS/TDS carry their signed value (credits on refunds).
    summary.taxesTotal += (settle.gstOnFees || 0) - (settle.tcs || 0) - (settle.tds || 0);
  }

  // Account-level bank passbook adjustments from Settled Transactions (Ads Wallet, Ads GST, Fines, Storage/Recall, Non-Order SPF, VAS, Tax Recovery).
  const filteredAdjustments =
    platform === "shopsy"
      ? []
      : opts.startDate || opts.endDate
      ? allAdjustments.filter((a) => {
          const d = a.paymentDate ?? "";
          if (!d) return false;
          if (opts.startDate && d < opts.startDate) return false;
          if (opts.endDate && d > opts.endDate) return false;
          return true;
        })
      : allAdjustments;

  let walletAdsPreGst = 0;
  let walletAdsGst = 0;
  let accountFines = 0;
  let accountStorageRecall = 0;
  let accountNonOrderSpf = 0;
  let accountOtherCharges = 0;
  let accountOtherGst = 0;
  let accountAdjustmentsTotal = 0;

  for (const a of filteredAdjustments) {
    const tot = Number(a.totalValue || 0);
    const amt = Number(a.amount || 0);
    const gst = Number(a.gstAmount || 0);
    accountAdjustmentsTotal += tot;
    if (a.category === "ads") {
      walletAdsPreGst += -amt; // positive billed Ads spend
      walletAdsGst += -gst;    // positive 18% GST credit
    } else if (a.category === "fines") {
      accountFines += tot;
    } else if (a.category === "storage_recall") {
      accountStorageRecall += amt;
      accountOtherGst += -gst;
    } else if (a.category === "non_order_spf") {
      accountNonOrderSpf += tot;
    } else {
      accountOtherCharges += amt;
      accountOtherGst += -gst;
    }
  }

  const orderTaxCredits = summary.taxesTotal; // Fee GST + TCS + TDS recoverable credit
  const accountTaxCredits = walletAdsGst + accountOtherGst;
  const inputTaxCreditsTotal = orderTaxCredits + accountTaxCredits;
  const actualBankCash = summary.netSettlement + accountAdjustmentsTotal;
  const actualEarnings = actualBankCash + inputTaxCreditsTotal;

  const finalSummary = {
    ...summary,
    walletAdsCost: walletAdsPreGst,
    walletAdsGst,
    accountFines,
    accountStorageRecall,
    accountNonOrderSpf,
    accountOtherCharges,
    accountAdjustmentsTotal,
    actualBankCash,
    orderTaxCredits,
    accountTaxCredits,
    inputTaxCreditsTotal,
    actualEarnings,
    hasAccountAdjustments: allAdjustments.length > 0,
  };

  // Profit clarity: for uncosted SKUs we know settlement+ads but NOT COGS.
  // This is an upper-bound before missing COGS (actual profit will be lower once costs are filled).
  const uncostedProfitBeforeCogs = summary.uncostedSettlement - summary.uncostedAds;

  // Open return requests (accrual risk): delivered/order-side requests not yet settled/refunded.
  let openReturnRequestedCount = 0;
  let openReturnRequestedValue = 0;
  const openReturnSeen = new Set<string>();
  for (const o of orderRows) {
    const st = String(o.status || '').toUpperCase();
    if (st !== 'RETURN_REQUESTED') continue;
    const itemKey = normOrderItemId(o.orderItemId);
    if (openReturnSeen.has(itemKey)) continue;
    const settle = settleByItem.get(itemKey);
    if (settle) continue; // already settled
    openReturnSeen.add(itemKey);
    openReturnRequestedCount += 1;
    openReturnRequestedValue += Math.max(0, Number(o.grossSales || 0) - Math.abs(Number(o.returnSales || 0)));
  }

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
        const sKey = resolveSku(a.sku);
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
    const settle = settleByItem.get(normOrderItemId(o.orderItemId));
    const { itemGross: rGross, itemReturn: rRet, orderNetSales: rNet } = computeItemSales(o, settle, dateMode);
    row.orderGross += rGross;
    row.orderReturn += rRet;
    row.orderNet += rNet;
    if (settle) {
      row.settledOrderCount += 1;
      row.settledValue += settle.settlementValue;
      row.claimPayment += settle.claimPayment;
      row.marketplaceFees += settle.mpFee;
      row.gstOnFees += settle.gstOnFees;
      row.tcs += settle.tcs;
      row.tds += settle.tds;
      row.bankNet += settle.settlementValue; // do not add SPF twice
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
  if (summary.netSettlement > summary.netSales + 100) profitStatusReasons.push("Bank net settlement is higher than net sales. This can be normal (cash basis / different month settlements / add-ons / SPF / fee reversals), but verify using Order Cohort vs Settlement Month and the settlement formula breakdown.");
  if (openReturnRequestedCount > 0) profitStatusReasons.push(`${openReturnRequestedCount} order(s) are return-requested/open (not settled yet). Latest month profit may be overstated until refunds settle.`);
  if (aliasRows && (aliasRows as any[]).length > 0) profitStatusReasons.push(`SKU alias mapping active for ${(aliasRows as any[]).length} alias(es).`);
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
    summary: finalSummary,
    skuRows: filteredRows,
    detailedOrders: opts.includeOrderDetails
      ? Array.from(rawOrderDetailsBySku.values()).flat()
      : undefined,
    filteredAdRows: opts.includeOrderDetails ? adRows : undefined,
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
      openReturnRequestedCount,
      openReturnRequestedValue,
      aliasCount: (aliasRows || []).length,
      isProfitIncomplete: summary.uncostedSkuCount > 0 || pendingOrders > 0 || openReturnRequestedCount > 0,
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
