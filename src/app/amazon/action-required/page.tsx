"use client";

import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { AlertCircle, Clock, Download, MapPin, ShieldAlert, Scale } from "lucide-react";

export default function AmazonActionRequiredPage() {
  const { selectedAccountId, selectedAccount } = useAmazonAccount();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<"overdue" | "safet" | "fba" | "fees" | "states">("overdue");

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/amazon/action-required?accountId=${selectedAccountId}`)
      .then((r) => r.json())
      .then(setData);
  }, [selectedAccountId]);

  const counts = data?.counts ?? {
    highOverdue: 0,
    mediumOverdue: 0,
    unreturnedRefunds: 0,
    fbaClaimUnits: 0,
    feeAnomalies: 0,
  };
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  const exportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.highPriorityOverdue ?? []), "Overdue 15+ Days");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.unreturnedRefunds ?? []), "SAFE-T Unreturned Refunds");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.fbaReimbursementGaps ?? []), "FBA Reimbursement Gaps");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.feeAnomalies ?? []), "Fee Anomalies");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.stateRtoList ?? []), "State Return Heatmap");
    XLSX.writeFile(wb, `Nexton_Amazon_ActionRequired_${selectedAccount?.name ?? "Store"}.xlsx`);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Action Required &amp; Amazon Leakage Radar</h1>
          <p className="text-xs text-slate-300 mt-1">
            Catch overdue Amazon settlements, SAFE-T unreturned refunds, FBA warehouse reimbursement gaps, fee anomalies &amp; high-return states.
          </p>
        </div>
        <button
          onClick={exportExcel}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF9900] hover:bg-[#e88b00] text-[#131921] px-4 py-2 text-xs font-extrabold cursor-pointer"
        >
          <Download className="h-4 w-4" /> Export Seller Ticket (.xlsx)
        </button>
      </div>

      {/* Priority KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 border-l-4 border-l-rose-600 p-4">
          <div className="flex justify-between text-xs font-bold text-rose-600 uppercase">
            <span>High Priority (15+ Days)</span>
            <AlertCircle className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold mt-2">{counts.highOverdue} orders</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Shipped with zero settlement</div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 border-l-4 border-l-amber-500 p-4">
          <div className="flex justify-between text-xs font-bold text-amber-700 uppercase">
            <span>Medium Priority (7-14d)</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold mt-2">{counts.mediumOverdue} orders</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Pending recent settlement cycle</div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 border-l-4 border-l-[#FF9900] p-4">
          <div className="flex justify-between text-xs font-bold text-[#C7511F] uppercase">
            <span>SAFE-T / Unreturned</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold mt-2">{counts.unreturnedRefunds} orders</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Refunded &gt;30d without return • {counts.fbaClaimUnits} FBA claim units</div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 border-l-4 border-l-[#232F3E] p-4">
          <div className="flex justify-between text-xs font-bold text-[#232F3E] uppercase">
            <span>Shipping / FBA Anomalies</span>
            <Scale className="h-4 w-4" />
          </div>
          <div className="text-2xl font-extrabold mt-2">{counts.feeAnomalies} orders</div>
          <div className="text-[11px] text-slate-500 mt-0.5">&gt;35% higher than SKU median fee</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold gap-1">
        {(
          [
            ["overdue", `Overdue Settlements (${counts.highOverdue + counts.mediumOverdue})`],
            ["safet", `SAFE-T Unreturned (${counts.unreturnedRefunds})`],
            ["fba", `FBA Reimbursement Gaps (${counts.fbaClaimUnits}u)`],
            ["fees", `Fee Overcharges (${counts.feeAnomalies})`],
            ["states", "State Return Heatmap"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              tab === k ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        {tab === "overdue" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">Priority</th><th className="p-2">Order ID</th><th className="p-2">SKU</th><th className="p-2">Order Date</th><th className="p-2">Days Overdue</th><th className="p-2">Expected Gross</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...(data?.highPriorityOverdue ?? []), ...(data?.mediumPriorityOverdue ?? [])].length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">No overdue Amazon orders detected.</td></tr>
              ) : (
                [...(data?.highPriorityOverdue ?? []), ...(data?.mediumPriorityOverdue ?? [])].map((o: any) => (
                  <tr key={`${o.orderId}-${o.sku}`}>
                    <td className="p-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${o.daysOverdue >= 15 ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>
                        {o.daysOverdue >= 15 ? "HIGH" : "MEDIUM"}
                      </span>
                    </td>
                    <td className="p-2 font-mono font-bold">{o.orderId}</td>
                    <td className="p-2 font-semibold">{o.sku}</td>
                    <td className="p-2">{o.orderDate ?? "-"}</td>
                    <td className="p-2 font-bold text-rose-600">{o.daysOverdue}d</td>
                    <td className="p-2 font-mono">{fmt(o.expectedGross)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === "safet" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">Order ID</th><th className="p-2">SKU</th><th className="p-2">Refund Date</th><th className="p-2">Days Pending</th><th className="p-2">Refund Amount</th><th className="p-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.unreturnedRefunds ?? []).length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">No unreturned refunds &gt;30 days detected.</td></tr>
              ) : (data?.unreturnedRefunds ?? []).map((u: any) => (
                <tr key={`${u.orderId}-${u.sku}`}>
                  <td className="p-2 font-mono font-bold">{u.orderId}</td>
                  <td className="p-2 font-semibold">{u.sku}</td>
                  <td className="p-2">{u.refundDate ?? "-"}</td>
                  <td className="p-2 font-bold text-rose-600">{u.daysPending}d</td>
                  <td className="p-2 font-mono">{fmt(u.refundAmount)}</td>
                  <td className="p-2 text-amber-800 font-semibold">{u.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "fba" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">SKU</th><th className="p-2">ASIN</th><th className="p-2">Damaged + Unfulfillable</th><th className="p-2">Reimbursed</th><th className="p-2">Unclaimed Units</th><th className="p-2">Reimbursed Amt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.fbaReimbursementGaps ?? []).length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">No unclaimed FBA warehouse damage/unfulfillable units detected.</td></tr>
              ) : (data?.fbaReimbursementGaps ?? []).map((g: any) => (
                <tr key={g.sku}>
                  <td className="p-2 font-bold">{g.sku}</td>
                  <td className="p-2 font-mono">{g.asin ?? "-"}</td>
                  <td className="p-2 font-mono text-rose-600">{g.warehouseDamagedQty + g.unfulfillableQty}</td>
                  <td className="p-2 font-mono text-emerald-700">{g.reimbursedQty}</td>
                  <td className="p-2 font-mono font-extrabold text-[#C7511F]">{g.unclaimedUnits}</td>
                  <td className="p-2 font-mono">{fmt(g.reimbursedAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "fees" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">Order ID</th><th className="p-2">SKU</th><th className="p-2">Median Fee</th><th className="p-2">Charged Fee</th><th className="p-2">Excess Charged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.feeAnomalies ?? []).length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-slate-400">No shipping/FBA fee anomalies detected.</td></tr>
              ) : (data?.feeAnomalies ?? []).map((f: any) => (
                <tr key={`${f.orderId}-${f.sku}`}>
                  <td className="p-2 font-mono font-bold">{f.orderId}</td>
                  <td className="p-2 font-semibold">{f.sku}</td>
                  <td className="p-2 font-mono">{fmt(f.expectedMedian)}</td>
                  <td className="p-2 font-mono text-rose-600">{fmt(f.chargedFee)}</td>
                  <td className="p-2 font-mono font-extrabold text-rose-700">+{fmt(f.excessFee)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "states" && (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
                <th className="p-2">State</th><th className="p-2">Total Units</th><th className="p-2">Returned Units</th><th className="p-2">Cancelled</th><th className="p-2">Return Rate %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.stateRtoList ?? []).length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-slate-400">Upload All Orders &amp; Returns reports to view state-wise return heatmap.</td></tr>
              ) : (data?.stateRtoList ?? []).map((st: any) => (
                <tr key={st.state}>
                  <td className="p-2 font-bold flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#FF9900]" /> {st.state}</td>
                  <td className="p-2 font-mono">{st.total}</td>
                  <td className="p-2 font-mono text-rose-600">{st.returned}</td>
                  <td className="p-2 font-mono">{st.cancelled}</td>
                  <td className="p-2 font-mono font-bold">{st.returnRatePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
