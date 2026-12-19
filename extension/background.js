importScripts("shared/amz-parser.js");

const CHUNK_SIZE = 500;
const PARALLEL_CONCURRENCY = 3;
let metricsCache = { accountId: null, fetchedAt: 0, data: null };
let adsCache = { accountId: null, fetchedAt: 0, data: null };
const processedDownloadIds = new Set();

if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

async function getConfig() {
  return chrome.storage.local.get({
    portalUrl: "http://localhost:3000",
    extToken: "",
    selectedAccountId: "",
    overlayEnabled: true,
    autoInterceptDownloads: true,
    lastSellerContext: null,
  });
}

function cleanUrl(u) {
  return String(u || "").trim().replace(/\/+$/, "");
}

async function apiFetch(path, options = {}, retries = 2) {
  const cfg = await getConfig();
  const base = cleanUrl(cfg.portalUrl);
  if (!base) throw new Error("Portal URL is not configured");
  if (!cfg.extToken) throw new Error("Extension Token is not configured");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.extToken}`,
    ...(options.headers || {}),
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, { ...options, headers });
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`Unexpected response (${res.status}): ${text.slice(0, 140)}`);
      }
      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      return json;
    } catch (err) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}

async function ingestParsedReport({ accountId, fileName, text, forcedType }) {
  const t0 = Date.now();
  const parsed = self.NextonAmzParser.parseAmazonReportText(text, fileName, forcedType);
  if (parsed?.isUnsupportedFormat) {
    return {
      ok: false,
      error: `${fileName} is HTML/XML, not an Amazon CSV/TSV report.`,
    };
  }
  if (!parsed || parsed.rowCount === 0) {
    return {
      ok: false,
      error: `${fileName} had 0 recognized rows (check report format).`,
    };
  }

  const fileHash = await self.NextonAmzParser.sha256Text(text);
  const items = parsed.items;
  const totalChunks = Math.max(1, Math.ceil(items.length / CHUNK_SIZE));
  const replaceSettlementIds =
    parsed.uploadType === "settlement"
      ? Array.from(new Set(items.map((l) => l.settlementId).filter((s) => s && s !== "UNKNOWN")))
      : undefined;

  let totalInserted = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;

  const sendChunk = async (c) => {
    const slice = items.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
    return apiFetch("/api/amazon/uploads/ingest", {
      method: "POST",
      body: JSON.stringify({
        accountId,
        uploadType: parsed.uploadType,
        fileName,
        fileHash,
        chunkIndex: c,
        isFinalChunk: c === totalChunks - 1,
        totalRows: parsed.rowCount,
        replaceSettlementIds: c === 0 ? replaceSettlementIds : undefined,
        [parsed.payloadKey]: slice,
      }),
    });
  };

  const firstRes = await sendChunk(0);
  if (firstRes.duplicate) {
    return {
      ok: true,
      duplicate: true,
      uploadType: parsed.uploadType,
      rowCount: parsed.rowCount,
      inserted: 0,
      updated: 0,
      skipped: parsed.rowCount,
      elapsedMs: Date.now() - t0,
    };
  }
  totalInserted += firstRes.inserted || 0;
  totalUpdated += firstRes.updated || 0;
  totalSkipped += firstRes.skipped || 0;

  if (totalChunks > 2) {
    for (let idx = 1; idx < totalChunks - 1; idx += PARALLEL_CONCURRENCY) {
      const batchIndices = [];
      for (let j = idx; j < Math.min(idx + PARALLEL_CONCURRENCY, totalChunks - 1); j++) {
        batchIndices.push(j);
      }
      const results = await Promise.all(batchIndices.map((c) => sendChunk(c)));
      for (const r of results) {
        totalInserted += r.inserted || 0;
        totalUpdated += r.updated || 0;
        totalSkipped += r.skipped || 0;
      }
    }
  }

  if (totalChunks > 1) {
    const lastRes = await sendChunk(totalChunks - 1);
    totalInserted += lastRes.inserted || 0;
    totalUpdated += lastRes.updated || 0;
    totalSkipped += lastRes.skipped || 0;
  }

  metricsCache = { accountId: null, fetchedAt: 0, data: null };
  adsCache = { accountId: null, fetchedAt: 0, data: null };
  return {
    ok: true,
    duplicate: false,
    uploadType: parsed.uploadType,
    rowCount: parsed.rowCount,
    inserted: totalInserted,
    updated: totalUpdated,
    skipped: totalSkipped,
    chunks: totalChunks,
    elapsedMs: Date.now() - t0,
  };
}

async function resolveSafeAccountForAutoCapture(sellerId) {
  const cfg = await getConfig();
  if (!cfg.extToken || !cfg.portalUrl || !cfg.selectedAccountId) {
    return { ok: false, error: "Extension not connected to portal" };
  }
  const verify = await apiFetch("/api/amazon/extension/verify");
  const accs = verify.accounts || [];
  let target = accs.find((a) => a.id === cfg.selectedAccountId);
  if (sellerId) {
    const matched = accs.find((a) => a.sellerId && a.sellerId.toUpperCase() === sellerId.toUpperCase());
    if (matched) target = matched;
    else if (target?.sellerId && target.sellerId.toUpperCase() !== sellerId.toUpperCase()) {
      return { ok: false, error: `Seller ID mismatch (${sellerId} vs ${target.sellerId})` };
    }
  }
  if (!target) return { ok: false, error: "No Amazon store selected" };
  return { ok: true, accountId: target.id, accountName: target.name };
}

function notifyAutoSync(payload) {
  chrome.storage.local.set({ lastAutoSync: { ...payload, at: Date.now() } }).catch(() => {});
  chrome.runtime.sendMessage({ type: "AUTO_SYNC_EVENT", payload }).catch(() => {});
}

// Intercept completed Amazon report downloads (.txt / .tsv / .csv) and auto-push to Vercel
if (chrome.downloads && chrome.downloads.onChanged) {
  chrome.downloads.onChanged.addListener(async (delta) => {
    if (!delta.state || delta.state.current !== "complete") return;
    if (processedDownloadIds.has(delta.id)) return;
    processedDownloadIds.add(delta.id);

    try {
      const cfg = await getConfig();
      if (cfg.autoInterceptDownloads === false) return;

      const [item] = await chrome.downloads.search({ id: delta.id });
      if (!item) return;

      const url = item.finalUrl || item.url || "";
      const fn = (item.filename || "").split(/[\\/]/).pop() || "amazon_report.csv";
      const lowerFn = fn.toLowerCase();
      const lowerUrl = url.toLowerCase();

      const isAmazonOrigin =
        lowerUrl.includes("amazon.in") ||
        lowerUrl.includes("amazon.com") ||
        lowerUrl.includes("amazonaws.com") ||
        (item.referrer || "").includes("amazon.in");
      const isReportExt =
        lowerFn.endsWith(".csv") || lowerFn.endsWith(".tsv") || lowerFn.endsWith(".txt");

      if (!isAmazonOrigin || !isReportExt) return;
      if (!url.startsWith("https://")) return; // blob: URLs are captured by download-hook.js

      const resolved = await resolveSafeAccountForAutoCapture(cfg.lastSellerContext?.sellerId || null);
      if (!resolved.ok) {
        notifyAutoSync({ ok: false, fileName: fn, error: resolved.error });
        return;
      }

      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return;
      const text = await res.text();
      const ing = await ingestParsedReport({ accountId: resolved.accountId, fileName: fn, text });
      notifyAutoSync({ ...ing, fileName: fn, accountName: resolved.accountName });
    } catch (err) {
      notifyAutoSync({
        ok: false,
        fileName: "Download",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "VERIFY_CONNECTION") {
        const data = await apiFetch("/api/amazon/extension/verify");
        sendResponse({ ok: true, data });
        return;
      }

      if (msg.type === "BIND_SELLER_ID") {
        const data = await apiFetch("/api/amazon/extension/bind-seller", {
          method: "POST",
          body: JSON.stringify({ accountId: msg.accountId, sellerId: msg.sellerId }),
        });
        sendResponse({ ok: true, data });
        return;
      }

      if (msg.type === "SYNC_CATALOG") {
        const t0 = Date.now();
        const items = Array.isArray(msg.items) ? msg.items : [];
        const totalChunks = Math.max(1, Math.ceil(items.length / 400));
        let seededCosts = 0;
        let insertedLedger = 0;
        let updatedLedger = 0;

        for (let c = 0; c < totalChunks; c++) {
          const slice = items.slice(c * 400, (c + 1) * 400);
          const res = await apiFetch("/api/amazon/extension/catalog-sync", {
            method: "POST",
            body: JSON.stringify({
              accountId: msg.accountId,
              items: slice,
              totalRows: items.length,
              isFinalChunk: c === totalChunks - 1,
            }),
          });
          seededCosts += res.seededCosts || 0;
          insertedLedger += res.insertedLedger || 0;
          updatedLedger += res.updatedLedger || 0;
        }
        metricsCache = { accountId: null, fetchedAt: 0, data: null };
        sendResponse({
          ok: true,
          seededCosts,
          insertedLedger,
          updatedLedger,
          total: items.length,
          elapsedMs: Date.now() - t0,
        });
        return;
      }

      if (msg.type === "INGEST_TEXT_REPORT") {
        const res = await ingestParsedReport({
          accountId: msg.accountId,
          fileName: msg.fileName,
          text: msg.text,
          forcedType: msg.forcedType,
        });
        sendResponse(res);
        return;
      }

      if (msg.type === "AUTO_CAPTURE_TEXT") {
        const resolved = await resolveSafeAccountForAutoCapture(msg.sellerId || null);
        if (!resolved.ok) {
          notifyAutoSync({ ok: false, fileName: msg.fileName, error: resolved.error });
          sendResponse(resolved);
          return;
        }
        const ing = await ingestParsedReport({
          accountId: resolved.accountId,
          fileName: msg.fileName,
          text: msg.text,
        });
        notifyAutoSync({ ...ing, fileName: msg.fileName, accountName: resolved.accountName });
        sendResponse(ing);
        return;
      }

      if (msg.type === "GET_SKU_METRICS") {
        const cfg = await getConfig();
        const accountId = msg.accountId || cfg.selectedAccountId;
        if (!accountId || !cfg.extToken || !cfg.portalUrl) {
          sendResponse({ ok: false, error: "Not configured" });
          return;
        }

        const verifyData = await apiFetch("/api/amazon/extension/verify");
        const acc = (verifyData.accounts || []).find((a) => a.id === accountId);
        if (!acc) {
          sendResponse({ ok: false, error: "Account not found" });
          return;
        }
        if (msg.sellerId && acc.sellerId && msg.sellerId.toUpperCase() !== acc.sellerId.toUpperCase()) {
          sendResponse({
            ok: false,
            mismatch: true,
            error: `Seller ID mismatch (${msg.sellerId} vs ${acc.sellerId})`,
          });
          return;
        }

        const now = Date.now();
        if (
          !msg.forceRefresh &&
          metricsCache.accountId === accountId &&
          metricsCache.data &&
          now - metricsCache.fetchedAt < 60000
        ) {
          sendResponse({ ok: true, data: metricsCache.data });
          return;
        }

        const data = await apiFetch(
          `/api/amazon/extension/sku-metrics?accountId=${encodeURIComponent(accountId)}&month=${encodeURIComponent(msg.month || "all")}`
        );
        metricsCache = { accountId, fetchedAt: now, data };
        sendResponse({ ok: true, data });
        return;
      }

      if (msg.type === "GET_ADS_METRICS") {
        const cfg = await getConfig();
        const accountId = msg.accountId || cfg.selectedAccountId;
        if (!accountId || !cfg.extToken || !cfg.portalUrl) {
          sendResponse({ ok: false, error: "Not configured" });
          return;
        }
        const now = Date.now();
        if (
          !msg.forceRefresh &&
          adsCache.accountId === accountId &&
          adsCache.data &&
          now - adsCache.fetchedAt < 60000
        ) {
          sendResponse({ ok: true, data: adsCache.data });
          return;
        }
        const data = await apiFetch(
          `/api/amazon/extension/ads-metrics?accountId=${encodeURIComponent(accountId)}&month=${encodeURIComponent(msg.month || "all")}`
        );
        adsCache = { accountId, fetchedAt: now, data };
        sendResponse({ ok: true, data });
        return;
      }

      if (msg.type === "CLEAR_CACHE") {
        metricsCache = { accountId: null, fetchedAt: 0, data: null };
        adsCache = { accountId: null, fetchedAt: 0, data: null };
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true;
});
