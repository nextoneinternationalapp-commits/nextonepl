"use client";

import { useEffect, useState } from "react";
import { useAmazonAccount, formatAmzMonthLabel } from "@/components/amazon/AmazonAccountContext";
import { CalendarRange, ChevronDown, ChevronRight, AlertTriangle, CheckCircle2 } from "lucide-react";

export default function AmazonCohortsPage() {
  const { selectedAccountId, selectedAccount, setAvailableMonths } = useAmazonAccount();
  const [matrix, setMatrix] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAccountId) return;
    setLoading(true);
    fetch(`/api/amazon/cohorts?accountId=${selectedAccountId}`)
      .then((r) => r.json())
      .then((d) => {
        setMatrix(d?.matrix ?? []);
        if (Array.isArray(d?.availableMonths)) setAvailableMonths(d.availableMonths);
        if (d?.matrix?.[0]?.month) setExpanded(d.matrix[0].month);
      })
      .finally(() => setLoading(false));
  }, [selectedAccountId, setAvailableMonths]);

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-1.5">
            <CalendarRange className="h-3.5 w-3.5" /> Amazon Order Cohort Reconciliation
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — Monthly Cohorts` : "Amazon Monthly Cohorts"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Matches every order to its Order Month, tracks payout timing (Same Month vs +1M vs +2M+), and calculates verified Net P&amp;L.
          </p>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-800">
          Computing Amazon Monthly Cohorts from Turso...
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto shadow-xs">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#131921] text-white text-left text-[11px] uppercase">
              <th className="p-2.5 rounded-l-lg">Order Month</th>
              <th className="p-2.5">Orders (Settled %)</th>
              <th className="p-2.5">Payout Timing</th>
              <th className="p-2.5">Units (Sold/Ret)</th>
              <th className="p-2.5">Net Sales</th>
              <th className="p-2.5">Bank Settlement</th>
              <th className="p-2.5">Fees + GST</th>
              <th className="p-2.5">Ads</th>
              <th className="p-2.5">COGS</th>
              <th className="p-2.5">Net P&amp;L</th>
              <th className="p-2.5 rounded-r-lg">Margin %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {matrix.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-8 text-center text-slate-400">
                  No Amazon cohort data yet. Sync Settlement V2 + All Orders from the Chrome Extension or Uploads page.
                </td>
              </tr>
            ) : (
              matrix.map((m) => {
                const isOpen = expanded === m.month;
                const feesTotal = m.referralFee + m.closingFee + m.shippingFee + m.fbaFee + m.gstOnFees;
                return (
                  <FragmentRow
                    key={m.month}
                    m={m}
                    isOpen={isOpen}
                    feesTotal={feesTotal}
                    fmt={fmt}
                    onToggle={() => setExpanded(isOpen ? null : m.month)}
                  />
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({
  m,
  isOpen,
  feesTotal,
  fmt,
  onToggle,
}: {
  m: any;
  isOpen: boolean;
  feesTotal: number;
  fmt: (n: number) => string;
  onToggle: () => void;
}) {
  return (
    <>
      <tr onClick={onToggle} className="hover:bg-amber-50/40 cursor-pointer transition">
        <td className="p-2.5 font-extrabold text-[#232F3E]">
          <div className="flex items-center gap-1.5">
            {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-[#FF9900]" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            <span>{formatAmzMonthLabel(m.month)}</span>
          </div>
          {m.uncostedSkus > 0 ? (
            <div className="text-[10px] text-amber-700 font-semibold flex items-center gap-1 pl-5 mt-0.5">
              <AlertTriangle className="h-3 w-3" /> {m.uncostedSkus} uncosted SKU(s)
            </div>
          ) : (
            <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 pl-5 mt-0.5">
              <CheckCircle2 className="h-3 w-3" /> 100% costed
            </div>
          )}
        </td>
        <td className="p-2.5">
          <div className="font-bold">{m.totalOrders} orders</div>
          <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1">
            <div className="h-full bg-[#FF9900]" style={{ width: `${Math.min(100, Math.round(m.settledPct))}%` }} />
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {Math.round(m.settledPct)}% settled • {m.pendingOrders} pending
          </div>
        </td>
        <td className="p-2.5 text-[10px]">
          <div className="flex flex-wrap gap-1">
            <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 font-bold">0M: {m.paidSameMonth}</span>
            <span className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 font-bold">+1M: {m.paidPlus1}</span>
            {m.paidPlus2Plus > 0 && (
              <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 font-bold">+2M: {m.paidPlus2Plus}</span>
            )}
          </div>
        </td>
        <td className="p-2.5 font-mono">
          {m.unitsSold} / <span className="text-rose-600">{m.unitsReturned}</span>
        </td>
        <td className="p-2.5 font-mono font-semibold">{fmt(m.netSales)}</td>
        <td className="p-2.5 font-mono font-semibold">{fmt(m.settlement)}</td>
        <td className="p-2.5 font-mono text-slate-600">{fmt(feesTotal)}</td>
        <td className="p-2.5 font-mono text-[#C7511F]">{fmt(m.adsCost)}</td>
        <td className="p-2.5 font-mono">{fmt(m.cogs)}</td>
        <td className={`p-2.5 font-mono font-extrabold ${m.netPnl >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
          {fmt(m.netPnl)}
        </td>
        <td className={`p-2.5 font-mono font-bold ${m.marginPct >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
          {m.marginPct.toFixed(1)}%
        </td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={11} className="bg-slate-50/90 p-3">
            <div className="text-[11px] font-extrabold text-[#232F3E] mb-2">
              SKU Breakdown for {formatAmzMonthLabel(m.month)} ({m.skuRows.length} SKUs)
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-left text-[10px] uppercase text-slate-600">
                    <th className="p-2">SKU / ASIN</th>
                    <th className="p-2">Channel</th>
                    <th className="p-2">Sold / Ret / Can</th>
                    <th className="p-2">Net Sales</th>
                    <th className="p-2">Settlement</th>
                    <th className="p-2">Fees+GST</th>
                    <th className="p-2">Ads</th>
                    <th className="p-2">COGS</th>
                    <th className="p-2">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {m.skuRows.map((s: any) => (
                    <tr key={s.sku}>
                      <td className="p-2">
                        <div className="font-bold text-[#232F3E]">{s.sku}</div>
                        {s.asin && <div className="text-[10px] font-mono text-slate-400">{s.asin}</div>}
                      </td>
                      <td className="p-2">
                        <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                          {s.fulfilmentType}
                        </span>
                      </td>
                      <td className="p-2 font-mono">
                        {s.unitsSold} / <span className="text-rose-600">{s.unitsReturned}</span> / {s.unitsCancelled}
                      </td>
                      <td className="p-2 font-mono">{fmt(s.netSales)}</td>
                      <td className="p-2 font-mono">{fmt(s.settlement)}</td>
                      <td className="p-2 font-mono text-slate-600">{fmt(s.feesTotal)}</td>
                      <td className="p-2 font-mono text-[#C7511F]">{fmt(s.adsCost)}</td>
                      <td className="p-2 font-mono">
                        {s.cogs !== null ? fmt(s.cogs) : <span className="text-amber-700 font-bold">Missing</span>}
                      </td>
                      <td className={`p-2 font-mono font-bold ${(s.netPnl ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {s.netPnl !== null ? fmt(s.netPnl) : "Unverified"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
