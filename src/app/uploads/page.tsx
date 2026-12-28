"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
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
  Loader2,
} from "lucide-react";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { useAccount } from "@/components/AccountContext";
import { cn } from "@/lib/utils";
import {
  parseWorkbookForUpload,
  detectUploadTypeFromWorkbook,
  inferReportMeta,
  type UploadType,
} from "@/lib/flipkart-parser";

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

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
  {
    id: "ad_orders",
    title: "5. PLA Order Ads",
    desc: "Campaign Order Report (Opt.)",
    icon: Megaphone,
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
  status: "ready" | "importing" | "done" | "error" | "duplicate";
  progress: number;
  errorMsg?: string;
  fileHash: string;
  meta: Record<string, unknown>;
  importStats?: { inserted: number; updated: number; skippedDuplicate: number; conflicts: number; warnings: string[] };
}

interface BatchItem {
  id: string;
  fileName: string;
  uploadType: string;
  rowCount: number;
  status: string;
  uploadedAt: string;
  metaJson?: string | null;
}

interface CoverageSummary {
  orderMonths: { month: string; count: number }[];
  settlementMonths: { month: string; count: number }[];
  adMonths: { month: string; count: number }[];
  officialPnlMonths: string[];
  totalCostSkus: number;
  costedSkus: number;
  adjustmentRows: number;
  ordersWithState: number;
  adOrderRows?: number;
}

const CHUNK_SIZE = 800;

