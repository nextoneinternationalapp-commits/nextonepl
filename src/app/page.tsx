"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { SmartDataAlert, type DataDiagnostics } from "@/components/SmartDataAlert";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  ArrowUpRight,
  IndianRupee,
  Wallet,
  Megaphone,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  FileDown,
  Award,
  Flame,
  CheckCircle2,
  UploadCloud,
  TableProperties,
  BarChart3,
  Landmark,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  FadeIn,
  HoverCard,
  AnimatedNumber,
  AnimatedBar,
} from "@/components/MotionPrimitives";
import { ProfitSphere3D } from "@/components/ProfitSphere3D";
import {
  useAccount,
  formatMonthLabel,
} from "@/components/AccountContext";
import { openExecutivePdfReport } from "@/lib/pdf-export";
import { formatINR } from "@/lib/utils";

const EMPTY_SUMMARY = {
  grossSales: 0,
  returnSales: 0,
  netSales: 0,
  mpFees: 0,
  claimPayment: 0,
  netSettlement: 0,
  walletAdsCost: 0,
  walletAdsGst: 0,
  accountFines: 0,
  accountStorageRecall: 0,
  accountNonOrderSpf: 0,
  accountOtherCharges: 0,
  accountAdjustmentsTotal: 0,
  actualBankCash: 0,
  orderTaxCredits: 0,
  accountTaxCredits: 0,
  inputTaxCreditsTotal: 0,
  actualEarnings: 0,
  hasAccountAdjustments: false,
  adsCost: 0,
  cogs: 0,
  verifiedNetProfit: 0,
  totalDispatched: 0,
  deliveredQty: 0,
  rtoQty: 0,
  returnQty: 0,
  replacementQty: 0,
};

