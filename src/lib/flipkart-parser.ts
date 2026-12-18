import * as XLSX from "xlsx";

export type UploadType = "orders" | "payments" | "ads" | "ad_orders" | "cost_sheet";

export interface NormalizedOrder {
  orderId: string;
  orderItemId: string;
  sku: string;
  fsn?: string | null;
  productTitle?: string | null;
  orderDate: string;
  status: string;
  quantity: number;
  grossSales: number;
  returnSales: number;
  offerAmount: number;
  sellerOfferShare: number;
  fulfilmentSource: string | null;
  state: string | null;
  pincode: string | null;
}

export interface NormalizedSettlement {
  orderItemId: string;
  orderId: string | null;
  settlementDate: string | null;
  settlementValue: number; // final bank settlement value for this row (cash)
  saleAmount: number;
  refundAmount: number; // negative in source; stored as signed (usually <=0)
  totalOfferAmount: number;
  myShare: number; // seller share of discount (usually <=0)
  customerAddons: number;
  offerAdjustments: number;
  marketplaceFee: number;
  commissionFee: number;
  fixedFee: number;
  collectionFee: number;
  shippingFee: number;
  reverseShippingFee: number;
  gstOnFees: number;
  tcs: number;
  tds: number;
  claimPayment: number; // SPF/protection fund component (already included in settlementValue)
  chargedWeightGrams: number | null;
}

export interface NormalizedAccountAdjustment {
  category:
    | "ads"
    | "fines"
    | "storage_recall"
    | "non_order_spf"
    | "mp_fee_rebate"
    | "vas"
    | "google_ads"
    | "tax_recovery"
    | "other";
  sheetName: string;
  neftId: string | null;
  paymentDate: string | null;
  amount: number;
  gstAmount: number;
  totalValue: number;
  referenceId: string | null;
  rowType: string | null;
}

export interface NormalizedAd {
  reportType: "PAL" | "PCA";
  campaignName: string | null;
  adGroupKey?: string | null;
  sku: string | null;
  reportDate: string | null;
  views: number;
  clicks: number;
  unitsSold: number;
  adSpend: number;
  adRevenue: number;
  adGstCredit: number;
}

export interface NormalizedAdOrder {
  orderId: string;
  orderItemId: string | null;
  campaignId: string | null;
  campaignName: string | null;
  adGroupName: string | null;
  sku: string | null;
  fsn: string | null;
  orderDate: string | null;
  attributionType: string | null;
  unitsSold: number;
  adRevenue: number;
  adSpend: number;
}

export interface NormalizedCost {
  sku: string;
  productName: string | null;
  productCost: number;
  packagingCost: number;
  freightIn?: number;
  labourCost?: number;
  otherCost?: number;
  sellingGstPct: number;
  purchaseGstPct: number;
  packagingGstPct: number;
  isCostWithGst: boolean;
  returnLossPct: number;
  rtoPackagingLoss: number;
  actualWeightGrams: number | null;
  validFrom?: string | null;
  validTo?: string | null;
}

// Ad GST: prefer an explicit GST/tax column from the ads file; fall back to 18%.
const AD_GST_FALLBACK_PCT = 18;
function adGstFromRow(r: Record<string, unknown>, spend: number): number {
  const explicit = num(pick(r, ["gst amount", "ad gst", "gst on ads", "tax amount", "service tax"]));
  if (explicit > 0) return explicit;
  const pct = num(pick(r, ["gst %", "gst percent", "tax %", "tax percent"]));
  const appliedPct = pct > 0 ? pct : AD_GST_FALLBACK_PCT;
  return spend * (appliedPct / 100);
}

function num(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const cleaned = val.replace(/[₹,\s]/g, "").trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function str(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).replace(/\s+/g, " ").trim();
}

function cleanQuoted(val: unknown): string {
  return str(val).replace(/^"+|"+$/g, "").trim();
}

function cleanSku(val: unknown): string {
  return cleanQuoted(val).replace(/^SKU:\s*/i, "").trim();
}

function cleanOrderId(val: unknown): string {
  return cleanQuoted(val).replace(/^OD:\s*/i, "").trim();
}

function cleanFsn(val: unknown): string {
  return cleanQuoted(val).replace(/^FSN:\s*/i, "").trim().toUpperCase();
}

function cleanOrderItemId(val: unknown): string {
  return cleanQuoted(val).replace(/^OI:\s*/i, "").trim();
}

function normalizeDate(val: unknown): string {
  if (typeof val === "number" && val > 20000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    }
  }
  const s = str(val);
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // Handle DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return s.slice(0, 10);
}

