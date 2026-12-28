const $ = (id) => document.getElementById(id);

const state = {
  account: null,
  mode: "live", // "live" | "portal"
  metrics: null,
  costMap: { costs: {}, aliases: {}, hideCostSheet: false },
  liveSkuRows: [],
  skuFilter: "all",
  skuSort: "loss",
  skuSearch: "",
  adView: "sku",
  queue: {},
  syncedMonths: {}, // { "YYYY-MM": latest row from /sync-status }
  liveAdsData: null,
  liveAdsRows: [],
  localReports: [],
  portalDataApproved: false,
  identityBlocked: false,
};

const normSku = (v) => String(v || "").replace(/^"+|"+$/g, "").replace(/^SKU:\s*/i, "").trim().toLowerCase();
const fmt = (n) => {
  const v = Number(n) || 0;
  return `${v < 0 ? "-" : ""}₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;
};

function send(msg) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (res) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (!res?.ok) return reject(new Error(res?.error || "Request failed"));
      resolve(res);
    });
  });
}

function showView(name) {
  $("connect-view").classList.toggle("hidden", name !== "connect");
  $("main-view").classList.toggle("hidden", name !== "main");
}

function renderIdentityBanner(res) {
  const el = $("identity-banner");
  if (!res) { el.classList.add("hidden"); return; }
  el.className = `identity-banner ${res.status || "unbound"}`;
  const fresh = res.dataFreshness?.latestPortalOrderDate
    ? ` • Portal latest: ${res.dataFreshness.latestPortalOrderDate}`
    : "";
  el.textContent = `${res.message || ""}${fresh}`;
  el.classList.remove("hidden");
  state.identityBlocked = res.status === "mismatch";
}

async function runIdentityCheck() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !String(tab.url || "").includes("seller.flipkart.com")) return;
    chrome.tabs.sendMessage(tab.id, { type: "GET_SELLER_IDENTITY" }, async (domRes) => {
      if (chrome.runtime.lastError || !domRes?.ok) return;
      try {
        const apiRes = await send({ type: "VERIFY_IDENTITY", identity: domRes.identity });
        renderIdentityBanner(apiRes.data);
      } catch (_) {}
    });
  } catch (_) {}
}

function populateMonths(months, selected) {
  const sel = $("month-select");
  const cur = selected || sel.value || "all";
  const allSet = new Set([
    ...(months || []),
    ...Object.keys(state.syncedMonths || {}),
    ...Object.keys(state.queue || {}),
  ]);
  const sorted = Array.from(allSet).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  const opts = [{ v: "all", l: sorted.length > 0 ? `All Synced Months (${sorted.length})` : "All Loaded Periods" }].concat(
    sorted.map((m) => ({ v: m, l: m }))
  );
  sel.innerHTML = opts
    .map((o) => `<option value="${o.v}" ${o.v === cur ? "selected" : ""}>${o.l}</option>`)
    .join("");
}

function lookupCost(sku) {
  const k = normSku(sku);
  const canonical = state.costMap.aliases?.[k] || k;
  return state.costMap.costs?.[canonical] || null;
}

function computeLiveSkuRows() {
  return (state.liveSkuRows || []).map((r) => {
    const c = lookupCost(r.sku);
    const preCogs = Number(r.netEarnings || r.bankSettlement || 0);
    const hasCost = Boolean(c && c.hasCost);
    const cogs = hasCost ? c.landedUnit * Math.max(0, Number(r.netUnits || r.grossUnits || 0)) : null;
    const netProfit = hasCost && cogs !== null ? preCogs - cogs : null;
    const marginPct = hasCost && r.netSales > 0 && netProfit !== null ? (netProfit / r.netSales) * 100 : 0;
    return {
      sku: r.sku,
      fsn: null,
      productName: c?.name || "Live Seller Hub SKU",
      hasCost,
      netSales: Number(r.netSales || 0),
      bankSettlement: Number(r.bankSettlement || 0),
      adsCost: Number(r.adsCost || 0),
      returnRatePct: 0,
      preCogsEarning: preCogs,
      netProfit,
      marginPct,
      definiteLoss: !hasCost && preCogs < 0,
    };
  });
}

function renderKpis() {
  const selMonth = $("month-select").value || "all";

  if (state.mode === "live") {
    // Combine server-synced months + local queued months (always persisted!)
    const merged = {};
    for (const [ym, entry] of Object.entries(state.syncedMonths || {})) {
      if (entry?.latest) merged[ym] = entry.latest;
    }
    for (const [ym, q] of Object.entries(state.queue || {})) {
      merged[ym] = q;
    }
    const keys = selMonth === "all" ? Object.keys(merged) : merged[selMonth] ? [selMonth] : [];
    if (keys.length > 0) {
      let sales = 0, bank = 0, earn = 0;
      for (const k of keys) {
        sales += Number(merged[k].netSales || 0);
        bank += Number(merged[k].bankSettlement || 0);
        earn += Number(merged[k].netEarnings || 0);
      }
      const adsSum = Number(state.liveAdsData?.summary?.adSpends || 0) ||
        (state.liveAdsRows || []).reduce((a, r) => a + Number(r.adSpend || 0), 0);
      $("kpi-sales").textContent = fmt(sales);
      $("kpi-bank").textContent = fmt(bank);
      $("kpi-ads").textContent = fmt(adsSum);
      $("kpi-profit-label").textContent = selMonth === "all" ? `Live Earnings (${keys.length} mo)` : `Live Earnings (${selMonth})`;
      $("kpi-profit").textContent = fmt(earn);
      return;
    }

    if (state.liveSkuRows.length > 0) {
      const rows = computeLiveSkuRows();
      const sales = rows.reduce((a, r) => a + r.netSales, 0);
      const bank = rows.reduce((a, r) => a + r.bankSettlement, 0);
      const ads = rows.reduce((a, r) => a + r.adsCost, 0);
      const costed = rows.filter((r) => r.hasCost);
      const p = costed.length > 0
        ? costed.reduce((a, r) => a + (r.netProfit || 0), 0)
        : rows.reduce((a, r) => a + r.preCogsEarning, 0);
      $("kpi-sales").textContent = fmt(sales);
      $("kpi-bank").textContent = fmt(bank);
      $("kpi-ads").textContent = fmt(ads);
      $("kpi-profit-label").textContent = costed.length > 0 ? "Live Net Profit" : "Live Pre-COGS";
      $("kpi-profit").textContent = fmt(p);
      return;
    }
  }

  const wf = state.metrics?.waterfall || {};
  $("kpi-sales").textContent = fmt(wf.netSales);
  $("kpi-bank").textContent = fmt(wf.actualBankCash ?? wf.ordersSettlement);
  $("kpi-ads").textContent = fmt(wf.adsCost);
  const hasCost = (wf.costedSkuCount || 0) > 0;
  const p = hasCost ? wf.verifiedNetProfit : wf.actualEarnings;
  $("kpi-profit-label").textContent = hasCost ? "Verified Net Profit" : "Portal Actual Earnings";
  $("kpi-profit").textContent = fmt(p);
}

function renderSkus() {
  if (state.identityBlocked) {
    $("sku-list").innerHTML = `<div class="error-box">Blocked by Account Safety Lock. Switch to the bound Flipkart store tab or update binding on /seller-hub-sync.</div>`;
    return;
  }

  const useLive = state.mode === "live" && state.liveSkuRows.length > 0;
  const rows = useLive ? computeLiveSkuRows() : [...(state.metrics?.skuRows || [])];
  const q = state.skuSearch.trim().toLowerCase();

  let filtered = rows.filter((r) => {
    if (q) {
      const hay = `${r.sku} ${r.fsn || ""} ${r.productName || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const val = r.hasCost && r.netProfit !== null ? r.netProfit : r.preCogsEarning;
    if (state.skuFilter === "profit") return r.hasCost && val > 0;
    if (state.skuFilter === "loss") return val < 0;
    if (state.skuFilter === "missing") return !r.hasCost;
    if (state.skuFilter === "return") return (r.returnRatePct || 0) > 30;
    return true;
  });

  filtered.sort((a, b) => {
    const pa = a.hasCost && a.netProfit !== null ? a.netProfit : a.preCogsEarning;
    const pb = b.hasCost && b.netProfit !== null ? b.netProfit : b.preCogsEarning;
    if (state.skuSort === "loss") return pa - pb;
    if (state.skuSort === "profit") return pb - pa;
    if (state.skuSort === "ads") return (b.adsCost || 0) - (a.adsCost || 0);
    if (state.skuSort === "return") return (b.returnRatePct || 0) - (a.returnRatePct || 0);
    return (b.netSales || 0) - (a.netSales || 0);
  });

  const el = $("sku-list");
  if (filtered.length === 0) {
    if (rows.length === 0 && useLive) {
      el.innerHTML = `<div class="hint-card"><strong>No Live SKUs captured yet.</strong><br/>Go to <em>Seller Hub → Payments → Earnings Summary (SKU tab)</em> or <em>Listings</em>, then click <strong>Capture SKUs</strong> above.</div>`;
    } else if (rows.length === 0) {
      el.innerHTML = `<div class="hint-card"><strong>No data uploaded in Portal for ${state.account?.name || "this account"} yet.</strong><br/>Upload Orders/Payments reports in the portal — or switch to <strong>Live Seller Hub</strong> and capture from the active Seller Hub tab.</div>`;
    } else {
      el.innerHTML = `<div class="hint-card">No SKUs match this filter.</div>`;
    }
    return;
  }

  el.innerHTML = filtered.slice(0, 120).map((r) => {
    const hasProfit = r.hasCost && r.netProfit !== null;
    const pVal = hasProfit ? r.netProfit : r.preCogsEarning;
    const cls = pVal >= 0 ? "profit" : "loss";
    let pillCls = "warn";
    let pillTxt = `Needs Cost (${fmt(pVal)})`;
    if (hasProfit) {
      pillCls = pVal >= 0 ? "pos" : "neg";
      pillTxt = `${fmt(pVal)} (${Math.round(r.marginPct)}%)`;
    } else if (pVal < 0) {
      pillCls = "neg";
      pillTxt = `Definite Loss ${fmt(pVal)}`;
    }
    return `
      <div class="item-card ${cls}">
        <div class="item-head">
          <div style="min-width:0">
            <div class="item-sku">${r.sku}</div>
            <div class="item-sub">${r.fsn ? `FSN: ${r.fsn} • ` : ""}${r.productName || ""}</div>
          </div>
          <span class="pnl-pill ${pillCls}">${pillTxt}</span>
        </div>
        <div class="metrics-mini">
          <div><span>Net Sales</span><b>${fmt(r.netSales)}</b></div>
          <div><span>Settlement</span><b>${fmt(r.bankSettlement)}</b></div>
          <div><span>Ads</span><b class="amber">${fmt(r.adsCost)}</b></div>
          <div><span>Return %</span><b>${(r.returnRatePct || 0).toFixed(1)}%</b></div>
        </div>
      </div>`;
  }).join("");
}

