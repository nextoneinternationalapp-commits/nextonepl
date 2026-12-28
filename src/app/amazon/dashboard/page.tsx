"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAmazonAccount, formatAmzMonthLabel } from "@/components/amazon/AmazonAccountContext";
import { AmazonSmartAlert } from "@/components/amazon/AmazonSmartAlert";
import { openExecutivePdfReport } from "@/lib/pdf-export";
import {
  Package,
  AlertTriangle,
  CheckCircle2,
  UploadCloud,
  TrendingUp,
  Boxes,
  Puzzle,
  CalendarRange,
  Calculator,
  ShieldAlert,
  FileDown,
  Award,
  Flame,
  TableProperties,
  BarChart3,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export default function AmazonDashboardPage() {
  const { selectedAccountId, selectedAccount, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedAccountId) return;
    setLoading(true);
    fetch(`/api/amazon/pnl?accountId=${selectedAccountId}&month=${selectedMonth}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (Array.isArray(d?.availableMonths)) {
          setAvailableMonths(d.availableMonths);
        }
      })
      .finally(() => setLoading(false));
  }, [selectedAccountId, selectedMonth, setAvailableMonths]);

  const s = data?.summary ?? {
    grossSales: 0,
    refunds: 0,
    netSales: 0,
    settlement: 0,
    totalFees: 0,
    totalGstOnFees: 0,
    totalTcsTds: 0,
    totalOutputGst: 0,
    totalAds: 0,
    adsRoas: 0,
    adsAcos: 0,
    cogs: 0,
    netPnl: 0,
    marginPct: 0,
    totalUnitsSold: 0,
    totalUnitsReturned: 0,
    totalUnitsCancelled: 0,
    deliveredUnits: 0,
    returnRatePct: 0,
    unmappedCount: 0,
    unmappedTotal: 0,
    stuckCount: 0,
    stuckValue: 0,
  };

  const rows: any[] = data?.rows ?? [];
  const recon: any[] = data?.settlementReconciliation ?? [];
  const trendData: any[] = data?.trendData ?? [];
  const cohortMaturity = data?.cohortMaturity ?? null;
  const diag = data?.dataDiagnostics ?? null;
  const profitStatus = data?.profitStatus ?? null;
  const checklist = data?.syncChecklist ?? {};

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
  const lastSync = selectedAccount?.lastSyncedAt
    ? new Date(selectedAccount.lastSyncedAt).toLocaleString("en-IN")
    : "Not synced yet";

  const sortedCosted = rows.filter((r) => r.netPnl !== null).sort((a, b) => b.netPnl - a.netPnl);
  const topStars = sortedCosted.slice(0, 5);
  const bottomWatchlist = [...sortedCosted].reverse().slice(0, 5);

  const deliveryRate = s.totalUnitsSold > 0 ? (s.deliveredUnits / s.totalUnitsSold) * 100 : 100;
  const costCoveragePct = diag?.costCoveragePct ?? 0;
  const healthScore = Math.round(
    Math.min(100, Math.max(0, s.marginPct * 1.3 + deliveryRate * 0.4 + costCoveragePct * 0.25))
  );

  const donutData = [
    { name: "Delivered", value: Math.max(0, s.deliveredUnits), color: "#10b981" },
    { name: "Returned", value: Math.max(0, s.totalUnitsReturned), color: "#f43f5e" },
    { name: "Cancelled", value: Math.max(0, s.totalUnitsCancelled), color: "#94a3b8" },
  ];

  const grossBase = Math.max(1, s.grossSales);
  const funnelSteps = [
    { label: "Gross Sales", amount: s.grossSales, pct: 100, color: "bg-[#232F3E]" },
    { label: "Refunds", amount: -Math.abs(s.refunds), pct: Math.min(100, (s.refunds / grossBase) * 100), color: "bg-rose-500" },
    { label: "Net Sales", amount: s.netSales, pct: Math.min(100, (s.netSales / grossBase) * 100), color: "bg-indigo-600" },
    { label: "Amazon Fees", amount: -Math.abs(s.totalFees), pct: Math.min(100, (s.totalFees / grossBase) * 100), color: "bg-amber-500" },
    { label: "Bank Settlement", amount: s.settlement, pct: Math.min(100, (Math.max(0, s.settlement) / grossBase) * 100), color: "bg-sky-600" },
    { label: "COGS & Ads", amount: -(s.cogs + s.totalAds), pct: Math.min(100, ((s.cogs + s.totalAds) / grossBase) * 100), color: "bg-slate-500" },
    { label: "Verified Net P&L", amount: s.netPnl, pct: Math.min(100, (Math.max(0, s.netPnl) / grossBase) * 100), color: s.netPnl >= 0 ? "bg-emerald-600" : "bg-rose-600" },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-4 border-[#FF9900]">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-2 flex-wrap">
            <span>Amazon India Seller Central</span>
            {selectedAccount?.sellerId && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-mono text-amber-200">
                Seller ID: {selectedAccount.sellerId}
              </span>
            )}
            {profitStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                profitStatus.level === "verified"
                  ? "bg-emerald-500 text-white"
                  : profitStatus.level === "partial"
                    ? "bg-amber-400 text-[#131921]"
                    : "bg-sky-400 text-[#131921]"
              }`}>
                {profitStatus.label}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — Executive P&L` : "Amazon Executive P&L Overview"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Isolated Amazon Turso Engine • Last Sync: {lastSync}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              openExecutivePdfReport({
                accountName: selectedAccount?.name ?? "Amazon Store",
                dateLabel: formatAmzMonthLabel(selectedMonth),
                healthScore,
                summary: {
                  grossSales: s.grossSales,
                  returnSales: s.refunds,
                  netSales: s.netSales,
                  mpFees: s.totalFees,
                  claimPayment: 0,
                  netSettlement: s.settlement,
                  adsCost: s.totalAds,
                  cogs: s.cogs,
                  verifiedNetProfit: s.netPnl,
                  totalDispatched: s.totalUnitsSold,
                  deliveredQty: s.deliveredUnits,
                  rtoQty: s.totalUnitsCancelled,
                  returnQty: s.totalUnitsReturned,
                  replacementQty: 0,
                },
                topSkus: topStars,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 text-xs font-bold transition cursor-pointer"
          >
            <FileDown className="h-4 w-4" /> PDF Report
          </button>
          <Link href="/amazon/extension" className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold transition">
            <Puzzle className="h-4 w-4" /> Sync Extension
          </Link>
          <Link href="/amazon/cohorts" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 text-xs font-bold transition">
            <CalendarRange className="h-4 w-4" /> Cohorts
          </Link>
          <Link href="/amazon/simulator" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3.5 py-2 text-xs font-bold transition">
            <Calculator className="h-4 w-4" /> Simulator
          </Link>
        </div>
      </div>

      {loading && (
        <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">
          Loading Amazon metrics from Turso...
        </div>
      )}

      {/* Truth & Completeness Alert */}
      <AmazonSmartAlert
        profitStatus={profitStatus}
        diagnostics={diag}
        monthLabel={formatAmzMonthLabel(selectedMonth)}
      />

      {/* 3-Step Workflow (Flipkart style in Amazon Theme) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#232F3E]">
            3-Step Amazon P&amp;L Workflow
          </span>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
            {(
              [
                ["Catalog", checklist.catalog],
                ["Settlement V2", checklist.settlement],
                ["Orders", checklist.orders],
                ["Returns", checklist.returns],
                ["Ads", checklist.ads],
              ] as const
            ).map(([label, ok]) => (
              <span
                key={label}
                className={`rounded-full px-2 py-0.5 ${
                  ok ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"
                }`}
              >
                {ok ? "✓" : "○"} {label}
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${checklist.settlement ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                {checklist.settlement ? <CheckCircle2 className="h-4 w-4" /> : <UploadCloud className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#232F3E]">1. Sync Reports</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {checklist.settlement ? "Settlement V2 synced" : "Use Extension or Uploads"}
                </div>
              </div>
            </div>
            <Link href="/amazon/uploads" className="rounded-lg bg-[#232F3E] text-white px-3 py-1.5 text-[11px] font-bold shrink-0">
              Uploads
            </Link>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${(diag?.missingCostSkus ?? 0) === 0 && rows.length > 0 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                <TableProperties className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#232F3E]">2. Update SKU Costs</div>
                <div className="text-[11px] font-semibold text-amber-700 truncate">
                  {(diag?.missingCostSkus ?? 0) > 0
                    ? `${diag.missingCostSkus} SKUs missing cost`
                    : `${diag?.costedSkus ?? 0} SKUs costed (${costCoveragePct.toFixed(0)}%)`}
                </div>
              </div>
            </div>
            <Link href="/amazon/cost-sheet" className="rounded-lg bg-white border border-slate-300 text-[#232F3E] px-3 py-1.5 text-[11px] font-bold shrink-0">
              Cost Sheet
            </Link>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-amber-100 text-[#C7511F] flex items-center justify-center shrink-0">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#232F3E]">3. View True P&amp;L</div>
                <div className="text-[11px] text-slate-500 truncate">Order drilldown &amp; audits</div>
              </div>
            </div>
            <Link href="/amazon/pnl" className="rounded-lg bg-[#FF9900] text-[#131921] px-3 py-1.5 text-[11px] font-extrabold shrink-0">
              P&amp;L Table
            </Link>
          </div>
        </div>
      </div>

      {/* Cohort Settlement Maturity Bar */}
      {cohortMaturity && cohortMaturity.totalActiveOrders > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <span className="font-extrabold bg-[#232F3E] text-[#FF9900] px-2.5 py-1 rounded-full">
              {formatAmzMonthLabel(selectedMonth)} • Order Cohort
            </span>
            <span className="font-bold text-slate-800">
              {cohortMaturity.settledOrders}/{cohortMaturity.totalActiveOrders} Orders Settled ({cohortMaturity.settledPct.toFixed(1)}%)
            </span>
            {cohortMaturity.pendingOrders > 0 && (
              <span className="font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                {cohortMaturity.pendingOrders} Pending Payout ({fmt(cohortMaturity.pendingExpectedGross)} Gross)
              </span>
            )}
          </div>
          {cohortMaturity.payoutByMonth?.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="text-slate-500 font-semibold">Paid in:</span>
              {cohortMaturity.payoutByMonth.map((pm: any) => (
                <span key={pm.month} className="rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                  {formatAmzMonthLabel(pm.month)}: {pm.count} ({fmt(pm.amount)})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Gross Sales</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.grossSales)}</div>
          <div className="text-[11px] text-rose-600 font-semibold mt-1">−{fmt(s.refunds)} Refunds</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Net Sales (incl. GST)</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.netSales)}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {s.totalUnitsSold.toLocaleString("en-IN")} units sold • {s.totalUnitsReturned} ret ({s.returnRatePct.toFixed(1)}%)
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Bank Settlement</div>
          <div className="text-2xl font-extrabold text-emerald-800 mt-1">{fmt(s.settlement)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Exact sum of {recon.length} settlement statement(s)</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Amazon Fees &amp; Tax Credits</div>
          <div className="text-2xl font-extrabold text-[#232F3E] mt-1">{fmt(s.totalFees)}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Fee GST ITC {fmt(s.totalGstOnFees)} • TCS/TDS {fmt(s.totalTcsTds)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Ads Spend &amp; Efficiency</div>
          <div className="text-2xl font-extrabold text-[#C7511F] mt-1">{fmt(s.totalAds)}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            ROAS {s.adsRoas.toFixed(2)}x • ACOS {s.adsAcos.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-white to-amber-50/60 border border-amber-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-[#C7511F]">Verified Net P&amp;L</div>
          <div className={`text-2xl font-extrabold mt-1 ${s.netPnl >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
            {fmt(s.netPnl)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            Margin <b>{s.marginPct.toFixed(1)}%</b> • COGS {fmt(s.cogs)}
          </div>
        </div>
      </div>

      {/* Store Health + Sales vs Settlement Trend + Financial Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-[#232F3E]">Store Health Score</h2>
              <p className="text-[11px] text-slate-500">Margin, Delivery &amp; Cost Coverage</p>
            </div>
            <span className="text-lg font-extrabold text-[#232F3E] bg-amber-100 px-3 py-1 rounded-xl">
              {healthScore}/100
            </span>
          </div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={donutData} dataKey="value" innerRadius={35} outerRadius={58} paddingAngle={3}>
                  {donutData.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            {donutData.map((d) => (
              <div key={d.name} className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-center">
                <div className="font-semibold text-slate-500">{d.name}</div>
                <div className="font-extrabold text-[#232F3E]">{d.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-sm font-extrabold text-[#232F3E]">Sales vs. Settlement Trend</h2>
            <p className="text-[11px] text-slate-500">{trendData.length} active period(s) from Turso</p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip formatter={(val: unknown) => fmt(Number(val ?? 0))} />
                <Area type="monotone" dataKey="netSales" name="Net Sales" stroke="#232F3E" fill="#cbd5e1" />
                <Area type="monotone" dataKey="netProfit" name="Settlement" stroke="#FF9900" fill="#fde68a" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-sm font-extrabold text-[#232F3E]">Financial Funnel</h2>
            <p className="text-[11px] text-slate-500">Gross Sales to Verified Net P&amp;L</p>
          </div>
          <div className="space-y-2">
            {funnelSteps.map((step) => (
              <div key={step.label}>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="font-semibold text-slate-700">{step.label}</span>
                  <span className={`font-mono font-bold ${step.amount < 0 ? "text-rose-600" : "text-[#232F3E]"}`}>
                    {fmt(step.amount)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full ${step.color}`} style={{ width: `${Math.max(2, step.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top 5 Profit Stars vs Bottom 5 Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Award className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-extrabold text-[#232F3E]">Top 5 Profit Stars</h2>
          </div>
          {topStars.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">Add SKU costs and sync settlements to see top profit SKUs.</div>
          ) : (
            <div className="space-y-2">
              {topStars.map((r) => (
                <div key={r.sku} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                  <div>
                    <div className="font-bold text-[#232F3E]">{r.sku}</div>
                    <div className="text-[10px] text-slate-500">Margin {r.marginPct?.toFixed(1) ?? "-"}% • Sold {r.unitsSold}</div>
                  </div>
                  <span className="font-mono font-extrabold text-emerald-700">{fmt(r.netPnl)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-extrabold text-[#232F3E]">Lowest Margin / Watchlist SKUs</h2>
            </div>
            <Link href="/amazon/simulator" className="text-xs font-bold text-[#C7511F] hover:underline">
              Open Simulator →
            </Link>
          </div>
          {bottomWatchlist.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">No costed SKUs yet.</div>
          ) : (
            <div className="space-y-2">
              {bottomWatchlist.map((r) => (
                <div key={r.sku} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#232F3E] truncate">{r.sku}</div>
                    <div className="text-[10px] text-slate-500">Ret {r.returnRatePct.toFixed(1)}% • BE {r.breakEvenPrice ? `₹${r.breakEvenPrice}` : "-"}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono font-extrabold ${r.netPnl < 0 ? "text-rose-600" : "text-amber-700"}`}>
                      {fmt(r.netPnl)}
                    </span>
                    <Link
                      href={`/amazon/simulator?sku=${encodeURIComponent(r.sku)}`}
                      className="rounded-lg bg-[#232F3E] text-[#FF9900] px-2 py-1 text-[10px] font-bold"
                    >
                      Reprice
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/amazon/action-required" className="rounded-2xl bg-white border border-amber-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Action Required &amp; Claims Radar</span>
            <Boxes className="h-4 w-4 text-[#FF9900]" />
          </div>
          <div className="text-xl font-extrabold text-[#C7511F] mt-2">
            {s.stuckCount} orders ({fmt(s.stuckValue)})
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Overdue payouts, SAFE-T claims &amp; FBA gaps</div>
        </Link>

        <Link href="/amazon/unmapped" className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Unmapped Settlement Rows</span>
            {s.unmappedCount === 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
          </div>
          <div className="text-xl font-extrabold text-[#131921] mt-2">
            {s.unmappedCount} rows ({fmt(s.unmappedTotal)})
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Must be ₹0 for 100% fee reconciliation</div>
        </Link>

        <Link href="/amazon/cost-sheet" className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Amazon Cost Sheet</span>
            <Package className="h-4 w-4 text-[#232F3E]" />
          </div>
          <div className="text-xl font-extrabold text-[#131921] mt-2">{rows.length} Active SKUs</div>
          <div className="text-[11px] text-slate-500 mt-1">Auto-seeded from Extension + CSV Import</div>
        </Link>
      </div>

      {/* Settlement Statement Reconciliation Checksum Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold text-[#232F3E]">
            Settlement Statement Reconciliation ({recon.length}) — Verify Zero Missing Data
          </h2>
          <Link href="/amazon/pnl" className="text-xs font-bold text-[#C7511F] hover:underline flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5" /> Full P&amp;L &amp; Formula
          </Link>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">Settlement ID</th>
              <th className="p-2">Deposit Date</th>
              <th className="p-2">Rows</th>
              <th className="p-2">Principal</th>
              <th className="p-2">Refunds</th>
              <th className="p-2">Fees + GST</th>
              <th className="p-2">TCS/TDS</th>
              <th className="p-2">Total Deposit</th>
              <th className="p-2">Unmapped</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recon.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-6 text-center text-slate-400">
                  No settlement statements synced yet.
                </td>
              </tr>
            ) : (
              recon.map((r) => (
                <tr key={r.settlementId}>
                  <td className="p-2 font-mono font-bold text-[#232F3E]">{r.settlementId}</td>
                  <td className="p-2">{r.depositDate ?? "-"}</td>
                  <td className="p-2 font-mono">{r.rowCount}</td>
                  <td className="p-2 font-mono">{fmt(r.principal)}</td>
                  <td className="p-2 font-mono text-rose-600">{fmt(r.refunds)}</td>
                  <td className="p-2 font-mono text-slate-600">{fmt(r.feesAndGst)}</td>
                  <td className="p-2 font-mono">{fmt(r.taxesTcsTds)}</td>
                  <td className="p-2 font-mono font-extrabold text-emerald-700">{fmt(r.totalAmount)}</td>
                  <td className="p-2">
                    {r.unmappedCount === 0 ? (
                      <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">₹0</span>
                    ) : (
                      <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">{r.unmappedCount}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
