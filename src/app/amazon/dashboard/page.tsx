"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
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
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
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
    returnRatePct: 0,
    unmappedCount: 0,
    unmappedTotal: 0,
    stuckCount: 0,
    stuckValue: 0,
  };
  const rows: any[] = data?.rows ?? [];
  const recon: any[] = data?.settlementReconciliation ?? [];
  const marginGuard = rows
    .filter((r) => r.netPnl !== null && (r.netPnl < 0 || r.returnRatePct >= 20))
    .slice(0, 6);

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
  const lastSync = selectedAccount?.lastSyncedAt
    ? new Date(selectedAccount.lastSyncedAt).toLocaleString("en-IN")
    : "Not synced yet";

  const waterfallData = [
    { name: "Net Sales", value: Math.round(s.netSales), fill: "#232F3E" },
    { name: "Output GST", value: -Math.round(s.totalOutputGst), fill: "#dc2626" },
    { name: "Amazon Fees", value: -Math.round(s.totalFees), fill: "#ea580c" },
    { name: "Ads Spend", value: -Math.round(s.totalAds), fill: "#f59e0b" },
    { name: "COGS", value: -Math.round(s.cogs), fill: "#64748b" },
    { name: "Net P&L", value: Math.round(s.netPnl), fill: s.netPnl >= 0 ? "#059669" : "#e11d48" },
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
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — Executive P&L` : "Amazon Executive P&L Overview"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Isolated Amazon Turso Engine • Last Sync: {lastSync}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/amazon/extension" className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold transition">
            <Puzzle className="h-4 w-4" /> Sync Extension
          </Link>
          <Link href="/amazon/cohorts" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold transition">
            <CalendarRange className="h-4 w-4" /> Cohorts
          </Link>
          <Link href="/amazon/simulator" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold transition">
            <Calculator className="h-4 w-4" /> Simulator
          </Link>
          <Link href="/amazon/uploads" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold transition">
            <UploadCloud className="h-4 w-4" /> Uploads
          </Link>
        </div>
      </div>

      {loading && (
        <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">
          Loading Amazon metrics from Turso...
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Net Sales (incl. GST)</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.netSales)}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Gross {fmt(s.grossSales)} • Refunds -{fmt(s.refunds)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Bank Settlement</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.settlement)}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Exact sum of {recon.length} settlement statement(s)
          </div>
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
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Units &amp; Return Rate</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">
            {s.totalUnitsSold.toLocaleString("en-IN")} units
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Returned {s.totalUnitsReturned} ({s.returnRatePct.toFixed(1)}%) • COGS {fmt(s.cogs)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Verified Net P&amp;L</div>
          <div className={`text-2xl font-extrabold mt-1 ${s.netPnl >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
            {fmt(s.netPnl)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Margin on Taxable Sales: <b>{s.marginPct.toFixed(1)}%</b>
          </div>
        </div>
      </div>

      {/* Waterfall Chart + Margin Guard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#232F3E]">Revenue-to-Profit Waterfall</h2>
              <p className="text-[11px] text-slate-500">Where every rupee goes on Amazon India</p>
            </div>
            <Link href="/amazon/pnl" className="text-xs font-bold text-[#C7511F] hover:underline flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5" /> Full SKU P&amp;L
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip formatter={(val: unknown) => fmt(Number(val ?? 0))} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {waterfallData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#232F3E] flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-rose-600" /> Margin Guard (Loss / High-Return SKUs)
              </h2>
              <p className="text-[11px] text-slate-500">SKUs losing money or with ≥20% return rate</p>
            </div>
            <Link href="/amazon/simulator" className="text-xs font-bold text-[#232F3E] hover:underline">
              Simulator →
            </Link>
          </div>
          {marginGuard.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-6 text-center text-xs font-semibold text-emerald-800">
              No loss-making or high-return SKUs detected in this period!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {marginGuard.map((r) => (
                <div key={r.sku} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#232F3E] truncate">{r.sku}</div>
                    <div className="text-[10px] text-slate-500">
                      Ret: {r.returnRatePct.toFixed(1)}% • BE: {r.breakEvenPrice ? `₹${r.breakEvenPrice}` : "-"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono font-bold ${r.netPnl < 0 ? "text-rose-600" : "text-amber-700"}`}>
                      {fmt(r.netPnl)}
                    </span>
                    <Link
                      href={`/amazon/simulator?sku=${encodeURIComponent(r.sku)}`}
                      className="rounded-lg bg-[#232F3E] text-[#FF9900] px-2.5 py-1 text-[10px] font-bold"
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
        <Link href="/amazon/stuck" className="rounded-2xl bg-white border border-amber-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Stuck Parcels &amp; Warehouse Hold</span>
            <Boxes className="h-4 w-4 text-[#FF9900]" />
          </div>
          <div className="text-xl font-extrabold text-[#C7511F] mt-2">
            {s.stuckCount} orders ({fmt(s.stuckValue)})
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Shipped &gt;15d or Refunded &gt;30d without return</div>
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
          <div className="text-[11px] text-slate-500 mt-1">Auto-seeded from Extension + Manual Costing</div>
        </Link>
      </div>

      {/* Settlement Statement Reconciliation Checksum Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto shadow-xs">
        <h2 className="text-sm font-extrabold text-[#232F3E] mb-3">
          Settlement Statement Reconciliation ({recon.length}) — Verify Zero Missing Data
        </h2>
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
