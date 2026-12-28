const $ = (id) => document.getElementById(id);

let accounts = [];
let detectedContext = null;
let cachedMetrics = [];
let cachedAds = { skuAds: [], campaignAds: [], summary: {} };
let profitFilter = "all";
let adsMode = "sku";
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

  $("detectedSeller").textContent = detId ? detId : "Not detected on current tab";
  $("detectedMeta").textContent = detectedContext
    ? `${detectedContext.storeName || "Seller Central"} • ${detectedContext.pageType || "page"}`
    : "Open sellercentral.amazon.in tab once";

  if (acc) {
    $("headerStoreSub").textContent = `${acc.name}${acc.sellerId ? ` (${acc.sellerId})` : ""}`;
  } else {
    $("headerStoreSub").textContent = "Go to Connect tab";
  }

  const lockPill = $("lockPill");
  const warnBox = $("lockWarning");
  const syncLockBanner = $("syncLockBanner");
  const bindBtn = $("bindSellerBtn");
  warnBox.classList.add("hidden");
  syncLockBanner.classList.add("hidden");
  bindBtn.classList.add("hidden");

  if (!acc) {
    lockPill.className = "pill pill-muted";
    lockPill.textContent = "No Store";
    return { canSync: false, reason: "Configure Portal URL & Key in the Connect tab first." };
  }

  if (detId && acc.sellerId) {
    if (detId.toUpperCase() === acc.sellerId.toUpperCase()) {
      lockPill.className = "pill pill-good";
      lockPill.textContent = "Matched & Locked";
      return { canSync: true };
    }
    lockPill.className = "pill pill-bad";
    lockPill.textContent = "Mismatch Blocked";
    const msg = `BLOCKED: Seller Central is ${detId}, but store "${acc.name}" is bound to ${acc.sellerId}. Switch store in Connect tab.`;
    warnBox.classList.remove("hidden");
    warnBox.textContent = msg;
    syncLockBanner.classList.remove("hidden");
    syncLockBanner.textContent = msg;
    return { canSync: false, reason: msg };
  }

  if (detId && !acc.sellerId) {
    lockPill.className = "pill pill-warn";
    lockPill.textContent = "Unbound Store";
    bindBtn.classList.remove("hidden");
    return { canSync: true };
  }

  if (!detId && acc.sellerId) {
    lockPill.className = "pill pill-good";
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
    const saved = await chrome.storage.local.get({ lastSellerContext: null });
    detectedContext = saved.lastSellerContext || null;
    updateLockStatus();
    return;
  }
  const res = await sendTab(tab.id, { type: "DETECT_CONTEXT" });
  if (res.ok && res.context) {
    detectedContext = res.context;
    await chrome.storage.local.set({ lastSellerContext: res.context });
    if (detectedContext?.sellerId && accounts.length > 0) {
      const match = accounts.find(
        (a) => a.sellerId && a.sellerId.toUpperCase() === detectedContext.sellerId.toUpperCase()
      );
      if (match) {
        $("accountSelect").value = match.id;
        await chrome.storage.local.set({ selectedAccountId: match.id });
      }
    }
  }
  updateLockStatus();
}