/** Normalizes any header name: lowercase, strips "(Rs.)" / "(INR)" / "(g)", collapses punctuation */
function normKey(k: string): string {
  return k
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const KNOWN_HEADER_KEYWORDS = new Set([
  "order id",
  "order item id",
  "sku",
  "seller sku",
  "sku id",
  "fsn",
  "product title",
  "order date",
  "order item status",
  "quantity",
  "item quantity",
  "bank settlement value",
  "settlement value",
  "neft id",
  "payment date",
  "settlement date",
  "buyer invoice date",
  "final invoice amount",
  "event type",
  "commission fee",
  "commission",
  "fixed fee",
  "collection fee",
  "shipping charges",
  "shipping fee",
  "reverse shipping fee",
  "marketplace fee",
  "total tcs deducted",
  "tcs",
  "tds amount",
  "tds",
  "campaign id",
  "campaign name",
  "adgroup id",
  "adgroup name",
  "ad group name",
  "ad spend",
  "banner spend",
  "direct units sold",
  "indirect units sold",
  "attributed units",
  "attributed revenue",
  "direct revenue",
  "indirect revenue",
  "conversion rate",
  "roi",
  "product cost",
  "packaging cost",
  "invoice amount",
  "invoice date",
  "customer s delivery state",
  "customer s delivery pincode",
  "return status",
  "return type",
  "return id",
  "buyer invoice date",
]);

function pick(normRow: Record<string, unknown>, aliases: string[]): unknown {
  for (const a of aliases) {
    const na = normKey(a);
    if (normRow[na] !== undefined && str(normRow[na]) !== "") {
      return normRow[na];
    }
  }
  // Substring/fuzzy fallback for Flipkart header variations (e.g. "SKU Id", "Order Item Id ", "Product Cost (Rs)")
  const keys = Object.keys(normRow);
  for (const a of aliases) {
    const na = normKey(a);
    if (na.length < 3) continue;
    const matchKey = keys.find(
      (k) => (k.includes(na) || na.includes(k)) && str(normRow[k]) !== ""
    );
    if (matchKey) return normRow[matchKey];
  }
  return undefined;
}

/**
 * Flipkart .xlsx exports often write a broken <dimension ref="A1:Z1"/> in XML,
 * causing SheetJS to stop after row 1. Recompute the true !ref from all cells.
 */
function fixSheetRef(sheet: XLSX.WorkSheet) {
  let maxR = 0;
  let maxC = 0;
  for (const key of Object.keys(sheet)) {
    if (key.startsWith("!")) continue;
    const cell = XLSX.utils.decode_cell(key);
    if (cell.r > maxR) maxR = cell.r;
    if (cell.c > maxC) maxC = cell.c;
  }
  sheet["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: maxR, c: maxC },
  });
}

interface SmartSheetData {
  sheetName: string;
  headers: string[];
  normHeaders: string[];
  rows: Record<string, unknown>[];
  normRows: Record<string, unknown>[];
  metaDate: string | null;
  keywordScore: number;
}

function sheetToRowsSmart(
  sheet: XLSX.WorkSheet,
  sheetName = ""
): SmartSheetData {
  fixSheetRef(sheet);
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });
  if (matrix.length === 0) {
    return {
      sheetName,
      headers: [],
      normHeaders: [],
      rows: [],
      normRows: [],
      metaDate: null,
      keywordScore: 0,
    };
  }

  // Scan up to first 12 rows to find the TRUE header row (handles multi-row grouped headers in Flipkart Payments!)
  let headerIdx = 0;
  let bestScore = -1;
  let bestNonEmpty = 0;

  for (let i = 0; i < Math.min(12, matrix.length); i++) {
    const rowCells = (matrix[i] || []).map((c) => str(c)).filter(Boolean);
    if (rowCells.length < 2) continue;

    let kwScore = 0;
    for (const cell of rowCells) {
      const nk = normKey(cell);
      if (KNOWN_HEADER_KEYWORDS.has(nk)) kwScore += 2;
      else {
        for (const kw of KNOWN_HEADER_KEYWORDS) {
          if (kw.length >= 5 && nk.includes(kw)) {
            kwScore += 1;
            break;
          }
        }
      }
    }

    if (
      kwScore > bestScore ||
      (kwScore === bestScore && bestScore === 0 && rowCells.length > bestNonEmpty && rowCells.length >= 4)
    ) {
      bestScore = kwScore;
      bestNonEmpty = rowCells.length;
      headerIdx = i;
    }
  }

  let metaDate: string | null = null;
  if (headerIdx > 0) {
    for (let r = 0; r < headerIdx && !metaDate; r++) {
      const label = str((matrix[r] || [])[0]).toLowerCase();
      if (label && !label.includes("start")) continue; // use Start Time only
      for (const cell of matrix[r] || []) {
        if (typeof cell === "number" && cell > 30000 && cell < 80000) {
          metaDate = normalizeDate(Math.floor(cell)) || null;
          if (metaDate) break;
          continue;
        }
        const maybeDate = str(cell);
        if (/\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(maybeDate) || /\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(maybeDate)) {
          metaDate = normalizeDate(maybeDate) || null;
          if (metaDate) break;
        }
      }
    }
  }

  const rawHeaders = (matrix[headerIdx] || []).map((h) => str(h));
  const normHeaderArr = rawHeaders.map((h) => normKey(h));
  const headers = rawHeaders.filter(Boolean);
  const normHeaders = normHeaderArr.filter(Boolean);
  const rows: Record<string, unknown>[] = [];
  const normRows: Record<string, unknown>[] = [];

  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const line = matrix[r] || [];
    const obj: Record<string, unknown> = {};
    const nObj: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < rawHeaders.length; c++) {
      if (!rawHeaders[c]) continue;
      const val = line[c] ?? "";
      obj[rawHeaders[c]] = val;
      if (normHeaderArr[c] && nObj[normHeaderArr[c]] === undefined) {
        nObj[normHeaderArr[c]] = val;
      }
      if (str(val) !== "") hasValue = true;
    }
    if (hasValue) {
      rows.push(obj);
      normRows.push(nObj);
    }
  }

  return {
    sheetName,
    headers,
    normHeaders,
    rows,
    normRows,
    metaDate,
    keywordScore: bestScore,
  };
}

