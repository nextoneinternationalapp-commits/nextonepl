const $ = (id) => document.getElementById(id);

let accounts = [];
let detectedContext = null;
let cachedMetrics = [];
let scannedLinks = [];

function log(msg) {
  const box = $("logBox");
  const ts = new Date().toLocaleTimeString("en-IN", { hour12: false });
  box.textContent = `[${ts}] ${msg}\n` + box.textContent;
}

function setProgress(pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  $("progressBar").style.width = `${clamped}%`;
  $("syncPercent").textContent = `${clamped}%`;
}

function sendBg(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (res) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(res || { ok: false, error: "No response" });
      }
    });
  });
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

function isAmazonSellerTab(tab) {
  return Boolean(
    tab?.id &&
      tab.url &&
      (tab.url.includes("sellercentral.amazon") || tab.url.includes("advertising.amazon"))
  );
}

async function ensureContentInjected(tabId) {
  try {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ["content/overlay.css"] }).catch(() => {});
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content/seller-central.js"] });
    return true;
  } catch {
    return false;
  }
}

function sendTabRaw(tabId, payload) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, payload, (res) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, missingReceiver: true, error: chrome.runtime.lastError.message });
      } else {
        resolve(res || { ok: false, error: "No response from page" });
      }
    });
  });
}

async function sendTab(tabId, payload) {
  let res = await sendTabRaw(tabId, payload);
  if (!res.ok && res.missingReceiver) {
    const injected = await ensureContentInjected(tabId);
    if (injected) {
      res = await sendTabRaw(tabId, payload);
    }
  }
  return res;
}

