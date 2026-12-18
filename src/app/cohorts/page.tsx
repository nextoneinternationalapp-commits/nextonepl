"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  FadeIn,
  HoverCard,
  AnimatedNumber,
  AnimatedBar,
} from "@/components/MotionPrimitives";
import { useAccount, formatMonthLabel } from "@/components/AccountContext";
import { SmartDataAlert, type DataDiagnostics } from "@/components/SmartDataAlert";
import { formatINR, cn } from "@/lib/utils";
import {
  CalendarRange,
  Info,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Landmark,
  Layers,
} from "lucide-react";

interface CohortSkuItem {
  sku: string;
  productName: string | null;
  totalDispatched: number;
  deliveredQty: number;
  rtoQty: number;
  returnQty: number;
  netSales: number;
  netSettlement: number;
  adsCost: number;
  cogs: number | null;
  netPnl: number | null;
}

interface MatrixRow {
  month: string;
  totalOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  pendingExpectedGross: number;
  paidSameMonth: number;
  paidPlus1: number;
  paidPlus2Plus: number;
  grossSales: number;
  returnSales: number;
  netSales: number;
  netSettlement: number;
  actualBankCash: number;
  walletAdsCost: number;
  walletAdsGst: number;
  accountFines: number;
  accountAdjustmentsTotal: number;
  inputTaxCreditsTotal: number;
  actualEarnings: number;
  adsCost: number;
  cogs: number;
  verifiedNetProfit: number;
  missingCostSkus: number;
}