async function postChunkWithRetry(payload: Record<string, unknown>, retries = 2) {
  let lastErr = "Chunk upload failed";
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch("/api/uploads/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) return res;
      const errData = await res.json().catch(() => ({}));
      lastErr = errData.error || `HTTP ${res.status}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "Network error";
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw new Error(lastErr);
}

export default function UploadsPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [selectedType, setSelectedType] = useState<UploadType>("payments");
  const [jobs, setJobs] = useState<ParsedFileJob[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [coverage, setCoverage] = useState<CoverageSummary | null>(null);
  const [parseProgressText, setParseProgressText] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [refreshingReports, setRefreshingReports] = useState(false);
  const [extReports, setExtReports] = useState<Array<{
    id: string;
    fileName: string;
    uploadType: string;
    fileSizeBytes: number;
    status: string;
    mimeType: string | null;
    submittedByLabel: string;
    submittedAt: string;
  }>>([]);
  const [selectedExtIds, setSelectedExtIds] = useState<string[]>([]);
  const [loadingExtReports, setLoadingExtReports] = useState(false);

  const loadExtReports = useCallback(async () => {
    if (!selectedAccountId) return;
    try {
      const res = await fetch(`/api/seller-hub-sync/reports?accountId=${encodeURIComponent(selectedAccountId)}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      const approved = (d.history || []).filter((r: { status: string }) => r.status === "approved");
      const pending = d.pending || [];
      setExtReports([...approved, ...pending]);
      setSelectedExtIds([]);
    } catch {
      // Non-blocking
    }
  }, [selectedAccountId]);

  const handleLoadExtReportsIntoQueue = async () => {
    if (!selectedAccountId || selectedExtIds.length === 0) return;
    setLoadingExtReports(true);
    try {
      const dt = new DataTransfer();
      for (const id of selectedExtIds) {
        const meta = extReports.find((r) => r.id === id);
        if (!meta) continue;
        setParseProgressText(`Fetching "${meta.fileName}" from Extension Hub…`);
        const res = await fetch(
          `/api/seller-hub-sync/reports?accountId=${encodeURIComponent(selectedAccountId)}&downloadId=${encodeURIComponent(id)}`
        );
        if (!res.ok) continue;
        const blob = await res.blob();
        const file = new File([blob], meta.fileName, {
          type: meta.mimeType || blob.type || "application/octet-stream",
        });
        dt.items.add(file);
      }
      if (dt.files.length > 0) {
        await handleFiles(dt.files);
      }
      setSelectedExtIds([]);
    } finally {
      setLoadingExtReports(false);
    }
  };

  const loadBatches = useCallback(async () => {
    if (!selectedAccountId) return;
    const res = await fetch(`/api/uploads?accountId=${selectedAccountId}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setBatches(data.batches ?? []);
    setCoverage(data.coverage ?? null);
  }, [selectedAccountId]);

  useEffect(() => {
    loadBatches();
    loadExtReports();
  }, [loadBatches, loadExtReports]);

  // Optimistic Delete: removes immediately from UI, then syncs Turso
  const handleDeleteBatch = async (id: string) => {
    const previous = batches;
    setBatches((prev) => prev.filter((b) => b.id !== id));
    const res = await fetch(`/api/uploads?id=${id}&accountId=${selectedAccountId}`, { method: "DELETE" });
    if (!res.ok) {
      setBatches(previous);
    } else {
      await loadBatches().catch(() => {});
    }
  };

  const handleResetAllBatches = async () => {
    if (!selectedAccountId || batches.length === 0) return;
    const previous = batches;
    const prevCoverage = coverage;
    importingIdsRef.current.clear();
    setIsImportingAll(false);
    setBatches([]);
    setCoverage(null);
    setJobs([]);
    const res = await fetch(
      `/api/uploads?accountId=${selectedAccountId}&reset=true`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setBatches(previous);
      setCoverage(prevCoverage);
      await loadBatches().catch(() => {});
    } else {
      await loadBatches().catch(() => {});
    }
  };

  const detectUploadType = (fileName: string): UploadType => {
    const lower = fileName.toLowerCase();
    if (lower.includes("campaign_order") || lower.includes("campaign order") || lower.includes("ad_order"))
      return "ad_orders";
    if (lower.includes("pca") || lower.includes("pal") || lower.includes("ads"))
      return "ads";
    if (lower.includes("order")) return "orders";
    if (lower.includes("payment") || lower.includes("sales")) return "payments";
    if (lower.includes("cost")) return "cost_sheet";
    return selectedType;
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const fileArr = Array.from(files);
    setParsingFilesCount(fileArr.length);
    const newJobs: ParsedFileJob[] = [];
    try {
      for (let idx = 0; idx < fileArr.length; idx++) {
        const file = fileArr[idx];
        setParseProgressText(`Parsing ${idx + 1}/${fileArr.length}: ${file.name}`);
        // Yield briefly to UI thread so dropzone progress renders smoothly across large batches
        await new Promise((r) => setTimeout(r, 0));
        const buffer = await file.arrayBuffer();
        const fileHash = await sha256Hex(buffer);
        const autoType = detectUploadTypeFromWorkbook(
          buffer,
          file.name,
          detectUploadType(file.name)
        );
        setSelectedType(autoType);
        const parsed = parseWorkbookForUpload(buffer, autoType, file.name);
        const isDuplicateName = batches.some((b) => b.fileName === file.name);
        const isZeroRows = parsed.rowCount === 0;
        const inferred = inferReportMeta({ ...(parsed as any), uploadType: autoType });
        const meta: Record<string, unknown> = {
          detectedType: autoType,
          sheetName: parsed.sheetName,
          headerRowIndex: (parsed as any).headerRowIndex,
          rowCount: parsed.rowCount,
          headerCount: parsed.headers.length,
          ...inferred,
        };
        newJobs.push({
          id: crypto.randomUUID(),
          uploadType: autoType,
          fileName: file.name,
          sheetName: parsed.sheetName,
          rowCount: parsed.rowCount,
          headers: parsed.headers,
          parsed,
          fileHash,
          meta,
          status: isZeroRows ? "error" : "ready",
          progress: 0,
          errorMsg: isZeroRows
            ? `0 data rows found in "${parsed.sheetName}". Check report format/headers.`
            : isDuplicateName
              ? "Same file name seen before (content hash will be checked on import)."
              : undefined,
        });
      }

      setJobs((prev) => [...newJobs, ...prev]);
    } finally {
      setParsingFilesCount(0);
      setParseProgressText("");
    }
  };

  const importJobToTurso = async (job: ParsedFileJob) => {
    if (!selectedAccountId || job.rowCount === 0) return;
    if (job.status === "done" || job.status === "duplicate") return;
    if (importingIdsRef.current.has(job.id)) return; // hard guard against double-click/re-entry
    importingIdsRef.current.add(job.id);
    const batchId = crypto.randomUUID();
    // Optimistic: show batch in history immediately while importing
    const optimisticBatch: BatchItem = {
      id: batchId,
      fileName: job.fileName,
      uploadType: job.uploadType,
      rowCount: job.rowCount,
      status: "importing",
      uploadedAt: new Date().toISOString(),
      metaJson: JSON.stringify({ fileMeta: job.meta }),
    };
    setBatches((prev) => [optimisticBatch, ...prev.filter((b)=>b.id!==batchId)]);

    setJobs((prev) =>
      prev.map((j) =>
        j.id === job.id ? { ...j, status: "importing", progress: 2, errorMsg: undefined } : j
      )
    );

    try {
      const p = job.parsed;
      let totalChunks = 1;

      if (job.uploadType === "orders" && "orders" in p && p.orders) {
        totalChunks = Math.max(1, Math.ceil(p.orders.length / CHUNK_SIZE));
        for (let i = 0; i < totalChunks; i++) {
          const chunk = p.orders.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          const res = await postChunkWithRetry({
            accountId: selectedAccountId,
            uploadType: "orders",
            fileName: job.fileName,
            batchId,
            totalRows: p.orders.length,
            isFirstChunk: i === 0,
            fileHash: job.fileHash,
            meta: job.meta,
            orders: chunk,
          });
          const payload = await res.json().catch(() => ({}));
          if (payload.duplicate) {
            setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "duplicate" } : b)));
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      status: "duplicate",
                      progress: 100,
                      errorMsg: payload.message || "Duplicate file content skipped",
                      importStats: payload.stats,
                    }
                  : j
              )
            );
            await loadBatches();
            return;
          }
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100), importStats: payload.stats || j.importStats }
                : j
            )
          );
        }
      } else if (job.uploadType === "payments" && "settlements" in p) {
        const salesOrders = p.salesOrders ?? [];
        const settlements = p.settlements ?? [];
        const accountAdjustments = (p as { accountAdjustments?: unknown[] }).accountAdjustments ?? [];
        const maxLen = Math.max(salesOrders.length, settlements.length, accountAdjustments.length);
        totalChunks = Math.max(1, Math.ceil(maxLen / CHUNK_SIZE));

        for (let i = 0; i < totalChunks; i++) {
          const res = await postChunkWithRetry({
            accountId: selectedAccountId,
            uploadType: "payments",
            fileName: job.fileName,
            batchId,
            totalRows: settlements.length,
            isFirstChunk: i === 0,
            fileHash: job.fileHash,
            meta: job.meta,
            salesOrders: salesOrders.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
            settlements: settlements.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
            accountAdjustments: accountAdjustments.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          });
          const payload = await res.json().catch(() => ({}));
          if (payload.duplicate) {
            setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "duplicate" } : b)));
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      status: "duplicate",
                      progress: 100,
                      errorMsg: payload.message || "Duplicate file content skipped",
                      importStats: payload.stats,
                    }
                  : j
              )
            );
            await loadBatches();
            return;
          }
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100), importStats: payload.stats || j.importStats }
                : j
            )
          );
        }
      } else if (job.uploadType === "ads" && "ads" in p && p.ads) {
        totalChunks = Math.max(1, Math.ceil(p.ads.length / CHUNK_SIZE));
        for (let i = 0; i < totalChunks; i++) {
          const chunk = p.ads.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          const res = await postChunkWithRetry({
            accountId: selectedAccountId,
            uploadType: "ads",
            fileName: job.fileName,
            batchId,
            totalRows: p.ads.length,
            isFirstChunk: i === 0,
            fileHash: job.fileHash,
            meta: job.meta,
            ads: chunk,
          });
          const payload = await res.json().catch(() => ({}));
          if (payload.duplicate) {
            setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "duplicate" } : b)));
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      status: "duplicate",
                      progress: 100,
                      errorMsg: payload.message || "Duplicate file content skipped",
                      importStats: payload.stats,
                    }
                  : j
              )
            );
            await loadBatches();
            return;
          }
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100), importStats: payload.stats || j.importStats }
                : j
            )
          );
        }
      } else if (job.uploadType === "ad_orders" && "adOrders" in p && p.adOrders) {
        totalChunks = Math.max(1, Math.ceil(p.adOrders.length / CHUNK_SIZE));
        for (let i = 0; i < totalChunks; i++) {
          const chunk = p.adOrders.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          const res = await postChunkWithRetry({
            accountId: selectedAccountId,
            uploadType: "ad_orders",
            fileName: job.fileName,
            batchId,
            totalRows: p.adOrders.length,
            isFirstChunk: i === 0,
            fileHash: job.fileHash,
            meta: job.meta,
            adOrders: chunk,
          });
          const payload = await res.json().catch(() => ({}));
          if (payload.duplicate) {
            setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "duplicate" } : b)));
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      status: "duplicate",
                      progress: 100,
                      errorMsg: payload.message || "Duplicate file content skipped",
                      importStats: payload.stats,
                    }
                  : j
              )
            );
            await loadBatches();
            return;
          }
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? { ...j, progress: Math.round(((i + 1) / totalChunks) * 100), importStats: payload.stats || j.importStats }
                : j
            )
          );
        }
      } else if (job.uploadType === "cost_sheet" && "costs" in p && p.costs) {
        const res = await postChunkWithRetry({
          accountId: selectedAccountId,
          uploadType: "cost_sheet",
          fileName: job.fileName,
          batchId,
          totalRows: p.costs.length,
          isFirstChunk: true,
          fileHash: job.fileHash,
          meta: job.meta,
          costs: p.costs,
        });
        const payload = await res.json().catch(() => ({}));
        if (payload.duplicate) {
          setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, status: "duplicate" } : b)));
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? {
                    ...j,
                    status: "duplicate",
                    progress: 100,
                    errorMsg: payload.message || "Duplicate file content skipped",
                    importStats: payload.stats,
                  }
                : j
            )
          );
          await loadBatches();
          return;
        }
        setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: 100, importStats: payload.stats || j.importStats } : j)));
      }

      setBatches((prev)=>prev.map((b)=> b.id===batchId ? { ...b, status: "imported", rowCount: job.rowCount } : b));
      setJobs((prev) =>
        prev.map((j) =>
          j.id === job.id ? { ...j, status: "done", progress: 100 } : j
        )
      );
      setRefreshingReports(true);
      await loadBatches();
      setTimeout(()=> setRefreshingReports(false), 1200);
    } catch (err) {
      setBatches((prev)=>prev.map((b)=> b.id===batchId ? { ...b, status: "failed" } : b));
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
      await loadBatches().catch(()=>{});
    } finally {
      importingIdsRef.current.delete(job.id);
    }
  };

  const importSummary = useMemo(() => {
    const total = jobs.length;
    const done = jobs.filter(j=>j.status==='done' || j.status==='duplicate').length;
    const importing = jobs.filter(j=>j.status==='importing').length;
    const failed = jobs.filter(j=>j.status==='error').length;
    const ready = jobs.filter(j=>j.status==='ready').length;
    const overallProgress = total === 0 ? 0 : Math.round(jobs.reduce((a,j)=>a + (j.status==='done'||j.status==='duplicate'?100:j.progress||0),0) / total);
    return { total, done, importing, failed, ready, overallProgress };
  }, [jobs]);

  const [isImportingAll, setIsImportingAll] = useState(false);
  const [parsingFilesCount, setParsingFilesCount] = useState(0);
  const importJobToTursoRef = useRef(importJobToTurso);
  importJobToTursoRef.current = importJobToTurso;
  const importingIdsRef = useRef<Set<string>>(new Set());
  const jobsRef = useRef<ParsedFileJob[]>([]);
  jobsRef.current = jobs;

  const runWithConcurrency = async <T,>(items: T[], limit: number, fn: (item: T) => Promise<void>) => {
    const queue = [...items];
    const workers = Array.from({ length: Math.max(1, Math.min(limit, queue.length)) }, async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) return;
        await fn(item);
      }
    });
    await Promise.allSettled(workers);
  };

  const importAllReady = async () => {
    if (isImportingAll) return;
    setIsImportingAll(true);
    try {
      // Deterministic import order ensures Orders rows exist before Payments & Ads enrich/link them
      const tierOrder: UploadType[] = ["orders", "payments", "ads", "ad_orders", "cost_sheet"];
      for (const tier of tierOrder) {
        const tierQueue = jobsRef.current.filter(
          (j) => j.uploadType === tier && j.status === "ready" && !importingIdsRef.current.has(j.id)
        );
        if (tierQueue.length > 0) {
          await runWithConcurrency(tierQueue, 4, async (job) => {
            await importJobToTursoRef.current(job);
          });
        }
      }
    } finally {
      setIsImportingAll(false);
      const leftover = jobsRef.current.some(
        (j) => j.status === "ready" && !importingIdsRef.current.has(j.id)
      );
      if (leftover) setTimeout(() => { void importAllReadyRef.current(); }, 50);
    }
  };
  const importAllReadyRef = useRef(importAllReady);
  importAllReadyRef.current = importAllReady;

  // Phase 3: smart overlap warnings based on uploaded batch metadata
  const smartWarnings = useMemo(() => {
    const warns: string[] = [];
    const metas = batches.map((b) => {
      let meta: any = null;
      try { meta = b.metaJson ? JSON.parse(b.metaJson) : null; } catch {}
      const fm = meta?.fileMeta || meta || {};
      return { b, fm, months: (fm.months || []) as string[], granularity: String(fm.granularity||'') };
    });
    // ads overlap: same month covered by different granularities
    const ads = metas.filter(m=>m.b.uploadType==='ads');
    const byMonth = new Map<string, Set<string>>();
    for (const a of ads) for (const mo of a.months) { const set = byMonth.get(mo) ?? new Set(); if(a.granularity) set.add(a.granularity); byMonth.set(mo,set); }
    for (const [mo, set] of byMonth.entries()) {
      if (set.size > 1) warns.push(`Ads overlap risk for ${mo}: multiple granularities uploaded (${Array.from(set).join(', ')}). Keep ONE granularity per period (prefer sku_date) to avoid double-count.`);
    }
    // duplicate period coverage warning (same type+same month uploaded multiple times - maybe legit chunks, but warn)
    const typeMonthCount = new Map<string, number>();
    for (const m of metas) for (const mo of m.months) { const k=`${m.b.uploadType}|${mo}`; typeMonthCount.set(k,(typeMonthCount.get(k)||0)+1); }
    for (const [k,c] of typeMonthCount.entries()) { if(c>2){ const [t,mo]=k.split('|'); warns.push(`${t} has ${c} files covering ${mo}. Ensure they are different periods/chunks (not duplicate exports) - duplicates are auto-skipped by content hash.`); } }
    // payments missing settlement rows
    for (const m of metas.filter(x=>x.b.uploadType==='payments')) {
      if ((m.fm.settlementRowCount ?? 0) === 0 && (m.fm.salesRowCount ?? 0) > 0) warns.push(`"${m.b.fileName}" has sales rows but no settlement rows - bank settlement/profit will be missing for it. Upload the detailed settlement report.`);
      if ((m.fm.settlementRowCount ?? 0) > 0 && (m.fm.salesRowCount ?? 0) === 0) warns.push(`"${m.b.fileName}" has settlement rows but no sales rows - that's OK (settlement is money truth), but upload Orders/Sales report for order status/SKU mapping if missing.`);
    }
    // cost sheet freshness
    const hasCost = metas.some(m=>m.b.uploadType==='cost_sheet');
    const hasOrders = metas.some(m=>m.b.uploadType==='orders' || m.b.uploadType==='payments');
    if (hasOrders && !hasCost) warns.push('No cost sheet uploaded. Net Profit will show as "missing cost" (not verified). Upload your SKU cost sheet.');
    return warns.slice(0,8);
  }, [batches]);

  const extReportStatus = useMemo(() => {
    const uploadedNames = new Set(batches.map((b) => b.fileName.trim().toLowerCase()));
    const jobByName = new Map<string, ParsedFileJob["status"]>();
    for (const j of jobs) {
      jobByName.set(j.fileName.trim().toLowerCase(), j.status);
    }
    const map = new Map<string, "uploaded" | "queued" | "pending">();
    let uploadedCount = 0;
    let queuedCount = 0;
    for (const r of extReports) {
      const k = r.fileName.trim().toLowerCase();
      const jStatus = jobByName.get(k);
      if (uploadedNames.has(k) || jStatus === "done" || jStatus === "duplicate") {
        map.set(r.id, "uploaded");
        uploadedCount++;
      } else if (jStatus === "ready" || jStatus === "importing") {
        map.set(r.id, "queued");
        queuedCount++;
      } else {
        map.set(r.id, "pending");
      }
    }
    const remainingCount = extReports.length - uploadedCount - queuedCount;
    return { map, uploadedCount, queuedCount, remainingCount };
  }, [extReports, batches, jobs]);

  return (
    <div className="w-full space-y-4">
      <FadeIn className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Upload Marketplace Reports
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Account: <span className="font-bold text-violet-700">{selectedAccount?.name ?? "Select Account"}</span> - Upload Orders/Payments/Ads/Cost Sheet. Cost sheet uses our template headers (SKU, Product Name, Product Cost, Packaging Cost, GST/weight/return-loss).
          </p>
        </div>
        {importSummary.total > 0 && (
          <div className="glass-panel rounded-2xl px-4 py-3 min-w-[290px] w-full xl:w-auto">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>Upload progress</span>
              <span>{importSummary.done}/{importSummary.total} files | {importSummary.overallProgress}%</span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500">
              {importSummary.importing > 0
                ? `Importing ${importSummary.importing} file(s) now ? ${importSummary.ready} queued (all will import automatically).`
                : (importSummary.ready > 0 ? `${importSummary.ready} file(s) ready to import.` : "")}
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-200/80 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-all duration-300" style={{ width: `${importSummary.overallProgress}%` }} />
            </div>
            <div className="mt-1.5 text-[10px] text-slate-500">
              {importSummary.failed > 0 ? "Some files failed - check errors. " : (importSummary.ready === 0 && importSummary.importing === 0 ? "All files processed. " : "")}
              {refreshingReports ? "Generating/refreshing reports..." : ""}
            </div>
            {importSummary.ready > 0 && (
              <button onClick={importAllReady} disabled={isImportingAll} className="mt-2 w-full rounded-xl bg-violet-600 text-white text-xs font-bold py-2 hover:bg-violet-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                {isImportingAll ? ("Importing... (" + importSummary.ready + " queued)") : ("Import all ready (" + importSummary.ready + ")")}
              </button>
            )}
          </div>
        )}
      </FadeIn>

      {/* Direct Picker: Load Reports Sent from Flipkart Extension */}
      {extReports.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 border border-violet-200/80 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-violet-900 flex flex-wrap items-center gap-2">
                <span>Reports From Flipkart Extension ({extReports.length})</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                  {extReportStatus.uploadedCount} Uploaded
                </span>
                {extReportStatus.queuedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700">
                    {extReportStatus.queuedCount} In Queue
                  </span>
                )}
                {extReportStatus.remainingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                    {extReportStatus.remainingCount} Not Uploaded
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Select any files sent by your manager&apos;s extension to load them directly into the upload queue below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {extReportStatus.remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedExtIds(
                      extReports
                        .filter((r) => extReportStatus.map.get(r.id) === "pending")
                        .map((r) => r.id)
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer"
                >
                  Select Remaining ({extReportStatus.remainingCount})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setSelectedExtIds(
                    selectedExtIds.length === extReports.length ? [] : extReports.map((r) => r.id)
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
              >
                {selectedExtIds.length === extReports.length ? "Clear All" : "Select All"}
              </button>
              <button
                type="button"
                onClick={handleLoadExtReportsIntoQueue}
                disabled={selectedExtIds.length === 0 || loadingExtReports}
                className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {loadingExtReports ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
                {loadingExtReports ? "Loading…" : `Load Selected (${selectedExtIds.length})`}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
            {extReports.map((r) => {
              const checked = selectedExtIds.includes(r.id);
              const uploadState = extReportStatus.map.get(r.id) || "pending";
              const isUploaded = uploadState === "uploaded";
              const isQueued = uploadState === "queued";
              return (
                <label
                  key={r.id}
                  className={cn(
                    "flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition text-xs",
                    checked
                      ? "bg-violet-50 border-violet-400"
                      : isUploaded
                      ? "bg-emerald-50/70 border-emerald-200 opacity-85"
                      : isQueued
                      ? "bg-sky-50/70 border-sky-200"
                      : "bg-white/80 border-slate-200 hover:border-violet-300"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedExtIds((prev) =>
                        e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                      )
                    }
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="font-bold text-slate-900 truncate" title={r.fileName}>
                        {r.fileName}
                      </div>
                      {isUploaded ? (
                        <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-100 text-emerald-700">
                          <CheckCircle2 className="h-2.5 w-2.5" /> Uploaded
                        </span>
                      ) : isQueued ? (
                        <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-sky-100 text-sky-700">
                          In Queue
                        </span>
                      ) : (
                        <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-100 text-amber-800">
                          Not Uploaded
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span>{Math.round((r.fileSizeBytes || 0) / 1024)} KB</span>
                      <span>•</span>
                      <span className={cn("font-bold uppercase", r.status === "approved" ? "text-emerald-700" : "text-amber-700")}>
                        {r.status}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {smartWarnings.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 border-l-4 border-l-amber-500 bg-amber-50/50">
          <div className="text-xs font-extrabold text-amber-900 mb-1.5">Smart import warnings (accuracy protection)</div>
          <ul className="text-[11px] text-slate-700 list-disc pl-4 space-y-1">
            {smartWarnings.map((w: string, i: number)=>(<li key={i}>{w}</li>))}
          </ul>
        </div>
      )}

      {/* Monthly Coverage Checklist */}
      {coverage && (coverage.orderMonths.length > 0 || coverage.settlementMonths.length > 0 || coverage.adMonths.length > 0) && (() => {
        const orderMap = new Map(coverage.orderMonths.map((x) => [x.month, x.count]));
        const settleMap = new Map(coverage.settlementMonths.map((x) => [x.month, x.count]));
        const adMap = new Map(coverage.adMonths.map((x) => [x.month, x.count]));
        const offSet = new Set(coverage.officialPnlMonths);
        const allMo = Array.from(new Set([...orderMap.keys(), ...settleMap.keys(), ...adMap.keys(), ...offSet])).sort((a, b) => b.localeCompare(a)).slice(0, 8);
        return (
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-slate-900">Monthly Data Coverage Matrix (Turso Live)</div>
                <div className="text-[11px] text-slate-500">
                  Cost Sheet: <span className={coverage.costedSkus > 0 ? "font-bold text-emerald-700" : "font-bold text-rose-600"}>{coverage.costedSkus}/{coverage.totalCostSkus} SKUs costed</span>
                  {" • "}Passbook Ads/Fines rows: <span className="font-bold text-indigo-700">{coverage.adjustmentRows.toLocaleString("en-IN")}</span>
                  {" • "}Buyer State rows: <span className={coverage.ordersWithState > 0 ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>{coverage.ordersWithState > 0 ? coverage.ordersWithState.toLocaleString("en-IN") : "0 (upload Tax Sales Report to enable State RTO)"}</span>
                  {" • "}PLA Order Ads: <span className={(coverage.adOrderRows ?? 0) > 0 ? "font-bold text-emerald-700" : "font-bold text-slate-500"}>{(coverage.adOrderRows ?? 0) > 0 ? `${coverage.adOrderRows!.toLocaleString("en-IN")} rows` : "Optional (Campaign Order CSV)"}</span>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-violet-100 text-violet-800 px-2.5 py-1 rounded-full">
                Ordered Auto-Import: Orders → Payments → Ads
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-violet-50/80 text-slate-600 font-bold uppercase">
                  <tr>
                    <th className="px-3 py-2">Month</th>
                    <th className="px-3 py-2 text-center">Orders Rows</th>
                    <th className="px-3 py-2 text-center">Settled Rows</th>
                    <th className="px-3 py-2 text-center">Ads Rows</th>
                    <th className="px-3 py-2 text-center">Official P&amp;L (.xlsx)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100/60">
                  {allMo.map((mo) => (
                    <tr key={mo} className="hover:bg-white/60">
                      <td className="px-3 py-1.5 font-bold text-slate-900">{mo}</td>
                      <td className="px-3 py-1.5 text-center font-semibold">{orderMap.get(mo) ? <span className="text-emerald-700">✓ {orderMap.get(mo)!.toLocaleString("en-IN")}</span> : <span className="text-slate-400">—</span>}</td>
                      <td className="px-3 py-1.5 text-center font-semibold">{settleMap.get(mo) ? <span className="text-emerald-700">✓ {settleMap.get(mo)!.toLocaleString("en-IN")}</span> : <span className="text-amber-600">Pending</span>}</td>
                      <td className="px-3 py-1.5 text-center font-semibold">{adMap.get(mo) ? <span className="text-emerald-700">✓ {adMap.get(mo)!.toLocaleString("en-IN")}</span> : <span className="text-slate-400">—</span>}</td>
                      <td className="px-3 py-1.5 text-center font-semibold">{offSet.has(mo) ? <span className="text-violet-700 font-bold">✓ Uploaded</span> : <span className="text-slate-400">Optional</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Full-Width 12-Col Bento Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left 7 Cols: Type Selector + Dropzone */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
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
                Supports multiple .xlsx, .xls, .csv files â€¢ Chunked Turso import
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
          {parsingFilesCount > 0 && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/90 px-4 py-3 text-xs font-semibold text-violet-800 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-violet-600 shrink-0" />
              <span>
                {parseProgressText || `Reading & parsing ${parsingFilesCount} selected file${parsingFilesCount > 1 ? "s" : ""}... Preparing rows for Turso import.`}
              </span>
            </div>
          )}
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
                        {job.uploadType.toUpperCase()} - {job.sheetName} - {job.rowCount.toLocaleString("en-IN")} rows
                      </div>
                      {Array.isArray(job.meta?.months) && (job.meta.months as string[]).length > 0 && (
                        <div className="text-[10px] text-violet-700 mt-0.5">
                          Period: {(job.meta.months as string[]).slice(0,4).join(", ")}{(job.meta.months as string[]).length>4 ? (" +" + String((job.meta.months as string[]).length-4)) : ""} | {String(job.meta.granularity||"")}
                        </div>
                      )}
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
                      Importing {job.progress}%
                    </span>
                  )}

                  {job.status === "done" && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-full shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}

                  {job.status === "error" && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold text-rose-700 bg-rose-100 px-3 py-1.5 rounded-full max-w-[180px] truncate" title={job.errorMsg}>
                        {job.errorMsg || "Error"}
                      </span>
                      {job.rowCount > 0 && (
                        <button
                          onClick={() => importJobToTurso(job)}
                          className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                  {job.status === "duplicate" && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 px-3 py-1.5 rounded-full shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Duplicate skipped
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
                {(job.importStats || job.errorMsg) && (job.status === "done" || job.status === "duplicate" || job.status === "error") && (
                  <div className="text-[11px] text-slate-600 bg-white/60 border border-violet-100 rounded-lg px-2.5 py-2 space-y-1">
                    {job.importStats && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <span><strong className="text-emerald-700">{job.importStats.inserted}</strong> inserted</span>
                        <span><strong className="text-blue-700">{job.importStats.updated}</strong> updated</span>
                        <span><strong className="text-amber-700">{job.importStats.skippedDuplicate}</strong> duplicates skipped</span>
                        {job.importStats.conflicts > 0 && <span><strong className="text-rose-700">{job.importStats.conflicts}</strong> conflicts</span>}
                      </div>
                    )}
                    {job.errorMsg && <div className="text-slate-500">{job.errorMsg}</div>}
                    {job.importStats?.warnings?.length ? (
                      <ul className="list-disc pl-4 text-amber-800 space-y-0.5">
                        {job.importStats.warnings.slice(0,4).map((w,i)=>(<li key={i}>{w}</li>))}
                      </ul>
                    ) : null}
                  </div>
                )}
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
                          â€¢ {b.rowCount.toLocaleString("en-IN")} rows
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
