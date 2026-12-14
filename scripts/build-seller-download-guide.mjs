import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "seller-download-guide.html");
const pdfPath = path.resolve("Flipkart_Seller_Report_Download_Guide.pdf");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Flipkart Seller Report Download Guide — For 100% Accurate Nexton P&amp;L</title>
<style>
  @page { size: A4; margin: 13mm 14mm 14mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, sans-serif;
    color: #1e1b4b;
    background: #ffffff;
    font-size: 10.5px;
    line-height: 1.52;
  }
  .hero {
    background: linear-gradient(135deg, #5b21b6 0%, #7c3aed 60%, #4f46e5 100%);
    color: #fff;
    border-radius: 16px;
    padding: 22px 24px;
    margin-bottom: 14px;
  }
  .badge {
    display: inline-block;
    background: rgba(255,255,255,0.2);
    border: 1px solid rgba(255,255,255,0.35);
    border-radius: 999px;
    padding: 3px 11px;
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .hero h1 { margin: 0 0 5px 0; font-size: 21px; font-weight: 800; }
  .hero p { margin: 0; font-size: 10.5px; color: #ede9fe; }

  .card {
    border: 1px solid #e9d5ff;
    border-radius: 13px;
    background: #fcfaff;
    padding: 13px 15px;
    margin-bottom: 11px;
    page-break-inside: avoid;
  }
  .card.important {
    border-left: 5px solid #e11d48;
    background: #fff1f2;
    border-color: #fecdd3;
  }
  .card.tip {
    border-left: 5px solid #10b981;
    background: #ecfdf5;
    border-color: #a7f3d0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid #ede9fe;
    padding-bottom: 6px;
    margin-bottom: 8px;
  }
  .title { font-size: 13px; font-weight: 800; color: #4c1d95; }
  .card.important .title { color: #9f1239; }
  .card.tip .title { color: #065f46; }
  .slot {
    background: #ede9fe;
    color: #6d28d9;
    font-weight: 800;
    font-size: 8.5px;
    padding: 3px 9px;
    border-radius: 999px;
  }
  .card.important .slot { background: #ffe4e6; color: #be123c; }
  .steps { margin: 4px 0 0 0; padding-left: 16px; }
  .steps li { margin-bottom: 4px; }
  .path {
    display: inline-block;
    background: #f3e8ff;
    color: #5b21b6;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 5px;
    font-size: 9.5px;
  }
  .check-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 6px;
  }
  .mini-box {
    background: #ffffff;
    border: 1px solid #e9d5ff;
    border-radius: 9px;
    padding: 8px 10px;
  }
  .mini-box strong { color: #4c1d95; }
  .footer {
    text-align: center;
    font-size: 9px;
    color: #6b7280;
    margin-top: 8px;
  }
</style>
</head>
<body>

  <div class="hero">
    <div class="badge">Flipkart Seller Guide • Nexton P&amp;L</div>
    <h1>How to Download Your 4 Flipkart Reports (Step-by-Step)</h1>
    <p>
      Follow this exact 5-minute checklist in your Flipkart Seller Hub so Nexton P&amp;L can calculate 100% accurate Net Profit, Settlement Audit, Monthly Cohorts, and GST/TDS without missing any data.
    </p>
  </div>

  <!-- REPORT 1: ORDERS -->
  <div class="card">
    <div class="head">
      <div class="title">Step 1: Download Orders Report (All Orders Placed)</div>
      <span class="slot">Upload Slot 1: ORDERS</span>
    </div>
    <ol class="steps">
      <li>Log in to <strong>Flipkart Seller Hub</strong> (<code>seller.flipkart.com</code>).</li>
      <li>Go to <span class="path">Reports → Report Centre → Request New Report</span> (or <span class="path">Orders → My Orders → Download Report</span>).</li>
      <li>Select Report Type: <strong>Orders Report / Fulfilment Orders Report</strong>.</li>
      <li>Select Date Range: <strong>Full Calendar Month</strong> (e.g. <em>1st Nov to 30th Nov</em>).</li>
      <li>Click <strong>Generate &amp; Download</strong> (<code>.xlsx</code> or <code>.csv</code>). Make sure the sheet contains <code>order_item_id</code>, <code>order_date</code>, <code>order_item_status</code>, <code>sku</code>, and <code>quantity</code>.</li>
    </ol>
  </div>

  <!-- REPORT 2: PAYMENTS (CRITICAL) -->
  <div class="card important">
    <div class="head">
      <div class="title">Step 2: Download Payment Settlement Report (MOST IMPORTANT!)</div>
      <span class="slot">Upload Slot 2: PAYMENTS</span>
    </div>
    <ol class="steps">
      <li>In Flipkart Seller Hub, go to <span class="path">Payments → Previous Payments / Settled Orders</span> (or <span class="path">Reports → Payment / Settlement Report</span>).</li>
      <li><strong>Do NOT download only the GSTR/Sales Summary or Cashback-only report</strong> — you must download the <strong>Settled Payment Report (.xlsx)</strong> that contains the <strong><code>Orders</code></strong> sheet.</li>
      <li>Select Date Range: <strong>Full Month</strong> (e.g. <em>1st Nov to 30th Nov</em>).</li>
      <li><strong>Important for COD &amp; Returns:</strong> Orders placed in November often settle in <strong>December &amp; January</strong>. Whenever the next month completes, download that month's Payment Settlement Report too and upload it — Nexton P&amp;L automatically merges it without deleting old data!</li>
      <li><strong>Quick Check inside Excel:</strong> Open the downloaded file and verify the <code>Orders</code> tab has columns like <code>NEFT ID</code>, <code>Payment Date</code>, <code>Bank Settlement Value (Rs.)</code>, <code>Sale Amount (Rs.)</code>, <code>Commission (Rs.)</code>, and <code>Shipping Fee (Rs.)</code>.</li>
    </ol>
  </div>

  <!-- REPORT 3: ADS -->
  <div class="card">
    <div class="head">
      <div class="title">Step 3: Download Flipkart Ads Reports (PLA &amp; PCA)</div>
      <span class="slot">Upload Slot 3: ADS</span>
    </div>
    <ol class="steps">
      <li>In Flipkart Seller Hub, go to <span class="path">Advertising (Flipkart Ads) → Reports → Download Report</span>.</li>
      <li>Select Date Range: <strong>Same Full Month</strong> (e.g. <em>1st Nov to 30th Nov</em>).</li>
      <li>Download <strong>PLA (Product Listing Ads)</strong> CSV — contains <code>Campaign Name</code>, <code>Sku Id</code>, <code>Views</code>, <code>Clicks</code>, <code>Ad Spend</code>, and <code>Total Revenue (Rs.)</code>.</li>
      <li>If you also ran <strong>PCA (Banner / Display Ads)</strong>, download the PCA CSV too. <em>(If you did not run PCA campaigns and the file has 0 campaign rows, you can skip uploading the empty PCA file.)</em></li>
    </ol>
  </div>

  <!-- REPORT 4: COST SHEET -->
  <div class="card">
    <div class="head">
      <div class="title">Step 4: Prepare Your SKU Cost Sheet (One-Time Setup)</div>
      <span class="slot">Upload Slot 4: COST SHEET</span>
    </div>
    <ol class="steps">
      <li>Once you upload Orders &amp; Payments in Nexton P&amp;L, all your SKUs are auto-added to <strong>Cost Sheet</strong>.</li>
      <li>Click <span class="path">Cost Sheet → Export / Template</span> to download your SKU list as Excel, fill in <strong>Product Cost</strong>, <strong>Packaging Cost</strong>, <strong>GST %</strong>, and <strong>Actual Weight (g)</strong>, then upload it back (or paste directly from Excel with <code>Ctrl+V</code>!).</li>
      <li>Use <strong>Auto-Match Siblings</strong> inside Cost Sheet to copy costs to <code>_Shopsy</code> and <code>MOQ_</code> SKUs in 1 click.</li>
    </ol>
  </div>

  <!-- CHECKLIST & SAFETY -->
  <div class="card tip">
    <div class="head">
      <div class="title">Quick Verification Checklist Before Uploading</div>
      <span class="slot">100% Accuracy Rules</span>
    </div>
    <div class="check-grid">
      <div class="mini-box">
        <strong>1. Matching Months:</strong> Make sure Orders, Payments, and Ads cover the same month(s). Add next month's Payment file when COD payouts arrive.
      </div>
      <div class="mini-box">
        <strong>2. Any Filename Works:</strong> Keep Flipkart's original filenames (even random codes like <code>c0a01053...xlsx</code>) — Nexton auto-detects the report type from columns.
      </div>
      <div class="mini-box">
        <strong>3. Duplicate Protection:</strong> Re-uploading the exact same file is automatically blocked (SHA-256 check), and overlapping rows never double-count.
      </div>
      <div class="mini-box">
        <strong>4. Never Loses Old Data:</strong> Uploading December or January files safely adds new settlements on top of October &amp; November data.
      </div>
    </div>
  </div>

  <div class="footer">
    Nexton P&amp;L • Official Flipkart Seller Report Checklist • For 100% Accurate Reconciliation
  </div>

</body>
</html>`;

fs.writeFileSync(htmlPath, html, "utf8");

const chromeCandidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];
const browserExe = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserExe) throw new Error("Chrome/Edge not found");

execFileSync(browserExe, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--print-to-pdf=" + pdfPath,
  "--no-pdf-header-footer",
  "file:///" + htmlPath.replace(/\\/g, "/"),
]);

console.log("Generated Seller Guide PDF:", pdfPath, fs.statSync(pdfPath).size, "bytes");