function renderAds() {
  const strip = $("ads-summary-strip");
  const s = state.liveAdsData?.summary;
  if (s && (s.adSpends > 0 || s.walletBalance > 0 || s.views > 0)) {
    strip.classList.remove("hidden");
    strip.innerHTML = `
      <div class="ads-stat"><span>Spend</span><b>${fmt(s.adSpends)}</b></div>
      <div class="ads-stat"><span>ROI</span><b>${s.roi || 0}x</b></div>
      <div class="ads-stat"><span>Wallet</span><b>${fmt(s.walletBalance)}</b></div>
      <div class="ads-stat"><span>Views</span><b>${Math.round(s.views || 0).toLocaleString("en-IN")}</b></div>
      <div class="ads-stat"><span>Clicks</span><b>${Math.round(s.clicks || 0).toLocaleString("en-IN")}</b></div>
      <div class="ads-stat"><span>CTR / Units</span><b>${s.ctr || 0}% / ${s.unitsSold || 0}</b></div>
    `;
  } else {
    strip.classList.add("hidden");
  }

  const el = $("ads-list");
  const portalRows = state.adView === "sku"
    ? [...(state.metrics?.adSkuRows || [])]
    : [...(state.metrics?.adCampaignRows || [])];
  const rows = (state.mode === "live" && state.liveAdsRows.length > 0 && (state.adView === "campaign" || portalRows.length === 0))
    ? [...state.liveAdsRows]
    : portalRows.sort((a, b) => (b.adSpend || 0) - (a.adSpend || 0));

  if (rows.length === 0) {
    el.innerHTML = `<div class="hint-card">No ad data yet. Open <em>Seller Hub → Ads (Campaign Manager)</em> and click <strong>Capture Ads</strong> above, or drop a PLA/PCA CSV in <strong>Reports</strong>.</div>`;
    return;
  }

  el.innerHTML = rows.slice(0, 90).map((r) => `
    <div class="item-card ${r.verdict === "stop" ? "loss" : r.verdict === "scale" ? "profit" : ""}">
      <div class="item-head">
        <div style="min-width:0">
          <div class="item-sku">${r.sku || r.campaignName}</div>
          <div class="item-sub">${r.productName || `${r.reportType || "PLA"} • ${r.skuCount || 1} SKU(s)`}</div>
        </div>
        <span class="verdict ${r.verdict}">${r.verdictLabel || r.verdict}</span>
      </div>
      <div class="metrics-mini">
        <div><span>Spend</span><b class="amber">${fmt(r.adSpend)}</b></div>
        <div><span>Ad Rev</span><b>${fmt(r.adRevenue)}</b></div>
        <div><span>ROAS</span><b>${((r.directRoas ?? r.roas) || 0).toFixed(2)}x</b></div>
        <div><span>${state.adView === "sku" ? "TACoS" : "Clicks"}</span><b>${state.adView === "sku" ? `${(r.tacosPct || 0).toFixed(1)}%` : (r.clicks || 0)}</b></div>
      </div>
      <div class="reason-text">${r.reason || ""}</div>
    </div>`).join("");
}