async function verifyConnection() {
  const portalUrl = $("portalUrl").value.trim().replace(/\/+$/, "");
  const extToken = $("extToken").value.trim();
  await chrome.storage.local.set({ portalUrl, extToken });

  const pill = $("connPill");
  const tabPill = $("connectTabPill");
  pill.className = "pill pill-warn";
  pill.textContent = "...";
  tabPill.className = "pill pill-warn";
  tabPill.textContent = "Checking...";

  const res = await sendBg({ type: "VERIFY_CONNECTION" });
  if (!res.ok) {
    pill.className = "pill pill-bad";
    pill.textContent = "Offline";
    tabPill.className = "pill pill-bad";
    tabPill.textContent = "Error";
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
  pill.textContent = "Connected";
  tabPill.className = "pill pill-good";
  tabPill.textContent = `Connected (${accounts.length})`;
  log(`Connected to ${portalUrl} (${accounts.length} store).`);
  await detectActiveTab();
  return true;
}

const fmt = (n) => `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n || 0)).toLocaleString("en-IN")}`;

function renderChecklist(checklist) {
  if (!checklist) return;
  const labels = {
    catalog: "Catalog",
    settlement: "Settlement V2",
    orders: "Orders",
    returns: "Returns",
    ads: "Ads",
  };
  document.querySelectorAll("#syncChecklistRow .chk-pill").forEach((el) => {
    const key = el.dataset.chk;
    const ok = Boolean(checklist[key]);
    el.classList.toggle("ok", ok);
    el.textContent = `${ok ? "✓" : "○"} ${labels[key] || key}`;
  });
}

function renderSkuList() {
  const box = $("skuList");
  const emptyHint = $("emptySyncHint");
  const query = ($("skuSearch").value || "").toLowerCase().trim();

  if (cachedMetrics.length === 0) {
    emptyHint.classList.remove("hidden");
    box.innerHTML = "";
    return;
  }
  emptyHint.classList.add("hidden");

  const filtered = cachedMetrics.filter((m) => {
    if (profitFilter !== "all" && m.status !== profitFilter) return false;
    if (!query) return true;
    return (
      (m.sku || "").toLowerCase().includes(query) ||
      (m.asin || "").toLowerCase().includes(query) ||
      (m.productName || "").toLowerCase().includes(query)
    );
  });

  if (filtered.length === 0) {
    box.innerHTML = `<div class="muted">No SKUs match this filter.</div>`;
    return;
  }

  const base = $("portalUrl").value.trim().replace(/\/+$/, "");

  box.innerHTML = filtered
    .slice(0, 80)
    .map((m) => {
      const pnlBadge =
        m.netPnl !== null
          ? `<span class="${m.netPnl >= 0 ? "pos" : "neg"}">${m.netPnl >= 0 ? "+" : ""}${fmt(m.netPnl)} (${m.marginPct}%)</span>`
          : `<span class="pill pill-warn">Missing Cost</span>`;
      const beStr = m.breakEvenPrice !== null ? `BE ₹${m.breakEvenPrice}` : "BE -";
      const costAction = !m.hasCost && base
        ? `<a href="${base}/amazon/cost-sheet" target="_blank" style="color:#b45309;font-weight:700">Add Cost ↗</a>`
        : `<span>COGS ${m.cogs !== null ? fmt(m.cogs) : "-"}</span>`;

      return `
        <div class="sku-row">
          <div class="sku-row-top">
            <span>${m.sku}</span>
            ${pnlBadge}
          </div>
          <div class="sku-row-sub">
            <span>${m.asin || "-"} • ${m.fulfilmentType} • Sold ${m.unitsSold} / Ret ${m.unitsReturned}</span>
            <span>${beStr}</span>
          </div>
          <div class="sku-metrics-line">
            <span>Sales ${fmt(m.netSales)}</span>
            <span>Fees ${fmt(m.feesTotal)}</span>
            <span>Ads ${fmt(m.adsCost)}</span>
            ${costAction}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAdsList() {
  const box = $("adsList");
  const query = ($("adsSearch").value || "").toLowerCase().trim();
  const list = adsMode === "sku" ? cachedAds.skuAds || [] : cachedAds.campaignAds || [];
  const filtered = list.filter((x) => {
    const label = adsMode === "sku" ? x.sku : x.campaignName;
    return !query || (label || "").toLowerCase().includes(query);
  });

  if (filtered.length === 0) {
    box.innerHTML = `<div class="muted">No Ads data synced yet. Open Amazon Ads Console → Export Sponsored Products Advertised Product CSV (Auto-Capture picks it up!).</div>`;
    return;
  }

  box.innerHTML = filtered
    .slice(0, 80)
    .map((x) => {
      const title = adsMode === "sku" ? x.sku : x.campaignName;
      const acosStr = x.acos !== null ? `${x.acos}% ACOS` : "No sales";
      const vCls = x.verdict === "scale" ? "pill-good" : x.verdict === "stop" ? "pill-bad" : x.verdict === "optimize" ? "pill-warn" : "pill-muted";
      return `
        <div class="sku-row">
          <div class="sku-row-top">
            <span>${title}</span>
            <span class="pill ${vCls}">${x.verdictLabel || x.verdict || "Monitor"}</span>
          </div>
          <div class="sku-row-sub">
            <span class="neg">Spend ${fmt(x.adSpend)}</span>
            <span>Sales ${fmt(x.adSales)} • ${acosStr}</span>
          </div>
          <div class="sku-metrics-line">
            <span class="pos">${Number(x.roas || 0).toFixed(2)}x ROAS</span>
            <span>${x.tacos !== undefined ? `${x.tacos}% TACOS` : ""}</span>
            <span>${x.orders} ord / ${x.clicks} clk</span>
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
    log(`Metrics note: ${res.error}`);
    return;
  }
  cachedMetrics = res.data.metrics || [];
  renderChecklist(res.data.syncChecklist);

  const ps = res.data.profitStatus;
  const tp = $("profitTruthPill");
  if (ps) {
    tp.classList.remove("hidden", "verified", "partial", "pending");
    tp.classList.add(ps.level || "pending");
    tp.textContent = `Truth Status: ${ps.label}`;
  } else {
    tp.classList.add("hidden");
  }

  const counts = res.data.counts || {};
  $("cntProfit").textContent = counts.profitableCount ?? 0;
  $("cntLoss").textContent = counts.lossCount ?? 0;
  $("cntNoCost").textContent = counts.missingCostCount ?? 0;

  const s = res.data.summary || {};
  const mini = $("summaryMini");
  mini.classList.remove("hidden");
  mini.innerHTML = `
    <div>Net Sales: <b>${fmt(s.netSales)}</b></div>
    <div>Net P&amp;L: <b class="${(s.netPnl || 0) >= 0 ? "pos" : "neg"}">${fmt(s.netPnl)}</b></div>
    <div>Settlement: <b>${fmt(s.settlement)}</b></div>
    <div>Unmapped: <b>${s.unmappedCount || 0}</b></div>
  `;
  renderSkuList();
}

async function loadAdsMetrics() {
  const accountId = $("accountSelect").value;
  if (!accountId) return;
  const res = await sendBg({
    type: "GET_ADS_METRICS",
    accountId,
    forceRefresh: true,
  });
  if (!res.ok) return;
  cachedAds = res.data || { skuAds: [], campaignAds: [], summary: {} };
  const s = cachedAds.summary || {};
  $("adsSpendVal").textContent = fmt(s.totalSpend || 0);
  $("adsSalesVal").textContent = fmt(s.totalSales || 0);
  $("adsAcosVal").textContent = `${Number(s.acos || 0).toFixed(1)}% / ${Number(s.tacos || 0).toFixed(1)}%`;
  $("adsRoasVal").textContent = `${Number(s.roas || 0).toFixed(2)}x`;
  renderAdsList();
}

async function fetchAndIngestOneLink(tabId, link, accountId) {
  const fetched = await sendTab(tabId, { type: "FETCH_PAGE_URL", url: link.url });
  if (!fetched.ok) {
    log(`Skipped (${link.label}): ${fetched.error}`);
    return false;
  }
  const ing = await sendBg({
    type: "INGEST_TEXT_REPORT",
    accountId,
    fileName: fetched.fileName,
    text: fetched.text,
  });
  if (!ing.ok) {
    log(`Error (${fetched.fileName}): ${ing.error}`);
    return false;
  }
  const sec = ((ing.elapsedMs || 0) / 1000).toFixed(1);
  if (ing.duplicate) log(`Skipped duplicate: ${fetched.fileName}`);
  else log(`Synced ${fetched.fileName} (${ing.uploadType}, ${ing.rowCount} rows) in ${sec}s → +${ing.inserted} ins / ${ing.updated} upd`);
  return true;
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTabUi(btn.dataset.tab));
});
$("goToSyncTabBtn").addEventListener("click", () => switchTabUi("sync"));

