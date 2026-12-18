"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { FadeIn, HoverCard } from "@/components/MotionPrimitives";
import { PaginationBar } from "@/components/PaginationBar";
import { Funnel3D } from "@/components/Funnel3D";
import {
  useAccount,
  formatMonthLabel,
} from "@/components/AccountContext";
import { SmartDataAlert, type DataDiagnostics } from "@/components/SmartDataAlert";
import { formatINR, cn } from "@/lib/utils";
import {
  SlidersHorizontal,
  Eye,
  X,
  Download,
  Megaphone,
  Search,
  Sparkles,
  Calculator,
  ShieldAlert,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface PnlSummary {
  netSettlement: number;
  mpFees: number;
  tcs: number;
  tds: number;
  claimPayment: number;
  saleAmountSettled: number;
  totalOfferAmount: number;
  myShare: number;
  customerAddons: number;
  offerAdjustments: number;
  refundAmountSettled: number;
  taxesTotal: number;
  adsCost?: number;
  cogs?: number;
  verifiedNetProfit?: number;
  returnLoss?: number;
  estimatedOutputGst?: number;
  estimatedInputGstCredit?: number;
  walletAdsCost?: number;
  walletAdsGst?: number;
  accountFines?: number;
  accountStorageRecall?: number;
  accountNonOrderSpf?: number;
  accountOtherCharges?: number;
  accountAdjustmentsTotal?: number;
  actualBankCash?: number;
  inputTaxCreditsTotal?: number;
  actualEarnings?: number;
  hasAccountAdjustments?: boolean;
}

interface OrderDetailItem {
  orderId: string;
  orderItemId: string;
  orderDate: string;
  status: string;
  quantity: number;
  netSales: number;
  settlement: number;
}

interface SkuRow {
  sku: string;
  productName: string;
  totalDispatched: number;
  deliveredQty: number;
  rtoQty: number;
  returnQty: number;
  replacementQty: number;
  grossSales: number;
  returnSales: number;
  netSales: number;
  mpFees: number;
  ordersSettlement: number;
  claimPayment: number;
  netSettlement: number;
  saleAmountSettled?: number;
  refundAmountSettled?: number;
  totalOfferAmount?: number;
  myShare?: number;
  customerAddons?: number;
  offerAdjustments?: number;
  taxesTotal?: number;
  adsCost: number;
  adGstCredit: number;
  tcs: number;
  tds: number;
  flipkartGstCredit: number;
  cogs: number | null;
  netPnl: number | null;
  ordersList?: OrderDetailItem[];
}

interface ReconciliationRow {
  month: string;
  orderGross: number;
  orderReturn: number;
  orderNet: number;
  settledValue: number;
  claimPayment: number;
  marketplaceFees: number;
  gstOnFees: number;
  tcs: number;
  tds: number;
  bankNet: number;
  feeComponentTotal: number;
  activeOrderCount: number;
  settledOrderCount: number;
  status: "ok" | "pending_settlement" | "missing_fee_breakup" | "no_orders";
  note: string;
}
interface ProfitStatus {
  level: "verified" | "partial" | "pending";
  label: string;
  reasons: string[];
}

interface AdsSummary {
  pal: { views: number; clicks: number; units: number; spend: number; revenue: number };
  pca: { views: number; clicks: number; units: number; spend: number; revenue: number };
}

interface TopCampaignItem {
  campaignName: string;
  reportType: string;
  views: number;
  clicks: number;
  units: number;
  spend: number;
  revenue: number;
  roi: number;
}

interface TopAdSkuItem {
  sku: string;
  views: number;
  clicks: number;
  units: number;
  spend: number;
  revenue: number;
  roi: number;
}

const SAMPLE_SKUS: SkuRow[] = [
  {
    sku: "SIG-5W30-5L",
    productName: "Signate 5W30 Synthetic Engine Oil 5L",
    totalDispatched: 990,
    deliveredQty: 840,
    rtoQty: 142,
    returnQty: 8,
    replacementQty: 0,
    grossSales: 1120000,
    returnSales: -137600,
    netSales: 982400,
    mpFees: 168200,
    ordersSettlement: 814200,
    claimPayment: 2100,
    netSettlement: 816300,
    adsCost: 42100,
    adGstCredit: 7578,
    tcs: 4912,
    tds: 982,
    flipkartGstCredit: 18420,
    cogs: 495600,
    netPnl: 278600,
    ordersList: [
      {
        orderId: "OD43290188472100",
        orderItemId: "OI-1001",
        orderDate: "2026-11-12",
        status: "DELIVERED",
        quantity: 1,
        netSales: 1180,
        settlement: 985,
      },
    ],
  },
  {
    sku: "SIG-10W40-1L",
    productName: "Signate 10W40 Bike Engine Oil 1L",
    totalDispatched: 1360,
    deliveredQty: 1120,
    rtoQty: 210,
    returnQty: 26,
    replacementQty: 4,
    grossSales: 540000,
    returnSales: -92000,
    netSales: 448000,
    mpFees: 91100,
    ordersSettlement: 356900,
    claimPayment: 1620,
    netSettlement: 358520,
    adsCost: 18500,
    adGstCredit: 3330,
    tcs: 2240,
    tds: 448,
    flipkartGstCredit: 9100,
    cogs: 224000,
    netPnl: 116020,
    ordersList: [],
  },
];

export default function PnlPage() {
  const router = useRouter();
  const {
    selectedAccountId,
    selectedAccount,
    dateQueryParams,
    selectedMonthLabel,
    dateMode,
    setSelectedMonth,
    setDateMode,
    setAvailableMonths,
  } = useAccount();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const m = sp.get("month");
    const mode = sp.get("mode");
    if (m && (m === "all" || /^\d{4}-\d{2}$/.test(m))) {
      setSelectedMonth(m);
    }
    if (mode === "order" || mode === "settlement") {
      setDateMode(mode);
    }
  }, [setSelectedMonth, setDateMode]);
  const [viewTab, setViewTab] = useState<"sku" | "ads">("sku");
  const [adsMode, setAdsMode] = useState<"sku" | "payment">("sku");
  const [platform, setPlatform] = useState<"all" | "flipkart" | "shopsy">("all");
  const [includeTax, setIncludeTax] = useState(false);
  const [showTaxCols, setShowTaxCols] = useState(false);
  const [hideUncosted, setHideUncosted] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [inspectRow, setInspectRow] = useState<SkuRow | null>(null);
  const [rows, setRows] = useState<SkuRow[]>([]);
  const [adsSummary, setAdsSummary] = useState<AdsSummary>({
    pal: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
    pca: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
  });
  const [topCampaigns, setTopCampaigns] = useState<TopCampaignItem[]>([]);
  const [topAdSkus, setTopAdSkus] = useState<TopAdSkuItem[]>([]);
  const [hasData, setHasData] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cohortMaturity, setCohortMaturity] = useState<{
    totalActiveOrders: number;
    settledOrders: number;
    pendingOrders: number;
    settledPct: number;
    payoutByMonth: { month: string; count: number; amount: number }[];
  } | null>(null);
  const [dataDiagnostics, setDataDiagnostics] = useState<DataDiagnostics | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciliationRow[]>([]);
  const [profitStatus, setProfitStatus] = useState<ProfitStatus | null>(null);
  const [pnlSummary, setPnlSummary] = useState<PnlSummary | null>(null);
  const [quickCostSku, setQuickCostSku] = useState<string | null>(null);
  const [quickProductCost, setQuickProductCost] = useState("");
  const [quickPackagingCost, setQuickPackagingCost] = useState("0");
  const [quickGstPct, setQuickGstPct] = useState("18");
  const [savingQuickCost, setSavingQuickCost] = useState(false);
  const [syncingMonth, setSyncingMonth] = useState(false);
  const pnlCacheRef = useRef<Map<string, any>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const applyPnlPayload = useCallback(
    (data: any) => {
      setHasData(Boolean(data.hasData));
      if (Array.isArray(data.availableMonths)) {
        setAvailableMonths(data.availableMonths);
      }
      if (data.hasData) {
        setRows(data.skuRows ?? []);
        setPnlSummary(data.summary ?? null);
        if (data.adsSummary) setAdsSummary(data.adsSummary);
        setTopCampaigns(data.topCampaigns ?? []);
        setTopAdSkus(data.topAdSkus ?? []);
        setCohortMaturity(data.cohortMaturity ?? null);
        setDataDiagnostics(data.dataDiagnostics ?? null);
        setReconciliation(data.reconciliation ?? []);
        setProfitStatus(data.profitStatus ?? null);
      } else {
        setRows([]);
        setPnlSummary(null);
        setAdsSummary({
          pal: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
          pca: { views: 0, clicks: 0, units: 0, spend: 0, revenue: 0 },
        });
        setTopCampaigns([]);
        setTopAdSkus([]);
        setCohortMaturity(null);
        setDataDiagnostics(null);
      }
    },
    [setAvailableMonths]
  );

  const loadPnl = useCallback(async () => {
    if (!selectedAccountId) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const key = `${selectedAccountId}|${adsMode}|${hideUncosted}|${platform}|${includeTax}|${dateQueryParams}`;
    const cached = pnlCacheRef.current.get(key);
    if (cached) {
      applyPnlPayload(cached);
      setLoading(false);
      setSyncingMonth(true);
    } else {
      setLoading(true);
      setSyncingMonth(false);
    }

    try {
      const res = await fetch(
        `/api/pnl?accountId=${selectedAccountId}&adsMode=${adsMode}&verifiedCostOnly=${hideUncosted}&platform=${platform}&includeTax=${includeTax}${dateQueryParams}`,
        { signal: ctrl.signal }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (ctrl.signal.aborted) return;
      pnlCacheRef.current.set(key, data);
      applyPnlPayload(data);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
        setSyncingMonth(false);
      }
    }
  }, [selectedAccountId, adsMode, hideUncosted, platform, includeTax, dateQueryParams, applyPnlPayload]);

  useEffect(() => {
    loadPnl();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadPnl]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.sku.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q)
    );
  }, [rows, query]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.grossSales += r.grossSales;
        acc.returnSales += Math.abs(r.returnSales);
        acc.netSales += r.netSales;
        acc.mpFees += Math.abs(r.mpFees);
        acc.ordersSettlement += r.ordersSettlement;
        acc.claimPayment += r.claimPayment;
        acc.netSettlement += r.netSettlement;
        acc.adsCost += r.adsCost;
        acc.adGstCredit += r.adGstCredit;
        acc.tcs += r.tcs;
        acc.tds += r.tds;
        acc.cogs += r.cogs ?? 0;
        acc.netPnl += r.netPnl ?? 0;
        acc.totalDispatched += r.totalDispatched;
        acc.deliveredQty += r.deliveredQty;
        acc.rtoQty += r.rtoQty;
        acc.returnQty += r.returnQty;
        acc.replacementQty += r.replacementQty;
        if (r.netPnl !== null) {
          if (r.netPnl >= 0) acc.profitSkus += 1;
          else acc.lossSkus += 1;
        }
        return acc;
      },
      {
        grossSales: 0,
        returnSales: 0,
        netSales: 0,
        mpFees: 0,
        ordersSettlement: 0,
        claimPayment: 0,
        netSettlement: 0,
        adsCost: 0,
        adGstCredit: 0,
        tcs: 0,
        tds: 0,
        cogs: 0,
        netPnl: 0,
        totalDispatched: 0,
        deliveredQty: 0,
        rtoQty: 0,
        returnQty: 0,
        replacementQty: 0,
        profitSkus: 0,
        lossSkus: 0,
      }
    );
  }, [filteredRows]);

  const marginGuardAlerts = useMemo(() => {
    return filteredRows
      .filter((r) => {
        const marginPctSku =
          r.netPnl !== null && r.netSales > 0
            ? (r.netPnl / r.netSales) * 100
            : null;
        const rtoRateSku =
          r.totalDispatched > 0
            ? ((r.rtoQty + r.returnQty) / r.totalDispatched) * 100
            : 0;
        const lowMargin = marginPctSku !== null && marginPctSku < 5;
        const highRto = rtoRateSku > 25;
        return lowMargin || highRto;
      })
      .map((r) => {
        const dispatched = Math.max(1, r.totalDispatched);
        const delivered = Math.max(1, r.deliveredQty);
        const avgPrice = r.grossSales > 0 ? r.grossSales / dispatched : 999;
        const unitCost = r.cogs !== null ? r.cogs / delivered : 420;
        const rtoRate = ((r.rtoQty + r.returnQty) / dispatched) * 100;
        const adsPerOrder = r.adsCost / dispatched;
        const marginPctSku =
          r.netPnl !== null && r.netSales > 0
            ? (r.netPnl / r.netSales) * 100
            : null;
        const delivRate = Math.max(0.1, (100 - rtoRate) / 100);
        const keepFactor = 1 - (14 * 1.18) / 100;
        const breakEvenPrice =
          keepFactor > 0
            ? (25 * 1.18 + 65 * 1.18 + unitCost + 25 + ((rtoRate / 100) * (65 + 75 + 25) + adsPerOrder) / delivRate) /
              keepFactor
            : avgPrice;
        return {
          sku: r.sku,
          marginPct: marginPctSku,
          rtoRate,
          avgPrice: Math.round(avgPrice),
          unitCost: Math.round(unitCost),
          adsPerOrder: Math.round(adsPerOrder),
          breakEvenPrice: Math.round(breakEvenPrice),
        };
      });
  }, [filteredRows]);

  const dispatchedBase = Math.max(1, totals.totalDispatched);
  const deliveredBase = Math.max(1, totals.deliveredQty);
  const deliveryPct = ((totals.deliveredQty / dispatchedBase) * 100).toFixed(1);
  const netMarginPct =
    totals.netSales > 0
      ? ((totals.netPnl / totals.netSales) * 100).toFixed(1)
      : "0.0";

  const waterfallData = [
    { name: "Gross", value: Math.round(totals.grossSales), fill: "#7c3aed" },
    { name: "Returns", value: Math.round(totals.returnSales), fill: "#f43f5e" },
    { name: "Net Sales", value: Math.round(totals.netSales), fill: "#6366f1" },
    { name: "MP Fees", value: Math.round(totals.mpFees), fill: "#f59e0b" },
    { name: "Ads", value: Math.round(totals.adsCost), fill: "#fb923c" },
    { name: "COGS", value: Math.round(totals.cogs), fill: "#64748b" },
    {
      name: "Net P&L",
      value: Math.round(Math.max(0, totals.netPnl)),
      fill: totals.netPnl >= 0 ? "#10b981" : "#e11d48",
    },
  ];

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<"excel" | "html" | "pdf">("excel");
  const [exportSkuFilter, setExportSkuFilter] = useState<"all" | "profitable" | "loss" | "costed" | "uncosted">("all");
  const [exportCols, setExportCols] = useState({
    units: true,
    grossReturns: true,
    netSalesSettlement: true,
    taxesFees: true,
    ads: true,
    cogs: true,
    netPnl: true,
  });

  const runExport = () => {
    const rowsToExport = filteredRows.filter((r) => {
      if (exportSkuFilter === "profitable") return r.netPnl !== null && r.netPnl > 0;
      if (exportSkuFilter === "loss") return r.netPnl !== null && r.netPnl < 0;
      if (exportSkuFilter === "costed") return r.cogs !== null;
      if (exportSkuFilter === "uncosted") return r.cogs === null;
      return true;
    });

    const accName = selectedAccount?.name ?? "Flipkart";
    const periodLabel = "Filtered_Period";

    if (exportFormat === "excel") {
      const wb = XLSX.utils.book_new();
      const pnlSheet = XLSX.utils.json_to_sheet(
        rowsToExport.map((r) => {
          const obj: Record<string, unknown> = { SKU: r.sku, "Product Name": r.productName };
          if (exportCols.units) {
            obj["Delivered"] = r.deliveredQty;
            obj["RTO"] = r.rtoQty;
            obj["Returns"] = r.returnQty;
          }
          if (exportCols.grossReturns) {
            obj["Gross Sales (INR)"] = r.grossSales;
            obj["Return Sales (INR)"] = r.returnSales;
          }
          if (exportCols.netSalesSettlement) {
            obj["Net Sales (INR)"] = r.netSales;
            obj["Orders Settlement (INR)"] = r.ordersSettlement;
            obj["SPF Claim (INR)"] = r.claimPayment;
            obj["Net Settlement (INR)"] = r.netSettlement;
          }
          if (exportCols.taxesFees) {
            obj["TCS (INR)"] = r.tcs;
            obj["TDS (INR)"] = r.tds;
            obj["Fee GST Credit (INR)"] = r.flipkartGstCredit;
            obj["Ads GST Credit (INR)"] = r.adGstCredit;
          }
          if (exportCols.ads) obj["Ads Cost (INR)"] = r.adsCost;
          if (exportCols.cogs) obj["COGS (INR)"] = r.cogs ?? "Missing";
          if (exportCols.netPnl) {
            obj["Net P&L (INR)"] = r.netPnl ?? "Unverified";
            obj["Margin %"] = r.netPnl !== null && r.netSales > 0 ? Number(((r.netPnl / r.netSales) * 100).toFixed(2)) : "-";
          }
          return obj;
        })
      );
      XLSX.utils.book_append_sheet(wb, pnlSheet, "SKU P&L");
      const adsSheet = XLSX.utils.json_to_sheet([
        { Type: "PAL (Product Ads)", ...adsSummary.pal },
        { Type: "PCA (Banner Ads)", ...adsSummary.pca },
      ]);
      XLSX.utils.book_append_sheet(wb, adsSheet, "Ads Summary");
      XLSX.writeFile(wb, `Nexton_PL_${accName}_${periodLabel}.xlsx`);
      setShowExportModal(false);
      return;
    }

    const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
    const totNetSales = rowsToExport.reduce((s, r) => s + r.netSales, 0);
    const totSettle = rowsToExport.reduce((s, r) => s + r.netSettlement, 0);
    const totAds = rowsToExport.reduce((s, r) => s + r.adsCost, 0);
    const totCogs = rowsToExport.reduce((s, r) => s + (r.cogs ?? 0), 0);
    const totPnl = rowsToExport.reduce((s, r) => s + (r.netPnl ?? 0), 0);

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Nexton P&L Report - ${esc(accName)}</title>
<style>
  body{font-family:Inter,system-ui,sans-serif;background:#f5f3ff;color:#1e1b4b;margin:0;padding:24px}
  .wrap{max-width:1200px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;box-shadow:0 10px 30px rgba(109,40,217,.08)}
  h1{margin:0 0 4px;font-size:22px;color:#4c1d95}
  .meta{font-size:12px;color:#64748b;margin-bottom:16px}
  .cards{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:18px}
  .card{background:#faf5ff;border:1px solid #e9d5ff;border-radius:12px;padding:12px}
  .card .k{font-size:10px;text-transform:uppercase;color:#6b7280;font-weight:700}
  .card .v{font-size:18px;font-weight:800;margin-top:4px;color:#1e1b4b}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th{background:#7c3aed;color:#fff;text-align:left;padding:8px 10px;font-size:11px;white-space:nowrap}
  td{padding:7px 10px;border-bottom:1px solid #ede9fe;white-space:nowrap}
  tr:nth-child(even){background:#faf5ff}
  .pos{color:#059669;font-weight:700} .neg{color:#e11d48;font-weight:700}
  @media print{body{background:#fff;padding:0}.wrap{box-shadow:none}}
</style></head><body><div class="wrap">
  <h1>Nexton P&amp;L Report — ${esc(accName)}</h1>
  <div class="meta">Period: <b>${esc(periodLabel)}</b> • Filter: <b>${esc(exportSkuFilter)}</b> • SKUs: <b>${rowsToExport.length}</b> • Generated: ${new Date().toLocaleString("en-IN")}</div>
  <div class="cards">
    <div class="card"><div class="k">Net Sales</div><div class="v">${fmt(totNetSales)}</div></div>
    <div class="card"><div class="k">Net Settlement</div><div class="v">${fmt(totSettle)}</div></div>
    <div class="card"><div class="k">Ads Spend</div><div class="v">${fmt(totAds)}</div></div>
    <div class="card"><div class="k">COGS</div><div class="v">${fmt(totCogs)}</div></div>
    <div class="card"><div class="k">Verified Net P&amp;L</div><div class="v ${totPnl >= 0 ? "pos" : "neg"}">${fmt(totPnl)}</div></div>
  </div>
  <table><thead><tr>
    <th>SKU</th><th>Product</th>
    ${exportCols.units ? "<th>Deliv / RTO / Ret</th>" : ""}
    ${exportCols.grossReturns ? "<th>Gross</th><th>Returns</th>" : ""}
    ${exportCols.netSalesSettlement ? "<th>Net Sales</th><th>Settlement</th>" : ""}
    ${exportCols.taxesFees ? "<th>TCS/TDS/FeeGST</th><th>Ads GST</th>" : ""}
    ${exportCols.ads ? "<th>Ads</th>" : ""}
    ${exportCols.cogs ? "<th>COGS</th>" : ""}
    ${exportCols.netPnl ? "<th>Net P&amp;L</th>" : ""}
  </tr></thead><tbody>
  ${rowsToExport.map((r) => `<tr>
    <td><b>${esc(r.sku)}</b></td><td>${esc(r.productName)}</td>
    ${exportCols.units ? `<td>${r.deliveredQty} / ${r.rtoQty} / ${r.returnQty}</td>` : ""}
    ${exportCols.grossReturns ? `<td>${fmt(r.grossSales)}</td><td>${fmt(r.returnSales)}</td>` : ""}
    ${exportCols.netSalesSettlement ? `<td>${fmt(r.netSales)}</td><td>${fmt(r.netSettlement)}</td>` : ""}
    ${exportCols.taxesFees ? `<td>${fmt(r.tcs + r.tds + r.flipkartGstCredit)}</td><td>${fmt(r.adGstCredit)}</td>` : ""}
    ${exportCols.ads ? `<td>${fmt(r.adsCost)}</td>` : ""}
    ${exportCols.cogs ? `<td>${r.cogs !== null ? fmt(r.cogs) : "Missing"}</td>` : ""}
    ${exportCols.netPnl ? `<td class="${(r.netPnl ?? 0) >= 0 ? "pos" : "neg"}">${r.netPnl !== null ? fmt(r.netPnl) : "Unverified"}</td>` : ""}
  </tr>`).join("")}
  </tbody></table>
</div></body></html>`;

    if (exportFormat === "html") {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Nexton_PL_${accName}_${periodLabel}.html`;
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
    <div className="w-full space-y-4">
      <FadeIn className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              SKU-Wise P&amp;L &amp; Tax Analytics
            </h1>
            {!hasData && (
              <span className="text-[11px] font-bold bg-violet-100/90 text-violet-700 border border-violet-200 px-2.5 py-0.5 rounded-full">
                Preview Mode
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Nexton Original Waterfall, Efficiency Metrics, Smooth Pagination &amp; Order-ID Drilldown.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl glass-panel p-1 text-xs font-bold">
            <button
              onClick={() => setViewTab("sku")}
              className={cn(
                "px-3 py-1.5 rounded-lg transition cursor-pointer",
                viewTab === "sku"
                  ? "bg-violet-600 text-white shadow-xs"
                  : "text-slate-600"
              )}
            >
              SKU P&amp;L
            </button>
            <button
              onClick={() => setViewTab("ads")}
              className={cn(
                "px-3 py-1.5 rounded-lg transition cursor-pointer",
                viewTab === "ads"
                  ? "bg-violet-600 text-white shadow-xs"
                  : "text-slate-600"
              )}
            >
              Ads (PAL / PCA)
            </button>
          </div>

          <div className="inline-flex rounded-xl glass-panel p-1 text-xs font-bold">
            {(["all", "flipkart", "shopsy"] as const).map((p) => (
              <button
                key={p}
                onClick={() => {
                  setPlatform(p);
                  setPage(1);
                }}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg capitalize transition cursor-pointer",
                  platform === p
                    ? "bg-violet-600 text-white"
                    : "text-slate-600"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIncludeTax((v) => !v)}
            className={cn(
              "rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer",
              includeTax
                ? "bg-violet-600 text-white"
                : "glass-panel text-slate-700"
            )}
          >
            {includeTax ? "With Tax" : "Without Tax"}
          </button>

          <button
            onClick={() => setShowTaxCols((v) => !v)}
            className={cn(
              "rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer",
              showTaxCols
                ? "bg-violet-100 text-violet-800 border border-violet-300"
                : "glass-panel text-slate-700"
            )}
          >
            {showTaxCols ? "Hide Tax Cols" : "+ TCS / TDS / GST"}
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/20 hover:scale-[1.02] transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Report
          </button>
          {showExportModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-violet-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Export P&amp;L Report</h3>
                  <button onClick={() => setShowExportModal(false)} className="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">1. Choose Format</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(["excel", "html", "pdf"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => setExportFormat(fmt)}
                        className={cn(
                          "rounded-xl py-2 text-xs font-bold border transition cursor-pointer uppercase",
                          exportFormat === fmt ? "bg-violet-600 text-white border-violet-600" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-violet-50"
                        )}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">2. SKU Filter</div>
                  <select
                    value={exportSkuFilter}
                    onChange={(e) => setExportSkuFilter(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    <option value="all">All SKUs ({filteredRows.length})</option>
                    <option value="profitable">Profitable SKUs Only</option>
                    <option value="loss">Loss-Making SKUs Only</option>
                    <option value="costed">Costed SKUs Only</option>
                    <option value="uncosted">Uncosted SKUs Only</option>
                  </select>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">3. Parameters to Include</div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {([
                      ["units", "Units (Deliv/RTO/Ret)"],
                      ["grossReturns", "Gross & Returns"],
                      ["netSalesSettlement", "Net Sales & Settlement"],
                      ["taxesFees", "TCS / TDS / GST"],
                      ["ads", "Ads Spend"],
                      ["cogs", "COGS"],
                      ["netPnl", "Net P&L & Margin"],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={exportCols[key]}
                          onChange={(e) => setExportCols((p) => ({ ...p, [key]: e.target.checked }))}
                          className="accent-violet-600"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <button
                  onClick={runExport}
                  className="w-full rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] py-2.5 text-xs font-bold text-white shadow-md hover:opacity-95 transition cursor-pointer"
                >
                  Download {exportFormat.toUpperCase()} Report
                </button>
              </div>
            </div>
          )}
        </div>
      </FadeIn>

      {/* Secondary Filter Bar */}
      {viewTab === "sku" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl glass-panel p-1 text-xs font-bold">
              <button
                onClick={() => setAdsMode("sku")}
                className={cn(
                  "px-3 py-1.5 rounded-lg transition cursor-pointer",
                  adsMode === "sku"
                    ? "bg-violet-600 text-white"
                    : "text-slate-600"
                )}
              >
                SKU-wise Ads
              </button>
              <button
                onClick={() => setAdsMode("payment")}
                className={cn(
                  "px-3 py-1.5 rounded-lg transition cursor-pointer",
                  adsMode === "payment"
                    ? "bg-violet-600 text-white"
                    : "text-slate-600"
                )}
              >
                Payment Ads (Pro-rata)
              </button>
            </div>

            <button
              onClick={() => {
                setHideUncosted((v) => !v);
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer",
                hideUncosted
                  ? "bg-violet-100 text-violet-800 border border-violet-300"
                  : "glass-panel text-slate-600"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {hideUncosted ? "Verified Costed Only" : "Show All SKUs"}
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU..."
              className="w-full rounded-xl glass-panel pl-8 pr-3 py-1.5 text-xs outline-none focus:border-violet-400"
            />
          </div>
        </div>
      )}

      {/* Optimistic Loading Pill */}
      {(loading || syncingMonth) && (
        <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2.5 text-xs font-bold text-violet-800 border-l-4 border-l-violet-600">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600 animate-ping" />
            <span>
              {syncingMonth
                ? `Loaded cached ${selectedMonthLabel} • verifying latest Turso figures...`
                : `Calculating ${selectedMonthLabel} SKU P&L, 3D Funnel & Cost Sheet...`}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-violet-600 animate-pulse">
            Optimistic UI
          </span>
        </div>
      )}

      {/* Smart Data Completeness & Upload Guidance */}
      {hasData && (
        <SmartDataAlert diagnostics={dataDiagnostics} monthLabel={selectedMonthLabel} />
      )}

      {/* Uncosted SKUs quick list with 1-click inline Quick Cost entry */}
      {hasData && (() => {
        const uncostedRows = rows
          .filter((r) => r.cogs === null)
          .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0));
        const uncostedAll = Array.from(new Set(uncostedRows.map((r) => r.sku)));
        if (uncostedAll.length === 0) return null;

        const handleQuickSave = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!selectedAccountId || !quickCostSku || savingQuickCost) return;
          const pCost = Number(quickProductCost);
          if (!Number.isFinite(pCost) || pCost <= 0) return;
          setSavingQuickCost(true);
          try {
            const res = await fetch("/api/cost-sheet", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                accountId: selectedAccountId,
                items: [
                  {
                    sku: quickCostSku,
                    productCost: pCost,
                    packagingCost: Number(quickPackagingCost || 0),
                    sellingGstPct: Number(quickGstPct || 18),
                    purchaseGstPct: Number(quickGstPct || 18),
                    packagingGstPct: 18,
                  },
                ],
              }),
            });
            if (res.ok) {
              pnlCacheRef.current.clear();
              setQuickCostSku(null);
              setQuickProductCost("");
              await loadPnl();
            }
          } finally {
            setSavingQuickCost(false);
          }
        };

        return (
          <div className="mt-3 glass-panel rounded-2xl px-4 py-3 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-800">
                Uncosted SKUs ({uncostedAll.length}) — sorted by highest sales; click any SKU for 1-click Quick Cost
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {uncostedAll.slice(0, 20).map((sku) => (
                <button
                  key={sku}
                  type="button"
                  onClick={() => {
                    setQuickCostSku(sku);
                    setQuickProductCost("");
                  }}
                  className={cn(
                    "rounded-lg border px-2 py-0.5 font-mono text-[10px] transition cursor-pointer",
                    quickCostSku === sku
                      ? "bg-violet-600 border-violet-600 text-white font-bold"
                      : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                  )}
                >
                  {sku}
                </button>
              ))}
              {uncostedAll.length > 20 && (
                <span className="text-[10px] text-slate-500">+{uncostedAll.length - 20} more</span>
              )}
            </div>
            {quickCostSku && (
              <form onSubmit={handleQuickSave} className="flex flex-wrap items-center gap-2 rounded-xl bg-violet-50/80 border border-violet-200 p-2.5">
                <span className="font-mono font-bold text-violet-900 text-[11px]">{quickCostSku}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={quickProductCost}
                  onChange={(e) => setQuickProductCost(e.target.value)}
                  placeholder="Product Cost ₹"
                  className="w-28 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold outline-none focus:border-violet-500"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={quickPackagingCost}
                  onChange={(e) => setQuickPackagingCost(e.target.value)}
                  placeholder="Packing ₹"
                  className="w-24 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold outline-none focus:border-violet-500"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={quickGstPct}
                  onChange={(e) => setQuickGstPct(e.target.value)}
                  placeholder="GST %"
                  className="w-20 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={savingQuickCost}
                  className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-3 py-1 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {savingQuickCost ? "Saving..." : "Save & Recalculate"}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickCostSku(null)}
                  className="rounded-lg text-slate-500 hover:text-slate-800 px-2 py-1 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>
        );
      })()}

      {/* Settlement formula (Flipkart guide logic) */}
      {hasData && (
        <div className="mt-4 glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Bank Settlement Formula (Guide logic)</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Formula: <span className="font-mono">Sale + Offer + MyShare + Add-ons + MarketplaceFee(-) + Taxes(-) + OfferAdj + SPF + Refund(-) = Bank Net</span></p>
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
              <span>Orders Settlement (pre-Ads): <span className="font-bold text-slate-800">{formatINR(pnlSummary?.netSettlement ?? totals.netSettlement)}</span></span>
              {pnlSummary?.hasAccountAdjustments && (
                <span>Actual Bank Cash (NEFT): <span className="font-extrabold text-emerald-700">{formatINR(pnlSummary.actualBankCash ?? totals.netSettlement)}</span></span>
              )}
              {pnlSummary?.hasAccountAdjustments && (
                <span>Actual Earnings: <span className="font-extrabold text-violet-700">{formatINR(pnlSummary.actualEarnings ?? totals.netSettlement)}</span></span>
              )}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px]">
            {(() => {
              const s = pnlSummary as any;
              const sale = Number(s?.saleAmountSettled ?? 0);
              const offer = Number(s?.totalOfferAmount ?? 0);
              const myShare = Number(s?.myShare ?? 0);
              const addons = Number(s?.customerAddons ?? 0);
              const mpFees = Number(s?.mpFees ?? totals.mpFees ?? 0);
              const taxes = Number(s?.taxesTotal ?? ((s?.gstOnFees ?? 0) - (s?.tcs ?? totals.tcs ?? 0) - (s?.tds ?? totals.tds ?? 0)));
              const offerAdj = Number(s?.offerAdjustments ?? 0);
              const spf = Number(s?.claimPayment ?? totals.claimPayment ?? 0);
              const refund = Number(s?.refundAmountSettled ?? 0);
              const bank = Number(pnlSummary?.netSettlement ?? totals.netSettlement ?? 0);
              const explained = sale + offer + myShare + addons - Math.abs(mpFees) - taxes + offerAdj + spf + refund;
              return [
                ["Sale Amount", sale, "text-slate-700"],
                ["Total Offer", offer, "text-slate-700"],
                ["My Share (seller discount)", myShare, "text-rose-600"],
                ["Customer Add-ons", addons, "text-slate-700"],
                ["Marketplace Fee (-)", -Math.abs(mpFees), "text-rose-600"],
                ["Taxes (-) net of credits", -taxes, "text-rose-600"],
                ["Offer Adjustments", offerAdj, "text-slate-700"],
                ["SPF/Protection Fund", spf, "text-emerald-700"],
                ["Refund (-)", refund, "text-rose-600"],
                ["Other / not captured", bank - explained, "text-slate-700 font-bold"],
              ] as const;
            })().map(([label, value, cls]) => (
              <div key={String(label)} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                <div className="text-[10px] font-semibold text-slate-500">{label as string}</div>
                <div className={"mt-0.5 font-bold " + (cls as string)}>{formatINR(Number(value) || 0)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">
            {pnlSummary?.hasAccountAdjustments
              ? `Account-level NEFT passbook deductions: Wallet Ads ${formatINR(-(pnlSummary.walletAdsCost ?? 0))} + Ads GST ${formatINR(-(pnlSummary.walletAdsGst ?? 0))} (ITC) + Fines ${formatINR(pnlSummary.accountFines ?? 0)} = Actual Bank Cash ${formatINR(pnlSummary.actualBankCash ?? totals.netSettlement)}.`
              : "If components are 0 for older imports, re-import payment files once (new parser captures them). Net Sales is order-value based; Bank Net is cash-settled (timing/add-ons/SPF/fee reversals can make it higher/lower)."}
          </p>
        </div>
      )}

      {/* P&L ladder (ex-GST estimate, guide logic) */}
      {hasData && pnlSummary && (
        <div className="mt-4 glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-bold text-slate-800">P&amp;L Ladder (ex-GST estimate)</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Guide accounting view. Verified cash profit stays the truth above; this ladder shows the ex-GST contribution estimate.</p>
            </div>
          </div>
          <div className="mt-3 space-y-1 text-[11px] max-w-xl">
            {(() => {
              const s = pnlSummary as any;
              const gross = Number(s?.grossSales ?? totals.grossSales ?? 0);
              const returns = -Math.abs(Number(s?.returnSales ?? totals.returnSales ?? 0));
              const netIncl = gross + returns;
              const estOutGst = Number(s?.estimatedOutputGst ?? 0);
              const netExGst = netIncl - estOutGst;
              const spfClaims = Number(s?.claimPayment ?? 0);
              const fees = -Math.abs(Number(s?.mpFees ?? totals.mpFees ?? 0));
              const ads = -Math.abs(Number(s?.adsCost ?? totals.adsCost ?? 0));
              const cogs = -Math.abs(Number(s?.cogs ?? totals.cogs ?? 0));
              const contribution = netExGst + spfClaims + fees + ads + cogs;
              const rows2: [string, number, string?][] = [
                ["Gross accounted sales (incl GST & offers)", gross],
                ["Returns / refunds", returns],
                ["Accounted net sales (Seller Price, incl GST)", netIncl, "font-semibold"],
                ["Est. GST inside selling price (not income)", -estOutGst],
                ["Net revenue (ex-GST est.)", netExGst, "font-semibold"],
                ["SPF claim payouts / rewards", spfClaims],
                ["Marketplace fees (ex-GST)", fees],
                ["Ads (ex-GST)", ads],
                ["COGS incl. return/RTO loss", cogs],
                ["Contribution profit (est.)", contribution, "font-bold"],
              ];
              return rows2.map(([label, value, cls]) => (
                <div key={label} className={"flex justify-between border-b border-slate-100 py-1 " + (cls ?? "")}>
                  <span className="text-slate-600">{label}</span>
                  <span className={value < 0 ? "text-rose-600" : "text-emerald-700"}>{formatINR(value)}</span>
                </div>
              ));
            })()}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">TCS, TDS and GST on fees/ads are credits, not costs, so they are excluded from the ladder (as in the guide). Return Loss % in the cost sheet is the non-resellable share - set it to 0 if returns go back to stock.</p>
        </div>
      )}

      {/* Profit status + Reconciliation (Phase 2) */}
      {hasData && (profitStatus || reconciliation.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Profit status (truth label)</div>
            <div className={cn(
              "inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold",
              profitStatus?.level === "verified" ? "bg-emerald-100 text-emerald-800" :
              profitStatus?.level === "partial" ? "bg-amber-100 text-amber-800" :
              "bg-sky-100 text-sky-800"
            )}>
              {profitStatus?.label ?? "Unknown"}
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <strong>Verified Net Profit</strong> is ex-GST &amp; tax-credit adjusted: <span className="font-mono">Bank Settlement + TCS + TDS + Fee GST &minus; Output GST &minus; Ads &minus; COGS</span> (only for SKUs with cost).
            </p>
            <p className="text-[10px] text-slate-500 mt-1">
              <strong>Accounted Net Sales:</strong> includes Buyer Cash + Flipkart-funded Offers &minus; Seller Share + Add-ons (matching Flipkart&apos;s Profit &amp; Loss Report). Use <span className="font-semibold">Order Cohort</span> vs <span className="font-semibold">Settlement Month</span> to compare by order month vs bank passbook.
            </p>
            {profitStatus?.reasons?.length ? (
              <ul className="text-[11px] text-slate-700 list-disc pl-4 space-y-0.5">
                {profitStatus.reasons.map((r,i)=>(<li key={i}>{r}</li>))}
              </ul>
            ) : <div className="text-[11px] text-emerald-700">No blocking accuracy issues detected for this view.</div>}
          </div>

          <div className="xl:col-span-8 glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Reconciliation (order month)</div>
                <p className="text-[11px] text-slate-500">Compare order net vs bank-settled amount and fee breakup. Mismatches/pending rows mean profit is not final.</p>
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-[11px] min-w-[760px]">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-violet-100">
                    <th className="py-1.5 pr-2">Month</th>
                    <th className="py-1.5 pr-2 text-right">Order Net</th>
                    <th className="py-1.5 pr-2 text-right">Bank Net (settled)</th>
                    <th className="py-1.5 pr-2 text-right">Fees+GST</th>
                    <th className="py-1.5 pr-2 text-right">TCS/TDS</th>
                    <th className="py-1.5 pr-2 text-right">Settled/Orders</th>
                    <th className="py-1.5 pr-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reconciliation.map((r) => (
                    <tr key={r.month} className="border-b border-slate-100/80">
                      <td className="py-1.5 pr-2 font-semibold text-slate-800">{formatMonthLabel(r.month)}</td>
                      <td className="py-1.5 pr-2 text-right font-mono">{formatINR(r.orderNet,0)}</td>
                      <td className="py-1.5 pr-2 text-right font-mono">{formatINR(r.bankNet,0)}</td>
                      <td className="py-1.5 pr-2 text-right font-mono">{formatINR(r.marketplaceFees + r.gstOnFees,0)}</td>
                      <td className="py-1.5 pr-2 text-right font-mono">{formatINR(r.tcs + r.tds,0)}</td>
                      <td className="py-1.5 pr-2 text-right">{r.settledOrderCount}/{r.activeOrderCount}</td>
                      <td className="py-1.5 pr-2">
                        <span className={cn("px-2 py-0.5 rounded-full font-bold",
                          r.status==="ok" ? "bg-emerald-100 text-emerald-800" :
                          r.status==="missing_fee_breakup" ? "bg-amber-100 text-amber-800" :
                          r.status==="pending_settlement" ? "bg-sky-100 text-sky-800" : "bg-slate-100 text-slate-600"
                        )}>{r.status.replaceAll("_"," ")}</span>
                        <span className="ml-2 text-slate-500">{r.note}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Cohort Maturity Pill */}
      {hasData && cohortMaturity && cohortMaturity.totalActiveOrders > 0 && (
        <div className="glass-panel rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-violet-700 bg-violet-100/80 px-2.5 py-0.5 rounded-full">
              {selectedMonthLabel} • {dateMode === "order" ? "Order Cohort" : "Settlement Month"}
            </span>
            <span className="font-semibold text-slate-800">
              {cohortMaturity.settledOrders}/{cohortMaturity.totalActiveOrders} Settled ({cohortMaturity.settledPct.toFixed(1)}%)
            </span>
            {cohortMaturity.pendingOrders > 0 && (
              <span className="font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full">
                {cohortMaturity.pendingOrders} Pending
              </span>
            )}
          </div>
          {cohortMaturity.payoutByMonth.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="text-slate-500">Payouts:</span>
              {cohortMaturity.payoutByMonth.map((pm) => (
                <span key={pm.month} className="glass-subtle rounded-lg px-2 py-0.5 font-semibold text-slate-700">
                  {formatMonthLabel(pm.month)}: {pm.count}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3D Three.js Funnel + Efficiency Bento */}
      {viewTab === "sku" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <HoverCard className="lg:col-span-6 p-5">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  3D Interactive Financial Funnel
                </h2>
                <p className="text-[11px] text-slate-500">
                  Move cursor over 3D funnel to inspect • Live WebGL
                </p>
              </div>
              <span className="text-xs font-bold bg-violet-100 text-violet-800 px-2.5 py-1 rounded-full">
                {netMarginPct}% Net Margin
              </span>
            </div>
            <Funnel3D
              grossSales={totals.grossSales}
              returnSales={totals.returnSales}
              netSales={totals.netSales}
              mpFees={totals.mpFees}
              netSettlement={totals.netSettlement}
              netPnl={totals.netPnl}
            />
          </HoverCard>

          <HoverCard className="lg:col-span-6 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-violet-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Unit &amp; Profit Efficiency
                </h2>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-1 rounded-full">
                {deliveryPct}% Delivered
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Profitable SKUs
                </div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                  {totals.profitSkus}
                </div>
              </div>
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Loss-Making SKUs
                </div>
                <div className="text-2xl font-extrabold text-rose-600 mt-1">
                  {totals.lossSkus}
                </div>
              </div>
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Total Dispatched
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">
                  {totals.totalDispatched.toLocaleString("en-IN")}
                </div>
              </div>
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Avg P/L / Delivered
                </div>
                <div className="text-lg font-extrabold text-violet-700 mt-1">
                  {formatINR(totals.netPnl / deliveredBase, 2)}
                </div>
              </div>
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Avg Ads / Delivered
                </div>
                <div className="text-lg font-extrabold text-amber-600 mt-1">
                  {formatINR(totals.adsCost / deliveredBase, 2)}
                </div>
              </div>
              <div className="rounded-2xl glass-subtle p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  RTO + Return Units
                </div>
                <div className="text-lg font-extrabold text-rose-600 mt-1">
                  {(totals.rtoQty + totals.returnQty).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </HoverCard>
        </div>
      )}

      {viewTab === "ads" ? (
        <div className="space-y-4">
          {/* 6 Ads & ROI KPI Cards */}
          {(() => {
            const totalViews = adsSummary.pal.views + adsSummary.pca.views;
            const totalClicks = adsSummary.pal.clicks + adsSummary.pca.clicks;
            const totalUnits = adsSummary.pal.units + adsSummary.pca.units;
            const totalSpend = adsSummary.pal.spend + adsSummary.pca.spend;
            const totalRev = adsSummary.pal.revenue + adsSummary.pca.revenue;
            const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(2) : "0.00";
            const cvr = totalClicks > 0 ? ((totalUnits / totalClicks) * 100).toFixed(2) : "0.00";
            const roi = totalSpend > 0 ? (totalRev / totalSpend).toFixed(2) : "0.00";
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                <HoverCard className="p-4">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Views</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">
                    {totalViews.toLocaleString("en-IN")}
                  </div>
                </HoverCard>
                <HoverCard className="p-4">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Clicks (CTR {ctr}%)</div>
                  <div className="text-xl font-extrabold text-violet-700 mt-1">
                    {totalClicks.toLocaleString("en-IN")}
                  </div>
                </HoverCard>
                <HoverCard className="p-4">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Units Sold</div>
                  <div className="text-xl font-extrabold text-emerald-600 mt-1">
                    {totalUnits.toLocaleString("en-IN")}
                  </div>
                </HoverCard>
                <HoverCard className="p-4">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Ad Spend</div>
                  <div className="text-xl font-extrabold text-amber-600 mt-1">
                    {formatINR(totalSpend, 0)}
                  </div>
                </HoverCard>
                <HoverCard className="p-4">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Ad Revenue</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">
                    {formatINR(totalRev, 0)}
                  </div>
                </HoverCard>
                <HoverCard className="p-4 bg-gradient-to-br from-white/85 to-emerald-50/70">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Avg ROI / True CVR</div>
                  <div className="text-xl font-extrabold text-emerald-600 mt-1">
                    {roi}x <span className="text-xs font-bold text-slate-500">({cvr}%)</span>
                  </div>
                </HoverCard>
              </div>
            );
          })()}

          {/* PAL vs PCA Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: "PAL (Product Level Ads)", data: adsSummary.pal },
              { title: "PCA (Banner / Brand Ads)", data: adsSummary.pca },
            ].map((block) => {
              const ctr =
                block.data.views > 0
                  ? ((block.data.clicks / block.data.views) * 100).toFixed(2)
                  : "0.00";
              const cvr =
                block.data.clicks > 0
                  ? ((block.data.units / block.data.clicks) * 100).toFixed(2)
                  : "0.00";
              const roi =
                block.data.spend > 0
                  ? (block.data.revenue / block.data.spend).toFixed(2)
                  : "0.00";
              return (
                <HoverCard key={block.title} className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Megaphone className="h-4 w-4 text-violet-600" />
                      {block.title}
                    </div>
                    <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
                      ROI: {roi}x
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="glass-subtle rounded-xl p-3">
                      <span className="text-slate-500">Views</span>
                      <div className="font-bold text-base mt-1">
                        {block.data.views.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="glass-subtle rounded-xl p-3">
                      <span className="text-slate-500">Clicks (CTR {ctr}%)</span>
                      <div className="font-bold text-base mt-1">
                        {block.data.clicks.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="glass-subtle rounded-xl p-3">
                      <span className="text-slate-500">Units (CVR {cvr}%)</span>
                      <div className="font-bold text-base mt-1">
                        {block.data.units.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="glass-subtle rounded-xl p-3 col-span-1">
                      <span className="text-slate-500">Ad Spend</span>
                      <div className="font-bold text-base text-amber-700 mt-1">
                        {formatINR(block.data.spend, 0)}
                      </div>
                    </div>
                    <div className="glass-subtle rounded-xl p-3 col-span-2">
                      <span className="text-slate-500">Attributed Revenue</span>
                      <div className="font-bold text-base text-emerald-600 mt-1">
                        {formatINR(block.data.revenue, 0)}
                      </div>
                    </div>
                  </div>
                </HoverCard>
              );
            })}
          </div>

          {/* Top Performing Campaigns & Top Performing Ad SKUs */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <HoverCard className="overflow-hidden">
              <div className="px-4 py-3 border-b border-white/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-sm text-slate-900">Top Performing Campaigns</span>
                {(() => {
                  const zeroSpend = topCampaigns
                    .filter((c) => c.spend > 0 && c.revenue <= 0)
                    .reduce((a, c) => a + c.spend, 0);
                  return zeroSpend > 0 ? (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                      {formatINR(zeroSpend, 0)} spend with zero sales
                    </span>
                  ) : null;
                })()}
              </div>
              <div className="overflow-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-violet-100/95 text-[11px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Campaign</th>
                      <th className="px-3 py-2.5 text-right">Clicks</th>
                      <th className="px-3 py-2.5 text-right">Units</th>
                      <th className="px-3 py-2.5 text-right">Spend</th>
                      <th className="px-3 py-2.5 text-right">Revenue</th>
                      <th className="px-3 py-2.5 text-right">ROI</th>
                      <th className="px-3 py-2.5 text-right">ACoS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-100/60">
                    {topCampaigns.slice(0, 25).map((c, idx) => (
                      <tr key={`${c.campaignName}-${idx}`} className="hover:bg-white/60">
                        <td className="px-3 py-2 font-semibold text-slate-900">{c.campaignName}</td>
                        <td className="px-3 py-2 text-right">{c.clicks.toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2 text-right">{c.units}</td>
                        <td className="px-3 py-2 text-right text-amber-700">{formatINR(c.spend, 0)}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-600">{formatINR(c.revenue, 0)}</td>
                        <td className="px-3 py-2 text-right font-extrabold">{c.roi.toFixed(2)}x</td>
                        <td className="px-3 py-2 text-right">{c.revenue > 0 ? ((c.spend / c.revenue) * 100).toFixed(0) + "%" : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </HoverCard>

            <HoverCard className="overflow-hidden">
              <div className="px-4 py-3 border-b border-white/60 font-bold text-sm text-slate-900">
                Top Performing Ad Products (SKUs)
              </div>
              <div className="overflow-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-violet-100/95 text-[11px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">SKU</th>
                      <th className="px-3 py-2.5 text-right">Clicks</th>
                      <th className="px-3 py-2.5 text-right">Units</th>
                      <th className="px-3 py-2.5 text-right">Spend</th>
                      <th className="px-3 py-2.5 text-right">Revenue</th>
                      <th className="px-3 py-2.5 text-right">ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-100/60">
                    {topAdSkus.slice(0, 25).map((s, idx) => (
                      <tr key={`${s.sku}-${idx}`} className="hover:bg-white/60">
                        <td className="px-3 py-2 font-semibold text-slate-900">{s.sku}</td>
                        <td className="px-3 py-2 text-right">{s.clicks.toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2 text-right">{s.units}</td>
                        <td className="px-3 py-2 text-right text-amber-700">{formatINR(s.spend, 0)}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-600">{formatINR(s.revenue, 0)}</td>
                        <td className="px-3 py-2 text-right font-extrabold">{s.roi.toFixed(2)}x</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </HoverCard>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Part 2 #3: Smart Loss & RTO Triggers (Margin Guard) */}
          {marginGuardAlerts.length > 0 && (
            <HoverCard className="p-4 border-l-4 border-l-rose-500 bg-rose-50/40 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                    Margin Guard — Smart Loss &amp; RTO Triggers ({marginGuardAlerts.length})
                  </h3>
                  <span className="text-[11px] text-slate-600">
                    Flags SKUs with Net Margin &lt; 5% or Return/RTO &gt; 25%
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {marginGuardAlerts.slice(0, 6).map((a) => (
                  <div
                    key={a.sku}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/85 border border-rose-100 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 truncate">
                        {a.sku}
                      </div>
                      <div className="text-[11px] text-slate-600 flex flex-wrap gap-2">
                        {a.marginPct !== null && a.marginPct < 5 && (
                          <span className="text-rose-600 font-bold">
                            Margin {a.marginPct.toFixed(1)}%
                          </span>
                        )}
                        {a.rtoRate > 25 && (
                          <span className="text-amber-700 font-bold">
                            RTO {a.rtoRate.toFixed(0)}%
                          </span>
                        )}
                        <span className="text-slate-500">
                          Break-even: <strong>₹{a.breakEvenPrice}</strong>
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        router.push(
                          `/simulator?sku=${encodeURIComponent(a.sku)}&price=${a.avgPrice}&cost=${a.unitCost}&rto=${Math.round(a.rtoRate)}&ads=${a.adsPerOrder}`
                        )
                      }
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      <Calculator className="h-3 w-3" />
                      Fix Price
                    </button>
                  </div>
                ))}
              </div>
            </HoverCard>
          )}

        <HoverCard className="overflow-hidden">
          <div className="overflow-auto max-h-[60vh]">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-violet-100/95 backdrop-blur-md border-b border-white/70 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3.5">SKU</th>
                  <th className="px-4 py-3.5 text-right">Deliv / RTO</th>
                  <th className="px-4 py-3.5 text-right">Net Sales</th>
                  <th className="px-4 py-3.5 text-right">Settlement + SPF</th>
                  <th className="px-4 py-3.5 text-right">Ads Cost</th>
                  {showTaxCols && (
                    <>
                      <th className="px-4 py-3.5 text-right">TCS</th>
                      <th className="px-4 py-3.5 text-right">TDS</th>
                      <th className="px-4 py-3.5 text-right">Ads GST ITC</th>
                    </>
                  )}
                  <th className="px-4 py-3.5 text-right">COGS</th>
                  <th className="px-4 py-3.5 text-right">Net P&amp;L</th>
                  <th className="px-4 py-3.5 text-center">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/60">
                <tr className="bg-violet-50/90 font-extrabold text-slate-900 border-b-2 border-violet-200">
                  <td className="px-4 py-3">TOTAL ({filteredRows.length} SKUs)</td>
                  <td className="px-4 py-3 text-right text-xs">
                    <span className="text-emerald-700">{totals.deliveredQty}</span>{" "}
                    / <span className="text-amber-700">{totals.rtoQty}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatINR(totals.netSales, 0)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatINR(totals.netSettlement, 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-amber-700">
                    -{formatINR(totals.adsCost, 0)}
                  </td>
                  {showTaxCols && (
                    <>
                      <td className="px-4 py-3 text-right text-xs">
                        {formatINR(totals.tcs, 0)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        {formatINR(totals.tds, 0)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-emerald-700">
                        {formatINR(totals.adGstCredit, 0)}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3 text-right">
                    {formatINR(totals.cogs, 0)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right ${
                      totals.netPnl >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {formatINR(totals.netPnl, 0)}
                  </td>
                  <td className="px-4 py-3 text-center text-xs text-slate-400">-</td>
                </tr>

                {pagedRows.map((row, idx) => (
                  <tr
                    key={`${row.sku}-${idx}`}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{row.sku}</div>
                      <div className="text-xs text-slate-500">
                        {row.productName || "-"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-xs">
                      <span className="font-bold text-emerald-700">
                        {row.deliveredQty}
                      </span>{" "}
                      /{" "}
                      <span className="font-bold text-amber-600">
                        {row.rtoQty}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatINR(row.netSales, 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatINR(row.netSettlement, 0)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-700 font-semibold">
                      -{formatINR(row.adsCost, 0)}
                    </td>
                    {showTaxCols && (
                      <>
                        <td className="px-4 py-3 text-right text-xs">
                          {formatINR(row.tcs, 0)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {formatINR(row.tds, 0)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-emerald-700">
                          {formatINR(row.adGstCredit, 0)}
                        </td>
                      </>
                    )}
                    <td className="px-4 py-3 text-right">
                      {row.cogs !== null ? (
                        formatINR(row.cogs, 0)
                      ) : (
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          Missing Cost
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold">
                      {row.netPnl !== null ? (
                        <span
                          className={
                            row.netPnl >= 0 ? "text-emerald-600" : "text-rose-600"
                          }
                        >
                          {formatINR(row.netPnl, 0)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">Unverified</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setInspectRow(row)}
                          className="inline-flex items-center gap-1 rounded-xl bg-violet-100 hover:bg-violet-200 text-violet-800 px-2.5 py-1 text-xs font-bold transition cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Math
                        </button>
                        <button
                          onClick={() => {
                            const dispatched = Math.max(1, row.totalDispatched);
                            const delivered = Math.max(1, row.deliveredQty);
                            const avgPrice = row.grossSales > 0 ? Math.round(row.grossSales / dispatched) : 999;
                            const unitCost = row.cogs !== null ? Math.round(row.cogs / delivered) : 420;
                            const rtoRate = Math.round(((row.rtoQty + row.returnQty) / dispatched) * 100);
                            const ads = Math.round(row.adsCost / dispatched);
                            router.push(
                              `/simulator?sku=${encodeURIComponent(row.sku)}&price=${avgPrice}&cost=${unitCost}&rto=${rtoRate}&ads=${ads}`
                            );
                          }}
                          title="Send SKU to 3D Price Simulator"
                          className="inline-flex items-center gap-1 rounded-xl glass-subtle hover:bg-white text-slate-700 px-2 py-1 text-xs font-bold transition cursor-pointer"
                        >
                          <Calculator className="h-3.5 w-3.5 text-violet-600" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredRows.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </HoverCard>
        </div>
      )}

      {/* Formula + Order-ID Drilldown Drawer */}
      <AnimatePresence>
        {inspectRow && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-xs flex justify-end"
            onClick={() => setInspectRow(null)}
          >
            <motion.div
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              className="w-full max-w-lg glass-panel h-full p-6 shadow-2xl overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <div className="text-xs font-bold text-violet-600 uppercase">
                    Formula &amp; Order-ID Drilldown
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {inspectRow.sku}
                  </h3>
                </div>
                <button
                  onClick={() => setInspectRow(null)}
                  className="p-2 rounded-xl hover:bg-violet-100/60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-sm mb-6">
                <div className="flex justify-between py-2 border-b border-violet-100">
                  <span className="text-slate-600">Orders Settlement</span>
                  <span className="font-bold">
                    {formatINR(inspectRow.ordersSettlement)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-violet-100">
                  <span className="text-slate-600">SPF Claim (already included in settlement)</span>
                  <span className="font-bold text-emerald-600">
                    {formatINR(inspectRow.claimPayment)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-violet-100">
                  <span className="text-slate-600">
                    - Ads ({adsMode === "sku" ? "SKU-wise" : "Pro-rata Payment"})
                  </span>
                  <span className="font-bold text-amber-600">
                    -{formatINR(inspectRow.adsCost)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-violet-100">
                  <span className="text-slate-600">- Product &amp; Packaging COGS</span>
                  <span className="font-bold text-rose-600">
                    {inspectRow.cogs !== null
                      ? `-${formatINR(inspectRow.cogs)}`
                      : "Not Entered"}
                  </span>
                </div>
                <div className="flex justify-between py-2 font-extrabold text-base">
                  <span>Net P&amp;L</span>
                  <span
                    className={
                      inspectRow.netPnl !== null && inspectRow.netPnl >= 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }
                  >
                    {inspectRow.netPnl !== null
                      ? formatINR(inspectRow.netPnl)
                      : "Unverified"}
                  </span>
                </div>
              </div>

              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Underlying Orders ({inspectRow.ordersList?.length ?? 0})
              </h4>
              <div className="space-y-2">
                {(inspectRow.ordersList ?? []).slice(0, 30).map((ord, idx) => (
                  <div
                    key={`${ord.orderItemId}-${idx}`}
                    className="rounded-xl glass-subtle p-3 text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-mono font-bold text-slate-800">
                        {ord.orderId}
                      </div>
                      <div className="text-slate-500">
                        {ord.orderDate} • {ord.status} • Qty {ord.quantity}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">
                        {formatINR(ord.settlement, 0)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Sales {formatINR(ord.netSales, 0)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