function renderReports() {
  const list = state.localReports || [];
  $("rep-count").textContent = String(list.length);
  const el = $("reports-list");
  if (list.length === 0) {
    el.innerHTML = `<div class="reason-text">Download any Orders, Payments, or Ads CSV/XLSX report in Seller Hub to capture it here automatically.</div>`;
    return;
  }
  el.innerHTML = list.map((r) => `
    <div class="q-item">
      <div style="min-width:0">
        <strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.fileName}</strong>
        <span class="reason-text">${r.uploadType.toUpperCase()} • ${Math.round((r.sizeBytes || 0) / 1024)} KB</span>
      </div>
      ${r.status === "sent"
        ? `<span class="st-badge approved">Sent ✓</span>`
        : r.status === "sending"
        ? `<span class="st-badge sending">Sending…</span>`
        : r.status === "error"
        ? `<button class="text-btn" data-sendrep="${r.id}">Retry</button>`
        : `<button class="text-btn" data-sendrep="${r.id}">Send</button>`}
    </div>`).join("");

  el.querySelectorAll("[data-sendrep]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const res = await send({ type: "SEND_LOCAL_REPORT", id: btn.dataset.sendrep });
        state.localReports = res.list || [];
        renderReports();
      } catch (err) {
        btn.textContent = "Retry";
      }
    });
  });
}