document.querySelectorAll(".filter-bar .chip[data-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-bar .chip[data-filter]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    profitFilter = btn.dataset.filter;
    renderSkuList();
  });
});

document.querySelectorAll(".ads-mode[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".ads-mode[data-mode]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    adsMode = btn.dataset.mode;
    renderAdsList();
  });
});

document.querySelectorAll(".btn-quick[data-nav]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const url = btn.dataset.nav;
    const tab = await getActiveTab();
    if (isAmazonSellerTab(tab)) {
      await chrome.tabs.update(tab.id, { url });
      log(`Opening ${btn.textContent} in active Amazon tab...`);
    } else {
      await chrome.tabs.create({ url });
    }
  });
});

$("openPortalBtn").addEventListener("click", () => {
  const base = $("portalUrl").value.trim().replace(/\/+$/, "");
  if (base) chrome.tabs.create({ url: `${base}/amazon/dashboard` });
});
$("openPortalAdsBtn").addEventListener("click", () => {
  const base = $("portalUrl").value.trim().replace(/\/+$/, "");
  if (base) chrome.tabs.create({ url: `${base}/amazon/ads` });
});

$("connectBtn").addEventListener("click", async () => {
  const ok = await verifyConnection();
  if (ok) {
    await Promise.all([loadMetrics(), loadAdsMetrics()]);
  }
});
$("refreshCtxBtn").addEventListener("click", detectActiveTab);

$("accountSelect").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ selectedAccountId: e.target.value });
  updateLockStatus();
  await Promise.all([loadMetrics(), loadAdsMetrics()]);
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
});

$("bindSellerBtn").addEventListener("click", async () => {
  const accountId = $("accountSelect").value;
  const sellerId = detectedContext?.sellerId;
  if (!accountId || !sellerId) return;
  const res = await sendBg({ type: "BIND_SELLER_ID", accountId, sellerId });
  if (!res.ok) return log(`Bind failed: ${res.error}`);
  log(`Bound Seller ID ${sellerId} to store!`);
  await verifyConnection();
});

