"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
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
  Sparkles,
  RefreshCw,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Megaphone,
  FileSpreadsheet,
  Package,
  ArrowUpRight,
  Loader2,
  Scale,
} from "lucide-react";
import { FadeIn } from "@/components/MotionPrimitives";
import { useAccount, formatMonthLabel } from "@/components/AccountContext";
import { formatINR, cn } from "@/lib/utils";

interface ReconcileRow {
  id: string;
  periodMonth: string;
  submittedByLabel: string;
  sellerHub: {
    grossUnits: number;
    grossSales: number;
    returnsUnits: number;
    returnsAndCancellations: number;
    netUnits: number;
    netSales: number;
    feesAndCosts: number;
    taxes: number;
    rewardsAndSpf: number;
    bankSettlement: number;
    inputTaxCredits: number;
    netEarnings: number;
  };
  portal: {
    hasPortalData: boolean;
    netSales: number;
    bankCash: number;
    actualEarnings: number;
  };
  delta: {
    netSales: number;
    bankSettlement: number;
    netEarnings: number;
  };
  matchStatus: "exact" | "minor" | "mismatch" | "no_portal";
}

interface SkuSnapRow {
  id: string;
  periodMonth: string;
  sku: string;
  productName: string;
  grossUnits: number;
  netUnits: number;
  netSales: number;
  bankSettlement: number;
  netEarnings: number;
  feesAndCosts: number;
  adsCost: number;
  hasCost: boolean;
  cogsCalculated: number | null;
  netProfitCalculated: number | null;
  statusLabel: "profit" | "loss" | "definite_loss" | "needs_cost";
}

interface ReportRow {
  id: string;
  fileName: string;
  uploadType: string;
  fileSizeBytes: number;
  rowCount: number;
  dateFrom: string | null;
  dateTo: string | null;
  skuMatchPct: number | null;
  identityStatus: string;
  status: "pending" | "approved" | "rejected";
  submittedByLabel: string;
  reviewNote: string | null;
  submittedAt: string;
}

