import * as XLSX from "xlsx";
import { mapAmazonFeeBucket, type AmzBucket } from "./fee-buckets";

export type AmzUploadType =
  | "settlement"
  | "orders"
  | "returns"
  | "ads"
  | "inventory"
  | "business"
  | "cost_sheet";

export interface AmzNormalizedOrder {
  orderId: string;
  sku: string;
  asin: string | null;
  orderDate: string | null;
  status: string;
  fulfilmentChannel: string;
  quantity: number;
  itemPrice: number;
  state: string | null;
  city: string | null;
}

export interface AmzNormalizedSettlementLine {
  settlementId: string;
  depositDate: string | null;
  postedDate: string | null;
  transactionType: string | null;
  orderId: string | null;
  sku: string | null;
  amountType: string;
  amountDescription: string;
  bucket: AmzBucket;
  amount: number;
  quantity: number;
}

export interface AmzNormalizedReturn {
  orderId: string;
  sku: string;
  returnDate: string | null;
  quantity: number;
  reason: string | null;
  status: string | null;
}

export interface AmzNormalizedAd {
  reportDate: string | null;
  campaignName: string | null;
  sku: string | null;
  impressions: number;
  clicks: number;
  orders: number;
  adSpend: number;
  adSales: number;
}

export interface AmzNormalizedCost {
  sku: string;
  asin: string | null;
  productName: string | null;
  fulfilmentType: string;
  productCost: number;
  packagingCost: number;
  freightIn: number;
  labourCost: number;
  otherCost: number;
  sellingGstPct: number;
  purchaseGstPct: number;
  packagingGstPct: number;
  isCostWithGst: boolean;
  returnLossPct: number;
  rtoPackagingLoss: number;
  validFrom: string | null;
  validTo: string | null;
}

export interface AmzNormalizedLedger {
  sku: string;
  asin: string | null;
  fnsku: string | null;
  availableQty: number;
  fcTransferQty: number;
  fcProcessingQty: number;
  customerDamagedQty: number;
  warehouseDamagedQty: number;
  unfulfillableQty: number;
  storageFeeEst: number;
  reimbursedQty: number;
  reimbursedAmount: number;
  sessions: number;
  buyBoxPct: number;
  unitSessionPct: number;
}

function str(v: unknown): string {
  return String(v ?? "").trim();
}

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = str(v).replace(/[₹,\s]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function normKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function normDate(v: unknown): string | null {
  if (typeof v === "number" && v > 20000) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = str(v);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yr}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const p = Date.parse(s);
  return Number.isNaN(p) ? null : new Date(p).toISOString().slice(0, 10);
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== "") return row[k];
  }
  return undefined;
}

const KNOWN_HEADER_MARKERS = [
  "settlement id",
  "amount type",
  "amount description",
  "date time",
  "amazon order id",
  "order id",
  "order status",
  "return date",
  "return reason",
  "advertised sku",
  "impressions",
  "afn warehouse quantity",
  "afn fulfillable quantity",
  "fnsku",
  "sessions",
  "buy box percentage",
  "featured offer buy box percentage",
  "product cost",
  "seller sku",
];

function findHeaderRowIndex(aoa: unknown[][]): number {
  const limit = Math.min(aoa.length, 20);
  for (let i = 0; i < limit; i++) {
    const cells = (aoa[i] || []).map((c) => normKey(str(c)));
    if (cells.length < 3) continue;
    const hits = cells.filter((c) => KNOWN_HEADER_MARKERS.includes(c)).length;
    if (hits >= 1 && (cells.includes("sku") || cells.includes("seller sku") || hits >= 2)) {
      return i;
    }
  }
  return 0;
}

export function detectAmzUploadType(headers: string[], fileName: string): AmzUploadType {
  const hSet = new Set(headers.map(normKey));
  const fn = fileName.toLowerCase();
  if (hSet.has("settlement id") || hSet.has("amount type") || hSet.has("amount description") || (hSet.has("date time") && hSet.has("product sales"))) {
    return "settlement";
  }
  if (hSet.has("amazon order id") || hSet.has("order status")) return "orders";
  if (hSet.has("return date") || hSet.has("return reason") || fn.includes("return")) return "returns";
  if (hSet.has("advertised sku") || hSet.has("spend") || hSet.has("impressions") || fn.includes("sponsored")) return "ads";
  if (hSet.has("afn warehouse quantity") || hSet.has("afn fulfillable quantity") || hSet.has("fc transfer") || hSet.has("fnsku") || fn.includes("ledger") || fn.includes("inventory")) {
    return "inventory";
  }
  if (hSet.has("sessions") || hSet.has("buy box percentage") || hSet.has("featured offer buy box percentage") || hSet.has("unit session percentage")) {
    return "business";
  }
  return "cost_sheet";
}

