"use client";

import { useEffect, useState, useCallback } from "react";
import * as XLSX from "xlsx";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Puzzle,
  KeyRound,
  CheckCircle2,
  XCircle,
  Clock,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  Download,
  RefreshCw,
  Trash2,
  Eye,
  EyeOff,
  Plus,
  Loader2,
  Code2,
} from "lucide-react";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { useAccount, formatMonthLabel } from "@/components/AccountContext";
import { formatINR, cn } from "@/lib/utils";

interface SyncKey {
  id: string;
  accountId: string;
  label: string;
  tokenPrefix: string;
  scope: "read_and_submit" | "read_only";
  hideCostSheet: boolean;
  portalDataApproved?: boolean;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface DiffSummary {
  nextonNetSales: number;
  nextonBankCash: number;
  nextonActualEarnings: number;
  deltaNetSales: number;
  deltaBankSettlement: number;
  deltaEarnings: number;
  flagged: boolean;
}

interface SubmissionRow {
  id: string;
  accountId: string;
  submittedByLabel: string;
  periodMonth: string;
  status: "pending" | "approved" | "rejected" | "superseded";
  sourceType: string;
  grossUnits: number;
  grossSales: number;
  returnsUnits: number;
  returnsAndCancellations: number;
  estimatedNetSales: number;
  shopsyBuyerFees: number;
  sellerFundedDiscount: number;
  netUnits: number;
  netSales: number;
  feesAndCosts: number;
  marketplaceFees: Record<string, number> | null;
  serviceFees: Record<string, number> | null;
  taxes: number;
  rewardsAndSpf: number;
  bankSettlement: number;
  bankSettlementBadge: number | null;
  inputTaxCredits: number;
  netEarnings: number;
  rawJson: string | null;
  diff: DiffSummary | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
}

interface Totals {
  monthsCount: number;
  grossUnits: number;
  grossSales: number;
  returnsUnits: number;
  returnsAndCancellations: number;
  estimatedNetSales: number;
  shopsyBuyerFees: number;
  sellerFundedDiscount: number;
  netUnits: number;
  netSales: number;
  feesAndCosts: number;
  taxes: number;
  rewardsAndSpf: number;
  bankSettlement: number;
  inputTaxCredits: number;
  netEarnings: number;
}

export default function SellerHubSyncPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [activeTab, setActiveTab] = useState<"review" | "approved" | "keys">("review");
  const [loading, setLoading] = useState(false);

  const [pending, setPending] = useState<SubmissionRow[]>([]);
  const [approved, setApproved] = useState<SubmissionRow[]>([]);
  const [history, setHistory] = useState<SubmissionRow[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [keys, setKeys] = useState<SyncKey[]>([]);
  const [pendingReports, setPendingReports] = useState<Array<{
    id: string;
    fileName: string;
    uploadType: string;
    fileSizeBytes: number;
    rowCount: number;
    dateFrom: string | null;
    dateTo: string | null;
    skuMatchPct: number | null;
    identityStatus: string;
    submittedByLabel: string;
    submittedAt: string;
  }>>([]);
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);
  const [reportNote, setReportNote] = useState("");
  const [binding, setBinding] = useState<{
    sellerId: string | null;
    sellerName: string | null;
    gstin: string | null;
    boundAt: string;
  } | null>(null);
  const [bindForm, setBindForm] = useState({ sellerName: "", sellerId: "", gstin: "" });
  const [savingBinding, setSavingBinding] = useState(false);

