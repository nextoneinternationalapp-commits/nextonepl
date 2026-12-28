// Content Script running on sellercentral.amazon.in & advertising.amazon.in
// 1) Reliably detects logged-in Seller ID / Merchant Token & Store Name (DOM + MAIN-world API sniffer)
// 2) Extracts Manage Inventory SKUs + ASINs across ALL pages + Real Flat File V2 links
// 3) Forwards client-side Blob CSV exports to background.js
// 4) Injects live Nexton P&L Profit & Break-Even badges + price guardrails

(function () {
  if (window.__nextonAmzContentLoaded) return;
  window.__nextonAmzContentLoaded = true;

  const HOST = location.hostname;
  let metricsBySku = new Map();
  let metricsByAsin = new Map();
  const capturedInventoryBySku = new Map();
  let portalBaseUrl = "";
  let overlayEnabled = true;

  const MERCHANT_ID_PATTERNS = [
    /"obfuscatedMerchantId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"marketplaceMerchantId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"merchantToken"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"merchantId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"sellerId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"directedId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"partnerId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /"encryptedMerchantId"\s*:\s*"(A[A-Z0-9]{10,18})"/i,
    /mons_sel_dir_mcid=(A[A-Z0-9]{10,18})/i,
    /merchantId=(A[A-Z0-9]{10,18})/i,
    /seller=(A[A-Z0-9]{10,18})/i,
  ];

  const MARKETPLACE_IDS = new Set(["A21TJRUUN4KGV", "ATVPDKIKX0DER", "A1F83G8C2ARO7P", "A1PA6795UKMFR9"]);

  function extractValidMerchantId(text) {
    if (!text) return null;
    for (const re of MERCHANT_ID_PATTERNS) {
      const m = text.match(re);
      if (m && m[1] && !MARKETPLACE_IDS.has(m[1].toUpperCase())) {
        return m[1].toUpperCase();
      }
    }
    return null;
  }

  function detectStoreName() {
    const selectors = [
      '#sc-mkt-switcher-select option:checked',
      '[data-test-id="merchant-picker"]',
      '[data-testid="merchant-picker"]',
      '.sc-mkt-switcher-text',
      '#partner-switcher-button',
      '[class*="partner-switcher" i]',
      '[class*="merchant-picker" i]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (txt && txt.length >= 2 && txt.length <= 60 && !/^(menu|help|settings|search)$/i.test(txt)) {
          return txt;
        }
      }
    }
    const header = document.querySelector("header, #sc-nav-container, .sc-nav");
    if (header) {
      const links = header.querySelectorAll("button, a, span");
      for (const el of links) {
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (txt.includes("India") && txt.length > 6 && txt.length < 55) {
          return txt.replace(/\s*\|\s*India.*/i, "").replace(/India.*/i, "").trim() || txt;
        }
      }
    }
    return null;
  }

  async function detectSellerContext(allowRemoteLookup = true) {
    let sellerId = null;
    try {
      const cached = sessionStorage.getItem("nx_detected_seller_id");
      if (cached && /^A[A-Z0-9]{10,18}$/.test(cached) && !MARKETPLACE_IDS.has(cached)) {
        sellerId = cached;
      }
    } catch {}

    if (!sellerId) {
      const urlParams = new URLSearchParams(location.search);
      for (const key of ["merchantId", "sellerId", "mons_sel_dir_mcid", "partnerId", "merchantToken"]) {
        const val = (urlParams.get(key) || "").trim().toUpperCase();
        if (/^A[A-Z0-9]{10,18}$/.test(val) && !MARKETPLACE_IDS.has(val)) {
          sellerId = val;
          break;
        }
      }
    }

    if (!sellerId) {
      const metaEls = document.querySelectorAll('meta[name*="merchant" i], meta[name*="seller" i], [data-merchant-id], [data-seller-id]');
      for (const el of metaEls) {
        const raw = el.getAttribute("content") || el.getAttribute("data-merchant-id") || el.getAttribute("data-seller-id") || "";
        const m = raw.match(/\b(A[A-Z0-9]{10,18})\b/i);
        if (m && !MARKETPLACE_IDS.has(m[1].toUpperCase())) {
          sellerId = m[1].toUpperCase();
          break;
        }
      }
    }

    if (!sellerId && typeof performance !== "undefined" && performance.getEntriesByType) {
      for (const e of performance.getEntriesByType("resource")) {
        const id = extractValidMerchantId(e.name);
        if (id) {
          sellerId = id;
          break;
        }
      }
    }

    if (!sellerId) {
      sellerId = extractValidMerchantId(document.documentElement.innerHTML);
    }

    if (!sellerId && allowRemoteLookup && HOST.includes("sellercentral.amazon")) {
      const lookupPaths = [
        "/sw/AccountInfo/MerchantToken/step/MerchantToken",
        "/gp/on-board/configuration/global-seller-profile/index.html",
      ];
      for (const p of lookupPaths) {
        try {
          const res = await fetch(p, { credentials: "include" });
          if (!res.ok) continue;
          const html = await res.text();
          let found = extractValidMerchantId(html);
          if (!found) {
            const tokenMatches = html.match(/\b(A[A-Z0-9]{12,15})\b/g) || [];
            found = tokenMatches.find((t) => !MARKETPLACE_IDS.has(t) && /[0-9]/.test(t) && /[A-Z]/.test(t)) || null;
          }
          if (found) {
            sellerId = found;
            break;
          }
        } catch {}
      }
    }

    if (sellerId) {
      try {
        sessionStorage.setItem("nx_detected_seller_id", sellerId);
      } catch {}
    }

    const storeName = detectStoreName();

    let pageType = "other";
    const path = location.pathname.toLowerCase();
    if (HOST.includes("advertising")) pageType = "ads";
    else if (path.includes("myinventory") || path.includes("inventory")) pageType = "inventory";
    else if (path.includes("orders-v3") || path.includes("order-details")) pageType = "orders";
    else if (path.includes("payments") || path.includes("settlement") || path.includes("reports")) pageType = "reports";

    return { host: HOST, url: location.href, sellerId, storeName, pageType };
  }

  function extractAsinFromNode(node, text) {
    const attrAsin = node.getAttribute("data-asin");
    if (attrAsin && /^B0[A-Z0-9]{8}$/i.test(attrAsin)) return attrAsin.toUpperCase();

    const dpLink = node.querySelector('a[href*="/dp/"], a[href*="asin="]');
    if (dpLink) {
      const href = dpLink.getAttribute("href") || "";
      const m = href.match(/\/dp\/(B0[A-Z0-9]{8})/i) || href.match(/asin=(B0[A-Z0-9]{8})/i);
      if (m) return m[1].toUpperCase();
    }

    const textMatch = text.match(/\b(B0[A-Z0-9]{8})\b/i);
    if (textMatch) return textMatch[1].toUpperCase();

    const htmlMatch = (node.innerHTML || "").match(/\b(B0[A-Z0-9]{8})\b/i);
    return htmlMatch ? htmlMatch[1].toUpperCase() : null;
  }

  function scrapeCurrentInventoryPage() {
    const bySku = new Map();

    // Include any API-captured Manage Inventory items first (contains exact ASIN & fulfilment)
    for (const [k, v] of capturedInventoryBySku.entries()) {
      bySku.set(k, { ...v });
    }

    const rowSelectors = [
      "tr[data-sku]",
      "[data-sku]",
      "table#myitable tbody tr",
      ".mt-row",
      '[role="row"]',
      "table tbody tr",
    ];

    for (const sel of rowSelectors) {
      const nodes = document.querySelectorAll(sel);
      let foundInSelector = 0;
      for (const node of nodes) {
        const text = (node.textContent || "").replace(/\s+/g, " ").trim();
        if (!text || text.length < 6) continue;

        let sku = node.getAttribute("data-sku") || "";
        const asin = extractAsinFromNode(node, text);

        if (!sku) {
          const skuEl = node.querySelector('[data-column="sku"], .mt-sku, a[href*="sku="], [class*="sku" i], [data-testid*="sku" i]');
          if (skuEl) sku = (skuEl.textContent || "").replace(/^SKU[:\s]*/i, "").trim();
        }
        if (!sku && asin) {
          const skuMatch = text.match(/(?:SKU|Seller SKU)[:\s]+([A-Za-z0-9._\-\/]+)/i);
          if (skuMatch) sku = skuMatch[1];
        }
        if (!sku || /^(sku|seller sku|msku)$/i.test(sku)) continue;

        foundInSelector++;
        const k = sku.toLowerCase();
        const prev = bySku.get(k);

        const titleEl = node.querySelector('a[href*="/dp/"], a[href*="product"], .mt-title, [data-column="title"], [class*="title" i]');
        const productName = prev?.productName || (titleEl ? (titleEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140) : null);

        const isFba = /\b(FBA|Amazon|AFN)\b/i.test(text);
        const fulfilmentType = prev?.fulfilmentType || (isFba ? "FBA" : /\bEasy\s*Ship\b/i.test(text) ? "Easy Ship" : "Self-ship");

        let availableQty = prev?.availableQty ?? 0;
        const qtyInput = node.querySelector('input[aria-label*="quantity" i], input[name*="quantity" i], [data-column="quantity"]');
        if (qtyInput) {
          availableQty = parseInt((qtyInput.value ?? qtyInput.textContent ?? "0").replace(/[^\d]/g, ""), 10) || availableQty;
        }

        let price = prev?.price ?? 0;
        const priceMatch = text.match(/₹\s*([\d,]+(?:\.\d{1,2})?)/);
        if (priceMatch) price = parseFloat(priceMatch[1].replace(/,/g, "")) || price;

        bySku.set(k, {
          sku,
          asin: prev?.asin || asin || null,
          fnsku: prev?.fnsku || null,
          productName,
          fulfilmentType,
          availableQty,
          price,
        });
      }
      if (foundInSelector > 0) break;
    }

    return Array.from(bySku.values());
  }

  function findNextInventoryButton() {
    const candidates = [
      "li.a-last:not(.a-disabled) a",
      'button[aria-label*="next" i]:not([disabled])',
      'a[aria-label*="next" i]:not([aria-disabled="true"])',
      '[data-test-id="pagination-next"]:not([disabled])',
      ".mt-pagination-next:not(.disabled)",
    ];
    for (const sel of candidates) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) return btn;
    }
    return null;
  }

  async function scrapeAllInventoryPages() {
    const allMap = new Map();
    let pagesVisited = 0;
    const maxPages = 50;

    while (pagesVisited < maxPages) {
      pagesVisited++;
      const pageItems = scrapeCurrentInventoryPage();
      const firstSku = pageItems[0]?.sku || "";
      for (const item of pageItems) {
        allMap.set(item.sku.toLowerCase(), item);
      }

      const nextBtn = findNextInventoryButton();
      if (!nextBtn) break;

      nextBtn.click();
      let changed = false;
      for (let t = 0; t < 16; t++) {
        await new Promise((r) => setTimeout(r, 250));
        const nextItems = scrapeCurrentInventoryPage();
        const nextFirst = nextItems[0]?.sku || "";
        if (nextFirst && nextFirst !== firstSku) {
          changed = true;
          break;
        }
      }
      if (!changed) break;
    }

    return { items: Array.from(allMap.values()), pagesVisited };
  }

  function scanReportLinks() {
    const links = [];
    const seen = new Set();
    const root = document.querySelector("main, #sc-content-container, #content, .a-container") || document.body;
    const candidates = root.querySelectorAll("a[href], button[data-url], [data-download-url]");

    for (const el of candidates) {
      if (el.closest("nav, header, #sc-nav-container, .sc-nav, [role='navigation'], [role='menu']")) continue;

      const href = el.getAttribute("href") || el.getAttribute("data-url") || el.getAttribute("data-download-url") || "";
      const label = (el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;

      const fullUrl = new URL(href, location.origin).href;
      const lowerUrl = fullUrl.toLowerCase();
      const lowerLabel = label.toLowerCase();

      if (lowerUrl.includes("xml") && !lowerUrl.includes("flat")) continue;
      if (
        !lowerUrl.includes("download") &&
        !lowerUrl.includes("flatfile") &&
        !lowerUrl.includes("s3.amazonaws.com") &&
        !lowerUrl.endsWith(".txt") &&
        !lowerUrl.endsWith(".tsv") &&
        !lowerUrl.endsWith(".csv") &&
        !lowerLabel.includes("flat file") &&
        !lowerLabel.includes("download")
      ) {
        continue;
      }

      if (seen.has(fullUrl)) continue;
      seen.add(fullUrl);
      const priority = lowerLabel.includes("v2") || lowerLabel.includes("flat file") ? 1 : 2;
      links.push({
        url: fullUrl,
        label: label || fullUrl.split("/").pop() || "Report Download",
        priority,
      });
    }

    links.sort((a, b) => a.priority - b.priority);
    return links.slice(0, 40);
  }

  async function fetchReportTextFromPage(url) {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error(`Amazon returned HTTP ${res.status}`);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const text = await res.text();
    if (ct.includes("text/html") || text.slice(0, 1500).toLowerCase().includes("<html")) {
      throw new Error("URL returned an HTML page instead of a CSV/TSV report file.");
    }
    const disp = res.headers.get("content-disposition") || "";
    const fnMatch = disp.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    const fileName = fnMatch ? decodeURIComponent(fnMatch[1]) : url.split("?")[0].split("/").pop() || "amazon_report.tsv";
    return { text, fileName };
  }

  function formatInr(n) {
    const sign = n < 0 ? "-" : "+";
    return `${sign}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
  }

  function buildBadge(metric) {
    const wrap = document.createElement("div");
    wrap.className = "nx-amz-badge";

    if (!metric.hasCost) {
      wrap.classList.add("nx-amz-warn");
      wrap.innerHTML = `<span class="nx-dot"></span> Nexton: <b>Missing Cost</b> ${
        portalBaseUrl ? `<a href="${portalBaseUrl}/amazon/cost-sheet" target="_blank">Add COGS</a>` : ""
      }`;
      return wrap;
    }

    const profit = metric.netPnlPerUnit ?? 0;
    const isPos = profit >= 0;
    wrap.classList.add(isPos ? "nx-amz-good" : "nx-amz-bad");
    const marginStr = metric.marginPct !== null ? `${metric.marginPct}%` : "-";
    const beStr = metric.breakEvenPrice !== null ? `BE ₹${metric.breakEvenPrice.toLocaleString("en-IN")}` : "BE -";
    const retStr = metric.returnRatePct > 0 ? ` • Ret ${metric.returnRatePct}%` : "";

    wrap.innerHTML = `<span class="nx-dot"></span> <b>${formatInr(profit)}/u</b> (${marginStr}) • ${beStr}${retStr}`;
    return wrap;
  }

  function injectInventoryOverlays() {
    if (!overlayEnabled || metricsBySku.size === 0) return;

    const rows = document.querySelectorAll("tr[data-sku], [data-sku], table#myitable tbody tr, .mt-row, [role='row']");
    for (const row of rows) {
      if (row.querySelector(".nx-amz-badge")) continue;
      let sku = (row.getAttribute("data-sku") || "").trim();
      if (!sku) {
        const skuEl = row.querySelector('[data-column="sku"], .mt-sku, [class*="sku" i], [data-testid*="sku" i]');
        if (skuEl) sku = (skuEl.textContent || "").replace(/^SKU[:\s]*/i, "").trim();
      }

      const text = row.textContent || "";
      let metric = sku ? metricsBySku.get(sku.toLowerCase()) : null;
      if (!metric) {
        const asin = extractAsinFromNode(row, text);
        if (asin) metric = metricsByAsin.get(asin.toLowerCase());
      }
      if (!metric) continue;

      const target = row.querySelector('[data-column="sku"], .mt-sku, td:nth-child(3), td:first-child') || row;
      target.appendChild(buildBadge(metric));

      if (metric.breakEvenPrice !== null) {
        const priceInputs = row.querySelectorAll('input[type="text"], input[type="number"]');
        for (const inp of priceInputs) {
          if (inp.dataset.nxBound) continue;
          inp.dataset.nxBound = "1";
          const checkPrice = () => {
            const val = parseFloat(String(inp.value || "").replace(/[^\d.]/g, ""));
            const existingWarn = inp.parentElement?.querySelector(".nx-be-warn");
            if (Number.isFinite(val) && val > 0 && val < metric.breakEvenPrice) {
              inp.classList.add("nx-input-danger");
              if (!existingWarn && inp.parentElement) {
                const w = document.createElement("div");
                w.className = "nx-be-warn";
                w.textContent = `Below Break-Even (₹${metric.breakEvenPrice})`;
                inp.parentElement.appendChild(w);
              }
            } else {
              inp.classList.remove("nx-input-danger");
              if (existingWarn) existingWarn.remove();
            }
          };
          inp.addEventListener("input", checkPrice);
          checkPrice();
        }
      }
    }
  }

  function clearOverlays() {
    document.querySelectorAll(".nx-amz-badge, .nx-be-warn").forEach((el) => el.remove());
    document.querySelectorAll(".nx-input-danger").forEach((el) => el.classList.remove("nx-input-danger"));
  }

  async function refreshOverlayMetrics() {
    const cfg = await chrome.storage.local.get({
      portalUrl: "",
      extToken: "",
      selectedAccountId: "",
      overlayEnabled: true,
    });
    overlayEnabled = cfg.overlayEnabled !== false;
    portalBaseUrl = String(cfg.portalUrl || "").replace(/\/+$/, "");
    if (!overlayEnabled || !cfg.extToken || !cfg.selectedAccountId) {
      clearOverlays();
      return;
    }

    const ctx = await detectSellerContext(false);
    chrome.runtime.sendMessage(
      { type: "GET_SKU_METRICS", accountId: cfg.selectedAccountId, sellerId: ctx.sellerId },
      (res) => {
        if (!res || !res.ok || !res.data?.metrics) return;
        metricsBySku = new Map();
        metricsByAsin = new Map();
        for (const m of res.data.metrics) {
          if (m.sku) metricsBySku.set(m.sku.toLowerCase(), m);
          if (m.asin) metricsByAsin.set(m.asin.toLowerCase(), m);
        }
        injectInventoryOverlays();
      }
    );
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window || !event.data?.source) return;
    if (event.data.source === "NEXTON_AMZ_MERCHANT" && event.data.sellerId) {
      try {
        sessionStorage.setItem("nx_detected_seller_id", event.data.sellerId);
      } catch {}
    } else if (event.data.source === "NEXTON_AMZ_INVENTORY_JSON" && Array.isArray(event.data.items)) {
      for (const item of event.data.items) {
        if (item.sku) capturedInventoryBySku.set(item.sku.toLowerCase(), item);
      }
    } else if (event.data.source === "NEXTON_AMZ_BLOB") {
      const cfg = await chrome.storage.local.get({ autoInterceptDownloads: true });
      if (cfg.autoInterceptDownloads === false) return;
      const ctx = await detectSellerContext(false);
      chrome.runtime.sendMessage({
        type: "AUTO_CAPTURE_TEXT",
        fileName: event.data.fileName || "amazon_export.csv",
        text: event.data.text || "",
        sellerId: ctx.sellerId || null,
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === "DETECT_CONTEXT") {
          const context = await detectSellerContext(true);
          sendResponse({ ok: true, context });
          return;
        }
        if (msg.type === "SCRAPE_INVENTORY") {
          const items = scrapeCurrentInventoryPage();
          const context = await detectSellerContext(false);
          sendResponse({ ok: true, items, pagesVisited: 1, context });
          return;
        }
        if (msg.type === "SCRAPE_INVENTORY_ALL_PAGES") {
          const res = await scrapeAllInventoryPages();
          const context = await detectSellerContext(false);
          sendResponse({ ok: true, ...res, context });
          return;
        }
        if (msg.type === "SCAN_REPORT_LINKS") {
          const links = scanReportLinks();
          const context = await detectSellerContext(false);
          sendResponse({ ok: true, links, context });
          return;
        }
        if (msg.type === "FETCH_PAGE_URL") {
          const result = await fetchReportTextFromPage(msg.url);
          sendResponse({ ok: true, ...result });
          return;
        }
        if (msg.type === "REFRESH_OVERLAY") {
          clearOverlays();
          await refreshOverlayMetrics();
          sendResponse({ ok: true });
          return;
        }
        sendResponse({ ok: false, error: "Unknown command" });
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return true;
  });

  refreshOverlayMetrics();
  let debounceTimer = null;
  const observer = new MutationObserver(() => {
    if (!overlayEnabled || metricsBySku.size === 0) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(injectInventoryOverlays, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
