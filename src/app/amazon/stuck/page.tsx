"use client";

import { useEffect, useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";

export default function AmazonStuckPage() {
  const { selectedAccountId, selectedMonth, setAvailableMonths } = useAmazonAccount();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/amazon/pnl?accountId=${selectedAccountId}&month=${selectedMonth}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (Array.isArray(d?.availableMonths)) setAvailableMonths(d.availableMonths);
      });
  }, [selectedAccountId, selectedMonth, setAvailableMonths]);

  const stuck = data?.stuckItems ?? [];
  const ledger = data?.ledger ?? [];
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900]">
        <h1 className="text-xl font-extrabold">Stuck Parcels, Unreturned Refunds &amp; Warehouse Hold</h1>
        <p className="text-xs text-slate-300 mt-0.5">Track units shipped &gt;15d without payout, refunds &gt;30d without physical return, and FBA warehouse holds/reimbursements</p>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <h2 className="text-sm font-bold text-[#232F3E] mb-3">Stuck Orders &amp; Unreturned Refunds ({stuck.length})</h2>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">Type</th><th className="p-2">Order ID</th><th className="p-2">SKU</th><th className="p-2">Date</th><th className="p-2">Days</th><th className="p-2">Amount</th><th className="p-2">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stuck.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">No stuck parcels or unreturned refunds detected.</td></tr>
            ) : stuck.map((i: any, idx: number) => (
              <tr key={idx}>
                <td className="p-2 font-bold text-amber-800">{i.type === "stuck_in_transit" ? "Stuck in Transit" : "Unreturned Refund"}</td>
                <td className="p-2 font-mono">{i.orderId}</td>
                <td className="p-2 font-semibold">{i.sku}</td>
                <td className="p-2">{i.date ?? "-"}</td>
                <td className="p-2 font-bold text-rose-600">{i.daysPending}d</td>
                <td className="p-2 font-mono">{fmt(i.amount)}</td>
                <td className="p-2 text-slate-500">{i.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <h2 className="text-sm font-bold text-[#232F3E] mb-3">FBA Warehouse Hold, Storage &amp; Reimbursements ({ledger.length} SKUs)</h2>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">SKU</th><th className="p-2">Available</th><th className="p-2">FC Transfer</th><th className="p-2">FC Processing</th><th className="p-2">Damaged / Unfulfillable</th><th className="p-2">Est. Storage Fee</th><th className="p-2">Reimbursed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ledger.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">Sync Manage Inventory from the Chrome Extension or upload an FBA Inventory Ledger report.</td></tr>
            ) : ledger.map((l: any) => (
              <tr key={l.id}>
                <td className="p-2 font-bold">{l.sku}</td>
                <td className="p-2">{l.availableQty}</td>
                <td className="p-2 text-amber-700 font-semibold">{l.fcTransferQty}</td>
                <td className="p-2">{l.fcProcessingQty}</td>
                <td className="p-2 text-rose-600 font-semibold">{l.customerDamagedQty + l.warehouseDamagedQty + l.unfulfillableQty}</td>
                <td className="p-2 font-mono">{fmt(l.storageFeeEst)}</td>
                <td className="p-2 font-mono text-emerald-700">{l.reimbursedQty} ({fmt(l.reimbursedAmount)})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
