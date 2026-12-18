importScripts("shared/amz-parser.js");

const CHUNK_SIZE = 500;
const PARALLEL_CONCURRENCY = 3;
let metricsCache = { accountId: null, fetchedAt: 0, data: null };

if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

async function getConfig() {
  return chrome.storage.local.get({
    portalUrl: "http://localhost:3000",
    extToken: "",
    selectedAccountId: "",
    overlayEnabled: true,
    detectedSellerId: null,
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
      error: `${fileName} is XML/HTML, not Flat File V2 / CSV / TSV. Download "Flat File V2" instead.`,
    };
  }
  if (!parsed || parsed.rowCount === 0) {
    return {
      ok: true,
      rowCount: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      uploadType: parsed?.uploadType || "unknown",
      elapsedMs: Date.now() - t0,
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

  // Chunk 0 first (checks fileHash duplicate & cleans up replaceSettlementIds)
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

  // Middle chunks (1 .. totalChunks - 2) in parallel batches for speed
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

  // Final chunk last (logs batch + updates lastSyncedAt)
  if (totalChunks > 1) {
    const lastRes = await sendChunk(totalChunks - 1);
    totalInserted += lastRes.inserted || 0;
    totalUpdated += lastRes.updated || 0;
    totalSkipped += lastRes.skipped || 0;
  }

  metricsCache = { accountId: null, fetchedAt: 0, data: null };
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

      if (msg.type === "CLEAR_CACHE") {
        metricsCache = { accountId: null, fetchedAt: 0, data: null };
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