export function parseAmzWorkbook(buffer: ArrayBuffer, fileName: string, forcedType?: AmzUploadType) {
  const headText = new TextDecoder().decode(buffer.slice(0, 2000)).trimStart().toLowerCase();
  if (
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.includes("<html") ||
    headText.includes("<head>")
  ) {
    throw new Error(`"${fileName}" is an HTML/XML page, not a valid Amazon CSV/TSV/Excel report.`);
  }
  const wb = XLSX.read(buffer, {
    type: "array",
    FS: fileName.endsWith(".txt") || fileName.endsWith(".tsv") ? "\t" : undefined,
  });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
  const headerIdx = findHeaderRowIndex(aoa);
  const rawHeaders = (aoa[headerIdx] || []).map((h) => str(h));
  const headers = rawHeaders.filter(Boolean);
  const uploadType = forcedType ?? detectAmzUploadType(headers, fileName);

  const normRows: Record<string, unknown>[] = [];
  for (let r = headerIdx + 1; r < aoa.length; r++) {
    const arr = aoa[r] || [];
    if (!arr.some((cell) => str(cell) !== "")) continue;
    const out: Record<string, unknown> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const hk = normKey(rawHeaders[c]);
      if (hk) out[hk] = arr[c] ?? "";
    }
    normRows.push(out);
  }

  if (uploadType === "settlement") {
    const lines: AmzNormalizedSettlementLine[] = [];
    const hSet = new Set(headers.map(normKey));
    const isDateRangeFormat = !hSet.has("amount type") && hSet.has("product sales");

    for (const r of normRows) {
      if (isDateRangeFormat) {
        // Date Range Transaction CSV wide format -> normalize into long settlement lines
        const sid = str(pick(r, ["settlement id"])) || "DATE_RANGE";
        const postedDate = normDate(pick(r, ["date time", "posted date"]));
        const tx = str(pick(r, ["type", "transaction type"])) || "Order";
        const orderId = str(pick(r, ["order id"])) || null;
        const sku = str(pick(r, ["sku", "seller sku"])) || null;
        const qty = Math.round(num(pick(r, ["quantity"])));
        const isRefund = tx.toLowerCase().includes("refund");

        const pushField = (val: number, amountType: string, amountDescription: string, bucket: AmzBucket) => {
          if (val === 0) return;
          lines.push({
            settlementId: sid,
            depositDate: postedDate,
            postedDate,
            transactionType: tx,
            orderId,
            sku,
            amountType,
            amountDescription,
            bucket,
            amount: val,
            quantity: bucket === "principal" ? qty : 0,
          });
        };

        pushField(num(pick(r, ["product sales"])), "ItemPrice", "Principal", isRefund ? "refund_principal" : "principal");
        pushField(num(pick(r, ["shipping credits"])), "ItemPrice", "Shipping", "shipping_fee");
        pushField(num(pick(r, ["selling fees"])), "ItemFees", "Commission", "referral_fee");
        pushField(num(pick(r, ["fba fees"])), "ItemFees", "FBAPerUnitFulfillmentFee", "fba_fee");
        pushField(num(pick(r, ["other transaction fees"])), "ItemFees", "FixedClosingFee", "closing_fee");
        pushField(num(pick(r, ["tcs"])), "ItemRelatedFee", "TCS", "tcs");
        pushField(num(pick(r, ["tds"])), "ItemRelatedFee", "TDS", "tds");
        pushField(num(pick(r, ["other"])), "Other-Transaction", "Other", "other");
        continue;
      }

      const amountType = str(pick(r, ["amount type"]));
      const amountDescription = str(pick(r, ["amount description"]));
      if (!amountType && !amountDescription) continue;
      const tx = str(pick(r, ["transaction type"])) || null;
      lines.push({
        settlementId: str(pick(r, ["settlement id"])) || "UNKNOWN",
        depositDate: normDate(pick(r, ["deposit date"])),
        postedDate: normDate(pick(r, ["posted date", "posted date time"])),
        transactionType: tx,
        orderId: str(pick(r, ["order id"])) || null,
        sku: str(pick(r, ["sku", "seller sku"])) || null,
        amountType,
        amountDescription,
        bucket: mapAmazonFeeBucket(tx, amountType, amountDescription),
        amount: num(pick(r, ["amount"])),
        quantity: Math.round(num(pick(r, ["quantity purchased", "quantity"]))),
      });
    }
    return { uploadType, headers, rowCount: lines.length, settlementLines: lines };
  }

  if (uploadType === "orders") {
    const orders: AmzNormalizedOrder[] = [];
    for (const r of normRows) {
      const orderId = str(pick(r, ["amazon order id", "order id"]));
      const sku = str(pick(r, ["sku", "seller sku"]));
      if (!orderId || !sku) continue;
      orders.push({
        orderId,
        sku,
        asin: str(pick(r, ["asin"])) || null,
        orderDate: normDate(pick(r, ["purchase date", "order date"])),
        status: str(pick(r, ["order status", "item status"])) || "Shipped",
        fulfilmentChannel: str(pick(r, ["fulfillment channel", "fulfilment channel"])) || "FBA",
        quantity: Math.max(1, Math.round(num(pick(r, ["quantity", "quantity purchased"]) ?? 1))),
        itemPrice: num(pick(r, ["item price", "price"])),
        state: str(pick(r, ["ship state", "state"])) || null,
        city: str(pick(r, ["ship city", "city"])) || null,
      });
    }
    return { uploadType, headers, rowCount: orders.length, orders };
  }

  if (uploadType === "returns") {
    const returns: AmzNormalizedReturn[] = [];
    for (const r of normRows) {
      const orderId = str(pick(r, ["order id", "amazon order id"]));
      const sku = str(pick(r, ["sku", "seller sku"]));
      if (!orderId || !sku) continue;
      returns.push({
        orderId,
        sku,
        returnDate: normDate(pick(r, ["return date", "return request date"])),
        quantity: Math.max(1, Math.round(num(pick(r, ["quantity", "return quantity"]) ?? 1))),
        reason: str(pick(r, ["reason", "return reason"])) || null,
        status: str(pick(r, ["status", "detailed disposition", "return status"])) || null,
      });
    }
    return { uploadType, headers, rowCount: returns.length, returns };
  }

  if (uploadType === "ads") {
    const ads: AmzNormalizedAd[] = [];
    for (const r of normRows) {
      const spend = num(pick(r, ["spend", "ad spend", "cost"]));
      const impressions = Math.round(num(pick(r, ["impressions"])));
      if (spend === 0 && impressions === 0) continue;
      ads.push({
        reportDate: normDate(pick(r, ["date", "start date"])),
        campaignName: str(pick(r, ["campaign name"])) || null,
        sku: str(pick(r, ["advertised sku", "sku"])) || null,
        impressions,
        clicks: Math.round(num(pick(r, ["clicks"]))),
        orders: Math.round(num(pick(r, ["7 day total orders", "14 day total orders", "orders"]))),
        adSpend: spend,
        adSales: num(pick(r, ["7 day total sales", "14 day total sales", "sales"])),
      });
    }
    return { uploadType, headers, rowCount: ads.length, ads };
  }

  if (uploadType === "inventory" || uploadType === "business") {
    const ledger: AmzNormalizedLedger[] = [];
    for (const r of normRows) {
      const sku = str(pick(r, ["sku", "seller sku", "msku"]));
      if (!sku) continue;
      ledger.push({
        sku,
        asin: str(pick(r, ["asin", "child asin"])) || null,
        fnsku: str(pick(r, ["fnsku"])) || null,
        availableQty: Math.round(num(pick(r, ["afn fulfillable quantity", "available", "ending warehouse balance"]))),
        fcTransferQty: Math.round(num(pick(r, ["afn reserved quantity", "fc transfer", "in transit between warehouses"]))),
        fcProcessingQty: Math.round(num(pick(r, ["fc processing"]))),
        customerDamagedQty: Math.round(num(pick(r, ["customer damaged", "afn unsellable quantity"]))),
        warehouseDamagedQty: Math.round(num(pick(r, ["warehouse damaged", "damaged"]))),
        unfulfillableQty: Math.round(num(pick(r, ["afn unsellable quantity", "unfulfillable"]))),
        storageFeeEst: num(pick(r, ["estimated monthly storage fee", "storage fee"])),
        reimbursedQty: Math.round(num(pick(r, ["quantity reimbursed", "reimbursed units"]))),
        reimbursedAmount: num(pick(r, ["amount total", "reimbursed amount"])),
        sessions: Math.round(num(pick(r, ["sessions", "sessions total"]))),
        buyBoxPct: num(pick(r, ["featured offer buy box percentage", "buy box percentage"])),
        unitSessionPct: num(pick(r, ["unit session percentage"])),
      });
    }
    return { uploadType, headers, rowCount: ledger.length, ledger };
  }

  // cost_sheet
  const costs: AmzNormalizedCost[] = [];
  for (const r of normRows) {
    const sku = str(pick(r, ["sku", "seller sku"]));
    if (!sku) continue;
    costs.push({
      sku,
      asin: str(pick(r, ["asin"])) || null,
      productName: str(pick(r, ["product name", "title", "name"])) || null,
      fulfilmentType: str(pick(r, ["fulfilment type", "fulfillment type", "fulfilment"])) || "FBA",
      productCost: num(pick(r, ["product cost", "cogs", "purchase price"])),
      packagingCost: num(pick(r, ["packaging cost", "packing cost"])),
      freightIn: num(pick(r, ["freight in", "freight"])),
      labourCost: num(pick(r, ["labour cost", "labor cost"])),
      otherCost: num(pick(r, ["other cost"])),
      sellingGstPct: num(pick(r, ["selling gst", "selling gst %"]) ?? 18),
      purchaseGstPct: num(pick(r, ["purchase gst", "gst %"]) ?? 18),
      packagingGstPct: num(pick(r, ["packaging gst", "packaging gst %"]) ?? 18),
      isCostWithGst: ["yes", "true", "1", "y"].includes(str(pick(r, ["is cost with gst", "cost with gst"])).toLowerCase()),
      returnLossPct: num(pick(r, ["return loss", "return loss %"])),
      rtoPackagingLoss: num(pick(r, ["rto packaging loss", "rto loss"])),
      validFrom: normDate(pick(r, ["valid from", "effective from"])),
      validTo: normDate(pick(r, ["valid to", "effective to"])),
    });
  }
  return { uploadType: "cost_sheet" as const, headers, rowCount: costs.length, costs };
}
