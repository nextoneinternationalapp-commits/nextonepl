"use client";

import { useEffect, useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";

export default function AmazonPnlPage() {
  const { selectedAccountId, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/amazon/pnl?accountId=${selectedAccountId}&month=${selectedMonth}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (Array.isArray(d?.availableMonths)) {
          setAvailableMonths(d.availableMonths);
        }
      });
  }, [selectedAccountId, selectedMonth, setAvailableMonths]);

  const rows = (data?.rows ?? []).filter(
    (r: any) =>
      r.sku.toLowerCase().includes(q.toLowerCase()) ||
      r.productName.toLowerCase().includes(q.toLowerCase()) ||
      (r.asin ?? "").toLowerCase().includes(q.toLowerCase())
  );
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Amazon SKU-Wise P&amp;L, Margin &amp; Break-Even</h1>
          <p className="text-xs text-slate-300 mt-0.5">Net Profit = Settlement + TCS + TDS + Fee GST − Output GST − Ads − COGS (powers Seller Central Overlay)</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search SKU, ASIN or product..."
          className="rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-300 outline-none"
        />
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">SKU / ASIN</th>
              <th className="p-2">Fulfilment</th>
              <th className="p-2">Sold / Ret</th>
              <th className="p-2">Net Sales</th>
              <th className="p-2">Settlement</th>
              <th className="p-2">Fees</th>
              <th className="p-2">Ads</th>
              <th className="p-2">COGS</th>
              <th className="p-2">Net P&amp;L</th>
              <th className="p-2">Margin %</th>
              <th className="p-2">Break-Even</th>
              <th className="p-2">Buy Box / Conv</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={12} className="p-8 text-center text-slate-400">No Amazon SKU data yet. Sync via Chrome Extension or upload Settlement V2 &amp; Orders reports.</td></tr>
            ) : rows.map((r: any) => (
              <tr key={r.sku}>
                <td className="p-2">
                  <div className="font-bold text-[#232F3E]">{r.sku}</div>
                  {r.asin && <div className="text-[10px] font-mono text-slate-400">{r.asin}</div>}
                </td>
                <td className="p-2"><span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">{r.fulfilmentType}</span></td>
                <td className="p-2">{r.unitsSold} / <span className="text-rose-600">{r.unitsReturned}</span></td>
                <td className="p-2 font-mono">{fmt(r.netSales)}</td>
                <td className="p-2 font-mono">{fmt(r.settlement)}</td>
                <td className="p-2 font-mono text-slate-600">{fmt(r.referralFee + r.closingFee + r.shippingFee + r.fbaFee)}</td>
                <td className="p-2 font-mono text-[#C7511F]">{fmt(r.adsCost)}</td>
                <td className="p-2 font-mono">{r.cogs !== null ? fmt(r.cogs) : <span className="text-amber-600 font-bold">Missing</span>}</td>
                <td className={`p-2 font-mono font-bold ${(r.netPnl ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {r.netPnl !== null ? fmt(r.netPnl) : "Unverified"}
                </td>
                <td className={`p-2 font-mono font-semibold ${(r.marginPct ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {r.marginPct !== null ? `${r.marginPct.toFixed(1)}%` : "-"}
                </td>
                <td className="p-2 font-mono font-bold text-[#232F3E]">
                  {r.breakEvenPrice !== null ? fmt(r.breakEvenPrice) : "-"}
                </td>
                <td className="p-2 text-slate-600">{r.buyBoxPct ? `${r.buyBoxPct}% / ${r.unitSessionPct}%` : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
