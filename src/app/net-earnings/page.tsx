"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from "recharts";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Megaphone,
  Layers,
  Landmark,
  Search,
  Download,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  OctagonX,
  PauseCircle,
  Eye,
  Package,
  Calculator,
  ArrowUpRight,
  ArrowDownRight,
  UploadCloud,
  Sparkles,
  Info,
} from "lucide-react";
import { FadeIn, HoverCard, AnimatedNumber } from "@/components/MotionPrimitives";
import { useAccount, formatMonthLabel } from "@/components/AccountContext";
import { PaginationBar } from "@/components/PaginationBar";
import { formatINR, cn } from "@/lib/utils";

type AdVerdict = "scale" | "optimize" | "stop" | "monitor";

interface SkuEarningRow {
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

interface FsnEarningRow {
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

interface OrderEarningRow {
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

interface AdSkuDeepRow {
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

interface AdCampaignDeepRow {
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

interface NetEarningsResponse {
  hasData: boolean;
  availableMonths: string[];
  selectedMonth: string;
  dateMode: "order" | "settlement";
  waterfall: {
    grossSales: number;
    returnSales: number;
    netSales: number;
    mpFees: number;
    claimPayment: number;
    ordersSettlement: number;
    walletAdsCost: number;
    walletAdsGst: number;
    accountFines: number;
    accountStorageRecall: number;
    accountNonOrderSpf: number;
    accountOtherCharges: number;
    accountAdjustmentsTotal: number;
    actualBankCash: number;
    orderTaxCredits: number;
    accountTaxCredits: number;
    inputTaxCreditsTotal: number;
    actualEarnings: number;
    adsCost: number;
    cogs: number;
    verifiedNetProfit: number;
    uncostedProfitBeforeCogs: number;
    costedSkuCount: number;
    uncostedSkuCount: number;
    totalSkus: number;
    costCoveragePct: number;
    totalDispatched: number;
    deliveredQty: number;
    rtoQty: number;
    returnQty: number;
    returnRatePct: number;
    returnLeakageValue: number;
    cohortMaturity: {
      totalActiveOrders: number;
      settledOrders: number;
      pendingOrders: number;
      settledPct: number;
      pendingExpectedGross: number;
    };
  };
  monthDelta: {
    prevMonth: string;
    netSalesDelta: number;
    actualEarningsDelta: number;
    ordersDelta: number;
    returnRatePct: number;
    prevReturnRatePct: number;
    returnRateDelta: number;
    adsSpendDelta: number;
  } | null;
  profitConcentration: {
    positiveSkuCount: number;
    negativeSkuCount: number;
    positiveSkuTotal: number;
    negativeSkuTotal: number;
    positiveOrderCount: number;
    negativeOrderCount: number;
    positiveOrderTotal: number;
    negativeOrderTotal: number;
    missingFsnOrders: number;
    totalOrders: number;
    hasCampaignOrderReport: boolean;
    matchedAdOrdersCount: number;
  };
  skuEarnings: SkuEarningRow[];
  fsnEarnings: FsnEarningRow[];
  orderEarnings: OrderEarningRow[];
  adsDeepDive: {
    thresholds: {
      maxReturnPct: number;
      minProfitMarginPct: number;
      zeroSalesSpend: number;
    };
    reconciliation: {
      plaSpend: number;
      pcaSpend: number;
      totalReportSpend: number;
      plaAdGstCredit: number;
      walletAdsCost: number;
      walletAdsGst: number;
      walletTotalDeducted: number;
      variance: number;
    };
    verdictCounts: {
      scale: number;
      optimize: number;
      stop: number;
      monitor: number;
    };
    paidVsOrganic: {
      hasCampaignOrderReport: boolean;
      paid: {
        count: number;
        netSales: number;
        settlement: number;
        returnRatePct: number;
        earning: number;
      };
      organic: {
        count: number;
        netSales: number;
        settlement: number;
        returnRatePct: number;
        earning: number;
      };
      attributedRevenue: number;
    };
    skuAds: AdSkuDeepRow[];
    campaignAds: AdCampaignDeepRow[];
    adOrdersLedger: OrderEarningRow[];
  };
}

const VERDICT_META: Record<
  AdVerdict,
  { badge: string; dot: string; color: string; short: string }
> = {
  scale: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
    color: "#10b981",
    short: "Continue / Scale",
  },
  optimize: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
    color: "#f59e0b",
    short: "Optimize / Lower Bids",
  },
  stop: {
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    dot: "bg-rose-500",
    color: "#e11d48",
    short: "Stop / Pause",
  },
  monitor: {
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-500",
    color: "#64748b",
    short: "Monitor",
  },
};

function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function NetEarningsPage() {
  const router = useRouter();
  const {
    selectedAccountId,
    selectedAccount,
    selectedMonth,
    setSelectedMonth,
    selectedMonthLabel,
    dateMode,
    setDateMode,
    settledOnly,
    availableMonths,
    setAvailableMonths,
  } = useAccount();

  const [data, setData] = useState<NetEarningsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncingMonth, setSyncingMonth] = useState(false);

  // Month/Year quick picker synced with global selectedMonth
  const [pickerYear, setPickerYear] = useState<number>(() =>
    selectedMonth !== "all" && /^\d{4}-\d{2}$/.test(selectedMonth)
      ? Number(selectedMonth.slice(0, 4))
      : 2026
  );

  // Primary tabs & sub-tabs
  const [mainTab, setMainTab] = useState<"breakdown" | "ads">("breakdown");
  const [breakdownView, setBreakdownView] = useState<"sku" | "fsn" | "orders">("sku");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | "positive" | "negative" | "returns" | "unsettled">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Ads deep-dive filters & adjustable rules
  const [adsSubTab, setAdsSubTab] = useState<"sku" | "campaign" | "orders">("sku");
  const [verdictFilter, setVerdictFilter] = useState<"all" | AdVerdict>("all");
  const [adsSearch, setAdsSearch] = useState("");
  const [adsPage, setAdsPage] = useState(1);
  const [adsPageSize, setAdsPageSize] = useState(25);

  const [showRules, setShowRules] = useState(false);
  const [draftRules, setDraftRules] = useState({
    maxReturnPct: 30,
    minProfitMarginPct: 5,
    zeroSalesSpend: 500,
  });
  const [appliedRules, setAppliedRules] = useState({
    maxReturnPct: 30,
    minProfitMarginPct: 5,
    zeroSalesSpend: 500,
  });

  const cacheRef = useRef<Map<string, NetEarningsResponse>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (selectedMonth !== "all" && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      setPickerYear(Number(selectedMonth.slice(0, 4)));
    } else if (availableMonths.length > 0) {
      const latest = availableMonths[0];
      if (/^\d{4}-\d{2}$/.test(latest)) {
        setPickerYear(Number(latest.slice(0, 4)));
      }
    }
  }, [selectedMonth, availableMonths]);

  const loadData = useCallback(async () => {
    if (!selectedAccountId) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const key = `${selectedAccountId}|${selectedMonth}|${dateMode}|${settledOnly}|${appliedRules.maxReturnPct}|${appliedRules.minProfitMarginPct}|${appliedRules.zeroSalesSpend}`;
    const cached = cacheRef.current.get(key);
    if (cached) {
      setData(cached);
      if (Array.isArray(cached.availableMonths)) setAvailableMonths(cached.availableMonths);
      setLoading(false);
      setSyncingMonth(true);
    } else {
      setLoading(true);
      setSyncingMonth(false);
    }

    try {
      const qs = new URLSearchParams({
        accountId: selectedAccountId,
        month: selectedMonth,
        dateMode,
        settledOnly: String(settledOnly),
        maxReturnPct: String(appliedRules.maxReturnPct),
        minProfitMarginPct: String(appliedRules.minProfitMarginPct),
        zeroSalesSpend: String(appliedRules.zeroSalesSpend),
      });
      const res = await fetch(`/api/net-earnings?${qs.toString()}`, { signal: ctrl.signal });
      if (!res.ok) return;
      const json = (await res.json()) as NetEarningsResponse;
      if (ctrl.signal.aborted) return;
      cacheRef.current.set(key, json);
      setData(json);
      if (Array.isArray(json.availableMonths)) {
        setAvailableMonths(json.availableMonths);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
        setSyncingMonth(false);
      }
    }
  }, [selectedAccountId, selectedMonth, dateMode, settledOnly, appliedRules, setAvailableMonths]);