function scanAllSheets(wb: XLSX.WorkBook): SmartSheetData[] {
  return wb.SheetNames.map((name) => sheetToRowsSmart(wb.Sheets[name], name));
}

/**
 * Auto-detects the upload type strictly from the workbook's actual columns/sheets
 * (so random filenames like "4033fcfc...xlsx" or "s0u8sa052x9.csv" work accurately!).
 */
export function detectUploadTypeFromWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  fallbackType: UploadType
): UploadType {
  const wb = XLSX.read(buffer, { type: "array" });
  const sheets = scanAllSheets(wb);
  const allNormHeaders = new Set(sheets.flatMap((s) => s.normHeaders));

  const hasAny = (keys: string[]) =>
    keys.some((k) => {
      const nk = normKey(k);
      for (const h of allNormHeaders) {
        if (h === nk || h.includes(nk)) return true;
      }
      return false;
    });

  // Strictly require true payment settlement/fee markers for "payments" (never misclassify Sales Report or Returns Report as cash settlement!)
  if (
    hasAny([
      "bank settlement value",
      "settlement value",
      "neft id",
      "commission fee",
      "fixed fee",
      "total tcs deducted",
    ])
  ) {
    return "payments";
  }

  // PLA Campaign Order Report has BOTH Order/Order Item ID and Campaign/Attribution markers (and NOT bank settlement fees)
  if (
    hasAny(["order id", "order item id", "sub order id", "sub order item id"]) &&
    hasAny([
      "campaign name",
      "campaign id",
      "adgroup id",
      "adgroup name",
      "ad group name",
      "attribution type",
      "attributed revenue",
      "attributed gmv",
      "attributed units",
      "direct units sold",
      "direct units",
    ])
  ) {
    return "ad_orders";
  }

  if (
    hasAny(["banner spend", "ad spend", "campaign name", "direct units sold", "views"])
  ) {
    return "ads";
  }

  if (hasAny(["product cost", "packaging cost", "is cost with gst"])) {
    return "cost_sheet";
  }

  if (
    hasAny(["order item id", "order id"]) &&
    hasAny([
      "order item status",
      "order status",
      "order date",
      "buyer invoice date",
      "invoice date",
      "return id",
      "return type",
      "return status",
    ])
  ) {
    return "orders";
  }

  const lower = fileName.toLowerCase();
  if (lower.includes("campaign_order") || lower.includes("campaign order") || lower.includes("ad_order"))
    return "ad_orders";
  if (lower.includes("pca") || lower.includes("pal") || lower.includes("ads"))
    return "ads";
  if (lower.includes("payment") || lower.includes("settle"))
    return "payments";
  if (lower.includes("order") || lower.includes("sales") || lower.includes("return"))
    return "orders";
  if (lower.includes("cost")) return "cost_sheet";
  return fallbackType;
}

export function inferReportMeta(parsed: {uploadType: UploadType; orders?: NormalizedOrder[]; salesOrders?: NormalizedOrder[]; settlements?: NormalizedSettlement[]; ads?: NormalizedAd[]; adOrders?: NormalizedAdOrder[]; costs?: NormalizedCost[];}): Record<string, unknown> {
  const dates: string[] = [];
  const skus = new Set<string>();
  let rowsWithSku = 0;
  let rowsWithDate = 0;
  const pushDate = (d?: string | null) => { if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) { dates.push(d); rowsWithDate++; } };
  const pushSku = (v?: string | null) => { const x = String(v||'').trim(); if (x) { skus.add(x.toUpperCase()); rowsWithSku++; } };

  if (parsed.uploadType === 'orders') {
    for (const r of parsed.orders || []) { pushDate(r.orderDate); pushSku(r.sku); }
  } else if (parsed.uploadType === 'payments') {
    for (const r of parsed.salesOrders || []) { pushDate(r.orderDate); pushSku(r.sku); }
    for (const r of parsed.settlements || []) { pushDate(r.settlementDate); }
  } else if (parsed.uploadType === 'ads') {
    for (const r of parsed.ads || []) { pushDate(r.reportDate); pushSku(r.sku || undefined); }
  } else if (parsed.uploadType === 'ad_orders') {
    for (const r of parsed.adOrders || []) { pushDate(r.orderDate); pushSku(r.sku || undefined); }
  } else if (parsed.uploadType === 'cost_sheet') {
    for (const r of parsed.costs || []) { pushSku(r.sku); }
  }
  dates.sort();
  const minDate = dates[0] || null;
  const maxDate = dates[dates.length-1] || null;
  const months = Array.from(new Set(dates.map(d=>d.slice(0,7)))).sort();
  let granularity = 'unknown';
  if (parsed.uploadType === 'ads') {
    const hasDate = rowsWithDate > 0;
    const hasSku = rowsWithSku > 0;
    granularity = hasDate && hasSku ? 'sku_date' : hasDate ? 'date_campaign' : hasSku ? 'sku_summary' : 'summary';
  } else if (parsed.uploadType === 'ad_orders') {
    granularity = 'campaign_order';
  } else if (parsed.uploadType === 'payments') {
    granularity = ((parsed.salesOrders?.length ? 'sales_rows+' : '') + 'settlement_rows');
  } else if (parsed.uploadType === 'orders') {
    granularity = 'order_item';
  } else if (parsed.uploadType === 'cost_sheet') {
    granularity = 'sku_master';
  }
  return {
    minDate,
    maxDate,
    months,
    granularity,
    uniqueSkus: skus.size,
    rowsWithDate,
    rowsWithSku,
    hasFsn: parsed.uploadType === 'orders' ? true : undefined,
    salesRowCount: parsed.salesOrders?.length || 0,
    settlementRowCount: parsed.settlements?.length || 0,
  };
}

