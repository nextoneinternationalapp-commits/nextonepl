"use client";

import { useState, useMemo, useEffect } from "react";
import { FadeIn, HoverCard, AnimatedNumber } from "@/components/MotionPrimitives";
import { MarginBalance3D } from "@/components/MarginBalance3D";
import { useAccount } from "@/components/AccountContext";
import { formatINR } from "@/lib/utils";
import { Calculator, Sparkles, TrendingUp, AlertTriangle } from "lucide-react";

interface AccountSkuOption {
  sku: string;
  price: number;
  cost: number;
  pkg: number;
  rto: number;
  ads: number;
}

export default function SimulatorPage() {
  const { selectedAccountId, selectedAccount } = useAccount();
  const [activeSkuLabel, setActiveSkuLabel] = useState<string>("");
  const [accountSkus, setAccountSkus] = useState<AccountSkuOption[]>([]);
  const [sellingPrice, setSellingPrice] = useState(999);
  const [cogs, setCogs] = useState(420);
  const [packaging, setPackaging] = useState(25);
  const [mpFeePct, setMpFeePct] = useState(14); // Commission + collection %
  const [fixedFee, setFixedFee] = useState(25);
  const [forwardShipping, setForwardShipping] = useState(65);
  const [reverseShipping, setReverseShipping] = useState(75);
  const [rtoPct, setRtoPct] = useState(18);
  const [adsPerOrder, setAdsPerOrder] = useState(45);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const sku = sp.get("sku");
    const price = Number(sp.get("price"));
    const cost = Number(sp.get("cost"));
    const pkg = Number(sp.get("pkg"));
    const rto = Number(sp.get("rto"));
    const ads = Number(sp.get("ads"));
    if (sku) setActiveSkuLabel(sku);
    if (!Number.isNaN(price) && price > 0) setSellingPrice(Math.round(price));
    if (!Number.isNaN(cost) && cost > 0) setCogs(Math.round(cost));
    if (!Number.isNaN(pkg) && pkg >= 0 && sp.has("pkg")) setPackaging(Math.round(pkg));
    if (!Number.isNaN(rto) && rto >= 0 && sp.has("rto")) setRtoPct(Math.round(rto));
    if (!Number.isNaN(ads) && ads >= 0 && sp.has("ads")) setAdsPerOrder(Math.round(ads));
  }, []);

  useEffect(() => {
    if (!selectedAccountId) return;
    let cancelled = false;
    (async () => {
      const [pnlRes, costRes] = await Promise.all([
        fetch(`/api/pnl?accountId=${selectedAccountId}&adsMode=sku`),
        fetch(`/api/cost-sheet?accountId=${selectedAccountId}`),
      ]);
      if (cancelled) return;
      const pnlData = pnlRes.ok ? await pnlRes.json() : { skuRows: [] };
      const costData = costRes.ok ? await costRes.json() : { items: [] };
      const costMap = new Map<string, { cost: number; pkg: number }>();
      for (const c of costData.items ?? []) {
        costMap.set(String(c.sku).toLowerCase(), {
          cost: Number(c.productCost ?? 0),
          pkg: Number(c.packagingCost ?? 0),
        });
      }
      const opts: AccountSkuOption[] = [];
      for (const r of pnlData.skuRows ?? []) {
        const cm = costMap.get(String(r.sku).toLowerCase());
        const dispatched = Math.max(1, Number(r.totalDispatched ?? 1));
        const delivered = Math.max(1, Number(r.deliveredQty ?? 1));
        const avgPrice =
          Number(r.grossSales ?? 0) > 0
            ? Number(r.grossSales) / dispatched
            : 999;
        const rtoRate =
          ((Number(r.rtoQty ?? 0) + Number(r.returnQty ?? 0)) / dispatched) * 100;
        const unitCost =
          cm && cm.cost > 0
            ? cm.cost
            : r.cogs !== null && delivered > 0
              ? Number(r.cogs) / delivered
              : 420;
        opts.push({
          sku: String(r.sku),
          price: Math.round(avgPrice),
          cost: Math.round(unitCost),
          pkg: Math.round(cm?.pkg ?? 25),
          rto: Math.round(rtoRate),
          ads: Math.round(Number(r.adsCost ?? 0) / dispatched),
        });
      }
      setAccountSkus(opts);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId]);

  const calc = useMemo(() => {
    const deliveredRate = Math.max(0.01, (100 - rtoPct) / 100);
    const rtoRate = rtoPct / 100;

    // Revenue & fees on delivered orders
    const mpFeesOnDelivered = (sellingPrice * mpFeePct) / 100 + fixedFee;
    const gstOnFees = (mpFeesOnDelivered + forwardShipping) * 0.18;
    const deliveredNet =
      sellingPrice -
      mpFeesOnDelivered -
      forwardShipping -
      gstOnFees -
      cogs -
      packaging;

    // Loss on RTO/Returned orders (shipping + reverse + packaging)
    const rtoGst = (forwardShipping + reverseShipping) * 0.18;
    const rtoLoss = forwardShipping + reverseShipping + rtoGst + packaging;

    // Blended profit per dispatched order, then expressed per delivered order
    const blendedProfitPerDispatched =
      deliveredRate * deliveredNet - rtoRate * rtoLoss - adsPerOrder;
    const effectiveMarginPct =
      sellingPrice > 0
        ? (blendedProfitPerDispatched / (sellingPrice * deliveredRate)) * 100
        : 0;

    // Break-even selling price solver:
    // deliveredRate * (P * (1 - mpFeePct*1.18/100) - fixedFee*1.18 - forwardShipping*1.18 - cogs - packaging) - rtoRate*rtoLoss - adsPerOrder = 0
    const keepFactor = 1 - (mpFeePct * 1.18) / 100;
    const fixedCostsDelivered =
      fixedFee * 1.18 + forwardShipping * 1.18 + cogs + packaging;
    const requiredDeliveredContribution =
      (rtoRate * rtoLoss + adsPerOrder) / deliveredRate;
    const breakEvenPrice =
      keepFactor > 0
        ? (fixedCostsDelivered + requiredDeliveredContribution) / keepFactor
        : 0;

    // Price for 20% net margin
    const targetKeepFactor = keepFactor - 0.2;
    const target20Price =
      targetKeepFactor > 0
        ? (fixedCostsDelivered + requiredDeliveredContribution) /
          targetKeepFactor
        : 0;

    return {
      blendedProfitPerDispatched,
      effectiveMarginPct,
      breakEvenPrice,
      target20Price,
      rtoDragPerOrder: rtoRate * rtoLoss,
    };
  }, [
    sellingPrice,
    cogs,
    packaging,
    mpFeePct,
    fixedFee,
    forwardShipping,
    reverseShipping,
    rtoPct,
    adsPerOrder,
  ]);

  return (
    <div className="w-full space-y-4">
      <FadeIn className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              What-If Price &amp; Margin Simulator
            </h1>
            {activeSkuLabel && (
              <span className="text-xs font-bold bg-violet-100 text-violet-800 px-2.5 py-0.5 rounded-full">
                SKU: {activeSkuLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Consistent formula across all accounts • Test selling price, RTO %, and Ad spend before repricing.
          </p>
        </div>

        {accountSkus.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Load from {selectedAccount?.name}:
            </span>
            <select
              value={activeSkuLabel}
              onChange={(e) => {
                const chosen = accountSkus.find((s) => s.sku === e.target.value);
                setActiveSkuLabel(e.target.value);
                if (chosen) {
                  setSellingPrice(chosen.price);
                  setCogs(chosen.cost);
                  setPackaging(chosen.pkg);
                  setRtoPct(chosen.rto);
                  setAdsPerOrder(chosen.ads);
                }
              }}
              className="rounded-xl glass-panel px-3 py-1.5 text-xs font-bold text-slate-800 outline-none cursor-pointer"
            >
              <option value="">-- Select SKU --</option>
              {accountSkus.map((s) => (
                <option key={s.sku} value={s.sku}>
                  {s.sku} (₹{s.price})
                </option>
              ))}
            </select>
          </div>
        )}
      </FadeIn>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls */}
        <HoverCard className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Calculator className="h-4 w-4 text-violet-600" />
            <span>SKU Cost &amp; Marketplace Inputs</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputSlider
              label="Selling Price (₹)"
              value={sellingPrice}
              min={100}
              max={5000}
              step={10}
              onChange={setSellingPrice}
            />
            <InputSlider
              label="Product Cost / COGS (₹)"
              value={cogs}
              min={20}
              max={3500}
              step={5}
              onChange={setCogs}
            />
            <InputSlider
              label="Packaging Cost (₹)"
              value={packaging}
              min={0}
              max={150}
              step={5}
              onChange={setPackaging}
            />
            <InputSlider
              label="Commission + Collection Fee (%)"
              value={mpFeePct}
              min={0}
              max={35}
              step={0.5}
              onChange={setMpFeePct}
            />
            <InputSlider
              label="Fixed / Closing Fee (₹)"
              value={fixedFee}
              min={0}
              max={100}
              step={1}
              onChange={setFixedFee}
            />
            <InputSlider
              label="Forward Shipping (₹)"
              value={forwardShipping}
              min={0}
              max={250}
              step={5}
              onChange={setForwardShipping}
            />
            <InputSlider
              label="RTO / Return Rate (%)"
              value={rtoPct}
              min={0}
              max={60}
              step={1}
              onChange={setRtoPct}
            />
            <InputSlider
              label="Reverse Shipping (₹)"
              value={reverseShipping}
              min={0}
              max={250}
              step={5}
              onChange={setReverseShipping}
            />
            <InputSlider
              label="Ads Spend / Dispatched Order (₹)"
              value={adsPerOrder}
              min={0}
              max={300}
              step={5}
              onChange={setAdsPerOrder}
            />
          </div>
        </HoverCard>

        {/* Live Output */}
        <div className="lg:col-span-5 space-y-4">
          <HoverCard className="p-6 bg-gradient-to-br from-white to-[#f5f3ff]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-600">
                Blended Net Profit / Dispatched Order
              </span>
              <TrendingUp className="h-4 w-4 text-violet-600" />
            </div>
            <div
              className={`mt-2 text-3xl font-bold ${
                calc.blendedProfitPerDispatched >= 0
                  ? "text-emerald-600"
                  : "text-rose-600"
              }`}
            >
              <AnimatedNumber
                value={calc.blendedProfitPerDispatched}
                prefix="₹"
                decimals={2}
              />
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-600">
              Effective Net Margin:{" "}
              <span
                className={
                  calc.effectiveMarginPct >= 0
                    ? "text-emerald-600"
                    : "text-rose-600"
                }
              >
                {calc.effectiveMarginPct.toFixed(1)}%
              </span>
            </div>
          </HoverCard>

          <HoverCard className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-700 mb-1">
              Live 3D Profit vs. RTO Balance
            </div>
            <MarginBalance3D
              profit={calc.blendedProfitPerDispatched}
              rtoDrag={calc.rtoDragPerOrder}
            />
          </HoverCard>

          <HoverCard className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-4 w-4 text-violet-600" />
              <span>Smart Pricing Targets</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-100 text-sm">
              <span className="text-slate-600">Break-Even Selling Price</span>
              <span className="font-bold text-slate-900">
                {formatINR(calc.breakEvenPrice, 0)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-100 text-sm">
              <span className="text-slate-600">Price for 20% Net Margin</span>
              <span className="font-bold text-violet-700">
                {formatINR(calc.target20Price, 0)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 text-sm">
              <span className="text-slate-600">RTO Cost Drag / Order</span>
              <span className="font-semibold text-rose-600">
                -{formatINR(calc.rtoDragPerOrder, 2)}
              </span>
            </div>

            {calc.blendedProfitPerDispatched < 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Losing money at ₹{sellingPrice}! Raise price above{" "}
                  {formatINR(calc.breakEvenPrice, 0)} or cut RTO%.
                </span>
              </div>
            )}
          </HoverCard>
        </div>
      </div>
    </div>
  );
}

function InputSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="rounded-xl border border-[#eae4fa] bg-[#faf9fe] p-3">
      <div className="flex items-center justify-between text-xs mb-2">
        <span className="font-medium text-slate-600">{label}</span>
        <input
          type="number"
          value={value}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-20 text-right font-bold text-slate-900 bg-white border border-[#eae4fa] rounded-lg px-2 py-0.5 outline-none focus:border-violet-400"
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-violet-600 cursor-pointer"
      />
    </div>
  );
}