function renderQueue() {
  const entries = Object.values(state.queue || {}).sort((a, b) =>
    String(b.periodMonth).localeCompare(String(a.periodMonth))
  );
  $("queue-count").textContent = String(entries.length);
  $("btn-submit-queue").disabled = entries.length === 0 || state.identityBlocked;
  const el = $("queue-list");
  if (entries.length === 0) {
    el.innerHTML = `<div class="reason-text">No captured months queued yet.</div>`;
    return;
  }
  el.innerHTML = entries.map((m) => `
    <div class="q-item">
      <div>
        <strong>${m.periodMonth}</strong><br/>
        <span class="reason-text">Net: ${fmt(m.netSales)} • Bank: ${fmt(m.bankSettlement)} • Earn: ${fmt(m.netEarnings)}</span>
      </div>
      <button class="text-btn" data-remove="${m.periodMonth}">✕</button>
    </div>`).join("");
  el.querySelectorAll("[data-remove]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await send({ type: "REMOVE_QUEUED_MONTH", periodMonth: btn.dataset.remove });
      state.queue = res.queue || {};
      renderQueue();
    });
  });
}

async function loadSyncStatus() {
  const el = $("status-list");
  try {
    const res = await send({ type: "FETCH_SYNC_STATUS" });
    state.syncedMonths = res.data?.months || {};
    populateMonths(state.metrics?.availableMonths, $("month-select").value);
    renderKpis();
    const list = res.data?.recent || [];
    if (list.length === 0) {
      el.innerHTML = `<div class="reason-text">No submissions yet.</div>`;
      return;
    }
    el.innerHTML = list.slice(0, 12).map((r) => `
      <div class="q-item">
        <div>
          <strong>${r.periodMonth}</strong> • ${fmt(r.bankSettlement)}
          ${r.reviewNote ? `<div class="reason-text">Note: ${r.reviewNote}</div>` : ""}
        </div>
        <span class="st-badge ${r.status}">${r.status}</span>
      </div>`).join("");
  } catch (err) {
    el.innerHTML = `<div class="error-box">${err.message}</div>`;
  }
}

