importScripts("shared/amz-parser.js");

const CHUNK_SIZE = 350;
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

async function apiFetch(path, options = {}) {
  const cfg = await getConfig();
  const base = cleanUrl(cfg.portalUrl);
  if (!base) throw new Error("Portal URL is not configured");
  if (!cfg.extToken) throw new Error("Extension Token is not configured");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.extToken}`,
    ...(options.headers || {}),
  };

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected response (${res.status}): ${text.slice(0, 140)}`);
  }
  if (!res.ok) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  return json;
}

async function ingestParsedReport({ accountId, fileName, text, forcedType, onProgress }) {
  const parsed = self.NextonAmzParser.parseAmazonReportText(text, fileName, forcedType);
  if (!parsed || parsed.rowCount === 0) {
    return { ok: true, rowCount: 0, inserted: 0, updated: 0, skipped: 0, uploadType: parsed?.uploadType || "unknown" };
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
  let duplicate = false;

  for (let c = 0; c < totalChunks; c++) {
    const slice = items.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
    if (onProgress) onProgress(c + 1, totalChunks, parsed.uploadType);

    const res = await apiFetch("/api/amazon/uploads/ingest", {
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

    if (res.duplicate) {
      duplicate = true;
      break;
    }
    totalInserted += res.inserted || 0;
    totalUpdated += res.updated || 0;
    totalSkipped += res.skipped || 0;
  }

  metricsCache = { accountId: null, fetchedAt: 0, data: null };
  return {
    ok: true,
    duplicate,
    uploadType: parsed.uploadType,
    rowCount: parsed.rowCount,
    inserted: totalInserted,
    updated: totalUpdated,
    skipped: totalSkipped,
  };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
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
        const items = Array.isArray(msg.items) ? msg.items : [];
        const totalChunks = Math.max(1, Math.ceil(items.length / 300));
        let seededCosts = 0;
        let insertedLedger = 0;
        let updatedLedger = 0;

        for (let c = 0; c < totalChunks; c++) {
          const slice = items.slice(c * 300, (c + 1) * 300);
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
        sendResponse({ ok: true, seededCosts, insertedLedger, updatedLedger, total: items.length });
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

        // Verify Seller ID safety lock before returning metrics to Seller Central overlay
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

        const data = await apiFetch(`/api/amazon/extension/sku-metrics?accountId=${encodeURIComponent(accountId)}&month=${encodeURIComponent(msg.month || "all")}`);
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
