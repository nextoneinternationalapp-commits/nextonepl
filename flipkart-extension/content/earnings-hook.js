/**
 * MAIN-world lightweight response listener for Flipkart Seller Hub:
 * 1) Earnings Summary JSON responses
 * 2) Downloaded report files (CSV / XLSX / XLS) intercepted cleanly
 */
(function () {
  if (window.__nextonFkHooked) return;
  window.__nextonFkHooked = true;

  function looksLikeEarningsUrl(url) {
    const u = String(url || "").toLowerCase();
    return (
      u.includes("earning") ||
      u.includes("settlement") ||
      u.includes("payout") ||
      u.includes("summary") ||
      u.includes("payments")
    );
  }

  function looksLikeReportContentType(ct, url) {
    const c = String(ct || "").toLowerCase();
    const u = String(url || "").toLowerCase();
    return (
      c.includes("spreadsheetml") ||
      c.includes("ms-excel") ||
      c.includes("text/csv") ||
      c.includes("application/csv") ||
      /\.(xlsx|xls|csv)(\?|$)/i.test(u)
    );
  }

  function looksLikeEarningsJson(data) {
    if (!data || typeof data !== "object") return false;
    const s = JSON.stringify(data).slice(0, 6000).toLowerCase();
    return (
      (s.includes("grosssales") || s.includes("gross_sales") || s.includes("gross sale")) &&
      (s.includes("netsales") || s.includes("net_sales") || s.includes("banksettlement") || s.includes("bank_settlement"))
    );
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function filenameFromResponse(response, url) {
    const disp = response.headers.get("content-disposition") || "";
    const m = disp.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    if (m) return decodeURIComponent(m[1]);
    const clean = String(url || "").split("?")[0];
    const last = clean.split("/").pop();
    return last && last.includes(".") ? last : "flipkart-report.csv";
  }

  function notify(type, detail) {
    try {
      window.postMessage({ source: "NEXTON_FK_HOOK", type, ...detail }, "*");
    } catch (_) {}
  }

  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = async function (...args) {
      const response = await origFetch.apply(this, args);
      try {
        const reqUrl = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
        const ct = response.headers.get("content-type") || "";
        if (looksLikeEarningsUrl(reqUrl) && ct.includes("json")) {
          const clone = response.clone();
          clone.json().then((json) => {
            if (looksLikeEarningsJson(json)) {
              notify("EARNINGS_JSON", { url: reqUrl, payload: json });
            }
          }).catch(() => {});
        } else if (looksLikeReportContentType(ct, reqUrl)) {
          const clone = response.clone();
          clone.arrayBuffer().then((buf) => {
            if (buf.byteLength > 0 && buf.byteLength <= 5_500_000) {
              notify("REPORT_CAPTURED", {
                url: reqUrl,
                fileName: filenameFromResponse(response, reqUrl),
                mimeType: ct.split(";")[0] || "application/octet-stream",
                contentBase64: arrayBufferToBase64(buf),
                sizeBytes: buf.byteLength,
              });
            }
          }).catch(() => {});
        }
      } catch (_) {}
      return response;
    };
  }

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__nextonUrl = url;
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", function () {
      try {
        const url = this.__nextonUrl || "";
        const ct = this.getResponseHeader("content-type") || "";
        if (looksLikeEarningsUrl(url) && ct.includes("json") && this.responseText) {
          const json = JSON.parse(this.responseText);
          if (looksLikeEarningsJson(json)) {
            notify("EARNINGS_JSON", { url, payload: json });
          }
        }
      } catch (_) {}
    });
    return origSend.apply(this, args);
  };

  // Intercept Blob downloads (e.g., Earnings Summary "↓ Download Report" & CSV exports)
  const blobStore = new Map();
  const origCreateObjUrl = URL.createObjectURL;
  if (typeof origCreateObjUrl === "function") {
    URL.createObjectURL = function (blob) {
      const url = origCreateObjUrl.call(URL, blob);
      try {
        if (blob && blob.size > 0 && blob.size <= 5_500_000) {
          const t = String(blob.type || "").toLowerCase();
          if (t.includes("csv") || t.includes("sheet") || t.includes("excel") || t.includes("octet-stream")) {
            blobStore.set(url, blob);
            setTimeout(() => blobStore.delete(url), 60000);
          }
        }
      } catch (_) {}
      return url;
    };
  }
  document.addEventListener("click", (ev) => {
    try {
      const a = ev.target && ev.target.closest ? ev.target.closest("a[download], a[href^='blob:']") : null;
      if (!a) return;
      const href = a.getAttribute("href") || "";
      const blob = blobStore.get(href);
      if (blob) {
        const fileName = a.getAttribute("download") || "flipkart-report.csv";
        blob.arrayBuffer().then((buf) => {
          notify("REPORT_CAPTURED", {
            url: href,
            fileName,
            mimeType: blob.type || "application/octet-stream",
            contentBase64: arrayBufferToBase64(buf),
            sizeBytes: buf.byteLength,
          });
        }).catch(() => {});
      }
    } catch (_) {}
  }, true);
})();
