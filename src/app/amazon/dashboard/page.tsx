"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { Package, AlertTriangle, CheckCircle2, UploadCloud, TrendingUp, Boxes, Puzzle } from "lucide-react";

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
    totalAds: 0,
    cogs: 0,
    netPnl: 0,
    unmappedCount: 0,
    unmappedTotal: 0,
    stuckCount: 0,
    stuckValue: 0,
  };
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const lastSync = selectedAccount?.lastSyncedAt
    ? new Date(selectedAccount.lastSyncedAt).toLocaleString("en-IN")
    : "Not synced yet";

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-4 border-[#FF9900]">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-2">
            <span>Amazon India Seller Central</span>
            {selectedAccount?.sellerId && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-mono text-amber-200">
                Seller ID: {selectedAccount.sellerId}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — P&L Overview` : "Amazon Executive P&L Overview"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Isolated Amazon engine • Last Sync: {lastSync}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/amazon/extension" className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold transition">
            <Puzzle className="h-4 w-4" /> Sync via Extension
          </Link>
          <Link href="/amazon/uploads" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold transition">
            <UploadCloud className="h-4 w-4" /> Manual Uploads
          </Link>
          <Link href="/amazon/pnl" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs font-bold transition">
            <TrendingUp className="h-4 w-4" /> SKU P&amp;L
          </Link>
        </div>
      </div>

      {loading && <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">Loading Amazon metrics from Turso...</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Net Sales (incl. GST)</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.netSales)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Gross {fmt(s.grossSales)} • Refunds -{fmt(s.refunds)}</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Bank Settlement</div>
          <div className="text-2xl font-extrabold text-[#131921] mt-1">{fmt(s.settlement)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Exact sum of Settlement V2 lines</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Ads Spend</div>
          <div className="text-2xl font-extrabold text-[#C7511F] mt-1">{fmt(s.totalAds)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Sponsored Products / Brands</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Verified Net P&amp;L</div>
          <div className={`text-2xl font-extrabold mt-1 ${s.netPnl >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{fmt(s.netPnl)}</div>
          <div className="text-[11px] text-slate-500 mt-1">COGS {fmt(s.cogs)} • Ex-GST</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/amazon/stuck" className="rounded-2xl bg-white border border-amber-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Stuck Parcels &amp; Warehouse Hold</span>
            <Boxes className="h-4 w-4 text-[#FF9900]" />
          </div>
          <div className="text-xl font-extrabold text-[#C7511F] mt-2">{s.stuckCount} orders ({fmt(s.stuckValue)})</div>
          <div className="text-[11px] text-slate-500 mt-1">Shipped &gt;15d or Refunded &gt;30d without return</div>
        </Link>

        <Link href="/amazon/unmapped" className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Unmapped Settlement Rows</span>
            {s.unmappedCount === 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
          </div>
          <div className="text-xl font-extrabold text-[#131921] mt-2">{s.unmappedCount} rows ({fmt(s.unmappedTotal)})</div>
          <div className="text-[11px] text-slate-500 mt-1">Must be ₹0 for 100% fee reconciliation</div>
        </Link>

        <Link href="/amazon/cost-sheet" className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-[#FF9900] transition shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#232F3E]">Amazon Cost Sheet</span>
            <Package className="h-4 w-4 text-[#232F3E]" />
          </div>
          <div className="text-xl font-extrabold text-[#131921] mt-2">{data?.rows?.length ?? 0} Active SKUs</div>
          <div className="text-[11px] text-slate-500 mt-1">Auto-seeded from Extension + Manual Costing</div>
        </Link>
      </div>
    </div>
  );
}
