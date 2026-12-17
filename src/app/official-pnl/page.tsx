"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  FileSpreadsheet,
  UploadCloud,
  Trash2,
  Loader2,
  CheckCircle2,
  Download,
  IndianRupee,
  Wallet,
  Megaphone,
  TrendingUp,
  AlertCircle,
  Search,
  Calendar,
} from "lucide-react";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { useAccount, formatMonthLabel } from "@/components/AccountContext";
import { parseOfficialFlipkartPnlWorkbook } from "@/lib/official-pnl-parser";
import { cn } from "@/lib/utils";

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const fmt2 = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function OfficialPnlPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("all");
  const [channel, setChannel] = useState<string>("all");
  const [paymentMode, setPaymentMode] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"skus" | "fees" | "neft" | "pending">("skus");
  const [searchSku, setSearchSku] = useState("");
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const loadData = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        accountId: selectedAccountId,
        month: selectedPeriod,
        channel,
        paymentMode,
      });
      const res = await fetch(`/api/official-pnl?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setData(d);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, selectedPeriod, channel, paymentMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedAccountId) return;
    setUploading(true);
    setErrorMsg("");
    try {
      const list = Array.from(files);
      for (let fIdx = 0; fIdx < list.length; fIdx++) {
        const file = list[fIdx];
        setUploadStatus(`Reading "${file.name}" (${fIdx + 1}/${list.length})...`);
        const buffer = await file.arrayBuffer();
        const fileHash = await sha256Hex(buffer);
        const parsed = parseOfficialFlipkartPnlWorkbook(buffer);
        const batchId = crypto.randomUUID();
        const { summary, skuRows, orderRows } = parsed;

        const CHUNK = 600;
        const totalChunks = Math.max(1, Math.ceil(orderRows.length / CHUNK));

        for (let c = 0; c < totalChunks; c++) {
          const isFirstChunk = c === 0;
          const isFinalChunk = c === totalChunks - 1;
          const orderSlice = orderRows.slice(c * CHUNK, (c + 1) * CHUNK);
          setUploadStatus(
            `Importing ${formatMonthLabel(summary.periodMonth)} (${file.name}) — chunk ${c + 1}/${totalChunks}...`
          );

          const res = await fetch("/api/official-pnl/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: selectedAccountId,
              batchId,
              periodMonth: summary.periodMonth,
              periodStart: summary.periodStart,
              periodEnd: summary.periodEnd,
              generatedOn: summary.generatedOn,
              fileName: file.name,
              fileHash,
              skuRowCount: skuRows.length,
              orderRowCount: orderRows.length,
              isFirstChunk,
              isFinalChunk,
              summary: isFirstChunk ? summary : undefined,
              skuRows: isFirstChunk ? skuRows : undefined,
              orderRows: orderSlice,
            }),
          });
          const resp = await res.json();
          if (!res.ok) throw new Error(resp.error || "Upload failed");
          if (resp.duplicate) {
            setUploadStatus(`Skipped duplicate file "${file.name}" (already uploaded).`);
            break;
          }
        }
      }
      setUploadStatus("Official P&L Reports synced to Turso DB!");
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to parse/upload report");
    } finally {
      setUploading(false);
    }
  };

  const deletePeriod = async (periodMonth?: string) => {
    if (!selectedAccountId) return;
    const label = periodMonth ? formatMonthLabel(periodMonth) : "ALL uploaded Official P&L reports";
    if (!window.confirm(`Delete ${label} from Official P&L Reports for ${selectedAccount?.name ?? "this account"}? (Does NOT affect main Orders/Settlements)`)) {
      return;
    }
    const qs = new URLSearchParams({ accountId: selectedAccountId });
    if (periodMonth) qs.set("periodMonth", periodMonth);
    await fetch(`/api/official-pnl?${qs.toString()}`, { method: "DELETE" });
    if (periodMonth && selectedPeriod === periodMonth) setSelectedPeriod("all");
    await loadData();
  };

  const filteredSkus = useMemo(() => {
    const list = data?.skuTable ?? [];
    if (!searchSku.trim()) return list;
    const q = searchSku.toLowerCase();
    return list.filter(
      (r: any) =>
        r.sku.toLowerCase().includes(q) || (r.productName ?? "").toLowerCase().includes(q)
    );
  }, [data, searchSku]);

  const exportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        (data.monthlyMatrix ?? []).map((m: any) => ({
          Month: m.periodMonth,
          "Gross Units": m.grossUnits,
          "Net Units": m.netUnits,
          RTO: m.rtoUnits,
          "Customer Returns (RVP)": m.rvpUnits,
          Cancelled: m.cancelledUnits,
          "Accounted Net Sales (INR)": m.accountedNetSales,
          "Marketplace Fees (INR)": m.mpFees,
          "Billed Ads Ex-GST (INR)": -m.billedAds,
          "Taxes GST/TCS/TDS (INR)": m.taxes,
          "SPF Payout (INR)": m.spf,
          "Bank Settled (INR)": m.alreadyPaid,
          "Pending Payout (INR)": m.pendingSettlement,
          "COGS (INR)": m.cogs,
          "Output GST (INR)": m.outputGst,
          "Verified Net Profit (INR)": m.verifiedNetProfit,
        }))
      ),
      "Monthly Summary"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        filteredSkus.map((r: any) => ({
          SKU: r.sku,
          Product: r.productName,
          "Gross Units": r.grossUnits,
          "Net Units": r.netUnits,
          RTO: r.rtoUnits,
          RVP: r.rvpUnits,
          "Accounted Net Sales": r.accountedNetSales,
          "MP Fees": r.mpFeesOnly,
          "Tax Credits (ITC)": r.taxCredits,
          "Bank Settlement Projected": r.bankSettlementProjected,
          Settled: r.amountSettled,
          Pending: r.amountPending,
          "Ads Allocated": r.adsAllocated,
          "Storage/Recall/NonOrderSPF": r.storageRecall,
          "Output GST": r.outputGst,
          COGS: r.cogs ?? "Missing Cost",
          "Verified Net Profit": r.netProfit ?? "Unverified",
        }))
      ),
      "SKU P&L"
    );
    XLSX.writeFile(
      wb,
      `Nexton_Official_Flipkart_PL_${selectedAccount?.name ?? "Store"}_${selectedPeriod}.xlsx`
    );
  };

  const overall = data?.overall ?? {};
  const fSum = data?.filteredSummary;
  const pm = data?.profitMetrics ?? {
    totalCogs: 0,
    totalOutputGst: 0,
    totalVerifiedNetProfit: 0,
    costedSkuCount: 0,
    uncostedSkuCount: 0,
    totalSkuCount: 0,
    totalBilledAds: 0,
  };

  const displayNetSales = fSum ? fSum.accountedNetSales : (overall.accountedNetSales ?? 0);
  const displayGrossUnits = fSum ? fSum.grossUnits : (overall.grossUnits ?? 0);
  const displayNetUnits = fSum ? fSum.netUnits : (overall.netUnits ?? 0);
  const displayRto = fSum ? fSum.rtoUnits : (overall.rtoUnits ?? 0);
  const displayRvp = fSum ? fSum.rvpUnits : (overall.rvpUnits ?? 0);
  const displayCanc = fSum ? fSum.cancelledUnits : (overall.cancelledUnits ?? 0);
  const displayBankProj = fSum ? fSum.bankSettlementProjected : (overall.bankSettlementProjected ?? 0);
  const displayPaid = fSum ? fSum.alreadyPaid : (overall.alreadyPaid ?? 0);
  const displayPending = fSum ? fSum.pendingSettlement : (overall.pendingSettlement ?? 0);
  const batches = data?.batches ?? [];

  return (
    <div className="space-y-5">
      <FadeIn className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-100 text-violet-800 px-3 py-0.5 text-[11px] font-bold mb-1">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Isolated Hub • 1 Monthly File = Complete Order Cohort + Cost Sheet P&amp;L
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Flipkart Official P&amp;L Reports Hub
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload monthly <code>Payment Reports → Profit and Loss Report (.xlsx)</code> files across multiple months to view combined All-Time &amp; monthly analytics with your Cost Sheet COGS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batches.length > 0 && (
            <>
              <button
                onClick={exportExcel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/20 hover:opacity-95 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export All-Months Excel
              </button>
              <button
                onClick={() => deletePeriod()}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset P&amp;L Hub
              </button>
            </>
          )}
        </div>
      </FadeIn>

      {/* Multi-file Dropzone */}
      <div className="glass-panel rounded-2xl p-4">
        <label className="flex flex-col md:flex-row items-center justify-between gap-4 rounded-xl border-2 border-dashed border-violet-300 bg-violet-50/40 hover:bg-violet-50/80 px-5 py-4 cursor-pointer transition">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-violet-500/25">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                Select or Drop Monthly Flipkart <code>Profit &amp; Loss Report (.xlsx)</code> Files
              </div>
              <div className="text-xs text-slate-500">
                You can upload Aug, Sep, Oct, Nov, Dec together — re-uploading a month automatically updates only that month cleanly.
              </div>
            </div>
          </div>
          <span className="rounded-xl bg-white border border-violet-200 px-4 py-2 text-xs font-bold text-violet-700 shadow-xs shrink-0">
            Browse Files
          </span>
          <input
            type="file"
            multiple
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>

        {(uploading || uploadStatus) && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 border border-violet-200 px-3.5 py-2 text-xs font-semibold text-violet-800">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
            <span>{uploadStatus}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Filters Bar */}
      {batches.length > 0 && (
        <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase text-slate-400 mr-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> Months:
            </span>
            <button
              onClick={() => setSelectedPeriod("all")}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                selectedPeriod === "all"
                  ? "bg-violet-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-violet-50"
              )}
            >
              All Loaded Months ({batches.length})
            </button>
            {batches.map((b: any) => (
              <div key={b.id} className="inline-flex items-center">
                <button
                  onClick={() => setSelectedPeriod(b.periodMonth)}
                  className={cn(
                    "rounded-l-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                    selectedPeriod === b.periodMonth
                      ? "bg-violet-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-violet-50"
                  )}
                >
                  {formatMonthLabel(b.periodMonth)}
                </button>
                <button
                  onClick={() => deletePeriod(b.periodMonth)}
                  title={`Delete ${formatMonthLabel(b.periodMonth)}`}
                  className={cn(
                    "rounded-r-xl px-1.5 py-1.5 text-xs font-bold transition cursor-pointer border-l",
                    selectedPeriod === b.periodMonth
                      ? "bg-violet-700 text-white/80 hover:text-white border-violet-500"
                      : "bg-slate-100 text-slate-400 hover:text-rose-600 border-slate-200"
                  )}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 outline-none"
            >
              <option value="all">Channel: All (Flipkart + Shopsy)</option>
              <option value="Flipkart">Flipkart Only</option>
              <option value="Shopsy">Shopsy Only</option>
            </select>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 outline-none"
            >
              <option value="all">Payment: All (Prepaid + Postpaid)</option>
              <option value="prepaid">Prepaid Only</option>
              <option value="postpaid">Postpaid (COD) Only</option>
            </select>
          </div>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 rounded-xl bg-violet-50 border border-violet-200 px-4 py-2 text-xs font-semibold text-violet-700">
          <Loader2 className="h-4 w-4 animate-spin" /> Calculating Official P&amp;L analytics...
        </div>
      )}

      {batches.length === 0 && !loading ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
          <FileSpreadsheet className="h-10 w-10 text-violet-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No Official P&amp;L Reports Uploaded Yet</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Download <code>Reports → Request New Report → Payment Reports → Profit and Loss Report</code> for each month from Flipkart Seller Hub and drop them above.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <HoverCard className="p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-400">
                <span>Accounted Net Sales</span>
                <IndianRupee className="h-4 w-4 text-violet-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{fmt(displayNetSales)}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                {displayNetUnits.toLocaleString("en-IN")} / {displayGrossUnits.toLocaleString("en-IN")} units kept • RTO {displayRto} • RVP {displayRvp} • Canc {displayCanc}
              </div>
            </HoverCard>

            <HoverCard className="p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-400">
                <span>Bank Settlement ({data?.isOrderFiltered ? "Filtered" : "After Ads"})</span>
                <Wallet className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{fmt(displayBankProj)}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                Paid <span className="text-emerald-700 font-semibold">{fmt(displayPaid)}</span> • Pending{" "}
                <span className={displayPending > 1 ? "text-amber-600 font-semibold" : "text-slate-600"}>{fmt(displayPending)}</span>
              </div>
            </HoverCard>

            <HoverCard className="p-4">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-400">
                <span>Billed Ads (Ex-GST)</span>
                <Megaphone className="h-4 w-4 text-amber-600" />
              </div>
              <div className="text-2xl font-extrabold text-amber-700 mt-1">{fmt(pm.totalBilledAds)}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                From Overall Summary • ITC GST+TCS+TDS {fmt((overall.itcGstTcs ?? 0) + (overall.itcTds ?? 0))}
              </div>
            </HoverCard>

            <HoverCard className="p-4 bg-gradient-to-br from-white to-violet-50">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-violet-700">
                <span>Verified Net P&amp;L (Costed)</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className={cn("text-2xl font-extrabold mt-1", pm.totalVerifiedNetProfit >= 0 ? "text-emerald-700" : "text-rose-600")}>
                {fmt(pm.totalVerifiedNetProfit)}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                COGS {fmt(pm.totalCogs)} • Out GST {fmt(pm.totalOutputGst)} • {pm.costedSkuCount}/{pm.totalSkuCount} SKUs costed{" "}
                {pm.uncostedSkuCount > 0 && (
                  <Link href="/cost-sheet" className="text-violet-700 font-bold underline">
                    Fill {pm.uncostedSkuCount}
                  </Link>
                )}
              </div>
            </HoverCard>
          </div>

          {/* Month-by-Month Matrix */}
          <div className="glass-panel rounded-2xl p-4 overflow-x-auto">
            <h2 className="text-sm font-bold text-slate-900 mb-3">
              Month-by-Month Official P&amp;L Matrix (Order Cohort)
            </h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-violet-50/80 text-left text-[11px] uppercase text-slate-600">
                  <th className="p-2">Month</th>
                  <th className="p-2 text-right">Net / Gross Units</th>
                  <th className="p-2 text-right">RTO + RVP</th>
                  <th className="p-2 text-right">Accounted Net Sales</th>
                  <th className="p-2 text-right">MP Fees</th>
                  <th className="p-2 text-right">Billed Ads</th>
                  <th className="p-2 text-right">SPF</th>
                  <th className="p-2 text-right">Settled / Pending</th>
                  <th className="p-2 text-right">COGS</th>
                  <th className="p-2 text-right">Verified Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.monthlyMatrix ?? []).map((m: any) => (
                  <tr
                    key={m.periodMonth}
                    onClick={() => setSelectedPeriod(m.periodMonth)}
                    className={cn(
                      "cursor-pointer hover:bg-violet-50/50 transition",
                      selectedPeriod === m.periodMonth && "bg-violet-50"
                    )}
                  >
                    <td className="p-2 font-bold text-violet-800">{formatMonthLabel(m.periodMonth)}</td>
                    <td className="p-2 text-right font-mono">{m.netUnits} / {m.grossUnits}</td>
                    <td className="p-2 text-right font-mono text-rose-600">{m.rtoUnits} + {m.rvpUnits}</td>
                    <td className="p-2 text-right font-mono font-semibold">{fmt(m.accountedNetSales)}</td>
                    <td className="p-2 text-right font-mono text-rose-600">{fmt(m.mpFees)}</td>
                    <td className="p-2 text-right font-mono text-amber-700">-{fmt(m.billedAds)}</td>
                    <td className="p-2 text-right font-mono text-emerald-700">{fmt(m.spf)}</td>
                    <td className="p-2 text-right font-mono">
                      <span>{fmt(m.alreadyPaid)}</span>
                      {Math.abs(m.pendingSettlement) > 1 && (
                        <span className="text-amber-600 text-[10px] ml-1">({fmt(m.pendingSettlement)} pend)</span>
                      )}
                    </td>
                    <td className="p-2 text-right font-mono">{m.cogs > 0 ? fmt(m.cogs) : <span className="text-slate-400">No Cost</span>}</td>
                    <td className={cn("p-2 text-right font-mono font-bold", m.verifiedNetProfit >= 0 ? "text-emerald-700" : "text-rose-600")}>
                      {m.cogs > 0 ? fmt(m.verifiedNetProfit) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detail Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 text-xs font-bold gap-1">
              {(
                [
                  ["skus", `SKU P&L (${filteredSkus.length})`],
                  ["fees", "Overall Expense & Tax Breakup"],
                  ["neft", `NEFT Cashflow (${data?.neftTimeline?.length ?? 0})`],
                  ["pending", `Pending / Adjustment Orders (${data?.pendingOrders?.length ?? 0})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg transition cursor-pointer",
                    activeTab === id ? "bg-violet-600 text-white" : "text-slate-600 hover:bg-violet-50"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === "skus" && (
              <div className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchSku}
                  onChange={(e) => setSearchSku(e.target.value)}
                  placeholder="Search SKU..."
                  className="outline-none bg-transparent text-slate-800 w-44"
                />
              </div>
            )}
          </div>

          {/* Tab Content */}
          {activeTab === "skus" && (
            <div className="glass-panel rounded-2xl p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] uppercase text-slate-600">
                    <th className="p-2">SKU</th>
                    <th className="p-2 text-right">Net / Gross</th>
                    <th className="p-2 text-right">RTO / RVP</th>
                    <th className="p-2 text-right">Accounted Net Sales</th>
                    <th className="p-2 text-right">MP Fees</th>
                    <th className="p-2 text-right">Ads (Pro-rata)</th>
                    <th className="p-2 text-right">Output GST</th>
                    <th className="p-2 text-right">COGS</th>
                    <th className="p-2 text-right">Verified Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSkus.map((r: any) => (
                    <tr key={r.sku} className="hover:bg-violet-50/40">
                      <td className="p-2">
                        <div className="font-bold text-slate-900">{r.sku}</div>
                        {r.productName && <div className="text-[10px] text-slate-400">{r.productName}</div>}
                      </td>
                      <td className="p-2 text-right font-mono">{r.netUnits} / {r.grossUnits}</td>
                      <td className="p-2 text-right font-mono text-rose-600">{r.rtoUnits} / {r.rvpUnits}</td>
                      <td className="p-2 text-right font-mono font-semibold">{fmt(r.accountedNetSales)}</td>
                      <td className="p-2 text-right font-mono text-rose-600">{fmt(r.mpFeesOnly)}</td>
                      <td className="p-2 text-right font-mono text-amber-700">-{fmt(r.adsAllocated)}</td>
                      <td className="p-2 text-right font-mono text-slate-600">{r.cogs !== null ? fmt(r.outputGst) : "-"}</td>
                      <td className="p-2 text-right font-mono">
                        {r.cogs !== null ? fmt(r.cogs) : <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">Missing Cost</span>}
                      </td>
                      <td className={cn("p-2 text-right font-mono font-bold", (r.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600")}>
                        {r.netProfit !== null ? fmt(r.netProfit) : "Unverified"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "fees" && (
            <div className="glass-panel rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-1.5">
                <h3 className="font-bold text-slate-800 text-sm mb-2">Sales &amp; Adjustments (Official Summary)</h3>
                {[
                  ["Gross Sales", overall.grossSales],
                  ["RTO (Logistics Return)", overall.rtoAmount],
                  ["RVP (Customer Return)", overall.rvpAmount],
                  ["Cancelled", overall.cancelledAmount],
                  ["Estimated Net Sales", overall.estimatedNetSales],
                  ["Seller-Funded Discount", overall.sellerFundedDiscount],
                  ["Customer Add-Ons Amount", overall.customerAddons],
                  ["Accounted Net Sales (Seller Price)", overall.accountedNetSales],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="flex justify-between border-b border-slate-100 py-1">
                    <span className="text-slate-600">{lbl}</span>
                    <span className="font-mono font-semibold">{fmt2(Number(val ?? 0))}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <h3 className="font-bold text-slate-800 text-sm mb-2">Expenses, Ads &amp; Taxes</h3>
                {[
                  ["Commission Fee", overall.commissionFee],
                  ["Fixed Fee", overall.fixedFee],
                  ["Reverse Shipping Fee", overall.reverseShippingFee],
                  ["Customer Add-Ons Recovery", overall.customerAddonsRecovery],
                  ["Storage + Recall Fee", (overall.storageFee ?? 0) + (overall.recallFee ?? 0)],
                  ["Billed Ads (Wallet)", overall.adsCost],
                  ["Taxes (GST on Fees + Ads)", overall.taxGst],
                  ["Taxes (TCS + TDS)", (overall.taxTcs ?? 0) + (overall.taxTds ?? 0)],
                  ["SPF + Rewards", (overall.orderSpf ?? 0) + (overall.nonOrderSpf ?? 0) + (overall.rewards ?? 0)],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="flex justify-between border-b border-slate-100 py-1">
                    <span className="text-slate-600">{lbl}</span>
                    <span className="font-mono font-semibold">{fmt2(Number(val ?? 0))}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "neft" && (
            <div className="glass-panel rounded-2xl p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] uppercase text-slate-600">
                    <th className="p-2">Payment Date</th>
                    <th className="p-2">Account Type</th>
                    <th className="p-2">NEFT ID</th>
                    <th className="p-2 text-right">Order Tranches</th>
                    <th className="p-2 text-right">Order-Level Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.neftTimeline ?? []).map((n: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2 font-semibold">{n.paymentDate}</td>
                      <td className="p-2">{n.accountType}</td>
                      <td className="p-2 font-mono text-slate-600">{n.neftId}</td>
                      <td className="p-2 text-right font-mono">{n.count}</td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-700">{fmt2(n.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "pending" && (
            <div className="glass-panel rounded-2xl p-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] uppercase text-slate-600">
                    <th className="p-2">Month</th>
                    <th className="p-2">Order Date</th>
                    <th className="p-2">Order ID</th>
                    <th className="p-2">SKU</th>
                    <th className="p-2">Status</th>
                    <th className="p-2 text-right">Net Sales</th>
                    <th className="p-2 text-right">Settled</th>
                    <th className="p-2 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.pendingOrders ?? []).map((o: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2 font-semibold">{o.periodMonth}</td>
                      <td className="p-2">{o.orderDate}</td>
                      <td className="p-2 font-mono">{o.orderId}</td>
                      <td className="p-2 font-bold">{o.sku}</td>
                      <td className="p-2">{o.status}</td>
                      <td className="p-2 text-right font-mono">{fmt(o.accountedNetSales)}</td>
                      <td className="p-2 text-right font-mono">{fmt2(o.amountSettled)}</td>
                      <td className="p-2 text-right font-mono font-bold text-amber-700">{fmt2(o.amountPending)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
