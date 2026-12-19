"use client";

import { useEffect, useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { Megaphone } from "lucide-react";

export default function AmazonAdsPage() {
  const { selectedAccountId, selectedAccount, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<"sku" | "campaign">("sku");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/amazon/extension/ads-metrics?accountId=${selectedAccountId}&month=${selectedMonth}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (Array.isArray(d?.availableMonths) && d.availableMonths.length > 0) {
          setAvailableMonths(d.availableMonths);
        }
      });
  }, [selectedAccountId, selectedMonth, setAvailableMonths]);

  const s = data?.summary ?? {
    totalSpend: 0,
    totalSales: 0,
    totalImpressions: 0,
    totalClicks: 0,
    totalOrders: 0,
    ctr: 0,
    acos: 0,
    roas: 0,
  };

  const skuAds = (data?.skuAds ?? []).filter((r: any) =>
    r.sku.toLowerCase().includes(q.toLowerCase())
  );
  const campaignAds = (data?.campaignAds ?? []).filter((c: any) =>
    c.campaignName.toLowerCase().includes(q.toLowerCase())
  );
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5" /> Amazon Advertising Console
          </div>
          <h1 className="text-2xl font-extrabold mt-1">
            {selectedAccount ? `${selectedAccount.name} — Ads & ROAS Analytics` : "Amazon Ads & ROAS Analytics"}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            SKU-wise &amp; Campaign-wise Sponsored Products spend, sales, ACOS %, and ROAS synced from Extension or CSV.
          </p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search SKU or campaign..."
          className="rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-300 outline-none"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Ad Spend</div>
          <div className="text-xl font-extrabold text-[#C7511F] mt-1">{fmt(s.totalSpend)}</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ad Sales</div>
          <div className="text-xl font-extrabold text-[#131921] mt-1">{fmt(s.totalSales)}</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">ACOS %</div>
          <div className="text-xl font-extrabold text-[#232F3E] mt-1">{s.acos.toFixed(1)}%</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">ROAS</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1">{s.roas.toFixed(2)}x</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="text-[10px] font-bold uppercase text-slate-500">Clicks / Orders</div>
          <div className="text-xl font-extrabold text-[#131921] mt-1">
            {s.totalClicks.toLocaleString("en-IN")} / {s.totalOrders}
          </div>
        </div>
      </div>

      <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold gap-1">
        <button
          onClick={() => setTab("sku")}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${tab === "sku" ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"}`}
        >
          SKU-Wise Ads ({skuAds.length})
        </button>
        <button
          onClick={() => setTab("campaign")}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${tab === "campaign" ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"}`}
        >
          Campaign-Wise Ads ({campaignAds.length})
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        {tab === "sku" ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">SKU</th>
                <th className="p-2">Campaigns</th>
                <th className="p-2">Impressions</th>
                <th className="p-2">Clicks (CTR)</th>
                <th className="p-2">Orders</th>
                <th className="p-2">Ad Spend</th>
                <th className="p-2">Ad Sales</th>
                <th className="p-2">ACOS %</th>
                <th className="p-2">ROAS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {skuAds.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-slate-400">No Amazon Ads data synced yet. Download Sponsored Products Advertised Product report with the Extension.</td></tr>
              ) : skuAds.map((r: any) => (
                <tr key={r.sku}>
                  <td className="p-2 font-bold text-[#232F3E]">{r.sku}</td>
                  <td className="p-2">{r.campaignCount}</td>
                  <td className="p-2 font-mono">{r.impressions.toLocaleString("en-IN")}</td>
                  <td className="p-2 font-mono">{r.clicks} ({r.ctr}%)</td>
                  <td className="p-2 font-mono">{r.orders}</td>
                  <td className="p-2 font-mono font-bold text-[#C7511F]">{fmt(r.adSpend)}</td>
                  <td className="p-2 font-mono font-bold">{fmt(r.adSales)}</td>
                  <td className="p-2 font-mono">{r.acos !== null ? `${r.acos}%` : "-"}</td>
                  <td className="p-2 font-mono font-bold text-emerald-700">{r.roas.toFixed(2)}x</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">Campaign</th>
                <th className="p-2">SKUs</th>
                <th className="p-2">Impressions</th>
                <th className="p-2">Clicks (CTR)</th>
                <th className="p-2">Orders</th>
                <th className="p-2">Ad Spend</th>
                <th className="p-2">Ad Sales</th>
                <th className="p-2">ACOS %</th>
                <th className="p-2">ROAS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaignAds.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-slate-400">No Amazon Ads campaign data synced yet.</td></tr>
              ) : campaignAds.map((c: any) => (
                <tr key={c.campaignName}>
                  <td className="p-2 font-bold text-[#232F3E]">{c.campaignName}</td>
                  <td className="p-2">{c.skuCount}</td>
                  <td className="p-2 font-mono">{c.impressions.toLocaleString("en-IN")}</td>
                  <td className="p-2 font-mono">{c.clicks} ({c.ctr}%)</td>
                  <td className="p-2 font-mono">{c.orders}</td>
                  <td className="p-2 font-mono font-bold text-[#C7511F]">{fmt(c.adSpend)}</td>
                  <td className="p-2 font-mono font-bold">{fmt(c.adSales)}</td>
                  <td className="p-2 font-mono">{c.acos !== null ? `${c.acos}%` : "-"}</td>
                  <td className="p-2 font-mono font-bold text-emerald-700">{c.roas.toFixed(2)}x</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
