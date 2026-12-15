"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { PaginationBar } from "@/components/PaginationBar";
import { useAccount } from "@/components/AccountContext";
import { parseWorkbookForUpload } from "@/lib/flipkart-parser";
import {
  autoMatchSiblings,
  detectVolumeSuggestions,
  parseExcelPasteText,
} from "@/lib/cost-shortcuts";
import { cn, formatINR } from "@/lib/utils";
import {
  Save,
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  RefreshCw,
  Upload,
  Download,
  AlertTriangle,
  Wand2,
  Copy,
  ClipboardPaste,
  Calculator,
  Sparkles,
  X,
} from "lucide-react";

interface AliasItem {
  aliasSku: string;
  canonicalSku: string;
  note: string | null;
}

interface CostItem {
  id?: string;
  sku: string;
  productName: string;
  productCost: number;
  packagingCost: number;
  freightIn?: number;
  labourCost?: number;
  otherCost?: number;
  sellingGstPct: number;
  purchaseGstPct: number;
  packagingGstPct: number;
  isCostWithGst: boolean;
  returnLossPct: number;
  rtoPackagingLoss: number;
  actualWeightGrams: number;
  validFrom?: string | null;
  validTo?: string | null;
}

const GST_RATES = [0, 0.25, 1.5, 3, 5, 12, 18, 28];

function calcTotals(item: CostItem) {
  const prodBase = item.isCostWithGst
    ? item.productCost / (1 + item.purchaseGstPct / 100)
    : item.productCost;
  const prodTax = item.isCostWithGst
    ? item.productCost - prodBase
    : item.productCost * (item.purchaseGstPct / 100);
  const pkgTax = item.packagingCost * (item.packagingGstPct / 100);
  const totalTax = prodTax + pkgTax;
  const extraCost = (item.freightIn ?? 0) + (item.labourCost ?? 0) + (item.otherCost ?? 0);
  const totalCost = prodBase + item.packagingCost + extraCost + totalTax;
  return { totalTax, totalCost };
}