  // Review state
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedRawId, setExpandedRawId] = useState<string | null>(null);

  // Key creation state
  const [newLabel, setNewLabel] = useState("Flipkart Manager");
  const [newScope, setNewScope] = useState<"read_and_submit" | "read_only">("read_and_submit");
  const [newHideCost, setNewHideCost] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [portalOrigin, setPortalOrigin] = useState("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPortalOrigin(window.location.origin);
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoading(true);
    try {
      const [subRes, keyRes, repRes, bindRes] = await Promise.all([
        fetch(`/api/seller-hub-sync/submissions?accountId=${encodeURIComponent(selectedAccountId)}`),
        fetch(`/api/seller-hub-sync/keys?accountId=${encodeURIComponent(selectedAccountId)}`),
        fetch(`/api/seller-hub-sync/reports?accountId=${encodeURIComponent(selectedAccountId)}`),
        fetch(`/api/seller-hub-sync/bindings?accountId=${encodeURIComponent(selectedAccountId)}`),
      ]);
      if (subRes.ok) {
        const d = await subRes.json();
        setPending(d.pending || []);
        setApproved(d.approved || []);
        setHistory(d.history || []);
        setTotals(d.totals || null);
      }
      if (keyRes.ok) {
        const k = await keyRes.json();
        setKeys(k.keys || []);
      }
      if (repRes.ok) {
        const r = await repRes.json();
        setPendingReports(r.pending || []);
        setSelectedReportIds([]);
      }
      if (bindRes.ok) {
        const b = await bindRes.json();
        setBinding(b.binding || null);
        if (b.binding) {
          setBindForm({
            sellerName: b.binding.sellerName || "",
            sellerId: b.binding.sellerId || "",
            gstin: b.binding.gstin || "",
          });
        } else {
          setBindForm({ sellerName: "", sellerId: "", gstin: "" });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const copyText = (text: string, field: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || creatingKey) return;
    const labelToUse = newLabel.trim() || "Account Manager";
    const dupActive = keys.find(
      (k) => !k.revokedAt && k.label.trim().toLowerCase() === labelToUse.toLowerCase()
    );
    if (dupActive) {
      const ok = window.confirm(
        `An active key named "${dupActive.label}" already exists.\n\nCreate another key anyway? (Tip: use a different label or revoke the old one first.)`
      );
      if (!ok) return;
    }
    setCreatingKey(true);
    setFreshToken(null);
    try {
      const res = await fetch("/api/seller-hub-sync/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          label: labelToUse,
          scope: newScope,
          hideCostSheet: newHideCost,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setFreshToken(d.token);
        setNewLabel("Flipkart Manager");
        await loadAll();
      }
    } finally {
      setCreatingKey(false);
    }
  };

  const handleKeyAction = async (
    id: string,
    action: "revoke" | "toggle_cost" | "set_scope" | "toggle_portal_approval",
    extra?: { hideCostSheet?: boolean; portalDataApproved?: boolean; scope?: "read_and_submit" | "read_only" }
  ) => {
    if (!selectedAccountId) return;
    if (action === "revoke") {
      setKeys((prev) => prev.filter((k) => k.id !== id));
    }
    setBusyId(id);
    try {
      await fetch("/api/seller-hub-sync/keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, accountId: selectedAccountId, action, ...extra }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleReview = async (id: string, action: "approve" | "reject") => {
    if (!selectedAccountId) return;
    setBusyId(id);
    try {
      await fetch("/api/seller-hub-sync/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          accountId: selectedAccountId,
          action,
          reviewNote: rejectNotes[id] || undefined,
        }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAll = async () => {
    if (!selectedAccountId || pending.length === 0) return;
    setBusyId("all");
    try {
      await fetch("/api/seller-hub-sync/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          action: "approve_all_pending",
        }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSub = async (id: string) => {
    if (!selectedAccountId) return;
    setBusyId(id);
    try {
      await fetch(
        `/api/seller-hub-sync/submissions?id=${encodeURIComponent(id)}&accountId=${encodeURIComponent(selectedAccountId)}`,
        { method: "DELETE" }
      );
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkReports = async (action: "approve" | "reject") => {
    if (!selectedAccountId || selectedReportIds.length === 0) return;
    setBusyId("reports");
    try {
      await fetch("/api/seller-hub-sync/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          ids: selectedReportIds,
          action,
          reviewNote: reportNote.trim() || undefined,
        }),
      });
      setReportNote("");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId) return;
    setSavingBinding(true);
    try {
      await fetch("/api/seller-hub-sync/bindings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          sellerName: bindForm.sellerName,
          sellerId: bindForm.sellerId,
          gstin: bindForm.gstin,
        }),
      });
      await loadAll();
    } finally {
      setSavingBinding(false);
    }
  };

  const handleUnbind = async () => {
    if (!selectedAccountId) return;
    setSavingBinding(true);
    try {
      await fetch(`/api/seller-hub-sync/bindings?accountId=${encodeURIComponent(selectedAccountId)}`, {
        method: "DELETE",
      });
      await loadAll();
    } finally {
      setSavingBinding(false);
    }
  };

  const handleExportApproved = () => {
    if (approved.length === 0) return;
    const rows = approved.map((r) => ({
      Month: r.periodMonth,
      "Gross Units": r.grossUnits,
      "Gross Sales": r.grossSales,
      "Returns Units": r.returnsUnits,
      "Returns & Cancellations": r.returnsAndCancellations,
      "Estimated Net Sales": r.estimatedNetSales,
      "Shopsy Buyer Fees": r.shopsyBuyerFees,
      "Seller-Funded Discount": r.sellerFundedDiscount,
      "Net Units": r.netUnits,
      "Net Sales": r.netSales,
      "Fees & Costs": r.feesAndCosts,
      Taxes: r.taxes,
      "Rewards & SPF": r.rewardsAndSpf,
      "Bank Settlement": r.bankSettlement,
      "Input Tax Credits": r.inputTaxCredits,
      "Net Earnings": r.netEarnings,
      "Submitted By": r.submittedByLabel,
      Source: r.sourceType,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SellerHub_Earnings");
    XLSX.writeFile(
      wb,
      `SellerHub_Earnings_${selectedAccount?.name || "Account"}.xlsx`
    );
  };

  const activeKeysCount = keys.filter((k) => !k.revokedAt).length;
  const chartData = [...approved]
    .sort((a, b) => a.periodMonth.localeCompare(b.periodMonth))
    .map((r) => ({
      month: formatMonthLabel(r.periodMonth),
      netSales: Math.round(r.netSales),
      bankSettlement: Math.round(r.bankSettlement),
      netEarnings: Math.round(r.netEarnings),
    }));

  if (!selectedAccountId) {
    return (
      <div className="p-8 glass-card rounded-3xl text-center">
        <Puzzle className="h-10 w-10 text-violet-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Select a Flipkart Account</h2>
        <p className="text-sm text-slate-500 mt-1">
          Choose an account from the top bar to manage extension sync keys and review Seller Hub earnings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <FadeIn>
        <div className="glass-card rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border border-violet-200/70">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-9 w-9 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/25">
                <Puzzle className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Seller Hub Sync &amp; Extension Review
                </h1>
                <p className="text-xs text-slate-500">
                  Account: <strong className="text-violet-700">{selectedAccount?.name}</strong> • Share a Sync Key with your Flipkart manager to review SKU/Ads P&amp;L and submit Earnings Summary data.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
              {pending.length} Pending Review
            </span>
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {approved.length} Approved Months
            </span>
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-violet-100 text-violet-800 border border-violet-200">
              {activeKeysCount} Active Keys
            </span>
            <button
              onClick={loadAll}
              disabled={loading}
              className="p-2 rounded-xl bg-white/80 hover:bg-violet-50 border border-violet-200 text-violet-700 transition cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>
      </FadeIn>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "review", label: `Review Queue (${pending.length})`, icon: Clock },
          { id: "approved", label: `Approved Summary (${approved.length})`, icon: CheckCircle2 },
          { id: "keys", label: `Manager Sync Keys (${activeKeysCount})`, icon: KeyRound },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer",
                active
                  ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/25"
                  : "glass-card text-slate-600 hover:text-violet-700 hover:bg-violet-50/60"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: REVIEW QUEUE */}
      {activeTab === "review" && (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="flex items-center justify-between glass-subtle rounded-2xl px-4 py-3">
              <div className="text-xs font-semibold text-slate-600">
                {pending.length} captured month(s) waiting for your approval. Approving replaces any older snapshot for that same month.
              </div>
              <button
                onClick={handleApproveAll}
                disabled={busyId === "all"}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {busyId === "all" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Approve All Pending
              </button>
            </div>
          )}

          {pending.length === 0 ? (
            <div className="glass-card rounded-3xl p-10 text-center">
              <ShieldCheck className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
              <h3 className="font-bold text-slate-800">All caught up!</h3>
              <p className="text-sm text-slate-500 mt-1">
                No pending Earnings Summary submissions from your Flipkart Extension right now.
              </p>
              <button
                onClick={() => setActiveTab("keys")}
                className="mt-4 px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
              >
                Generate / Share Manager Key
              </button>
            </div>
          ) : (
            pending.map((row) => (
              <HoverCard key={row.id} className="glass-card rounded-3xl p-5 border border-violet-200/70 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-extrabold text-slate-900">
                        {formatMonthLabel(row.periodMonth)}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 uppercase">
                        Pending
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                        {row.sourceType === "api_capture" ? "API JSON Capture" : row.sourceType === "dom_capture" ? "DOM Capture" : "Manual"}
                      </span>
                      {row.diff?.flagged && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Delta Alert
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submitted by <strong>{row.submittedByLabel}</strong> • {new Date(row.submittedAt).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setExpandedRawId(expandedRawId === row.id ? null : row.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Code2 className="h-3.5 w-3.5" /> Raw JSON
                    </button>
                    <button
                      onClick={() => handleReview(row.id, "approve")}
                      disabled={busyId === row.id}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {busyId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Accept
                    </button>
                    <button
                      onClick={() => handleReview(row.id, "reject")}
                      disabled={busyId === row.id}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>

                {/* Comparison Grid */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
                  {[
                    { label: "Gross Sales", val: row.grossSales, sub: `${row.grossUnits} units` },
                    { label: "Returns & Canc.", val: row.returnsAndCancellations, sub: `${row.returnsUnits} units`, neg: true },
                    {
                      label: "Net Sales",
                      val: row.netSales,
                      sub: row.diff ? `Δ vs Nexton: ${formatINR(row.diff.deltaNetSales)}` : `${row.netUnits} units`,
                    },
                    {
                      label: "Bank Settlement",
                      val: row.bankSettlement,
                      sub: row.diff ? `Δ vs Nexton: ${formatINR(row.diff.deltaBankSettlement)}` : undefined,
                      highlight: true,
                    },
                    {
                      label: "Net Earnings",
                      val: row.netEarnings,
                      sub: row.diff ? `Δ vs Nexton: ${formatINR(row.diff.deltaEarnings)}` : `ITC: ${formatINR(row.inputTaxCredits)}`,
                    },
                  ].map((c) => (
                    <div
                      key={c.label}
                      className={cn(
                        "rounded-2xl p-3 border",
                        c.highlight ? "bg-violet-50/90 border-violet-200" : "bg-white/80 border-slate-200/80"
                      )}
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-500">{c.label}</div>
                      <div className={cn("text-sm font-extrabold mt-0.5", c.neg ? "text-rose-600" : "text-slate-900")}>
                        {formatINR(c.val)}
                      </div>
                      {c.sub && <div className="text-[10px] text-slate-500 mt-0.5 truncate">{c.sub}</div>}
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    placeholder="Optional admin note (shown to manager if rejected)..."
                    value={rejectNotes[row.id] || ""}
                    onChange={(e) => setRejectNotes((prev) => ({ ...prev, [row.id]: e.target.value }))}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white/90 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                  />
                </div>

                {expandedRawId === row.id && (
                  <pre className="p-3 rounded-2xl bg-slate-950 text-emerald-300 text-[10px] overflow-x-auto max-h-64">
                    {row.rawJson ? JSON.stringify(JSON.parse(row.rawJson), null, 2) : "No raw JSON"}
                  </pre>
                )}
              </HoverCard>
            ))
          )}

          {/* Pending Official Reports (Auto-captured by Extension) */}
          <div className="glass-card rounded-3xl p-5 border border-violet-200/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Pending Official Reports ({pendingReports.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Reports auto-captured from Seller Hub by your manager&apos;s extension. Select which files to accept or reject.
                </p>
              </div>
              {pendingReports.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleBulkReports("approve")}
                    disabled={selectedReportIds.length === 0 || busyId === "reports"}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    Accept Selected ({selectedReportIds.length})
                  </button>
                  <button
                    onClick={() => handleBulkReports("reject")}
                    disabled={selectedReportIds.length === 0 || busyId === "reports"}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    Reject Selected
                  </button>
                </div>
              )}
            </div>

            {pendingReports.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                No pending official report files submitted yet.
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="Optional review note for selected reports..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white/90 text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[760px]">
                    <thead>
                      <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <th className="py-2 pr-2 w-8">
                          <input
                            type="checkbox"
                            checked={selectedReportIds.length === pendingReports.length}
                            onChange={(e) =>
                              setSelectedReportIds(e.target.checked ? pendingReports.map((r) => r.id) : [])
                            }
                          />
                        </th>
                        <th className="py-2 pr-3">File Name</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Rows / Size</th>
                        <th className="py-2 pr-3">Identity / SKU Match</th>
                        <th className="py-2 pr-3">Submitted By</th>
                        <th className="py-2 text-right">Download</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingReports.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100 hover:bg-violet-50/40">
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedReportIds.includes(r.id)}
                              onChange={(e) =>
                                setSelectedReportIds((prev) =>
                                  e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                                )
                              }
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-slate-900">{r.fileName}</td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 uppercase">
                              {r.uploadType}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {r.rowCount > 0 ? `${r.rowCount} rows` : `${Math.round(r.fileSizeBytes / 1024)} KB`}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold",
                                r.identityStatus === "matched"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : r.identityStatus === "mismatch"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-800"
                              )}
                            >
                              {r.identityStatus}
                              {r.skuMatchPct !== null ? ` • ${r.skuMatchPct}% SKU` : ""}
                            </span>
                          </td>
                        <td className="py-2.5 pr-3 text-slate-500">{r.submittedByLabel}</td>
                          <td className="py-2.5 text-right">
                            <a
                              href={`/api/seller-hub-sync/reports?accountId=${encodeURIComponent(selectedAccountId)}&downloadId=${encodeURIComponent(r.id)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                            >
                              <Download className="h-3 w-3" /> File
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Review History */}
          {history.length > 0 && (
            <div className="glass-card rounded-3xl p-4 mt-4">
              <h3 className="text-sm font-bold text-slate-800 mb-3">Recent Review History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3">Month</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Net Sales</th>
                      <th className="py-2 pr-3 text-right">Bank Settlement</th>
                      <th className="py-2 pr-3">Note</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.slice(0, 15).map((h) => (
                      <tr key={h.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-semibold">{formatMonthLabel(h.periodMonth)}</td>
                        <td className="py-2 pr-3">
                          <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold uppercase", h.status === "rejected" ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-600")}>
                            {h.status}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right">{formatINR(h.netSales)}</td>
                        <td className="py-2 pr-3 text-right">{formatINR(h.bankSettlement)}</td>
                        <td className="py-2 pr-3 text-slate-500">{h.reviewNote || "—"}</td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => handleDeleteSub(h.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete history row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPROVED SUMMARY */}
      {activeTab === "approved" && (
        <div className="space-y-4">
          {totals && approved.length > 0 && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {[
                  { label: "Months Synced", value: String(totals.monthsCount), raw: true },
                  { label: "Gross Sales", value: formatINR(totals.grossSales) },
                  { label: "Net Sales", value: formatINR(totals.netSales) },
                  { label: "Fees & Costs", value: formatINR(totals.feesAndCosts), neg: true },
                  { label: "Bank Settlement", value: formatINR(totals.bankSettlement), accent: true },
                  { label: "Net Earnings", value: formatINR(totals.netEarnings), pos: true },
                ].map((k) => (
                  <div
                    key={k.label}
                    className={cn(
                      "rounded-2xl p-4 border",
                      k.accent ? "bg-violet-600 text-white border-violet-600 shadow-lg shadow-violet-500/20" : "glass-card border-white/70"
                    )}
                  >
                    <div className={cn("text-[10px] font-bold uppercase", k.accent ? "text-violet-100" : "text-slate-500")}>
                      {k.label}
                    </div>
                    <div className={cn("text-lg font-extrabold mt-1", !k.accent && k.neg && "text-rose-600", !k.accent && k.pos && "text-emerald-700")}>
                      {k.value}
                    </div>
                  </div>
                ))}
              </div>

              {chartData.length > 0 && (
                <div className="glass-card rounded-3xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Month-Wise Approved Earnings Trend (Seller Hub)
                    </h3>
                    <button
                      onClick={handleExportApproved}
                      className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Export Excel
                    </button>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
                        <Bar dataKey="netSales" name="Net Sales" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="bankSettlement" name="Bank Settlement" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="netEarnings" name="Net Earnings" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="glass-card rounded-3xl p-5 overflow-x-auto">
                <h3 className="text-sm font-extrabold text-slate-900 mb-3">Month-by-Month Earnings Summary</h3>
                <table className="w-full text-xs min-w-[920px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3">Month</th>
                      <th className="py-2 pr-3 text-right">Gross Sales</th>
                      <th className="py-2 pr-3 text-right">Returns</th>
                      <th className="py-2 pr-3 text-right">Net Sales</th>
                      <th className="py-2 pr-3 text-right">Fees &amp; Costs</th>
                      <th className="py-2 pr-3 text-right">Taxes</th>
                      <th className="py-2 pr-3 text-right">Rewards/SPF</th>
                      <th className="py-2 pr-3 text-right">Bank Settlement</th>
                      <th className="py-2 pr-3 text-right">ITC</th>
                      <th className="py-2 pr-3 text-right">Net Earnings</th>
                      <th className="py-2 text-right">Units</th>
                    </tr>
                  </thead>
                  <tbody>
                    {approved.map((r) => (
                      <tr key={r.id} className="border-b border-slate-100 hover:bg-violet-50/40">
                        <td className="py-2.5 pr-3 font-bold text-slate-900">{formatMonthLabel(r.periodMonth)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatINR(r.grossSales)}</td>
                        <td className="py-2.5 pr-3 text-right text-rose-600">{formatINR(r.returnsAndCancellations)}</td>
                        <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(r.netSales)}</td>
                        <td className="py-2.5 pr-3 text-right text-rose-600">{formatINR(r.feesAndCosts)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatINR(r.taxes)}</td>
                        <td className="py-2.5 pr-3 text-right text-emerald-700">{formatINR(r.rewardsAndSpf)}</td>
                        <td className="py-2.5 pr-3 text-right font-bold text-violet-700">{formatINR(r.bankSettlement)}</td>
                        <td className="py-2.5 pr-3 text-right text-emerald-700">{formatINR(r.inputTaxCredits)}</td>
                        <td className="py-2.5 pr-3 text-right font-extrabold text-emerald-700">{formatINR(r.netEarnings)}</td>
                        <td className="py-2.5 text-right text-slate-500">{r.netUnits}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-violet-50 font-extrabold text-slate-900">
                      <td className="py-2.5 pr-3 rounded-l-xl">OVERALL TOTAL</td>
                      <td className="py-2.5 pr-3 text-right">{formatINR(totals.grossSales)}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-600">{formatINR(totals.returnsAndCancellations)}</td>
                      <td className="py-2.5 pr-3 text-right">{formatINR(totals.netSales)}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-600">{formatINR(totals.feesAndCosts)}</td>
                      <td className="py-2.5 pr-3 text-right">{formatINR(totals.taxes)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-700">{formatINR(totals.rewardsAndSpf)}</td>
                      <td className="py-2.5 pr-3 text-right text-violet-700">{formatINR(totals.bankSettlement)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-700">{formatINR(totals.inputTaxCredits)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-700">{formatINR(totals.netEarnings)}</td>
                      <td className="py-2.5 text-right rounded-r-xl">{totals.netUnits}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}

          {approved.length === 0 && (
            <div className="glass-card rounded-3xl p-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-800">No Approved Months Yet</h3>
              <p className="text-sm text-slate-500 mt-1">
                Once your manager submits Earnings Summary data via the extension and you approve it in the Review Queue, monthly and overall totals appear here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MANAGER SYNC KEYS */}
      {activeTab === "keys" && (
        <div className="space-y-4">
          {/* Bound Seller Hub Store Identity (Safety Lock) */}
          <form onSubmit={handleSaveBinding} className="glass-card rounded-3xl p-5 border border-violet-200/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" /> Bound Seller Hub Identity (Safety Lock)
                </h3>
                <p className="text-xs text-slate-500">
                  Locks <strong>{selectedAccount?.name}</strong> to one Flipkart Seller Hub store. If a manager opens a different account in Chrome, the extension blocks viewing &amp; submitting.
                </p>
              </div>
              {binding && (
                <button
                  type="button"
                  onClick={handleUnbind}
                  disabled={savingBinding}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer self-start sm:self-auto"
                >
                  Unbind Store
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Seller Display Name</label>
                <input
                  type="text"
                  value={bindForm.sellerName}
                  onChange={(e) => setBindForm((p) => ({ ...p, sellerName: e.target.value }))}
                  placeholder="e.g. LevelUp Retail"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Flipkart Seller ID (Optional)</label>
                <input
                  type="text"
                  value={bindForm.sellerId}
                  onChange={(e) => setBindForm((p) => ({ ...p, sellerId: e.target.value }))}
                  placeholder="e.g. abc123..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={bindForm.gstin}
                  onChange={(e) => setBindForm((p) => ({ ...p, gstin: e.target.value }))}
                  placeholder="e.g. 24ABCDE1234F1Z5"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm uppercase"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingBinding}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              {savingBinding ? "Saving…" : binding ? "Update Bound Store" : "Bind This Store"}
            </button>
          </form>

          {/* Portal URL Banner */}
          <div className="glass-card rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border border-violet-200/70">
            <div>
              <div className="text-[10px] font-bold uppercase text-violet-600">Portal URL (give this to your manager)</div>
              <div className="font-mono text-sm font-bold text-slate-900 mt-0.5">{portalOrigin}</div>
            </div>
            <button
              onClick={() => copyText(portalOrigin, "url")}
              className="px-3.5 py-2 rounded-xl bg-violet-100 hover:bg-violet-200 text-violet-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              {copiedField === "url" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedField === "url" ? "Copied URL!" : "Copy Portal URL"}
            </button>
          </div>

          {/* Create Key Form */}
          <form onSubmit={handleCreateKey} className="glass-card rounded-3xl p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-violet-600" /> Generate New Account-Locked Sync Key
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Manager / Key Label</label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g. Rahul - LevelUp"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Permission Scope</label>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as typeof newScope)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                >
                  <option value="read_and_submit">View SKU/Ads + Submit Earnings (Recommended)</option>
                  <option value="read_only">View Only (SKU &amp; Ads)</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={newHideCost}
                    onChange={(e) => setNewHideCost(e.target.checked)}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  Hide COGS / purchase cost from manager
                </label>
              </div>
            </div>
            <button
              type="submit"
              disabled={creatingKey}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-violet-500/25 cursor-pointer"
            >
              {creatingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              Generate Sync Key
            </button>

            {freshToken && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="text-xs font-bold text-emerald-800">
                  Sync Key Created! Copy and share this key securely now (it won&apos;t be shown again in full).
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    readOnly
                    value={freshToken}
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-emerald-300 font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(freshToken, "token")}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedField === "token" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedField === "token" ? "Copied Key!" : "Copy Key"}
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Existing Keys Table */}
          <div className="glass-card rounded-3xl p-5 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-slate-900 mb-3">Issued Keys for {selectedAccount?.name}</h3>
            {keys.length === 0 ? (
              <p className="text-xs text-slate-500">No keys created yet. Generate your first key above.</p>
            ) : (
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3">Label</th>
                    <th className="py-2 pr-3">Key Preview</th>
                    <th className="py-2 pr-3">Scope</th>
                    <th className="py-2 pr-3">COGS Visibility</th>
                    <th className="py-2 pr-3">Portal Data Access</th>
                    <th className="py-2 pr-3">Last Used</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => {
                    const revoked = Boolean(k.revokedAt);
                    return (
                      <tr key={k.id} className="border-b border-slate-100">
                        <td className="py-2.5 pr-3 font-bold text-slate-900">{k.label}</td>
                        <td className="py-2.5 pr-3 font-mono text-slate-600">{k.tokenPrefix}</td>
                        <td className="py-2.5 pr-3">
                          {revoked ? (
                            <span className="text-slate-400">{k.scope === "read_only" ? "View Only" : "View + Submit"}</span>
                          ) : (
                            <button
                              onClick={() =>
                                handleKeyAction(k.id, "set_scope", {
                                  scope: k.scope === "read_only" ? "read_and_submit" : "read_only",
                                })
                              }
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 hover:bg-violet-200 cursor-pointer"
                            >
                              {k.scope === "read_only" ? "View Only" : "View + Submit"}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {revoked ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <button
                              onClick={() =>
                                handleKeyAction(k.id, "toggle_cost", { hideCostSheet: !k.hideCostSheet })
                              }
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer",
                                k.hideCostSheet
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              )}
                            >
                              {k.hideCostSheet ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                              {k.hideCostSheet ? "Hidden" : "Full Visible"}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {revoked ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <button
                              onClick={() =>
                                handleKeyAction(k.id, "toggle_portal_approval", {
                                  portalDataApproved: !k.portalDataApproved,
                                })
                              }
                              className={cn(
                                "px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition",
                                k.portalDataApproved
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                              )}
                            >
                              {k.portalDataApproved ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              {k.portalDataApproved ? "Approved" : "Locked — Approve"}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-500">
                          {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString("en-IN") : "Never"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold", revoked ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700")}>
                            {revoked ? "Revoked" : "Active"}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          {!revoked && (
                            <button
                              onClick={() => handleKeyAction(k.id, "revoke")}
                              disabled={busyId === k.id}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