  useEffect(() => {
    loadData();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadData]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [breakdownView, outcomeFilter, searchQuery, selectedMonth, pageSize]);

  useEffect(() => {
    setAdsPage(1);
  }, [adsSubTab, verdictFilter, adsSearch, selectedMonth, adsPageSize]);

  const monthChips = useMemo(() => {
    const months = [
      "01", "02", "03", "04", "05", "06",
      "07", "08", "09", "10", "11", "12",
    ];
    return months.map((m) => {
      const ym = `${pickerYear}-${m}`;
      return {
        ym,
        short: new Date(pickerYear, Number(m) - 1, 1).toLocaleDateString("en-IN", { month: "short" }),
        hasOrders: availableMonths.includes(ym),
      };
    });
  }, [pickerYear, availableMonths]);

  const yearsList = useMemo(() => {
    const set = new Set<number>([2025, 2026]);
    for (const ym of availableMonths) {
      if (/^\d{4}/.test(ym)) set.add(Number(ym.slice(0, 4)));
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [availableMonths]);

  // Filtered Breakdown Lists
  const filteredSkus = useMemo(() => {
    const list = data?.skuEarnings ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      if (outcomeFilter === "positive" && !r.isPositive) return false;
      if (outcomeFilter === "negative" && r.isPositive) return false;
      if (outcomeFilter === "returns" && r.rtoQty + r.returnQty === 0) return false;
      if (q) {
        const hay = `${r.sku} ${r.fsn ?? ""} ${r.productName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.skuEarnings, outcomeFilter, searchQuery]);

  const filteredFsns = useMemo(() => {
    const list = data?.fsnEarnings ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      if (outcomeFilter === "positive" && !r.isPositive) return false;
      if (outcomeFilter === "negative" && r.isPositive) return false;
      if (outcomeFilter === "returns" && r.rtoQty + r.returnQty === 0) return false;
      if (q) {
        const hay = `${r.displayFsn} ${r.productTitle} ${r.skus.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.fsnEarnings, outcomeFilter, searchQuery]);

  const filteredOrders = useMemo(() => {
    const list = data?.orderEarnings ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((o) => {
      if (outcomeFilter === "positive" && !o.isPositive) return false;
      if (outcomeFilter === "negative" && o.isPositive) return false;
      if (outcomeFilter === "unsettled" && o.settled) return false;
      if (outcomeFilter === "returns") {
        const st = o.status.toUpperCase();
        if (!["RTO", "RETURNED", "RETURN", "RETURN_REQUESTED"].includes(st)) return false;
      }
      if (q) {
        const hay = `${o.orderId} ${o.orderItemId} ${o.sku} ${o.fsn ?? ""} ${o.productTitle ?? ""} ${o.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.orderEarnings, outcomeFilter, searchQuery]);

  // Filtered Ads Lists
  const filteredAdSkus = useMemo(() => {
    const list = data?.adsDeepDive.skuAds ?? [];
    const q = adsSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (verdictFilter !== "all" && r.verdict !== verdictFilter) return false;
      if (q) {
        const hay = `${r.sku} ${r.fsn ?? ""} ${r.productName} ${r.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.adsDeepDive.skuAds, verdictFilter, adsSearch]);

  const filteredCampaigns = useMemo(() => {
    const list = data?.adsDeepDive.campaignAds ?? [];
    const q = adsSearch.trim().toLowerCase();
    return list.filter((c) => {
      if (verdictFilter !== "all" && c.verdict !== verdictFilter) return false;
      if (q) {
        const hay = `${c.campaignName} ${c.skus.join(" ")} ${c.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.adsDeepDive.campaignAds, verdictFilter, adsSearch]);

  const filteredAdOrders = useMemo(() => {
    const list = data?.adsDeepDive.adOrdersLedger ?? [];
    const q = adsSearch.trim().toLowerCase();
    return list.filter((o) => {
      if (q) {
        const hay = `${o.orderId} ${o.orderItemId} ${o.sku} ${o.fsn ?? ""} ${o.adCampaigns.join(" ")} ${o.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.adsDeepDive.adOrdersLedger, adsSearch]);

  const activeListLength =
    breakdownView === "sku"
      ? filteredSkus.length
      : breakdownView === "fsn"
      ? filteredFsns.length
      : filteredOrders.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);

  const activeAdsLength =
    adsSubTab === "sku"
      ? filteredAdSkus.length
      : adsSubTab === "campaign"
      ? filteredCampaigns.length
      : filteredAdOrders.length;
  const adsTotalPages = Math.max(1, Math.ceil(activeAdsLength / adsPageSize));
  const safeAdsPage = Math.min(adsPage, adsTotalPages);

  // Scatter data for top 35 advertised SKUs
  const scatterData = useMemo(() => {
    return (data?.adsDeepDive.skuAds ?? []).slice(0, 40).map((s) => ({
      sku: s.sku,
      x: Math.round(s.adSpend),
      y: Math.round(s.effectiveProfit),
      z: Math.max(40, Math.min(400, s.totalOrders * 10)),
      verdict: s.verdict,
      roas: s.directRoas.toFixed(2),
      retRate: s.returnRatePct.toFixed(0),
      label: s.verdictLabel,
    }));
  }, [data?.adsDeepDive.skuAds]);

  const handleExportBreakdown = () => {
    const slug = selectedMonth === "all" ? "all-months" : selectedMonth;
    if (breakdownView === "sku") {
      downloadCsv(
        `nexton-earnings-by-sku-${slug}.csv`,
        ["SKU", "FSN", "Product", "Orders", "Delivered", "RTO", "Returned", "Return%", "Net Sales", "Bank Settlement", "Tax Credits", "Ads Cost", "COGS", "Pre-COGS Earning", "Verified Net Profit", "Result"],
        filteredSkus.map((r) => [
          r.sku, r.fsn || "", r.productName, r.totalDispatched, r.deliveredQty, r.rtoQty, r.returnQty,
          r.returnRatePct.toFixed(1), r.netSales.toFixed(2), r.bankSettlement.toFixed(2), r.taxCredits.toFixed(2),
          r.adsCost.toFixed(2), r.cogs !== null ? r.cogs.toFixed(2) : "Missing", r.preCogsEarning.toFixed(2),
          r.netProfit !== null ? r.netProfit.toFixed(2) : "Missing Cost", r.isPositive ? "Positive" : "Negative",
        ])
      );
    } else if (breakdownView === "fsn") {
      downloadCsv(
        `nexton-earnings-by-fsn-${slug}.csv`,
        ["FSN", "Product", "Merged SKUs", "Orders", "Delivered", "RTO+Return%", "Net Sales", "Bank Settlement", "Tax Credits", "Ads Cost", "COGS", "Pre-COGS Earning", "Verified Net Profit", "Result"],
        filteredFsns.map((f) => [
          f.displayFsn, f.productTitle, f.skus.join(" | "), f.totalDispatched, f.deliveredQty,
          f.returnRatePct.toFixed(1), f.netSales.toFixed(2), f.bankSettlement.toFixed(2), f.taxCredits.toFixed(2),
          f.adsCost.toFixed(2), f.cogs !== null ? f.cogs.toFixed(2) : "Partial/Missing", f.preCogsEarning.toFixed(2),
          f.netProfit !== null ? f.netProfit.toFixed(2) : "Partial/Missing", f.isPositive ? "Positive" : "Negative",
        ])
      );
    } else {
      downloadCsv(
        `nexton-earnings-by-order-${slug}.csv`,
        ["Order ID", "Order Item ID", "Date", "SKU", "FSN", "Status", "Settled", "Net Sales", "Bank Settlement", "Tax Credits", "Ads Mode", "Ads Cost", "COGS", "Pre-COGS Earning", "Net Profit"],
        filteredOrders.map((o) => [
          o.orderId, o.orderItemId, o.orderDate, o.sku, o.fsn || "", o.status, o.settled ? "Yes" : "Pending",
          o.netSales.toFixed(2), o.bankSettlement.toFixed(2), o.taxCredits.toFixed(2),
          o.adAttributionMode === "campaign_order_report" ? `Paid (${o.attributionType})` : o.adAttributionMode === "allocated_sku_avg" ? "SKU Avg" : "Organic",
          o.allocatedAdsCost.toFixed(2), o.cogs !== null ? o.cogs.toFixed(2) : "Missing",
          o.preCogsNetEarning.toFixed(2), o.netProfit !== null ? o.netProfit.toFixed(2) : "Missing Cost",
        ])
      );
    }
  };

  const handleExportAdsActions = () => {
    const slug = selectedMonth === "all" ? "all-months" : selectedMonth;
    if (adsSubTab === "campaign") {
      downloadCsv(
        `nexton-ads-campaign-actions-${slug}.csv`,
        ["Campaign", "Type", "SKUs", "Clicks", "Ad Units", "Ad Spend", "Ad Revenue", "ROAS", "Zero-Sales Burn", "Avg Return%", "Linked SKU Earning", "Action", "Reason"],
        filteredCampaigns.map((c) => [
          c.campaignName, c.reportType, c.skuCount, c.clicks, c.adUnits, c.adSpend.toFixed(2),
          c.adRevenue.toFixed(2), c.roas.toFixed(2), c.zeroSalesSpend.toFixed(2), c.avgReturnRatePct.toFixed(1),
          c.linkedSkuProfit.toFixed(2), c.verdictLabel, c.reason,
        ])
      );
    } else {
      downloadCsv(
        `nexton-ads-sku-actions-${slug}.csv`,
        ["SKU", "FSN", "Action", "Reason", "Views", "Clicks", "Ad Units", "Ad Spend", "Ad Revenue", "Direct ROAS", "TACoS%", "SKU Return%", "SKU Net Sales", "SKU Settlement", "COGS", "Effective Profit After Ads"],
        filteredAdSkus.map((s) => [
          s.sku, s.fsn || "", s.verdictLabel, s.reason, s.views, s.clicks, s.adUnits,
          s.adSpend.toFixed(2), s.adRevenue.toFixed(2), s.directRoas.toFixed(2), s.tacosPct.toFixed(1),
          s.returnRatePct.toFixed(1), s.skuNetSales.toFixed(2), s.skuBankSettlement.toFixed(2),
          s.skuCogs !== null ? s.skuCogs.toFixed(2) : "Missing", s.effectiveProfit.toFixed(2),
        ])
      );
    }
  };

  const wf = data?.waterfall;
  const conc = data?.profitConcentration;
  const adsData = data?.adsDeepDive;

  return (
    <div className="w-full space-y-4">
      {/* Page Header & Date Mode Switcher */}
      <FadeIn className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Monthly Net Earnings &amp; Ads Deep-Dive
            </h1>
            <span className="text-[11px] font-bold bg-violet-100 text-violet-700 px-2.5 py-0.5 rounded-full">
              {selectedMonthLabel}
            </span>
            {syncingMonth && (
              <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full animate-pulse">
                Syncing month...
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            See exactly which SKUs, FSNs, Orders, and Ad Campaigns created or drained profit in{" "}
            <strong className="text-slate-700">{selectedAccount?.name || "this account"}</strong>.
          </p>
        </div>

        <div className="inline-flex rounded-xl glass-panel p-1 text-xs font-bold self-start">
          <button
            onClick={() => setDateMode("order")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer",
              dateMode === "order"
                ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Order Cohort Mode
          </button>
          <button
            onClick={() => setDateMode("settlement")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer",
              dateMode === "settlement"
                ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Landmark className="h-3.5 w-3.5" />
            Settlement Date Mode
          </button>
        </div>
      </FadeIn>

      {/* Month & Year Picker */}
      <HoverCard className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Select Month &amp; Year:
            </span>
            {availableMonths.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {availableMonths.slice(0, 10).map((ym) => {
                  const isActive = selectedMonth === ym;
                  return (
                    <button
                      key={ym}
                      onClick={() => setSelectedMonth(ym)}
                      className={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer",
                        isActive
                          ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-sm ring-2 ring-violet-200"
                          : "bg-violet-100/80 text-violet-800 hover:bg-violet-200/80"
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", isActive ? "bg-white" : "bg-emerald-500")} />
                      {formatMonthLabel(ym)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">Pick any month below</span>
            )}
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto">
            <select
              value={pickerYear}
              onChange={(e) => setPickerYear(Number(e.target.value))}
              className="rounded-xl glass-subtle px-3 py-1.5 text-xs font-bold text-slate-800 outline-none cursor-pointer"
            >
              {yearsList.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              onClick={() => setSelectedMonth("all")}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer",
                selectedMonth === "all"
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-sm"
                  : "glass-subtle text-slate-700 hover:bg-white"
              )}
            >
              All Loaded Periods
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
          {monthChips.map((chip) => {
            const isActive = selectedMonth === chip.ym;
            return (
              <button
                key={chip.ym}
                onClick={() => setSelectedMonth(chip.ym)}
                className={cn(
                  "rounded-xl px-2 py-2 text-center transition cursor-pointer relative border",
                  isActive
                    ? "bg-gradient-to-br from-[#7c3aed] to-[#8b5cf6] text-white border-violet-500 shadow-md"
                    : chip.hasOrders
                    ? "bg-white/90 text-slate-800 border-violet-200 hover:border-violet-400"
                    : "bg-white/40 text-slate-400 border-slate-200/70 hover:bg-white/70"
                )}
              >
                <div className="text-[11px] font-extrabold">{chip.short}</div>
                <div className={cn("text-[9px]", isActive ? "text-violet-100" : "text-slate-400")}>
                  {String(pickerYear).slice(2)}
                </div>
                {chip.hasOrders && (
                  <span
                    className={cn(
                      "absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full",
                      isActive ? "bg-white" : "bg-emerald-500"
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      </HoverCard>

      {loading && !data ? (
        <HoverCard className="p-8 space-y-4">
          <div className="flex items-center gap-3 text-sm font-bold text-violet-700">
            <div className="h-5 w-5 rounded-full border-2 border-violet-300 border-t-violet-700 animate-spin" />
            Computing month earnings, FSN grouping, and Ad ROI breakdown...
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-violet-100/50 animate-pulse" />
            ))}
          </div>
        </HoverCard>
      ) : !data || !data.hasData ? (
        <HoverCard className="p-10 text-center space-y-3">
          <Wallet className="h-10 w-10 text-violet-400 mx-auto" />
          <div className="text-base font-bold text-slate-900">No data for {selectedMonthLabel}</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Upload Flipkart Orders, Payments, and Ads reports for this period on{" "}
            <Link href="/uploads" className="text-violet-700 font-bold underline">
              Uploads
            </Link>{" "}
            or pick another month above.
          </p>
        </HoverCard>
      ) : (
        <>
          {/* Monthly Net Earning Waterfall Strip */}
          <HoverCard className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-violet-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  {selectedMonthLabel} — Net Earning Waterfall
                </h2>
                {wf && (
                  <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {wf.cohortMaturity.settledOrders.toLocaleString("en-IN")}/
                    {wf.cohortMaturity.totalActiveOrders.toLocaleString("en-IN")} Orders Settled (
                    {wf.cohortMaturity.settledPct.toFixed(0)}%)
                  </span>
                )}
              </div>

              {data.monthDelta && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="text-slate-500">vs {formatMonthLabel(data.monthDelta.prevMonth)}:</span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full",
                      data.monthDelta.actualEarningsDelta >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    )}
                  >
                    {data.monthDelta.actualEarningsDelta >= 0 ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    Earning {data.monthDelta.actualEarningsDelta >= 0 ? "+" : ""}
                    {formatINR(data.monthDelta.actualEarningsDelta, 0)}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full",
                      data.monthDelta.returnRateDelta <= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    )}
                  >
                    Return/RTO {data.monthDelta.returnRateDelta >= 0 ? "+" : ""}
                    {data.monthDelta.returnRateDelta.toFixed(1)}%
                  </span>
                  <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full">
                    Ads {data.monthDelta.adsSpendDelta >= 0 ? "+" : ""}
                    {formatINR(data.monthDelta.adsSpendDelta, 0)}
                  </span>
                </div>
              )}
            </div>

            {wf && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-2xl bg-white/85 border border-violet-100 p-3.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Gross → Net Sales</div>
                  <div className="text-lg font-extrabold text-slate-900 mt-1">
                    <AnimatedNumber
                      value={Math.abs(wf.netSales)}
                      prefix={wf.netSales < 0 ? "-₹" : "₹"}
                      decimals={0}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Gross {formatINR(wf.grossSales, 0)} • {wf.totalDispatched} units
                  </div>
                </div>

                <div className="rounded-2xl bg-white/85 border border-violet-100 p-3.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Orders Settlement</div>
                  <div className="text-lg font-extrabold text-violet-700 mt-1">
                    <AnimatedNumber
                      value={Math.abs(wf.ordersSettlement)}
                      prefix={wf.ordersSettlement < 0 ? "-₹" : "₹"}
                      decimals={0}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Fees {formatINR(wf.mpFees, 0)} • SPF +{formatINR(wf.claimPayment, 0)}
                  </div>
                </div>

                <div className="rounded-2xl bg-white/85 border border-indigo-100 p-3.5">
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Bank Cash (NEFT)</div>
                  <div className="text-lg font-extrabold text-indigo-700 mt-1">
                    <AnimatedNumber
                      value={Math.abs(wf.actualBankCash)}
                      prefix={wf.actualBankCash < 0 ? "-₹" : "₹"}
                      decimals={0}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    After Wallet Ads &amp; Fines ({formatINR(wf.accountAdjustmentsTotal, 0)})
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-200 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase text-emerald-700">
                    Actual Earnings (Pre-COGS)
                  </div>
                  <div className="text-lg font-extrabold text-emerald-700 mt-1">
                    <AnimatedNumber
                      value={Math.abs(wf.actualEarnings)}
                      prefix={wf.actualEarnings < 0 ? "-₹" : "₹"}
                      decimals={0}
                    />
                  </div>
                  <div className="text-[11px] text-emerald-700/80 mt-0.5">
                    Incl. +{formatINR(wf.inputTaxCreditsTotal, 0)} ITC/TCS/TDS
                  </div>
                </div>

                <div className="rounded-2xl bg-white/85 border border-amber-200/80 p-3.5">
                  <div className="text-[10px] font-bold uppercase text-amber-700">PLA/PCA Ads &amp; COGS</div>
                  <div className="text-sm font-extrabold text-amber-700 mt-1">
                    Ads: {formatINR(wf.adsCost, 0)}
                  </div>
                  <div className="text-xs font-bold text-slate-700 mt-0.5">
                    COGS: {wf.cogs > 0 ? formatINR(wf.cogs, 0) : "₹0 (Not costed)"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {wf.costedSkuCount}/{wf.totalSkus} SKUs costed ({wf.costCoveragePct.toFixed(0)}%)
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white p-3.5 shadow-md">
                  <div className="text-[10px] font-bold uppercase text-violet-100">
                    Verified Net Profit
                  </div>
                  <div className="text-lg font-extrabold mt-1">
                    {wf.costedSkuCount > 0 ? formatINR(wf.verifiedNetProfit, 0) : "COGS Needed"}
                  </div>
                  <div className="text-[11px] text-violet-100/90 mt-0.5">
                    Ret/RTO: {wf.returnRatePct.toFixed(1)}% ({wf.rtoQty + wf.returnQty} units)
                  </div>
                </div>
              </div>
            )}

            {/* Helpful Alerts when FSN or Cost Sheet is incomplete */}
            {wf && (wf.uncostedSkuCount > 0 || (conc && conc.missingFsnOrders > 0)) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50/90 border border-amber-200/90 px-4 py-2.5 text-xs text-amber-900">
                <div className="flex flex-wrap items-center gap-3">
                  {wf.uncostedSkuCount > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      <strong>{wf.uncostedSkuCount} SKUs missing Cost Sheet:</strong> pre-COGS profit is{" "}
                      <strong>{formatINR(wf.uncostedProfitBeforeCogs, 0)}</strong> (real profit drops once you enter COGS).
                    </span>
                  )}
                  {conc && conc.missingFsnOrders > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <Package className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                      <strong>{conc.missingFsnOrders.toLocaleString("en-IN")} orders</strong> were imported before FSN tracking — re-upload your{" "}
                      <strong>Orders Excel</strong> once on Uploads (0 duplicates added) to group by FSN automatically.
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {wf.uncostedSkuCount > 0 && (
                    <Link
                      href="/cost-sheet"
                      className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      Fill Cost Sheet →
                    </Link>
                  )}
                  {conc && conc.missingFsnOrders > 0 && (
                    <Link
                      href="/uploads"
                      className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      Update Orders →
                    </Link>
                  )}
                </div>
              </div>
            )}
          </HoverCard>

          {/* Main Workspace Tabs: Where Earnings Came From vs Ads Deep-Dive */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-2xl glass-panel p-1.5 gap-1">
              <button
                onClick={() => setMainTab("breakdown")}
                className={cn(
                  "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer",
                  mainTab === "breakdown"
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-md"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Wallet className="h-4 w-4" />
                Where Earnings Came From (SKU / FSN / Orders)
              </button>
              <button
                onClick={() => setMainTab("ads")}
                className={cn(
                  "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer",
                  mainTab === "ads"
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-md"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Megaphone className="h-4 w-4" />
                Ads Deep-Dive (Continue vs. Stop)
                {adsData && adsData.verdictCounts.stop > 0 && (
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-extrabold",
                      mainTab === "ads" ? "bg-rose-500 text-white" : "bg-rose-100 text-rose-700"
                    )}
                  >
                    {adsData.verdictCounts.stop} Stop
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* ============================================================== */}
          {/* TAB 1: WHERE EARNINGS CAME FROM                                */}
          {/* ============================================================== */}
          {mainTab === "breakdown" && conc && (
            <div className="space-y-4">
              {/* Positive vs Negative Concentration Strip */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <HoverCard className="p-4 border-l-4 border-l-emerald-500">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
                    <span>Positive Earning SKUs</span>
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">
                    {conc.positiveSkuCount} SKUs
                  </div>
                  <div className="text-xs font-bold text-emerald-700 mt-0.5">
                    +{formatINR(conc.positiveSkuTotal, 0)} contributed
                  </div>
                </HoverCard>

                <HoverCard className="p-4 border-l-4 border-l-rose-500">
                  <div className="flex items-center justify-between text-xs font-bold text-rose-700">
                    <span>Loss / Negative SKUs</span>
                    <TrendingDown className="h-4 w-4" />
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">
                    {conc.negativeSkuCount} SKUs
                  </div>
                  <div className="text-xs font-bold text-rose-600 mt-0.5">
                    {formatINR(conc.negativeSkuTotal, 0)} eroded
                  </div>
                </HoverCard>

                <HoverCard className="p-4 border-l-4 border-l-violet-500">
                  <div className="flex items-center justify-between text-xs font-bold text-violet-700">
                    <span>Positive vs Negative Orders</span>
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">
                    <span className="text-emerald-700">{conc.positiveOrderCount.toLocaleString("en-IN")}</span>{" "}
                    positive •{" "}
                    <span className="text-rose-600">{conc.negativeOrderCount.toLocaleString("en-IN")}</span>{" "}
                    negative
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    +{formatINR(conc.positiveOrderTotal, 0)} vs {formatINR(conc.negativeOrderTotal, 0)}
                  </div>
                </HoverCard>

                <HoverCard className="p-4 border-l-4 border-l-amber-500">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-800">
                    <span>Return &amp; Account Leakage</span>
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="text-xl font-extrabold text-amber-700 mt-1">
                    {formatINR(wf?.returnLeakageValue ?? 0, 0)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {((wf?.rtoQty ?? 0) + (wf?.returnQty ?? 0)).toLocaleString("en-IN")} returned/RTO units
                  </div>
                </HoverCard>
              </div>

              {/* Controls Toolbar: View Switch + Outcome Pills + Search + Export */}
              <HoverCard className="p-3.5 space-y-3">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  {/* Left: SKU / FSN / Orders Switch */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-violet-50/90 p-1 text-xs font-bold">
                      {[
                        { id: "sku" as const, label: `By SKU (${data.skuEarnings.length})` },
                        { id: "fsn" as const, label: `By FSN (${data.fsnEarnings.length})` },
                        { id: "orders" as const, label: `By Order (${data.orderEarnings.length})` },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => setBreakdownView(tab.id)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg transition cursor-pointer",
                            breakdownView === tab.id
                              ? "bg-violet-600 text-white shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Positive / Negative Filters */}
                    <div className="inline-flex flex-wrap rounded-xl bg-white/80 border border-violet-100 p-1 text-[11px] font-bold gap-0.5">
                      {[
                        { id: "all" as const, label: "All" },
                        { id: "positive" as const, label: "Positive (+)" },
                        { id: "negative" as const, label: "Negative (-)" },
                        { id: "returns" as const, label: "Has Returns/RTO" },
                        ...(breakdownView === "orders"
                          ? [{ id: "unsettled" as const, label: "Pending Payout" }]
                          : []),
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setOutcomeFilter(f.id)}
                          className={cn(
                            "px-2.5 py-1 rounded-lg transition cursor-pointer",
                            outcomeFilter === f.id
                              ? f.id === "negative"
                                ? "bg-rose-600 text-white"
                                : f.id === "positive"
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-900 text-white"
                              : "text-slate-600 hover:bg-violet-50"
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Right: Search + CSV Export */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          breakdownView === "orders"
                            ? "Search Order ID, SKU, FSN..."
                            : "Search SKU, FSN, product..."
                        }
                        className="w-full rounded-xl glass-subtle pl-8 pr-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-violet-300"
                      />
                    </div>
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="text-xs font-bold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      onClick={handleExportBreakdown}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs hover:opacity-95 transition cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>
                </div>
              </HoverCard>

              {/* Breakdown Table Card */}
              <HoverCard className="overflow-hidden">
                {breakdownView === "sku" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">SKU / FSN &amp; Product</th>
                          <th className="px-3 py-3 text-right">Orders &amp; Ret%</th>
                          <th className="px-3 py-3 text-right">Net Sales</th>
                          <th className="px-3 py-3 text-right">Settlement + ITC</th>
                          <th className="px-3 py-3 text-right">Ads (TACoS)</th>
                          <th className="px-3 py-3 text-right">COGS</th>
                          <th className="px-3 py-3 text-right">Net Earning</th>
                          <th className="px-3 py-3 text-right">Share</th>
                          <th className="px-3 py-3 text-center">Orders</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredSkus.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-10 text-center text-slate-400">
                              No SKUs match the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredSkus
                            .slice((safePage - 1) * pageSize, safePage * pageSize)
                            .map((r, idx) => {
                              const effective = r.netProfit ?? r.preCogsEarning;
                              return (
                                <tr key={`${r.sku}-${idx}`} className="hover:bg-white/60 transition">
                                  <td className="px-4 py-2.5 max-w-[260px]">
                                    <div className="font-extrabold text-slate-900 truncate" title={r.sku}>
                                      {r.sku}
                                    </div>
                                    <div className="text-[10px] text-slate-500 flex flex-wrap gap-1.5 mt-0.5">
                                      {r.fsn ? (
                                        <span className="font-mono bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded">
                                          {r.fsn}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">No FSN</span>
                                      )}
                                      {r.productName && (
                                        <span className="truncate max-w-[160px]" title={r.productName}>
                                          {r.productName}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div className="font-bold text-slate-800">
                                      {r.deliveredQty}/{r.totalDispatched} deliv
                                    </div>
                                    <div
                                      className={cn(
                                        "text-[10px] font-bold",
                                        r.returnRatePct >= 30 ? "text-rose-600" : "text-slate-500"
                                      )}
                                    >
                                      {r.rtoQty + r.returnQty} ret ({r.returnRatePct.toFixed(0)}%)
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                                    {formatINR(r.netSales, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <div className="font-bold text-violet-700">
                                      {formatINR(r.bankSettlement, 0)}
                                    </div>
                                    <div className="text-[10px] text-emerald-700">
                                      +{formatINR(r.taxCredits, 0)} ITC
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <div className="font-bold text-amber-700">{formatINR(r.adsCost, 0)}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {r.adsCost > 0 ? `${r.tacosPct.toFixed(1)}% TACoS` : "Organic"}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    {r.cogs !== null ? (
                                      <span className="font-semibold text-slate-700">
                                        {formatINR(r.cogs, 0)}
                                      </span>
                                    ) : (
                                      <Link
                                        href="/cost-sheet"
                                        className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full hover:bg-amber-100"
                                      >
                                        Add Cost
                                      </Link>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div
                                      className={cn(
                                        "font-extrabold text-sm",
                                        effective >= 0 ? "text-emerald-700" : "text-rose-600"
                                      )}
                                    >
                                      {effective >= 0 ? "+" : ""}
                                      {formatINR(effective, 0)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {r.netProfit !== null ? "Verified" : "Pre-COGS"} ({r.marginPct.toFixed(1)}%)
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold text-slate-600">
                                    {effective > 0 ? `${r.shareOfEarningsPct.toFixed(1)}%` : "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-center">
                                    <button
                                      onClick={() => {
                                        setSearchQuery(r.sku);
                                        setBreakdownView("orders");
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Eye className="h-3 w-3" />
                                      Orders
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {breakdownView === "fsn" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">FSN &amp; Product Title</th>
                          <th className="px-3 py-3">Mapped SKUs</th>
                          <th className="px-3 py-3 text-right">Orders &amp; Ret%</th>
                          <th className="px-3 py-3 text-right">Net Sales</th>
                          <th className="px-3 py-3 text-right">Settlement + ITC</th>
                          <th className="px-3 py-3 text-right">Ads Cost</th>
                          <th className="px-3 py-3 text-right">COGS</th>
                          <th className="px-3 py-3 text-right">FSN Net Earning</th>
                          <th className="px-3 py-3 text-center">Drilldown</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredFsns.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-10 text-center text-slate-400">
                              No FSNs match the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredFsns
                            .slice((safePage - 1) * pageSize, safePage * pageSize)
                            .map((f) => {
                              const effective = f.netProfit ?? f.preCogsEarning;
                              return (
                                <tr key={f.fsnKey} className="hover:bg-white/60 transition">
                                  <td className="px-4 py-2.5 max-w-[260px]">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "font-mono font-extrabold text-xs px-2 py-0.5 rounded",
                                          f.fsnMissing
                                            ? "bg-amber-50 text-amber-700"
                                            : "bg-violet-100 text-violet-800"
                                        )}
                                      >
                                        {f.displayFsn}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 truncate mt-1" title={f.productTitle}>
                                      {f.productTitle}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                                      {f.skus.slice(0, 3).map((sk) => (
                                        <span
                                          key={sk}
                                          className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded"
                                        >
                                          {sk}
                                        </span>
                                      ))}
                                      {f.skus.length > 3 && (
                                        <span className="text-[10px] text-slate-500">
                                          +{f.skus.length - 3}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div className="font-bold">
                                      {f.deliveredQty}/{f.totalDispatched}
                                    </div>
                                    <div
                                      className={cn(
                                        "text-[10px] font-bold",
                                        f.returnRatePct >= 30 ? "text-rose-600" : "text-slate-500"
                                      )}
                                    >
                                      {f.returnRatePct.toFixed(0)}% ret
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-semibold">
                                    {formatINR(f.netSales, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <div className="font-bold text-violet-700">
                                      {formatINR(f.bankSettlement, 0)}
                                    </div>
                                    <div className="text-[10px] text-emerald-700">
                                      +{formatINR(f.taxCredits, 0)} ITC
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                                    {formatINR(f.adsCost, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-[11px]">
                                    {f.cogs !== null ? formatINR(f.cogs, 0) : "Missing"}
                                    <div className="text-[10px] text-slate-400">
                                      {f.costedSkus}/{f.totalSkus} SKUs
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div
                                      className={cn(
                                        "font-extrabold text-sm",
                                        effective >= 0 ? "text-emerald-700" : "text-rose-600"
                                      )}
                                    >
                                      {effective >= 0 ? "+" : ""}
                                      {formatINR(effective, 0)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {f.hasAllCosts ? "Verified" : "Pre-COGS"} ({f.marginPct.toFixed(1)}%)
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-center">
                                    <button
                                      onClick={() => {
                                        setSearchQuery(f.fsnMissing ? f.skus[0] || "" : f.displayFsn);
                                        setBreakdownView("orders");
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Eye className="h-3 w-3" />
                                      Orders
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {breakdownView === "orders" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">Order ID &amp; Date</th>
                          <th className="px-3 py-3">SKU / FSN</th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-3 py-3 text-right">Net Sales</th>
                          <th className="px-3 py-3 text-right">Bank Settlement</th>
                          <th className="px-3 py-3 text-right">Tax Credits</th>
                          <th className="px-3 py-3 text-right">Ads Cost</th>
                          <th className="px-3 py-3 text-right">COGS</th>
                          <th className="px-3 py-3 text-right">Order Earning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredOrders.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-10 text-center text-slate-400">
                              No orders match the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders
                            .slice((safePage - 1) * pageSize, safePage * pageSize)
                            .map((o) => {
                              const effective = o.netProfit ?? o.preCogsNetEarning;
                              const stUpper = o.status.toUpperCase();
                              const isBadStatus = ["RTO", "RETURNED", "RETURN", "RETURN_REQUESTED", "CANCELLED"].includes(stUpper);
                              return (
                                <tr key={o.orderItemId} className="hover:bg-white/60 transition">
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <div className="font-mono font-bold text-slate-900">{o.orderId}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {o.orderDate} • #{o.orderItemId}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 max-w-[200px]">
                                    <div className="font-bold text-slate-800 truncate" title={o.sku}>
                                      {o.sku}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {o.fsn || "No FSN"} {o.fulfilmentSource ? `• ${o.fulfilmentSource}` : ""}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span
                                      className={cn(
                                        "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                        isBadStatus
                                          ? "bg-rose-50 text-rose-700 border-rose-200"
                                          : o.settled
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : "bg-amber-50 text-amber-800 border-amber-200"
                                      )}
                                    >
                                      {o.status}
                                    </span>
                                    {!o.settled && stUpper !== "CANCELLED" && (
                                      <div className="text-[9px] text-amber-700 font-bold mt-0.5">
                                        Pending Payout
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-semibold">
                                    {formatINR(o.netSales, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <div className={cn("font-bold", o.bankSettlement >= 0 ? "text-violet-700" : "text-rose-600")}>
                                      {formatINR(o.bankSettlement, 0)}
                                    </div>
                                    {o.claimPayment > 0 && (
                                      <div className="text-[9px] text-emerald-700">
                                        Incl. SPF +{formatINR(o.claimPayment, 0)}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">
                                    {formatINR(o.taxCredits, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <div className="font-bold text-amber-700">
                                      {formatINR(o.allocatedAdsCost, 0)}
                                    </div>
                                    <div
                                      className={cn(
                                        "text-[9px] font-bold",
                                        o.isAdAttributed ? "text-indigo-700" : "text-slate-400"
                                      )}
                                    >
                                      {o.isAdAttributed
                                        ? `Paid (${o.attributionType || "Ad"})`
                                        : o.adAttributionMode === "allocated_sku_avg"
                                        ? "SKU Avg"
                                        : "Organic"}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    {o.cogs !== null ? formatINR(o.cogs, 0) : "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div
                                      className={cn(
                                        "font-extrabold text-sm",
                                        effective >= 0 ? "text-emerald-700" : "text-rose-600"
                                      )}
                                    >
                                      {effective >= 0 ? "+" : ""}
                                      {formatINR(effective, 0)}
                                    </div>
                                    <div className="text-[9px] text-slate-400">
                                      {o.netProfit !== null ? "Verified" : "Pre-COGS"}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <PaginationBar
                  page={safePage}
                  totalPages={totalPages}
                  totalItems={activeListLength}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                />
              </HoverCard>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: ADS DEEP-DIVE (CONTINUE VS STOP + PAID VS ORGANIC)      */}
          {/* ============================================================== */}
          {mainTab === "ads" && adsData && (
            <div className="space-y-4">
              {/* Reconciliation & Paid vs Organic Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <HoverCard className="lg:col-span-5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                      Ad Spend &amp; Wallet Reconciliation
                    </span>
                    <Megaphone className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="glass-subtle rounded-xl p-2.5">
                      <div className="text-slate-500 text-[10px] font-bold">PLA + PCA Reports</div>
                      <div className="text-base font-extrabold text-amber-700 mt-0.5">
                        {formatINR(adsData.reconciliation.totalReportSpend, 0)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        PLA {formatINR(adsData.reconciliation.plaSpend, 0)} • PCA{" "}
                        {formatINR(adsData.reconciliation.pcaSpend, 0)}
                      </div>
                    </div>
                    <div className="glass-subtle rounded-xl p-2.5">
                      <div className="text-slate-500 text-[10px] font-bold">Wallet Bank Deducted</div>
                      <div className="text-base font-extrabold text-indigo-700 mt-0.5">
                        {formatINR(adsData.reconciliation.walletTotalDeducted, 0)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatINR(adsData.reconciliation.walletAdsCost, 0)} +{" "}
                        {formatINR(adsData.reconciliation.walletAdsGst, 0)} GST ITC
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 bg-white/70 rounded-xl px-3 py-2 border border-violet-100">
                    <strong>Why they can differ:</strong> Wallet NEFT deducts lump-sum recharges (+18% GST) on settlement dates, while PLA reports track daily click-spend by product.
                  </div>
                </HoverCard>

                <HoverCard className="lg:col-span-7 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-violet-700">
                      Order-Level Paid vs. Organic Split
                    </span>
                    {adsData.paidVsOrganic.hasCampaignOrderReport ? (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                        Campaign Order Report Active ({conc?.matchedAdOrdersCount ?? 0} matched orders)
                      </span>
                    ) : (
                      <Link
                        href="/uploads"
                        className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full hover:bg-amber-200"
                      >
                        <UploadCloud className="h-3 w-3" />
                        Upload Optional Campaign Order CSV for Exact Paid Orders →
                      </Link>
                    )}
                  </div>

                  {adsData.paidVsOrganic.hasCampaignOrderReport ? (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-indigo-50/80 border border-indigo-200 p-3">
                        <div className="text-[10px] font-extrabold uppercase text-indigo-700">
                          Ad-Attributed Orders (Paid)
                        </div>
                        <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                          {adsData.paidVsOrganic.paid.count.toLocaleString("en-IN")} orders
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Sales {formatINR(adsData.paidVsOrganic.paid.netSales, 0)} • Ret{" "}
                          {adsData.paidVsOrganic.paid.returnRatePct.toFixed(1)}%
                        </div>
                        <div
                          className={cn(
                            "text-xs font-extrabold mt-1",
                            adsData.paidVsOrganic.paid.earning >= 0 ? "text-emerald-700" : "text-rose-600"
                          )}
                        >
                          Net Earning: {formatINR(adsData.paidVsOrganic.paid.earning, 0)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                        <div className="text-[10px] font-extrabold uppercase text-emerald-700">
                          Organic Orders (No Ad Click)
                        </div>
                        <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                          {adsData.paidVsOrganic.organic.count.toLocaleString("en-IN")} orders
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Sales {formatINR(adsData.paidVsOrganic.organic.netSales, 0)} • Ret{" "}
                          {adsData.paidVsOrganic.organic.returnRatePct.toFixed(1)}%
                        </div>
                        <div
                          className={cn(
                            "text-xs font-extrabold mt-1",
                            adsData.paidVsOrganic.organic.earning >= 0 ? "text-emerald-700" : "text-rose-600"
                          )}
                        >
                          Net Earning: {formatINR(adsData.paidVsOrganic.organic.earning, 0)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-violet-50/70 border border-violet-100 p-3 text-xs text-slate-600 leading-relaxed">
                      Currently using <strong>PLA Consolidated FSN CSV</strong> (SKU + Campaign level). All SKU Ad Spend &amp; Profit-After-Ads decisions below are <strong>100% accurate at SKU level</strong>. If you also download{" "}
                      <strong>Seller Hub → Ads → Other Reports → PLA → Campaign Order Report</strong> and drop it in{" "}
                      <Link href="/uploads" className="text-violet-700 font-bold underline">
                        Uploads
                      </Link>
                      , Nexton will automatically tag individual Paid vs Organic Order IDs here.
                    </div>
                  )}
                </HoverCard>
              </div>

              {/* Action Verdict Pills + Plain-English Adjustable Rules Toggle */}
              <HoverCard className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setVerdictFilter("all")}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer",
                        verdictFilter === "all"
                          ? "bg-slate-900 text-white"
                          : "glass-subtle text-slate-700 hover:bg-white"
                      )}
                    >
                      All ({adsData.skuAds.length})
                    </button>
                    <button
                      onClick={() => setVerdictFilter("scale")}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border",
                        verdictFilter === "scale"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Continue / Scale ({adsData.verdictCounts.scale})
                    </button>
                    <button
                      onClick={() => setVerdictFilter("optimize")}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border",
                        verdictFilter === "optimize"
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                      )}
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Optimize / Lower Bids ({adsData.verdictCounts.optimize})
                    </button>
                    <button
                      onClick={() => setVerdictFilter("stop")}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border",
                        verdictFilter === "stop"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100"
                      )}
                    >
                      <OctagonX className="h-3.5 w-3.5" />
                      Stop / Pause ({adsData.verdictCounts.stop})
                    </button>
                    <button
                      onClick={() => setVerdictFilter("monitor")}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border",
                        verdictFilter === "monitor"
                          ? "bg-slate-700 text-white border-slate-700"
                          : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                      )}
                    >
                      Monitor ({adsData.verdictCounts.monitor})
                    </button>
                  </div>

                  <button
                    onClick={() => setShowRules((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl glass-subtle px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-white cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {showRules ? "Hide Decision Rules" : "Adjust Continue/Stop Rules"}
                  </button>
                </div>

                {showRules && (
                  <div className="rounded-2xl bg-violet-50/70 border border-violet-200 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-violet-900">
                      <Info className="h-4 w-4 text-violet-600" />
                      Simple Business Rules used to tag every SKU/Campaign as Continue, Optimize, or Stop:
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="bg-white/90 rounded-xl p-3 border border-violet-100">
                        <label className="font-bold text-slate-800 block">
                          Flag High Return / RTO above (%)
                        </label>
                        <p className="text-[10px] text-slate-500 mb-1.5">
                          If returns pass this %, ads waste money shipping failed orders.
                        </p>
                        <input
                          type="number"
                          min={5}
                          max={90}
                          value={draftRules.maxReturnPct}
                          onChange={(e) =>
                            setDraftRules((r) => ({ ...r, maxReturnPct: Number(e.target.value || 30) }))
                          }
                          className="w-full rounded-lg border border-violet-200 px-2.5 py-1.5 font-bold text-slate-900"
                        />
                      </div>

                      <div className="bg-white/90 rounded-xl p-3 border border-violet-100">
                        <label className="font-bold text-slate-800 block">
                          Stop Zero-Sales Spend above (₹)
                        </label>
                        <p className="text-[10px] text-slate-500 mb-1.5">
                          Pause campaigns/SKUs burning this much ₹ with 0 ad orders.
                        </p>
                        <input
                          type="number"
                          min={50}
                          step={100}
                          value={draftRules.zeroSalesSpend}
                          onChange={(e) =>
                            setDraftRules((r) => ({ ...r, zeroSalesSpend: Number(e.target.value || 500) }))
                          }
                          className="w-full rounded-lg border border-violet-200 px-2.5 py-1.5 font-bold text-slate-900"
                        />
                      </div>

                      <div className="bg-white/90 rounded-xl p-3 border border-violet-100">
                        <label className="font-bold text-slate-800 block">
                          Target Profit Margin for Scaling (%)
                        </label>
                        <p className="text-[10px] text-slate-500 mb-1.5">
                          Minimum net margin after ads needed to mark &ldquo;Scale Winner&rdquo;.
                        </p>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={draftRules.minProfitMarginPct}
                          onChange={(e) =>
                            setDraftRules((r) => ({
                              ...r,
                              minProfitMarginPct: Number(e.target.value || 5),
                            }))
                          }
                          className="w-full rounded-lg border border-violet-200 px-2.5 py-1.5 font-bold text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          const def = { maxReturnPct: 30, minProfitMarginPct: 5, zeroSalesSpend: 500 };
                          setDraftRules(def);
                          setAppliedRules(def);
                        }}
                        className="rounded-xl glass-subtle px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-white cursor-pointer"
                      >
                        Reset Defaults
                      </button>
                      <button
                        onClick={() => setAppliedRules(draftRules)}
                        className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        Apply Decision Rules
                      </button>
                    </div>
                  </div>
                )}
              </HoverCard>

              {/* 4-Quadrant Ad Spend vs Net Earning Scatter Chart */}
              {scatterData.length > 0 && (
                <HoverCard className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-violet-600" />
                        Ad Spend vs. Net Earning After Ads (Top 40 SKUs)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Above the dashed ₹0 line = Positive earner after ads. Below ₹0 line = Negative bleeders to optimize or stop.
                      </p>
                    </div>
                  </div>
                  <div className="h-72 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <ScatterChart margin={{ top: 12, right: 20, bottom: 10, left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ede9fe" />
                        <XAxis
                          type="number"
                          dataKey="x"
                          name="Ad Spend"
                          tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                        />
                        <YAxis
                          type="number"
                          dataKey="y"
                          name="Net Earning After Ads"
                          tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                        />
                        <ZAxis type="number" dataKey="z" range={[60, 380]} />
                        <ReferenceLine y={0} stroke="#e11d48" strokeDasharray="4 4" strokeWidth={1.5} />
                        <Tooltip
                          cursor={{ strokeDasharray: "3 3" }}
                          content={({ active, payload }) => {
                            if (!active || !payload || !payload.length) return null;
                            const p = payload[0]?.payload as (typeof scatterData)[number] | undefined;
                            if (!p) return null;
                            return (
                              <div className="rounded-xl bg-white/95 border border-violet-200 shadow-lg p-2.5 text-xs space-y-1">
                                <div className="font-extrabold text-slate-900">{p.sku}</div>
                                <div className="text-amber-700 font-bold">Ad Spend: {formatINR(p.x, 0)}</div>
                                <div className={p.y >= 0 ? "text-emerald-700 font-bold" : "text-rose-600 font-bold"}>
                                  After-Ads Earning: {formatINR(p.y, 0)}
                                </div>
                                <div className="text-slate-500 text-[10px]">
                                  ROAS: {p.roas}x • Return: {p.retRate}% • {p.label}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Scatter data={scatterData}>
                          {scatterData.map((entry, idx) => (
                            <Cell
                              key={`${entry.sku}-${idx}`}
                              fill={VERDICT_META[entry.verdict].color}
                              fillOpacity={0.85}
                            />
                          ))}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </HoverCard>
              )}

              {/* Ads Sub-Tabs Toolbar */}
              <HoverCard className="p-3.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="inline-flex rounded-xl bg-violet-50/90 p-1 text-xs font-bold self-start">
                    {[
                      { id: "sku" as const, label: `SKU Ads Matrix (${adsData.skuAds.length})` },
                      { id: "campaign" as const, label: `Campaigns (${adsData.campaignAds.length})` },
                      {
                        id: "orders" as const,
                        label: `${
                          adsData.paidVsOrganic.hasCampaignOrderReport ? "Paid Orders" : "Allocated Order Ads"
                        } (${adsData.adOrdersLedger.length})`,
                      },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setAdsSubTab(t.id)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg transition cursor-pointer",
                          adsSubTab === t.id
                            ? "bg-violet-600 text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={adsSearch}
                        onChange={(e) => setAdsSearch(e.target.value)}
                        placeholder="Search SKU, campaign, or order..."
                        className="w-full rounded-xl glass-subtle pl-8 pr-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-violet-300"
                      />
                    </div>
                    <button
                      onClick={handleExportAdsActions}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Action List
                    </button>
                  </div>
                </div>
              </HoverCard>

              {/* Ads Sub-Tab Tables */}
              <HoverCard className="overflow-hidden">
                {adsSubTab === "sku" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">SKU &amp; Action Decision</th>
                          <th className="px-3 py-3 text-right">Clicks / CTR</th>
                          <th className="px-3 py-3 text-right">Ad Units / CVR</th>
                          <th className="px-3 py-3 text-right">Ad Spend</th>
                          <th className="px-3 py-3 text-right">ROAS / TACoS</th>
                          <th className="px-3 py-3 text-right">Real Ret%</th>
                          <th className="px-3 py-3 text-right">Settlement</th>
                          <th className="px-3 py-3 text-right">After-Ads Earning</th>
                          <th className="px-3 py-3 text-center">Fix</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredAdSkus.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-10 text-center text-slate-400">
                              No advertised SKUs found for this filter.
                            </td>
                          </tr>
                        ) : (
                          filteredAdSkus
                            .slice((safeAdsPage - 1) * adsPageSize, safeAdsPage * adsPageSize)
                            .map((s, idx) => (
                              <tr key={`${s.sku}-${idx}`} className="hover:bg-white/60 transition">
                                <td className="px-4 py-3 max-w-[300px]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-extrabold text-slate-900">{s.sku}</span>
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border",
                                        VERDICT_META[s.verdict].badge
                                      )}
                                    >
                                      <span className={cn("h-1.5 w-1.5 rounded-full", VERDICT_META[s.verdict].dot)} />
                                      {s.verdictLabel}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 mt-1 leading-snug">
                                    {s.reason}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <div className="font-bold">{s.clicks.toLocaleString("en-IN")}</div>
                                  <div className="text-[10px] text-slate-500">CTR {s.ctrPct.toFixed(2)}%</div>
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <div className="font-bold">{s.adUnits}</div>
                                  <div className="text-[10px] text-slate-500">CVR {s.cvrPct.toFixed(1)}%</div>
                                </td>
                                <td className="px-3 py-3 text-right font-extrabold text-amber-700 whitespace-nowrap">
                                  {formatINR(s.adSpend, 0)}
                                  <div className="text-[10px] font-normal text-slate-500">
                                    Rev {formatINR(s.adRevenue, 0)}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <div className="font-bold text-slate-900">{s.directRoas.toFixed(2)}x ROAS</div>
                                  <div className="text-[10px] text-slate-500">
                                    TACoS {s.tacosPct > 200 ? ">200%" : `${s.tacosPct.toFixed(1)}%`}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <span
                                    className={cn(
                                      "font-extrabold",
                                      s.returnRatePct >= appliedRules.maxReturnPct
                                        ? "text-rose-600"
                                        : "text-slate-700"
                                    )}
                                  >
                                    {s.returnRatePct.toFixed(0)}%
                                  </span>
                                  <div className="text-[10px] text-slate-500">
                                    {s.returnRtoQty}/{s.totalOrders}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-right font-bold text-violet-700">
                                  {formatINR(s.skuBankSettlement, 0)}
                                </td>
                                <td className="px-3 py-3 text-right whitespace-nowrap">
                                  <div
                                    className={cn(
                                      "font-extrabold text-sm",
                                      s.effectiveProfit >= 0 ? "text-emerald-700" : "text-rose-600"
                                    )}
                                  >
                                    {s.effectiveProfit >= 0 ? "+" : ""}
                                    {formatINR(s.effectiveProfit, 0)}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {s.hasCost ? "Verified" : "Pre-COGS"}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  {(s.verdict === "stop" || s.verdict === "optimize") && s.totalOrders > 0 ? (
                                    <button
                                      onClick={() =>
                                        router.push(
                                          `/simulator?sku=${encodeURIComponent(s.sku)}&rto=${Math.round(s.returnRatePct)}`
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                                    >
                                      <Calculator className="h-3 w-3" />
                                      Simulate
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {adsSubTab === "campaign" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">Campaign &amp; Decision</th>
                          <th className="px-3 py-3 text-right">Type / SKUs</th>
                          <th className="px-3 py-3 text-right">Clicks / Units</th>
                          <th className="px-3 py-3 text-right">Ad Spend</th>
                          <th className="px-3 py-3 text-right">Ad Revenue / ROAS</th>
                          <th className="px-3 py-3 text-right">Zero-Sales Burn</th>
                          <th className="px-3 py-3 text-right">Avg Return%</th>
                          <th className="px-3 py-3 text-right">Linked SKUs Earning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredCampaigns.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-slate-400">
                              No campaigns found for this filter.
                            </td>
                          </tr>
                        ) : (
                          filteredCampaigns
                            .slice((safeAdsPage - 1) * adsPageSize, safeAdsPage * adsPageSize)
                            .map((c, idx) => (
                              <tr key={`${c.campaignName}-${idx}`} className="hover:bg-white/60 transition">
                                <td className="px-4 py-3 max-w-[300px]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-extrabold text-slate-900">{c.campaignName}</span>
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border",
                                        VERDICT_META[c.verdict].badge
                                      )}
                                    >
                                      {c.verdictLabel}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 mt-1">{c.reason}</div>
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <div className="font-bold">{c.reportType}</div>
                                  <div className="text-[10px] text-slate-500">{c.skuCount} SKUs</div>
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <div className="font-bold">{c.clicks.toLocaleString("en-IN")}</div>
                                  <div className="text-[10px] text-slate-500">{c.adUnits} units</div>
                                </td>
                                <td className="px-3 py-3 text-right font-extrabold text-amber-700">
                                  {formatINR(c.adSpend, 0)}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <div className="font-bold text-emerald-700">{formatINR(c.adRevenue, 0)}</div>
                                  <div className="text-[10px] text-slate-500">{c.roas.toFixed(2)}x ROAS</div>
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <span className={c.zeroSalesSpend > 0 ? "font-bold text-rose-600" : "text-slate-400"}>
                                    {c.zeroSalesSpend > 0 ? formatINR(c.zeroSalesSpend, 0) : "₹0"}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right font-bold">
                                  {c.avgReturnRatePct.toFixed(1)}%
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <span
                                    className={cn(
                                      "font-extrabold",
                                      c.linkedSkuProfit >= 0 ? "text-emerald-700" : "text-rose-600"
                                    )}
                                  >
                                    {c.linkedSkuProfit >= 0 ? "+" : ""}
                                    {formatINR(c.linkedSkuProfit, 0)}
                                  </span>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {adsSubTab === "orders" && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-violet-100/90 text-[11px] font-bold text-slate-700 uppercase">
                        <tr>
                          <th className="px-4 py-3">Order ID &amp; Date</th>
                          <th className="px-3 py-3">SKU / Campaign</th>
                          <th className="px-3 py-3">Order Outcome</th>
                          <th className="px-3 py-3 text-right">Net Sales</th>
                          <th className="px-3 py-3 text-right">Settlement</th>
                          <th className="px-3 py-3 text-right">Allocated/Paid Ads</th>
                          <th className="px-3 py-3 text-right">Net Earning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-100/60">
                        {filteredAdOrders.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-slate-400">
                              No ad-attributed or allocated orders in this view.
                            </td>
                          </tr>
                        ) : (
                          filteredAdOrders
                            .slice((safeAdsPage - 1) * adsPageSize, safeAdsPage * adsPageSize)
                            .map((o) => {
                              const effective = o.netProfit ?? o.preCogsNetEarning;
                              const isBad = ["RTO", "RETURNED", "RETURN", "RETURN_REQUESTED", "CANCELLED"].includes(
                                o.status.toUpperCase()
                              );
                              return (
                                <tr key={o.orderItemId} className="hover:bg-white/60 transition">
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <div className="font-mono font-bold text-slate-900">{o.orderId}</div>
                                    <div className="text-[10px] text-slate-500">{o.orderDate}</div>
                                  </td>
                                  <td className="px-3 py-2.5 max-w-[240px]">
                                    <div className="font-bold text-slate-800 truncate">{o.sku}</div>
                                    <div className="text-[10px] text-indigo-700 font-semibold truncate">
                                      {o.adCampaigns.length > 0
                                        ? `${o.adCampaigns.join(", ")} (${o.attributionType || "Paid"})`
                                        : "SKU Average Ad Allocation"}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span
                                      className={cn(
                                        "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                        isBad
                                          ? "bg-rose-50 text-rose-700 border-rose-200"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      )}
                                    >
                                      {o.status}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right">{formatINR(o.netSales, 0)}</td>
                                  <td className="px-3 py-2.5 text-right font-bold text-violet-700">
                                    {formatINR(o.bankSettlement, 0)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                                    {formatINR(o.allocatedAdsCost, 0)}
                                  </td>
                                  <td
                                    className={cn(
                                      "px-3 py-2.5 text-right font-extrabold",
                                      effective >= 0 ? "text-emerald-700" : "text-rose-600"
                                    )}
                                  >
                                    {effective >= 0 ? "+" : ""}
                                    {formatINR(effective, 0)}
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <PaginationBar
                  page={safeAdsPage}
                  totalPages={adsTotalPages}
                  totalItems={activeAdsLength}
                  pageSize={adsPageSize}
                  onPageChange={setAdsPage}
                  onPageSizeChange={setAdsPageSize}
                />
              </HoverCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