export function parseWorkbookForUpload(
  buffer: ArrayBuffer,
  uploadType: UploadType,
  fileName: string
) {
  const wb = XLSX.read(buffer, { type: "array" });
  const allSheets = scanAllSheets(wb);

  if (uploadType === "orders") {
    const best =
      allSheets.find((s) =>
        s.normHeaders.some((h) => h.includes("order item id"))
      ) ??
      allSheets.find((s) => s.rows.length > 0) ??
      allSheets[0];

    const orders: NormalizedOrder[] = (best?.normRows ?? [])
      .filter((r) => cleanOrderItemId(pick(r, ["order item id"])) !== "")
      .map((r) => {
        const rawOrderStatus = str(
          r["order item status"] ?? r["order status"] ?? r["status"] ?? ""
        )
          .toUpperCase()
          .replace(/\s+/g, "_");
        const returnType = str(pick(r, ["return type", "event sub type"])).toLowerCase();
        const returnStatus = str(pick(r, ["return status", "item return status"])).toLowerCase();
        let resolvedStatus = rawOrderStatus;
        if (!resolvedStatus) {
          if (returnStatus.includes("requested") || returnStatus.includes("approved") || returnStatus.includes("pickup") || returnStatus.includes("in transit")) {
            resolvedStatus = "RETURN_REQUESTED";
          } else if (returnType.includes("rto") || returnType.includes("courier return") || returnType.includes("logistics return")) {
            resolvedStatus = "RTO";
          } else if (returnType.includes("return") || returnType.includes("rvp") || returnStatus.includes("completed") || returnStatus.includes("returned")) {
            resolvedStatus = "RETURNED";
          } else {
            resolvedStatus = "DELIVERED";
          }
        } else if (resolvedStatus.includes("RETURN_REQUEST") || resolvedStatus.includes("RETURN_APPROVED")) {
          resolvedStatus = "RETURN_REQUESTED";
        } else if (resolvedStatus.includes("LOGISTICS_RETURN")) {
          resolvedStatus = "RTO";
        }
        return {
          orderId: cleanOrderId(pick(r, ["order id"])),
          orderItemId: cleanOrderItemId(pick(r, ["order item id"])),
          sku: cleanSku(pick(r, ["sku", "seller sku", "sku id"])),
          fsn: cleanFsn(pick(r, ["fsn", "flipkart serial number", "listing fsn"])) || null,
          productTitle: cleanQuoted(pick(r, ["product title", "product name", "title"])) || null,
          orderDate: normalizeDate(
            pick(r, ["order date", "dispatch date", "buyer invoice date", "invoice date", "return requested date", "return approval date"])
          ),
          status: resolvedStatus,
          quantity: Math.max(1, num(pick(r, ["quantity", "item quantity"]) ?? 1)),
          grossSales: Math.max(
            0,
            num(pick(r, ["gross sales", "selling price", "final invoice amount", "buyer invoice amount", "invoice amount"]) ?? 0)
          ),
          returnSales: 0,
          offerAmount: 0,
          sellerOfferShare: 0,
          fulfilmentSource:
            str(pick(r, ["is shopsy order", "shopsy order"])).toLowerCase() === "yes"
              ? "Shopsy"
              : str(pick(r, ["fulfilment source", "fulfilment type", "fulfillment type"])) || null,
          state: str(pick(r, ["customer s delivery state", "delivery state", "buyer state", "state"])) || null,
          pincode: str(pick(r, ["customer s delivery pincode", "delivery pincode", "buyer pincode", "pincode"])) || null,
        };
      });

    return {
      sheetName: best?.sheetName ?? wb.SheetNames[0],
      headers: best?.headers ?? [],
      rowCount: orders.length,
      orders,
    };
  }

  if (uploadType === "payments") {
    // Pick ALL order/settlement data sheets (Orders, Sales Report, Cash Back Report)
    // Explicitly exclude GST_Details, Storage_Recall, TDS, MP Fee Rebate, Non_Order_SPF, Summary, Help
    const excludedSheets = [
      "gst_details",
      "storage_recall",
      "tds",
      "mp fee rebate",
      "non_order_spf",
      "summary",
      "help",
    ];
    const dataSheets = allSheets.filter((s) => {
      const nameLower = s.sheetName.toLowerCase();
      if (excludedSheets.some((ex) => nameLower.includes(ex))) return false;
      return (
        s.rows.length > 0 &&
        s.normHeaders.some(
          (h) => h === "order item id" || h.includes("order item id")
        )
      );
    });

    const fallbackSheet =
      dataSheets[0] ??
      allSheets.find((s) => s.rows.length > 0) ??
      allSheets[0];

    const salesOrders: NormalizedOrder[] = [];
    const settlements: NormalizedSettlement[] = [];

    for (const sheet of dataSheets) {
      const isCashbackSheet = sheet.sheetName.toLowerCase().includes("cash back");

      if (isCashbackSheet) {
        for (const r of sheet.normRows) {
          const orderItemId = cleanOrderItemId(pick(r, ["order item id"]));
          if (!orderItemId) continue;
          settlements.push({
            orderItemId,
            orderId: str(pick(r, ["order id"])) || null,
            settlementDate: normalizeDate(
              pick(r, ["invoice date", "settlement date", "payment date"])
            ),
            settlementValue: num(pick(r, ["invoice amount", "settlement value"])),
            saleAmount: Math.max(0, num(pick(r, ["invoice amount", "sale amount"]))),
            refundAmount: 0,
            totalOfferAmount: num(pick(r, ["total discount", "total offer amount", "offer amount"])),
            myShare: num(pick(r, ["seller share", "my share", "your share"])),
            customerAddons: num(pick(r, ["customer add ons amount", "customer addons amount", "customer add-on amount", "customer add on amount"])),
            offerAdjustments: num(pick(r, ["offer adjustments", "offer adjustment"])),
            marketplaceFee: 0,
            commissionFee: 0,
            fixedFee: 0,
            collectionFee: 0,
            shippingFee: 0,
            reverseShippingFee: 0,
            gstOnFees: 0,
            tcs: num(pick(r, ["total tcs deducted", "tcs"])),
            tds: num(pick(r, ["tds amount", "tds"])),
            claimPayment: 0,
            chargedWeightGrams: null,
          });
        }
        continue;
      }

      for (const r of sheet.normRows) {
        const orderItemId = cleanOrderItemId(pick(r, ["order item id"]));
        if (!orderItemId) continue;

        const eventType = str(
          pick(r, ["event type", "event sub type", "return type", "order status", "item return status"])
        ).toLowerCase();
        const settleRaw = pick(r, [
          "bank settlement value",
          "settlement value",
          "total settlement",
          "neft amount",
        ]);
        const invoiceAmt = num(
          pick(r, [
            "final invoice amount",
            "sale amount",
            "price after discount",
            "order item value",
          ])
        );
        const hasBankSettle = settleRaw !== undefined && str(settleRaw) !== "";
        const rawSettleNum = hasBankSettle ? num(settleRaw) : invoiceAmt;

        const refundRaw = num(pick(r, ["refund"]));
        const refundAmt = Math.abs(refundRaw);
        const isReturn =
          eventType.includes("return") ||
          eventType.includes("cancel") ||
          eventType.includes("rto") ||
          refundRaw < 0;

        const tcs = num(pick(r, ["total tcs deducted", "tcs", "tcs amount"]));
        const tds = num(pick(r, ["tds amount", "tds"]));
        const commissionFee = -num(pick(r, ["commission fee", "commission"]));
        const fixedFee = -num(pick(r, ["fixed fee"]));
        const collectionFee = -num(pick(r, ["collection fee"]));
        const shippingCharges = -num(
          pick(r, ["shipping charges", "shipping fee", "forward shipping fee"])
        );
        const reverseShippingFee = -num(
          pick(r, ["reverse shipping fee"])
        );
        const explicitMpFee = -num(
          pick(r, ["marketplace fee", "total marketplace fee"])
        );
        const computedMpFee =
          explicitMpFee !== 0
            ? explicitMpFee
            : commissionFee + fixedFee + collectionFee + shippingCharges + reverseShippingFee;

        const skuVal = cleanSku(pick(r, ["sku", "seller sku", "sku id"]));
        const orderIdVal = str(pick(r, ["order id"]));
        const orderDateRaw = pick(r, ["order date", "dispatch date"]);
        const settleDateRaw = pick(r, [
          "neft date",
          "payment date",
          "settlement date",
          "buyer invoice date",
          "order date",
        ]);

        if (skuVal || orderIdVal) {
          const eventText = eventType || "";
          const statusText = eventText;
          const isReturnRequested = /return requested|return request|return approved|open return|return in transit|pickup pending/i.test(statusText);
          salesOrders.push({
            orderId: cleanOrderId(orderIdVal),
            orderItemId,
            sku: skuVal,
            fsn: cleanFsn(pick(r, ["fsn", "flipkart serial number"])) || null,
            productTitle: cleanQuoted(pick(r, ["product title", "product name"])) || null,
            orderDate: normalizeDate(orderDateRaw ?? settleDateRaw),
            status: eventText.includes("cancel")
              ? "CANCELLED"
              : eventText.includes("rto") || eventText.includes("logistics return")
              ? "RTO"
              : isReturnRequested
              ? "RETURN_REQUESTED"
              : isReturn
              ? "RETURNED"
              : "DELIVERED",
            quantity: Math.max(1, num(pick(r, ["item quantity", "quantity"]) ?? 1)),
            grossSales:
              invoiceAmt > 0
                ? Math.abs(invoiceAmt)
                : isReturn
                ? 0
                : Math.max(0, rawSettleNum),
            returnSales:
              refundAmt > 0
                ? refundAmt
                : isReturn
                ? Math.abs(invoiceAmt || rawSettleNum)
                : 0,
            offerAmount: num(pick(r, ["total discount", "total offer amount"])),
            sellerOfferShare: num(pick(r, ["seller share", "my share"])),
            fulfilmentSource:
              str(pick(r, ["is shopsy order", "shopsy order"])).toLowerCase() === "yes"
                ? "Shopsy"
                : str(pick(r, ["fulfilment type", "fulfillment type"])) || "Flipkart",
            state: str(pick(r, ["customer s delivery state", "delivery state"])) || null,
            pincode: str(pick(r, ["customer s delivery pincode", "delivery pincode"])) || null,
          });
        }

        const chargedWeightRaw = pick(r, [
          "charged weight",
          "chargeable wt slab",
          "dead weight",
          "order weight",
        ]);
        const chargedWeightNum =
          chargedWeightRaw !== undefined && str(chargedWeightRaw) !== ""
            ? num(chargedWeightRaw)
            : null;
        const chargedWeightGrams =
          chargedWeightNum !== null && chargedWeightNum > 0
            ? chargedWeightNum < 50
              ? Math.round(chargedWeightNum * 1000)
              : Math.round(chargedWeightNum)
            : null;

        const saleAmount = invoiceAmt;
        const refundAmount = refundRaw < 0 ? refundRaw : (refundAmt > 0 ? -refundAmt : (isReturn && !hasBankSettle ? -Math.abs(invoiceAmt || rawSettleNum) : 0));
        const totalOfferAmount = num(pick(r, ["total discount", "total offer amount", "offer amount"]));
        const myShare = num(pick(r, ["seller share", "my share", "your share"]));
        const customerAddons = num(pick(r, ["customer add ons amount", "customer addons amount", "customer add-on amount", "customer add on amount"]));
        const offerAdjustments = num(pick(r, ["offer adjustments", "offer adjustment"]));

        settlements.push({
          orderItemId,
          orderId: orderIdVal || null,
          settlementDate: normalizeDate(settleDateRaw),
          settlementValue: hasBankSettle
            ? rawSettleNum
            : isReturn
            ? -Math.abs(rawSettleNum)
            : rawSettleNum,
          saleAmount,
          refundAmount,
          totalOfferAmount,
          myShare,
          customerAddons,
          offerAdjustments,
          marketplaceFee: computedMpFee,
          commissionFee,
          fixedFee,
          collectionFee,
          shippingFee: shippingCharges,
          reverseShippingFee,
          gstOnFees: -num(pick(r, ["gst on mp fees", "taxes", "gst on marketplace fees"])),
          tcs,
          tds,
          claimPayment: num(pick(r, ["spf claim", "claim payment", "protection fund"])),
          chargedWeightGrams,
        });
      }
    }

    const accountAdjustments: NormalizedAccountAdjustment[] = [];
    for (const sheet of allSheets) {
      const sName = sheet.sheetName;
      const sLower = sName.toLowerCase().trim();
      if (
        !sLower ||
        sLower.includes("report help") ||
        sLower.includes("summary") ||
        sLower.includes("gst_details") ||
        sLower === "orders" ||
        sLower.includes("cash back") ||
        sLower.includes("sales report")
      ) {
        continue;
      }

      let category: NormalizedAccountAdjustment["category"] | null = null;
      if (sLower === "ads" || sLower.includes("ads fees")) category = "ads";
      else if (sLower.includes("google ads")) category = "google_ads";
      else if (sLower.includes("fines")) category = "fines";
      else if (sLower.includes("storage_recall") || sLower.includes("storage")) category = "storage_recall";
      else if (sLower.includes("non_order_spf") || sLower.includes("non order spf")) category = "non_order_spf";
      else if (sLower.includes("mp fee rebate") || sLower.includes("rebate")) category = "mp_fee_rebate";
      else if (
        sLower.includes("value added services") ||
        sLower.includes("review accelerator") ||
        sLower.includes("insight subscription") ||
        sLower.includes("support services")
      ) {
        category = "vas";
      } else if (sLower.includes("tcs_recovery") || sLower === "tds") {
        category = "tax_recovery";
      }
      if (!category) continue;

      for (const r of sheet.normRows) {
        const neftId = str(pick(r, ["neft id"])) || null;
        const paymentDate =
          normalizeDate(
            pick(r, ["payment date", "transaction date", "purchase date", "rebate processing date", "claim date"])
          ) || null;
        let totalValue = 0;
        let gstAmount = 0;
        let amount = 0;
        let rowType: string | null = null;
        let referenceId: string | null = null;

        if (category === "ads") {
          const redeem = num(pick(r, ["wallet redeem"]));
          const reversal = num(pick(r, ["wallet redeem reversal"]));
          const topup = num(pick(r, ["wallet topup"]));
          const refund = num(pick(r, ["wallet refund"]));
          gstAmount = num(pick(r, ["gst on ads fees", "gst on ads"]));
          const rawSettle = pick(r, ["settlement value sum", "settlement value"]);
          totalValue =
            rawSettle !== undefined && str(rawSettle) !== ""
              ? num(rawSettle)
              : redeem + reversal + topup + refund + gstAmount;
          amount = totalValue - gstAmount;
          rowType = str(pick(r, ["type"])) || "Ads";
          referenceId = str(pick(r, ["campaign transaction id", "campaign id", "transaction id"])) || null;
        } else if (category === "fines") {
          const rawSettle = pick(r, ["settlement value", "total amount"]);
          totalValue = num(rawSettle);
          gstAmount = num(pick(r, ["gst on amount"]));
          const preRaw = r["amount"] !== undefined && str(r["amount"]) !== "" ? num(r["amount"]) : null;
          amount = preRaw !== null ? preRaw : totalValue - gstAmount;
          rowType = str(pick(r, ["transaction name", "transaction details"])) || "Fines";
          referenceId = str(pick(r, ["transaction id"])) || null;
        } else if (category === "storage_recall") {
          const rawSettle = pick(r, ["settlement value", "total amount"]);
          gstAmount = num(pick(r, ["gst on storage recall fees", "gst on storage"]));
          const feeRaw = num(pick(r, ["marketplacefees", "marketplace fees"]));
          totalValue = rawSettle !== undefined && str(rawSettle) !== "" ? num(rawSettle) : feeRaw + gstAmount;
          amount = feeRaw !== 0 ? feeRaw : totalValue - gstAmount;
          rowType = str(pick(r, ["service name"])) || "Storage_Recall";
          referenceId = str(pick(r, ["recall id", "listing id", "fsn"])) || null;
        } else if (category === "non_order_spf") {
          totalValue = num(pick(r, ["settlement value"]));
          amount = totalValue;
          rowType = str(pick(r, ["protection reason"])) || "Non-Order SPF";
          referenceId = str(pick(r, ["claim id", "seller sku", "fsn"])) || null;
        } else if (category === "mp_fee_rebate") {
          totalValue = num(pick(r, ["settlement value"]));
          amount = totalValue;
          rowType = str(pick(r, ["neft type"])) || "MP Fee Rebate";
          referenceId = str(pick(r, ["order item id", "order id", "sku"])) || null;
        } else if (category === "google_ads" || category === "vas") {
          const rawSettle = pick(r, ["settlement value", "total amount"]);
          totalValue = num(rawSettle);
          gstAmount = num(pick(r, ["gst on service amount", "gst on amount"]));
          const svcRaw =
            r["service amount"] !== undefined && str(r["service amount"]) !== ""
              ? num(r["service amount"])
              : null;
          amount = svcRaw !== null ? svcRaw : totalValue - gstAmount;
          rowType = str(pick(r, ["service name", "service details"])) || sName;
          referenceId = str(pick(r, ["service order id"])) || null;
        } else {
          totalValue = num(pick(r, ["settlement value"]));
          amount = totalValue;
          rowType = str(pick(r, ["settlement type"])) || sName;
          referenceId = str(pick(r, ["service order id", "id"])) || null;
        }

        // Ignore blank template / repeated subtotal lines lacking any money or transaction identity
        if (Math.abs(totalValue) < 1e-6 && Math.abs(amount) < 1e-6 && Math.abs(gstAmount) < 1e-6) {
          continue;
        }
        if (!neftId && !paymentDate && !referenceId) {
          continue;
        }

        accountAdjustments.push({
          category,
          sheetName: sName,
          neftId,
          paymentDate,
          amount,
          gstAmount,
          totalValue,
          referenceId,
          rowType,
        });
      }
    }

    return {
      sheetName:
        dataSheets.map((s) => s.sheetName).join(" + ") ||
        fallbackSheet?.sheetName ||
        wb.SheetNames[0],
      headers: fallbackSheet?.headers ?? [],
      rowCount: settlements.length,
      salesOrders,
      settlements,
      accountAdjustments,
    };
  }

  if (uploadType === "ads") {
    const best =
      allSheets.find((s) =>
        s.normHeaders.some(
          (h) =>
            h.includes("banner spend") ||
            h.includes("ad spend") ||
            h.includes("campaign")
        )
      ) ??
      allSheets.find((s) => s.rows.length > 0) ??
      allSheets[0];

    const isPCA =
      (best?.normHeaders ?? []).some(
        (h) => h.includes("banner spend") || h.includes("banner id")
      ) || fileName.toLowerCase().includes("pca");

    const ads: NormalizedAd[] = (best?.normRows ?? [])
      .map((r) => {
        if (isPCA) {
          const spend = num(pick(r, ["banner spend", "ad spend", "spend"]));
          const directRev = num(pick(r, ["direct revenue"]));
          const indirectRev = num(pick(r, ["indirect revenue"]));
          return {
            reportType: "PCA" as const,
            campaignName: str(pick(r, ["campaign name"])) || null,
            adGroupKey:
              str(pick(r, ["banner id", "ad group id", "adgroup id", "ad group name", "adgroup name"])) || null,
            sku: null,
            reportDate: best?.metaDate ?? null,
            views: num(pick(r, ["views"])),
            clicks: num(pick(r, ["clicks"])),
            unitsSold:
              num(pick(r, ["direct units"])) + num(pick(r, ["indirect units"])),
            adSpend: spend,
            adRevenue: directRev + indirectRev,
            adGstCredit: adGstFromRow(r, spend),
          };
        } else {
          const spend = num(pick(r, ["ad spend", "spend"]));
          return {
            reportType: "PAL" as const,
            campaignName: str(pick(r, ["campaign name"])) || null,
            adGroupKey:
              str(pick(r, ["adgroup id", "ad group id", "adgroup name", "ad group name"])) || null,
            sku: cleanSku(pick(r, ["sku id", "sku", "seller sku"])) || null,
            reportDate: best?.metaDate ?? null,
            views: num(pick(r, ["views"])),
            clicks: num(pick(r, ["clicks"])),
            unitsSold:
              num(pick(r, ["direct units sold"])) +
              num(pick(r, ["indirect units sold"])),
            adSpend: spend,
            adRevenue: num(pick(r, ["total revenue", "revenue"])),
            adGstCredit: adGstFromRow(r, spend),
          };
        }
      })
      .filter((a) => a.adSpend > 0 || a.views > 0 || a.clicks > 0 || a.campaignName !== null);

    return {
      sheetName: best?.sheetName ?? wb.SheetNames[0],
      headers: best?.headers ?? [],
      rowCount: ads.length,
      ads,
    };
  }

  if (uploadType === "ad_orders") {
    const best =
      allSheets.find(
        (s) =>
          s.normHeaders.some((h) => h.includes("order id") || h.includes("order item id")) &&
          s.normHeaders.some(
            (h) =>
              h.includes("campaign") ||
              h.includes("adgroup") ||
              h.includes("ad group") ||
              h.includes("attributed") ||
              h.includes("direct units")
          )
      ) ??
      allSheets.find((s) => s.rows.length > 0) ??
      allSheets[0];

    const adOrders: NormalizedAdOrder[] = (best?.normRows ?? [])
      .map((r) => {
        const orderIdRaw = cleanOrderId(pick(r, ["order id", "sub order id", "fk order id", "orderid"]));
        const orderItemIdRaw = cleanOrderItemId(pick(r, ["order item id", "sub order item id", "orderitem id"])) || null;
        const orderId = orderIdRaw || orderItemIdRaw || "";
        const directUnits = num(pick(r, ["direct units sold", "direct units"]));
        const indirectUnits = num(pick(r, ["indirect units sold", "indirect units"]));
        const explicitUnits = num(pick(r, ["attributed units", "units sold", "units", "quantity"]));
        const unitsSold =
          directUnits + indirectUnits > 0
            ? Math.round(directUnits + indirectUnits)
            : explicitUnits > 0
            ? Math.round(explicitUnits)
            : 1;

        const directRev = num(pick(r, ["direct revenue"]));
        const indirectRev = num(pick(r, ["indirect revenue"]));
        const explicitRev = num(
          pick(r, ["total revenue", "attributed revenue", "attributed gmv", "revenue", "order value", "sales"])
        );
        const adRevenue = explicitRev > 0 ? explicitRev : directRev + indirectRev;
        const adSpend = num(pick(r, ["ad spend", "spend", "attributed spend", "cost"]));

        const rawAttr = cleanQuoted(pick(r, ["attribution type", "attribution", "ad type"]));
        const attributionType =
          rawAttr ||
          (directUnits > 0 || directRev > 0
            ? "Direct"
            : indirectUnits > 0 || indirectRev > 0
            ? "Indirect"
            : "Paid");

        return {
          orderId,
          orderItemId: orderItemIdRaw,
          campaignId: cleanQuoted(pick(r, ["campaign id"])) || null,
          campaignName: cleanQuoted(pick(r, ["campaign name", "campaign"])) || null,
          adGroupName: cleanQuoted(pick(r, ["adgroup name", "ad group name", "ad group"])) || null,
          sku: cleanSku(pick(r, ["sku id", "seller sku", "sku"])) || null,
          fsn: cleanFsn(pick(r, ["fsn", "product id", "listing fsn"])) || null,
          orderDate:
            normalizeDate(
              pick(r, ["order date", "conversion date", "attributed date", "date", "report date"])
            ) ||
            best?.metaDate ||
            null,
          attributionType,
          unitsSold,
          adRevenue,
          adSpend,
        };
      })
      .filter((r) => Boolean(r.orderId || r.orderItemId));

    return {
      sheetName: best?.sheetName ?? wb.SheetNames[0],
      headers: best?.headers ?? [],
      rowCount: adOrders.length,
      adOrders,
    };
  }

  // cost_sheet
  const best =
    allSheets.find((s) =>
      s.normHeaders.some((h) => h === "sku" || h.includes("product cost"))
    ) ??
    allSheets.find((s) => s.rows.length > 0) ??
    allSheets[0];

  const costs: NormalizedCost[] = (best?.normRows ?? [])
    .filter((r) => cleanSku(pick(r, ["sku", "sku id", "seller sku"])) !== "")
    .map((r) => ({
      sku: cleanSku(pick(r, ["sku", "sku id", "seller sku"])),
      productName: str(pick(r, ["product name", "name", "item name"])) || null,
      productCost: num(pick(r, ["product cost", "product cost (rs)", "cogs", "purchase price", "cost price", "landing cost"]) ?? 0),
      packagingCost: num(pick(r, ["packaging cost", "packaging cost (rs)", "packing cost"]) ?? 0),
      freightIn: num(pick(r, ["freight in", "inward freight", "freight", "shipping in"]) ?? 0),
      labourCost: num(pick(r, ["labour", "labor", "labour cost", "labor cost"]) ?? 0),
      otherCost: num(pick(r, ["other cost", "misc cost", "miscellaneous cost"]) ?? 0),
      sellingGstPct: num(pick(r, ["selling gst", "selling gst pct", "selling gst %"]) ?? 18),
      purchaseGstPct: num(pick(r, ["purchase gst", "gst", "purchase gst %", "gst percent", "gst %"]) ?? 18),
      packagingGstPct: num(pick(r, ["packaging gst", "packaging gst percent", "packaging gst %"]) ?? 18),
      isCostWithGst:
        ["yes", "true", "1", "y"].includes(
          str(pick(r, ["is cost with gst", "is product cost with gst", "cost with gst"])).toLowerCase()
        ),
      returnLossPct: num(pick(r, ["return loss", "return loss percent", "return loss %"]) ?? 0),
      rtoPackagingLoss: num(pick(r, ["rto packaging loss", "rto loss"]) ?? 0),
      actualWeightGrams:
        pick(r, ["actual weight", "actual weight (g)", "weight", "weight (g)"]) !== undefined
          ? num(pick(r, ["actual weight", "actual weight (g)", "weight", "weight (g)"]))
          : null,
      validFrom: normalizeDate(pick(r, ["valid from", "effective from", "cost from"])) || null,
      validTo: normalizeDate(pick(r, ["valid to", "effective to", "cost to"])) || null,
    }));

  return {
    sheetName: best?.sheetName ?? wb.SheetNames[0],
    headers: best?.headers ?? [],
    rowCount: costs.length,
    costs,
  };
}
