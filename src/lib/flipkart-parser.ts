import * as XLSX from "xlsx";

export type UploadType = "payments" | "orders" | "ads" | "cost_sheet";

export interface NormalizedOrder {
  orderId: string;
  orderItemId: string;
  sku: string;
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
  settlementValue: number;
  marketplaceFee: number;
  commissionFee: number;
  fixedFee: number;
  collectionFee: number;
  shippingFee: number;
  reverseShippingFee: number;
  gstOnFees: number;
  tcs: number;
  tds: number;
  claimPayment: number;
  chargedWeightGrams: number | null;
}

export interface NormalizedAd {
  reportType: "PLA" | "PCA" | "GOOGLE";
  campaignName: string | null;
  sku: string | null;
  reportDate: string | null;
  views: number;
  clicks: number;
  unitsSold: number;
  adSpend: number;
  adRevenue: number;
  adGstCredit: number;
}

export interface NormalizedCost {
  sku: string;
  productName: string | null;
  productCost: number;
  packagingCost: number;
  sellingGstPct: number;
  purchaseGstPct: number;
  packagingGstPct: number;
  isCostWithGst: boolean;
  returnLossPct: number;
  rtoPackagingLoss: number;
  actualWeightGrams: number | null;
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
  return String(val).replace(/^"+|"+$/g, "").trim();
}

function cleanSku(val: unknown): string {
  return str(val).replace(/^SKU:\s*/i, "").trim();
}

function cleanOrderItemId(val: unknown): string {
  return str(val)
    .replace(/^"+|"+$/g, "")
    .replace(/^OI:\s*/i, "")
    .trim();
}

function normalizeDate(val: unknown): string {
  if (typeof val === "number" && val > 20000) {
    // Excel serial date
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    }
  }
  const s = str(val);
  if (!s) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return s.slice(0, 10);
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

/**
 * Reads a sheet where the header row might be on row 1 OR row 3 (like PCA/PAL CSVs
 * which have 2 metadata date rows at the top).
 */
function sheetToRowsSmart(sheet: XLSX.WorkSheet): {
  headers: string[];
  rows: Record<string, unknown>[];
  metaDate: string | null;
} {
  fixSheetRef(sheet);
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });
  if (matrix.length === 0) return { headers: [], rows: [], metaDate: null };

  // Find header row (first row with >= 5 non-empty cells)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i++) {
    const nonEmpty = (matrix[i] || []).filter((c) => str(c) !== "").length;
    if (nonEmpty >= 5) {
      headerIdx = i;
      break;
    }
  }

  let metaDate: string | null = null;
  if (headerIdx > 0 && matrix[0]?.[0]) {
    metaDate = normalizeDate(matrix[0][0]);
  }

  const rawHeaders = (matrix[headerIdx] || []).map((h) => str(h));
  const headers = rawHeaders.filter(Boolean);
  const rows: Record<string, unknown>[] = [];

  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const line = matrix[r] || [];
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < rawHeaders.length; c++) {
      if (!rawHeaders[c]) continue;
      obj[rawHeaders[c]] = line[c] ?? "";
      if (str(line[c]) !== "") hasValue = true;
    }
    if (hasValue) rows.push(obj);
  }

  return { headers, rows, metaDate };
}

