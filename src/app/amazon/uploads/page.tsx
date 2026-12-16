"use client";

import { useEffect, useState, useCallback } from "react";
import { useAccount } from "@/components/AccountContext";
import { parseAmzWorkbook } from "@/lib/amazon/parser";
import { UploadCloud, Trash2, CheckCircle2, Loader2 } from "lucide-react";

export default function AmazonUploadsPage() {
  const { selectedAccountId } = useAccount();
  const [batches, setBatches] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const loadBatches = useCallback(async () => {
    if (!selectedAccountId) return;
    const res = await fetch(`/api/amazon/uploads?accountId=${selectedAccountId}`);
    if (res.ok) {
      const d = await res.json();
      setBatches(d.batches ?? []);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !selectedAccountId) return;
    setBusy(true);
    setMsg(`Parsing ${files.length} Amazon file(s)...`);
    try {
      for (const file of Array.from(files)) {
        const buf = await file.arrayBuffer();
        const parsed = parseAmzWorkbook(buf, file.name);
        setMsg(`Importing ${file.name} (${parsed.uploadType}: ${parsed.rowCount} rows)...`);
        await fetch("/api/amazon/uploads/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: selectedAccountId,
            fileName: file.name,
            totalRows: parsed.rowCount,
            ...parsed,
          }),
        });
      }
      setMsg("All Amazon files imported cleanly!");
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const resetAll = async () => {
    if (!selectedAccountId || !window.confirm("Delete ALL Amazon data for this account from Turso DB?")) return;
    await fetch(`/api/amazon/uploads?accountId=${selectedAccountId}`, { method: "DELETE" });
    await loadBatches();
    setMsg("Amazon data cleared.");
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold">Amazon Report Uploads</h1>
          <p className="text-xs text-slate-300 mt-0.5">Settlement V2 (.txt/.tsv/.csv) • All Orders • Returns • Ads • FBA Ledger • Business Reports • Cost Sheet</p>
        </div>
        {batches.length > 0 && (
          <button onClick={resetAll} className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold cursor-pointer">
            <Trash2 className="h-3.5 w-3.5" /> Reset All Amazon Data
          </button>
        )}
      </div>

      <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#FF9900] bg-amber-50/40 p-10 cursor-pointer hover:bg-amber-50 transition">
        <UploadCloud className="h-10 w-10 text-[#FF9900] mb-2" />
        <div className="text-sm font-bold text-[#232F3E]">Click or Drop Amazon Seller Central Reports</div>
        <div className="text-xs text-slate-500 mt-1">Auto-detects Settlement V2, Orders, Returns, Ads, Inventory Ledger, Business Reports, and Cost Sheet</div>
        <input type="file" multiple accept=".csv,.tsv,.txt,.xlsx,.xls" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      </label>

      {(busy || msg) && (
        <div className="flex items-center gap-2 rounded-xl bg-white border border-amber-200 px-4 py-3 text-xs font-semibold text-[#232F3E]">
          {busy ? <Loader2 className="h-4 w-4 animate-spin text-[#FF9900]" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          <span>{msg}</span>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <h2 className="text-sm font-bold text-[#232F3E] mb-3">Amazon Upload History ({batches.length})</h2>
        {batches.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">No Amazon files uploaded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {batches.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#232F3E]">{b.fileName}</span>
                  <span className="ml-2 rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold uppercase">{b.uploadType}</span>
                </div>
                <div className="text-slate-500 font-mono">{b.rowCount} rows</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
