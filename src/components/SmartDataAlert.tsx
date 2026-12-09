"use client";

import Link from "next/link";
import { useAccount, ENABLE_SETTLED_ONLY_UI } from "@/components/AccountContext";
import { formatINR } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, UploadCloud, ShieldCheck } from "lucide-react";

export interface DataDiagnostics {
  settledOnly: boolean;
  totalActiveOrders: number;
  settledOrders: number;
  pendingOrders: number;
  settledPct: number;
  fullAccountAds: number;
  missingCostSkus: number;
  missingMpFees: boolean;
}

export function SmartDataAlert({
  diagnostics,
  monthLabel,
}: {
  diagnostics: DataDiagnostics | null;
  monthLabel: string;
}) {
  const { settledOnly, setSettledOnly } = useAccount();

  if (!ENABLE_SETTLED_ONLY_UI) return null;
  if (!diagnostics || diagnostics.totalActiveOrders === 0) return null;

  const isPartial = diagnostics.settledPct < 85 && diagnostics.pendingOrders > 0;
  const needsAlert = isPartial || diagnostics.missingMpFees;

  if (settledOnly) {
    return (
      <div className="glass-panel rounded-2xl px-4 py-3 border-l-4 border-l-emerald-600 bg-emerald-50/55 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-extrabold text-emerald-950">
              Settled-Only Mode Active ({monthLabel}) — Showing {diagnostics.settledOrders} of {diagnostics.totalActiveOrders} Orders ({diagnostics.settledPct.toFixed(1)}%)
            </div>
            <p className="text-slate-700 leading-relaxed">
              Only orders whose Flipkart payment has arrived are included, and Ads Spend is scaled proportionally to settled orders.{" "}
              {diagnostics.pendingOrders > 0 && (
                <span>
                  Remaining <strong>{diagnostics.pendingOrders} unpaid orders</strong> are excluded until their Payment files are uploaded.
                </span>
              )}
            </p>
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

  if (!needsAlert) {
    return null;
  }

  return (
    <div className="glass-panel rounded-2xl px-4 py-3.5 border-l-4 border-l-amber-500 bg-amber-50/60 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-extrabold text-amber-950">
            Incomplete Payment Data Detected for {monthLabel} ({diagnostics.settledOrders}/{diagnostics.totalActiveOrders} Settled • {diagnostics.settledPct.toFixed(1)}%)
          </div>
          {isPartial && (
            <p className="text-slate-700 leading-relaxed">
              <strong>Why data may look low or negative:</strong> Only{" "}
              <strong>{diagnostics.settledOrders} orders</strong> have received payments, while{" "}
              <strong>100% of Ads ({formatINR(diagnostics.fullAccountAds, 0)})</strong> is subtracted in Full Data Mode.{" "}
              <strong>What to upload:</strong> Download Flipkart{" "}
              <em>Payments → Settled Orders / Previous Payments</em> for{" "}
              <strong>{monthLabel} &amp; the next 1–2 months</strong> (COD/Return payouts) and upload into{" "}
              <strong>Uploads → Payments</strong>.
            </p>
          )}
          {diagnostics.missingMpFees && (
            <p className="text-rose-800 font-semibold">
              Note: Uploaded Payment file shows ₹0 Marketplace Fees (Commission/Shipping columns missing). Upload Flipkart&apos;s{" "}
              <em>Payment Settlement Report</em> for exact bank deductions.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isPartial && (
          <button
            onClick={() => setSettledOnly(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] text-white px-3.5 py-2 font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Switch to Settled-Only ({diagnostics.settledOrders} Orders)
          </button>
        )}
        <Link
          href="/uploads"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 px-3 py-2 font-bold hover:bg-amber-100/60 transition"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          Upload Payment File
        </Link>
      </div>
    </div>
  );
}
