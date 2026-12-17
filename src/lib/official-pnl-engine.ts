import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  fkOfficialPnlBatches,
  fkOfficialPnlSummaries,
  fkOfficialPnlSkus,
  fkOfficialPnlOrders,
  skuCosts,
  skuAliases,
} from "@/db/schema";

export async function computeOfficialPnl(opts: {
  accountId: string;
  month?: string; // 'all' or YYYY-MM
  channel?: string; // 'all' | 'Flipkart' | 'Shopsy'
  paymentMode?: string; // 'all' | 'prepaid' | 'postpaid'
}) {
  const db = getDb();
  const { accountId, month = "all", channel = "all", paymentMode = "all" } = opts;

  const [batches, summaries, rawSkus, rawOrders, costRows, aliasRows] = await Promise.all([
    db.select().from(fkOfficialPnlBatches).where(eq(fkOfficialPnlBatches.accountId, accountId)).orderBy(desc(fkOfficialPnlBatches.periodMonth)),
    db.select().from(fkOfficialPnlSummaries).where(eq(fkOfficialPnlSummaries.accountId, accountId)).orderBy(desc(fkOfficialPnlSummaries.periodMonth)),
    db.select().from(fkOfficialPnlSkus).where(eq(fkOfficialPnlSkus.accountId, accountId)),
    db.select().from(fkOfficialPnlOrders).where(eq(fkOfficialPnlOrders.accountId, accountId)),
    db.select().from(skuCosts).where(eq(skuCosts.accountId, accountId)),
    db.select().from(skuAliases).where(eq(skuAliases.accountId, accountId)),
  ]);

  const normSku = (s: string) => s.replace(/^"+|"+$/g, "").replace(/^SKU:\s*/i, "").trim().toLowerCase();
  const aliasMap = new Map<string, string>();
  for (const a of aliasRows) aliasMap.set(normSku(a.aliasSku), normSku(a.canonicalSku));
  const resolveSku = (s: string) => aliasMap.get(normSku(s)) ?? normSku(s);

  const costBySku = new Map<string, (typeof costRows)[number][]>();
  for (const c of costRows) {
    const k = normSku(c.sku);
    const arr = costBySku.get(k) ?? [];
    arr.push(c);
    costBySku.set(k, arr);
  }
  const pickCost = (sku: string, date?: string | null) => {
    const arr = costBySku.get(resolveSku(sku));
    if (!arr || arr.length === 0) return undefined;
    const d = (date ?? "").slice(0, 10);
    if (d && arr.some((x) => x.validFrom || x.validTo)) {
      const inRange = (x: (typeof arr)[number]) => (!x.validFrom || x.validFrom <= d) && (!x.validTo || d <= x.validTo);
      return arr.find((x) => (x.validFrom || x.validTo) && inRange(x)) ?? arr.find((x) => !x.validFrom && !x.validTo) ?? arr[0];
    }
    return arr.find((x) => !x.validFrom && !x.validTo) ?? arr[0];
  };

  // Filter summaries by month
  const activeSummaries = month === "all" ? summaries : summaries.filter((s) => s.periodMonth === month);

  // Sum Overall Summary metrics (authoritative for Billed Ads, Non-Order Storage/Recall/SPF, Already Paid vs Pending)
  const overall = activeSummaries.reduce(
    (acc, s) => {
      acc.grossSales += s.grossSales;
      acc.grossUnits += s.grossUnits;
      acc.returnsAndCancellations += s.returnsAndCancellations;
      acc.returnedCancelledUnits += s.returnedCancelledUnits;
      acc.rtoAmount += s.rtoAmount;
      acc.rtoUnits += s.rtoUnits;
      acc.rvpAmount += s.rvpAmount;
      acc.rvpUnits += s.rvpUnits;
      acc.cancelledAmount += s.cancelledAmount;
      acc.cancelledUnits += s.cancelledUnits;
      acc.estimatedNetSales += s.estimatedNetSales;
      acc.netUnits += s.netUnits;
      acc.sellerFundedDiscount += s.sellerFundedDiscount;
      acc.customerAddons += s.customerAddons;
      acc.accountedNetSales += s.accountedNetSales;
      acc.totalExpenses += s.totalExpenses;
      acc.commissionFee += s.commissionFee;
      acc.collectionFee += s.collectionFee;
      acc.fixedFee += s.fixedFee;
      acc.pickPackFee += s.pickPackFee;
      acc.forwardShippingFee += s.forwardShippingFee;
      acc.offerAdjustments += s.offerAdjustments;
      acc.reverseShippingFee += s.reverseShippingFee;
      acc.storageFee += s.storageFee;
      acc.recallFee += s.recallFee;
      acc.customerAddonsRecovery += s.customerAddonsRecovery;
      acc.otherMpFees += s.otherMpFees;
      acc.adsCost += s.adsCost; // signed negative
      acc.googleAds += s.googleAds;
      acc.vas += s.vas;
      acc.taxGst += s.taxGst;
      acc.taxTcs += s.taxTcs;
      acc.taxTds += s.taxTds;
      acc.rewards += s.rewards;
      acc.orderSpf += s.orderSpf;
      acc.nonOrderSpf += s.nonOrderSpf;
      acc.bankSettlementProjected += s.bankSettlementProjected;
      acc.itcGstTcs += s.itcGstTcs;
      acc.itcTds += s.itcTds;
      acc.earningsOnPlatform += s.earningsOnPlatform;
      acc.alreadyPaid += s.alreadyPaid;
      acc.pendingSettlement += s.pendingSettlement;
      return acc;
    },
    {
      grossSales: 0, grossUnits: 0, returnsAndCancellations: 0, returnedCancelledUnits: 0,
      rtoAmount: 0, rtoUnits: 0, rvpAmount: 0, rvpUnits: 0, cancelledAmount: 0, cancelledUnits: 0,
      estimatedNetSales: 0, netUnits: 0, sellerFundedDiscount: 0, customerAddons: 0, accountedNetSales: 0,
      totalExpenses: 0, commissionFee: 0, collectionFee: 0, fixedFee: 0, pickPackFee: 0,
      forwardShippingFee: 0, offerAdjustments: 0, reverseShippingFee: 0, storageFee: 0, recallFee: 0,
      customerAddonsRecovery: 0, otherMpFees: 0, adsCost: 0, googleAds: 0, vas: 0,
      taxGst: 0, taxTcs: 0, taxTds: 0, rewards: 0, orderSpf: 0, nonOrderSpf: 0,
      bankSettlementProjected: 0, itcGstTcs: 0, itcTds: 0, earningsOnPlatform: 0,
      alreadyPaid: 0, pendingSettlement: 0,
    }
  );

  // Filter Orders P&L rows & compute true COGS + Output GST + NEFT Timeline + Pending Orders
  const filteredOrders = rawOrders.filter((o) => {
    if (month !== "all" && o.periodMonth !== month) return false;
    if (channel !== "all" && (o.channel ?? "").toLowerCase() !== channel.toLowerCase()) return false;
    if (paymentMode !== "all" && (o.paymentMode ?? "").toLowerCase() !== paymentMode.toLowerCase()) return false;
    return true;
  });

  // Account-level non-order ads & storage/recall/nonOrderSpf per month
  const adsByMonth = new Map<string, number>();
  for (const s of activeSummaries) {
    adsByMonth.set(s.periodMonth, Math.abs(s.adsCost) + Math.abs(s.googleAds) + Math.abs(s.vas));
  }
  const netSalesByMonth = new Map<string, number>();
  for (const o of filteredOrders) {
    if (o.accountedNetSales > 0) {
      netSalesByMonth.set(o.periodMonth, (netSalesByMonth.get(o.periodMonth) ?? 0) + o.accountedNetSales);
    }
  }

  // SKU aggregation from Orders + Cost Sheet (+ SKU-level storage/recall/nonOrderSpf when unfiltered)
  const skuMap = new Map<
    string,
    {
      sku: string;
      productName: string;
      grossUnits: number;
      netUnits: number;
      rtoUnits: number;
      rvpUnits: number;
      cancelledUnits: number;
      accountedNetSales: number;
      mpFeesOnly: number;
      taxCredits: number;
      spfPayout: number;
      bankSettlementProjected: number;
      amountSettled: number;
      amountPending: number;
      adsAllocated: number;
      storageRecall: number;
      outputGst: number;
      cogs: number | null;
      netProfit: number | null;
    }
  >();

  // Per-month COGS / OutputGST rollup for Month-by-Month Matrix
  const monthRollup = new Map<
    string,
    { cogs: number; outputGst: number; netProfit: number; costedSales: number; uncostedSales: number; orderBankSettled: number; orderPending: number; filteredOrdersCount: number }
  >();
  const ensureMo = (mo: string) => {
    let m = monthRollup.get(mo);
    if (!m) {
      m = { cogs: 0, outputGst: 0, netProfit: 0, costedSales: 0, uncostedSales: 0, orderBankSettled: 0, orderPending: 0, filteredOrdersCount: 0 };
      monthRollup.set(mo, m);
    }
    return m;
  };

  // NEFT cashflow & Pending orders
  const neftMap = new Map<string, { paymentDate: string; accountType: string; neftId: string; amount: number; count: number }>();
  const pendingOrders: Array<{
    periodMonth: string;
    orderDate: string;
    orderId: string;
    orderItemId: string;
    sku: string;
    status: string;
    accountedNetSales: number;
    amountSettled: number;
    amountPending: number;
  }> = [];

  for (const o of filteredOrders) {
    const sk = resolveSku(o.sku);
    const c = pickCost(o.sku, o.orderDate);
    const hasCost = Boolean(c && c.productCost > 0);
    const row = skuMap.get(sk) ?? {
      sku: o.sku,
      productName: c?.productName ?? "",
      grossUnits: 0,
      netUnits: 0,
      rtoUnits: 0,
      rvpUnits: 0,
      cancelledUnits: 0,
      accountedNetSales: 0,
      mpFeesOnly: 0,
      taxCredits: 0,
      spfPayout: 0,
      bankSettlementProjected: 0,
      amountSettled: 0,
      amountPending: 0,
      adsAllocated: 0,
      storageRecall: 0,
      outputGst: 0,
      cogs: hasCost ? 0 : null,
      netProfit: hasCost ? 0 : null,
    };

    row.grossUnits += o.grossUnits;
    row.netUnits += o.netUnits;
    row.rtoUnits += o.rtoUnits;
    row.rvpUnits += o.rvpUnits;
    row.cancelledUnits += o.cancelledUnits;
    row.accountedNetSales += o.accountedNetSales;
    row.mpFeesOnly += o.mpFeesOnly;
    const itemCredits = o.itcGstTcs + o.itcTds;
    row.taxCredits += itemCredits;
    row.spfPayout += o.spfPayout + o.rewards;
    row.bankSettlementProjected += o.bankSettlementProjected;
    row.amountSettled += o.amountSettled;
    row.amountPending += o.amountPending;

    // Ads prorated within each order's month by Accounted Net Sales
    const moAds = adsByMonth.get(o.periodMonth) ?? 0;
    const moNetSales = netSalesByMonth.get(o.periodMonth) ?? 0;
    const itemAds = moNetSales > 0 && o.accountedNetSales > 0 ? moAds * (o.accountedNetSales / moNetSales) : 0;
    row.adsAllocated += itemAds;

    const mr = ensureMo(o.periodMonth);
    mr.filteredOrdersCount += 1;
    mr.orderBankSettled += o.amountSettled;
    mr.orderPending += o.amountPending;

    if (hasCost && c) {
      const prodEx = c.isCostWithGst ? c.productCost / (1 + (c.purchaseGstPct || 18) / 100) : c.productCost;
      const pkgEx = c.isCostWithGst ? c.packagingCost / (1 + (c.packagingGstPct || 18) / 100) : c.packagingCost;
      const landed = prodEx + pkgEx + (c.freightIn || 0) + (c.labourCost || 0) + (c.otherCost || 0);
      const retQty = o.rtoUnits + o.rvpUnits;
      const lossPerRet = prodEx * ((c.returnLossPct || 0) / 100) + (c.rtoPackagingLoss || 0);
      const itemCogs = o.netUnits * landed + retQty * lossPerRet;
      const g = (c.sellingGstPct ?? 18) / 100;
      const itemOutGst = o.accountedNetSales !== 0 && g > 0 ? o.accountedNetSales * (g / (1 + g)) : 0;
      const itemProfit = o.bankSettlementProjected + itemCredits - itemOutGst - itemAds - itemCogs;

      row.cogs = (row.cogs ?? 0) + itemCogs;
      row.outputGst += itemOutGst;
      row.netProfit = (row.netProfit ?? 0) + itemProfit;

      mr.cogs += itemCogs;
      mr.outputGst += itemOutGst;
      mr.netProfit += itemProfit;
      mr.costedSales += o.accountedNetSales;
    } else {
      mr.uncostedSales += o.accountedNetSales;
    }

    skuMap.set(sk, row);

    if (Math.abs(o.amountPending) > 0.5) {
      pendingOrders.push({
        periodMonth: o.periodMonth,
        orderDate: o.orderDate,
        orderId: o.orderId,
        orderItemId: o.orderItemId,
        sku: o.sku,
        status: o.orderStatus,
        accountedNetSales: o.accountedNetSales,
        amountSettled: o.amountSettled,
        amountPending: o.amountPending,
      });
    }

    if (o.transactionsJson) {
      try {
        const txs = JSON.parse(o.transactionsJson) as Array<{
          amount: number;
          paymentDate: string;
          accountType: string;
          neftId: string;
        }>;
        for (const t of txs) {
          if (!t.paymentDate && !t.neftId) continue;
          const nk = `${t.paymentDate}|${t.accountType}|${t.neftId}`;
          const prev = neftMap.get(nk) ?? {
            paymentDate: t.paymentDate || "Pending",
            accountType: t.accountType || "-",
            neftId: t.neftId || "-",
            amount: 0,
            count: 0,
          };
          prev.amount += Number(t.amount || 0);
          prev.count += 1;
          neftMap.set(nk, prev);
        }
      } catch {}
    }
  }

  // Merge non-order SKU storage/recall/nonOrderSpf when channel & paymentMode are all
  if (channel === "all" && paymentMode === "all") {
    const activeSkus = month === "all" ? rawSkus : rawSkus.filter((s) => s.periodMonth === month);
    for (const s of activeSkus) {
      const sk = resolveSku(s.sku);
      const row = skuMap.get(sk);
      if (row) {
        const diff = s.storageFee + s.recallFee + s.nonOrderSpf;
        row.storageRecall += diff;
        if (row.netProfit !== null) row.netProfit += diff;
      }
    }
  }

  const skuTable = Array.from(skuMap.values())
    .map((r) => ({ ...r, outputGst: Math.max(0, r.outputGst) }))
    .sort((a, b) => b.accountedNetSales - a.accountedNetSales);

  const costedSkus = skuTable.filter((r) => r.cogs !== null);
  const uncostedSkus = skuTable.filter((r) => r.cogs === null);
  const totalCogs = costedSkus.reduce((s, r) => s + (r.cogs ?? 0), 0);
  const totalOutputGst = costedSkus.reduce((s, r) => s + r.outputGst, 0);
  const totalVerifiedNetProfit = costedSkus.reduce((s, r) => s + (r.netProfit ?? 0), 0);

  // Month-by-month matrix from summaries + cost rollup
  const monthlyMatrix = summaries.map((s) => {
    const mr = monthRollup.get(s.periodMonth) ?? {
      cogs: 0,
      outputGst: 0,
      netProfit: 0,
      costedSales: 0,
      uncostedSales: 0,
      orderBankSettled: 0,
      orderPending: 0,
      filteredOrdersCount: 0,
    };
    const totalBilledAds = Math.abs(s.adsCost) + Math.abs(s.googleAds) + Math.abs(s.vas);
    const totalOrderMpFees =
      s.commissionFee + s.collectionFee + s.fixedFee + s.pickPackFee + s.forwardShippingFee + s.offerAdjustments + s.reverseShippingFee + s.customerAddonsRecovery + s.otherMpFees;
    return {
      periodMonth: s.periodMonth,
      grossUnits: s.grossUnits,
      netUnits: s.netUnits,
      rtoUnits: s.rtoUnits,
      rvpUnits: s.rvpUnits,
      cancelledUnits: s.cancelledUnits,
      grossSales: s.grossSales,
      accountedNetSales: s.accountedNetSales,
      sellerFundedDiscount: s.sellerFundedDiscount,
      mpFees: totalOrderMpFees,
      billedAds: totalBilledAds,
      taxes: s.taxGst + s.taxTcs + s.taxTds,
      spf: s.orderSpf + s.nonOrderSpf + s.rewards,
      bankSettlementProjected: s.bankSettlementProjected,
      alreadyPaid: s.alreadyPaid,
      pendingSettlement: s.pendingSettlement,
      cogs: mr.cogs,
      outputGst: mr.outputGst,
      verifiedNetProfit: mr.netProfit,
      costCoveragePct:
        mr.costedSales + mr.uncostedSales > 0 ? (mr.costedSales / (mr.costedSales + mr.uncostedSales)) * 100 : 0,
    };
  });

  // Aggregate filtered totals vs Overall Summary (note: when channel/paymentMode filter is on, order sums differ from summary!)
  const isOrderFiltered = channel !== "all" || paymentMode !== "all";
  const filteredAgg = filteredOrders.reduce(
    (a, o) => {
      a.grossUnits += o.grossUnits;
      a.netUnits += o.netUnits;
      a.rtoUnits += o.rtoUnits;
      a.rvpUnits += o.rvpUnits;
      a.cancelledUnits += o.cancelledUnits;
      a.accountedNetSales += o.accountedNetSales;
      a.sellerFundedDiscount += o.sellerFundedDiscount;
      a.mpFees += o.mpFeesOnly;
      a.taxes += o.taxGst + o.taxTcs + o.taxTds;
      a.spf += o.spfPayout + o.rewards;
      a.bankSettlementProjected += o.bankSettlementProjected;
      a.alreadyPaid += o.amountSettled;
      a.pendingSettlement += o.amountPending;
      return a;
    },
    {
      grossUnits: 0, netUnits: 0, rtoUnits: 0, rvpUnits: 0, cancelledUnits: 0,
      accountedNetSales: 0, sellerFundedDiscount: 0, mpFees: 0, taxes: 0, spf: 0,
      bankSettlementProjected: 0, alreadyPaid: 0, pendingSettlement: 0,
    }
  );

  return {
    batches,
    availableMonths: batches.map((b) => b.periodMonth),
    isOrderFiltered,
    overall,
    filteredSummary: isOrderFiltered ? filteredAgg : null,
    profitMetrics: {
      totalCogs,
      totalOutputGst,
      totalVerifiedNetProfit,
      costedSkuCount: costedSkus.length,
      uncostedSkuCount: uncostedSkus.length,
      totalSkuCount: skuTable.length,
      totalBilledAds: Math.abs(overall.adsCost) + Math.abs(overall.googleAds) + Math.abs(overall.vas),
    },
    monthlyMatrix,
    skuTable,
    neftTimeline: Array.from(neftMap.values()).sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)),
    pendingOrders: pendingOrders.sort((a, b) => Math.abs(b.amountPending) - Math.abs(a.amountPending)).slice(0, 200),
  };
}
