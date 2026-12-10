"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileSpreadsheet,
  CreditCard,
  ShoppingBag,
  Megaphone,
  TableProperties,
  UploadCloud,
  CheckCircle2,
  Trash2,
  Database,
} from "lucide-react";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { useAccount } from "@/components/AccountContext";
import { cn } from "@/lib/utils";
import {
  parseWorkbookForUpload,
  detectUploadTypeFromWorkbook,
  type UploadType,
} from "@/lib/flipkart-parser";

const UPLOAD_TYPES: {
  id: UploadType;
  title: string;
  desc: string;
  icon: React.ElementType;
}[] = [
  {
    id: "payments",
    title: "1. Payments Report",
    desc: "Sales Report + Cash Back Report",
    icon: CreditCard,
  },
  {
    id: "orders",
    title: "2. Orders Report",
    desc: "Orders sheet (39 cols) .xlsx / .csv",
    icon: ShoppingBag,
  },
  {
    id: "ads",
    title: "3. Ads (PCA / PAL)",
    desc: "Auto-reads row-3 headers",
    icon: Megaphone,
  },
  {
    id: "cost_sheet",
    title: "4. Cost Sheet",
    desc: "SKU COGS, packaging & GST %",
    icon: TableProperties,
  },
];

interface ParsedFileJob {
  id: string;
  uploadType: UploadType;
  fileName: string;
  sheetName: string;
  rowCount: number;
  headers: string[];
  parsed: ReturnType<typeof parseWorkbookForUpload>;
  status: "ready" | "importing" | "done" | "error";
  progress: number;
  errorMsg?: string;
}

interface BatchItem {
  id: string;
  fileName: string;
  uploadType: string;
  rowCount: number;
  status: string;
  uploadedAt: string;
}

const CHUNK_SIZE = 800;