export default function DashboardPage() {
  const router = useRouter();
  const {
    selectedAccountId,
    selectedAccount,
    dateQueryParams,
    selectedMonthLabel,
    dateMode,
    setAvailableMonths,
  } = useAccount();
  const [hasData, setHasData] = useState(false);
  const [loading, setLoading] = useState(true);
  const [costCoveragePct, setCostCoveragePct] = useState(0);
  const [missingCostSkus, setMissingCostSkus] = useState(0);
  const [totalSkus, setTotalSkus] = useState(0);
  const [showMissingWarning, setShowMissingWarning] = useState(false);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [cohortMaturity, setCohortMaturity] = useState<{
    totalActiveOrders: number;
    settledOrders: number;
    pendingOrders: number;
    settledPct: number;
    pendingExpectedGross: number;
    payoutByMonth: { month: string; count: number; amount: number }[];
  } | null>(null);
  const [trendData, setTrendData] = useState<
    { month: string; netSales: number; netProfit: number }[]
  >([]);
  const [skuRows, setSkuRows] = useState<
    { sku: string; netSales: number; netPnl: number | null }[]
  >([]);
  const [dataDiagnostics, setDataDiagnostics] = useState<DataDiagnostics | null>(null);
  const [syncingMonth, setSyncingMonth] = useState(false);
  const dashCacheRef = useRef<Map<string, any>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const applyDashboardPayload = useCallback(
    (data: any) => {
      setHasData(Boolean(data.hasData));
      if (Array.isArray(data.availableMonths)) {
        setAvailableMonths(data.availableMonths);
      }
      if (data.hasData && data.summary) {
        setSummary({ ...EMPTY_SUMMARY, ...data.summary });
        setCostCoveragePct(data.costCoveragePct ?? 100);
        setTotalSkus(data.totalSkus ?? 0);
        setMissingCostSkus(
          Math.max(0, (data.totalSkus ?? 0) - (data.costedSkus ?? 0))
        );
        setSkuRows(data.skuRows ?? []);
        setTrendData(data.trendData ?? []);
        setCohortMaturity(data.cohortMaturity ?? null);
        setDataDiagnostics(data.dataDiagnostics ?? null);
      } else {
        setSummary(EMPTY_SUMMARY);
        setCostCoveragePct(0);
        setTotalSkus(0);
        setMissingCostSkus(0);
        setSkuRows([]);
        setTrendData([]);
        setCohortMaturity(null);
        setDataDiagnostics(null);
      }
    },
    [setAvailableMonths]
  );

  const loadDashboard = useCallback(async () => {
    if (!selectedAccountId) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const cacheKey = `${selectedAccountId}|${dateQueryParams}`;
    const cached = dashCacheRef.current.get(cacheKey);
    if (cached) {
      applyDashboardPayload(cached);
      setLoading(false);
      setSyncingMonth(true);
    } else {
      setLoading(true);
      setSyncingMonth(false);
    }

    try {
      const res = await fetch(
        `/api/pnl?accountId=${selectedAccountId}&adsMode=sku${dateQueryParams}`,
        { signal: ctrl.signal }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (ctrl.signal.aborted) return;
      dashCacheRef.current.set(cacheKey, data);
      applyDashboardPayload(data);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
        setSyncingMonth(false);
      }
    }
  }, [selectedAccountId, dateQueryParams, applyDashboardPayload]);

  useEffect(() => {
    loadDashboard();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadDashboard]);

  const grossBase = Math.max(1, summary.grossSales);
  const funnelSteps = [
    {
      label: "Gross Sales",
      amount: summary.grossSales,
      pct: 100,
      color: "bg-gradient-to-r from-violet-600 to-purple-500",
    },
    {
      label: "RTO & Returns",
      amount: -Math.abs(summary.returnSales),
      pct: Math.min(100, (Math.abs(summary.returnSales) / grossBase) * 100),
      color: "bg-gradient-to-r from-rose-500 to-pink-400",
    },
    {
      label: "Net Sales",
      amount: summary.netSales,
      pct: Math.min(100, (summary.netSales / grossBase) * 100),
      color: "bg-gradient-to-r from-violet-500 to-indigo-500",
    },
    {
      label: "Marketplace Fees",
      amount: -Math.abs(summary.mpFees),
      pct: Math.min(100, (Math.abs(summary.mpFees) / grossBase) * 100),
      color: "bg-gradient-to-r from-amber-500 to-orange-400",
    },
    {
      label: "Net Settlement (+SPF)",
      amount: summary.netSettlement,
      pct: Math.min(100, (summary.netSettlement / grossBase) * 100),
      color: "bg-gradient-to-r from-indigo-500 to-blue-500",
    },
    {
      label: "COGS & Ads Spend",
      amount: -(summary.cogs + summary.adsCost),
      pct: Math.min(100, ((summary.cogs + summary.adsCost) / grossBase) * 100),
      color: "bg-gradient-to-r from-slate-500 to-slate-400",
    },
    {
      label: "Verified Net Profit",
      amount: summary.verifiedNetProfit,
      pct: Math.min(
        100,
        (Math.max(0, summary.verifiedNetProfit) / grossBase) * 100
      ),
      color: "bg-gradient-to-r from-emerald-500 to-teal-400",
    },
  ];

  const dispatched = Math.max(1, summary.totalDispatched);
  const deliveryRate = (summary.deliveredQty / dispatched) * 100;
  const marginPctNum =
    summary.netSales > 0 ? (summary.verifiedNetProfit / summary.netSales) * 100 : 0;

  // Store Health Score (0 - 100)
  const healthScore = Math.round(
    Math.min(
      100,
      Math.max(
        0,
        marginPctNum * 1.3 + deliveryRate * 0.4 + costCoveragePct * 0.25
      )
    )
  );

  const donutData = [
    { name: "Delivered", value: summary.deliveredQty, color: "#10b981" },
    { name: "RTO", value: summary.rtoQty, color: "#f59e0b" },
    { name: "Return", value: summary.returnQty, color: "#f43f5e" },
    { name: "Replacement", value: summary.replacementQty, color: "#8b5cf6" },
  ];

  const sortedProfit = [...skuRows]
    .filter((r) => r.netPnl !== null)
    .sort((a, b) => (b.netPnl ?? 0) - (a.netPnl ?? 0));
  const topStars = sortedProfit.slice(0, 5);
  const bottomBurners = [...sortedProfit]
    .reverse()
    .slice(0, 5);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (healthScore / 100) * circumference;

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <FadeIn className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Executive P&amp;L Overview
            </h1>
            {!hasData && (
              <span className="text-[11px] font-bold bg-violet-100/90 text-violet-700 border border-violet-200 px-2.5 py-0.5 rounded-full">
                Preview Mode
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {hasData
              ? "Live single-source calculations from Turso."
              : "Upload your 4 Flipkart sheets in Uploads to switch to live Turso calculations."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              openExecutivePdfReport({
                accountName: selectedAccount?.name ?? "Flipkart Store",
                dateLabel: `${selectedMonthLabel} (${dateMode === "order" ? "Order Cohort" : "Settlement"})`,
                healthScore,
                summary,
                topSkus: topStars,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-2xl glass-panel px-4 py-2.5 text-xs font-bold text-violet-800 hover:bg-white transition cursor-pointer"
          >
            <FileDown className="h-4 w-4 text-violet-600" />
            Download PDF Report
          </button>

          <Link
            href="/uploads"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-violet-500/25 hover:scale-[1.02] active:scale-[0.98] transition-transform"
          >
            Upload 4 Reports
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </FadeIn>

      {/* Optimistic Loading Pill */}
      {(loading || syncingMonth) && (
        <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold text-violet-800 border-l-4 border-l-violet-600">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600 animate-ping" />
            <span>
              {syncingMonth
                ? `Showing cached ${selectedMonthLabel} • verifying latest Turso figures...`
                : `Loading ${selectedMonthLabel} (${dateMode === "order" ? "Order Cohort" : "Settlement Date"}) from Turso...`}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-violet-600 animate-pulse">
            Optimistic Sync
          </span>
        </div>
      )}

      {/* Smart Data Completeness & Upload Guidance Banner */}
      {hasData && (
        <SmartDataAlert diagnostics={dataDiagnostics} monthLabel={selectedMonthLabel} />
      )}

      {/* 3-Step Calculation Workflow (Nexton Motto) */}
      <FadeIn delay={0.04}>
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-violet-700">
              3-Step Calculation Workflow
            </span>
            <span className="text-xs text-slate-500">
              {totalSkus > 0
                ? `${totalSkus - missingCostSkus}/${totalSkus} SKUs Costed (${costCoveragePct.toFixed(0)}%)`
                : "Ready to import"}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Step 1 */}
            <div className="rounded-xl glass-subtle p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    hasData
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-violet-100 text-violet-700"
                  }`}
                >
                  {hasData ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <UploadCloud className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    1. Upload Reports
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {hasData ? "Orders, Payments & Ads synced" : "Drop 4 Flipkart files"}
                  </div>
                </div>
              </div>
              <Link
                href="/uploads"
                className="rounded-lg bg-violet-600 text-white px-3 py-1.5 text-[11px] font-bold hover:opacity-90 shrink-0"
              >
                Upload
              </Link>
            </div>

            {/* Step 2 */}
            <div className="rounded-xl glass-subtle p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    missingCostSkus === 0 && hasData
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <TableProperties className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    2. Update SKU Costs
                  </div>
                  <div className="text-[11px] font-semibold text-amber-700 truncate">
                    {missingCostSkus > 0
                      ? `${missingCostSkus} SKUs missing cost`
                      : hasData
                      ? "All SKUs priced!"
                      : "Add COGS & weight"}
                  </div>
                </div>
              </div>
              <Link
                href="/cost-sheet"
                className="rounded-lg bg-white border border-violet-200 text-violet-800 px-3 py-1.5 text-[11px] font-bold hover:bg-violet-50 shrink-0"
              >
                Open Cost Sheet
              </Link>
            </div>

            {/* Step 3 */}
            <div className="rounded-xl glass-subtle p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    3. View P&amp;L Report
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Funnel, Donut &amp; SKU math
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  if (missingCostSkus > 0) {
                    setShowMissingWarning(true);
                  } else {
                    router.push("/pnl");
                  }
                }}
                className="rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3 py-1.5 text-[11px] font-bold hover:opacity-95 shrink-0 cursor-pointer"
              >
                View Report
              </button>
            </div>
          </div>
        </div>
      </FadeIn>

      {/* Cohort Settlement Maturity Bar */}
      {hasData && cohortMaturity && cohortMaturity.totalActiveOrders > 0 && (
        <FadeIn delay={0.05}>
          <div className="glass-panel rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <span className="font-extrabold text-violet-700 bg-violet-100/90 px-2.5 py-1 rounded-full">
                {selectedMonthLabel} • {dateMode === "order" ? "Order Cohort" : "Settlement Month"}
              </span>
              <span className="font-bold text-slate-800">
                {cohortMaturity.settledOrders}/{cohortMaturity.totalActiveOrders} Orders Settled ({cohortMaturity.settledPct.toFixed(1)}%)
              </span>
              {cohortMaturity.pendingOrders > 0 && (
                <span className="font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full">
                  {cohortMaturity.pendingOrders} Pending Payout ({formatINR(cohortMaturity.pendingExpectedGross, 0)} Gross)
                </span>
              )}
            </div>
            {cohortMaturity.payoutByMonth.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-slate-500 font-semibold">Paid in:</span>
                {cohortMaturity.payoutByMonth.map((pm) => (
                  <span
                    key={pm.month}
                    className="rounded-lg glass-subtle px-2 py-0.5 font-bold text-slate-700"
                  >
                    {formatMonthLabel(pm.month)}: {pm.count} ({formatINR(pm.amount, 0)})
                  </span>
                ))}
              </div>
            )}
          </div>
        </FadeIn>
      )}

      {/* 6 KPI Glass Cards (3x2 balanced grid: Gross Sales, Net Sales, Orders Settlement, Actual Bank Cash NEFT, Ads Spend, Net Profit) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity duration-200 ${
          loading ? "opacity-75" : "opacity-100"
        }`}
      >
        <HoverCard delay={0.04} className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Gross Sales
            </span>
            <div className="h-9 w-9 rounded-xl bg-fuchsia-100/80 text-fuchsia-600 flex items-center justify-center">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={summary.grossSales} prefix="₹" />
          </div>
          <div className="mt-2 text-xs font-semibold text-rose-600">
            −{formatINR(Math.abs(summary.returnSales), 0)} RTO &amp; Customer Returns
          </div>
        </HoverCard>

        <HoverCard delay={0.07} className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Net Sales (Accounted)
            </span>
            <div className="h-9 w-9 rounded-xl bg-violet-100/80 text-violet-600 flex items-center justify-center">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={summary.netSales} prefix="₹" />
          </div>
          <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-emerald-600">
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Exact match across Funnel &amp; SKU table</span>
          </div>
        </HoverCard>

        <HoverCard delay={0.1} className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Orders Settlement (Pre-Ads)
            </span>
            <div className="h-9 w-9 rounded-xl bg-indigo-100/80 text-indigo-600 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={summary.netSettlement} prefix="₹" />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Includes {formatINR(summary.claimPayment, 0)} SPF Claim Recovery
          </div>
        </HoverCard>

        <HoverCard
          delay={0.13}
          className="p-5 border-2 border-emerald-200/70 bg-gradient-to-br from-white/90 to-emerald-50/60"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Actual Bank Cash (NEFT)
            </span>
            <div className="h-9 w-9 rounded-xl bg-emerald-100/90 text-emerald-700 flex items-center justify-center">
              <Landmark className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-emerald-800">
            <AnimatedNumber
              value={summary.hasAccountAdjustments ? summary.actualBankCash : summary.netSettlement}
              prefix="₹"
            />
          </div>
          <div className="mt-2 text-[11px] font-medium text-slate-600 leading-snug">
            {summary.hasAccountAdjustments ? (
              <>
                After Wallet Ads ({formatINR(-summary.walletAdsCost, 0)}), Ads GST ({formatINR(-summary.walletAdsGst, 0)} ITC)
                {summary.accountFines !== 0 ? `, Fines (${formatINR(summary.accountFines, 0)})` : ""}
              </>
            ) : (
              "Re-upload payment file once to deduct Wallet Ads, Ads GST & Fines"
            )}
          </div>
        </HoverCard>

        <HoverCard delay={0.16} className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Ads Spend
            </span>
            <div className="h-9 w-9 rounded-xl bg-amber-100/80 text-amber-600 flex items-center justify-center">
              <Megaphone className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={summary.adsCost} prefix="₹" />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            SKU PLA CSV
            {summary.walletAdsCost > 0
              ? ` • Wallet Billed: ${formatINR(summary.walletAdsCost, 0)} ex-GST`
              : " • Pro-rated across active SKUs"}
          </div>
        </HoverCard>

        <HoverCard
          delay={0.19}
          className="p-5 bg-gradient-to-br from-white/85 to-violet-100/70"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
              Verified Net Profit
            </span>
            <div className="h-9 w-9 rounded-xl bg-emerald-100/80 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-emerald-600">
            <AnimatedNumber value={summary.verifiedNetProfit} prefix="₹" />
          </div>
          <div className="mt-2 text-xs font-bold text-emerald-700">
            {marginPctNum.toFixed(1)}% Net Margin on Net Sales
          </div>
        </HoverCard>
      </div>

      {/* Rounded Score Gauge + Donut Ring + Trend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Store Health Gauge + Unit Donut */}
        <HoverCard delay={0.2} className="lg:col-span-4 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Store Health Score
              </h2>
              <p className="text-xs text-slate-500">
                Margin, Delivery &amp; Cost Coverage
              </p>
            </div>
            <span className="text-xs font-bold bg-emerald-100/80 text-emerald-800 px-2.5 py-1 rounded-full">
              {healthScore >= 75 ? "Healthy" : healthScore >= 50 ? "Moderate" : "Needs Review"}
            </span>
          </div>

          <div className="flex items-center justify-around gap-3 py-1">
            {/* 3D Interactive Health Core */}
            <div className="w-44 shrink-0">
              <ProfitSphere3D
                healthScore={healthScore}
                marginPct={marginPctNum}
                deliveryPct={deliveryRate}
                costCoveragePct={costCoveragePct}
              />
            </div>

            {/* Unit Donut Ring */}
            <div className="h-28 w-28 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    innerRadius={28}
                    outerRadius={46}
                    paddingAngle={3}
                  >
                    {donutData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {donutData.map((d) => (
              <div
                key={d.name}
                className="flex items-center justify-between rounded-xl glass-subtle px-2.5 py-1.5"
              >
                <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: d.color }}
                  />
                  {d.name}
                </span>
                <span className="font-bold text-slate-900">
                  {((d.value / dispatched) * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </HoverCard>

        {/* Trend Chart */}
        <HoverCard delay={0.24} className="lg:col-span-4 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Sales vs. Profit Trend
              </h2>
              <p className="text-xs text-slate-500">
                {trendData.length > 0
                  ? `${trendData.length} active dates from Turso`
                  : "No uploaded dates yet"}
              </p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="lavGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="mintGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e9e4fa" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="netSales"
                  name="Net Sales"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  fill="url(#lavGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="netProfit"
                  name="Net Profit"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#mintGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </HoverCard>

        {/* Financial Funnel */}
        <HoverCard delay={0.28} className="lg:col-span-4 p-5">
          <div className="mb-3">
            <h2 className="text-base font-bold text-slate-900">
              Financial Funnel
            </h2>
            <p className="text-xs text-slate-500">Gross to Net P&amp;L</p>
          </div>
          <div className="space-y-2.5">
            {funnelSteps.map((step, i) => (
              <div key={step.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">
                    {step.label}
                  </span>
                  <span
                    className={`font-bold ${
                      step.amount < 0 ? "text-rose-600" : "text-slate-900"
                    }`}
                  >
                    {step.amount < 0 ? "-" : ""}₹
                    {Math.abs(step.amount).toLocaleString("en-IN")}
                  </span>
                </div>
                <AnimatedBar
                  pct={step.pct}
                  colorClass={step.color}
                  delay={0.08 + i * 0.05}
                />
              </div>
            ))}
          </div>
        </HoverCard>
      </div>

      {/* Top 5 Profit Stars vs Top 5 Loss / Bottom SKUs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HoverCard delay={0.32} className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Award className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Top Profit Stars
            </h2>
          </div>
          <div className="space-y-2">
            {topStars.map((r) => (
              <div
                key={`top-${r.sku}`}
                className="flex items-center justify-between rounded-xl glass-subtle px-3.5 py-2 text-xs"
              >
                <span className="font-bold text-slate-800">{r.sku}</span>
                <span className="font-extrabold text-emerald-600">
                  {formatINR(r.netPnl ?? 0, 0)}
                </span>
              </div>
            ))}
          </div>
        </HoverCard>

        <HoverCard delay={0.36} className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Flame className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-bold text-slate-900">
              Lowest Margin / Watchlist SKUs
            </h2>
          </div>
          <div className="space-y-2">
            {bottomBurners.map((r) => (
              <div
                key={`low-${r.sku}`}
                className="flex items-center justify-between rounded-xl glass-subtle px-3.5 py-2 text-xs"
              >
                <span className="font-bold text-slate-800">{r.sku}</span>
                <span
                  className={`font-extrabold ${
                    (r.netPnl ?? 0) >= 0 ? "text-amber-600" : "text-rose-600"
                  }`}
                >
                  {formatINR(r.netPnl ?? 0, 0)}
                </span>
              </div>
            ))}
          </div>
        </HoverCard>
      </div>

      {/* Missing Cost Warning Modal */}
      <AnimatePresence>
        {showMissingWarning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowMissingWarning(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md glass-panel rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {missingCostSkus} SKUs Missing Cost Data
                  </h3>
                  <p className="text-xs text-slate-500">
                    Those SKUs will show as Unverified in the report until purchase costs are added.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  onClick={() => {
                    setShowMissingWarning(false);
                    router.push("/pnl");
                  }}
                  className="rounded-xl glass-subtle px-4 py-2 text-xs font-bold text-slate-700 hover:bg-white cursor-pointer"
                >
                  View Report Anyway
                </button>
                <button
                  onClick={() => {
                    setShowMissingWarning(false);
                    router.push("/cost-sheet");
                  }}
                  className="rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/25 cursor-pointer"
                >
                  Open Cost Sheet
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
