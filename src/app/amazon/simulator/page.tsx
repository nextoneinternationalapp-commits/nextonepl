"use client";

import { useEffect, useMemo, useState } from "react";
import { useAmazonAccount } from "@/components/amazon/AmazonAccountContext";
import { Calculator, Sparkles, AlertTriangle } from "lucide-react";

interface AmzSimSku {
  sku: string;
  asin: string | null;
  fulfilmentType: string;
  sellingPrice: number;
  cost: number;
  pkg: number;
  gstPct: number;
  referralPct: number;
  closingFee: number;
  shipOrFbaFee: number;
  returnPct: number;
  returnLoss: number;
  adsPerUnit: number;
}

export default function AmazonSimulatorPage() {
  const { selectedAccountId } = useAmazonAccount();
  const [skus, setSkus] = useState<AmzSimSku[]>([]);
  const [selectedSku, setSelectedSku] = useState("");
  const [fulfilment, setFulfilment] = useState("FBA");

  const [price, setPrice] = useState(1000);
  const [gstPct, setGstPct] = useState(18);
  const [referralPct, setReferralPct] = useState(6.5);
  const [closingFee, setClosingFee] = useState(30);
  const [shipFee, setShipFee] = useState(60);
  const [feeGstPct, setFeeGstPct] = useState(18);
  const [tcsPct, setTcsPct] = useState(0.5);
  const [tdsPct, setTcsTdsPct] = useState(0.1);
  const [cogs, setCogs] = useState(320);
  const [pkg, setPkg] = useState(20);
  const [ads, setAds] = useState(40);
  const [returnPct, setReturnPct] = useState(12);
  const [returnLoss, setReturnLoss] = useState(110);

  useEffect(() => {
    if (!selectedAccountId) return;
    let cancelled = false;
    (async () => {
      const [pnlRes, costRes] = await Promise.all([
        fetch(`/api/amazon/pnl?accountId=${selectedAccountId}&month=all`),
        fetch(`/api/amazon/cost-sheet?accountId=${selectedAccountId}`),
      ]);
      if (cancelled) return;
      const pnlData = pnlRes.ok ? await pnlRes.json() : { rows: [] };
      const costData = costRes.ok ? await costRes.json() : { items: [] };
      const costBySku = new Map<string, any>(
        (costData.items ?? []).map((c: any) => [String(c.sku).toLowerCase(), c])
      );

      const list: AmzSimSku[] = (pnlData.rows ?? []).map((r: any) => {
        const c = costBySku.get(String(r.sku).toLowerCase());
        const denom = Math.max(1, r.unitsSold - r.unitsReturned || r.unitsSold || 1);
        const rf = r.grossSales > 0 ? Math.round((r.referralFee / r.grossSales) * 1000) / 10 : 6.5;
        return {
          sku: r.sku,
          asin: r.asin ?? c?.asin ?? null,
          fulfilmentType: r.fulfilmentType || c?.fulfilmentType || "FBA",
          sellingPrice: r.avgSellingPrice > 0 ? Math.round(r.avgSellingPrice) : 999,
          cost: r.landedCostPerUnit ? Math.round(r.landedCostPerUnit) : Number(c?.productCost ?? 0),
          pkg: Number(c?.packagingCost ?? 0),
          gstPct: Number(c?.sellingGstPct ?? r.sellingGstPct ?? 18),
          referralPct: rf,
          closingFee: Math.round(r.closingFee / denom) || 30,
          shipOrFbaFee: Math.round((r.shippingFee + r.fbaFee) / denom) || 60,
          returnPct: Math.round(r.returnRatePct * 10) / 10,
          returnLoss: Number(c?.rtoPackagingLoss ?? 100),
          adsPerUnit: Math.round(r.adsCost / denom),
        };
      });
      setSkus(list);

      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        const paramSku = sp.get("sku");
        if (paramSku) {
          const found = list.find((s) => s.sku.toLowerCase() === paramSku.toLowerCase());
          if (found) applySku(found);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId]);

  const applySku = (s: AmzSimSku) => {
    setSelectedSku(s.sku);
    setFulfilment(s.fulfilmentType);
    setPrice(s.sellingPrice);
    setCogs(s.cost);
    setPkg(s.pkg);
    setGstPct(s.gstPct);
    setReferralPct(s.referralPct);
    setClosingFee(s.closingFee);
    setShipFee(s.shipOrFbaFee);
    setReturnPct(s.returnPct);
    setReturnLoss(s.returnLoss);
    setAds(s.adsPerUnit);
  };

  const sim = useMemo(() => {
    const g = gstPct / 100;
    const fg = feeGstPct / 100;
    const rr = returnPct / 100;

    const evalAt = (p: number) => {
      const taxable = p / (1 + g);
      const outputGst = p - taxable;
      const referral = p * (referralPct / 100);
      const totalFees = referral + closingFee + shipFee;
      const feeGst = totalFees * fg;
      const tt = taxable * ((tcsPct + tdsPct) / 100);
      const settlement = p - totalFees - feeGst - tt;
      const addBack = tt + feeGst;
      const deliveredProfit = settlement + addBack - (outputGst + ads + cogs + pkg);
      const returnDrag = rr * (deliveredProfit + returnLoss);
      const netPerOrder = deliveredProfit * (1 - rr) - rr * returnLoss;
      const marginPct = taxable > 0 ? (netPerOrder / taxable) * 100 : 0;
      return {
        price: p,
        taxable,
        outputGst,
        referral,
        totalFees,
        feeGst,
        tt,
        settlement,
        addBack,
        deliveredProfit,
        returnDrag,
        netPerOrder,
        marginPct,
      };
    };

    const current = evalAt(price);
    const a = evalAt(0).netPerOrder;
    const b = evalAt(1000).netPerOrder;
    const slope = (b - a) / 1000;
    const breakEvenPrice = slope > 0 ? Math.ceil(-a / slope) : null;

    const scenarios = [-0.1, -0.05, 0, 0.05, 0.1].map((delta) => {
      const p = Math.max(1, Math.round(price * (1 + delta)));
      return { label: delta === 0 ? "Current" : `${delta > 0 ? "+" : ""}${Math.round(delta * 100)}%`, ...evalAt(p) };
    });

    return { current, breakEvenPrice, scenarios };
  }, [price, gstPct, referralPct, closingFee, shipFee, feeGstPct, tcsPct, tdsPct, cogs, pkg, ads, returnPct, returnLoss]);

  const fmt = (n: number) => `${n < 0 ? "-" : ""}₹${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#232F3E] text-white p-6 border-b-4 border-[#FF9900] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] flex items-center gap-1.5">
            <Calculator className="h-3.5 w-3.5" /> Amazon India Pricing &amp; Fee Simulator
          </div>
          <h1 className="text-2xl font-extrabold mt-1">Amazon Break-Even &amp; Margin Simulator</h1>
          <p className="text-xs text-slate-300 mt-1">
            Load any real SKU from your Turso P&amp;L or test FBA / Easy Ship / Self-ship prices before updating Seller Central.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedSku}
            onChange={(e) => {
              const found = skus.find((s) => s.sku === e.target.value);
              if (found) applySku(found);
              else setSelectedSku("");
            }}
            className="rounded-xl bg-[#131921] border border-[#FF9900]/40 px-3 py-2 text-xs font-bold text-white outline-none"
          >
            <option value="">-- Load Real Amazon SKU --</option>
            {skus.map((s) => (
              <option key={s.sku} value={s.sku}>
                {s.sku} {s.asin ? `(${s.asin})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Inputs */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#232F3E]">1. Pricing, Amazon Fees &amp; Costs</h2>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
              {["FBA", "Easy Ship", "Self-ship"].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setFulfilment(ch)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    fulfilment === ch ? "bg-[#232F3E] text-[#FF9900]" : "text-slate-600"
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <NumField label="Selling Price (incl. GST ₹)" val={price} setVal={setPrice} />
            <NumField label="Product GST (%)" val={gstPct} setVal={setGstPct} />
            <NumField label="Referral Fee (%)" val={referralPct} setVal={setReferralPct} step={0.1} />
            <NumField label="Closing Fee (₹)" val={closingFee} setVal={setClosingFee} />
            <NumField label={`${fulfilment} Ship Fee (₹)`} val={shipFee} setVal={setShipFee} />
            <NumField label="GST on Fees (%)" val={feeGstPct} setVal={setFeeGstPct} />
            <NumField label="TCS (%)" val={tcsPct} setVal={setTcsPct} step={0.1} />
            <NumField label="TDS (%)" val={tdsPct} setVal={setTcsTdsPct} step={0.1} />
            <NumField label="Product Cost ex GST (₹)" val={cogs} setVal={setCogs} />
            <NumField label="Packaging + Other (₹)" val={pkg} setVal={setPkg} />
            <NumField label="Ads Spend / Unit (₹)" val={ads} setVal={setAds} />
            <NumField label="Return / RTO Rate (%)" val={returnPct} setVal={setReturnPct} step={0.5} />
            <NumField label="Loss / Returned Unit (₹)" val={returnLoss} setVal={setReturnLoss} />
          </div>
        </div>

        {/* Output Waterfall */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-[#232F3E]">2. Per-Order Profit Breakdown</h2>
          <div className="space-y-1.5 text-xs">
            <Row k="Taxable Value (Price / 1+g)" v={fmt(sim.current.taxable)} />
            <Row k="Output GST (to Govt)" v={`-${fmt(sim.current.outputGst)}`} neg />
            <Row k="Referral + Closing + Shipping/FBA" v={`-${fmt(sim.current.totalFees)}`} neg />
            <Row k="GST on Fees (Input Credit)" v={`-${fmt(sim.current.feeGst)}`} neg />
            <Row k="TCS + TDS (Tax Credits)" v={`-${fmt(sim.current.tt)}`} neg />
            <Row k="Expected Bank Settlement" v={fmt(sim.current.settlement)} bold />
            <Row k="+ Add Back ITC (Fee GST + TCS + TDS)" v={`+${fmt(sim.current.addBack)}`} pos />
            <Row k="- Output GST, Ads, Product & Packaging" v={`-${fmt(sim.current.outputGst + ads + cogs + pkg)}`} neg />
            <Row k="Profit per Delivered Unit" v={fmt(sim.current.deliveredProfit)} bold />
            <Row k="Return Drag per Order" v={`-${fmt(sim.current.returnDrag)}`} neg />
          </div>

          <div className={`rounded-2xl p-4 border ${sim.current.netPerOrder >= 0 ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"}`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-600">Net Profit per Order (After Returns)</div>
                <div className={`text-3xl font-extrabold mt-1 ${sim.current.netPerOrder >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {fmt(sim.current.netPerOrder)}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Margin on Taxable Value: <b>{sim.current.marginPct.toFixed(1)}%</b>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold uppercase text-slate-600">Break-Even Price</div>
                <div className="text-2xl font-extrabold text-[#232F3E] mt-1">
                  {sim.breakEvenPrice ? `₹${sim.breakEvenPrice.toLocaleString("en-IN")}` : "N/A"}
                </div>
                {sim.breakEvenPrice && price < sim.breakEvenPrice && (
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 mt-0.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Below Break-Even!
                  </div>
                )}
                {sim.breakEvenPrice && price >= sim.breakEvenPrice && (
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 mt-0.5">
                    <Sparkles className="h-3.5 w-3.5" /> Safe Buffer: ₹{price - sim.breakEvenPrice}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Price Sensitivity Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 overflow-x-auto">
        <h2 className="text-sm font-extrabold text-[#232F3E] mb-3">What-If Price Sensitivity</h2>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase text-slate-600">
              <th className="p-2">Scenario</th>
              <th className="p-2">Selling Price</th>
              <th className="p-2">Bank Settlement</th>
              <th className="p-2">Fees + GST</th>
              <th className="p-2">Net Profit / Order</th>
              <th className="p-2">Margin %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sim.scenarios.map((sc) => (
              <tr key={sc.label} className={sc.label === "Current" ? "bg-amber-50/70 font-bold" : ""}>
                <td className="p-2">{sc.label}</td>
                <td className="p-2 font-mono">₹{sc.price.toLocaleString("en-IN")}</td>
                <td className="p-2 font-mono">{fmt(sc.settlement)}</td>
                <td className="p-2 font-mono text-slate-600">{fmt(sc.totalFees + sc.feeGst)}</td>
                <td className={`p-2 font-mono font-bold ${sc.netPerOrder >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {fmt(sc.netPerOrder)}
                </td>
                <td className={`p-2 font-mono ${sc.marginPct >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {sc.marginPct.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function NumField({
  label,
  val,
  setVal,
  step = 1,
}: {
  label: string;
  val: number;
  setVal: (n: number) => void;
  step?: number;
}) {
  return (
    <label className="grid gap-1">
      <span className="text-[11px] font-semibold text-slate-600">{label}</span>
      <input
        type="number"
        step={step}
        value={val}
        onChange={(e) => setVal(Number(e.target.value) || 0)}
        className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#FF9900]"
      />
    </label>
  );
}

function Row({ k, v, bold, neg, pos }: { k: string; v: string; bold?: boolean; neg?: boolean; pos?: boolean }) {
  return (
    <div className={`flex justify-between py-1 border-b border-dashed border-slate-200 ${bold ? "font-extrabold text-[#232F3E]" : ""}`}>
      <span>{k}</span>
      <span className={`font-mono ${neg ? "text-rose-600" : pos ? "text-emerald-700" : ""}`}>{v}</span>
    </div>
  );
}
