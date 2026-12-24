import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "flipkart-extension-guide.html");
const pdfPath = path.resolve("Nexton_Flipkart_Extension_Guide.pdf");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Nexton P&amp;L — Flipkart Manager Extension &amp; Seller Hub Sync Guide</title>
<style>
  @page {
    size: A4;
    margin: 10mm 11mm 11mm 11mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 8.8px;
    line-height: 1.42;
  }
  .hero {
    background: linear-gradient(135deg, #3b0764 0%, #6d28d9 56%, #0f766e 125%);
    color: #ffffff;
    border-radius: 14px;
    padding: 17px 20px;
    margin-bottom: 10px;
  }
  .badges { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 7px; }
  .badge {
    display: inline-block;
    background: rgba(255,255,255,0.18);
    border: 1px solid rgba(255,255,255,0.34);
    border-radius: 999px;
    padding: 1.5px 8px;
    font-size: 7.2px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .hero h1 { margin: 0 0 4px 0; font-size: 17px; font-weight: 800; line-height: 1.2; }
  .hero p { margin: 0; font-size: 9px; color: #f3e8ff; }

  .section {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #fafbff;
    padding: 10px 12px;
    margin-bottom: 8.5px;
    page-break-inside: avoid;
  }
  .section.violet { border-left: 4px solid #7c3aed; background: #f5f3ff; border-color: #ddd6fe; }
  .section.emerald { border-left: 4px solid #059669; background: #ecfdf5; border-color: #a7f3d0; }
  .section.amber { border-left: 4px solid #d97706; background: #fffbeb; border-color: #fde68a; }
  .section.slate { border-left: 4px solid #334155; background: #f8fafc; border-color: #cbd5e1; }

  h2 {
    margin: 0 0 6px 0;
    font-size: 11px;
    font-weight: 800;
    color: #4c1d95;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .section.emerald h2 { color: #065f46; }
  .section.amber h2 { color: #92400e; }
  .section.slate h2 { color: #1e293b; }
  h3 { margin: 6px 0 3px 0; font-size: 9.2px; font-weight: 800; color: #1e1b4b; }

  .pill {
    display: inline-block;
    background: #6d28d9;
    color: #fff;
    font-size: 7px;
    font-weight: 800;
    padding: 1.5px 6.5px;
    border-radius: 999px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .pill.green { background: #059669; }
  .pill.amber { background: #d97706; }
  .pill.slate { background: #334155; }

  p { margin: 0 0 4px 0; }
  ul, ol { margin: 2px 0 4px 0; padding-left: 15px; }
  li { margin-bottom: 2.5px; }
  code {
    font-family: "Cascadia Code", "Consolas", monospace;
    font-size: 7.5px;
    background: #ede9fe;
    color: #4c1d95;
    padding: 0.5px 3px;
    border-radius: 3px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 4px 0;
    font-size: 7.8px;
    background: #ffffff;
    border-radius: 7px;
    overflow: hidden;
  }
  th {
    background: #4c1d95;
    color: #ffffff;
    text-align: left;
    padding: 4.5px 6px;
    font-weight: 700;
    font-size: 7.2px;
    text-transform: uppercase;
  }
  td { border-bottom: 1px solid #ede9fe; padding: 4px 6px; vertical-align: top; }
  tr:nth-child(even) td { background: #faf8ff; }

  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 7px; }
  .card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 7px 9px;
  }
  .card .lbl { font-size: 6.9px; font-weight: 800; text-transform: uppercase; color: #64748b; }
  .card .val { font-size: 10px; font-weight: 800; color: #1e1b4b; margin-top: 2px; }

  .diagram {
    background: #ffffff;
    border: 1px solid #ddd6fe;
    border-radius: 8px;
    padding: 7px;
    margin: 4px 0;
  }
  .page-break { page-break-before: always; }
  .footer {
    margin-top: 8px;
    padding-top: 5px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    font-size: 7.2px;
    color: #64748b;
  }
  .step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 17px;
    height: 17px;
    border-radius: 999px;
    background: #6d28d9;
    color: #fff;
    font-size: 8.5px;
    font-weight: 800;
    margin-right: 4px;
  }
</style>
</head>
<body>

<!-- ==================== PAGE 1 ==================== -->
<div class="hero">
  <div class="badges">
    <span class="badge">Nexton P&amp;L System</span>
    <span class="badge">Flipkart Manager Extension</span>
    <span class="badge">Chrome MV3 Side Panel</span>
    <span class="badge">Complete Setup &amp; Testing Guide</span>
  </div>
  <h1>Flipkart Extension &amp; Seller Hub Sync — What&apos;s New &amp; How to Test</h1>
  <p>End-to-end guide covering the new dedicated <code>flipkart-extension/</code> Chrome Extension, account-locked Admin Sync Keys, live SKU Profit/Loss &amp; Ads verdicts, Earnings Summary capture, and the <code>/seller-hub-sync</code> review workflow.</p>
</div>

<div class="section violet">
  <h2><span class="pill">Architecture</span> How the Extension &amp; Portal Work Together</h2>
  <div class="diagram">
    <svg viewBox="0 0 760 110" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
        </marker>
      </defs>
      <rect x="6" y="14" width="136" height="82" rx="10" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.5"/>
      <text x="74" y="34" text-anchor="middle" font-size="8.5" font-weight="800" fill="#4c1d95">1. ADMIN PORTAL</text>
      <text x="74" y="50" text-anchor="middle" font-size="7.5" fill="#334155">/seller-hub-sync</text>
      <text x="74" y="64" text-anchor="middle" font-size="7.5" fill="#334155">Generate Sync Key</text>
      <text x="74" y="78" text-anchor="middle" font-size="7" fill="#6d28d9">nxfk_... (Account-Locked)</text>

      <line x1="142" y1="55" x2="164" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <rect x="166" y="14" width="142" height="82" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
      <text x="237" y="34" text-anchor="middle" font-size="8.5" font-weight="800" fill="#065f46">2. MANAGER EXTENSION</text>
      <text x="237" y="50" text-anchor="middle" font-size="7.5" fill="#334155">flipkart-extension/</text>
      <text x="237" y="64" text-anchor="middle" font-size="7.5" fill="#334155">SKU P&amp;L + Ads Verdicts</text>
      <text x="237" y="78" text-anchor="middle" font-size="7" fill="#047857">ETag + Local Cache (Fast)</text>

      <line x1="308" y1="55" x2="330" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <rect x="332" y="14" width="136" height="82" rx="10" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5"/>
      <text x="400" y="34" text-anchor="middle" font-size="8.5" font-weight="800" fill="#1e40af">3. SELLER HUB CAPTURE</text>
      <text x="400" y="50" text-anchor="middle" font-size="7.5" fill="#334155">Earnings Summary Tab</text>
      <text x="400" y="64" text-anchor="middle" font-size="7.5" fill="#334155">JSON Hook + DOM Scraper</text>
      <text x="400" y="78" text-anchor="middle" font-size="7" fill="#1d4ed8">Queue Multiple Months</text>

      <line x1="468" y1="55" x2="490" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <rect x="492" y="14" width="126" height="82" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
      <text x="555" y="34" text-anchor="middle" font-size="8.5" font-weight="800" fill="#92400e">4. REVIEW QUEUE</text>
      <text x="555" y="50" text-anchor="middle" font-size="7.5" fill="#334155">Pending Submissions</text>
      <text x="555" y="64" text-anchor="middle" font-size="7.5" fill="#334155">Auto Diff vs Nexton</text>
      <text x="555" y="78" text-anchor="middle" font-size="7" fill="#b45309">Accept / Reject + Note</text>

      <line x1="618" y1="55" x2="640" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <rect x="642" y="14" width="112" height="82" rx="10" fill="#fdf2f8" stroke="#be185d" stroke-width="1.5"/>
      <text x="698" y="34" text-anchor="middle" font-size="8.5" font-weight="800" fill="#9d174d">5. APPROVED VIEW</text>
      <text x="698" y="50" text-anchor="middle" font-size="7.5" fill="#334155">/seller-hub-sync</text>
      <text x="698" y="64" text-anchor="middle" font-size="7.5" fill="#334155">Month + Overall KPIs</text>
      <text x="698" y="78" text-anchor="middle" font-size="7" fill="#be185d">Chart + Excel Export</text>
    </svg>
  </div>
  <p style="font-size:8px; color:#475569; margin-top:4px;"><strong>Zero Impact on Existing Data:</strong> The entire feature uses <strong>two new isolated Turso tables</strong> (<code>fk_ext_keys</code> and <code>fk_earnings_submissions</code>) and a dedicated folder (<code>flipkart-extension/</code>). It never modifies <code>orders</code>, <code>settlements</code>, <code>sku_costs</code>, <code>official-pnl</code>, or any Amazon tables.</p>
</div>

<div class="section">
  <h2><span class="pill">What&apos;s New</span> Complete Summary of Added Files &amp; Components</h2>
  <table>
    <thead>
      <tr>
        <th style="width:24%;">Layer</th>
        <th style="width:36%;">File / Folder</th>
        <th style="width:40%;">What It Does</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="b">Database Schema</td>
        <td><code>src/db/schema.ts</code><br/><code>src/lib/flipkart/ensure-ext-schema.ts</code></td>
        <td>Adds <code>fk_ext_keys</code> (hashed, revocable keys) and <code>fk_earnings_submissions</code> (pending/approved/rejected snapshots). Auto-creates tables safely in Turso.</td>
      </tr>
      <tr>
        <td class="b">Auth &amp; CORS</td>
        <td><code>src/lib/flipkart/ext-auth.ts</code><br/><code>src/proxy.ts</code></td>
        <td>Account-locked HMAC-SHA256 tokens (<code>nxfk_...</code>), SHA-256 hash lookup, scope check, optional <code>hideCostSheet</code>, and scoped CORS headers with <code>ETag</code> exposed.</td>
      </tr>
      <tr>
        <td class="b">Extension APIs</td>
        <td><code>/api/flipkart/extension/verify</code><br/><code>/api/flipkart/extension/net-earnings</code><br/><code>/api/flipkart/extension/sync-status</code><br/><code>/api/flipkart/extension/earnings-submit</code></td>
        <td>Verifies key, returns slim cached SKU P&amp;L + Ads payload (<code>orderRows</code> stripped for speed + <code>304 ETag</code>), tracks review status, and submits captured months with auto-diff vs. Nexton.</td>
      </tr>
      <tr>
        <td class="b">Portal Admin APIs</td>
        <td><code>/api/seller-hub-sync/keys</code><br/><code>/api/seller-hub-sync/submissions</code></td>
        <td>Generate, toggle scope/cost visibility, revoke keys; list pending/approved/history, Accept, Reject (with note), Approve All Pending, and delete history rows.</td>
      </tr>
      <tr>
        <td class="b">Portal UI Page</td>
        <td><code>src/app/seller-hub-sync/page.tsx</code><br/><code>src/components/AppShell.tsx</code></td>
        <td>New <strong>Seller Hub Sync</strong> sidebar item with 3 tabs: <strong>Review Queue</strong>, <strong>Approved Summary</strong> (month-wise + overall KPIs + bar chart + Excel export), and <strong>Manager Sync Keys</strong>.</td>
      </tr>
      <tr>
        <td class="b">Chrome Extension</td>
        <td><code>flipkart-extension/</code><br/>(MV3 Side Panel app)</td>
        <td><code>manifest.json</code>, <code>background.js</code>, <code>content/earnings-hook.js</code> (JSON hook), <code>content/seller-hub.js</code> (DOM scraper fallback), and full purple-themed Side Panel UI.</td>
      </tr>
    </tbody>
  </table>
</div>

<div class="section emerald">
  <h2><span class="pill green">Key Highlights</span> Speed, Security &amp; Usability Built In</h2>
  <div class="grid-3">
    <div class="card">
      <div class="lbl">Account-Locked Security</div>
      <div class="val">1 Key = 1 Store</div>
      <p style="font-size:7.6px; margin-top:2px;">Raw tokens are never stored in Turso (only SHA-256 hash). Revoke any manager key in 1 click. Supports <code>View + Submit</code> or <code>View Only</code>.</p>
    </div>
    <div class="card">
      <div class="lbl">Lightning-Fast Speed</div>
      <div class="val">ETag + Local Cache</div>
      <p style="font-size:7.6px; margin-top:2px;">Omits heavy <code>orderRows</code> (~10&times; smaller JSON), returns <code>304 Not Modified</code> when unchanged, and filters/sorts SKUs in memory in &lt;5ms.</p>
    </div>
    <div class="card">
      <div class="lbl">Safe Admin Review</div>
      <div class="val">No Blind Overwrites</div>
      <p style="font-size:7.6px; margin-top:2px;">Manager captures always land as <strong>Pending</strong> with automatic delta alerts against Nexton&apos;s own Net Sales &amp; Bank Settlement before approval.</p>
    </div>
  </div>
</div>

<!-- ==================== PAGE 2 ==================== -->
<div class="page-break"></div>

<div class="section violet">
  <h2><span class="pill">Testing Guide</span> Step-by-Step End-to-End Verification Checklist</h2>
  <p>Follow these 6 steps to test the complete workflow from Admin key creation through Chrome Extension capture, approval, and revocation:</p>

  <div class="card" style="margin-bottom:6px;">
    <h3><span class="step-num">1</span> Generate a Manager Sync Key in the Portal</h3>
    <ol>
      <li>Open your Nexton Portal and select the Flipkart account you want to sync (e.g., <strong>LEVELUP</strong>).</li>
      <li>Click <strong>Seller Hub Sync</strong> in the left sidebar (<code>/seller-hub-sync</code>).</li>
      <li>Open the <strong>Manager Sync Keys</strong> tab.</li>
      <li>Click <strong>Copy Portal URL</strong> (e.g., <code>http://localhost:3000</code> locally or your live Vercel URL).</li>
      <li>Enter a label (e.g., <code>Test Manager</code>), leave Scope as <strong>View SKU/Ads + Submit Earnings</strong> and leave <em>Hide COGS</em> unchecked (full numbers visible).</li>
      <li>Click <strong>Generate Sync Key</strong> and click <strong>Copy Key</strong> (<code>nxfk_...</code>). <em>Note: the full key is shown once for security.</em></li>
    </ol>
  </div>

  <div class="card" style="margin-bottom:6px;">
    <h3><span class="step-num">2</span> Load <code>flipkart-extension</code> in Google Chrome</h3>
    <ol>
      <li>Open a new tab and go to <code>chrome://extensions</code>.</li>
      <li>Turn ON <strong>Developer mode</strong> (top-right toggle).</li>
      <li>Click <strong>Load unpacked</strong> and select the folder <code>f:\\NEXTONEPL\\flipkart-extension</code>.</li>
      <li>Confirm the card <strong>Nexton P&amp;L — Flipkart Manager Sync &amp; Earnings v1.0.0</strong> loads with zero errors.</li>
      <li>Pin the extension icon to your Chrome toolbar and click it to open the <strong>Side Panel</strong>.</li>
    </ol>
  </div>

  <div class="card" style="margin-bottom:6px;">
    <h3><span class="step-num">3</span> Connect &amp; Verify SKU P&amp;L + Ads Views</h3>
    <ol>
      <li>Paste the <strong>Portal URL</strong> and <strong>Sync Key</strong> (<code>nxfk_...</code>) into the Side Panel and click <strong>Verify &amp; Connect</strong>.</li>
      <li>Verify the top badge shows your locked account name (e.g., <strong>LEVELUP</strong>) and <strong>Sync Enabled</strong>.</li>
      <li>Switch the month dropdown between <strong>All Loaded Periods</strong> and a specific month — verify KPIs (<code>Net Sales</code>, <code>Bank Cash</code>, <code>Ads Spend</code>, <code>Net Profit / Pre-COGS</code>) update immediately.</li>
      <li><strong>SKUs Tab:</strong> Test search (SKU/FSN/title), filter chips (<code>Profit</code>, <code>Loss</code>, <code>No Cost</code>, <code>Ret &gt;30%</code>), and sort dropdown (<code>Biggest Loss</code>, <code>Highest Profit</code>, <code>Highest Ads</code>).</li>
      <li><strong>Ads Tab:</strong> Toggle between <strong>By SKU</strong> and <strong>By Campaign</strong> and confirm spend, revenue, ROAS, TACoS, and verdicts (<code>SCALE</code>, <code>OPTIMIZE</code>, <code>STOP</code>, <code>MONITOR</code>) display cleanly.</li>
      <li>Click the <strong>Refresh (↻)</strong> button once — note the pill switches to <strong>Cached (Fast)</strong> when data is unchanged (ETag <code>304</code>).</li>
    </ol>
  </div>

  <div class="card" style="margin-bottom:6px;">
    <h3><span class="step-num">4</span> Capture &amp; Submit Seller Hub Earnings Summary</h3>
    <ol>
      <li>In Chrome, open Flipkart Seller Hub &rarr; <strong>Payments &rarr; Earnings Summary</strong> and switch to <strong>Tabular View</strong>.</li>
      <li><em>Important:</em> Refresh the Seller Hub tab once after installing the extension so content scripts attach.</li>
      <li>Open the extension&apos;s <strong>Sync</strong> tab and click <strong>Capture Current Month Tab</strong>.</li>
      <li>Verify the captured month appears under <strong>Ready to Submit</strong> with Net Sales, Bank Settlement, and Net Earnings.</li>
      <li>Repeat for 2&ndash;3 different months to queue multiple months, then click <strong>Submit to Portal for Review</strong>.</li>
      <li>Check <strong>Portal Review Status</strong> below — submitted months should immediately show <strong>PENDING</strong>.</li>
    </ol>
  </div>

  <div class="card" style="margin-bottom:6px;">
    <h3><span class="step-num">5</span> Admin Review, Approve / Reject &amp; Overall Dashboard</h3>
    <ol>
      <li>Return to Nexton Portal &rarr; <strong>Seller Hub Sync</strong> &rarr; <strong>Review Queue</strong>.</li>
      <li>Confirm each submitted month shows Gross Sales, Returns, Net Sales, Bank Settlement, Net Earnings, and <strong>&Delta; vs Nexton</strong> (plus a red <em>Delta Alert</em> badge if Bank Settlement differs by &gt;₹100 or Net Sales by &gt;₹500).</li>
      <li>Click <strong>Raw JSON</strong> to inspect the exact captured rows, then test <strong>Reject</strong> (with a note) on one test month and <strong>Accept</strong> on the others (or click <strong>Approve All Pending</strong>).</li>
      <li>In the extension&apos;s <strong>Sync</strong> tab, click <strong>Refresh</strong> under Review Status — verify the rejected month shows your exact admin note and accepted months show <strong>APPROVED</strong>.</li>
      <li>Open the <strong>Approved Summary</strong> tab on <code>/seller-hub-sync</code> to inspect Overall KPI totals, the Bar Chart, Month-by-Month table, and click <strong>Export Excel</strong>.</li>
    </ol>
  </div>

  <div class="card">
    <h3><span class="step-num">6</span> Test Key Revocation &amp; Optional Privacy Toggle</h3>
    <ol>
      <li>In <strong>Manager Sync Keys</strong>, click the <strong>Full Visible</strong> pill under <em>COGS Visibility</em> to toggle it to <strong>Hidden</strong> (verifies optional privacy control works anytime).</li>
      <li>Click <strong>Revoke</strong> on your test key, then click <strong>Refresh</strong> inside the extension — it should immediately reject access with <code>Sync key has been revoked</code>.</li>
    </ol>
  </div>
</div>

<div class="grid-2">
  <div class="section amber">
    <h2><span class="pill amber">Troubleshooting</span> Common Quick Fixes</h2>
    <ul>
      <li><strong>&ldquo;Refresh the Seller Hub tab once&rdquo;:</strong> Reload <code>seller.flipkart.com</code> after clicking Load Unpacked or updating the extension.</li>
      <li><strong>0 fields matched on capture:</strong> Ensure you are on <strong>Tabular View</strong> (not Graph View) inside Payments &rarr; Earnings Summary.</li>
      <li><strong>CORS / 401 on live Vercel:</strong> Verify the Portal URL has no trailing typo and the key starts with <code>nxfk_</code> and is not revoked.</li>
      <li><strong>Changed month shows &ldquo;Skipped unchanged&rdquo;:</strong> Delta hashing skips duplicate submissions that match an existing Pending/Approved snapshot.</li>
    </ul>
  </div>

  <div class="section slate">
    <h2><span class="pill slate">Notes</span> Deployment &amp; Next Phase</h2>
    <ul>
      <li><strong>Turso Tables:</strong> Auto-created via <code>ensureFkExtensionSchema()</code> on first API hit — no manual migration needed to start using immediately.</li>
      <li><strong>Amazon Untouched:</strong> Existing <code>extension/</code> and <code>/amazon/*</code> routes remain 100% isolated.</li>
      <li><strong>Phase 2 Ideas (Optional):</strong> On-page profit/loss badges directly inside Seller Hub Listings &amp; Ads tables, plus automated multi-month sweep button.</li>
    </ul>
  </div>
</div>

<div class="footer">
  <span><strong>Nexton P&amp;L</strong> &bull; Flipkart Manager Extension &amp; Seller Hub Sync Guide</span>
  <span>Folder: <code>flipkart-extension/</code> &bull; Portal: <code>/seller-hub-sync</code></span>
  <span>Generated 2026-12-23</span>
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

console.log("Generated PDF:", pdfPath, fs.statSync(pdfPath).size, "bytes");
