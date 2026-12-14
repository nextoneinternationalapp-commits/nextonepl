"use client";

import Link from "next/link";
import { useAccount, ENABLE_SETTLED_ONLY_UI } from "@/components/AccountContext";
import { formatINR } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, UploadCloud, ShieldCheck, Info } from "lucide-react";

export interface DataDiagnostics {
  settledOnly: boolean;
  totalActiveOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  fullAccountAds: number;
  missingCostSkus: number;
  missingMpFees: boolean;
  duplicateOrderRowsMerged?: number;
  duplicateSaleAmountAvoided?: number;
  orphanSkuAdSpend?: number;
  orphanSkuCount?: number;
  costedSkuCount?: number;
  uncostedSkuCount?: number;
  uncostedNetSales?: number;
  uncostedSettlement?: number;
  uncostedAds?: number;
  uncostedProfitBeforeCogs?: number;
  verifiedNetProfit?: number;
  isProfitIncomplete?: boolean;
  openReturnRequestedCount?: number;
  openReturnRequestedValue?: number;
  aliasCount?: number;
  settlementExceedsNetSales?: boolean;
  profitAccuracyNotes?: string[];
}

export function SmartDataAlert({
  diagnostics,
  monthLabel,
}: {
  diagnostics: DataDiagnostics | null;
  monthLabel: string;
}) {
  const { settledOnly, setSettledOnly } = useAccount();

  if (!diagnostics || diagnostics.totalActiveOrders === 0) return null;

  const isPartial = diagnostics.settledPct < 85 && diagnostics.pendingOrders > 0;
  const hasProfitNotes = (diagnostics.profitAccuracyNotes?.length ?? 0) > 0;
  const dupMerged = diagnostics.duplicateOrderRowsMerged ?? 0;
  const dupAvoided = diagnostics.duplicateSaleAmountAvoided ?? 0;
  const needsAlert =
    (ENABLE_SETTLED_ONLY_UI && isPartial) ||
    diagnostics.missingMpFees ||
    diagnostics.isProfitIncomplete ||
    dupMerged > 0 ||
    (diagnostics.orphanSkuAdSpend ?? 0) > 0 ||
    hasProfitNotes ||
    (diagnostics.openReturnRequestedCount ?? 0) > 0 ||
    (diagnostics.aliasCount ?? 0) > 0 ||
    (diagnostics.settlementExceedsNetSales ?? false);

  if (settledOnly && ENABLE_SETTLED_ONLY_UI) {
    return (
      <div className="glass-panel rounded-2xl px-4 py-3 border-l-4 border-l-emerald-600 bg-emerald-50/55 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-extrabold text-emerald-950">
              Settled-Only Mode Active ({monthLabel}) - Showing {diagnostics.settledOrders} of {diagnostics.totalActiveOrders} orders ({diagnostics.settledPct.toFixed(1)}%)
            </div>
            <p className="text-slate-700 leading-relaxed">
              Only orders whose Flipkart payment has arrived are included, and ads spend is scaled proportionally to settled orders.{" "}
              {diagnostics.pendingOrders > 0 && (
                <span>
                  Remaining <strong>{diagnostics.pendingOrders} unpaid orders</strong> are excluded until their payment files are uploaded.
                </span>
              )}
            </p>
            {hasProfitNotes && (
              <ul className="mt-1 space-y-0.5 text-slate-700 list-disc pl-4">
                {diagnostics.profitAccuracyNotes!.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setSettledOnly(false)}
            className="rounded-xl bg-white/90 border border-emerald-200 px-3 py-1.5 font-bold text-slate-800 hover:bg-white transition cursor-pointer"
          >
            Switch to Full Data Mode
          </button>
          {diagnostics.pendingOrders > 0 && (
            <Link
              href="/uploads"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-1.5 font-bold hover:bg-emerald-700 transition"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              Upload Payment File
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!needsAlert) return null;

  const showPartial = ENABLE_SETTLED_ONLY_UI && isPartial;

  return (
    <div className="glass-panel rounded-2xl px-4 py-3.5 border-l-4 border-l-amber-500 bg-amber-50/60 flex flex-col xl:flex-row xl:items-start justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <div className="font-extrabold text-amber-950">
            {showPartial
              ? `Incomplete Payment Data for ${monthLabel} (${diagnostics.settledOrders}/${diagnostics.totalActiveOrders} settled - ${diagnostics.settledPct.toFixed(1)}%)`
              : `Profit accuracy notes (${monthLabel})`}
          </div>

          {showPartial && (
            <p className="text-slate-700 leading-relaxed">
              Only <strong>{diagnostics.settledOrders} orders</strong> have received payments, while{" "}
              <strong>100% of ads ({formatINR(diagnostics.fullAccountAds, 0)})</strong> is subtracted in Full Data mode.{" "}
              Upload Flipkart <em>Payments &gt; Settled/Previous Payments</em> for <strong>{monthLabel} and the next 1-2 months</strong> into <strong>Uploads &gt; Payments</strong>.
            </p>
          )}

          {diagnostics.isProfitIncomplete && (
            <p className="text-slate-800 leading-relaxed">
              <span className="font-semibold text-amber-900">Profit is partial:</span>{" "}
              {diagnostics.uncostedSkuCount ?? 0} SKU(s) have no cost sheet match. For those SKUs, settlement minus ads before COGS is{" "}
              <strong>{formatINR(diagnostics.uncostedProfitBeforeCogs ?? 0, 0)}</strong> (real profit will be lower once COGS is added).{" "}
              Verified net profit shown is based only on costed SKUs ({formatINR(diagnostics.verifiedNetProfit ?? 0, 0)}).
            </p>
          )}

          {(diagnostics.openReturnRequestedCount ?? 0) > 0 && (
            <p className="text-amber-900 leading-relaxed">
              <strong>{diagnostics.openReturnRequestedCount}</strong> order(s) are return-requested/open (not settled yet); latest month profit may be overstated until refunds settle.
            </p>
          )}
          {(diagnostics.aliasCount ?? 0) > 0 && (
            <p className="text-slate-700 leading-relaxed">
              <strong>SKU alias mapping</strong> active for {(diagnostics.aliasCount ?? 0)} alias(es).
            </p>
          )}
          {(diagnostics.settlementExceedsNetSales ?? false) && (
            <p className="text-slate-700 leading-relaxed">
              Bank net settlement is higher than net sales. Use Order Cohort vs Settlement Month to compare apples-to-apples.
            </p>
          )}

          {dupMerged > 0 && (
            <p className="text-slate-700 leading-relaxed flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-sky-700" />
              <span>
                <strong>{dupMerged}</strong> duplicate order rows were merged by Order Item ID to prevent double-counted sales
                {dupAvoided > 0 ? <> (avoided {formatINR(dupAvoided, 0)} inflated net sales)</> : null}.
              </span>
            </p>
          )}

          {diagnostics.missingMpFees && (
            <p className="text-rose-800 font-semibold">
              Payment file shows ₹0 marketplace fee breakup (commission/shipping columns missing). Upload Flipkart&apos;s Payment Settlement Report for exact bank deductions.
            </p>
          )}

          {hasProfitNotes && !diagnostics.isProfitIncomplete && !showPartial && (
            <ul className="space-y-0.5 text-slate-700 list-disc pl-4">
              {diagnostics.profitAccuracyNotes!.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {showPartial && (
          <button
            onClick={() => setSettledOnly(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3.5 py-2 font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Switch to Settled-Only ({diagnostics.settledOrders} orders)
          </button>
        )}
        {(showPartial || diagnostics.missingMpFees || diagnostics.isProfitIncomplete) && (
          <Link
            href="/uploads"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 px-3 py-2 font-bold hover:bg-amber-100/60 transition"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            {diagnostics.isProfitIncomplete ? "Upload Cost Sheet" : "Upload Payment File"}
          </Link>
        )}
      </div>
    </div>
  );
}