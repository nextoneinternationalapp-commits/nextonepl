"use client";

import { useEffect, useState, useCallback } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { Megaphone, SlidersHorizontal, Download } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const VERDICT_STYLE: Record<string, string> = {
  scale: "bg-emerald-100 text-emerald-800 border-emerald-200",
  optimize: "bg-amber-100 text-amber-800 border-amber-200",
  stop: "bg-rose-100 text-rose-800 border-rose-200",
  monitor: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function AmazonAdsPage() {
  const { selectedAccountId, selectedAccount, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<"sku" | "campaign">("sku");
  const [verdictFilter, setVerdictFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [maxReturnPct, setMaxReturnPct] = useState(20);
  const [minProfitMarginPct, setMinProfitMarginPct] = useState(5);
  const [zeroSalesSpend, setZeroSalesSpend] = useState(500);

  const load = useCallback(async () => {
    if (!selectedAccountId) return;
    const qs = new URLSearchParams({
      accountId: selectedAccountId,
      month: selectedMonth,
      maxReturnPct: String(maxReturnPct),
      minProfitMarginPct: String(minProfitMarginPct),
      zeroSalesSpend: String(zeroSalesSpend),
    });
    const res = await fetch(`/api/amazon/extension/ads-metrics?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setData(d);
      if (Array.isArray(d?.availableMonths) && d.availableMonths.length > 0) {
        setAvailableMonths(d.availableMonths);
      }
    }
  }, [selectedAccountId, selectedMonth, maxReturnPct, minProfitMarginPct, zeroSalesSpend, setAvailableMonths]);

  useEffect(() => {
    load();
  }, [load]);

  const s = data?.summary ?? {
    totalSpend: 0,
    totalSales: 0,
    totalImpressions: 0,
    totalClicks: 0,
    totalOrders: 0,
    ctr: 0,
    cvr: 0,
    acos: 0,
    tacos: 0,
    roas: 0,
  };
  const vc = data?.verdictCounts ?? { scale: 0, optimize: 0, stop: 0, monitor: 0 };
  const recon = data?.reconciliation ?? {
    reportAdSpend: 0,
    settlementAdsDeducted: 0,
    billingMode: "No Ads Synced",
    zeroSalesWaste: 0,
  };

  const skuAds = (data?.skuAds ?? []).filter((r: any) => {
    if (verdictFilter !== "all" && r.verdict !== verdictFilter) return false;
    return !q || r.sku.toLowerCase().includes(q.toLowerCase()) || (r.productName ?? "").toLowerCase().includes(q.toLowerCase());
  });
  const campaignAds = (data?.campaignAds ?? []).filter((c: any) => {
    if (verdictFilter !== "all" && c.verdict !== verdictFilter) return false;
    return !q || c.campaignName.toLowerCase().includes(q.toLowerCase());
  });
  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

  const chartData = (data?.skuAds ?? []).slice(0, 8).map((r: any) => ({
    sku: r.sku.slice(0, 14),
    adSpend: Math.round(r.adSpend),
    adSales: Math.round(r.adSales),
  }));

  const exportCsv = () => {
    const rows = tab === "sku" ? skuAds : campaignAds;
    const headers =
      tab === "sku"
        ? ["SKU", "Verdict", "Spend", "Ad Sales", "ACOS %", "TACOS %", "ROAS", "True Net After Ads", "Reason"]
        : ["Campaign", "Verdict", "SKUs", "Spend", "Ad Sales", "ACOS %", "ROAS", "Linked Profit"];
    const lines = [
      headers.join(","),
      ...rows.map((r: any) =>
        (tab === "sku"
          ? [r.sku, r.verdictLabel, r.adSpend, r.adSales, r.acos ?? "", r.tacos, r.roas, r.trueNetAfterAds ?? "", r.reason]
          : [r.campaignName, r.verdictLabel, r.skuCount, r.adSpend, r.adSales, r.acos ?? "", r.roas, r.linkedProfit]
        )
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Nexton_Amazon_Ads_${tab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5" /> Amazon Advertising &amp; Verdict Engine
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — Ads Deep Dive` : "Amazon Ads & ROAS Analytics"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Automated Scale / Optimize / Stop verdicts based on True Net Profit After Ads &amp; Return Rate.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search SKU or campaign..."
            className="rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-300 outline-none"
          />
          <button
            onClick={() => setShowRules((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Verdict Rules
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-xl bg-[#FF9900] text-[#131921] px-3 py-1.5 text-xs font-extrabold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {showRules && (
        <div className="rounded-2xl bg-white border border-amber-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="grid gap-1">
            <span className="font-bold text-slate-600">Max Return Rate % (Stop above)</span>
            <input type="number" value={maxReturnPct} onChange={(e) => setMaxReturnPct(Number(e.target.value) || 20)} className="border rounded-lg px-2.5 py-1.5 font-mono" />
          </label>
          <label className="grid gap-1">
            <span className="font-bold text-slate-600">Min Net Margin % (Scale above)</span>
            <input type="number" value={minProfitMarginPct} onChange={(e) => setMinProfitMarginPct(Number(e.target.value) || 5)} className="border rounded-lg px-2.5 py-1.5 font-mono" />
          </label>
          <label className="grid gap-1">
            <span className="font-bold text-slate-600">Zero-Sales Waste Threshold (₹)</span>
            <input type="number" value={zeroSalesSpend} onChange={(e) => setZeroSalesSpend(Number(e.target.value) || 500)} className="border rounded-lg px-2.5 py-1.5 font-mono" />
          </label>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Ad Spend</div>
          <div className="text-xl font-extrabold text-[#C7511F] mt-1">{fmt(s.totalSpend)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Zero-Sales Waste: {fmt(recon.zeroSalesWaste)}</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ad Sales</div>
          <div className="text-xl font-extrabold text-[#131921] mt-1">{fmt(s.totalSales)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Orders: {s.totalOrders} • CVR {s.cvr}%</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">ACOS / TACOS</div>
          <div className="text-xl font-extrabold text-[#232F3E] mt-1">{s.acos.toFixed(1)}% / {s.tacos.toFixed(1)}%</div>
          <div className="text-[10px] text-slate-500 mt-0.5">CTR {s.ctr}%</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">ROAS</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1">{s.roas.toFixed(2)}x</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{s.totalClicks} clicks</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ads Billing Reconciliation</div>
          <div className="text-sm font-extrabold text-[#232F3E] mt-1">{recon.billingMode}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Settlement Deducted: {fmt(recon.settlementAdsDeducted)}</div>
        </div>
      </div>

      {/* Verdict Filter Cards + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          {(
            [
              ["scale", "Continue / Scale", vc.scale, "border-emerald-300 bg-emerald-50/70 text-emerald-900"],
              ["optimize", "Optimize / Lower Bids", vc.optimize, "border-amber-300 bg-amber-50/70 text-amber-900"],
              ["stop", "Stop / Pause", vc.stop, "border-rose-300 bg-rose-50/70 text-rose-900"],
              ["monitor", "Monitor", vc.monitor, "border-slate-300 bg-slate-50 text-slate-800"],
            ] as const
          ).map(([key, label, count, cls]) => (
            <button
              key={key}
              onClick={() => setVerdictFilter(verdictFilter === key ? "all" : key)}
              className={`rounded-2xl border p-4 text-left cursor-pointer transition ${cls} ${
                verdictFilter === key ? "ring-2 ring-[#FF9900]" : ""
              }`}
            >
              <div className="text-[10px] font-bold uppercase">{label}</div>
              <div className="text-2xl font-extrabold mt-1">{count} SKUs</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-xs font-extrabold text-[#232F3E] mb-2">Top Ad Spend vs Ad Sales by SKU</div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="sku" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: unknown) => fmt(Number(v ?? 0))} />
                <Bar dataKey="adSpend" name="Ad Spend" fill="#C7511F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="adSales" name="Ad Sales" fill="#232F3E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold gap-1">
          <button
            onClick={() => setTab("sku")}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${tab === "sku" ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"}`}
          >
            SKU-Wise Verdicts ({skuAds.length})
          </button>
          <button
            onClick={() => setTab("campaign")}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${tab === "campaign" ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"}`}
          >
            Campaign-Wise ({campaignAds.length})
          </button>
        </div>
        {verdictFilter !== "all" && (
          <button onClick={() => setVerdictFilter("all")} className="text-xs font-bold text-[#C7511F] cursor-pointer">
            Clear Verdict Filter ✕
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        {tab === "sku" ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#131921] text-white text-left text-[11px] uppercase">
                <th className="p-2.5">SKU</th>
                <th className="p-2.5">Verdict</th>
                <th className="p-2.5">Clicks (CTR / CVR)</th>
                <th className="p-2.5">Ad Spend</th>
                <th className="p-2.5">Ad Sales</th>
                <th className="p-2.5">ACOS / TACOS</th>
                <th className="p-2.5">ROAS</th>
                <th className="p-2.5">Return %</th>
                <th className="p-2.5">True Net P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {skuAds.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-slate-400">No Amazon Ads data synced yet. Export Sponsored Products Advertised Product CSV in Ads Console (Extension auto-captures it!).</td></tr>
              ) : skuAds.map((r: any) => (
                <tr key={r.sku}>
                  <td className="p-2.5">
                    <div className="font-bold text-[#232F3E]">{r.sku}</div>
                    <div className="text-[10px] text-slate-400">{r.reason}</div>
                  </td>
                  <td className="p-2.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${VERDICT_STYLE[r.verdict] || VERDICT_STYLE.monitor}`}>
                      {r.verdictLabel}
                    </span>
                  </td>
                  <td className="p-2.5 font-mono">{r.clicks} ({r.ctr}% / {r.cvr}%)</td>
                  <td className="p-2.5 font-mono font-bold text-[#C7511F]">{fmt(r.adSpend)}</td>
                  <td className="p-2.5 font-mono font-bold">{fmt(r.adSales)}</td>
                  <td className="p-2.5 font-mono">{r.acos !== null ? `${r.acos}%` : "-"} / {r.tacos}%</td>
                  <td className="p-2.5 font-mono font-bold text-emerald-700">{r.roas.toFixed(2)}x</td>
                  <td className="p-2.5 font-mono">{r.returnRatePct}%</td>
                  <td className={`p-2.5 font-mono font-extrabold ${(r.trueNetAfterAds ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {r.trueNetAfterAds !== null ? fmt(r.trueNetAfterAds) : "Missing Cost"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#131921] text-white text-left text-[11px] uppercase">
                <th className="p-2.5">Campaign</th>
                <th className="p-2.5">Verdict</th>
                <th className="p-2.5">SKUs</th>
                <th className="p-2.5">Clicks (CTR / CVR)</th>
                <th className="p-2.5">Ad Spend</th>
                <th className="p-2.5">Ad Sales</th>
                <th className="p-2.5">ACOS</th>
                <th className="p-2.5">ROAS</th>
                <th className="p-2.5">Linked Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaignAds.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-slate-400">No Amazon Ads campaign data synced yet.</td></tr>
              ) : campaignAds.map((c: any) => (
                <tr key={c.campaignName}>
                  <td className="p-2.5 font-bold text-[#232F3E]">{c.campaignName}</td>
                  <td className="p-2.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${VERDICT_STYLE[c.verdict] || VERDICT_STYLE.monitor}`}>
                      {c.verdictLabel}
                    </span>
                  </td>
                  <td className="p-2.5">{c.skuCount}</td>
                  <td className="p-2.5 font-mono">{c.clicks} ({c.ctr}% / {c.cvr}%)</td>
                  <td className="p-2.5 font-mono font-bold text-[#C7511F]">{fmt(c.adSpend)}</td>
                  <td className="p-2.5 font-mono font-bold">{fmt(c.adSales)}</td>
                  <td className="p-2.5 font-mono">{c.acos !== null ? `${c.acos}%` : "-"}</td>
                  <td className="p-2.5 font-mono font-bold text-emerald-700">{c.roas.toFixed(2)}x</td>
                  <td className={`p-2.5 font-mono font-bold ${c.linkedProfit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{fmt(c.linkedProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