export function parseWorkbookForUpload(
  buffer: ArrayBuffer,
  uploadType: UploadType,
  fileName: string
) {
  const wb = XLSX.read(buffer, { type: "array" });

  if (uploadType === "orders") {
    const sheetName =
      wb.SheetNames.find((n) => n.toLowerCase() === "orders") ??
      wb.SheetNames[0];
    const { headers, rows } = sheetToRowsSmart(wb.Sheets[sheetName]);
    const orders: NormalizedOrder[] = rows
      .filter((r) => cleanOrderItemId(r["order_item_id"] ?? r["Order Item ID"]) !== "")
      .map((r) => ({
        orderId: str(r["order_id"] ?? r["Order ID"]),
        orderItemId: cleanOrderItemId(r["order_item_id"] ?? r["Order Item ID"]),
        sku: cleanSku(r["sku"] ?? r["SKU"]),
        orderDate: normalizeDate(r["order_date"] ?? r["Order Date"]),
        status: str(r["order_item_status"] ?? r["Order Item Status"] ?? "DELIVERED").toUpperCase(),
        quantity: Math.max(1, num(r["quantity"] ?? r["Quantity"] ?? 1)),
        grossSales: num(r["gross_sales"] ?? 0),
        returnSales: 0,
        offerAmount: 0,
        sellerOfferShare: 0,
        fulfilmentSource: str(r["fulfilment_source"] ?? r["fulfilment_type"]) || null,
        state: null,
        pincode: null,
      }));

    return { sheetName, headers, rowCount: orders.length, orders };
  }

  if (uploadType === "payments") {
    const salesSheetName =
      wb.SheetNames.find((n) => n.toLowerCase().includes("sales")) ??
      wb.SheetNames[0];
    const cashbackSheetName = wb.SheetNames.find((n) =>
      n.toLowerCase().includes("cash back")
    );

    const { headers, rows } = sheetToRowsSmart(wb.Sheets[salesSheetName]);

    // Also build orders-enrichment + settlements from Sales Report
    const salesOrders: NormalizedOrder[] = [];
    const settlements: NormalizedSettlement[] = [];

    for (const r of rows) {
      const orderItemId = cleanOrderItemId(r["Order Item ID"] ?? r["order_item_id"]);
      if (!orderItemId) continue;

      const eventType = str(r["Event Type"] ?? r["Event Sub Type"]).toLowerCase();
      const isReturn =
        eventType.includes("return") || eventType.includes("cancel");
      const invoiceAmt = num(
        r["Final Invoice Amount (Price after discount+Shipping Charges)"] ??
          r["Final Invoice Amount"] ??
          r["Price after discount (Price before discount-Total discount)"]
      );
      const tcs = num(r["Total TCS Deducted"]);
      const tds = num(r["TDS Amount"]);
      const shippingCharges = num(r["Shipping Charges"]);
      const settleVal = num(
        r["Bank Settlement Value"] ?? r["Settlement Value"] ?? invoiceAmt
      );

      salesOrders.push({
        orderId: str(r["Order ID"] ?? r["order_id"]),
        orderItemId,
        sku: cleanSku(r["SKU"] ?? r["sku"]),
        orderDate: normalizeDate(r["Order Date"] ?? r["order_date"]),
        status: eventType.includes("cancel")
          ? "CANCELLED"
          : isReturn
          ? "RETURNED"
          : "DELIVERED",
        quantity: Math.max(1, num(r["Item Quantity"] ?? 1)),
        grossSales: isReturn ? 0 : Math.abs(invoiceAmt),
        returnSales: isReturn ? Math.abs(invoiceAmt) : 0,
        offerAmount: num(r["Total Discount"]),
        sellerOfferShare: num(r["Seller Share"]),
        fulfilmentSource:
          str(r["Is Shopsy Order?"]).toLowerCase() === "yes"
            ? "Shopsy"
            : str(r["Fulfilment Type"]) || "Flipkart",
        state: str(r["Customer's Delivery State"]) || null,
        pincode: str(r["Customer's Delivery Pincode"]) || null,
      });

      settlements.push({
        orderItemId,
        orderId: str(r["Order ID"]) || null,
        settlementDate: normalizeDate(
          r["Buyer Invoice Date"] ?? r["Order Date"]
        ),
        settlementValue: isReturn ? -Math.abs(settleVal) : settleVal,
        marketplaceFee: num(r["Marketplace Fee"] ?? 0),
        commissionFee: num(r["Commission Fee"] ?? 0),
        fixedFee: num(r["Fixed Fee"] ?? 0),
        collectionFee: num(r["Collection Fee"] ?? 0),
        shippingFee: shippingCharges,
        reverseShippingFee: num(r["Reverse Shipping Fee"] ?? 0),
        gstOnFees: num(r["GST on MP Fees"] ?? 0),
        tcs,
        tds,
        claimPayment: num(r["SPF Claim"] ?? r["Claim Payment"] ?? 0),
        chargedWeightGrams: r["Charged Weight"] ? num(r["Charged Weight"]) : null,
      });
    }

    if (cashbackSheetName) {
      const cb = sheetToRowsSmart(wb.Sheets[cashbackSheetName]);
      for (const r of cb.rows) {
        const orderItemId = cleanOrderItemId(r["Order Item ID"]);
        if (!orderItemId) continue;
        settlements.push({
          orderItemId,
          orderId: str(r["Order ID"]) || null,
          settlementDate: normalizeDate(r["Invoice Date"]),
          settlementValue: num(r["Invoice Amount"]),
          marketplaceFee: 0,
          commissionFee: 0,
          fixedFee: 0,
          collectionFee: 0,
          shippingFee: 0,
          reverseShippingFee: 0,
          gstOnFees: 0,
          tcs: num(r["Total TCS Deducted"]),
          tds: num(r["TDS Amount"]),
          claimPayment: 0,
          chargedWeightGrams: null,
        });
      }
    }

    return {
      sheetName: salesSheetName,
      headers,
      rowCount: settlements.length,
      salesOrders,
      settlements,
    };
  }

  if (uploadType === "ads") {
    const sheetName = wb.SheetNames[0];
    const { headers, rows, metaDate } = sheetToRowsSmart(wb.Sheets[sheetName]);
    const isPCA =
      headers.includes("banner_spend") ||
      fileName.toLowerCase().includes("pca");

    const ads: NormalizedAd[] = rows.map((r) => {
      if (isPCA) {
        const spend = num(r["banner_spend"]);
        const directRev = num(r["DIRECT REVENUE"]);
        const indirectRev = num(r["INDIRECT REVENUE"]);
        return {
          reportType: "PCA",
          campaignName: str(r["campaign_name"]) || null,
          sku: null, // PCA is banner/campaign level -> pro-rated by Net Sales
          reportDate: metaDate,
          views: num(r["views"]),
          clicks: num(r["clicks"]),
          unitsSold: num(r["DIRECT UNITS"]) + num(r["INDIRECT UNITS"]),
          adSpend: spend,
          adRevenue: directRev + indirectRev,
          adGstCredit: spend * 0.18,
        };
      } else {
        // PAL / PLA format
        const spend = num(r["Ad Spend"]);
        return {
          reportType: "PLA",
          campaignName: str(r["Campaign Name"]) || null,
          sku: str(r["Sku Id"] ?? r["SKU"]) || null,
          reportDate: metaDate,
          views: num(r["Views"]),
          clicks: num(r["Clicks"]),
          unitsSold:
            num(r["Direct Units Sold"]) + num(r["Indirect Units Sold"]),
          adSpend: spend,
          adRevenue: num(r["Total Revenue (Rs.)"]),
          adGstCredit: spend * 0.18,
        };
      }
    });

    return { sheetName, headers, rowCount: ads.length, ads };
  }

  // cost_sheet
  const sheetName = wb.SheetNames[0];
  const { headers, rows } = sheetToRowsSmart(wb.Sheets[sheetName]);
  const costs: NormalizedCost[] = rows
    .filter((r) => cleanSku(r["SKU"] ?? r["sku"] ?? r["Sku Id"]) !== "")
    .map((r) => ({
      sku: cleanSku(r["SKU"] ?? r["sku"] ?? r["Sku Id"]),
      productName: str(r["Product Name"] ?? r["product_name"]) || null,
      productCost: num(r["Product Cost"] ?? r["product_cost"] ?? r["COGS"]),
      packagingCost: num(r["Packaging Cost"] ?? r["packaging_cost"] ?? 0),
      sellingGstPct: num(
        r["Selling GST %"] ?? r["selling_gst"] ?? r["selling_gst_pct"] ?? 0
      ),
      purchaseGstPct: num(
        r["GST %"] ?? r["Purchase GST %"] ?? r["gst_percent"] ?? 0
      ),
      packagingGstPct: num(
        r["Packaging GST %"] ?? r["packaging_gst_percent"] ?? 0
      ),
      isCostWithGst:
        str(
          r["Is Cost with GST?"] ??
            r["is_product_cost_with_gst"] ??
            r["is_cost_with_gst"]
        ).toLowerCase() === "yes" ||
        str(r["is_product_cost_with_gst"]).toLowerCase() === "true",
      returnLossPct: num(
        r["Return Loss %"] ?? r["return_loss_percent"] ?? 0
      ),
      rtoPackagingLoss: num(
        r["RTO Packaging Loss"] ?? r["rto_packaging_loss"] ?? 0
      ),
      actualWeightGrams: r["Actual Weight (g)"]
        ? num(r["Actual Weight (g)"])
        : null,
    }));

  return { sheetName, headers, rowCount: costs.length, costs };
}
