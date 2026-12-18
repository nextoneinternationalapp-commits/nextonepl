"use client";

import { useEffect, useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";

export default function AmazonUnmappedPage() {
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

  const unmapped = data?.unmapped ?? [];
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-5 border-b-4 border-[#FF9900]">
        <h1 className="text-xl font-extrabold">Amazon Unmapped Settlement Rows &amp; Fee Audit</h1>
        <p className="text-xs text-slate-300 mt-0.5">Every unknown (amount-type, amount-description) pair is captured here instead of being dropped</p>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">amount-type</th><th className="p-2">amount-description</th><th className="p-2">Row Count</th><th className="p-2">Total Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {unmapped.length === 0 ? (
              <tr><td colSpan={4} className="p-8 text-center text-emerald-700 font-bold">₹0 Unmapped — 100% of Settlement V2 rows are mapped!</td></tr>
            ) : unmapped.map((u: any, i: number) => (
              <tr key={i}>
                <td className="p-2 font-mono">{u.amountType}</td>
                <td className="p-2 font-mono">{u.amountDescription}</td>
                <td className="p-2">{u.count}</td>
                <td className="p-2 font-mono font-bold text-amber-700">{fmt(u.totalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
