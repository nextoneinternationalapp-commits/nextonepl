"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  FadeIn,
  HoverCard,
  AnimatedNumber,
  AnimatedBar,
} from "@/components/MotionPrimitives";
import { PaginationBar } from "@/components/PaginationBar";
import { useAccount } from "@/components/AccountContext";
import { AlertCircle, Clock, Scale, Download, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

interface OverdueOrder {
  orderId: string;
  orderDate: string;
  sku: string;
  status: string;
  daysOverdue: number;
  expectedGross: number;
}

interface WeightOvercharge {
  orderId: string;
  sku: string;
  actualWeightGrams: number;
  chargedWeightGrams: number;
  excessGrams: number;
  shippingFee: number;
}

interface StateRtoItem {
  state: string;
  total: number;
  rto: number;
  returned: number;
}

const SAMPLE_OVERDUE: OverdueOrder[] = [
  {
    orderId: "OD43290188472100",
    orderDate: "2026-11-10",
    sku: "SIG-5W30-5L",
    status: "DELIVERED",
    daysOverdue: 25,
    expectedGross: 1180,
  },
  {
    orderId: "OD43290188472199",
    orderDate: "2026-11-16",
    sku: "SIG-10W40-1L",
    status: "DELIVERED",
    daysOverdue: 19,
    expectedGross: 345,
  },
];

const SAMPLE_STATES: StateRtoItem[] = [
  { state: "Uttar Pradesh", total: 1240, rto: 342, returned: 28 },
  { state: "Bihar", total: 680, rto: 215, returned: 12 },
  { state: "Maharashtra", total: 1410, rto: 190, returned: 22 },
  { state: "Rajasthan", total: 540, rto: 145, returned: 9 },
];

export default function ActionRequiredPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [tab, setTab] = useState<"overdue" | "weight" | "states">("overdue");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [hasData, setHasData] = useState(false);
  const [counts, setCounts] = useState({
    high: 0,
    medium: 0,
    weightOvercharges: 0,
  });
  const [overdueOrders, setOverdueOrders] = useState<OverdueOrder[]>([]);
  const [weightOvercharges, setWeightOvercharges] = useState<
    WeightOvercharge[]
  >([]);
  const [stateRtoList, setStateRtoList] = useState<StateRtoItem[]>([]);

  const loadData = useCallback(async () => {
    if (!selectedAccountId) return;
    const res = await fetch(
      `/api/action-required?accountId=${selectedAccountId}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setHasData(Boolean(data.hasData));
    if (data.hasData) {
      setCounts(data.counts);
      setOverdueOrders(data.overdueOrders ?? []);
      setWeightOvercharges(data.weightOvercharges ?? []);
      setStateRtoList(data.stateRtoList ?? []);
    } else {
      setCounts({ high: 0, medium: 0, weightOvercharges: 0 });
      setOverdueOrders([]);
      setWeightOvercharges([]);
      setStateRtoList([]);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeList = tab === "overdue" ? overdueOrders : weightOvercharges;
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedOverdue = useMemo(
    () => overdueOrders.slice((safePage - 1) * pageSize, safePage * pageSize),
    [overdueOrders, safePage, pageSize]
  );
  const pagedWeight = useMemo(
    () => weightOvercharges.slice((safePage - 1) * pageSize, safePage * pageSize),
    [weightOvercharges, safePage, pageSize]
  );

  const exportExcel = () => {
    const payload =
      tab === "overdue"
        ? overdueOrders
        : tab === "weight"
        ? weightOvercharges
        : stateRtoList;
    const ws = XLSX.utils.json_to_sheet(payload);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tab.toUpperCase());
    XLSX.writeFile(
      wb,
      `Nexton_${tab}_${selectedAccount?.name ?? "Flipkart"}.xlsx`
    );
  };

  return (
    <div className="w-full space-y-4">
      <FadeIn className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Action Required &amp; Leakage Radar
            </h1>
            {!hasData && (
              <span className="text-[11px] font-bold bg-violet-100/90 text-violet-700 border border-violet-200 px-2.5 py-0.5 rounded-full">
                Preview Mode
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Catch overdue Flipkart payouts, weight overcharges, and high-RTO states.
          </p>
        </div>

        <button
          onClick={exportExcel}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/20 hover:scale-[1.02] transition cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export Ticket Sheet
        </button>
      </FadeIn>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <HoverCard delay={0.05} className="p-5 border-l-4 border-l-rose-500">
          <div className="flex items-center justify-between text-xs font-bold text-rose-600 uppercase">
            <span>High Priority (15+ Days)</span>
            <AlertCircle className="h-4 w-4" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={counts.high} /> orders
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Delivered with zero settlement entry
          </div>
        </HoverCard>

        <HoverCard delay={0.1} className="p-5 border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between text-xs font-bold text-amber-600 uppercase">
            <span>Medium Priority (7–14 Days)</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={counts.medium} /> orders
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Pending recent settlement cycle
          </div>
        </HoverCard>

        <HoverCard delay={0.15} className="p-5 border-l-4 border-l-violet-500">
          <div className="flex items-center justify-between text-xs font-bold text-violet-600 uppercase">
            <span>Weight Overcharge Alerts</span>
            <Scale className="h-4 w-4" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">
            <AnimatedNumber value={counts.weightOvercharges} /> orders
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Charged higher slab than SKU actual weight
          </div>
        </HoverCard>
      </div>

      <HoverCard delay={0.2} className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/60 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl glass-subtle p-1 text-xs font-bold">
            <button
              onClick={() => setTab("overdue")}
              className={cn(
                "px-3 py-1.5 rounded-lg transition cursor-pointer",
                tab === "overdue"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600"
              )}
            >
              Overdue Settlements
            </button>
            <button
              onClick={() => setTab("weight")}
              className={cn(
                "px-3 py-1.5 rounded-lg transition cursor-pointer",
                tab === "weight"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600"
              )}
            >
              Weight Overcharges
            </button>
            <button
              onClick={() => setTab("states")}
              className={cn(
                "px-3 py-1.5 rounded-lg transition cursor-pointer",
                tab === "states"
                  ? "bg-violet-600 text-white"
                  : "text-slate-600"
              )}
            >
              State RTO Heatmap
            </button>
          </div>
          <span className="text-xs font-bold text-violet-700 bg-violet-100/80 px-2.5 py-1 rounded-full">
            Ready for Flipkart Ticket
          </span>
        </div>

        <div className="overflow-auto max-h-[54vh]">
          {tab === "overdue" ? (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-violet-100/95 backdrop-blur-md border-b border-white/70 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Order Date</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Overdue</th>
                  <th className="px-4 py-3 text-right">Expected Gross</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/60">
                {pagedOverdue.map((o, idx) => (
                  <tr
                    key={`${o.orderId}-${idx}`}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-800">
                      {o.orderId}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{o.orderDate}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {o.sku}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                        {o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-rose-600">
                      {o.daysOverdue} days
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      ₹{o.expectedGross.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === "weight" ? (
            weightOvercharges.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No weight overcharges detected yet. Upload Orders + Payments + SKU Actual Weights to audit.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 bg-violet-100/95 backdrop-blur-md border-b border-white/70 text-xs font-bold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3 text-right">Actual (g)</th>
                    <th className="px-4 py-3 text-right">Charged (g)</th>
                    <th className="px-4 py-3 text-right">Excess (g)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100/60">
                  {pagedWeight.map((w, idx) => (
                    <tr key={`${w.orderId}-${idx}`} className="hover:bg-white/60">
                      <td className="px-4 py-3 font-mono text-xs">{w.orderId}</td>
                      <td className="px-4 py-3 font-bold">{w.sku}</td>
                      <td className="px-4 py-3 text-right">{w.actualWeightGrams}g</td>
                      <td className="px-4 py-3 text-right text-rose-600 font-bold">
                        {w.chargedWeightGrams}g
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-rose-600">
                        +{w.excessGrams}g
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : stateRtoList.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No state delivery data yet. Upload Payment.xlsx (Sales Report) to see State RTO Heatmap.
            </div>
          ) : (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {stateRtoList.map((st, idx) => {
                const rtoPct =
                  st.total > 0
                    ? (((st.rto + st.returned) / st.total) * 100).toFixed(1)
                    : "0.0";
                return (
                  <div
                    key={st.state}
                    className="rounded-2xl glass-subtle p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-bold text-slate-900">
                        <MapPin className="h-3.5 w-3.5 text-violet-600" />
                        {st.state}
                      </span>
                      <span className="font-extrabold text-rose-600">
                        {rtoPct}% Return/RTO ({st.rto + st.returned}/{st.total})
                      </span>
                    </div>
                    <AnimatedBar
                      pct={Number(rtoPct)}
                      colorClass="bg-gradient-to-r from-amber-500 to-rose-500"
                      delay={0.05 * idx}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {tab !== "states" && (
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={activeList.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        )}
      </HoverCard>
    </div>
  );
}
