if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

function cleanUrl(u) {
  return String(u || "").trim().replace(/\/+$/, "");
}

function guessReportType(fileName) {
  const f = String(fileName || "").toLowerCase();
  if (f.includes("campaign") && f.includes("order")) return "ad_orders";
  if (f.includes("pla") || f.includes("pca") || f.includes("ad_report") || f.includes("ads")) return "ads";
  if (f.includes("payment") || f.includes("settlement") || f.includes("settled")) return "payments";
  if (f.includes("order")) return "orders";
  return "unknown";
}

async function getConfig() {
  return chrome.storage.local.get({
    portalUrl: "http://localhost:3000",
    syncKey: "",
    accountInfo: null,
    autoSendReports: false,
    capturedQueue: {},
    pendingReportsLocal: [],
    liveSkuRows: [],
    liveAdsData: null,
    lastIdentityCheck: null,
    lastApiSnapshot: null,
  });
}

async function apiFetch(path, options = {}, { etag = null } = {}) {
  const cfg = await getConfig();
  const base = cleanUrl(cfg.portalUrl);
  if (!base) throw new Error("Portal URL is required");
  if (!cfg.syncKey) throw new Error("Sync Key is required");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.syncKey}`,
    ...(options.headers || {}),
  };
  if (etag) headers["If-None-Match"] = etag;

  const res = await fetch(`${base}${path}`, { ...options, headers });
  if (res.status === 304) {
    return { notModified: true, etag: res.headers.get("ETag") || etag };
  }

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected response (${res.status}): ${text.slice(0, 120)}`);
  }

  if (!res.ok) {
    const err = new Error(json.error || `HTTP ${res.status}`);
    if (json.code) err.code = json.code;
    err.status = res.status;
    throw err;
  }
  return { notModified: false, data: json, etag: res.headers.get("ETag") || null };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "GET_CONFIG") {
        sendResponse({ ok: true, config: await getConfig() });
        return;
      }

      if (msg.type === "SET_AUTO_SEND") {
        await chrome.storage.local.set({ autoSendReports: Boolean(msg.enabled) });
        sendResponse({ ok: true, autoSendReports: Boolean(msg.enabled) });
        return;
      }

      if (msg.type === "SAVE_AND_VERIFY") {
        const portalUrl = cleanUrl(msg.portalUrl);
        const syncKey = String(msg.syncKey || "").trim();
        await chrome.storage.local.set({ portalUrl, syncKey });
        const result = await apiFetch("/api/flipkart/extension/verify");
        await chrome.storage.local.set({ accountInfo: result.data });
        sendResponse({ ok: true, data: result.data });
        return;
      }

      if (msg.type === "DISCONNECT") {
        await chrome.storage.local.remove(["syncKey", "accountInfo", "lastIdentityCheck"]);
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "VERIFY_IDENTITY") {
        const result = await apiFetch("/api/flipkart/extension/verify-identity", {
          method: "POST",
          body: JSON.stringify(msg.identity || {}),
        });
        await chrome.storage.local.set({ lastIdentityCheck: result.data });
        sendResponse({ ok: true, data: result.data });
        return;
      }

      if (msg.type === "FETCH_COST_MAP") {
        const stored = await chrome.storage.local.get({ costMapCache: null });
        const cached = stored.costMapCache;
        const result = await apiFetch(
          "/api/flipkart/extension/cost-map",
          {},
          { etag: msg.force ? null : cached?.etag || null }
        );
        if (result.notModified && cached?.data) {
          sendResponse({ ok: true, data: cached.data, fromCache: true });
          return;
        }
        await chrome.storage.local.set({
          costMapCache: { etag: result.etag, data: result.data, savedAt: Date.now() },
        });
        sendResponse({ ok: true, data: result.data, fromCache: false });
        return;
      }

      if (msg.type === "FETCH_NET_EARNINGS") {
        const month = msg.month || "all";
        const cacheKey = `metrics_${month}`;
        const stored = await chrome.storage.local.get({ [cacheKey]: null });
        const cached = stored[cacheKey];
        const qs = new URLSearchParams({ month });
        const result = await apiFetch(
          `/api/flipkart/extension/net-earnings?${qs.toString()}`,
          {},
          { etag: msg.force ? null : cached?.etag || null }
        );
        if (result.notModified && cached?.data) {
          sendResponse({ ok: true, data: cached.data, fromCache: true });
          return;
        }
        await chrome.storage.local.set({
          [cacheKey]: { etag: result.etag, data: result.data, savedAt: Date.now() },
        });
        sendResponse({ ok: true, data: result.data, fromCache: false });
        return;
      }

      if (msg.type === "FETCH_SYNC_STATUS") {
        const result = await apiFetch("/api/flipkart/extension/sync-status");
        sendResponse({ ok: true, data: result.data });
        return;
      }

      if (msg.type === "SUBMIT_EARNINGS") {
        const months = Array.isArray(msg.months) ? msg.months : [];
        const result = await apiFetch("/api/flipkart/extension/earnings-submit", {
          method: "POST",
          body: JSON.stringify({ months }),
        });
        sendResponse({ ok: true, data: result.data });
        return;
      }

      if (msg.type === "SAVE_LIVE_SKUS") {
        await chrome.storage.local.set({ liveSkuRows: msg.skuRows || [] });
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "SAVE_LIVE_ADS") {
        await chrome.storage.local.set({
          liveAdsData: {
            summary: msg.summary || {},
            campaigns: msg.campaigns || [],
            capturedAt: Date.now(),
          },
        });
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "REPORT_FILE_INTERCEPTED") {
        const cfg = await getConfig();
        const uploadType = guessReportType(msg.fileName);
        const item = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fileName: msg.fileName || "flipkart-report.csv",
          mimeType: msg.mimeType || "application/octet-stream",
          contentBase64: msg.contentBase64,
          sizeBytes: msg.sizeBytes || 0,
          uploadType,
          identityStatus: cfg.lastIdentityCheck?.status || "unbound",
          capturedAt: Date.now(),
          status: "local",
        };

        if (cfg.autoSendReports && cfg.syncKey) {
          try {
            await apiFetch("/api/flipkart/extension/report-submit", {
              method: "POST",
              body: JSON.stringify({
                fileName: item.fileName,
                uploadType: item.uploadType,
                mimeType: item.mimeType,
                contentBase64: item.contentBase64,
                identityStatus: item.identityStatus,
              }),
            });
            item.status = "sent";
            delete item.contentBase64;
          } catch (e) {
            item.status = "error";
            item.error = e.message;
          }
        }

        // Deduplicate by fileName + sizeBytes so re-uploading doesn't clutter the list
        const existing = (cfg.pendingReportsLocal || []).filter(
          (r) => !(r.fileName === item.fileName && (r.sizeBytes || 0) === (item.sizeBytes || 0))
        );
        const list = [item, ...existing].slice(0, 20);
        await chrome.storage.local.set({ pendingReportsLocal: list });
        sendResponse({ ok: true, item, list });
        return;
      }

      if (msg.type === "SEND_LOCAL_REPORT") {
        const cfg = await getConfig();
        const list = cfg.pendingReportsLocal || [];
        const target = list.find((r) => r.id === msg.id);
        if (!target || !target.contentBase64) {
          sendResponse({ ok: false, error: "Local report content not available" });
          return;
        }
        const res = await apiFetch("/api/flipkart/extension/report-submit", {
          method: "POST",
          body: JSON.stringify({
            fileName: target.fileName,
            uploadType: target.uploadType,
            mimeType: target.mimeType,
            contentBase64: target.contentBase64,
            identityStatus: cfg.lastIdentityCheck?.status || "unbound",
          }),
        });
        const updated = list.map((r) =>
          r.id === msg.id ? { ...r, status: "sent", contentBase64: undefined } : r
        );
        await chrome.storage.local.set({ pendingReportsLocal: updated });
        sendResponse({ ok: true, data: res.data, list: updated });
        return;
      }

      if (msg.type === "CLEAR_LOCAL_REPORTS") {
        await chrome.storage.local.set({ pendingReportsLocal: [] });
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "API_EARNINGS_CAPTURED") {
        await chrome.storage.local.set({
          lastApiSnapshot: { url: msg.url || "", payload: msg.payload, capturedAt: Date.now() },
        });
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "QUEUE_CAPTURED_MONTH") {
        const cfg = await getConfig();
        const queue = cfg.capturedQueue || {};
        if (msg.monthData?.periodMonth) {
          queue[msg.monthData.periodMonth] = msg.monthData;
          await chrome.storage.local.set({ capturedQueue: queue });
        }
        sendResponse({ ok: true, queue });
        return;
      }

      if (msg.type === "REMOVE_QUEUED_MONTH") {
        const cfg = await getConfig();
        const queue = cfg.capturedQueue || {};
        delete queue[msg.periodMonth];
        await chrome.storage.local.set({ capturedQueue: queue });
        sendResponse({ ok: true, queue });
        return;
      }

      if (msg.type === "CLEAR_QUEUE") {
        await chrome.storage.local.set({ capturedQueue: {} });
        sendResponse({ ok: true, queue: {} });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true;
});
