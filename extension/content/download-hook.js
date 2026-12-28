// Runs in MAIN world on sellercentral.amazon.in & advertising.amazon.in
// 1) Captures client-side Blob CSV/TSV exports (Business Reports, Ads Console, etc.)
// 2) Passively sniffs Seller Central's own fetch/XHR JSON for Merchant ID, Inventory ASINs & Settlement V2 URLs

(function () {
  if (window.__nextonBlobHooked) return;
  window.__nextonBlobHooked = true;

  const MARKETPLACE_IDS = new Set(["A21TJRUUN4KGV", "ATVPDKIKX0DER", "A1F83G8C2ARO7P", "A1PA6795UKMFR9"]);
  const blobRegistry = new Map();
  const origCreateObjectURL = URL.createObjectURL.bind(URL);

  URL.createObjectURL = function (obj) {
    const url = origCreateObjectURL(obj);
    try {
      if (obj instanceof Blob && obj.size > 20 && obj.size < 18 * 1024 * 1024) {
        const t = (obj.type || "").toLowerCase();
        if (!t || t.includes("csv") || t.includes("tab") || t.includes("text") || t.includes("octet-stream")) {
          blobRegistry.set(url, obj);
          setTimeout(() => blobRegistry.delete(url), 60000);
        }
      }
    } catch {}
    return url;
  };

  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try {
      const href = this.getAttribute("href") || this.href || "";
      const fileName = this.getAttribute("download") || "amazon_export.csv";
      if (href.startsWith("blob:") && blobRegistry.has(href)) {
        const blob = blobRegistry.get(href);
        blob.text().then((text) => {
          window.postMessage({ source: "NEXTON_AMZ_BLOB", fileName, text }, "*");
        }).catch(() => {});
      }
    } catch {}
    return origClick.apply(this, arguments);
  };

  function inspectForMerchantId(text) {
    if (!text) return;
    const patterns = [
      /"(?:obfuscatedMerchantId|marketplaceMerchantId|merchantToken|merchantId|sellerId|directedId|partnerId)"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
      /(?:merchantId|sellerId|mons_sel_dir_mcid)=(A[A-Z0-9]{10,18})/i,
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m && m[1] && !MARKETPLACE_IDS.has(m[1].toUpperCase())) {
        window.postMessage({ source: "NEXTON_AMZ_MERCHANT", sellerId: m[1].toUpperCase() }, "*");
        return;
      }
    }
  }

  function inspectJsonPayload(url, text) {
    inspectForMerchantId(url);
    inspectForMerchantId(text.slice(0, 80000));
    if (!text || text.length < 30 || text[0] !== "{" && text[0] !== "[") return;
    try {
      // Look for inventory listing items containing sku + asin
      if (/"sku"\s*:/i.test(text) && /"asin"\s*:/i.test(text)) {
        const data = JSON.parse(text);
        const extracted = [];
        const walk = (node, depth) => {
          if (!node || depth > 5 || extracted.length > 500) return;
          if (Array.isArray(node)) {
            for (const item of node) walk(item, depth + 1);
          } else if (typeof node === "object") {
            const sku = node.sku || node.sellerSku || node.msku;
            const asin = node.asin;
            if (typeof sku === "string" && typeof asin === "string" && /^B0[A-Z0-9]{8}$/i.test(asin)) {
              const fc = String(node.fulfillmentChannel || node.fulfilmentChannel || node.fulfillmentType || "");
              extracted.push({
                sku: sku.trim(),
                asin: asin.toUpperCase(),
                fnsku: typeof node.fnsku === "string" ? node.fnsku : null,
                productName: typeof node.title === "string" ? node.title : typeof node.productName === "string" ? node.productName : null,
                fulfilmentType: /afn|fba|amazon/i.test(fc) ? "FBA" : /easy/i.test(fc) ? "Easy Ship" : "Self-ship",
                availableQty: Number(node.availableQuantity ?? node.quantity ?? node.fulfillableQuantity ?? 0) || 0,
                price: Number(node.price?.amount ?? node.yourPrice ?? node.price ?? 0) || 0,
              });
            }
            for (const val of Object.values(node)) {
              if (val && typeof val === "object") walk(val, depth + 1);
            }
          }
        };
        walk(data, 0);
        if (extracted.length > 0) {
          window.postMessage({ source: "NEXTON_AMZ_INVENTORY_JSON", items: extracted }, "*");
        }
      }
    } catch {}
  }

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (...args) {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
      inspectForMerchantId(url);
      return origFetch.apply(this, args).then((res) => {
        try {
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (ct.includes("json") || ct.includes("text/plain")) {
            res.clone().text().then((txt) => inspectJsonPayload(url, txt)).catch(() => {});
          }
        } catch {}
        return res;
      });
    };
  }

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__nxUrl = String(url || "");
    inspectForMerchantId(this.__nxUrl);
    return origOpen.apply(this, arguments);
  };
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", function () {
      try {
        if (typeof this.responseText === "string") {
          inspectJsonPayload(this.__nxUrl || "", this.responseText);
        }
      } catch {}
    });
    return origSend.apply(this, arguments);
  };
})();
