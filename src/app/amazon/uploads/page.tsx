"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { parseAmzWorkbook } from "@/lib/amazon/parser";
import { UploadCloud, Trash2, CheckCircle2, Loader2, Puzzle } from "lucide-react";

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const CHUNK_SIZE = 350;

export default function AmazonUploadsPage() {
  const { selectedAccountId, selectedAccount } = useAmazonAccount();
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
        const fileHash = await sha256Hex(buf);
        const parsed = parseAmzWorkbook(buf, file.name);

        const payloadKey =
          parsed.uploadType === "settlement"
            ? "settlementLines"
            : parsed.uploadType === "orders"
              ? "orders"
              : parsed.uploadType === "returns"
                ? "returns"
                : parsed.uploadType === "ads"
                  ? "ads"
                  : parsed.uploadType === "inventory" || parsed.uploadType === "business"
                    ? "ledger"
                    : "costs";

        const allItems: any[] = (parsed as any)[payloadKey] ?? [];
        const totalChunks = Math.max(1, Math.ceil(allItems.length / CHUNK_SIZE));
        const replaceSettlementIds =
          parsed.uploadType === "settlement"
            ? Array.from(new Set(allItems.map((l) => l.settlementId).filter((s) => s && s !== "UNKNOWN")))
            : undefined;

        for (let c = 0; c < totalChunks; c++) {
          const slice = allItems.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
          setMsg(`Uploading ${file.name} (${parsed.uploadType}: chunk ${c + 1}/${totalChunks})...`);
          const res = await fetch("/api/amazon/uploads/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: selectedAccountId,
              uploadType: parsed.uploadType,
              fileName: file.name,
              fileHash,
              chunkIndex: c,
              isFinalChunk: c === totalChunks - 1,
              totalRows: parsed.rowCount,
              replaceSettlementIds: c === 0 ? replaceSettlementIds : undefined,
              [payloadKey]: slice,
            }),
          });
          const data = await res.json();
          if (data.duplicate) {
            setMsg(`Skipped duplicate file: ${file.name}`);
            break;
          }
        }
      }
      setMsg("All Amazon files imported cleanly (with deduplication)!");
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const resetAll = async () => {
    if (!selectedAccountId || !window.confirm("Delete ALL Amazon data for this store from Turso DB?")) return;
    await fetch(`/api/amazon/uploads?accountId=${selectedAccountId}`, { method: "DELETE" });
    await loadBatches();
    setMsg("Amazon data cleared for this store.");
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">
            Amazon Report Uploads {selectedAccount ? `— ${selectedAccount.name}` : ""}
          </h1>
          <p className="text-xs text-slate-300 mt-0.5">
            Settlement V2 (.txt/.tsv/.csv) • All Orders • Returns • Ads • FBA Ledger • Business Reports • Cost Sheet
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/amazon/extension" className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-3 py-1.5 text-xs font-extrabold">
            <Puzzle className="h-3.5 w-3.5" /> Auto-Sync via Extension
          </Link>
          {batches.length > 0 && (
            <button onClick={resetAll} className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" /> Reset Store Data
            </button>
          )}
        </div>
      </div>

      <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#FF9900] bg-amber-50/40 p-10 cursor-pointer hover:bg-amber-50 transition">
        <UploadCloud className="h-10 w-10 text-[#FF9900] mb-2" />
        <div className="text-sm font-bold text-[#232F3E]">Click or Drop Amazon Seller Central Reports</div>
        <div className="text-xs text-slate-500 mt-1">Chunked &amp; deduplicated automatically for Vercel + Turso</div>
        <input type="file" multiple accept=".csv,.tsv,.txt,.xlsx,.xls" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      </label>

      {(busy || msg) && (
        <div className="flex items-center gap-2 rounded-xl bg-white border border-amber-200 px-4 py-3 text-xs font-semibold text-[#232F3E]">
          {busy ? <Loader2 className="h-4 w-4 animate-spin text-[#FF9900]" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          <span>{msg}</span>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <h2 className="text-sm font-bold text-[#232F3E] mb-3">Amazon Upload &amp; Extension Sync History ({batches.length})</h2>
        {batches.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">No Amazon files synced yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {batches.map((b) => {
              let source = "portal_upload";
              try {
                const m = b.metaJson ? JSON.parse(b.metaJson) : null;
                if (m?.source) source = m.source;
              } catch {}
              return (
                <div key={b.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#232F3E]">{b.fileName}</span>
                    <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold uppercase">{b.uploadType}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${source === "chrome_extension" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {source === "chrome_extension" ? "Chrome Extension" : "Manual Upload"}
                    </span>
                  </div>
                  <div className="text-slate-500 font-mono shrink-0">{b.rowCount} rows</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
