/**
 * Content script bridge for Flipkart Seller Hub:
 * 1) Forwards MAIN-world JSON & report captures to background service worker.
 * 2) Extracts live Seller Identity (Name / ID / GSTIN / sample SKUs) for Account Safety Lock.
 * 3) Scrapes Overall Earnings Summary (supports <table>, flex/grid <div>, AND innerText fallback + same-origin iframes).
 * 4) Scrapes SKU-wise table rows from Earnings Summary SKU tab or Listings.
 * 5) Clicks real left-sidebar items using viewport geometry (left < 130px) to avoid 404 hash URLs.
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

  function getAccessibleDocuments() {
    const docs = [document];
    const iframes = Array.from(document.querySelectorAll("iframe"));
    for (const f of iframes) {
      try {
        if (f.contentDocument && f.contentDocument.body) {
          docs.push(f.contentDocument);
        }
      } catch (_) {}
    }
    return docs;
  }

  function parseCurrency(text) {
    if (!text) return 0;
    const cleaned = String(text)
      .replace(/₹|\u20b9|,|\s/g, "")
      .replace(/\u2212/g, "-");
    const m = cleaned.match(/[+-]?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : 0;
  }

  function parseIntSafe(text) {
    if (!text) return 0;
    const cleaned = String(text).replace(/,/g, "").replace(/\u2212/g, "-");
    const m = cleaned.match(/[+-]?\d+/);
    return m ? Number(m[0]) : 0;
  }

  function detectMonthFromDocs(docs) {
    const monthNames = {
      jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
      apr: "04", april: "04", may: "05", jun: "06", june: "06",
      jul: "07", july: "07", aug: "08", august: "08", sep: "09", sept: "09", september: "09",
      oct: "10", october: "10", nov: "11", november: "11", dec: "12", december: "12",
    };
    const re = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i;
    for (const doc of docs) {
      const txt = (doc.body?.innerText || "").slice(0, 6000);
      const m = txt.match(re);
      if (m && monthNames[m[1].toLowerCase()]) {
        return `${m[2]}-${monthNames[m[1].toLowerCase()]}`;
      }
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  function extractSellerIdentity() {
    const docs = getAccessibleDocuments();
    const bodyText = (document.body?.innerText || "").slice(0, 12000);
    const gstinMatch = bodyText.match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/);
    const gstin = gstinMatch ? gstinMatch[1] : null;

    // Look in the top bar (rect.top < 85, right side) strictly ignoring UI noise / loading text
    let sellerName = null;
    const ignoreRe = /^(help|menu|login|logout|bell|home|notifications?|ask setu ai|setu|ai|search|reload|skip|close|english|hi|flipkart|seller hub|beta)$/i;
    const noiseSubRe = /loading|connect with buyers|new customer|ask setu|notification|search|please wait|refresh|retry|learn more|manage|view all/i;
    const topEls = Array.from(document.querySelectorAll("button, a, [role='button'], span, div"));
    for (const el of topEls) {
      if (el.children.length > 2) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.top > 85 || rect.height === 0) continue;
      if (rect.left < window.innerWidth * 0.45) continue;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (
        t &&
        t.length >= 3 &&
        t.length <= 45 &&
        !ignoreRe.test(t) &&
        !noiseSubRe.test(t) &&
        !/\.\./.test(t) &&
        !/^\d+$/.test(t) &&
        !/₹/.test(t)
      ) {
        sellerName = t;
        break;
      }
    }

    // Grab a quick sample of visible SKUs
    const sampleSkus = [];
    const seen = new Set();
    for (const doc of docs) {
      const cells = Array.from(doc.querySelectorAll("table td, [role='cell']"));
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
    }

    return {
      sellerName,
      sellerId: null,
      gstin,
      sampleSkus,
      url: location.href,
    };
  }

  function applyField(out, label, nums, unitsCandidate) {
    const amt = nums.currency !== null ? nums.currency : nums.fallback;
    if (amt === null) return false;
    const l = label.toLowerCase();

    if (l.startsWith("gross sales")) {
      out.grossSales = amt;
      if (unitsCandidate !== null) out.grossUnits = Math.round(unitsCandidate);
      return true;
    }
    if (l.includes("returns & cancel") || l.includes("returns and cancel")) {
      out.returnsAndCancellations = amt;
      if (unitsCandidate !== null) out.returnsUnits = Math.round(unitsCandidate);
      return true;
    }
    if (l.includes("estimated net sales")) {
      out.estimatedNetSales = amt;
      return true;
    }
    if (l.includes("shopsy buyer fees")) {
      out.shopsyBuyerFees = amt;
      return true;
    }
    if (l.includes("seller-funded discount") || l.includes("seller funded discount")) {
      out.sellerFundedDiscount = amt;
      return true;
    }
    if (l.startsWith("net sales")) {
      out.netSales = amt;
      if (unitsCandidate !== null) out.netUnits = Math.round(unitsCandidate);
      return true;
    }
    if (l.includes("fees & costs") || l.includes("fees and costs")) {
      out.feesAndCosts = amt;
      return true;
    }
    if (l === "taxes" || l.startsWith("taxes ") || l.startsWith("taxes\t")) {
      out.taxes = amt;
      return true;
    }
    if (l.includes("rewards & spf") || l.includes("rewards and spf")) {
      out.rewardsAndSpf = amt;
      return true;
    }
    if (l.startsWith("bank settlement")) {
      out.bankSettlement = amt;
      return true;
    }
    if (l.includes("input tax credits")) {
      out.inputTaxCredits = amt;
      return true;
    }
    if (l.startsWith("net earnings")) {
      out.netEarnings = amt;
      return true;
    }
    return false;
  }

  function extractNumbersFromText(text) {
    const clean = String(text || "").replace(/\u2212/g, "-");
    const currMatches = clean.match(/[+-]?\s*₹\s*[\d,]+(?:\.\d+)?/g) || [];
    const currency = currMatches.length > 0 ? parseCurrency(currMatches[0]) : null;
    // Also detect leading standalone unit integer (e.g., "Gross Sales  629  ₹3,05,198")
    const withoutCurr = clean.replace(/[+-]?\s*₹\s*[\d,]+(?:\.\d+)?/g, " ").replace(/\([^)]*\)/g, " ");
    const intMatches = withoutCurr.match(/[+-]?\d[\d,]*/g) || [];
    const units = intMatches.length > 0 ? parseIntSafe(intMatches[0]) : null;
    const fallback = currency === null && intMatches.length > 0 ? Number(intMatches[intMatches.length - 1].replace(/,/g, "")) : null;
    return { currency, units, fallback };
  }

  function scrapeEarningsSummaryDom() {
    const docs = getAccessibleDocuments();
    const out = {
      periodMonth: detectMonthFromDocs(docs),
      sourceType: "dom_capture",
      grossUnits: 0, grossSales: 0,
      returnsUnits: 0, returnsAndCancellations: 0,
      estimatedNetSales: 0, shopsyBuyerFees: 0, sellerFundedDiscount: 0,
      netUnits: 0, netSales: 0,
      feesAndCosts: 0, taxes: 0, rewardsAndSpf: 0,
      bankSettlement: 0, bankSettlementBadge: null,
      inputTaxCredits: 0, netEarnings: 0,
      raw: { scrapedLines: [], url: location.href },
    };

    const labels = [
      "gross sales",
      "returns & cancell",
      "returns and cancell",
      "estimated net sales",
      "shopsy buyer fees",
      "seller-funded disc",
      "seller funded disc",
      "net sales",
      "fees & costs",
      "fees and costs",
      "taxes",
      "rewards & spf",
      "rewards and spf",
      "bank settlement",
      "input tax credits",
      "net earnings",
    ];

    const matchedKeys = new Set();

    // Strategy A: classic <table> / role=row
    for (const doc of docs) {
      const rows = Array.from(doc.querySelectorAll("table tr, [role='row']"));
      for (const tr of rows) {
        const txt = (tr.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt) continue;
        const low = txt.toLowerCase();
        const hit = labels.find((lb) => low.startsWith(lb));
        if (!hit) continue;
        const nums = extractNumbersFromText(txt);
        if (applyField(out, hit, nums, nums.units)) {
          matchedKeys.add(hit);
          out.raw.scrapedLines.push(txt);
        }
      }
    }

    // Strategy B: Div/Flex/Grid text-line scan (handles Flipkart's custom React layout & truncated labels!)
    if (matchedKeys.size < 4) {
      for (const doc of docs) {
        const lines = (doc.body?.innerText || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/\s+/g, " ").trim())
          .filter(Boolean);

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const low = line.toLowerCase();
          const hit = labels.find((lb) => low === lb || low.startsWith(lb));
          if (!hit || matchedKeys.has(hit)) continue;

          // Combine current line + up to 4 following short lines (value/units/delta cells)
          let combined = line;
          for (let j = 1; j <= 4 && i + j < lines.length; j++) {
            const nxt = lines[i + j];
            const nxtLow = nxt.toLowerCase();
            if (labels.some((lb) => nxtLow === lb || nxtLow.startsWith(lb))) break;
            if (nxt.length > 40) break;
            combined += " " + nxt;
          }

          const nums = extractNumbersFromText(combined);
          if (nums.currency !== null) {
            if (applyField(out, hit, nums, nums.units)) {
              matchedKeys.add(hit);
              out.raw.scrapedLines.push(combined);
            }
          }
        }
      }
    }

    // Sanity fill: if Net Earnings wasn't found directly, compute from Bank Settlement + ITC
    if (out.netEarnings === 0 && out.bankSettlement !== 0) {
      out.netEarnings = Number((out.bankSettlement + out.inputTaxCredits).toFixed(2));
    }

    return {
      ok: matchedKeys.size >= 3,
      matchedFields: matchedKeys.size,
      data: out,
    };
  }

  function scrapeSkuTableDom() {
    const docs = getAccessibleDocuments();
    const skuRows = [];
    for (const doc of docs) {
      const tables = Array.from(doc.querySelectorAll("table"));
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
    }

    return {
      ok: skuRows.length > 0,
      periodMonth: detectMonthFromDocs(docs),
      count: skuRows.length,
      skuRows,
    };
  }

  function parseCompactNumber(str) {
    if (!str) return 0;
    const s = String(str).replace(/₹|,|\s|\u20b9/g, "").replace(/\u2212/g, "-").trim();
    const m = s.match(/([+-]?\d+(?:\.\d+)?)([kKlLmM]?)/);
    if (!m) return 0;
    let v = Number(m[1]);
    const suffix = (m[2] || "").toLowerCase();
    if (suffix === "k") v *= 1000;
    else if (suffix === "l") v *= 100000;
    else if (suffix === "m") v *= 1000000;
    return Number(v.toFixed(2));
  }

  function scrapeAdsDom() {
    const docs = getAccessibleDocuments();
    const summary = {
      walletBalance: 0,
      dateRange: "",
      adSpends: 0,
      roi: 0,
      views: 0,
      clicks: 0,
      ctr: 0,
      unitsSold: 0,
      totalCampaigns: 0,
    };
    const campaigns = [];

    for (const doc of docs) {
      const fullText = doc.body?.innerText || "";
      const lines = fullText
        .split(/\r?\n/)
        .map((l) => l.replace(/\s+/g, " ").trim())
        .filter(Boolean);

      // 1) Parse top Campaign Manager KPI strip
      const walletM = fullText.match(/Available wallet balance:\s*₹\s*([\d,]+(?:\.\d+)?)/i);
      if (walletM) summary.walletBalance = parseCurrency(walletM[1]);

      const rangeM = fullText.match(/Showing data from\s+([^\n]+)/i);
      if (rangeM) summary.dateRange = rangeM[1].trim().slice(0, 60);

      const totalCampM = fullText.match(/Showing\s+(\d+)\s+Campaigns?/i);
      if (totalCampM) summary.totalCampaigns = Number(totalCampM[1]);

      for (let i = 0; i < lines.length; i++) {
        const low = lines[i].toLowerCase();
        const nextVal = lines[i + 1] || "";
        if (low === "ad spends" && summary.adSpends === 0 && /₹|\d/.test(nextVal)) {
          summary.adSpends = parseCompactNumber(nextVal);
        } else if (low === "roi" && summary.roi === 0 && /^\d/.test(nextVal)) {
          summary.roi = parseCompactNumber(nextVal);
        } else if (low === "views" && summary.views === 0 && /^\d/.test(nextVal)) {
          summary.views = parseCompactNumber(nextVal);
        } else if (low === "clicks" && summary.clicks === 0 && /^\d/.test(nextVal)) {
          summary.clicks = parseCompactNumber(nextVal);
        } else if (low === "ctr" && summary.ctr === 0 && /^\d/.test(nextVal)) {
          summary.ctr = parseCompactNumber(nextVal.replace("%", ""));
        } else if ((low.startsWith("total units") || low === "units sold") && summary.unitsSold === 0 && /^\d/.test(nextVal)) {
          summary.unitsSold = parseCompactNumber(nextVal);
        }
      }

      // 2) Strategy A: Multi-line Campaign Manager anchor parser
      // Matches Flipkart's real layout where Name / Live / PLA / CampaignID sit on separate lines!
      const seenIds = new Set();
      const statusSet = new Set(["live", "paused", "completed", "ended", "draft", "scheduled", "inactive"]);
      const formatSet = new Set(["pla", "pca", "display", "video", "cpm", "cpc"]);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const low = line.toLowerCase();

        // Anchor 1: Standalone 10-16 char uppercase alphanumeric Campaign ID (e.g. 2N89D4MIJ5W5)
        const idMatch = line.match(/\b([A-Z0-9]{10,16})\b/);
        const hasLetters = idMatch && /[A-Z]/.test(idMatch[1]);
        const hasDigits = idMatch && /\d/.test(idMatch[1]);
        const isValidId = Boolean(hasLetters && hasDigits && !/^\d{2}[A-Z]{5}\d{4}/.test(idMatch[1]));

        // Anchor 2: "Live PLA 2N89..." combined OR standalone "Live" followed by "PLA"
        const combinedM = line.match(/^(Live|Paused|Completed|Ended|Draft|Scheduled|Inactive)\s+(PLA|PCA|Display)?/i);
        const standaloneStatus = statusSet.has(low) && i + 1 < lines.length && formatSet.has(lines[i + 1].toLowerCase());

        if (!isValidId && !combinedM && !standaloneStatus) continue;

        let status = "Live";
        let format = "PLA";
        let campId = isValidId ? idMatch[1] : "";
        let nameIdx = i - 1;

        if (isValidId && !combinedM) {
          // Walk back up to 3 lines for format, status, and name
          for (let b = 1; b <= 3 && i - b >= 0; b++) {
            const prev = lines[i - b];
            const pl = prev.toLowerCase();
            if (formatSet.has(pl)) { format = prev.toUpperCase(); nameIdx = i - b - 1; }
            else if (statusSet.has(pl)) { status = prev; nameIdx = i - b - 1; }
            else if (/^(live|paused|completed|ended|draft)\s+(pla|pca)/i.test(prev)) {
              const pm = prev.match(/^(Live|Paused|Completed|Ended|Draft)\s+(PLA|PCA)/i);
              if (pm) { status = pm[1]; format = pm[2].toUpperCase(); }
              nameIdx = i - b - 1;
              break;
            }
          }
        } else if (combinedM) {
          status = combinedM[1];
          format = (combinedM[2] || "PLA").toUpperCase();
          if (!campId && i + 1 < lines.length && /^[A-Z0-9]{10,16}$/.test(lines[i + 1])) {
            campId = lines[i + 1];
          }
        } else if (standaloneStatus) {
          status = line;
          format = lines[i + 1].toUpperCase();
          if (i + 2 < lines.length && /^[A-Z0-9]{10,16}$/.test(lines[i + 2])) {
            campId = lines[i + 2];
          }
        }

        const dedupeKey = campId || `${lines[nameIdx] || ""}_${i}`;
        if (seenIds.has(dedupeKey)) continue;

        let campName = (lines[nameIdx] || "").replace(/\s+/g, " ").trim();
        if (!campName || campName.length < 2 || /^(campaign name|date|budget|ad spends|actions|remaining)$/i.test(campName)) {
          campName = campId ? `Campaign ${campId}` : "";
        }
        if (!campName) continue;

        // Walk forward up to 14 lines for Date, Budget, Spend, Remaining Budget
        let budget = 0;
        let spend = 0;
        let dateInfo = "";
        const rupeeVals = [];
        for (let j = 1; j <= 14 && i + j < lines.length; j++) {
          const nxt = lines[i + j];
          if (j > 3 && /^[A-Z0-9]{10,16}$/.test(nxt) && /[A-Z]/.test(nxt) && /\d/.test(nxt)) break;
          if (j > 2 && statusSet.has(nxt.toLowerCase())) break;
          if (!dateInfo && /\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(nxt)) {
            dateInfo = nxt.slice(0, 32);
          }
          const rm = nxt.match(/₹\s*[\d,]+(?:\.\d+)?/g);
          if (rm && !nxt.startsWith("<")) {
            for (const x of rm) rupeeVals.push(parseCurrency(x));
          }
        }
        if (rupeeVals.length >= 1) budget = rupeeVals[0];
        if (rupeeVals.length >= 2) spend = rupeeVals[1];

        seenIds.add(dedupeKey);
        const stLow = status.toLowerCase();
        const verdict = stLow === "paused" || stLow === "ended" || stLow === "completed"
          ? "monitor"
          : spend > 1000
          ? "optimize"
          : spend > 0
          ? "scale"
          : "monitor";

        campaigns.push({
          campaignName: campName.slice(0, 64),
          campaignId: campId || null,
          status,
          reportType: format,
          skuCount: 1,
          budget,
          dateInfo,
          adSpend: spend,
          adRevenue: 0,
          roas: summary.roi || 0,
          clicks: 0,
          verdict,
          verdictLabel: status,
          reason: `${format}${budget > 0 ? ` • Budget ₹${Math.round(budget)}/day` : ""}${dateInfo ? ` • ${dateInfo}` : ""}${campId ? ` • ${campId}` : ""}`,
        });
        if (campaigns.length >= 80) break;
      }

      // 3) Strategy B: Classic <table> fallback
      if (campaigns.length === 0) {
        const rows = Array.from(doc.querySelectorAll("table tbody tr, [role='row']"));
        for (const tr of rows) {
          const txt = (tr.textContent || "").replace(/\s+/g, " ").trim();
          if (!txt || txt.length < 8) continue;
          const curr = txt.match(/[+-]?\s*₹\s*[\d,]+(?:\.\d+)?/g) || [];
          if (curr.length === 0) continue;
          const nameCell = tr.querySelector("td, [role='cell']");
          const name = (nameCell?.textContent || txt.slice(0, 32)).replace(/\s+/g, " ").trim();
          if (/^(campaign|ad group|total|name|summary)$/i.test(name)) continue;
          const spend = parseCurrency(curr[curr.length >= 2 ? 1 : 0]);
          const revenue = curr.length >= 3 ? parseCurrency(curr[2]) : 0;
          const roas = spend > 0 && revenue > 0 ? Number((revenue / spend).toFixed(2)) : 0;
          campaigns.push({
            campaignName: name.slice(0, 60),
            reportType: "LIVE",
            skuCount: 1,
            adSpend: spend,
            adRevenue: revenue,
            roas,
            clicks: 0,
            verdict: roas >= 3 ? "scale" : roas >= 1.5 ? "optimize" : spend > 0 ? "stop" : "monitor",
            verdictLabel: roas >= 3 ? "Scale" : roas >= 1.5 ? "Optimize" : spend > 0 ? "Stop" : "Monitor",
            reason: `Live Seller Hub capture`,
          });
          if (campaigns.length >= 60) break;
        }
      }

      if (campaigns.length > 0 || summary.adSpends > 0 || summary.walletBalance > 0) break;
    }

    const ok = campaigns.length > 0 || summary.adSpends > 0 || summary.walletBalance > 0;
    return {
      ok,
      count: campaigns.length,
      summary,
      campaigns,
    };
  }

  function triggerRealClick(el) {
    const opts = { bubbles: true, cancelable: true, view: window };
    try { el.dispatchEvent(new PointerEvent("pointerdown", opts)); } catch (_) {}
    try { el.dispatchEvent(new MouseEvent("mousedown", opts)); } catch (_) {}
    try { el.dispatchEvent(new PointerEvent("pointerup", opts)); } catch (_) {}
    try { el.dispatchEvent(new MouseEvent("mouseup", opts)); } catch (_) {}
    try { el.click(); } catch (_) {}
  }

  function navigateSidebar(targetLabel) {
    const want = String(targetLabel || "").trim().toLowerCase();
    // Target elements visually inside Flipkart's left sidebar (left edge < 120px)
    const all = Array.from(document.querySelectorAll("a, button, li, div, span"));
    const candidates = all.filter((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      if (rect.left > 115 || rect.top < 55) return false;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
      const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim().toLowerCase();
      return txt === want || aria === want || (txt.startsWith(want) && txt.length <= want.length + 2);
    });

    candidates.sort((a, b) => a.children.length - b.children.length);
    if (candidates.length > 0) {
      const target = candidates[0];
      const clickable = target.closest("a, button, [role='menuitem'], [role='button'], li") || target;
      triggerRealClick(clickable);
      return { ok: true, navigatedTo: targetLabel };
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
      if (msg.type === "SCRAPE_ADS_DOM") {
        sendResponse(scrapeAdsDom());
        return false;
      }
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return false;
  });
})();