export default function ExtensionDashboardPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [tab, setTab] = useState<"overview" | "skus" | "ads" | "reports">("overview");
  const [loading, setLoading] = useState(false);
  const [recomputing, setRecomputing] = useState(false);

  const [overall, setOverall] = useState<Record<string, number> | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconcileRow[]>([]);
  const [skuSnapshots, setSkuSnapshots] = useState<SkuSnapRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [reportCounts, setReportCounts] = useState({ pending: 0, approved: 0, rejected: 0 });

  const [skuSearch, setSkuSearch] = useState("");
  const [skuFilter, setSkuFilter] = useState<"all" | "profit" | "loss" | "needs_cost">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reviewNote, setReviewNote] = useState("");
  const [busyReports, setBusyReports] = useState(false);

  const loadData = useCallback(async (recompute = false) => {
    if (!selectedAccountId) return;
    if (recompute) setRecomputing(true);
    else setLoading(true);
    try {
      const qs = new URLSearchParams({
        accountId: selectedAccountId,
        ...(recompute ? { recompute: "true" } : {}),
      });
      const res = await fetch(`/api/extension-dashboard?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setOverall(d.overall || null);
        setReconciliation(d.reconciliation || []);
        setSkuSnapshots(d.skuSnapshots || []);
        setReports(d.reports || []);
        setReportCounts(d.reportCounts || { pending: 0, approved: 0, rejected: 0 });
        setSelectedIds([]);
      }
    } finally {
      setLoading(false);
      setRecomputing(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleBulkReportAction = async (action: "approve" | "reject") => {
    if (!selectedAccountId || selectedIds.length === 0) return;
    setBusyReports(true);
    try {
      await fetch("/api/seller-hub-sync/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          ids: selectedIds,
          action,
          reviewNote: reviewNote.trim() || undefined,
        }),
      });
      setReviewNote("");
      await loadData(false);
    } finally {
      setBusyReports(false);
    }
  };

  const handleExportExcel = () => {
    if (reconciliation.length === 0) return;
    const rows = reconciliation.map((r) => ({
      Month: r.periodMonth,
      "SH Gross Sales": r.sellerHub.grossSales,
      "SH Returns": r.sellerHub.returnsAndCancellations,
      "SH Net Sales": r.sellerHub.netSales,
      "Portal Net Sales": r.portal.netSales,
      "Delta Net Sales": r.delta.netSales,
      "SH Bank Settlement": r.sellerHub.bankSettlement,
      "Portal Bank Cash": r.portal.bankCash,
      "Delta Bank": r.delta.bankSettlement,
      "SH Net Earnings": r.sellerHub.netEarnings,
      "Portal Earnings": r.portal.actualEarnings,
      "Delta Earnings": r.delta.netEarnings,
      Status: r.matchStatus,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Extension_Reconcile");
    XLSX.writeFile(wb, `Extension_Hub_${selectedAccount?.name || "Account"}.xlsx`);
  };

  const chartData = [...reconciliation]
    .sort((a, b) => a.periodMonth.localeCompare(b.periodMonth))
    .map((r) => ({
      month: formatMonthLabel(r.periodMonth),
      sellerHubBank: Math.round(r.sellerHub.bankSettlement),
      portalBank: Math.round(r.portal.bankCash),
      sellerHubEarnings: Math.round(r.sellerHub.netEarnings),
      fees: Math.round(Math.abs(r.sellerHub.feesAndCosts)),
      itc: Math.round(r.sellerHub.inputTaxCredits),
    }));

  const filteredSkus = skuSnapshots.filter((s) => {
    if (skuSearch.trim()) {
      const q = skuSearch.toLowerCase();
      if (!`${s.sku} ${s.productName} ${s.periodMonth}`.toLowerCase().includes(q)) return false;
    }
    if (skuFilter === "profit") return s.statusLabel === "profit";
    if (skuFilter === "loss") return s.statusLabel === "loss" || s.statusLabel === "definite_loss";
    if (skuFilter === "needs_cost") return s.statusLabel === "needs_cost";
    return true;
  });

  if (!selectedAccountId) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center">
        <Sparkles className="h-10 w-10 text-violet-500 mx-auto mb-2" />
        <h2 className="font-bold text-slate-900">Select a Flipkart Account</h2>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <FadeIn>
        <div className="glass-card rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border border-violet-200/70">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/25">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Extension Hub &amp; Reconciliation
              </h1>
              <p className="text-xs text-slate-500">
                Dedicated dashboard for <strong className="text-violet-700">{selectedAccount?.name}</strong> — isolated Seller Hub Extension data compared side-by-side against uploaded portal reports.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => loadData(true)}
              disabled={recomputing}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", recomputing && "animate-spin")} />
              {recomputing ? "Recalculating…" : "Recalculate Diff"}
            </button>
            <button
              onClick={handleExportExcel}
              disabled={reconciliation.length === 0}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-violet-50 border border-violet-200 text-violet-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </button>
            <Link
              href="/seller-hub-sync"
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1"
            >
              Review Queue &amp; Keys <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </FadeIn>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "overview", label: `Overview & Diff (${reconciliation.length})`, icon: Scale },
          { id: "skus", label: `SKU Analysis (${skuSnapshots.length})`, icon: Package },
          { id: "ads", label: "Fees & Breakdown", icon: Megaphone },
          { id: "reports", label: `Reports (${reportCounts.pending} pending)`, icon: FileSpreadsheet },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer",
                active
                  ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/25"
                  : "glass-card text-slate-600 hover:text-violet-700"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & RECONCILIATION DIFF */}
      {tab === "overview" && (
        <div className="space-y-4">
          {overall && reconciliation.length > 0 ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {[
                  { label: "Approved Months", val: String(overall.monthsCount), raw: true },
                  { label: "SH Net Sales", val: formatINR(overall.shNetSales) },
                  { label: "Portal Net Sales", val: formatINR(overall.ptNetSales) },
                  { label: "SH Bank Settlement", val: formatINR(overall.shBankSettlement), accent: true },
                  { label: "Portal Bank Cash", val: formatINR(overall.ptBankCash) },
                  { label: "SH Net Earnings", val: formatINR(overall.shNetEarnings), pos: true },
                ].map((k) => (
                  <div
                    key={k.label}
                    className={cn(
                      "rounded-2xl p-4 border",
                      k.accent ? "bg-violet-600 text-white border-violet-600" : "glass-card border-white/70"
                    )}
                  >
                    <div className={cn("text-[10px] font-bold uppercase", k.accent ? "text-violet-100" : "text-slate-500")}>
                      {k.label}
                    </div>
                    <div className={cn("text-base font-extrabold mt-1", !k.accent && k.pos && "text-emerald-700")}>
                      {k.val}
                    </div>
                  </div>
                ))}
              </div>

              {chartData.length > 0 && (
                <div className="glass-card rounded-3xl p-5">
                  <h3 className="text-sm font-extrabold text-slate-900 mb-3">
                    Seller Hub Bank Settlement vs. Portal Bank Cash
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
                        <Bar dataKey="sellerHubBank" name="Seller Hub Bank" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="portalBank" name="Portal Bank Cash" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="glass-card rounded-3xl p-5 overflow-x-auto">
                <h3 className="text-sm font-extrabold text-slate-900 mb-3">
                  Month-by-Month Reconciliation (Seller Hub vs. Uploaded Reports)
                </h3>
                <table className="w-full text-xs min-w-[960px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3">Month</th>
                      <th className="py-2 pr-3 text-right">SH Net Sales</th>
                      <th className="py-2 pr-3 text-right">Portal Net Sales</th>
                      <th className="py-2 pr-3 text-right">Δ Net Sales</th>
                      <th className="py-2 pr-3 text-right">SH Bank</th>
                      <th className="py-2 pr-3 text-right">Portal Bank</th>
                      <th className="py-2 pr-3 text-right">Δ Bank</th>
                      <th className="py-2 pr-3 text-right">SH Earnings</th>
                      <th className="py-2 text-center">Match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconciliation.map((r) => (
                      <tr key={r.id} className="border-b border-slate-100 hover:bg-violet-50/40">
                        <td className="py-2.5 pr-3 font-bold text-slate-900">{formatMonthLabel(r.periodMonth)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatINR(r.sellerHub.netSales)}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-500">{r.portal.hasPortalData ? formatINR(r.portal.netSales) : "—"}</td>
                        <td className={cn("py-2.5 pr-3 text-right font-semibold", Math.abs(r.delta.netSales) > 500 ? "text-rose-600" : "text-emerald-700")}>
                          {r.portal.hasPortalData ? formatINR(r.delta.netSales) : "—"}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-violet-700">{formatINR(r.sellerHub.bankSettlement)}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-500">{r.portal.hasPortalData ? formatINR(r.portal.bankCash) : "—"}</td>
                        <td className={cn("py-2.5 pr-3 text-right font-bold", Math.abs(r.delta.bankSettlement) > 100 ? "text-rose-600" : "text-emerald-700")}>
                          {r.portal.hasPortalData ? formatINR(r.delta.bankSettlement) : "—"}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-emerald-700">{formatINR(r.sellerHub.netEarnings)}</td>
                        <td className="py-2.5 text-center">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                            r.matchStatus === "exact" ? "bg-emerald-100 text-emerald-700" :
                            r.matchStatus === "minor" ? "bg-amber-100 text-amber-800" :
                            r.matchStatus === "mismatch" ? "bg-rose-100 text-rose-700" :
                            "bg-slate-100 text-slate-600"
                          )}>
                            {r.matchStatus === "exact" ? "Exact Match" :
                             r.matchStatus === "minor" ? "Minor Drift" :
                             r.matchStatus === "mismatch" ? "Mismatch" : "No Portal Report"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="glass-card rounded-3xl p-10 text-center">
              <Scale className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-slate-800">No Approved Extension Months Yet</h3>
              <p className="text-sm text-slate-500 mt-1">
                Go to <strong>Seller Hub Sync → Review Queue</strong> and approve your synced months to see them summarized &amp; compared here.
              </p>
              <Link href="/seller-hub-sync" className="inline-block mt-4 px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold">
                Open Review Queue
              </Link>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SKU ANALYSIS */}
      {tab === "skus" && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={skuSearch}
                onChange={(e) => setSkuSearch(e.target.value)}
                placeholder="Search captured SKU, product, month..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "profit", "loss", "needs_cost"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setSkuFilter(f)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer",
                    skuFilter === f ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"
                  )}
                >
                  {f === "all" ? "All" : f === "profit" ? "Profit" : f === "loss" ? "Loss" : "Needs Cost"}
                </button>
              ))}
            </div>
          </div>

          {filteredSkus.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No live SKU snapshots captured yet. Inside the Chrome Extension, open Seller Hub&apos;s <strong>Earnings Summary → SKU tab</strong> and click <strong>Capture SKUs</strong>.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[780px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3 text-right">Units</th>
                    <th className="py-2 pr-3 text-right">Net Sales</th>
                    <th className="py-2 pr-3 text-right">Settlement</th>
                    <th className="py-2 pr-3 text-right">COGS</th>
                    <th className="py-2 pr-3 text-right">Net Profit</th>
                    <th className="py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSkus.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 text-slate-500">{s.periodMonth}</td>
                      <td className="py-2 pr-3 font-bold text-slate-900">{s.sku}</td>
                      <td className="py-2 pr-3 text-right">{s.netUnits || s.grossUnits}</td>
                      <td className="py-2 pr-3 text-right">{formatINR(s.netSales)}</td>
                      <td className="py-2 pr-3 text-right">{formatINR(s.bankSettlement)}</td>
                      <td className="py-2 pr-3 text-right">{s.cogsCalculated !== null ? formatINR(s.cogsCalculated) : "—"}</td>
                      <td className={cn("py-2 pr-3 text-right font-bold", (s.netProfitCalculated ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600")}>
                        {s.netProfitCalculated !== null ? formatINR(s.netProfitCalculated) : "—"}
                      </td>
                      <td className="py-2 text-center">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                          s.statusLabel === "profit" ? "bg-emerald-100 text-emerald-700" :
                          s.statusLabel === "loss" || s.statusLabel === "definite_loss" ? "bg-rose-100 text-rose-700" :
                          "bg-amber-100 text-amber-800"
                        )}>
                          {s.statusLabel.replace("_", " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FEES & BREAKDOWN */}
      {tab === "ads" && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            Seller Hub Fees &amp; Input Tax Credit Breakdown
          </h3>
          {chartData.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">No approved months to visualize yet.</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val) || 0)} />
                  <Bar dataKey="fees" name="Fees & Costs" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="itc" name="Input Tax Credit" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="sellerHubEarnings" name="Net Earnings" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: REPORTS & IMPORT CHOICE */}
      {tab === "reports" && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Extension-Submitted Official Reports</h3>
              <p className="text-xs text-slate-500">
                Approve reports to keep here in Extension Hub, or download any approved file to push into <strong>/uploads</strong> (Main Dashboard &amp; P&amp;L).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleBulkReportAction("approve")}
                disabled={selectedIds.length === 0 || busyReports}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                {busyReports ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Accept ({selectedIds.length})
              </button>
              <button
                onClick={() => handleBulkReportAction("reject")}
                disabled={selectedIds.length === 0 || busyReports}
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
              <Link
                href="/uploads"
                className="px-3 py-1.5 rounded-xl bg-violet-100 text-violet-800 text-xs font-bold flex items-center gap-1"
              >
                Open /uploads <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <input
            type="text"
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="Optional admin note for selected reports..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />

          {reports.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No reports submitted from the extension yet. Managers can drop any downloaded report inside the extension&apos;s <strong>Reports</strong> tab.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[820px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === reports.length && reports.length > 0}
                        onChange={(e) => setSelectedIds(e.target.checked ? reports.map((r) => r.id) : [])}
                      />
                    </th>
                    <th className="py-2 pr-3">File Name</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Period</th>
                    <th className="py-2 pr-3">Size / Rows</th>
                    <th className="py-2 pr-3">SKU Match</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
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
                      <td className="py-2.5 pr-3 text-slate-600">{r.dateFrom && r.dateTo ? `${r.dateFrom} → ${r.dateTo}` : "Auto"}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{r.rowCount > 0 ? `${r.rowCount} rows` : `${Math.round(r.fileSizeBytes / 1024)} KB`}</td>
                      <td className="py-2.5 pr-3">
                        <span className={cn("text-[10px] font-bold", r.identityStatus === "matched" ? "text-emerald-700" : r.identityStatus === "mismatch" ? "text-rose-600" : "text-amber-700")}>
                          {r.identityStatus}{r.skuMatchPct !== null ? ` (${r.skuMatchPct}%)` : ""}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                          r.status === "approved" ? "bg-emerald-100 text-emerald-700" :
                          r.status === "rejected" ? "bg-rose-100 text-rose-700" :
                          "bg-amber-100 text-amber-800"
                        )}>
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <a
                          href={`/api/seller-hub-sync/reports?accountId=${encodeURIComponent(selectedAccountId)}&downloadId=${encodeURIComponent(r.id)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                        >
                          <Download className="h-3 w-3" /> Download
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
