"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Puzzle, ShieldCheck, TableProperties } from "lucide-react";

export interface AmzProfitStatus {
  level: "verified" | "partial" | "pending";
  label: string;
  reasons: string[];
}

export interface AmzDataDiagnostics {
  hasData: boolean;
  dateMode: "order" | "settlement";
  totalActiveOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  totalSkus: number;
  costedSkus: number;
  missingCostSkus: number;
  costCoveragePct: number;
  uncostedNetSales: number;
  uncostedSettlement: number;
  uncostedProfitBeforeCogs: number;
  verifiedNetProfit: number;
  isProfitIncomplete: boolean;
  unmappedCount: number;
  unmappedTotal: number;
  missingSettlementData: boolean;
  missingOrdersData: boolean;
  missingAdsData: boolean;
  settlementExceedsNetSales: boolean;
  profitAccuracyNotes: string[];
}

export function AmazonSmartAlert({
  profitStatus,
  diagnostics,
  monthLabel,
}: {
  profitStatus: AmzProfitStatus | null;
  diagnostics: AmzDataDiagnostics | null;
  monthLabel: string;
}) {
  if (!diagnostics || !diagnostics.hasData) return null;

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
  const isVerified = profitStatus?.level === "verified";

  if (isVerified) {
    return (
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <div>
            <span className="font-extrabold text-emerald-950">
              TRUE / VERIFIED PROFIT ({monthLabel}):
            </span>{" "}
            <span className="text-emerald-900">
              100% of active SKUs have COGS, ₹0 unmapped settlement fees, and all orders settled.
            </span>
          </div>
        </div>
        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
          Cash-Realized
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-amber-50/90 border border-amber-200 border-l-4 border-l-[#FF9900] px-4 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        {profitStatus?.level === "partial" ? (
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="h-4 w-4 text-[#C7511F] shrink-0 mt-0.5" />
        )}
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-extrabold text-[#232F3E]">
              {profitStatus?.label ?? "Profit Accuracy Check"} ({monthLabel})
            </span>
            <span className="rounded-full bg-[#232F3E] text-[#FF9900] px-2 py-0.5 text-[10px] font-bold">
              {diagnostics.costCoveragePct.toFixed(0)}% Costed
            </span>
          </div>
          {diagnostics.isProfitIncomplete && (
            <p className="text-slate-800 leading-relaxed">
              <b>{diagnostics.missingCostSkus} SKU(s)</b> are missing Product Cost (showing{" "}
              <b>{fmt(diagnostics.uncostedProfitBeforeCogs)}</b> pre-COGS settlement). Verified Net Profit{" "}
              <b>{fmt(diagnostics.verifiedNetProfit)}</b> covers only costed SKUs.
            </p>
          )}
          {diagnostics.profitAccuracyNotes.length > 0 && (
            <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
              {diagnostics.profitAccuracyNotes.slice(0, 4).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {diagnostics.missingCostSkus > 0 && (
          <Link
            href="/amazon/cost-sheet"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-3 py-1.5 font-extrabold transition"
          >
            <TableProperties className="h-3.5 w-3.5" /> Fix {diagnostics.missingCostSkus} Costs
          </Link>
        )}
        {diagnostics.unmappedCount > 0 && (
          <Link
            href="/amazon/unmapped"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-3 py-1.5 font-bold hover:bg-rose-700 transition"
          >
            Audit {diagnostics.unmappedCount} Unmapped
          </Link>
        )}
        {(diagnostics.missingSettlementData || diagnostics.missingOrdersData || diagnostics.missingAdsData) && (
          <Link
            href="/amazon/extension"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#232F3E] text-white px-3 py-1.5 font-bold hover:bg-[#37475A] transition"
          >
            <Puzzle className="h-3.5 w-3.5 text-[#FF9900]" /> Sync Reports
          </Link>
        )}
      </div>
    </div>
  );
}
