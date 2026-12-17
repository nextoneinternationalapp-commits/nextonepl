import * as XLSX from "xlsx";

export interface ParsedOfficialSummary {
  periodMonth: string;
  periodStart: string;
  periodEnd: string;
  generatedOn: string | null;
  grossSales: number;
  grossUnits: number;
  returnsAndCancellations: number;
  returnedCancelledUnits: number;
  rtoAmount: number;
  rtoUnits: number;
  rvpAmount: number;
  rvpUnits: number;
  cancelledAmount: number;
  cancelledUnits: number;
  estimatedNetSales: number;
  netUnits: number;
  sellerFundedDiscount: number;
  customerAddons: number;
  accountedNetSales: number;
  totalExpenses: number;
  commissionFee: number;
  collectionFee: number;
  fixedFee: number;
  pickPackFee: number;
  forwardShippingFee: number;
  offerAdjustments: number;
  reverseShippingFee: number;
  storageFee: number;
  recallFee: number;
  customerAddonsRecovery: number;
  otherMpFees: number;
  adsCost: number;
  googleAds: number;
  vas: number;
  taxGst: number;
  taxTcs: number;
  taxTds: number;
  rewards: number;
  orderSpf: number;
  nonOrderSpf: number;
  bankSettlementProjected: number;
  itcGstTcs: number;
  itcTds: number;
  earningsOnPlatform: number;
  alreadyPaid: number;
  pendingSettlement: number;
}

export interface ParsedOfficialSkuRow {
  sku: string;
  grossUnits: number;
  returnedCancelledUnits: number;
  rtoUnits: number;
  rvpUnits: number;
  cancelledUnits: number;
  netUnits: number;
  estimatedNetSales: number;
  orderItemValue: number;
  accountedNetSales: number;
  totalExpenses: number;
  mpFeesOnly: number;
  storageFee: number;
  recallFee: number;
  taxGst: number;
  taxTcs: number;
  taxTds: number;
  orderSpf: number;
  nonOrderSpf: number;
  rewards: number;
  bankSettlementProjected: number;
  itcGstTcs: number;
  itcTds: number;
  netEarnings: number;
  amountSettled: number;
  amountPending: number;
}

export interface OfficialOrderTransaction {
  amount: number;
  reason: string;
  status: string;
  paymentDate: string;
  accountType: string;
  neftId: string;
}

export interface ParsedOfficialOrderRow {
  orderDate: string;
  orderId: string;
  orderItemId: string;
  sku: string;
  fulfillmentType: string | null;
  channel: string | null;
  paymentMode: string | null;
  orderStatus: string;
  grossUnits: number;
  rtoUnits: number;
  rvpUnits: number;
  cancelledUnits: number;
  netUnits: number;
  orderItemValue: number;
  fsp: number;
  estimatedNetSales: number;
  accountedNetSales: number;
  accountedGrossSaleValue: number;
  sellerFundedDiscount: number;
  customerAddons: number;
  totalCustomerDiscount: number;
  totalExpenses: number;
  mpFeesOnly: number;
  taxGst: number;
  taxTcs: number;
  taxTds: number;
  spfPayout: number;
  rewards: number;
  bankSettlementProjected: number;
  itcGstTcs: number;
  itcTds: number;
  netEarnings: number;
  amountSettled: number;
  amountPending: number;
  transactions: OfficialOrderTransaction[];
}

export interface ParsedOfficialPnlReport {
  summary: ParsedOfficialSummary;
  skuRows: ParsedOfficialSkuRow[];
  orderRows: ParsedOfficialOrderRow[];
}

