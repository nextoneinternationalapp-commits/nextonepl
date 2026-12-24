/**
 * Content script bridge for Flipkart Seller Hub:
 * 1) Forwards MAIN-world JSON & report captures to background service worker.
 * 2) Extracts live Seller Identity (Name / ID / GSTIN / sample SKUs) for Account Safety Lock.
 * 3) Scrapes Overall Earnings Summary AND SKU-wise table rows from the visible page.
 */
(function () {
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data?.source !== "NEXTON_FK_HOOK") return;
    if (event.data?.type === "EARNINGS_JSON") {
      chrome.runtime.sendMessage({
        type: "API_EARNINGS_CAPTURED",
        url: event.data.url,
        payload: event.data.payload,
      }).catch(() => {});
    }
    if (event.data?.type === "REPORT_CAPTURED") {
      chrome.runtime.sendMessage({
        type: "REPORT_FILE_INTERCEPTED",
        fileName: event.data.fileName,
        mimeType: event.data.mimeType,
        contentBase64: event.data.contentBase64,
        sizeBytes: event.data.sizeBytes,
        url: event.data.url,
      }).catch(() => {});
    }
  });

  function parseCurrency(text) {
    if (!text) return 0;
    const cleaned = String(text).replace(/₹|,|\s|\u20b9/g, "").replace(/\u2212/g, "-");
    const m = cleaned.match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : 0;
  }

  function parseIntSafe(text) {
    if (!text) return 0;
    const m = String(text).replace(/,/g, "").replace(/\u2212/g, "-").match(/-?\d+/);
    return m ? Number(m[0]) : 0;
  }

  function detectMonthFromPage() {
    const monthNames = {
      jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
      apr: "04", april: "04", may: "05", jun: "06", june: "06",
      jul: "07", july: "07", aug: "08", august: "08", sep: "09", sept: "09", september: "09",
      oct: "10", october: "10", nov: "11", november: "11", dec: "12", december: "12",
    };
    const els = Array.from(document.querySelectorAll("button, select, [role='button'], h1, h2, h3, span, div"));
    for (const el of els) {
      const txt = (el.textContent || "").trim();
      if (txt.length > 35 || txt.length < 6) continue;
      const m = txt.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i);
      if (m && monthNames[m[1].toLowerCase()]) {
        return `${m[2]}-${monthNames[m[1].toLowerCase()]}`;
      }
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  function extractSellerIdentity() {
    const bodyText = (document.body?.innerText || "").slice(0, 12000);
    const gstinMatch = bodyText.match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/);
    const gstin = gstinMatch ? gstinMatch[1] : null;

    let sellerName = null;
    const headerCandidates = Array.from(
      document.querySelectorAll("header button, header a, header [role='button'], nav button, [class*='seller'], [class*='store'], [class*='profile'], [class*='user-name']")
    );
    const ignoreRe = /^(help|menu|login|logout|bell|home|notifications?|ask setu ai|setu|ai|search|reload|skip|close|english|hi)$/i;
    for (const el of headerCandidates) {
      const t = (el?.textContent || "").replace(/\s+/g, " ").trim();
      if (t && t.length >= 3 && t.length <= 48 && !ignoreRe.test(t) && !/^\d+$/.test(t) && !/₹/.test(t)) {
        sellerName = t;
        break;
      }
    }

    // Grab a quick sample of visible SKUs from any table rows on the page
    const sampleSkus = [];
    const seen = new Set();
    const cells = Array.from(document.querySelectorAll("table td, [role='cell']"));
    for (const c of cells) {
      const t = (c.textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 3 && t.length <= 40 && /^[A-Za-z0-9][A-Za-z0-9_\-\/\.]+$/.test(t) && !/^\d+(\.\d+)?$/.test(t)) {
        const k = t.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          sampleSkus.push(t);
          if (sampleSkus.length >= 40) break;
        }
      }
    }

    return {
      sellerName,
      sellerId: null,
      gstin,
      sampleSkus,
      url: location.href,
    };
  }

  function scrapeEarningsSummaryDom() {
    const rows = Array.from(document.querySelectorAll("table tr, [role='row']"));
    const out = {
      periodMonth: detectMonthFromPage(),
      sourceType: "dom_capture",
      grossUnits: 0, grossSales: 0,
      returnsUnits: 0, returnsAndCancellations: 0,
      estimatedNetSales: 0, shopsyBuyerFees: 0, sellerFundedDiscount: 0,
      netUnits: 0, netSales: 0,
      feesAndCosts: 0, taxes: 0, rewardsAndSpf: 0,
      bankSettlement: 0, bankSettlementBadge: null,
      inputTaxCredits: 0, netEarnings: 0,
      raw: { scrapedRows: [], url: location.href },
    };

    let matched = 0;
    for (const tr of rows) {
      const cells = Array.from(tr.querySelectorAll("td, th, [role='cell']"));
      if (cells.length < 2) continue;
      const rowTexts = cells.map((c) => (c.textContent || "").replace(/\s+/g, " ").trim());
      const label = rowTexts[0].toLowerCase();
      out.raw.scrapedRows.push(rowTexts);

      const unitsText = cells.length >= 3 ? rowTexts[1] : "";
      const amtText = cells.length >= 3 ? rowTexts[2] : rowTexts[1];
      const amt = parseCurrency(amtText);

      if (label.startsWith("gross sales")) { out.grossUnits = parseIntSafe(unitsText); out.grossSales = amt; matched++; }
      else if (label.includes("returns & cancellations") || label.includes("returns and cancellations")) { out.returnsUnits = parseIntSafe(unitsText); out.returnsAndCancellations = amt; matched++; }
      else if (label.includes("estimated net sales")) { out.estimatedNetSales = amt; matched++; }
      else if (label.includes("shopsy buyer fees")) { out.shopsyBuyerFees = amt; matched++; }
      else if (label.includes("seller-funded discount") || label.includes("seller funded discount")) { out.sellerFundedDiscount = amt; matched++; }
      else if (label.startsWith("net sales")) { out.netUnits = parseIntSafe(unitsText); out.netSales = amt; matched++; }
      else if (label.includes("fees & costs") || label.includes("fees and costs")) { out.feesAndCosts = amt; matched++; }
      else if (label.startsWith("taxes")) { out.taxes = amt; matched++; }
      else if (label.includes("rewards & spf") || label.includes("rewards and spf")) { out.rewardsAndSpf = amt; matched++; }
      else if (label.startsWith("bank settlement")) {
        out.bankSettlement = amt;
        const badgeMatch = rowTexts[0].match(/₹\s*[\d,]+(?:\.\d+)?/);
        if (badgeMatch) out.bankSettlementBadge = parseCurrency(badgeMatch[0]);
        matched++;
      } else if (label.includes("input tax credits")) { out.inputTaxCredits = amt; matched++; }
      else if (label.startsWith("net earnings")) { out.netEarnings = amt; matched++; }
    }

    return { ok: matched >= 3, matchedFields: matched, data: out };
  }

  function scrapeSkuTableDom() {
    const tables = Array.from(document.querySelectorAll("table"));
    const skuRows = [];
    for (const table of tables) {
      const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
        (th.textContent || "").replace(/\s+/g, " ").trim().toLowerCase()
      );
      if (headers.length < 3) continue;
      const skuIdx = headers.findIndex((h) => h.includes("sku"));
      if (skuIdx === -1) continue;

      const salesIdx = headers.findIndex((h) => h.includes("net sales") || h.includes("sales"));
      const settleIdx = headers.findIndex((h) => h.includes("settlement") || h.includes("bank"));
      const earnIdx = headers.findIndex((h) => h.includes("earning"));
      const feeIdx = headers.findIndex((h) => h.includes("fee") || h.includes("expense") || h.includes("cost"));
      const unitIdx = headers.findIndex((h) => h.includes("unit") || h.includes("qty"));

      const bodyRows = Array.from(table.querySelectorAll("tbody tr"));
      for (const tr of bodyRows) {
        const tds = Array.from(tr.querySelectorAll("td")).map((td) =>
          (td.textContent || "").replace(/\s+/g, " ").trim()
        );
        const sku = tds[skuIdx];
        if (!sku || sku.length < 2) continue;
        skuRows.push({
          sku,
          grossUnits: unitIdx >= 0 ? parseIntSafe(tds[unitIdx]) : 0,
          netUnits: unitIdx >= 0 ? parseIntSafe(tds[unitIdx]) : 0,
          netSales: salesIdx >= 0 ? parseCurrency(tds[salesIdx]) : 0,
          bankSettlement: settleIdx >= 0 ? parseCurrency(tds[settleIdx]) : 0,
          netEarnings: earnIdx >= 0 ? parseCurrency(tds[earnIdx]) : 0,
          feesAndCosts: feeIdx >= 0 ? parseCurrency(tds[feeIdx]) : 0,
        });
      }
      if (skuRows.length > 0) break;
    }

    return {
      ok: skuRows.length > 0,
      periodMonth: detectMonthFromPage(),
      count: skuRows.length,
      skuRows,
    };
  }

  function navigateSidebar(targetLabel) {
    const want = String(targetLabel || "").trim().toLowerCase();
    // Search left sidebar links/buttons/items in Flipkart Seller Hub
    const items = Array.from(
      document.querySelectorAll("aside a, aside button, nav a, nav button, [role='menuitem'], [class*='sidebar'] a, [class*='sidebar'] div, [class*='nav'] a, [class*='nav'] span")
    );
    for (const el of items) {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (txt === want || txt.startsWith(want + " ")) {
        const clickable = el.closest("a, button, [role='menuitem'], [role='button']") || el;
        clickable.click();
        return { ok: true, navigatedTo: targetLabel };
      }
    }
    return { ok: false, error: `Could not find "${targetLabel}" in Seller Hub sidebar.` };
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    try {
      if (msg.type === "GET_SELLER_IDENTITY") {
        sendResponse({ ok: true, identity: extractSellerIdentity() });
        return false;
      }
      if (msg.type === "NAVIGATE_SIDEBAR") {
        sendResponse(navigateSidebar(msg.label));
        return false;
      }
      if (msg.type === "SCRAPE_EARNINGS_DOM") {
        sendResponse(scrapeEarningsSummaryDom());
        return false;
      }
      if (msg.type === "SCRAPE_SKU_TABLE_DOM") {
        sendResponse(scrapeSkuTableDom());
        return false;
      }
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  });
})();
