// Content Script running on sellercentral.amazon.in & advertising.amazon.in
// 1) Detects logged-in Seller ID / Merchant Token
// 2) Extracts Manage Inventory SKUs across ALL pages + Report Flat File V2 links
// 3) Injects live Nexton P&L Profit & Break-Even badges + price guardrails

(function () {
  const HOST = location.hostname;
  let metricsBySku = new Map();
  let metricsByAsin = new Map();
  let portalBaseUrl = "";
  let overlayEnabled = true;

  function detectSellerContext() {
    let sellerId = null;
    let storeName = null;

    const urlParams = new URLSearchParams(location.search);
    const paramId = urlParams.get("merchantId") || urlParams.get("sellerId") || urlParams.get("mons_sel_dir_mcid");
    if (paramId && /^A[A-Z0-9]{8,20}$/i.test(paramId)) {
      sellerId = paramId.toUpperCase();
    }

    if (!sellerId) {
      const metaMerchant = document.querySelector('meta[name*="merchant" i], meta[name*="seller" i]');
      if (metaMerchant) {
        const c = metaMerchant.getAttribute("content") || "";
        const m = c.match(/\b(A[A-Z0-9]{10,18})\b/);
        if (m) sellerId = m[1];
      }
    }

    if (!sellerId) {
      const htmlSnippet = document.documentElement.innerHTML.slice(0, 140000);
      const patterns = [
        /"merchantId"\s*:\s*"(A[A-Z0-9]{10,18})"/,
        /"sellerId"\s*:\s*"(A[A-Z0-9]{10,18})"/,
        /"directedId"\s*:\s*"(A[A-Z0-9]{10,18})"/,
        /mons_sel_dir_mcid=(A[A-Z0-9]{10,18})/,
      ];
      for (const re of patterns) {
        const match = htmlSnippet.match(re);
        if (match) {
          sellerId = match[1].toUpperCase();
          break;
        }
      }
    }

    const switcher = document.querySelector(
      '#sc-mkt-switcher-select option:checked, [data-test-id="merchant-picker"], .sc-mkt-switcher-text, #partner-switcher-button'
    );
    if (switcher) {
      storeName = (switcher.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
    }

    let pageType = "other";
    const path = location.pathname.toLowerCase();
    if (HOST.includes("advertising")) pageType = "ads";
    else if (path.includes("myinventory") || path.includes("inventory")) pageType = "inventory";
    else if (path.includes("orders-v3") || path.includes("order-details")) pageType = "orders";
    else if (path.includes("payments") || path.includes("settlement") || path.includes("reports")) pageType = "reports";

    return { host: HOST, url: location.href, sellerId, storeName, pageType };
  }

  function scrapeCurrentInventoryPage() {
    const items = [];
    const seen = new Set();

    const rowSelectors = [
      "tr[data-sku]",
      "[data-sku]",
      "table#myitable tbody tr",
      ".mt-row",
      '[role="row"]',
    ];

    for (const sel of rowSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        const text = (node.textContent || "").replace(/\s+/g, " ").trim();
        if (!text || text.length < 6) continue;

        let sku = node.getAttribute("data-sku") || "";
        let asin = node.getAttribute("data-asin") || "";

        if (!sku) {
          const skuEl = node.querySelector('[data-column="sku"], .mt-sku, a[href*="sku="], [class*="sku" i]');
          if (skuEl) sku = (skuEl.textContent || "").trim();
        }
        if (!asin) {
          const asinMatch = text.match(/\b(B0[A-Z0-9]{8})\b/);
          if (asinMatch) asin = asinMatch[1];
        }
        if (!sku && asin) {
          const skuMatch = text.match(/SKU[:\s]+([A-Za-z0-9._\-\/]+)/i);
          if (skuMatch) sku = skuMatch[1];
        }
        if (!sku || seen.has(sku.toLowerCase())) continue;
        if (sku.toLowerCase() === "sku" || sku.toLowerCase() === "seller sku") continue;

        seen.add(sku.toLowerCase());
        const titleEl = node.querySelector('a[href*="/dp/"], .mt-title, [data-column="title"], [class*="title" i]');
        const productName = titleEl ? (titleEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140) : null;

        const isFba = /\b(FBA|Amazon|AFN)\b/i.test(text);
        const fulfilmentType = isFba ? "FBA" : /\bEasy\s*Ship\b/i.test(text) ? "Easy Ship" : "Self-ship";

        let availableQty = 0;
        const qtyInput = node.querySelector('input[aria-label*="quantity" i], input[name*="quantity" i], [data-column="quantity"]');
        if (qtyInput) {
          availableQty = parseInt((qtyInput.value ?? qtyInput.textContent ?? "0").replace(/[^\d]/g, ""), 10) || 0;
        }

        let price = 0;
        const priceMatch = text.match(/₹\s*([\d,]+(?:\.\d{1,2})?)/);
        if (priceMatch) price = parseFloat(priceMatch[1].replace(/,/g, "")) || 0;

        items.push({ sku, asin: asin || null, fnsku: null, productName, fulfilmentType, availableQty, price });
      }
      if (items.length > 0) break;
    }

    return items;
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
      // Wait for next page rows to change (up to 4s)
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
    const anchors = document.querySelectorAll("a[href], button[data-url], [data-download-url]");

    for (const el of anchors) {
      const href = el.getAttribute("href") || el.getAttribute("data-url") || el.getAttribute("data-download-url") || "";
      const label = (el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;

      const fullUrl = new URL(href, location.origin).href;
      const lower = (fullUrl + " " + label).toLowerCase();
      // Skip XML links (we want Flat File V2 / TSV / CSV)
      if (lower.includes("xml") && !lower.includes("flat")) continue;

      const looksLikeReport =
        lower.includes("flat file v2") ||
        lower.includes("flatfile") ||
        lower.includes("download") ||
        lower.includes("settlement") ||
        lower.includes("report") ||
        lower.endsWith(".txt") ||
        lower.endsWith(".tsv") ||
        lower.endsWith(".csv");

      if (!looksLikeReport || seen.has(fullUrl)) continue;
      seen.add(fullUrl);
      const priority = lower.includes("v2") || lower.includes("flat") ? 1 : 2;
      links.push({
        url: fullUrl,
        label: label || fullUrl.split("/").pop() || "Report",
        priority,
      });
    }
    links.sort((a, b) => a.priority - b.priority);
    return links.slice(0, 40);
  }

  async function fetchReportTextFromPage(url) {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error(`Amazon returned HTTP ${res.status}`);
    const text = await res.text();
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

    const rows = document.querySelectorAll("tr[data-sku], [data-sku], table#myitable tbody tr, .mt-row");
    for (const row of rows) {
      if (row.querySelector(".nx-amz-badge")) continue;
      let sku = (row.getAttribute("data-sku") || "").trim();
      if (!sku) {
        const skuEl = row.querySelector('[data-column="sku"], .mt-sku, [class*="sku" i]');
        if (skuEl) sku = (skuEl.textContent || "").trim();
      }

      const text = row.textContent || "";
      let metric = sku ? metricsBySku.get(sku.toLowerCase()) : null;
      if (!metric) {
        const asinMatch = text.match(/\b(B0[A-Z0-9]{8})\b/);
        if (asinMatch) metric = metricsByAsin.get(asinMatch[1].toLowerCase());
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

    const ctx = detectSellerContext();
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

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === "DETECT_CONTEXT") {
          sendResponse({ ok: true, context: detectSellerContext() });
          return;
        }
        if (msg.type === "SCRAPE_INVENTORY") {
          const items = scrapeCurrentInventoryPage();
          sendResponse({ ok: true, items, pagesVisited: 1, context: detectSellerContext() });
          return;
        }
        if (msg.type === "SCRAPE_INVENTORY_ALL_PAGES") {
          const res = await scrapeAllInventoryPages();
          sendResponse({ ok: true, ...res, context: detectSellerContext() });
          return;
        }
        if (msg.type === "SCAN_REPORT_LINKS") {
          const links = scanReportLinks();
          sendResponse({ ok: true, links, context: detectSellerContext() });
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
