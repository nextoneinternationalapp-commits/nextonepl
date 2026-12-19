// Runs in MAIN world on sellercentral.amazon.in & advertising.amazon.in
// Captures client-side Blob CSV/TSV exports (Business Reports, Ads Console, etc.) automatically

(function () {
  if (window.__nextonBlobHooked) return;
  window.__nextonBlobHooked = true;

  const blobRegistry = new Map();
  const origCreateObjectURL = URL.createObjectURL.bind(URL);

  URL.createObjectURL = function (obj) {
    const url = origCreateObjectURL(obj);
    try {
      if (obj instanceof Blob && obj.size > 20 && obj.size < 18 * 1024 * 1024) {
        const t = (obj.type || "").toLowerCase();
        if (!t || t.includes("csv") || t.includes("tab") || t.includes("text") || t.includes("octet-stream")) {
          blobRegistry.set(url, obj);
          setTimeout(() => blobRegistry.delete(url), 60000);
        }
      }
    } catch {}
    return url;
  };

  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try {
      const href = this.getAttribute("href") || this.href || "";
      const fileName = this.getAttribute("download") || "amazon_export.csv";
      if (href.startsWith("blob:") && blobRegistry.has(href)) {
        const blob = blobRegistry.get(href);
        blob.text().then((text) => {
          window.postMessage(
            { source: "NEXTON_AMZ_BLOB", fileName, text },
            "*"
          );
        }).catch(() => {});
      }
    } catch {}
    return origClick.apply(this, arguments);
  };
})();
