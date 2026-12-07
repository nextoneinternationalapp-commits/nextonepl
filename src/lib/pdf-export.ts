export interface ExecutivePdfPayload {
  accountName: string;
  dateLabel: string;
  healthScore: number;
  summary: {
    grossSales: number;
    returnSales: number;
    netSales: number;
    mpFees: number;
    claimPayment: number;
    netSettlement: number;
    adsCost: number;
    cogs: number;
    verifiedNetProfit: number;
    totalDispatched: number;
    deliveredQty: number;
    rtoQty: number;
    returnQty: number;
    replacementQty: number;
  };
  topSkus: { sku: string; netSales: number; netPnl: number | null }[];
}

const inr = (n: number) =>
  `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

export function openExecutivePdfReport(data: ExecutivePdfPayload) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;

  const s = data.summary;
  const margin =
    s.netSales > 0 ? ((s.verifiedNetProfit / s.netSales) * 100).toFixed(1) : "0.0";

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Nexton P&L Report — ${data.accountName}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { color: #0f172a; margin: 0; }
    .banner { background: linear-gradient(135deg, #5b21b6, #7c3aed); color: #fff; padding: 18px 22px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; }
    .banner h1 { margin: 0 0 4px 0; font-size: 18pt; }
    .banner p { margin: 0; font-size: 9.5pt; opacity: 0.9; }
    .score { background: rgba(255,255,255,0.2); padding: 10px 16px; border-radius: 10px; text-align: center; }
    .score strong { font-size: 18pt; display: block; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
    .kpi { border: 1px solid #ede9fe; background: #faf8ff; border-radius: 10px; padding: 10px 12px; }
    .kpi span { font-size: 8pt; color: #64748b; font-weight: 700; text-transform: uppercase; }
    .kpi strong { display: block; font-size: 13pt; margin-top: 4px; color: #1e1b4b; }
    h2 { font-size: 11pt; color: #4c1d95; border-bottom: 2px solid #ede9fe; padding-bottom: 4px; margin: 14px 0 8px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 9pt; }
    th { background: #4c1d95; color: #fff; text-align: left; padding: 7px 10px; }
    td { padding: 6px 10px; border-bottom: 1px solid #ede9fe; }
    tr:nth-child(even) td { background: #faf8ff; }
    .right { text-align: right; }
    .green { color: #059669; font-weight: 700; }
    .red { color: #e11d48; font-weight: 700; }
    .footer { margin-top: 18px; font-size: 8pt; color: #94a3b8; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="banner">
    <div>
      <h1>Nexton P&L Executive Report</h1>
      <p>Account: <strong>${data.accountName}</strong> • Period: ${data.dateLabel}</p>
    </div>
    <div class="score">
      <span>Health Score</span>
      <strong>${data.healthScore}/100</strong>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><span>Net Sales</span><strong>${inr(s.netSales)}</strong></div>
    <div class="kpi"><span>Net Settlement</span><strong>${inr(s.netSettlement)}</strong></div>
    <div class="kpi"><span>Ads Spend</span><strong>${inr(s.adsCost)}</strong></div>
    <div class="kpi"><span>Net Profit (${margin}%)</span><strong class="${s.verifiedNetProfit >= 0 ? "green" : "red"}">${inr(s.verifiedNetProfit)}</strong></div>
  </div>

  <h2>Financial Waterfall Breakdown</h2>
  <table>
    <thead><tr><th>Stage</th><th class="right">Amount (INR)</th></tr></thead>
    <tbody>
      <tr><td>Gross Sales</td><td class="right">${inr(s.grossSales)}</td></tr>
      <tr><td>RTO &amp; Customer Returns</td><td class="right red">${inr(-Math.abs(s.returnSales))}</td></tr>
      <tr><td><strong>Net Sales</strong></td><td class="right"><strong>${inr(s.netSales)}</strong></td></tr>
      <tr><td>Marketplace Fees</td><td class="right red">${inr(-Math.abs(s.mpFees))}</td></tr>
      <tr><td>SPF Claim Recovery</td><td class="right green">${inr(s.claimPayment)}</td></tr>
      <tr><td><strong>Net Settlement</strong></td><td class="right"><strong>${inr(s.netSettlement)}</strong></td></tr>
      <tr><td>Product &amp; Packaging COGS</td><td class="right red">${inr(-Math.abs(s.cogs))}</td></tr>
      <tr><td>Ads Spend</td><td class="right red">${inr(-Math.abs(s.adsCost))}</td></tr>
      <tr><td><strong>Verified Net Profit</strong></td><td class="right ${s.verifiedNetProfit >= 0 ? "green" : "red"}"><strong>${inr(s.verifiedNetProfit)}</strong></td></tr>
    </tbody>
  </table>

  <h2>Top SKUs by Net Profit</h2>
  <table>
    <thead><tr><th>SKU</th><th class="right">Net Sales</th><th class="right">Net P&amp;L</th></tr></thead>
    <tbody>
      ${data.topSkus
        .map(
          (r) =>
            `<tr><td>${r.sku}</td><td class="right">${inr(r.netSales)}</td><td class="right ${(r.netPnl ?? 0) >= 0 ? "green" : "red"}">${r.netPnl !== null ? inr(r.netPnl) : "Missing Cost"}</td></tr>`
        )
        .join("")}
    </tbody>
  </table>

  <div class="footer">
    <span>Generated by Nexton P&amp;L — Single-Source SQL Engine</span>
    <span>${new Date().toLocaleDateString("en-IN")}</span>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  w.document.open();
  w.document.write(html);
  w.document.close();
}