export default function CohortsPage() {
  const router = useRouter();
  const {
    selectedAccountId,
    selectedMonth,
    setSelectedMonth,
    selectedMonthLabel,
    dateMode,
    setDateMode,
    settledOnly,
    availableMonths,
    setAvailableMonths,
  } = useAccount();

  const [pickerYear, setPickerYear] = useState<number>(() => {
    if (selectedMonth !== "all" && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      return Number(selectedMonth.slice(0, 4));
    }
    return 2026;
  });

  useEffect(() => {
    if (selectedMonth !== "all" && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      setPickerYear(Number(selectedMonth.slice(0, 4)));
    } else if (availableMonths.length > 0) {
      const latest = availableMonths[availableMonths.length - 1];
      if (/^\d{4}-\d{2}$/.test(latest)) {
        setPickerYear(Number(latest.slice(0, 4)));
      }
    }
  }, [selectedMonth, availableMonths]);

  const [loading, setLoading] = useState(false);
  const [syncingMonth, setSyncingMonth] = useState(false);
  const [hasData, setHasData] = useState(false);
  const EMPTY_COHORT_SUMMARY = {
    grossSales: 0,
    returnSales: 0,
    netSales: 0,
    netSettlement: 0,
    mpFees: 0,
    claimPayment: 0,
    tcs: 0,
    tds: 0,
    taxesTotal: 0,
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
  };
  const [summary, setSummary] = useState(EMPTY_COHORT_SUMMARY);
  const [maturity, setMaturity] = useState({
    totalActiveOrders: 0,
    settledOrders: 0,
    pendingOrders: 0,
    settledPct: 100,
    pendingExpectedGross: 0,
    payoutByMonth: [] as { month: string; count: number; amount: number }[],
  });
  const [missingCostSkus, setMissingCostSkus] = useState(0);
  const [topSkus, setTopSkus] = useState<CohortSkuItem[]>([]);
  const [dataDiagnostics, setDataDiagnostics] = useState<DataDiagnostics | null>(null);
  const [matrix, setMatrix] = useState<MatrixRow[]>([]);
  const cacheRef = useRef<Map<string, any>>(new Map());
  const matrixScopeRef = useRef<string>("");
  const abortRef = useRef<AbortController | null>(null);

  const applyCohortPayload = useCallback(
    (data: any) => {
      setHasData(Boolean(data.hasData));
      if (Array.isArray(data.availableMonths)) {
        setAvailableMonths(data.availableMonths);
      }
      if (data.activeSummary) {
        setSummary((prev) => ({ ...prev, ...data.activeSummary }));
      }
      if (data.activeMaturity) {
        setMaturity({
          ...data.activeMaturity,
          payoutByMonth: data.activeMaturity.payoutByMonth ?? [],
        });
      }
      setMissingCostSkus(data.activeMissingCostSkus ?? 0);
      setTopSkus(data.activeTopSkus ?? []);
      setDataDiagnostics(data.dataDiagnostics ?? null);
      if (Array.isArray(data.matrix)) {
        setMatrix(data.matrix);
      }
    },
    [setAvailableMonths]
  );

  const loadCohorts = useCallback(async () => {
    if (!selectedAccountId) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const matrixScope = `${selectedAccountId}|${dateMode}|${settledOnly}`;
    const needMatrix = matrixScopeRef.current !== matrixScope || matrix.length === 0;
    const key = `${matrixScope}|${selectedMonth}`;
    const cached = cacheRef.current.get(key);

    if (cached) {
      applyCohortPayload(cached);
      setLoading(false);
      setSyncingMonth(true);
    } else {
      setLoading(true);
      setSyncingMonth(false);
    }

    try {
      const res = await fetch(
        `/api/cohorts?accountId=${selectedAccountId}&month=${selectedMonth}&dateMode=${dateMode}&settledOnly=${settledOnly}&includeMatrix=${needMatrix ? "1" : "0"}`,
        { signal: ctrl.signal }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (ctrl.signal.aborted) return;
      if (Array.isArray(data.matrix)) {
        matrixScopeRef.current = matrixScope;
      }
      cacheRef.current.set(key, data);
      applyCohortPayload(data);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
        setSyncingMonth(false);
      }
    }
  }, [selectedAccountId, selectedMonth, dateMode, settledOnly, matrix.length, applyCohortPayload]);

  useEffect(() => {
    loadCohorts();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadCohorts]);

  const marginPct =
    summary.netSales > 0
      ? ((summary.verifiedNetProfit / summary.netSales) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="w-full space-y-4">
      {/* Header + Date Mode Switcher */}
      <FadeIn className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Monthly Cohorts &amp; Cross-Month Payouts
            </h1>
            <span className="text-[11px] font-bold bg-violet-100 text-violet-700 px-2.5 py-0.5 rounded-full">
              {selectedMonthLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track orders placed in one month even when Flipkart settles payments 1–3 months later.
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

      {/* Plain-English Info Guide: Order Cohort vs Settlement Date */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HoverCard
          className={cn(
            "p-4 border-l-4 transition",
            dateMode === "order"
              ? "border-l-violet-600 bg-violet-50/40"
              : "border-l-slate-300"
          )}
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-violet-700 mb-1.5">
            <Info className="h-4 w-4" />
            What Order Cohort Mode Does (Recommended)
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            When you select <strong>October 2026</strong>, it pulls{" "}
            <strong>100% of orders placed in October</strong> and automatically attaches their Flipkart payouts - even if COD or Return settlements
            arrived in <strong>November, December, or January</strong>.
          </p>
        </HoverCard>

        <HoverCard
          className={cn(
            "p-4 border-l-4 transition",
            dateMode === "settlement"
              ? "border-l-emerald-600 bg-emerald-50/40"
              : "border-l-slate-300"
          )}
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 mb-1.5">
            <Landmark className="h-4 w-4" />
            What Settlement Date Mode Does (For Bank / CA)
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            When you select <strong>November 2026</strong>, it shows{" "}
            <strong>only the cash settled by Flipkart in November</strong>{" "}
            (mixing Oct COD payouts + Nov Prepaid payouts) so your CA can match
            your bank passbook 1-to-1.
          </p>
        </HoverCard>
      </div>

      {/* Manual Month & Year Picker + Detected File Months */}
      <HoverCard className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Select Month &amp; Year:
            </span>
            {availableMonths.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">
                  Orders found in:
                </span>
                {availableMonths.map((ym) => {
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
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive ? "bg-white" : "bg-emerald-500"
                        )}
                      />
                      {formatMonthLabel(ym)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                No uploaded months detected yet — pick any month manually below.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto">
            <select
              aria-label="Select Year"
              value={pickerYear}
              onChange={(e) => setPickerYear(Number(e.target.value))}
              className="rounded-xl glass-subtle px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-violet-400 cursor-pointer"
            >
              {Array.from(
                new Set([
                  2024,
                  2025,
                  2026,
                  2027,
                  pickerYear,
                  ...availableMonths
                    .map((m) => Number(m.slice(0, 4)))
                    .filter((y) => !Number.isNaN(y)),
                ])
              )
                .sort((a, b) => a - b)
                .map((y) => (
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
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white shadow-sm ring-2 ring-violet-200"
                  : "glass-subtle text-slate-700 hover:text-slate-900"
              )}
            >
              All Loaded Periods
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
          {[
            { num: "01", label: "Jan" },
            { num: "02", label: "Feb" },
            { num: "03", label: "Mar" },
            { num: "04", label: "Apr" },
            { num: "05", label: "May" },
            { num: "06", label: "Jun" },
            { num: "07", label: "Jul" },
            { num: "08", label: "Aug" },
            { num: "09", label: "Sep" },
            { num: "10", label: "Oct" },
            { num: "11", label: "Nov" },
            { num: "12", label: "Dec" },
          ].map((m) => {
            const ym = `${pickerYear}-${m.num}`;
            const isSelected = selectedMonth === ym;
            const hasOrders = availableMonths.includes(ym);
            const matrixMatch = matrix.find((row) => row.month === ym);
            return (
              <button
                key={ym}
                onClick={() => setSelectedMonth(ym)}
                className={cn(
                  "relative flex flex-col items-center justify-center rounded-xl py-2 px-2 text-xs transition cursor-pointer border",
                  isSelected
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white border-violet-600 shadow-md ring-2 ring-violet-200 font-extrabold"
                    : hasOrders
                      ? "bg-violet-50/90 border-violet-200 text-violet-900 hover:bg-violet-100/80 font-bold"
                      : "glass-subtle border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-200 font-semibold"
                )}
              >
                <span>
                  {m.label} {String(pickerYear).slice(2)}
                </span>
                <span
                  className={cn(
                    "text-[9px] mt-0.5 leading-none",
                    isSelected
                      ? "text-violet-100"
                      : hasOrders
                        ? "text-emerald-700 font-bold"
                        : "text-slate-400"
                  )}
                >
                  {matrixMatch
                    ? `${matrixMatch.totalOrders} ord`
                    : hasOrders
                      ? "Has data"
                      : "—"}
                </span>
                {hasOrders && !isSelected && (
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            );
          })}
        </div>
      </HoverCard>

      {/* Optimistic Sync Banner on Month Switch */}
      {(loading || syncingMonth) && (
        <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold text-violet-800 border-l-4 border-l-violet-600">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600 animate-ping" />
            <span>
              {syncingMonth
                ? `Loaded cached ${selectedMonthLabel} • verifying latest Turso figures...`
                : `Switching to ${selectedMonthLabel} (${dateMode === "order" ? "Order Cohort" : "Settlement Date"})...`}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-violet-600 animate-pulse">
            Optimistic UI
          </span>
        </div>
      )}

      {/* Selected Month Diagnostics & Issue Detector */}
      {hasData && (
        <SmartDataAlert diagnostics={dataDiagnostics} monthLabel={selectedMonthLabel} />
      )}
      <HoverCard className="p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
              <CalendarRange className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {selectedMonthLabel} — Order &amp; Payment Status Diagnostics
              </h2>
              <p className="text-xs text-slate-500">
                {hasData
                  ? `In ${selectedMonthLabel}, ${maturity.totalActiveOrders} orders happened: ${maturity.settledOrders} settled (${maturity.settledPct.toFixed(1)}%), ${maturity.pendingOrders} pending payment.`
                  : "Upload your Orders & Payments files to see month-by-month diagnostics."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {maturity.pendingOrders > 0 && (
              <button
                onClick={() => router.push("/action-required")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 text-amber-800 px-3 py-1.5 text-xs font-bold hover:bg-amber-200 transition cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {maturity.pendingOrders} Unpaid Orders (
                {formatINR(maturity.pendingExpectedGross, 0)})
              </button>
            )}
            {missingCostSkus > 0 && (
              <button
                onClick={() => router.push("/cost-sheet")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 text-rose-800 px-3 py-1.5 text-xs font-bold hover:bg-rose-200 transition cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {missingCostSkus} SKUs Missing Cost
              </button>
            )}
            {hasData &&
              maturity.pendingOrders === 0 &&
              missingCostSkus === 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 text-emerald-800 px-3 py-1.5 text-xs font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  100% Settled &amp; Costed
                </span>
              )}
            <button
              onClick={() =>
                router.push(`/pnl?month=${selectedMonth}&mode=${dateMode}`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3.5 py-1.5 text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
            >
              Open P&amp;L ({selectedMonthLabel})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <AnimatedBar
          pct={hasData ? maturity.settledPct : 0}
          colorClass="bg-gradient-to-r from-violet-600 to-emerald-500"
        />

        {/* Cohort P&L KPIs (includes Gross Sales, Actual Bank Cash NEFT, and Flipkart-style Actual Earnings) */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 pt-2 transition-opacity duration-200 ${
            loading ? "opacity-70" : "opacity-100"
          }`}
        >
          <div className="rounded-xl glass-subtle p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Gross Sales
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
              <AnimatedNumber value={summary.grossSales} prefix="₹" />
            </div>
            <div className="text-[10px] text-rose-600 font-semibold mt-0.5 truncate">
              −{formatINR(Math.abs(summary.returnSales), 0)} ret/RTO
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Net Sales
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
              <AnimatedNumber value={summary.netSales} prefix="₹" />
            </div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5">
              Accounted price
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Orders Payout
            </div>
            <div className="text-base sm:text-lg font-extrabold text-indigo-700 mt-1">
              <AnimatedNumber value={summary.netSettlement} prefix="₹" />
            </div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5">
              Before Wallet Ads
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3 border border-emerald-200/80 bg-emerald-50/40">
            <div className="text-[10px] font-bold uppercase text-emerald-700">
              Bank Cash (NEFT)
            </div>
            <div className="text-base sm:text-lg font-extrabold text-emerald-700 mt-1">
              <AnimatedNumber
                value={summary.hasAccountAdjustments ? summary.actualBankCash : summary.netSettlement}
                prefix="₹"
              />
            </div>
            <div className="text-[10px] text-slate-500 font-medium mt-0.5 truncate">
              {summary.hasAccountAdjustments
                ? `After ${formatINR(summary.accountAdjustmentsTotal, 0)}`
                : "Needs payment sheet"}
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3 border border-violet-200/80 bg-violet-50/45">
            <div className="text-[10px] font-bold uppercase text-violet-700">
              Actual Earnings
            </div>
            <div className="text-base sm:text-lg font-extrabold text-violet-700 mt-1">
              <AnimatedNumber value={summary.actualEarnings} prefix="₹" />
            </div>
            <div className="text-[10px] text-violet-600 font-semibold mt-0.5 truncate">
              +{formatINR(summary.inputTaxCreditsTotal, 0)} ITC/TDS
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Ads Spend (CSV)
            </div>
            <div className="text-base sm:text-lg font-extrabold text-amber-600 mt-1">
              <AnimatedNumber value={summary.adsCost} prefix="₹" />
            </div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">
              {summary.walletAdsCost > 0
                ? `Wallet: ${formatINR(summary.walletAdsCost, 0)}`
                : "PLA/PCA CSV"}
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              COGS
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-700 mt-1">
              <AnimatedNumber value={summary.cogs} prefix="₹" />
            </div>
          </div>
          <div className="rounded-xl glass-subtle p-3 bg-gradient-to-br from-white to-emerald-50/70">
            <div className="text-[10px] font-bold uppercase text-emerald-700">
              Net P&amp;L ({marginPct}%)
            </div>
            <div
              className={`text-base sm:text-lg font-extrabold mt-1 ${
                summary.verifiedNetProfit >= 0
                  ? "text-emerald-600"
                  : "text-rose-600"
              }`}
            >
              <AnimatedNumber value={summary.verifiedNetProfit} prefix="₹" />
            </div>
          </div>
        </div>

        {/* How Actual Earnings is Calculated & Differs from Bank Settlement (Earnings Summary parity) */}
        {hasData && (
          <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-r from-violet-50/60 via-white/80 to-emerald-50/50 p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-slate-900">
                <Info className="h-4 w-4 text-violet-600 shrink-0" />
                <span>
                  How Actual Earnings is Calculated &amp; Differs from Bank Settlement (Flipkart Earnings Summary Concept)
                </span>
              </div>
              <span className="text-[11px] font-bold text-violet-700 bg-violet-100/80 px-2.5 py-0.5 rounded-full">
                Actual Earnings ({formatINR(summary.actualEarnings, 0)}) = Bank Cash ({formatINR(summary.hasAccountAdjustments ? summary.actualBankCash : summary.netSettlement, 0)}) + Tax Credits ({formatINR(summary.inputTaxCreditsTotal, 0)})
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
              <div className="rounded-lg bg-white/80 border border-slate-100 px-2.5 py-1.5">
                <div className="text-slate-500">1. Orders + SPF Payout</div>
                <div className="font-bold text-slate-900">{formatINR(summary.netSettlement)}</div>
              </div>
              <div className="rounded-lg bg-white/80 border border-slate-100 px-2.5 py-1.5">
                <div className="text-slate-500">2. Wallet Ads (ex-GST)</div>
                <div className="font-bold text-rose-600">{formatINR(-summary.walletAdsCost)}</div>
              </div>
              <div className="rounded-lg bg-white/80 border border-slate-100 px-2.5 py-1.5">
                <div className="text-slate-500">3. Ads GST + Fines/Other</div>
                <div className="font-bold text-rose-600">
                  {formatINR(-summary.walletAdsGst + summary.accountFines + summary.accountStorageRecall + summary.accountNonOrderSpf + summary.accountOtherCharges)}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-50/90 border border-emerald-200 px-2.5 py-1.5">
                <div className="text-emerald-800 font-semibold">4. Actual Bank Cash (NEFT)</div>
                <div className="font-extrabold text-emerald-700">
                  {formatINR(summary.hasAccountAdjustments ? summary.actualBankCash : summary.netSettlement)}
                </div>
              </div>
              <div className="rounded-lg bg-white/80 border border-slate-100 px-2.5 py-1.5">
                <div className="text-slate-500">5. + Recoverable ITC &amp; TDS</div>
                <div className="font-bold text-emerald-700">+{formatINR(summary.inputTaxCreditsTotal)}</div>
              </div>
              <div className="rounded-lg bg-violet-100/80 border border-violet-200 px-2.5 py-1.5">
                <div className="text-violet-900 font-semibold">6. = Actual Earnings (Pre-COGS)</div>
                <div className="font-extrabold text-violet-800">{formatINR(summary.actualEarnings)}</div>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong>Why Actual Earnings is higher than Bank Cash (NEFT):</strong> Before sending NEFT cash to your bank, Flipkart deducts <strong>Marketplace Fee GST, Ads 18% GST, TCS, and TDS</strong> ({formatINR(summary.inputTaxCreditsTotal, 0)} total in this view). Those tax deductions come back to you via <strong>GSTR Input Credit &amp; Income Tax Return (ITR)</strong>, so Flipkart&apos;s Earnings Summary adds them back into <strong>Actual Earnings</strong>. <em>(Note: Product COGS &amp; Output GST are still subtracted from Actual Earnings for true Net Profit.)</em>
            </p>
          </div>
        )}

        {/* Cross-Month Payout Timeline Breakdown */}
        {hasData && maturity.payoutByMonth.length > 0 && (
          <div className="pt-2 border-t border-white/60 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bank Payout Timeline:
            </span>
            {maturity.payoutByMonth.map((pm) => (
              <span
                key={pm.month}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 border border-violet-100 px-3 py-1 text-xs font-semibold text-slate-700"
              >
                <span className="font-bold text-violet-700">
                  {formatMonthLabel(pm.month)}
                </span>
                <span>• {pm.count} orders</span>
                <span className="font-extrabold text-emerald-700">
                  ({formatINR(pm.amount, 0)})
                </span>
              </span>
            ))}
          </div>
        )}
      </HoverCard>

      {/* Month-by-Month Cohort Matrix Table */}
      <HoverCard className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/60 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Month-by-Month Cohort Matrix
            </h2>
            <p className="text-xs text-slate-500">
              See exactly how many orders from each month were paid in the same month vs. +1 or +2 months later.
            </p>
          </div>
        </div>

        {loading && matrix.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Computing monthly cohorts from Turso...
          </div>
        ) : matrix.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No monthly data uploaded yet for this account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-violet-100/60 border-b border-white/70 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Order Month</th>
                  <th className="px-3 py-3 text-right">Orders</th>
                  <th className="px-3 py-3">Settled %</th>
                  <th className="px-3 py-3 text-right">Same Month</th>
                  <th className="px-3 py-3 text-right">+1 Month</th>
                  <th className="px-3 py-3 text-right">+2+ Months</th>
                  <th className="px-3 py-3 text-right">Pending (₹)</th>
                  <th className="px-3 py-3 text-right">Gross Sales</th>
                  <th className="px-3 py-3 text-right">Net Sales</th>
                  <th className="px-3 py-3 text-right">Bank Cash (NEFT)</th>
                  <th className="px-3 py-3 text-right">Actual Earnings</th>
                  <th className="px-3 py-3 text-right">Net P&amp;L</th>
                  <th className="px-3 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/60">
                {matrix.map((row) => (
                  <tr
                    key={row.month}
                    className={cn(
                      "hover:bg-white/60 transition-colors",
                      selectedMonth === row.month && "bg-violet-50/70"
                    )}
                  >
                    <td className="px-4 py-3 font-extrabold text-slate-900 whitespace-nowrap">
                      {formatMonthLabel(row.month)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {row.totalOrders}
                    </td>
                    <td className="px-3 py-3 min-w-[120px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-violet-100 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-violet-600 to-emerald-500"
                            style={{ width: `${row.settledPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-700">
                          {row.settledPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-emerald-700 font-semibold">
                      {row.paidSameMonth}
                    </td>
                    <td className="px-3 py-3 text-right text-indigo-700 font-semibold">
                      {row.paidPlus1}
                    </td>
                    <td className="px-3 py-3 text-right text-violet-700 font-semibold">
                      {row.paidPlus2Plus}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {row.pendingOrders > 0 ? (
                        <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                          {row.pendingOrders} ({formatINR(row.pendingExpectedGross, 0)})
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-600 font-bold">
                          0
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-600 font-medium">
                      {formatINR(row.grossSales ?? 0, 0)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {formatINR(row.netSales, 0)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-700">
                      {formatINR(row.actualBankCash ?? row.netSettlement, 0)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-violet-700">
                      {formatINR(row.actualEarnings ?? row.netSettlement, 0)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-extrabold ${
                        row.verifiedNetProfit >= 0
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {formatINR(row.verifiedNetProfit, 0)}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button
                        onClick={() => {
                          setSelectedMonth(row.month);
                          setDateMode("order");
                          router.push(`/pnl?month=${row.month}&mode=order`);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-violet-100 hover:bg-violet-200 text-violet-800 px-2.5 py-1 text-xs font-bold transition cursor-pointer"
                      >
                        P&amp;L
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HoverCard>

      {/* Top SKUs in Selected Cohort */}
      {hasData && topSkus.length > 0 && (
        <HoverCard className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/60 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Top SKUs in {selectedMonthLabel}
              </h2>
              <p className="text-xs text-slate-500">
                SKU-level breakdown strictly for the active{" "}
                {dateMode === "order" ? "Order Cohort" : "Settlement Month"}.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-violet-100/60 border-b border-white/70 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-3 py-2.5 text-right">Delivered</th>
                  <th className="px-3 py-2.5 text-right">RTO / Return</th>
                  <th className="px-3 py-2.5 text-right">Net Sales</th>
                  <th className="px-3 py-2.5 text-right">Settlement</th>
                  <th className="px-3 py-2.5 text-right">Ads</th>
                  <th className="px-3 py-2.5 text-right">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/60">
                {topSkus.map((s) => (
                  <tr key={s.sku} className="hover:bg-white/60 transition-colors">
                    <td className="px-4 py-2.5 font-extrabold text-slate-900">
                      {s.sku}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">
                      {s.deliveredQty}
                    </td>
                    <td className="px-3 py-2.5 text-right text-rose-600 font-semibold">
                      {s.rtoQty + s.returnQty}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatINR(s.netSales, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-indigo-700 font-semibold">
                      {formatINR(s.netSettlement, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-600 font-semibold">
                      {formatINR(s.adsCost, 0)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-extrabold ${
                        s.netPnl === null
                          ? "text-amber-600"
                          : s.netPnl >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                      }`}
                    >
                      {s.netPnl === null
                        ? "Missing Cost"
                        : formatINR(s.netPnl, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HoverCard>
      )}
    </div>
  );
}