export default function UploadsPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [selectedType, setSelectedType] = useState<UploadType>("payments");
  const [jobs, setJobs] = useState<ParsedFileJob[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const loadBatches = useCallback(async () => {
    if (!selectedAccountId) return;
    const res = await fetch(`/api/uploads?accountId=${selectedAccountId}`);
    if (!res.ok) return;
    const data = await res.json();
    setBatches(data.batches ?? []);
  }, [selectedAccountId]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  // Optimistic Delete: removes immediately from UI, then syncs Turso
  const handleDeleteBatch = async (id: string) => {
    const previous = batches;
    setBatches((prev) => prev.filter((b) => b.id !== id));
    const res = await fetch(`/api/uploads?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      setBatches(previous);
    }
  };

  const handleResetAllBatches = async () => {
    if (!selectedAccountId || batches.length === 0) return;
    const previous = batches;
    setBatches([]);
    setJobs([]);
    const res = await fetch(
      `/api/uploads?accountId=${selectedAccountId}&reset=true`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setBatches(previous);
    }
  };

  const detectUploadType = (fileName: string): UploadType => {
    const lower = fileName.toLowerCase();
    if (lower.includes("pca") || lower.includes("pal") || lower.includes("ads"))
      return "ads";
    if (lower.includes("order")) return "orders";
    if (lower.includes("payment") || lower.includes("sales")) return "payments";
    if (lower.includes("cost")) return "cost_sheet";
    return selectedType;
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const newJobs: ParsedFileJob[] = [];

    for (const file of Array.from(files)) {
      const buffer = await file.arrayBuffer();
      const autoType = detectUploadTypeFromWorkbook(
        buffer,
        file.name,
        detectUploadType(file.name)
      );
      setSelectedType(autoType);
      const parsed = parseWorkbookForUpload(buffer, autoType, file.name);
      const isDuplicate = batches.some((b) => b.fileName === file.name);
      const isZeroRows = parsed.rowCount === 0;
      newJobs.push({
        id: crypto.randomUUID(),
        uploadType: autoType,
        fileName: file.name,
        sheetName: parsed.sheetName,
        rowCount: parsed.rowCount,
        headers: parsed.headers,
        parsed,
        status: isZeroRows ? "error" : "ready",
        progress: 0,
        errorMsg: isZeroRows
          ? `0 data rows found in "${parsed.sheetName}". Headers: ${
              parsed.headers.slice(0, 6).join(", ") || "none"
            }`
          : isDuplicate
            ? "Duplicate file name detected in history"
            : undefined,
      });
    }

    setJobs((prev) => [...newJobs, ...prev]);
  };

  const importJobToTurso = async (job: ParsedFileJob) => {
    if (!selectedAccountId || job.rowCount === 0) return;
    const batchId = crypto.randomUUID();

    setJobs((prev) =>
      prev.map((j) =>
        j.id === job.id ? { ...j, status: "importing", progress: 5 } : j
      )
    );

    try {
      const p = job.parsed;
      let totalChunks = 1;

      if (job.uploadType === "orders" && "orders" in p && p.orders) {
        totalChunks = Math.max(1, Math.ceil(p.orders.length / CHUNK_SIZE));
        for (let i = 0; i < totalChunks; i++) {
          const chunk = p.orders.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          const res = await fetch("/api/uploads/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: selectedAccountId,
              uploadType: "orders",
              fileName: job.fileName,
              batchId,
              totalRows: p.orders.length,
              isFirstChunk: i === 0,
              orders: chunk,
            }),
          });
          if (!res.ok) throw new Error("Chunk upload failed");
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100) }
                : j
            )
          );
        }
      } else if (job.uploadType === "payments" && "settlements" in p) {
        const salesOrders = p.salesOrders ?? [];
        const settlements = p.settlements ?? [];
        const maxLen = Math.max(salesOrders.length, settlements.length);
        totalChunks = Math.max(1, Math.ceil(maxLen / CHUNK_SIZE));

        for (let i = 0; i < totalChunks; i++) {
          const res = await fetch("/api/uploads/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: selectedAccountId,
              uploadType: "payments",
              fileName: job.fileName,
              batchId,
              totalRows: settlements.length,
              isFirstChunk: i === 0,
              salesOrders: salesOrders.slice(
                i * CHUNK_SIZE,
                (i + 1) * CHUNK_SIZE
              ),
              settlements: settlements.slice(
                i * CHUNK_SIZE,
                (i + 1) * CHUNK_SIZE
              ),
            }),
          });
          if (!res.ok) throw new Error("Chunk upload failed");
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100) }
                : j
            )
          );
        }
      } else if (job.uploadType === "ads" && "ads" in p && p.ads) {
        totalChunks = Math.max(1, Math.ceil(p.ads.length / CHUNK_SIZE));
        for (let i = 0; i < totalChunks; i++) {
          const chunk = p.ads.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          const res = await fetch("/api/uploads/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: selectedAccountId,
              uploadType: "ads",
              fileName: job.fileName,
              batchId,
              totalRows: p.ads.length,
              isFirstChunk: i === 0,
              ads: chunk,
            }),
          });
          if (!res.ok) throw new Error("Chunk upload failed");
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100) }
                : j
            )
          );
        }
      } else if (job.uploadType === "cost_sheet" && "costs" in p && p.costs) {
        const res = await fetch("/api/uploads/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: selectedAccountId,
            uploadType: "cost_sheet",
            fileName: job.fileName,
            batchId,
            totalRows: p.costs.length,
            isFirstChunk: true,
            costs: p.costs,
          }),
        });
        if (!res.ok) throw new Error("Cost sheet import failed");
      }

      setJobs((prev) =>
        prev.map((j) =>
          j.id === job.id ? { ...j, status: "done", progress: 100 } : j
        )
      );
      await loadBatches();
    } catch (err) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === job.id
            ? {
                ...j,
                status: "error",
                errorMsg:
                  err instanceof Error ? err.message : "Import failed",
              }
            : j
        )
      );
    }
  };

  return (
    <div className="w-full space-y-4">
      <FadeIn>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Upload Marketplace Reports
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Account:{" "}
          <span className="font-bold text-violet-700">
            {selectedAccount?.name ?? "Select Account"}
          </span>{" "}
          • Full-width workspace for rapid 4-file ingestion.
        </p>
      </FadeIn>

      {/* Full-Width 12-Col Bento Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left 7 Cols: Type Selector + Dropzone */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {UPLOAD_TYPES.map((t) => {
              const Icon = t.icon;
              const active = selectedType === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedType(t.id)}
                  className={cn(
                    "relative text-left rounded-2xl p-4 transition-all cursor-pointer",
                    active
                      ? "glass-panel shadow-lg shadow-violet-500/15"
                      : "glass-subtle hover:bg-white/80"
                  )}
                >
                  {active && (
                    <motion.div
                      layoutId="upload-type-ring"
                      className="absolute inset-0 rounded-2xl ring-2 ring-violet-500 pointer-events-none"
                    />
                  )}
                  <div
                    className={cn(
                      "h-9 w-9 rounded-xl flex items-center justify-center mb-2.5 transition-colors",
                      active
                        ? "bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-sm"
                        : "bg-violet-100/80 text-violet-600"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="font-bold text-xs sm:text-sm text-slate-900">
                    {t.title}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {t.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <HoverCard className="p-5">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-16 px-6 cursor-pointer transition-all",
                isDragging
                  ? "border-violet-500 bg-violet-100/50 scale-[1.01]"
                  : "border-violet-300/80 bg-white/40 hover:border-violet-500 hover:bg-white/70"
              )}
            >
              <motion.div
                animate={{ y: isDragging ? -6 : 0 }}
                className="h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-500 text-white flex items-center justify-center mb-3 shadow-lg shadow-violet-500/25"
              >
                <UploadCloud className="h-7 w-7" />
              </motion.div>
              <div className="text-sm font-bold text-slate-800">
                Drag &amp; drop files here, or click to browse
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Supports multiple .xlsx, .xls, .csv files • Chunked Turso import
              </div>
              <input
                type="file"
                multiple
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
          </HoverCard>
        </div>

        {/* Right 5 Cols: Live Queue + Optimistic Turso History */}
        <div className="xl:col-span-5 space-y-4">
          <AnimatePresence>
            {jobs.map((job) => (
              <motion.div
                key={job.id}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="glass-panel rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="h-5 w-5 text-violet-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {job.fileName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {job.uploadType.toUpperCase()} • {job.sheetName} •{" "}
                        {job.rowCount.toLocaleString("en-IN")} rows
                      </div>
                    </div>
                  </div>

                  {job.status === "ready" && (
                    <button
                      onClick={() => importJobToTurso(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/20 hover:scale-[1.03] transition cursor-pointer shrink-0"
                    >
                      <Database className="h-3.5 w-3.5" />
                      Import
                    </button>
                  )}

                  {job.status === "importing" && (
                    <span className="text-xs font-bold text-violet-700 bg-violet-100 px-3 py-1.5 rounded-full shrink-0">
                      {job.progress}%
                    </span>
                  )}

                  {job.status === "done" && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-full shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}

                  {job.status === "error" && (
                    <span className="text-xs font-bold text-rose-700 bg-rose-100 px-3 py-1.5 rounded-full shrink-0">
                      {job.errorMsg || "Error"}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {job.headers.slice(0, 12).map((h, idx) => (
                    <span
                      key={`${h}-${idx}`}
                      className="text-[10px] font-mono bg-white/80 text-violet-800 border border-violet-200/80 px-2 py-0.5 rounded-md"
                    >
                      {h}
                    </span>
                  ))}
                  {job.headers.length > 12 && (
                    <span className="text-[10px] text-slate-500 px-1.5 py-0.5">
                      +{job.headers.length - 12} more
                    </span>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          <HoverCard className="overflow-hidden">
            <div className="px-4 py-3 border-b border-white/60 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Upload History (Turso)
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-violet-700 bg-violet-100/70 px-2.5 py-0.5 rounded-full">
                  {batches.length} batches
                </span>
                {batches.length > 0 && (
                  <button
                    onClick={handleResetAllBatches}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Reset All
                  </button>
                )}
              </div>
            </div>
            {batches.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No batches imported to Turso yet for this account.
              </div>
            ) : (
              <div className="divide-y divide-violet-100/60">
                <AnimatePresence>
                  {batches.map((b) => (
                    <motion.div
                      key={b.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-white/50 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {b.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="uppercase font-semibold text-violet-700">
                            {b.uploadType}
                          </span>{" "}
                          • {b.rowCount.toLocaleString("en-IN")} rows
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteBatch(b.id)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        title="Delete batch"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </HoverCard>
        </div>
      </div>
    </div>
  );
}