function updatePortalModeUi() {
  const isPortal = state.mode === "portal";
  const locked = isPortal && !state.portalDataApproved;
  $("portal-locked-card").classList.toggle("hidden", !locked);
  $("main-tabs").classList.toggle("two", isPortal);
  $("tab-btn-skus").textContent = isPortal ? "P&L SKUs" : "SKUs";
  $("tab-btn-reports").classList.toggle("hidden", isPortal);
  $("tab-btn-sync").classList.toggle("hidden", isPortal);
  $("live-sku-bar").classList.toggle("hidden", isPortal);
  if (locked) {
    ["skus", "ads", "reports", "sync"].forEach((k) => $(`tab-${k}`).classList.add("hidden"));
  } else if (isPortal) {
    $("tab-reports").classList.add("hidden");
    $("tab-sync").classList.add("hidden");
    const activeTab = document.querySelector(".tab.active")?.dataset?.tab || "skus";
    const safeTab = activeTab === "ads" ? "ads" : "skus";
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === safeTab));
    $("tab-skus").classList.toggle("hidden", safeTab !== "skus");
    $("tab-ads").classList.toggle("hidden", safeTab !== "ads");
  }
}

async function loadData(month = "all", force = false) {
  $("cache-pill").textContent = "Loading…";
  try {
    const vRes = await send({ type: "SAVE_AND_VERIFY", portalUrl: $("portal-url").value.trim(), syncKey: (await send({ type: "GET_CONFIG" })).config.syncKey }).catch(() => null);
    if (vRes?.data?.key) {
      state.portalDataApproved = Boolean(vRes.data.key.portalDataApproved);
    }
    updatePortalModeUi();

    const [mRes, cRes] = await Promise.all([
      send({ type: "FETCH_NET_EARNINGS", month, force }).catch((err) => ({ blocked: true, err })),
      send({ type: "FETCH_COST_MAP", force }).catch(() => ({ data: state.costMap })),
    ]);

    if (mRes?.blocked) {
      state.portalDataApproved = false;
      state.metrics = null;
      updatePortalModeUi();
      $("cache-pill").textContent = state.mode === "portal" ? "Locked" : "Live";
    } else {
      state.metrics = mRes.data;
      state.portalDataApproved = true;
      $("cache-pill").textContent = mRes.fromCache ? "Cached (Fast)" : "Live";
      populateMonths(mRes.data.availableMonths, month);
    }

    state.costMap = cRes?.data || state.costMap;
    renderKpis();
    renderSkus();
    renderAds();
  } catch (err) {
    $("cache-pill").textContent = "Error";
    $("sku-list").innerHTML = `<div class="error-box">${err.message}</div>`;
  }
}

