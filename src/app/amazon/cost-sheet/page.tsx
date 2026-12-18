"use client";

import { useEffect, useState, useCallback } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";

export default function AmazonCostSheetPage() {
  const { selectedAccountId } = useAmazonAccount();
  const [items, setItems] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const load = useCallback(async () => {
    if (!selectedAccountId) return;
    const res = await fetch(`/api/amazon/cost-sheet?accountId=${selectedAccountId}`);
    if (res.ok) {
      const d = await res.json();
      setItems(d.items ?? []);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    load();
  }, [load]);

  const saveAll = async () => {
    if (!selectedAccountId) return;
    setSaving(true);
    setSavedMsg("");
    try {
      await fetch("/api/amazon/cost-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selectedAccountId, items }),
      });
      await load();
      setSavedMsg("Saved! Extension overlay will show updated profit & break-even immediately.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-extrabold">Amazon Cost Sheet</h1>
          <p className="text-xs text-slate-300 mt-0.5">Auto-seeded from Chrome Extension Manage Inventory sync • Includes Fulfilment Type, ASIN &amp; GST %</p>
        </div>
        <button onClick={saveAll} disabled={saving} className="rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold cursor-pointer">
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {savedMsg}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">SKU</th><th className="p-2">ASIN</th><th className="p-2">Fulfilment</th><th className="p-2">Product Cost</th><th className="p-2">Packaging</th><th className="p-2">Sell GST %</th><th className="p-2">Return Loss %</th><th className="p-2">Valid From</th><th className="p-2">Valid To</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr><td colSpan={9} className="p-8 text-center text-slate-400">No Amazon SKUs yet. Sync Manage Inventory from the Chrome Extension or upload a Cost Sheet CSV.</td></tr>
            ) : items.map((item, idx) => (
              <tr key={item.id}>
                <td className="p-2">
                  <div className="font-bold text-[#232F3E]">{item.sku}</div>
                  {item.productName && <div className="text-[10px] text-slate-400 max-w-[200px] truncate">{item.productName}</div>}
                </td>
                <td className="p-2 font-mono text-slate-500">{item.asin ?? "-"}</td>
                <td className="p-2">
                  <select
                    value={item.fulfilmentType}
                    onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, fulfilmentType: e.target.value } : x))}
                    className="border border-slate-200 rounded px-2 py-1"
                  >
                    <option value="FBA">FBA</option>
                    <option value="Easy Ship">Easy Ship</option>
                    <option value="Self-ship">Self-ship</option>
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    value={item.productCost}
                    onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, productCost: Number(e.target.value) } : x))}
                    className="w-20 border border-slate-200 rounded px-2 py-1 font-mono"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    value={item.packagingCost}
                    onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, packagingCost: Number(e.target.value) } : x))}
                    className="w-20 border border-slate-200 rounded px-2 py-1 font-mono"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    value={item.sellingGstPct}
                    onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, sellingGstPct: Number(e.target.value) } : x))}
                    className="w-16 border border-slate-200 rounded px-2 py-1 font-mono"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    value={item.returnLossPct}
                    onChange={(e) => setItems((p) => p.map((x, i) => i === idx ? { ...x, returnLossPct: Number(e.target.value) } : x))}
                    className="w-16 border border-slate-200 rounded px-2 py-1 font-mono"
                  />
                </td>
                <td className="p-2 font-mono">{item.validFrom ?? "-"}</td>
                <td className="p-2 font-mono">{item.validTo ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