function str(v: unknown): string {
  return String(v ?? "").trim();
}

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = str(v).replace(/[₹,\s]/g, "");
  if (!s || s === "-" || s.toLowerCase() === "na") return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function normLabel(s: unknown): string {
  return str(s)
    .replace(/^[•\-\s]+/, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function buildHeaderIndexMap(row0: unknown[], row1: unknown[]) {
  const map = new Map<string, number>();
  const len = Math.max(row0?.length ?? 0, row1?.length ?? 0);
  for (let c = 0; c < len; c++) {
    const h1 = normLabel(row1?.[c]);
    const h0 = normLabel(row0?.[c]);
    const key = h1 || h0;
    if (key && !map.has(key)) map.set(key, c);
  }
  return map;
}

function colVal(row: unknown[], map: Map<string, number>, keys: string[]): unknown {
  for (const k of keys) {
    const idx = map.get(k);
    if (idx !== undefined) return row[idx];
  }
  return undefined;
}

export function parseOfficialFlipkartPnlWorkbook(buffer: ArrayBuffer): ParsedOfficialPnlReport {
  const wb = XLSX.read(buffer, { type: "array" });

  const sumSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("overall summary")) ?? wb.SheetNames[0];
  const skuSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes("sku"));
  const ordSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes("orders p&l") || n.toLowerCase() === "orders");

  if (!sumSheetName || !skuSheetName || !ordSheetName) {
    throw new Error(
      `Invalid Flipkart Profit & Loss Report format. Expected 'Overall Summary', 'SKU-level P&L', and 'Orders P&L' sheets (found: ${wb.SheetNames.join(", ")}).`
    );
  }

  // 1. Parse Overall Summary
  const sumM = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sumSheetName], { header: 1, defval: "" });
  let periodStart = "";
  let periodEnd = "";
  let generatedOn: string | null = null;

  const lineVals = new Map<string, { amount: number; units: number }>();
  let seenItcSection = false;

  for (const row of sumM) {
    const rawLbl = str(row[0] || row[1] || "");
    const lbl = normLabel(rawLbl);
    if (!lbl) continue;

    if (lbl.startsWith("orders recieved during") || lbl.startsWith("orders received during")) {
      const val = str(row[1] || row[2]);
      const m = val.match(/(\d{4}-\d{2}-\d{2})\s*to\s*(\d{4}-\d{2}-\d{2})/);
      if (m) {
        periodStart = m[1];
        periodEnd = m[2];
      }
      continue;
    }
    if (lbl.startsWith("generated on")) {
      generatedOn = str(row[1] || row[2]) || null;
      continue;
    }
    if (lbl === "input tax credits") {
      seenItcSection = true;
    }

    const amount = num(row[1]);
    const units = Math.round(num(row[2]));
    const storeKey = seenItcSection && lbl === "tds" ? "itc_tds" : lbl;
    if (!lineVals.has(storeKey)) {
      lineVals.set(storeKey, { amount, units });
    }
  }

  const getAmt = (k: string) => lineVals.get(k)?.amount ?? 0;
  const getUnits = (k: string) => lineVals.get(k)?.units ?? 0;

  let periodMonth = periodStart ? periodStart.slice(0, 7) : "";

  // 2. Parse SKU-level P&L
  const skuM = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[skuSheetName], { header: 1, defval: "" });
  const skuRows: ParsedOfficialSkuRow[] = [];
  if (skuM.length >= 2) {
    const hMap = buildHeaderIndexMap(skuM[0] as unknown[], skuM[1] as unknown[]);
    for (let r = 2; r < skuM.length; r++) {
      const row = skuM[r] as unknown[];
      const sku = str(colVal(row, hMap, ["sku id", "sku", "sku name"]));
      if (!sku) continue;

      const comm = num(colVal(row, hMap, ["commission fee"]));
      const coll = num(colVal(row, hMap, ["collection fee"]));
      const fix = num(colVal(row, hMap, ["fixed fee"]));
      const pickPack = num(colVal(row, hMap, ["pick and pack fee"]));
      const fwdShip = num(colVal(row, hMap, ["forward shipping fee"]));
      const offerAdj = num(colVal(row, hMap, ["offer adjustments"]));
      const revShip = num(colVal(row, hMap, ["reverse shipping fee"]));
      const noCostEmi = num(colVal(row, hMap, ["no cost emi fee reimbursement(rs.)"]));
      const inst = num(colVal(row, hMap, ["installation fee (rs.)"]));
      const tech = num(colVal(row, hMap, ["tech visit fee (rs.)"]));
      const uninst = num(colVal(row, hMap, ["uninstallation & packaging fee (rs.)"]));
      const addRec = num(colVal(row, hMap, ["customer add-ons amount recovery (rs.)"]));
      const fran = num(colVal(row, hMap, ["franchise fee (rs.)"]));
      const shopsyMkt = num(colVal(row, hMap, ["shopsy marketing fee (rs.)"]));
      const cancelFee = num(colVal(row, hMap, ["product cancellation fee (rs.)"]));
      const storageFee = num(colVal(row, hMap, ["storage fee"]));
      const recallFee = num(colVal(row, hMap, ["recall fee"]));

      const mpFeesOnly =
        comm + coll + fix + pickPack + fwdShip + offerAdj + revShip + noCostEmi + inst + tech + uninst + addRec + fran + shopsyMkt + cancelFee;

      skuRows.push({
        sku,
        grossUnits: Math.round(num(colVal(row, hMap, ["gross units (#)", "gross units"]))),
        returnedCancelledUnits: Math.round(num(colVal(row, hMap, ["returned & cancelled units"]))),
        rtoUnits: Math.round(num(colVal(row, hMap, ["rto (logistics return)"]))),
        rvpUnits: Math.round(num(colVal(row, hMap, ["rvp (customer return)"]))),
        cancelledUnits: Math.round(num(colVal(row, hMap, ["cancellations", "cancelled"]))),
        netUnits: Math.round(num(colVal(row, hMap, ["net units (#)", "net units"]))),
        estimatedNetSales: num(colVal(row, hMap, ["estimated net sales (inr)"])),
        orderItemValue: num(colVal(row, hMap, ["sum of order item value", "order item value"])),
        accountedNetSales: num(colVal(row, hMap, ["accounted net sales (seller price)"])),
        totalExpenses: num(colVal(row, hMap, ["total expenses (inr)"])),
        mpFeesOnly,
        storageFee,
        recallFee,
        taxGst: num(colVal(row, hMap, ["taxes (gst)"])),
        taxTcs: num(colVal(row, hMap, ["taxes (tcs)"])),
        taxTds: num(colVal(row, hMap, ["taxes (tds)"])),
        orderSpf: num(colVal(row, hMap, ["order spf"])),
        nonOrderSpf: num(colVal(row, hMap, ["non order spf"])),
        rewards: num(colVal(row, hMap, ["rewards"])),
        bankSettlementProjected: num(colVal(row, hMap, ["bank settlement [projected] (inr)"])),
        itcGstTcs: num(colVal(row, hMap, ["gst + tcs"])),
        itcTds: num(colVal(row, hMap, ["tds"])),
        netEarnings: num(colVal(row, hMap, ["net earnings (inr)"])),
        amountSettled: num(colVal(row, hMap, ["amount settled (inr)"])),
        amountPending: num(colVal(row, hMap, ["amount pending (inr)"])),
      });
    }
  }

  // 3. Parse Orders P&L
  const ordM = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[ordSheetName], { header: 1, defval: "" });
  const orderRows: ParsedOfficialOrderRow[] = [];
  if (ordM.length >= 2) {
    const r0 = ordM[0] as unknown[];
    const r1 = ordM[1] as unknown[];
    const hMap = buildHeaderIndexMap(r0, r1);

    // Find Transaction-1..5 start columns
    const txStarts: number[] = [];
    for (let c = 0; c < r0.length; c++) {
      if (/^transaction-\d+$/i.test(str(r0[c]))) {
        txStarts.push(c);
      }
    }

    for (let r = 2; r < ordM.length; r++) {
      const row = ordM[r] as unknown[];
      const orderItemId = str(colVal(row, hMap, ["order item id"]));
      const orderId = str(colVal(row, hMap, ["order id"]));
      const orderDate = str(colVal(row, hMap, ["order date"])).slice(0, 10);
      const sku = str(colVal(row, hMap, ["sku name", "sku id", "sku"]));
      if (!orderItemId || !sku) continue;
      if (!periodMonth && /^\d{4}-\d{2}/.test(orderDate)) {
        periodMonth = orderDate.slice(0, 7);
      }

      const comm = num(colVal(row, hMap, ["commission fee"]));
      const coll = num(colVal(row, hMap, ["collection fee"]));
      const fix = num(colVal(row, hMap, ["fixed fee"]));
      const pickPack = num(colVal(row, hMap, ["pick and pack fee"]));
      const fwdShip = num(colVal(row, hMap, ["forward shipping fee"]));
      const offerAdj = num(colVal(row, hMap, ["offer adjustments"]));
      const revShip = num(colVal(row, hMap, ["reverse shipping fee"]));
      const noCostEmi = num(colVal(row, hMap, ["no cost emi fee reimbursement(rs.)"]));
      const inst = num(colVal(row, hMap, ["installation fee (rs.)"]));
      const tech = num(colVal(row, hMap, ["tech visit fee (rs.)"]));
      const uninst = num(colVal(row, hMap, ["uninstallation & packaging fee (rs.)"]));
      const addRec = num(colVal(row, hMap, ["customer add-ons amount recovery (rs.)"]));
      const fran = num(colVal(row, hMap, ["franchise fee (rs.)"]));
      const shopsyMkt = num(colVal(row, hMap, ["shopsy marketing fee (rs.)"]));
      const cancelFee = num(colVal(row, hMap, ["product cancellation fee (rs.)"]));

      const mpFeesOnly =
        comm + coll + fix + pickPack + fwdShip + offerAdj + revShip + noCostEmi + inst + tech + uninst + addRec + fran + shopsyMkt + cancelFee;

      const transactions: OfficialOrderTransaction[] = [];
      for (const sc of txStarts) {
        const amtStr = row[sc];
        const payDate = str(row[sc + 3]);
        const neftId = str(row[sc + 5]);
        if (amtStr !== "" || neftId) {
          transactions.push({
            amount: num(amtStr),
            reason: str(row[sc + 1]),
            status: str(row[sc + 2]),
            paymentDate: payDate.slice(0, 10),
            accountType: str(row[sc + 4]),
            neftId,
          });
        }
      }

      orderRows.push({
        orderDate,
        orderId,
        orderItemId,
        sku,
        fulfillmentType: str(colVal(row, hMap, ["fulfillment type", "fulfilment type"])) || null,
        channel: str(colVal(row, hMap, ["channel of sale"])) || null,
        paymentMode: str(colVal(row, hMap, ["mode of payment"])) || null,
        orderStatus: str(colVal(row, hMap, ["order status"])) || "UNKNOWN",
        grossUnits: Math.round(num(colVal(row, hMap, ["gross units"]))),
        rtoUnits: Math.round(num(colVal(row, hMap, ["rto (logistics return)"]))),
        rvpUnits: Math.round(num(colVal(row, hMap, ["rvp (customer return)"]))),
        cancelledUnits: Math.round(num(colVal(row, hMap, ["cancelled units"]))),
        netUnits: Math.round(num(colVal(row, hMap, ["net units"]))),
        orderItemValue: num(colVal(row, hMap, ["order item value"])),
        fsp: num(colVal(row, hMap, ["final selling price (fsp)"])),
        estimatedNetSales: num(colVal(row, hMap, ["estimated net sales (inr)"])),
        accountedNetSales: num(colVal(row, hMap, ["accounted net sales (seller price)"])),
        accountedGrossSaleValue: num(colVal(row, hMap, ["gross sale value (under accounted net sales (seller price) breakup)"])),
        sellerFundedDiscount: num(colVal(row, hMap, ["seller-funded discount"])),
        customerAddons: num(colVal(row, hMap, ["customer add-ons amount"])),
        totalCustomerDiscount: num(colVal(row, hMap, ["total customer discount"])),
        totalExpenses: num(colVal(row, hMap, ["total expenses (inr)"])),
        mpFeesOnly,
        taxGst: num(colVal(row, hMap, ["taxes (gst)"])),
        taxTcs: num(colVal(row, hMap, ["taxes (tcs)"])),
        taxTds: num(colVal(row, hMap, ["taxes (tds)"])),
        spfPayout: num(colVal(row, hMap, ["spf payout"])),
        rewards: num(colVal(row, hMap, ["rewards"])),
        bankSettlementProjected: num(colVal(row, hMap, ["bank settlement [projected] (inr)"])),
        itcGstTcs: num(colVal(row, hMap, ["gst + tcs"])),
        itcTds: num(colVal(row, hMap, ["tds"])),
        netEarnings: num(colVal(row, hMap, ["net earnings (inr)"])),
        amountSettled: num(colVal(row, hMap, ["amount settled (inr)"])),
        amountPending: num(colVal(row, hMap, ["amount pending (inr)"])),
        transactions,
      });
    }
  }

  if (!periodMonth) {
    periodMonth = new Date().toISOString().slice(0, 7);
    periodStart = `${periodMonth}-01`;
    periodEnd = `${periodMonth}-31`;
  }

  const otherMpFees =
    getAmt("no cost emi fee reimbursement") +
    getAmt("installation fee") +
    getAmt("tech visit fee") +
    getAmt("uninstallation & packaging fee") +
    getAmt("franchise fee") +
    getAmt("shopsy marketing fee") +
    getAmt("product cancellation fee");

  const summary: ParsedOfficialSummary = {
    periodMonth,
    periodStart,
    periodEnd,
    generatedOn,
    grossSales: getAmt("gross sales"),
    grossUnits: getUnits("gross sales"),
    returnsAndCancellations: getAmt("returns and cancellations"),
    returnedCancelledUnits: getUnits("returns and cancellations"),
    rtoAmount: getAmt("rto (logistics return)"),
    rtoUnits: getUnits("rto (logistics return)"),
    rvpAmount: getAmt("rvp (customer return)"),
    rvpUnits: getUnits("rvp (customer return)"),
    cancelledAmount: getAmt("cancelled"),
    cancelledUnits: getUnits("cancelled"),
    estimatedNetSales: getAmt("estimated net sales"),
    netUnits: getUnits("estimated net sales"),
    sellerFundedDiscount: getAmt("seller-funded discount"),
    customerAddons: getAmt("customer add-ons amount"),
    accountedNetSales: getAmt("accounted net sales (seller price)"),
    totalExpenses: getAmt("total expenses"),
    commissionFee: getAmt("commission fee"),
    collectionFee: getAmt("collection fee"),
    fixedFee: getAmt("fixed fee"),
    pickPackFee: getAmt("pick and pack fee"),
    forwardShippingFee: getAmt("forward shipping fee"),
    offerAdjustments: getAmt("offer adjustments"),
    reverseShippingFee: getAmt("reverse shipping fee"),
    storageFee: getAmt("storage fee"),
    recallFee: getAmt("recall fee"),
    customerAddonsRecovery: getAmt("customer add-ons amount recovery"),
    otherMpFees,
    adsCost: getAmt("ads"),
    googleAds: getAmt("google ads"),
    vas: getAmt("value added services (vas)"),
    taxGst: getAmt("taxes (gst)"),
    taxTcs: getAmt("taxes (tcs)"),
    taxTds: getAmt("taxes (tds)"),
    rewards: getAmt("rewards"),
    orderSpf: getAmt("order spf"),
    nonOrderSpf: getAmt("non order spf"),
    bankSettlementProjected: getAmt("bank settlement (projected)"),
    itcGstTcs: getAmt("gst + tcs"),
    itcTds: getAmt("itc_tds"),
    earningsOnPlatform: getAmt("earnings on platform"),
    alreadyPaid: getAmt("already paid (in your bank account)"),
    pendingSettlement: getAmt("pending (flipkart to pay you)"),
  };

  return { summary, skuRows, orderRows };
}