$("syncInventoryBtn").addEventListener("click", async () => {
  const lock = updateLockStatus();
  if (!lock.canSync) return log(lock.reason);

  const tab = await getActiveTab();
  if (!isAmazonSellerTab(tab)) {
    return log("Open sellercentral.amazon.in → Manage Inventory first.");
  }

  $("syncInventoryBtn").disabled = true;
  setProgress(15);
  log("Scanning all Manage Inventory pages (with ASINs)...");
  try {
    const scraped = await sendTab(tab.id, { type: "SCRAPE_INVENTORY_ALL_PAGES" });
    if (!scraped.ok) {
      setProgress(0);
      return log(`Scrape error: ${scraped.error}`);
    }
    if (!scraped.items?.length) {
      setProgress(0);
      return log("No inventory rows found. Click 'Manage Inventory' above first.");
    }

    setProgress(55);
    const asinCount = scraped.items.filter((i) => i.asin).length;
    log(`Captured ${scraped.items.length} SKUs (${asinCount} with ASIN) across ${scraped.pagesVisited} page(s)...`);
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
    log(`Done in ${sec}s! ${res.total} SKUs verified (+${res.seededCosts} new Cost Sheet SKUs).`);
    await loadMetrics();
    sendTab(tab.id, { type: "REFRESH_OVERLAY" });
  } finally {
    $("syncInventoryBtn").disabled = false;
  }
});

$("scanLinksBtn").addEventListener("click", async () => {
  const tab = await getActiveTab();
  if (!isAmazonSellerTab(tab)) {
    return log("Open sellercentral.amazon.in → All Statements (V2) or Reports first.");
  }
  const res = await sendTab(tab.id, { type: "SCAN_REPORT_LINKS" });
  const box = $("reportLinksBox");
  const fetchAllBtn = $("fetchAllLinksBtn");
  scannedLinks = res.links || [];

  if (!res.ok || !scannedLinks.length) {
    box.classList.add("hidden");
    fetchAllBtn.classList.add("hidden");
    return log("No Flat-File download links found on this page. Tip: with Auto-Capture ON, just click Amazon's Download button directly!");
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
      await Promise.all([loadMetrics(), loadAdsMetrics()]);
      sendTab(tab.id, { type: "REFRESH_OVERLAY" });
    });
    row.appendChild(span);
    row.appendChild(btn);
    box.appendChild(row);
  }
  log(`Detected ${scannedLinks.length} real Flat-File link(s) on page.`);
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
    await Promise.all([loadMetrics(), loadAdsMetrics()]);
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
  await Promise.all([loadMetrics(), loadAdsMetrics()]);
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
  e.target.value = "";
});

$("autoInterceptToggle").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ autoInterceptDownloads: e.target.checked });
  log(e.target.checked ? "Auto-Capture ON: Amazon report downloads will auto-sync." : "Auto-Capture paused.");
});

$("overlayToggle").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ overlayEnabled: e.target.checked });
  const tab = await getActiveTab();
  if (isAmazonSellerTab(tab)) sendTab(tab.id, { type: "REFRESH_OVERLAY" });
});

$("refreshMetricsBtn").addEventListener("click", loadMetrics);
$("refreshAdsBtn").addEventListener("click", loadAdsMetrics);
$("skuSearch").addEventListener("input", renderSkuList);
$("adsSearch").addEventListener("input", renderAdsList);

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "AUTO_SYNC_EVENT" && msg.payload) {
    const p = msg.payload;
    setProgress(p.ok ? 100 : 0);
    if (!p.ok) log(`Auto-capture skipped (${p.fileName}): ${p.error}`);
    else if (p.duplicate) log(`Auto-capture skipped duplicate: ${p.fileName}`);
    else {
      const sec = ((p.elapsedMs || 0) / 1000).toFixed(1);
      log(`AUTO-SYNCED ${p.fileName} (${p.uploadType}, ${p.rowCount} rows) in ${sec}s → +${p.inserted} ins!`);
      loadMetrics();
      loadAdsMetrics();
    }
  }
});

if (chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(() => detectActiveTab());
}
if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.status === "complete" && tab?.active) detectActiveTab();
  });
}

(async () => {
  const cfg = await chrome.storage.local.get({
    portalUrl: "http://localhost:3000",
    extToken: "",
    overlayEnabled: true,
    autoInterceptDownloads: true,
  });
  $("portalUrl").value = cfg.portalUrl;
  $("extToken").value = cfg.extToken;
  $("overlayToggle").checked = cfg.overlayEnabled !== false;
  $("autoInterceptToggle").checked = cfg.autoInterceptDownloads !== false;

  if (cfg.extToken) {
    await verifyConnection();
    await Promise.all([loadMetrics(), loadAdsMetrics()]);
  } else {
    switchTabUi("connect");
    await detectActiveTab();
  }
})();