function showCaptureMsg(text, isErr = false) {
  const box = $("capture-msg");
  box.textContent = text;
  box.className = isErr ? "error-box" : "info-box";
}

async function init() {
  const { config } = await send({ type: "GET_CONFIG" });
  $("portal-url").value = config.portalUrl || "http://localhost:3000";
  $("toggle-auto-send").checked = Boolean(config.autoSendReports);
  state.queue = config.capturedQueue || {};
  state.localReports = config.pendingReportsLocal || [];
  state.liveSkuRows = config.liveSkuRows || [];
  state.liveAdsData = config.liveAdsData || null;
  state.liveAdsRows = config.liveAdsData?.campaigns || [];
  state.portalDataApproved = Boolean(config.accountInfo?.key?.portalDataApproved);
  renderQueue();
  renderReports();
  if (config.lastIdentityCheck) renderIdentityBanner(config.lastIdentityCheck);

  if (config.syncKey && config.accountInfo?.account) {
    state.account = config.accountInfo.account;
    $("acct-badge").textContent = config.accountInfo.account.name;
    $("key-badge").textContent = config.accountInfo.key?.scope === "read_only" ? "View Only" : "Sync Enabled";
    showView("main");
    await loadData("all", false);
    runIdentityCheck();
    loadSyncStatus();
  } else {
    showView("connect");
  }

  $("btn-connect").addEventListener("click", async () => {
    const portalUrl = $("portal-url").value.trim();
    const syncKey = $("sync-key").value.trim();
    $("connect-error").classList.add("hidden");
    $("btn-connect").disabled = true;
    try {
      const res = await send({ type: "SAVE_AND_VERIFY", portalUrl, syncKey });
      state.account = res.data.account;
      $("acct-badge").textContent = res.data.account.name;
      $("key-badge").textContent = res.data.key?.scope === "read_only" ? "View Only" : "Sync Enabled";
      showView("main");
      await loadData("all", true);
      runIdentityCheck();
      loadSyncStatus();
    } catch (err) {
      $("connect-error").textContent = err.message;
      $("connect-error").classList.remove("hidden");
    } finally {
      $("btn-connect").disabled = false;
    }
  });

  $("btn-disconnect").addEventListener("click", async () => { await send({ type: "DISCONNECT" }); showView("connect"); });
  $("btn-verify-store").addEventListener("click", runIdentityCheck);
  $("btn-refresh").addEventListener("click", () => { loadData($("month-select").value, true); runIdentityCheck(); });
  $("month-select").addEventListener("change", (e) => loadData(e.target.value, false));

  $("mode-live").addEventListener("click", () => {
    state.mode = "live";
    $("mode-live").classList.add("active");
    $("mode-portal").classList.remove("active");
    updatePortalModeUi();
    const activeTab = document.querySelector(".tab.active")?.dataset?.tab || "skus";
    ["skus", "ads", "reports", "sync"].forEach((k) => $(`tab-${k}`).classList.toggle("hidden", activeTab !== k));
    renderKpis();
    renderSkus();
    renderAds();
  });
  $("mode-portal").addEventListener("click", () => {
    state.mode = "portal";
    $("mode-portal").classList.add("active");
    $("mode-live").classList.remove("active");
    updatePortalModeUi();
    renderKpis();
    renderSkus();
    renderAds();
  });
  $("btn-recheck-approval").addEventListener("click", () => loadData($("month-select").value, true));

  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      const name = t.dataset.tab;
      ["skus", "ads", "reports", "sync"].forEach((k) => $(`tab-${k}`).classList.toggle("hidden", name !== k));
      if (name === "sync") loadSyncStatus();
      if (name === "reports") renderReports();
    });
  });

  $("toggle-auto-send").addEventListener("change", (e) => {
    send({ type: "SET_AUTO_SEND", enabled: e.target.checked }).catch(() => {});
  });

  document.querySelectorAll(".launch-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const label = b.dataset.nav;
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !String(tab.url || "").includes("seller.flipkart.com")) {
        chrome.tabs.create({ url: "https://seller.flipkart.com/index.html#dashboard/home-page" });
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: "NAVIGATE_SIDEBAR", label }, (res) => {
        if (chrome.runtime.lastError) {
          showCaptureMsg("Refresh the Seller Hub tab once after reloading the extension.", true);
        } else if (!res?.ok) {
          showCaptureMsg(res?.error || `Click "${label}" in Seller Hub left sidebar.`, true);
        }
      });
    });
  });

  $("btn-clear-reports").addEventListener("click", async () => {
    await send({ type: "CLEAR_LOCAL_REPORTS" });
    state.localReports = [];
    renderReports();
  });

  $("sku-report-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const msgEl = $("sku-upload-msg");
    msgEl.className = "info-box";
    msgEl.textContent = `Uploading ${file.name}…`;
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      const res = await send({
        type: "REPORT_FILE_INTERCEPTED",
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        contentBase64: btoa(bin),
        sizeBytes: buf.byteLength,
      });
      const cfg = await send({ type: "GET_CONFIG" });
      state.localReports = cfg.config.pendingReportsLocal || [];
      renderReports();
      msgEl.textContent = res.item?.status === "sent"
        ? `Sent "${file.name}" to Admin Review Queue (/extension-dashboard)!`
        : `Added "${file.name}" — open Reports tab to send to Admin.`;
    } catch (err) {
      msgEl.className = "error-box";
      msgEl.textContent = err.message;
    }
    e.target.value = "";
  });

  $("btn-capture-ads").addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !String(tab.url || "").includes("seller.flipkart.com")) return;
    chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_ADS_DOM" }, async (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        $("ads-list").innerHTML = `<div class="error-box">No Ads data detected. Open Seller Hub → Ads (Campaign Manager) and refresh the page once, then retry.</div>`;
        return;
      }
      state.liveAdsData = { summary: res.summary || {}, campaigns: res.campaigns || [] };
      state.liveAdsRows = res.campaigns || [];
      await send({ type: "SAVE_LIVE_ADS", summary: res.summary, campaigns: res.campaigns });
      state.adView = "campaign";
      document.querySelectorAll("[data-adview]").forEach((x) => {
        x.classList.toggle("active", x.dataset.adview === "campaign");
      });
      renderKpis();
      renderAds();
    });
  });

  $("report-file-input").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const msgEl = $("report-msg");
    const progWrap = $("report-progress-wrap");
    const progLabel = $("report-progress-label");
    const progPct = $("report-progress-pct");
    const progBar = $("report-progress-bar");

    msgEl.classList.add("hidden");
    progWrap.classList.remove("hidden");
    let sent = 0;
    let queued = 0;
    let failed = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const shortName = file.name.length > 26 ? `${file.name.slice(0, 16)}…${file.name.slice(-9)}` : file.name;
        const pctStart = Math.round((i / files.length) * 100);
        progLabel.textContent = `Sending ${i + 1}/${files.length}: ${shortName}`;
        progPct.textContent = `${pctStart}%`;
        progBar.style.width = `${Math.max(4, pctStart)}%`;

        // Show active "Sending" row live immediately
        const tempId = `tmp_${Date.now()}_${i}`;
        state.localReports = [
          { id: tempId, fileName: file.name, uploadType: "auto", sizeBytes: file.size, status: "sending" },
          ...state.localReports.filter((r) => !(r.fileName === file.name && r.sizeBytes === file.size)),
        ];
        renderReports();

        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let j = 0; j < bytes.length; j += 0x8000) {
          bin += String.fromCharCode.apply(null, bytes.subarray(j, j + 0x8000));
        }

        const res = await send({
          type: "REPORT_FILE_INTERCEPTED",
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          contentBase64: btoa(bin),
          sizeBytes: buf.byteLength,
        });

        if (res.item?.status === "sent") sent++;
        else if (res.item?.status === "error") failed++;
        else queued++;

        state.localReports = res.list || state.localReports.filter((r) => r.id !== tempId);
        renderReports();

        const pctDone = Math.round(((i + 1) / files.length) * 100);
        progPct.textContent = `${pctDone}%`;
        progBar.style.width = `${pctDone}%`;
      }

      progLabel.textContent = `Complete: ${files.length}/${files.length} processed`;
      msgEl.className = failed > 0 ? "error-box" : "info-box";
      msgEl.textContent = `Done: ${sent} sent ✓ • ${queued} ready • ${failed} failed`;
      msgEl.classList.remove("hidden");
    } catch (err) {
      msgEl.className = "error-box";
      msgEl.textContent = err.message;
      msgEl.classList.remove("hidden");
    } finally {
      setTimeout(() => progWrap.classList.add("hidden"), 2500);
    }
    e.target.value = "";
  });

  $("sku-search").addEventListener("input", (e) => { state.skuSearch = e.target.value; renderSkus(); });
  $("sku-sort").addEventListener("change", (e) => { state.skuSort = e.target.value; renderSkus(); });
  document.querySelectorAll("#sku-chips .chip").forEach((c) => {
    c.addEventListener("click", () => {
      document.querySelectorAll("#sku-chips .chip").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      state.skuFilter = c.dataset.filter;
      renderSkus();
    });
  });
  document.querySelectorAll("[data-adview]").forEach((c) => {
    c.addEventListener("click", () => {
      document.querySelectorAll("[data-adview]").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      state.adView = c.dataset.adview;
      renderAds();
    });
  });

  $("btn-capture-dom").addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !String(tab.url || "").includes("seller.flipkart.com")) {
      showCaptureMsg("Please open your Flipkart Seller Hub Earnings Summary tab first.", true);
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_EARNINGS_DOM" }, async (res) => {
      if (chrome.runtime.lastError || !res) {
        showCaptureMsg("Refresh the Seller Hub tab once after updating the extension, then retry.", true);
        return;
      }
      if (!res.ok) {
        showCaptureMsg(`Could not detect Earnings Summary table (matched ${res.matchedFields || 0} rows). Switch to Tabular View.`, true);
        return;
      }
      const qRes = await send({ type: "QUEUE_CAPTURED_MONTH", monthData: res.data });
      state.queue = qRes.queue || {};
      renderQueue();
      // Immediately reflect captured live numbers in the top KPI strip!
      $("kpi-sales").textContent = fmt(res.data.netSales);
      $("kpi-bank").textContent = fmt(res.data.bankSettlement);
      $("kpi-profit-label").textContent = `Live Net Earnings (${res.data.periodMonth})`;
      $("kpi-profit").textContent = fmt(res.data.netEarnings);
      $("cache-pill").textContent = "Captured Live";
      showCaptureMsg(`Captured ${res.data.periodMonth} (${res.matchedFields} fields): Net Sales ${fmt(res.data.netSales)}, Bank ${fmt(res.data.bankSettlement)}, Earnings ${fmt(res.data.netEarnings)}`);
    });
  });

  $("btn-clear-queue").addEventListener("click", async () => {
    const res = await send({ type: "CLEAR_QUEUE" });
    state.queue = res.queue || {};
    renderQueue();
  });

  $("btn-submit-queue").addEventListener("click", async () => {
    const months = Object.values(state.queue || {});
    if (months.length === 0 || state.identityBlocked) return;
    $("btn-submit-queue").disabled = true;
    try {
      const res = await send({ type: "SUBMIT_EARNINGS", months });
      showCaptureMsg(`Submitted: ${res.data.submittedCount} month(s) • Skipped unchanged: ${res.data.skippedCount}`);
      const clr = await send({ type: "CLEAR_QUEUE" });
      state.queue = clr.queue || {};
      renderQueue();
      loadSyncStatus();
    } catch (err) {
      showCaptureMsg(err.message, true);
    } finally {
      $("btn-submit-queue").disabled = false;
    }
  });

  $("btn-refresh-status").addEventListener("click", loadSyncStatus);
}

init();