export default function CostSheetPage() {
  const router = useRouter();
  const { selectedAccountId, selectedAccount, accounts } = useAccount();
  const [items, setItems] = useState<CostItem[]>([]);
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [aliasDraft, setAliasDraft] = useState({ aliasSku: "", canonicalSku: "", note: "" });
  const [extras, setExtras] = useState({ freightIn: "", labourCost: "", otherCost: "" });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState("");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyItems, setHistoryItems] = useState<CostItem[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [bulkGst, setBulkGst] = useState(18);

  // Part 1 Shortcuts State
  const [selectedSkus, setSelectedSkus] = useState<Set<string>>(new Set());
  const [bulkSelectedCost, setBulkSelectedCost] = useState("");
  const [bulkSelectedPkg, setBulkSelectedPkg] = useState("");
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySourceId, setCopySourceId] = useState("");
  const [copyOverwrite, setCopyOverwrite] = useState(false);
  const [copying, setCopying] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadAliases = useCallback(async () => {
    if (!selectedAccountId) return;
    try {
      const res = await fetch("/api/sku-aliases?accountId=" + selectedAccountId);
      if (res.ok) {
        const data = await res.json();
        setAliases(data.items ?? []);
      }
    } catch {
      // ignore alias load errors
    }
  }, [selectedAccountId]);

  const handleAddAlias = async () => {
    if (!selectedAccountId || !aliasDraft.aliasSku || !aliasDraft.canonicalSku) return;
    try {
      const res = await fetch("/api/sku-aliases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          aliasSku: aliasDraft.aliasSku,
          canonicalSku: aliasDraft.canonicalSku,
          note: aliasDraft.note || undefined,
        }),
      });
      if (res.ok) {
        setAliasDraft({ aliasSku: "", canonicalSku: "", note: "" });
        await loadAliases();
      }
    } catch {
      // ignore
    }
  };

  const handleApplyExtras = () => {
    const f = extras.freightIn.trim();
    const l = extras.labourCost.trim();
    const o = extras.otherCost.trim();
    if (!f && !l && !o) return;
    const visible = new Set(filtered.map((i) => i.sku));
    setItems((prev) =>
      prev.map((item) =>
        visible.has(item.sku)
          ? {
              ...item,
              ...(f ? { freightIn: Number(f) } : {}),
              ...(l ? { labourCost: Number(l) } : {}),
              ...(o ? { otherCost: Number(o) } : {}),
            }
          : item
      )
    );
    showToast("Landed cost extras applied to visible SKUs - click Save to Turso");
  };

  const handleDeleteAlias = async (aliasSku: string) => {
    if (!selectedAccountId) return;
    try {
      const res = await fetch("/api/sku-aliases?accountId=" + selectedAccountId + "&aliasSku=" + encodeURIComponent(aliasSku), { method: "DELETE" });
      if (res.ok) await loadAliases();
    } catch {
      // ignore
    }
  };

  const loadItems = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/cost-sheet?accountId=${selectedAccountId}`);
      if (res.ok) {
        const data = await res.json();
        const mapRow = (r: Record<string, unknown>): CostItem => ({
          id: String(r.id ?? ""),
          sku: String(r.sku ?? ""),
          productName: String(r.productName ?? ""),
          productCost: Number(r.productCost ?? 0),
          packagingCost: Number(r.packagingCost ?? 0),
          freightIn: Number(r.freightIn ?? 0),
          labourCost: Number(r.labourCost ?? 0),
          otherCost: Number(r.otherCost ?? 0),
          sellingGstPct: Number(r.sellingGstPct ?? 18),
          purchaseGstPct: Number(r.purchaseGstPct ?? 18),
          packagingGstPct: Number(r.packagingGstPct ?? 18),
          isCostWithGst: Boolean(r.isCostWithGst ?? false),
          returnLossPct: Number(r.returnLossPct ?? 0),
          rtoPackagingLoss: Number(r.rtoPackagingLoss ?? 0),
          actualWeightGrams: Number(r.actualWeightGrams ?? 500),
          validFrom: r.validFrom ? String(r.validFrom) : null,
          validTo: r.validTo ? String(r.validTo) : null,
        });
        setItems((data.items ?? []).map(mapRow));
        setHistoryItems((data.historyItems ?? data.items ?? []).map(mapRow));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  useEffect(() => {
    loadAliases();
  }, [loadAliases]);

  const handleSaveAll = async () => {
    if (!selectedAccountId || items.length === 0) return;
    setSaving(true);
    showToast("Saved to Turso!");
    try {
      await fetch("/api/cost-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selectedAccountId, items }),
      });
      await loadItems();
    } finally {
      setSaving(false);
    }
  };

  const handleSyncFromOrders = async () => {
    if (!selectedAccountId) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/cost-sheet/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selectedAccountId }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(
          data.added > 0
            ? `Synced ${data.added} new SKUs from Orders!`
            : "All Order SKUs already listed"
        );
        await loadItems();
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedAccountId) return;
    e.target.value = "";

    const buffer = await file.arrayBuffer();
    const parsed = parseWorkbookForUpload(buffer, "cost_sheet", file.name);
    if (!("costs" in parsed) || !parsed.costs || parsed.costs.length === 0) {
      showToast("No valid SKU rows found in file");
      return;
    }

    const incoming = parsed.costs;

    // 1. Optimistic UI: immediately merge parsed rows into table in 0ms!
    setItems((prev) => {
      const map = new Map(prev.map((i) => [i.sku, i]));
      for (const c of incoming) {
        const old = map.get(c.sku);
        map.set(c.sku, {
          id: old?.id,
          sku: c.sku,
          productName: c.productName ?? old?.productName ?? "",
          productCost: c.productCost,
          packagingCost: c.packagingCost,
          freightIn: c.freightIn ?? 0,
          labourCost: c.labourCost ?? 0,
          otherCost: c.otherCost ?? 0,
          sellingGstPct: c.sellingGstPct,
          purchaseGstPct: c.purchaseGstPct,
          packagingGstPct: c.packagingGstPct,
          isCostWithGst: c.isCostWithGst,
          returnLossPct: c.returnLossPct,
          rtoPackagingLoss: c.rtoPackagingLoss,
          actualWeightGrams: c.actualWeightGrams ?? old?.actualWeightGrams ?? 500,
          validFrom: c.validFrom ?? null,
          validTo: c.validTo ?? null,
        });
      }
      return Array.from(map.values()).sort((a, b) =>
        a.sku.localeCompare(b.sku)
      );
    });
    setPage(1);
    setUploadingBanner(`Syncing ${incoming.length} SKUs from ${file.name} to Turso...`);

    try {
      const res = await fetch("/api/uploads/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          uploadType: "cost_sheet",
          fileName: file.name,
          totalRows: incoming.length,
          isFirstChunk: true,
          costs: incoming,
        }),
      });
      if (!res.ok) throw new Error("Sync failed");
      showToast(`Synced ${incoming.length} SKUs!`);
      setUploadingBanner("");
      await loadItems();
    } catch {
      setUploadingBanner("");
      showToast("Turso sync failed — click Save to retry");
    }
  };

  const handleDownloadTemplate = () => {
    const rows =
      items.length > 0
        ? items.map((i) => ({
            SKU: i.sku,
            "Product Name": i.productName,
            "Product Cost": i.productCost,
            "Packaging Cost": i.packagingCost,
            "Selling GST %": i.sellingGstPct,
            "GST %": i.purchaseGstPct,
            "Packaging GST %": i.packagingGstPct,
            "Is Cost with GST?": i.isCostWithGst ? "Yes" : "No",
            "Return Loss %": i.returnLossPct,
            "RTO Packaging Loss": i.rtoPackagingLoss,
            "Actual Weight (g)": i.actualWeightGrams,
          }))
        : [
            {
              SKU: "SAMPLE-SKU-01",
              "Product Name": "Sample Product",
              "Product Cost": 350,
              "Packaging Cost": 20,
              "Selling GST %": 18,
              "GST %": 18,
              "Packaging GST %": 18,
              "Is Cost with GST?": "No",
              "Return Loss %": 0,
              "RTO Packaging Loss": 15,
              "Actual Weight (g)": 500,
            },
          ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cost Sheet");
    XLSX.writeFile(
      wb,
      `Nexton_Cost_Template_${selectedAccount?.name ?? "Flipkart"}.xlsx`
    );
  };

  const handleApplyBulkGst = () => {
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        sellingGstPct: bulkGst,
        purchaseGstPct: bulkGst,
        packagingGstPct: bulkGst,
      }))
    );
    showToast(`Applied ${bulkGst}% GST to all rows (click Save to Turso)`);
  };

  const handleAddSku = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSku.trim()) return;
    setItems((prev) => [
      {
        sku: newSku.trim(),
        productName: newName.trim(),
        productCost: 0,
        packagingCost: 0,
        sellingGstPct: 18,
        purchaseGstPct: 18,
        packagingGstPct: 18,
        isCostWithGst: false,
        returnLossPct: 0,
        rtoPackagingLoss: 0,
        actualWeightGrams: 500,
      },
      ...prev,
    ]);
    setNewSku("");
    setNewName("");
  };

  const handleDelete = async (item: CostItem) => {
    const previous = items;
    setItems((prev) => prev.filter((i) => i.sku !== item.sku));
    if (item.id) {
      const res = await fetch(`/api/cost-sheet?id=${item.id}`, {
        method: "DELETE",
      });
      if (!res.ok) setItems(previous);
    }
  };

  const handleResetAll = async () => {
    if (!selectedAccountId || items.length === 0) return;
    const previous = items;
    setItems([]);
    showToast("Cleared all Cost Sheet SKUs");
    const res = await fetch(
      `/api/cost-sheet?accountId=${selectedAccountId}&reset=true`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setItems(previous);
      showToast("Reset failed");
    }
  };

  const updateField = <K extends keyof CostItem>(
    sku: string,
    field: K,
    value: CostItem[K]
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.sku === sku ? { ...item, [field]: value } : item
      )
    );
  };

  const missingCount = items.filter((i) => i.productCost <= 0).length;
  const volumeSuggestions = useMemo(() => detectVolumeSuggestions(items), [items]);
  const otherAccounts = useMemo(
    () => accounts.filter((a) => a.id !== selectedAccountId),
    [accounts, selectedAccountId]
  );

  const handleAutoMatchSiblings = async () => {
    const { nextItems, matchedCount } = autoMatchSiblings(items);
    if (matchedCount === 0) {
      showToast("No uncosted _Shopsy / MOQ_ siblings found to match.");
      return;
    }
    setItems(nextItems);
    showToast(`Auto-matched ${matchedCount} sibling SKUs & saving...`);
    if (selectedAccountId) {
      await fetch("/api/cost-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selectedAccountId, items: nextItems }),
      });
    }
  };

  const handleCopyFromAccount = async () => {
    if (!selectedAccountId || !copySourceId) return;
    setCopying(true);
    try {
      const res = await fetch("/api/cost-sheet/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetAccountId: selectedAccountId,
          sourceAccountId: copySourceId,
          overwriteExisting: copyOverwrite,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowCopyModal(false);
        showToast(`Imported ${data.updatedCount ?? 0} SKU costs!`);
        await loadItems();
      } else {
        showToast(data.error || "Copy failed");
      }
    } finally {
      setCopying(false);
    }
  };

  const handleAcceptVolumeSuggestion = (s: (typeof volumeSuggestions)[number]) => {
    setItems((prev) =>
      prev.map((item) =>
        item.sku === s.targetSku
          ? {
              ...item,
              productCost: s.suggestedCost,
              packagingCost: s.suggestedPackaging,
              actualWeightGrams: s.suggestedWeight,
              sellingGstPct: s.sellingGstPct,
              purchaseGstPct: s.purchaseGstPct,
            }
          : item
      )
    );
    showToast(`Applied ₹${s.suggestedCost} to ${s.targetSku} (click Save to Turso)`);
  };

  const handleAcceptAllVolumeSuggestions = () => {
    if (volumeSuggestions.length === 0) return;
    const map = new Map(volumeSuggestions.map((s) => [s.targetSku, s]));
    setItems((prev) =>
      prev.map((item) => {
        const s = map.get(item.sku);
        if (!s) return item;
        return {
          ...item,
          productCost: s.suggestedCost,
          packagingCost: s.suggestedPackaging,
          actualWeightGrams: s.suggestedWeight,
          sellingGstPct: s.sellingGstPct,
          purchaseGstPct: s.purchaseGstPct,
        };
      })
    );
    showToast(`Applied ${volumeSuggestions.length} volume suggestions (click Save to Turso)`);
  };

  const applyPastedRows = (text: string) => {
    const parsed = parseExcelPasteText(text);
    if (parsed.length === 0) {
      showToast("No valid rows found. Format: SKU [Tab] Product Cost [Tab] Pkg");
      return 0;
    }
    const map = new Map(parsed.map((r) => [r.sku.toLowerCase(), r]));
    let updated = 0;
    const next = items.map((item) => {
      const m = map.get(item.sku.toLowerCase());
      if (!m) return item;
      updated += 1;
      map.delete(item.sku.toLowerCase());
      return {
        ...item,
        productCost: m.productCost,
        packagingCost: m.packagingCost ?? item.packagingCost,
        sellingGstPct: m.sellingGstPct ?? item.sellingGstPct,
        purchaseGstPct: m.purchaseGstPct ?? item.purchaseGstPct,
        actualWeightGrams: m.actualWeightGrams ?? item.actualWeightGrams,
      };
    });
    // Also add any new SKUs from paste
    for (const r of map.values()) {
      updated += 1;
      next.unshift({
        sku: r.sku,
        productName: "",
        productCost: r.productCost,
        packagingCost: r.packagingCost ?? 0,
        sellingGstPct: r.sellingGstPct ?? 18,
        purchaseGstPct: r.purchaseGstPct ?? 18,
        packagingGstPct: r.purchaseGstPct ?? 18,
        isCostWithGst: false,
        returnLossPct: 0,
        rtoPackagingLoss: 0,
        actualWeightGrams: r.actualWeightGrams ?? 500,
      });
    }
    setItems(next);
    showToast(`Pasted ${updated} SKUs from Excel! Click Save to Turso.`);
    return updated;
  };

  const toggleSelectSku = (sku: string) => {
    setSelectedSkus((prev) => {
      const next = new Set(prev);
      if (next.has(sku)) next.delete(sku);
      else next.add(sku);
      return next;
    });
  };

  const handleBulkUpdateSelected = () => {
    if (selectedSkus.size === 0) return;
    const costVal = bulkSelectedCost !== "" ? Number(bulkSelectedCost) : null;
    const pkgVal = bulkSelectedPkg !== "" ? Number(bulkSelectedPkg) : null;
    setItems((prev) =>
      prev.map((item) =>
        selectedSkus.has(item.sku)
          ? {
              ...item,
              productCost: costVal !== null && !Number.isNaN(costVal) ? costVal : item.productCost,
              packagingCost: pkgVal !== null && !Number.isNaN(pkgVal) ? pkgVal : item.packagingCost,
            }
          : item
      )
    );
    showToast(`Updated ${selectedSkus.size} selected SKUs (click Save to Turso)`);
    setBulkSelectedCost("");
    setBulkSelectedPkg("");
  };
  const filtered = useMemo(() => {
    const source = showHistory ? historyItems : items;
    return source.filter((i) => {
      const matchesSearch =
        i.sku.toLowerCase().includes(query.toLowerCase()) ||
        i.productName.toLowerCase().includes(query.toLowerCase());
      if (!matchesSearch) return false;
      return missingOnly ? i.productCost <= 0 : true;
    });
  }, [items, historyItems, showHistory, query, missingOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  return (
    <div className="w-full space-y-4">
      <FadeIn className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              SKU Cost Sheet &amp; Weight Master
            </h1>
            {missingCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full">
                <AlertTriangle className="h-3 w-3" />
                {missingCount} SKUs missing cost
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Account:{" "}
            <span className="font-bold text-violet-700">
              {selectedAccount?.name ?? "selected account"}
            </span>{" "}
            • {items.length} total SKUs • Auto-populated from your uploaded Orders &amp; Payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleAutoMatchSiblings}
            disabled={items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-100/80 hover:bg-violet-200/80 px-3 py-2 text-xs font-bold text-violet-800 transition cursor-pointer disabled:opacity-40"
            title="Copy costs from base SKUs to _Shopsy & MOQ_ siblings"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Auto-Match Siblings
          </button>

          <button
            onClick={() => {
              if (!copySourceId && otherAccounts.length > 0) {
                setCopySourceId(otherAccounts[0].id);
              }
              setShowCopyModal(true);
            }}
            disabled={otherAccounts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-white transition cursor-pointer disabled:opacity-40"
            title="Import matching SKU costs from another store account"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy from Account
          </button>

          <button
            onClick={() => setShowPasteModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3 py-2 text-xs font-bold text-slate-700 hover:bg-white transition cursor-pointer"
            title="Paste rows directly from Excel / Google Sheets"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-violet-600" />
            Paste Excel
          </button>

          <button
            onClick={handleSyncFromOrders}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3.5 py-2 text-xs font-bold text-violet-800 hover:bg-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
            />
            Sync SKUs
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-white transition cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-violet-600" />
            Upload Excel/CSV
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleDirectUpload}
            />
          </label>

          <button
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-white transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-violet-600" />
            Export / Template
          </button>

          <button
            onClick={handleResetAll}
            disabled={items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl glass-panel px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset All
          </button>

          <button
            onClick={handleSaveAll}
            disabled={saving || items.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/25 hover:scale-[1.02] transition cursor-pointer disabled:opacity-50"
          >
            {toast ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {toast}
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save to Turso
              </>
            )}
          </button>
        </div>
      </FadeIn>

      {/* Live Optimistic Sync Banner */}
      {uploadingBanner && (
        <div className="glass-panel rounded-2xl px-4 py-3 flex items-center gap-3 border-l-4 border-l-violet-600 text-xs font-bold text-violet-800">
          <RefreshCw className="h-4 w-4 animate-spin text-violet-600 shrink-0" />
          <span>{uploadingBanner}</span>
        </div>
      )}

      {/* SKU Aliases */}
      <div className="glass-panel rounded-2xl px-4 py-3 space-y-2 text-xs">
        <div className="font-extrabold text-slate-900">SKU Aliases</div>
        <p className="text-slate-500">Map look-alike SKUs from reports to canonical cost-sheet SKUs.</p>
        <div className="flex flex-wrap gap-2">
          <input
            value={aliasDraft.aliasSku}
            onChange={(e) => setAliasDraft({ ...aliasDraft, aliasSku: e.target.value })}
            placeholder="Alias SKU"
            className="rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <input
            value={aliasDraft.canonicalSku}
            onChange={(e) => setAliasDraft({ ...aliasDraft, canonicalSku: e.target.value })}
            placeholder="Canonical SKU"
            className="rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <input
            value={aliasDraft.note}
            onChange={(e) => setAliasDraft({ ...aliasDraft, note: e.target.value })}
            placeholder="Note (optional)"
            className="rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <button onClick={handleAddAlias} className="rounded-xl bg-violet-600 text-white px-2 py-1 text-xs font-bold">
            Add
          </button>
          <button onClick={() => loadAliases()} className="rounded-xl bg-white border border-slate-200 px-2 py-1 text-xs font-bold">
            Refresh
          </button>
        </div>
        {aliases.length > 0 && (
          <ul className="space-y-1 text-[11px]">
            {aliases.map((a: AliasItem) => (
              <li key={a.aliasSku} className="flex items-center justify-between gap-2">
                <span className="truncate"><span className="font-bold">{a.aliasSku}</span> -&gt; {a.canonicalSku}</span>
                <button onClick={() => handleDeleteAlias(a.aliasSku)} className="text-rose-600 font-bold">x</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Landed cost extras (freight / labour / other) */}
      <div className="glass-panel rounded-2xl px-4 py-3 space-y-2 text-xs">
        <div className="font-extrabold text-slate-900">Landed Cost Extras (optional)</div>
        <p className="text-slate-500">Add freight-in, labour or other cost per unit for the visible SKUs (used in COGS). Leave blank to keep existing values.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={extras.freightIn}
            onChange={(e) => setExtras({ ...extras, freightIn: e.target.value })}
            placeholder="Freight in"
            className="w-24 rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <input
            value={extras.labourCost}
            onChange={(e) => setExtras({ ...extras, labourCost: e.target.value })}
            placeholder="Labour"
            className="w-24 rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <input
            value={extras.otherCost}
            onChange={(e) => setExtras({ ...extras, otherCost: e.target.value })}
            placeholder="Other"
            className="w-24 rounded-xl border border-slate-200 px-2 py-1 text-xs"
          />
          <button
            onClick={handleApplyExtras}
            className="rounded-xl bg-violet-600 text-white px-2.5 py-1 text-xs font-bold hover:bg-violet-700"
          >
            Apply to visible
          </button>
        </div>
      </div>

      {/* Part 1 #3: Pack-Size / Volume Auto-Estimator Suggestions */}
      {volumeSuggestions.length > 0 && (
        <HoverCard className="p-4 border-l-4 border-l-violet-600 bg-violet-50/50 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-600" />
              <span className="text-xs font-extrabold text-slate-900">
                Smart Volume / Pack-Size Suggestions ({volumeSuggestions.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Estimated automatically from your costed base SKUs
              </span>
            </div>
            <button
              onClick={handleAcceptAllVolumeSuggestions}
              className="rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3 py-1 text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer"
            >
              Accept All ({volumeSuggestions.length})
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {volumeSuggestions.slice(0, 6).map((s) => (
              <div
                key={s.targetSku}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/85 border border-violet-100 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-slate-900 truncate">
                    {s.targetSku}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    From {s.baseSku} ({s.baseLabel} → {s.targetLabel}) •{" "}
                    <strong className="text-emerald-700">₹{s.suggestedCost}</strong>
                  </div>
                </div>
                <button
                  onClick={() => handleAcceptVolumeSuggestion(s)}
                  className="shrink-0 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                >
                  Accept
                </button>
              </div>
            ))}
          </div>
        </HoverCard>
      )}

      {/* Add SKU + Missing Filter + Bulk GST */}
      <HoverCard className="p-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <form
            onSubmit={handleAddSku}
            className="flex flex-wrap items-center gap-2.5 flex-1"
          >
            <input
              value={newSku}
              onChange={(e) => setNewSku(e.target.value)}
              placeholder="New SKU (e.g. SIG-5W30-5L)"
              className="rounded-xl glass-subtle px-3.5 py-2 text-sm outline-none focus:border-violet-400"
            />
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Product Name (optional)"
              className="flex-1 min-w-[180px] rounded-xl glass-subtle px-3.5 py-2 text-sm outline-none focus:border-violet-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-100/80 hover:bg-violet-200/80 px-4 py-2 text-xs font-bold text-violet-800 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add SKU
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMissingOnly((v) => !v)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                missingOnly
                  ? "bg-amber-500 text-white"
                  : "glass-subtle text-amber-800"
              )}
            >
              {missingOnly
                ? `Showing Missing Only (${missingCount})`
                : `Missing Cost Only (${missingCount})`}
            </button>

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                showHistory
                  ? "bg-violet-600 text-white"
                  : "glass-subtle text-violet-800"
              )}
            >
              {showHistory
                ? `Price History (${historyItems.length})`
                : `Show Price History (${historyItems.length})`}
            </button>

            <span className="text-xs font-semibold text-slate-600 ml-2">
              Bulk GST:
            </span>
            <select
              value={bulkGst}
              onChange={(e) => setBulkGst(Number(e.target.value))}
              className="rounded-xl glass-subtle px-2.5 py-1.5 text-xs font-bold outline-none"
            >
              {GST_RATES.map((g) => (
                <option key={g} value={g}>
                  {g}%
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApplyBulkGst}
              className="rounded-xl glass-subtle px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-white cursor-pointer"
            >
              Apply All
            </button>
          </div>
        </div>
      </HoverCard>

      <HoverCard className="p-4 overflow-hidden">
        <div
          onPaste={(e) => {
            const tag = (e.target as HTMLElement)?.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA") return;
            const text = e.clipboardData?.getData("text");
            if (text && text.includes("\t")) {
              e.preventDefault();
              applyPastedRows(text);
            }
          }}
        >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="relative max-w-sm flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search SKU or product... (or Ctrl+V from Excel)"
              className="w-full rounded-xl glass-subtle pl-9 pr-3 py-2 text-sm outline-none focus:border-violet-400"
            />
          </div>

          {selectedSkus.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-violet-100/80 border border-violet-200 px-3 py-1.5 text-xs">
              <span className="font-extrabold text-violet-900">
                {selectedSkus.size} selected:
              </span>
              <input
                type="number"
                value={bulkSelectedCost}
                onChange={(e) => setBulkSelectedCost(e.target.value)}
                placeholder="Cost ₹"
                className="w-20 rounded-lg bg-white px-2 py-1 text-xs font-bold outline-none"
              />
              <input
                type="number"
                value={bulkSelectedPkg}
                onChange={(e) => setBulkSelectedPkg(e.target.value)}
                placeholder="Pkg ₹"
                className="w-20 rounded-lg bg-white px-2 py-1 text-xs font-bold outline-none"
              />
              <button
                type="button"
                onClick={handleBulkUpdateSelected}
                className="rounded-lg bg-violet-600 text-white px-2.5 py-1 font-bold hover:bg-violet-700 cursor-pointer"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setSelectedSkus(new Set())}
                className="text-slate-500 hover:text-slate-900 font-bold px-1 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Loading SKUs from Turso...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No matching SKUs. Upload Orders/Payments or click{" "}
            <strong>Sync SKUs</strong> above!
          </div>
        ) : (
          <>
          <div className="overflow-auto max-h-[60vh]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 bg-violet-100/95 backdrop-blur-md border-b border-white/70 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-2 py-3 w-8 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all visible SKUs"
                      checked={
                        pagedItems.length > 0 &&
                        pagedItems.every((i) => selectedSkus.has(i.sku))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedSkus((prev) => {
                            const next = new Set(prev);
                            pagedItems.forEach((i) => next.add(i.sku));
                            return next;
                          });
                        } else {
                          setSelectedSkus((prev) => {
                            const next = new Set(prev);
                            pagedItems.forEach((i) => next.delete(i.sku));
                            return next;
                          });
                        }
                      }}
                      className="rounded accent-violet-600 cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3">SKU</th>
                  <th className="px-2 py-3">Product Name</th>
                  <th className="px-2 py-3">Selling GST</th>
                  <th className="px-2 py-3">Product Cost (₹)</th>
                  <th className="px-2 py-3">Pkg Cost (₹)</th>
                  <th className="px-2 py-3">Purchase GST</th>
                  <th className="px-2 py-3">With GST?</th>
                  <th className="px-2 py-3">Weight (g)</th>
                  <th className="px-2 py-3 text-right">Total Tax</th>
                  <th className="px-2 py-3 text-right">Total Cost</th>
                  <th className="px-2 py-3 text-center">Sim / Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/60">
                {pagedItems.map((item, idx) => {
                  const { totalTax, totalCost } = calcTotals(item);
                  const isMissing = item.productCost <= 0;
                  return (
                    <tr
                      key={item.id || `${item.sku}-${idx}`}
                      className={cn(
                        "hover:bg-white/60 transition-colors",
                        isMissing && "bg-amber-50/35",
                        selectedSkus.has(item.sku) && "bg-violet-50/70"
                      )}
                    >
                        <td className="px-2 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={selectedSkus.has(item.sku)}
                            onChange={() => toggleSelectSku(item.sku)}
                            className="rounded accent-violet-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            value={item.productName}
                            onChange={(e) =>
                              updateField(item.sku, "productName", e.target.value)
                            }
                            placeholder="Product name"
                            className="w-36 rounded-lg glass-subtle px-2 py-1 text-xs outline-none focus:border-violet-400"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <select
                            value={item.sellingGstPct}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "sellingGstPct",
                                Number(e.target.value)
                              )
                            }
                            className="rounded-lg glass-subtle px-2 py-1 text-xs font-semibold outline-none"
                          >
                            {GST_RATES.map((g) => (
                              <option key={g} value={g}>
                                {g}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            value={item.productCost}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "productCost",
                                Number(e.target.value)
                              )
                            }
                            className={cn(
                              "w-20 rounded-lg glass-subtle px-2 py-1 text-xs font-bold outline-none focus:border-violet-400",
                              isMissing && "border-amber-400 bg-amber-50/70"
                            )}
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            value={item.packagingCost}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "packagingCost",
                                Number(e.target.value)
                              )
                            }
                            className="w-16 rounded-lg glass-subtle px-2 py-1 text-xs outline-none focus:border-violet-400"
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <select
                            value={item.purchaseGstPct}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "purchaseGstPct",
                                Number(e.target.value)
                              )
                            }
                            className="rounded-lg glass-subtle px-2 py-1 text-xs font-semibold outline-none"
                          >
                            {GST_RATES.map((g) => (
                              <option key={g} value={g}>
                                {g}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2.5">
                          <select
                            value={item.isCostWithGst ? "yes" : "no"}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "isCostWithGst",
                                e.target.value === "yes"
                              )
                            }
                            className="rounded-lg glass-subtle px-2 py-1 text-xs outline-none"
                          >
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </select>
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            type="number"
                            value={item.actualWeightGrams}
                            onChange={(e) =>
                              updateField(
                                item.sku,
                                "actualWeightGrams",
                                Number(e.target.value)
                              )
                            }
                            className="w-20 rounded-lg glass-subtle px-2 py-1 text-xs outline-none focus:border-violet-400"
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right font-semibold text-slate-600 whitespace-nowrap">
                          {formatINR(totalTax, 2)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-extrabold text-violet-700 whitespace-nowrap">
                          {formatINR(totalCost, 2)}
                        </td>
                        <td className="px-2 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() =>
                                router.push(
                                  `/simulator?sku=${encodeURIComponent(item.sku)}&cost=${item.productCost}&pkg=${item.packagingCost}`
                                )
                              }
                              title="Send SKU to 3D Price Simulator"
                              className="p-1 rounded-lg text-violet-600 hover:bg-violet-100 transition cursor-pointer"
                            >
                              <Calculator className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(item)}
                              title="Delete SKU"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </>
        )}
        </div>
      </HoverCard>

      {/* Part 1 #2: Cross-Account Cost Copy Modal */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel bg-white/95 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Copy Costs from Another Account
              </h3>
              <button
                onClick={() => setShowCopyModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Automatically imports matching SKUs &amp; siblings from another
              account into <strong>{selectedAccount?.name}</strong>.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Source Account
                </label>
                <select
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  className="w-full rounded-xl glass-subtle px-3 py-2 text-xs font-bold outline-none"
                >
                  {otherAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.marketplace})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={copyOverwrite}
                  onChange={(e) => setCopyOverwrite(e.target.checked)}
                  className="rounded accent-violet-600"
                />
                Overwrite SKUs that already have a cost
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowCopyModal(false)}
                className="rounded-xl glass-subtle px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCopyFromAccount}
                disabled={copying || !copySourceId}
                className="rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {copying ? "Importing..." : "Import Matching Costs"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Part 1 #4: Paste from Excel Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel bg-white/95 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Paste Rows from Excel / Google Sheets
              </h3>
              <button
                onClick={() => setShowPasteModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Copy columns directly from Excel:{" "}
              <code>SKU [Tab] Product Cost [Tab] Pkg Cost [Tab] Sell GST% [Tab] Purchase GST% [Tab] Weight(g)</code>
            </p>
            <textarea
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"WIPER-BLADE-PRO\t145\t20\t18\t18\t280\nSIG-5W30-5L\t620\t35\t18\t18\t480"}
              className="w-full rounded-xl glass-subtle p-3 text-xs font-mono outline-none focus:border-violet-400"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowPasteModal(false)}
                className="rounded-xl glass-subtle px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const count = applyPastedRows(pasteText);
                  if (count > 0) {
                    setPasteText("");
                    setShowPasteModal(false);
                  }
                }}
                className="rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
              >
                Apply Pasted Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
