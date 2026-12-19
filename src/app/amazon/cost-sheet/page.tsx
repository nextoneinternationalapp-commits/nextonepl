"use client";

import { useEffect, useState, useCallback } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { parseAmzWorkbook } from "@/lib/amazon/parser";
import { Download, Upload } from "lucide-react";

export default function AmazonCostSheetPage() {
  const { selectedAccountId } = useAmazonAccount();
  const [items, setItems] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [q, setQ] = useState("");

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
      setSavedMsg("Saved! Extension Profit tab & Seller Central overlay will update immediately.");
    } finally {
      setSaving(false);
    }
  };

  const downloadTemplate = () => {
    const header = [
      "SKU",
      "ASIN",
      "Product Name",
      "Fulfilment Type",
      "Product Cost",
      "Packaging Cost",
      "Freight In",
      "Labour Cost",
      "Other Cost",
      "Selling GST %",
      "Purchase GST %",
      "Is Cost With GST",
      "Return Loss %",
      "RTO Packaging Loss",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = items.map((i) =>
      [
        i.sku,
        i.asin ?? "",
        i.productName ?? "",
        i.fulfilmentType ?? "FBA",
        i.productCost ?? 0,
        i.packagingCost ?? 0,
        i.freightIn ?? 0,
        i.labourCost ?? 0,
        i.otherCost ?? 0,
        i.sellingGstPct ?? 18,
        i.purchaseGstPct ?? 18,
        i.isCostWithGst ? "yes" : "no",
        i.returnLossPct ?? 0,
        i.rtoPackagingLoss ?? 0,
      ]
        .map(esc)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "amazon_cost_sheet_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importCostCsv = async (files: FileList | null) => {
    if (!files?.length || !selectedAccountId) return;
    setSaving(true);
    setSavedMsg("");
    try {
      const buf = await files[0].arrayBuffer();
      const parsed = parseAmzWorkbook(buf, files[0].name, "cost_sheet");
      if (!parsed || !("costs" in parsed) || !parsed.costs?.length) {
        setSavedMsg("No valid SKU cost rows found in that CSV/Excel file.");
        return;
      }
      await fetch("/api/amazon/cost-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selectedAccountId, items: parsed.costs }),
      });
      await load();
      setSavedMsg(`Imported & updated ${parsed.costs.length} SKU cost row(s)!`);
    } finally {
      setSaving(false);
    }
  };

  const filtered = items.filter(
    (i) =>
      i.sku.toLowerCase().includes(q.toLowerCase()) ||
      (i.productName ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (i.asin ?? "").toLowerCase().includes(q.toLowerCase())
  );

  const missingCount = items.filter((i) => Number(i.productCost) <= 0).length;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-extrabold">Amazon Cost Sheet ({items.length} SKUs)</h1>
          <p className="text-xs text-slate-300 mt-0.5">
            {missingCount > 0
              ? `${missingCount} SKU(s) still have Product Cost ₹0 — fill costs below or import Excel/CSV.`
              : "All SKUs have purchase costs entered!"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search SKU..."
            className="rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-300 outline-none"
          />
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <label className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 text-white px-3 py-2 text-xs font-bold cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Import CSV/XLSX
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                importCostCsv(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <button
            onClick={saveAll}
            disabled={saving}
            className="rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold cursor-pointer"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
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
              <th className="p-2">SKU</th>
              <th className="p-2">ASIN</th>
              <th className="p-2">Fulfilment</th>
              <th className="p-2">Product Cost</th>
              <th className="p-2">Packaging</th>
              <th className="p-2">Sell GST %</th>
              <th className="p-2">Return Loss %</th>
              <th className="p-2">Valid From</th>
              <th className="p-2">Valid To</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  No Amazon SKUs yet. Sync Manage Inventory from the Chrome Extension or import a Cost Sheet CSV.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const realIdx = items.findIndex((x) => x.id === item.id);
                return (
                  <tr key={item.id} className={Number(item.productCost) <= 0 ? "bg-amber-50/40" : ""}>
                    <td className="p-2">
                      <div className="font-bold text-[#232F3E]">{item.sku}</div>
                      {item.productName && (
                        <div className="text-[10px] text-slate-400 max-w-[210px] truncate">{item.productName}</div>
                      )}
                    </td>
                    <td className="p-2 font-mono text-slate-500">{item.asin ?? "-"}</td>
                    <td className="p-2">
                      <select
                        value={item.fulfilmentType}
                        onChange={(e) =>
                          setItems((p) => p.map((x, i) => (i === realIdx ? { ...x, fulfilmentType: e.target.value } : x)))
                        }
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
                        onChange={(e) =>
                          setItems((p) => p.map((x, i) => (i === realIdx ? { ...x, productCost: Number(e.target.value) } : x)))
                        }
                        className="w-20 border border-slate-200 rounded px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        value={item.packagingCost}
                        onChange={(e) =>
                          setItems((p) => p.map((x, i) => (i === realIdx ? { ...x, packagingCost: Number(e.target.value) } : x)))
                        }
                        className="w-20 border border-slate-200 rounded px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        value={item.sellingGstPct}
                        onChange={(e) =>
                          setItems((p) => p.map((x, i) => (i === realIdx ? { ...x, sellingGstPct: Number(e.target.value) } : x)))
                        }
                        className="w-16 border border-slate-200 rounded px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        value={item.returnLossPct}
                        onChange={(e) =>
                          setItems((p) => p.map((x, i) => (i === realIdx ? { ...x, returnLossPct: Number(e.target.value) } : x)))
                        }
                        className="w-16 border border-slate-200 rounded px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="p-2 font-mono">{item.validFrom ?? "-"}</td>
                    <td className="p-2 font-mono">{item.validTo ?? "-"}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
