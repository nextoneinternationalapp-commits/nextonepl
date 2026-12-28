"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { useAmazonAccount, formatAmzMonthLabel } from "@/components/amazon/AmazonAccountContext";
import { AmazonSmartAlert } from "@/components/amazon/AmazonSmartAlert";
import { PaginationBar } from "@/components/PaginationBar";
import {
  Download,
  Eye,
  X,
  Search,
  SlidersHorizontal,
  ShieldAlert,
  Calculator,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export default function AmazonPnlPage() {
  const { selectedAccountId, selectedAccount, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [dateMode, setDateMode] = useState<"order" | "settlement">("order");
  const [showTaxCols, setShowTaxCols] = useState(false);
  const [hideUncosted, setHideUncosted] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Quick inline cost entry
  const [quickSku, setQuickSku] = useState<string | null>(null);
  const [quickCost, setQuickCost] = useState("");
  const [quickPkg, setQuickPkg] = useState("0");
  const [quickGst, setQuickGst] = useState("18");
  const [savingQuick, setSavingQuick] = useState(false);

  // Order-ID drilldown modal
  const [inspectRow, setInspectRow] = useState<any>(null);

  // Export modal
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<"excel" | "html" | "pdf">("excel");
  const [exportFilter, setExportFilter] = useState<"all" | "profitable" | "loss" | "costed" | "uncosted">("all");

  const loadPnl = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/amazon/pnl?accountId=${selectedAccountId}&month=${selectedMonth}&dateMode=${dateMode}&hideUncosted=${hideUncosted}`
      );
      if (res.ok) {
        const d = await res.json();
        setData(d);
        if (Array.isArray(d?.availableMonths)) setAvailableMonths(d.availableMonths);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, selectedMonth, dateMode, hideUncosted, setAvailableMonths]);

  useEffect(() => {
    loadPnl();
  }, [loadPnl]);

  const allRows: any[] = data?.rows ?? [];
  const filteredRows = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return allRows;
    return allRows.filter(
      (r) =>
        r.sku.toLowerCase().includes(query) ||
        (r.productName ?? "").toLowerCase().includes(query) ||
        (r.asin ?? "").toLowerCase().includes(query)
    );
  }, [allRows, q]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, safePage, pageSize]
  );

  const uncostedSkus = useMemo(
    () => allRows.filter((r) => !r.hasCost && (r.unitsSold > 0 || r.netSales > 0)).slice(0, 20),
    [allRows]
  );

  const marginGuard = useMemo(
    () =>
      filteredRows.filter(
        (r) =>
          (r.marginPct !== null && r.marginPct < 5) ||
          r.returnRatePct > 20 ||
          (r.netPnl !== null && r.netPnl < 0)
      ),
    [filteredRows]
  );

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
  const profitStatus = data?.profitStatus ?? null;
  const formula = data?.settlementFormula ?? null;

  const saveQuickCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !quickSku || savingQuick) return;
    const pCost = Number(quickCost);
    if (!Number.isFinite(pCost) || pCost <= 0) return;
    setSavingQuick(true);
    try {
      const res = await fetch("/api/amazon/cost-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          items: [
            {
              sku: quickSku,
              productCost: pCost,
              packagingCost: Number(quickPkg || 0),
              sellingGstPct: Number(quickGst || 18),
              purchaseGstPct: Number(quickGst || 18),
              packagingGstPct: 18,
            },
          ],
        }),
      });
      if (res.ok) {
        setQuickSku(null);
        setQuickCost("");
        await loadPnl();
      }
    } finally {
      setSavingQuick(false);
    }
  };

  const runExport = () => {
    const rowsToExport = filteredRows.filter((r) => {
      if (exportFilter === "profitable") return r.netPnl !== null && r.netPnl > 0;
      if (exportFilter === "loss") return r.netPnl !== null && r.netPnl < 0;
      if (exportFilter === "costed") return r.hasCost;
      if (exportFilter === "uncosted") return !r.hasCost;
      return true;
    });
    const accName = selectedAccount?.name ?? "Amazon";
    if (exportFormat === "excel") {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(
        rowsToExport.map((r) => ({
          SKU: r.sku,
          ASIN: r.asin ?? "",
          Product: r.productName,
          Channel: r.fulfilmentType,
          "Units Sold": r.unitsSold,
          "Units Returned": r.unitsReturned,
          "Net Sales": r.netSales,
          "Bank Settlement": r.settlement,
          "Referral Fee": r.referralFee,
          "Closing Fee": r.closingFee,
          "Shipping + FBA Fee": r.shippingFee + r.fbaFee,
          "Fee GST (ITC)": r.gstOnFees,
          "TCS + TDS (ITC)": r.tcs + r.tds,
          "Output GST": r.outputGst,
          "Ads Cost": r.adsCost,
          COGS: r.cogs ?? "Missing",
          "Net P&L": r.netPnl ?? "Unverified",
          "Margin %": r.marginPct !== null ? Number(r.marginPct.toFixed(1)) : "-",
          "Break-Even Price": r.breakEvenPrice ?? "-",
        }))
      );
      XLSX.utils.book_append_sheet(wb, ws, "Amazon SKU P&L");
      XLSX.writeFile(wb, `Nexton_Amazon_PL_${accName}_${selectedMonth}.xlsx`);
      setShowExportModal(false);
      return;
    }

    const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Amazon P&L - ${esc(accName)}</title>
<style>body{font-family:system-ui,sans-serif;padding:24px;color:#131921}h1{margin:0 0 6px}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:14px}th{background:#232F3E;color:#FF9900;text-align:left;padding:7px}td{padding:6px 7px;border-bottom:1px solid #e2e8f0}.pos{color:#059669;font-weight:700}.neg{color:#dc2626;font-weight:700}</style>
</head><body><h1>Nexton Amazon P&amp;L — ${esc(accName)}</h1><div>Period: ${esc(formatAmzMonthLabel(selectedMonth))} • Mode: ${esc(dateMode)} • SKUs: ${rowsToExport.length}</div>
<table><thead><tr><th>SKU</th><th>Channel</th><th>Sold/Ret</th><th>Net Sales</th><th>Settlement</th><th>Fees</th><th>Ads</th><th>COGS</th><th>Net P&amp;L</th><th>BE</th></tr></thead><tbody>
${rowsToExport.map((r) => `<tr><td><b>${esc(r.sku)}</b></td><td>${esc(r.fulfilmentType)}</td><td>${r.unitsSold}/${r.unitsReturned}</td><td>${fmt(r.netSales)}</td><td>${fmt(r.settlement)}</td><td>${fmt(r.referralFee + r.closingFee + r.shippingFee + r.fbaFee)}</td><td>${fmt(r.adsCost)}</td><td>${r.cogs !== null ? fmt(r.cogs) : "Missing"}</td><td class="${(r.netPnl ?? 0) >= 0 ? "pos" : "neg"}">${r.netPnl !== null ? fmt(r.netPnl) : "Unverified"}</td><td>${r.breakEvenPrice ? "₹" + r.breakEvenPrice : "-"}</td></tr>`).join("")}
</tbody></table></body></html>`;

    if (exportFormat === "html") {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Nexton_Amazon_PL_${accName}.html`;
      a.click();
      URL.revokeObjectURL(url);
      setShowExportModal(false);
      return;
    }

    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 300);
    }
    setShowExportModal(false);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-extrabold">Amazon SKU-Wise P&amp;L, Truth Audit &amp; Drilldown</h1>
            {profitStatus && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                profitStatus.level === "verified"
                  ? "bg-emerald-500 text-white"
                  : profitStatus.level === "partial"
                    ? "bg-amber-400 text-[#131921]"
                    : "bg-sky-400 text-[#131921]"
              }`}>
                {profitStatus.level === "verified" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                {profitStatus.label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            Net Profit = Settlement + TCS + TDS + Fee GST − Output GST − Ads − COGS
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white/10 p-1 text-xs font-bold">
            {(["order", "settlement"] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setDateMode(m);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                  dateMode === m ? "bg-[#FF9900] text-[#131921]" : "text-slate-200"
                }`}
              >
                {m === "order" ? "Order Cohort" : "Settlement Date"}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowTaxCols((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              showTaxCols ? "bg-[#FF9900] text-[#131921]" : "bg-white/10 text-white"
            }`}
          >
            {showTaxCols ? "Hide Tax Cols" : "+ TCS / TDS / GST"}
          </button>

          <button
            onClick={() => {
              setHideUncosted((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              hideUncosted ? "bg-emerald-500 text-white" : "bg-white/10 text-white"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {hideUncosted ? "Verified Only" : "All SKUs"}
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-800">
          Recalculating Amazon P&amp;L &amp; Truth diagnostics...
        </div>
      )}

      {/* Truth Status & Completeness Alert */}
      <AmazonSmartAlert
        profitStatus={profitStatus}
        diagnostics={data?.dataDiagnostics ?? null}
        monthLabel={formatAmzMonthLabel(selectedMonth)}
      />

      {/* 1-Click Quick Cost Entry for Uncosted SKUs */}
      {uncostedSkus.length > 0 && (
        <div className="rounded-2xl bg-white border border-amber-200 p-4 space-y-2.5 text-xs">
          <div className="font-bold text-[#232F3E]">
            Uncosted SKUs ({uncostedSkus.length}+) — click any SKU to enter Purchase Cost immediately:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {uncostedSkus.map((r) => (
              <button
                key={r.sku}
                type="button"
                onClick={() => {
                  setQuickSku(r.sku);
                  setQuickCost("");
                }}
                className={`rounded-lg border px-2 py-1 font-mono text-[10px] cursor-pointer ${
                  quickSku === r.sku
                    ? "bg-[#232F3E] text-[#FF9900] border-[#232F3E] font-bold"
                    : "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                }`}
              >
                {r.sku}
              </button>
            ))}
          </div>
          {quickSku && (
            <form onSubmit={saveQuickCost} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              <span className="font-mono font-bold text-[#232F3E]">{quickSku}</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={quickCost}
                onChange={(e) => setQuickCost(e.target.value)}
                placeholder="Product Cost ₹"
                className="w-28 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={quickPkg}
                onChange={(e) => setQuickPkg(e.target.value)}
                placeholder="Packing ₹"
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
              />
              <input
                type="number"
                step="0.1"
                min="0"
                value={quickGst}
                onChange={(e) => setQuickGst(e.target.value)}
                placeholder="GST %"
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={savingQuick}
                className="rounded-lg bg-[#FF9900] text-[#131921] px-3 py-1 text-xs font-extrabold cursor-pointer"
              >
                {savingQuick ? "Saving..." : "Save & Recalculate"}
              </button>
              <button type="button" onClick={() => setQuickSku(null)} className="text-slate-500 px-2 py-1 cursor-pointer">
                Cancel
              </button>
            </form>
          )}
        </div>
      )}

      {/* Amazon Bank Settlement Formula Verification Card */}
      {formula && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#232F3E]">Amazon Settlement Formula Verification</h2>
              <p className="text-[11px] text-slate-500">
                <span className="font-mono">Principal + Refunds + Fees + Fee GST + TCS/TDS + Claims + Reimbursements + Storage/Other = Exact Bank Deposit</span>
              </p>
            </div>
            <div className="text-xs font-extrabold text-emerald-700">
              Bank Total: {fmt(formula.totalSettlement)}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
            {[
              ["Principal", formula.principal],
              ["Refunds", formula.refunds],
              ["Referral + Closing", formula.referralFee + formula.closingFee],
              ["Ship + FBA Fees", formula.shippingFee + formula.fbaFee],
              ["Fee GST (18%)", formula.gstOnFees],
              ["TCS + TDS", formula.tcs + formula.tds],
              ["Claims/Storage/Other", formula.claims + formula.reimbursements + formula.storageFee + formula.other],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold text-slate-500">{label}</div>
                <div className={`font-mono font-extrabold mt-0.5 ${Number(val) < 0 ? "text-rose-600" : "text-[#232F3E]"}`}>
                  {fmt(Number(val))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search + SKU Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#232F3E]">
            Showing {pagedRows.length} of {filteredRows.length} SKUs
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU, ASIN or product..."
              className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#FF9900]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#131921] text-white text-left text-[11px] uppercase">
                <th className="p-2.5">SKU / ASIN</th>
                <th className="p-2.5">Channel</th>
                <th className="p-2.5">Sold / Ret</th>
                <th className="p-2.5">Net Sales</th>
                <th className="p-2.5">Settlement</th>
                <th className="p-2.5">Fees</th>
                {showTaxCols && <th className="p-2.5">Fee GST / TCS+TDS / Out GST</th>}
                <th className="p-2.5">Ads</th>
                <th className="p-2.5">COGS</th>
                <th className="p-2.5">Net P&amp;L</th>
                <th className="p-2.5">Margin %</th>
                <th className="p-2.5">Break-Even</th>
                <th className="p-2.5">Orders</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={showTaxCols ? 13 : 12} className="p-8 text-center text-slate-400">
                    No Amazon SKU data matches this filter.
                  </td>
                </tr>
              ) : (
                pagedRows.map((r) => (
                  <tr key={r.sku} className="hover:bg-amber-50/40">
                    <td className="p-2.5">
                      <div className="font-bold text-[#232F3E]">{r.sku}</div>
                      {r.asin && <div className="text-[10px] font-mono text-slate-400">{r.asin}</div>}
                    </td>
                    <td className="p-2.5">
                      <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        {r.fulfilmentType}
                      </span>
                    </td>
                    <td className="p-2.5 font-mono">
                      {r.unitsSold} / <span className="text-rose-600">{r.unitsReturned}</span>
                    </td>
                    <td className="p-2.5 font-mono">{fmt(r.netSales)}</td>
                    <td className="p-2.5 font-mono">{fmt(r.settlement)}</td>
                    <td className="p-2.5 font-mono text-slate-600">
                      {fmt(r.referralFee + r.closingFee + r.shippingFee + r.fbaFee)}
                    </td>
                    {showTaxCols && (
                      <td className="p-2.5 font-mono text-[10px] text-slate-600">
                        {fmt(r.gstOnFees)} / {fmt(r.tcs + r.tds)} / -{fmt(r.outputGst)}
                      </td>
                    )}
                    <td className="p-2.5 font-mono text-[#C7511F]">{fmt(r.adsCost)}</td>
                    <td className="p-2.5 font-mono">
                      {r.cogs !== null ? fmt(r.cogs) : <span className="text-amber-700 font-bold">Missing</span>}
                    </td>
                    <td className={`p-2.5 font-mono font-extrabold ${(r.netPnl ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {r.netPnl !== null ? fmt(r.netPnl) : "Unverified"}
                    </td>
                    <td className={`p-2.5 font-mono font-semibold ${(r.marginPct ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {r.marginPct !== null ? `${r.marginPct.toFixed(1)}%` : "-"}
                    </td>
                    <td className="p-2.5 font-mono font-bold text-[#232F3E]">
                      {r.breakEvenPrice !== null ? `₹${r.breakEvenPrice}` : "-"}
                    </td>
                    <td className="p-2.5">
                      <button
                        onClick={() => setInspectRow(r)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-amber-100 px-2 py-1 text-[10px] font-bold text-[#232F3E] cursor-pointer"
                      >
                        <Eye className="h-3 w-3" /> {r.ordersList?.length ?? 0}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          totalPages={totalPages}
          totalItems={filteredRows.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      {/* Margin Guard Alerts */}
      {marginGuard.length > 0 && (
        <div className="rounded-2xl bg-white border border-rose-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-rose-700 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" /> Margin Guard Alerts ({marginGuard.length} SKUs)
            </h2>
            <span className="text-[11px] text-slate-500">Margin &lt; 5% or Return Rate &gt; 20%</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {marginGuard.slice(0, 9).map((r) => (
              <div key={r.sku} className="rounded-xl bg-rose-50/50 border border-rose-200 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#232F3E] truncate">{r.sku}</div>
                  <div className="text-[10px] text-slate-600">
                    Margin {r.marginPct?.toFixed(1) ?? "-"}% • Ret {r.returnRatePct.toFixed(1)}% • BE {r.breakEvenPrice ? `₹${r.breakEvenPrice}` : "-"}
                  </div>
                </div>
                <Link
                  href={`/amazon/simulator?sku=${encodeURIComponent(r.sku)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#232F3E] text-[#FF9900] px-2.5 py-1 text-[10px] font-bold shrink-0"
                >
                  <Calculator className="h-3 w-3" /> Simulate
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Order-ID Drilldown Modal */}
      {inspectRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectRow(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#232F3E] text-white p-4 flex items-center justify-between border-b-4 border-[#FF9900]">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#FF9900]">Order-ID Drilldown</div>
                <div className="text-base font-extrabold">{inspectRow.sku} ({inspectRow.ordersList?.length ?? 0} Orders)</div>
              </div>
              <button onClick={() => setInspectRow(null)} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-auto p-4">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left text-[10px] uppercase text-slate-600">
                    <th className="p-2">Order ID</th>
                    <th className="p-2">Order Date</th>
                    <th className="p-2">Posted Date</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Qty</th>
                    <th className="p-2">Net Sales</th>
                    <th className="p-2">Fees</th>
                    <th className="p-2">Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(inspectRow.ordersList ?? []).map((o: any) => (
                    <tr key={o.orderId}>
                      <td className="p-2 font-mono font-bold text-[#232F3E]">{o.orderId}</td>
                      <td className="p-2">{o.orderDate ?? "-"}</td>
                      <td className="p-2">{o.postedDate ?? "-"}</td>
                      <td className="p-2">{o.status}</td>
                      <td className="p-2 font-mono">{o.quantity}</td>
                      <td className="p-2 font-mono">{fmt(o.netSales)}</td>
                      <td className="p-2 font-mono text-rose-600">-{fmt(o.fees)}</td>
                      <td className="p-2 font-mono font-bold text-emerald-700">{fmt(o.settlement)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowExportModal(false)}
        >
          <div className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#232F3E]">Export Amazon P&amp;L Report</h3>
              <button onClick={() => setShowExportModal(false)} className="text-xs text-slate-500 cursor-pointer">Close</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["excel", "html", "pdf"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setExportFormat(f)}
                  className={`rounded-xl py-2 text-xs font-extrabold uppercase border cursor-pointer ${
                    exportFormat === f ? "bg-[#232F3E] text-[#FF9900] border-[#232F3E]" : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <select
              value={exportFilter}
              onChange={(e) => setExportFilter(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
            >
              <option value="all">All SKUs ({filteredRows.length})</option>
              <option value="profitable">Profitable SKUs Only</option>
              <option value="loss">Loss-Making SKUs Only</option>
              <option value="costed">Costed SKUs Only</option>
              <option value="uncosted">Uncosted SKUs Only</option>
            </select>
            <button onClick={runExport} className="w-full rounded-xl bg-[#FF9900] text-[#131921] py-2.5 text-xs font-extrabold cursor-pointer">
              Download {exportFormat.toUpperCase()}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