function switchTabUi(tabName) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabName}`));
}

function updateLockStatus() {
  const selectedId = $("accountSelect").value;
  const acc = accounts.find((a) => a.id === selectedId);
  const detId = detectedContext?.sellerId || null;

  $("detectedSeller").textContent = detId ? detId : "Not detected on tab";
  $("detectedMeta").textContent = detectedContext
    ? `${detectedContext.storeName || "Store"} • ${detectedContext.pageType || "page"}`
    : "Open sellercentral.amazon.in tab";

  const lockPill = $("lockPill");
  const warnBox = $("lockWarning");
  const bindBtn = $("bindSellerBtn");
  warnBox.classList.add("hidden");
  bindBtn.classList.add("hidden");

  if (!acc) {
    lockPill.className = "pill pill-muted";
    lockPill.textContent = "No Store";
    return { canSync: false, reason: "Select or create an Amazon store in the portal first." };
  }

  if (detId && acc.sellerId) {
    if (detId.toUpperCase() === acc.sellerId.toUpperCase()) {
      lockPill.className = "pill pill-good";
      lockPill.textContent = "Matched & Locked";
      return { canSync: true };
    }
    lockPill.className = "pill pill-bad";
    lockPill.textContent = "Mismatch Blocked";
    warnBox.classList.remove("hidden");
    warnBox.textContent = `BLOCKED: Seller Central is logged into ${detId}, but selected store "${acc.name}" is bound to ${acc.sellerId}. Switch Amazon store or Seller Central account.`;
    return { canSync: false, reason: warnBox.textContent };
  }

  if (detId && !acc.sellerId) {
    lockPill.className = "pill pill-warn";
    lockPill.textContent = "Unbound Store";
    bindBtn.classList.remove("hidden");
    return { canSync: true };
  }

  if (!detId && acc.sellerId) {
    lockPill.className = "pill pill-warn";
    lockPill.textContent = `Bound: ${acc.sellerId}`;
    return { canSync: true };
  }

  lockPill.className = "pill pill-muted";
  lockPill.textContent = "Unbound";
  return { canSync: true };
}

async function detectActiveTab() {
  const tab = await getActiveTab();
  if (!isAmazonSellerTab(tab)) {
    detectedContext = null;
    updateLockStatus();
    return;
  }
  const res = await sendTab(tab.id, { type: "DETECT_CONTEXT" });
  if (res.ok) {
    detectedContext = res.context;
    if (detectedContext?.sellerId && accounts.length > 0) {
      const match = accounts.find(
        (a) => a.sellerId && a.sellerId.toUpperCase() === detectedContext.sellerId.toUpperCase()
      );
      if (match) {
        $("accountSelect").value = match.id;
        await chrome.storage.local.set({ selectedAccountId: match.id });
      }
    }
  } else {
    detectedContext = null;
    log(`Tab detection note: ${res.error}`);
  }
  updateLockStatus();
}

async function verifyConnection() {
  const portalUrl = $("portalUrl").value.trim().replace(/\/+$/, "");
  const extToken = $("extToken").value.trim();
  await chrome.storage.local.set({ portalUrl, extToken });

  const pill = $("connPill");
  pill.className = "pill pill-warn";
  pill.textContent = "Checking...";

  const res = await sendBg({ type: "VERIFY_CONNECTION" });
  if (!res.ok) {
    pill.className = "pill pill-bad";
    pill.textContent = "Error";
    log(`Connection failed: ${res.error}`);
    return false;
  }

  accounts = res.data.accounts || [];
  const sel = $("accountSelect");
  const prev = await chrome.storage.local.get({ selectedAccountId: "" });
  sel.innerHTML = "";
  for (const a of accounts) {
    const opt = document.createElement("option");
    opt.value = a.id;
    opt.textContent = `${a.name}${a.sellerId ? ` (${a.sellerId})` : " (Unbound)"}`;
    sel.appendChild(opt);
  }
  if (prev.selectedAccountId && accounts.some((a) => a.id === prev.selectedAccountId)) {
    sel.value = prev.selectedAccountId;
  } else if (accounts[0]) {
    sel.value = accounts[0].id;
    await chrome.storage.local.set({ selectedAccountId: accounts[0].id });
  }

  pill.className = "pill pill-good";
  pill.textContent = `Connected (${accounts.length})`;
  log(`Connected to ${portalUrl}. Found ${accounts.length} Amazon store(s).`);
  await detectActiveTab();
  return true;
}

function renderSkuList(query = "") {
  const box = $("skuList");
  const emptyHint = $("emptySyncHint");
  if (cachedMetrics.length === 0) {
    emptyHint.classList.remove("hidden");
    box.innerHTML = "";
    return;
  }
  emptyHint.classList.add("hidden");

  const q = query.toLowerCase().trim();
  const filtered = cachedMetrics.filter(
    (m) =>
      !q ||
      (m.sku || "").toLowerCase().includes(q) ||
      (m.asin || "").toLowerCase().includes(q) ||
      (m.productName || "").toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    box.innerHTML = `<div class="muted">No matching SKUs found for "${query}".</div>`;
    return;
  }
  box.innerHTML = filtered
    .slice(0, 60)
    .map((m) => {
      const pnlStr =
        m.netPnlPerUnit !== null
          ? `<span class="${m.netPnlPerUnit >= 0 ? "pos" : "neg"}">${m.netPnlPerUnit >= 0 ? "+" : "-"}₹${Math.abs(Math.round(m.netPnlPerUnit))}/u (${m.marginPct}%)</span>`
          : `<span class="pill pill-warn">Missing Cost</span>`;
      const beStr = m.breakEvenPrice !== null ? `BE ₹${m.breakEvenPrice}` : "BE -";
      return `
        <div class="sku-row">
          <div class="sku-row-top">
            <span>${m.sku}</span>
            ${pnlStr}
          </div>
          <div class="sku-row-sub">
            <span>${m.asin || "-"} • ${m.fulfilmentType}</span>
            <span>${beStr} • Ret ${m.returnRatePct}%</span>
          </div>
        </div>
      `;
    })
    .join("");
}

async function loadMetrics() {
  const accountId = $("accountSelect").value;
  if (!accountId) return;
  const res = await sendBg({
    type: "GET_SKU_METRICS",
    accountId,
    sellerId: detectedContext?.sellerId || null,
    forceRefresh: true,
  });
  if (!res.ok) {
    log(`Could not load metrics: ${res.error}`);
    return;
  }
  cachedMetrics = res.data.metrics || [];
  const s = res.data.summary || {};
  const mini = $("summaryMini");
  mini.classList.remove("hidden");
  mini.innerHTML = `
    <div>Net Sales: <b>₹${Math.round(s.netSales || 0).toLocaleString("en-IN")}</b></div>
    <div>Net P&amp;L: <b class="${(s.netPnl || 0) >= 0 ? "pos" : "neg"}">₹${Math.round(s.netPnl || 0).toLocaleString("en-IN")}</b></div>
    <div>Unmapped: <b>${s.unmappedCount || 0}</b></div>
    <div>Stuck Orders: <b>${s.stuckCount || 0}</b></div>
  `;
  renderSkuList($("skuSearch").value);
}

async function fetchAndIngestOneLink(tabId, link, accountId) {
  const fetched = await sendTab(tabId, { type: "FETCH_PAGE_URL", url: link.url });
  if (!fetched.ok) {
    log(`Fetch failed (${link.label}): ${fetched.error}`);
    return false;
  }
  const ing = await sendBg({
    type: "INGEST_TEXT_REPORT",
    accountId,
    fileName: fetched.fileName,
    text: fetched.text,
  });
  if (!ing.ok) {
    log(`Ingest error (${fetched.fileName}): ${ing.error}`);
    return false;
  }
  const sec = ((ing.elapsedMs || 0) / 1000).toFixed(1);
  if (ing.duplicate) {
    log(`Skipped duplicate: ${fetched.fileName}`);
  } else {
    log(`Synced ${fetched.fileName} (${ing.uploadType}, ${ing.rowCount} rows) in ${sec}s → +${ing.inserted} ins / ${ing.updated} upd`);
  }
  return true;
}

// Event Listeners
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTabUi(btn.dataset.tab));
});

$("goToSyncTabBtn").addEventListener("click", () => switchTabUi("sync"));

document.querySelectorAll(".btn-quick").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const url = btn.dataset.nav;
    const tab = await getActiveTab();
    if (isAmazonSellerTab(tab)) {
      await chrome.tabs.update(tab.id, { url });
      log(`Navigating Seller Central tab to ${btn.textContent}...`);
    } else {
      await chrome.tabs.create({ url });
    }
  });
});

$("openPortalBtn").addEventListener("click", () => {
  const base = $("portalUrl").value.trim().replace(/\/+$/, "");
  if (base) chrome.tabs.create({ url: `${base}/amazon/dashboard` });
});

$("connectBtn").addEventListener("click", verifyConnection);
$("refreshCtxBtn").addEventListener("click", detectActiveTab);

$("accountSelect").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ selectedAccountId: e.target.value });
  updateLockStatus();
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
});

$("bindSellerBtn").addEventListener("click", async () => {
  const accountId = $("accountSelect").value;
  const sellerId = detectedContext?.sellerId;
  if (!accountId || !sellerId) return;
  const res = await sendBg({ type: "BIND_SELLER_ID", accountId, sellerId });
  if (!res.ok) {
    log(`Bind failed: ${res.error}`);
    return;
  }
  log(`Bound Seller ID ${sellerId} to store!`);
  await verifyConnection();
});

$("syncInventoryBtn").addEventListener("click", async () => {
  const lock = updateLockStatus();
  if (!lock.canSync) return log(lock.reason);

  const tab = await getActiveTab();
  if (!isAmazonSellerTab(tab)) {
    return log("Open sellercentral.amazon.in first (click 'Manage Inventory' button above).");
  }

  $("syncInventoryBtn").disabled = true;
  setProgress(15);
  log("Scanning all Manage Inventory pages...");
  try {
    const scraped = await sendTab(tab.id, { type: "SCRAPE_INVENTORY_ALL_PAGES" });
    if (!scraped.ok) {
      setProgress(0);
      return log(`Scrape error: ${scraped.error}`);
    }
    if (!scraped.items?.length) {
      setProgress(0);
      return log("No inventory rows found on this page. Click 'Manage Inventory' above first, wait for products to appear, then click Sync.");
    }

    setProgress(55);
    log(`Captured ${scraped.items.length} unique SKUs across ${scraped.pagesVisited} page(s). Syncing...`);
    const res = await sendBg({
      type: "SYNC_CATALOG",
      accountId: $("accountSelect").value,
      items: scraped.items,
    });
    if (!res.ok) {
      setProgress(0);
      return log(`Sync failed: ${res.error}`);
    }
    setProgress(100);
    const sec = ((res.elapsedMs || 0) / 1000).toFixed(1);
    log(`Done in ${sec}s! ${res.total} SKUs verified: +${res.seededCosts} new Cost Sheet SKUs, ${res.updatedLedger} ledger upd, ${res.insertedLedger} ins.`);
    await loadMetrics();
    sendTab(tab.id, { type: "REFRESH_OVERLAY" });
  } finally {
    $("syncInventoryBtn").disabled = false;
  }
});

$("scanLinksBtn").addEventListener("click", async () => {
  const tab = await getActiveTab();
  if (!isAmazonSellerTab(tab)) {
    return log("Open sellercentral.amazon.in → Payments / Reports first.");
  }
  const res = await sendTab(tab.id, { type: "SCAN_REPORT_LINKS" });
  const box = $("reportLinksBox");
  const fetchAllBtn = $("fetchAllLinksBtn");
  scannedLinks = res.links || [];

  if (!res.ok || !scannedLinks.length) {
    box.classList.add("hidden");
    fetchAllBtn.classList.add("hidden");
    return log("No Flat-File report download links detected on this page. Click 'All Statements (V2)' or 'All Orders Reports' above.");
  }

  fetchAllBtn.classList.remove("hidden");
  fetchAllBtn.textContent = `Fetch & Sync ALL (${scannedLinks.length}) Detected Reports`;
  box.classList.remove("hidden");
  box.innerHTML = "";

  for (const link of scannedLinks) {
    const row = document.createElement("div");
    row.className = "link-item";
    const span = document.createElement("span");
    span.textContent = link.label;
    span.title = link.url;
    const btn = document.createElement("button");
    btn.className = "btn-primary";
    btn.textContent = "Fetch & Sync";
    btn.addEventListener("click", async () => {
      const lock = updateLockStatus();
      if (!lock.canSync) return log(lock.reason);
      btn.disabled = true;
      btn.textContent = "Syncing...";
      setProgress(35);
      const ok = await fetchAndIngestOneLink(tab.id, link, $("accountSelect").value);
      setProgress(ok ? 100 : 0);
      btn.textContent = ok ? "Done" : "Retry";
      if (!ok) btn.disabled = false;
      await loadMetrics();
      sendTab(tab.id, { type: "REFRESH_OVERLAY" });
    });
    row.appendChild(span);
    row.appendChild(btn);
    box.appendChild(row);
  }
  log(`Detected ${scannedLinks.length} Flat-File report link(s) on page.`);
});

$("fetchAllLinksBtn").addEventListener("click", async () => {
  const lock = updateLockStatus();
  if (!lock.canSync) return log(lock.reason);
  const tab = await getActiveTab();
  if (!tab?.id || !scannedLinks.length) return;

  const accountId = $("accountSelect").value;
  $("fetchAllLinksBtn").disabled = true;
  let success = 0;
  try {
    for (let i = 0; i < scannedLinks.length; i++) {
      setProgress(((i + 0.2) / scannedLinks.length) * 100);
      const ok = await fetchAndIngestOneLink(tab.id, scannedLinks[i], accountId);
      if (ok) success++;
      setProgress(((i + 1) / scannedLinks.length) * 100);
    }
    log(`Batch complete: ${success}/${scannedLinks.length} report(s) synced cleanly.`);
    await loadMetrics();
    sendTab(tab.id, { type: "REFRESH_OVERLAY" });
  } finally {
    $("fetchAllLinksBtn").disabled = false;
  }
});

$("fileInput").addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  const lock = updateLockStatus();
  if (!lock.canSync) return log(lock.reason);

  const accountId = $("accountSelect").value;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    setProgress(((i + 0.25) / files.length) * 100);
    const text = await file.text();
    const res = await sendBg({
      type: "INGEST_TEXT_REPORT",
      accountId,
      fileName: file.name,
      text,
    });
    const sec = ((res.elapsedMs || 0) / 1000).toFixed(1);
    if (!res.ok) log(`Error (${file.name}): ${res.error}`);
    else if (res.duplicate) log(`Skipped duplicate: ${file.name}`);
    else log(`Synced ${file.name} (${res.uploadType}, ${res.rowCount} rows) in ${sec}s → +${res.inserted} ins, ${res.updated} upd, ${res.skipped} skip.`);
    setProgress(((i + 1) / files.length) * 100);
  }
  await loadMetrics();
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
  e.target.value = "";
});

$("overlayToggle").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ overlayEnabled: e.target.checked });
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
});

$("refreshMetricsBtn").addEventListener("click", loadMetrics);
$("skuSearch").addEventListener("input", (e) => renderSkuList(e.target.value));

// Auto-update when user switches tabs or finishes navigating Seller Central
if (chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(() => {
    detectActiveTab();
  });
}
if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" && tab?.active) {
      detectActiveTab();
    }
  });
}

(async () => {
  const cfg = await chrome.storage.local.get({
    portalUrl: "http://localhost:3000",
    extToken: "",
    overlayEnabled: true,
  });
  $("portalUrl").value = cfg.portalUrl;
  $("extToken").value = cfg.extToken;
  $("overlayToggle").checked = cfg.overlayEnabled !== false;
  if (cfg.extToken) {
    await verifyConnection();
    await loadMetrics();
  } else {
    await detectActiveTab();
  }
})();
