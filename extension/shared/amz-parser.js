// Browser-side parser & fee-bucket mapper mirroring src/lib/amazon/fee-buckets.ts & parser.ts

(function (globalScope) {
  function mapAmazonFeeBucket(transactionType, amountType, amountDescription) {
    const tx = String(transactionType || "").toLowerCase().trim();
    const at = String(amountType || "").toLowerCase().trim();
    const ad = String(amountDescription || "").toLowerCase().trim();

    if (at === "itemprice" && ad === "principal") {
      return tx.includes("refund") ? "refund_principal" : "principal";
    }
    if (ad.includes("commission") || ad.includes("referral")) return "referral_fee";
    if (ad.includes("closingfee") || ad.includes("closing fee")) return "closing_fee";
    if (ad.includes("fbaperunit") || ad.includes("fbaweight") || ad.includes("fba")) return "fba_fee";
    if (ad.includes("shipping") || ad.includes("easys") || ad.includes("weighthandling")) return "shipping_fee";
    if (ad.includes("gst") || ad.includes("igst") || ad.includes("cgst") || ad.includes("sgst")) return "gst_on_fees";
    if (ad.includes("tcs")) return "tcs";
    if (ad.includes("tds")) return "tds";
    if (ad.includes("a-to-z") || ad.includes("chargeback") || ad.includes("goodwill")) return "claim";
    if (ad.includes("storage")) return "storage_fee";
    if (ad.includes("reimburs") || ad.includes("reversal")) return "reimbursement";
    if (ad.includes("reserve")) return "reserve";
    if (at === "other-transaction" || ad.includes("subscription") || ad.includes("advertising")) return "other";
    return "unmapped";
  }

  function normKey(k) {
    return String(k || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function num(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    const s = String(v ?? "").replace(/[₹,\s]/g, "").trim();
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function str(v) {
    return String(v ?? "").trim();
  }

  function normDate(v) {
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

  function pick(row, keys) {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== "") return row[k];
    }
    return undefined;
  }

  const KNOWN_HEADER_MARKERS = new Set([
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
  ]);

  function findHeaderRowIndex(rows) {
    const limit = Math.min(rows.length, 20);
    for (let i = 0; i < limit; i++) {
      const cells = (rows[i] || []).map((c) => normKey(c));
      if (cells.length < 3) continue;
      const hits = cells.filter((c) => KNOWN_HEADER_MARKERS.has(c)).length;
      if (hits >= 1 && (cells.includes("sku") || cells.includes("seller sku") || hits >= 2)) {
        return i;
      }
    }
    return 0;
  }

  function parseDelimitedText(text, fileName) {
    const clean = text.replace(/^\uFEFF/, "");
    const firstLines = clean.split(/\r?\n/, 12);
    // Pick delimiter from the widest line among the first 12 lines (handles preamble metadata)
    let tabScore = 0;
    let commaScore = 0;
    for (const ln of firstLines) {
      tabScore = Math.max(tabScore, (ln.match(/\t/g) || []).length);
      commaScore = Math.max(commaScore, (ln.match(/,/g) || []).length);
    }
    const delimiter = (fileName || "").endsWith(".tsv") || tabScore > commaScore ? "\t" : ",";

    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell);
        if (row.some((x) => x.trim() !== "")) rows.push(row);
        row = [];
        cell = "";
      } else if (ch !== "\r") {
        cell += ch;
      }
    }
    row.push(cell);
    if (row.some((x) => x.trim() !== "")) rows.push(row);

    if (rows.length < 2) return { headers: [], objects: [] };
    const headerIdx = findHeaderRowIndex(rows);
    const headers = rows[headerIdx].map((h) => h.trim());
    const objects = [];
    for (let r = headerIdx + 1; r < rows.length; r++) {
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        const hk = normKey(headers[c]);
        if (hk) obj[hk] = rows[r][c] !== undefined ? rows[r][c] : "";
      }
      objects.push(obj);
    }
    return { headers, objects };
  }

  function detectAmzUploadType(headers, fileName) {
    const hSet = new Set(headers.map(normKey));
    const fn = String(fileName || "").toLowerCase();
    if (
      hSet.has("settlement id") ||
      hSet.has("amount type") ||
      hSet.has("amount description") ||
      (hSet.has("date time") && hSet.has("product sales"))
    ) {
      return "settlement";
    }
    if (hSet.has("amazon order id") || hSet.has("order status")) return "orders";
    if (hSet.has("return date") || hSet.has("return reason") || fn.includes("return")) return "returns";
    if (hSet.has("advertised sku") || hSet.has("spend") || hSet.has("impressions") || fn.includes("sponsored")) return "ads";
    if (hSet.has("afn warehouse quantity") || hSet.has("afn fulfillable quantity") || hSet.has("fc transfer") || hSet.has("fnsku") || fn.includes("ledger") || fn.includes("inventory")) return "inventory";
    if (hSet.has("sessions") || hSet.has("buy box percentage") || hSet.has("featured offer buy box percentage") || hSet.has("unit session percentage")) return "business";
    return "cost_sheet";
  }

  function parseAmazonReportText(text, fileName, forcedType) {
    const headChunk = String(text || "").slice(0, 2000).trimStart().toLowerCase();
    if (
      headChunk.startsWith("<?xml") ||
      headChunk.startsWith("<!doctype") ||
      headChunk.startsWith("<html") ||
      headChunk.includes("<html") ||
      headChunk.includes("<head>") ||
      headChunk.includes("<script")
    ) {
      return { isUnsupportedFormat: true, uploadType: "xml_or_html", payloadKey: "", rowCount: 0, items: [] };
    }

    const { headers, objects } = parseDelimitedText(text, fileName);
    const uploadType = forcedType || detectAmzUploadType(headers, fileName);

    if (uploadType === "settlement") {
      const settlementLines = [];
      const hSet = new Set(headers.map(normKey));
      const isDateRangeFormat = !hSet.has("amount type") && hSet.has("product sales");

      for (const r of objects) {
        if (isDateRangeFormat) {
          const sid = str(pick(r, ["settlement id"])) || "DATE_RANGE";
          const postedDate = normDate(pick(r, ["date time", "posted date"]));
          const tx = str(pick(r, ["type", "transaction type"])) || "Order";
          const orderId = str(pick(r, ["order id"])) || null;
          const sku = str(pick(r, ["sku", "seller sku"])) || null;
          const qty = Math.round(num(pick(r, ["quantity"])));
          const isRefund = tx.toLowerCase().includes("refund");

          const pushField = (val, amountType, amountDescription, bucket) => {
            if (val === 0) return;
            settlementLines.push({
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
        settlementLines.push({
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
      return { uploadType, payloadKey: "settlementLines", rowCount: settlementLines.length, items: settlementLines };
    }

    if (uploadType === "orders") {
      const orders = [];
      for (const r of objects) {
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
      return { uploadType, payloadKey: "orders", rowCount: orders.length, items: orders };
    }

    if (uploadType === "returns") {
      const returns = [];
      for (const r of objects) {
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
      return { uploadType, payloadKey: "returns", rowCount: returns.length, items: returns };
    }

    if (uploadType === "ads") {
      const ads = [];
      for (const r of objects) {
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
      return { uploadType, payloadKey: "ads", rowCount: ads.length, items: ads };
    }

    if (uploadType === "inventory" || uploadType === "business") {
      const ledger = [];
      for (const r of objects) {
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
      return { uploadType, payloadKey: "ledger", rowCount: ledger.length, items: ledger };
    }

    return { uploadType: "cost_sheet", payloadKey: "costs", rowCount: 0, items: [] };
  }

  async function sha256Text(text) {
    const enc = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  globalScope.NextonAmzParser = {
    mapAmazonFeeBucket,
    parseAmazonReportText,
    sha256Text,
  };
})(typeof self !== "undefined" ? self : window);
