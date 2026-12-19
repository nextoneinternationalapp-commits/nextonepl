import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "cost-sheet-pnl-guide.html");
const pdfPath = path.resolve("Nexton_Cost_Sheet_Net_PnL_Calculation_Guide.pdf");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Nexton P&amp;L — Cost Sheet &amp; Net P&amp;L Calculation Technical Guide</title>
<style>
  @page {
    size: A4;
    margin: 9.5mm 10.5mm 10.5mm 10.5mm;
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
    font-size: 8.6px;
    line-height: 1.38;
  }

  /* Cover Hero */
  .hero {
    background: linear-gradient(135deg, #3b0764 0%, #6d28d9 52%, #0f766e 120%);
    color: #ffffff;
    border-radius: 13px;
    padding: 15px 19px;
    margin-bottom: 9px;
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-bottom: 7px;
  }
  .badge {
    display: inline-block;
    background: rgba(255, 255, 255, 0.18);
    border: 1px solid rgba(255, 255, 255, 0.34);
    border-radius: 999px;
    padding: 1.5px 8px;
    font-size: 7.2px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .hero h1 {
    margin: 0 0 4px 0;
    font-size: 16.5px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.18;
  }
  .hero p {
    margin: 0;
    font-size: 8.8px;
    color: #f3e8ff;
    max-width: 97%;
  }

  /* Cards & Sections */
  .section {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #fafbff;
    padding: 9px 11px;
    margin-bottom: 8px;
    page-break-inside: avoid;
  }
  .section.allow-break {
    page-break-inside: auto;
  }
  .section.violet {
    border-left: 4px solid #7c3aed;
    background: #f5f3ff;
    border-color: #ddd6fe;
  }
  .section.emerald {
    border-left: 4px solid #059669;
    background: #ecfdf5;
    border-color: #a7f3d0;
  }
  .section.amber {
    border-left: 4px solid #d97706;
    background: #fffbeb;
    border-color: #fde68a;
  }
  .section.slate {
    border-left: 4px solid #334155;
    background: #f8fafc;
    border-color: #cbd5e1;
  }

  h2 {
    margin: 0 0 5px 0;
    font-size: 10.8px;
    font-weight: 800;
    color: #4c1d95;
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .section.emerald h2 { color: #065f46; }
  .section.amber h2 { color: #92400e; }
  .section.slate h2 { color: #1e293b; }

  .step-pill {
    display: inline-block;
    background: #6d28d9;
    color: #fff;
    font-size: 7.2px;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: 999px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .step-pill.green { background: #059669; }
  .step-pill.amber { background: #d97706; }

  h3 {
    margin: 6px 0 3px 0;
    font-size: 9.1px;
    font-weight: 800;
    color: #1e1b4b;
  }
  p { margin: 0 0 4px 0; }
  ul, ol { margin: 2px 0 4px 0; padding-left: 14px; }
  li { margin-bottom: 2px; }

  /* Code blocks */
  pre {
    margin: 4px 0 5px 0;
    padding: 6.5px 9px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 7px;
    font-family: "Cascadia Code", "Consolas", "Courier New", monospace;
    font-size: 6.85px;
    line-height: 1.38;
    white-space: pre-wrap;
    word-break: break-word;
    page-break-inside: avoid;
    border: 1px solid #1e293b;
  }
  code {
    font-family: "Cascadia Code", "Consolas", "Courier New", monospace;
    font-size: 7.5px;
    background: #ede9fe;
    color: #4c1d95;
    padding: 0.5px 3px;
    border-radius: 3px;
  }
  pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    font-size: inherit;
  }
  .kw { color: #c4b5fd; font-weight: 600; }
  .fn { color: #67e8f9; }
  .str { color: #86efac; }
  .cm { color: #94a3b8; font-style: italic; }
  .num-c { color: #fcd34d; }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 4px 0 4px 0;
    font-size: 7.7px;
    background: #ffffff;
    border-radius: 7px;
    overflow: hidden;
    page-break-inside: avoid;
  }
  th {
    background: #4c1d95;
    color: #ffffff;
    text-align: left;
    padding: 4px 6px;
    font-weight: 700;
    font-size: 7.2px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  td {
    border-bottom: 1px solid #ede9fe;
    padding: 3.5px 6px;
    vertical-align: top;
  }
  tr:nth-child(even) td { background: #faf8ff; }
  .r { text-align: right; white-space: nowrap; }
  .b { font-weight: 700; }
  .pos { color: #047857; font-weight: 700; }
  .neg { color: #be123c; font-weight: 700; }

  /* Formula Box */
  .formula {
    background: #ffffff;
    border: 1.5px solid #c4b5fd;
    border-radius: 7px;
    padding: 5.5px 9px;
    margin: 4px 0;
    font-family: "Cascadia Code", "Consolas", monospace;
    font-size: 7.6px;
    color: #3b0764;
    font-weight: 700;
    page-break-inside: avoid;
  }
  .formula.green {
    border-color: #6ee7b7;
    color: #064e3b;
    background: #f0fdf4;
  }

  /* Grid Helpers */
  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .grid-3 {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 7px;
  }
  .mini-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 6px 8px;
    page-break-inside: avoid;
  }
  .mini-card .label {
    font-size: 6.9px;
    font-weight: 800;
    text-transform: uppercase;
    color: #64748b;
    margin-bottom: 1px;
  }
  .mini-card .val {
    font-size: 9.8px;
    font-weight: 800;
    color: #1e1b4b;
  }

  /* Diagram container */
  .diagram {
    background: #ffffff;
    border: 1px solid #ddd6fe;
    border-radius: 8px;
    padding: 6px;
    margin: 4px 0 3px 0;
    text-align: center;
  }

  .page-break { page-break-before: always; }

  .file-ref {
    font-size: 7px;
    color: #6d28d9;
    font-family: "Cascadia Code", "Consolas", monospace;
    font-weight: 600;
  }

  .footer {
    margin-top: 7px;
    padding-top: 5px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    font-size: 7.2px;
    color: #64748b;
  }
</style>
</head>
<body>

<!-- ==================== PAGE 1 ==================== -->
<div class="hero">
  <div class="badges">
    <span class="badge">Nexton P&amp;L System</span>
    <span class="badge">Technical Blueprint</span>
    <span class="badge">Cost Sheet &amp; Net P&amp;L Engine</span>
    <span class="badge">Turso LibSQL + Next.js 16</span>
  </div>
  <h1>Step-by-Step Guide: How Cost Sheet Uploading, Data Fetching &amp; Net P&amp;L Calculation Work</h1>
  <p>A complete end-to-end engineering &amp; formula walkthrough showing the exact TypeScript code, Excel/CSV column parsing, SQLite/Turso database tables, dated cost lookup, COGS, GST, Return/RTO loss, Ads allocation, and Net P&amp;L reconciliation inside Nexton P&amp;L.</p>
</div>

<!-- ARCHITECTURE DIAGRAM -->
<div class="section violet">
  <h2><span class="step-pill">Overview</span> End-to-End Cost Sheet &rarr; Net P&amp;L Data Pipeline</h2>
  <div class="diagram">
    <svg viewBox="0 0 760 112" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
        </marker>
      </defs>
      <!-- Box 1 -->
      <rect x="6" y="14" width="128" height="82" rx="10" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.5"/>
      <text x="70" y="34" text-anchor="middle" font-size="9" font-weight="800" fill="#4c1d95">1. INPUT FILES</text>
      <text x="70" y="50" text-anchor="middle" font-size="8" fill="#334155">Cost Sheet (.xlsx/.csv)</text>
      <text x="70" y="63" text-anchor="middle" font-size="8" fill="#334155">Orders Excel (.xlsx)</text>
      <text x="70" y="76" text-anchor="middle" font-size="8" fill="#334155">Payments &amp; Ads Reports</text>
      <text x="70" y="88" text-anchor="middle" font-size="7" fill="#6d28d9">/uploads or /cost-sheet</text>

      <line x1="134" y1="55" x2="156" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <!-- Box 2 -->
      <rect x="158" y="14" width="132" height="82" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
      <text x="224" y="34" text-anchor="middle" font-size="9" font-weight="800" fill="#065f46">2. PARSER</text>
      <text x="224" y="50" text-anchor="middle" font-size="8" fill="#334155">flipkart-parser.ts</text>
      <text x="224" y="63" text-anchor="middle" font-size="7.5" fill="#334155">Smart header detection</text>
      <text x="224" y="76" text-anchor="middle" font-size="7.5" fill="#334155">Alias column mapping</text>
      <text x="224" y="88" text-anchor="middle" font-size="7" fill="#047857">NormalizedCost[] output</text>

      <line x1="290" y1="55" x2="312" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <!-- Box 3 -->
      <rect x="314" y="14" width="132" height="82" rx="10" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5"/>
      <text x="380" y="34" text-anchor="middle" font-size="9" font-weight="800" fill="#1e40af">3. API &amp; TURSO DB</text>
      <text x="380" y="50" text-anchor="middle" font-size="7.5" fill="#334155">/api/uploads/ingest</text>
      <text x="380" y="63" text-anchor="middle" font-size="7.5" fill="#334155">/api/cost-sheet</text>
      <text x="380" y="76" text-anchor="middle" font-size="7.5" fill="#334155">sku_costs &amp; sku_aliases</text>
      <text x="380" y="88" text-anchor="middle" font-size="7" fill="#1d4ed8">Upsert + Cache Invalidate</text>

      <line x1="446" y1="55" x2="468" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <!-- Box 4 -->
      <rect x="470" y="14" width="140" height="82" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
      <text x="540" y="34" text-anchor="middle" font-size="9" font-weight="800" fill="#92400e">4. P&amp;L ENGINE</text>
      <text x="540" y="50" text-anchor="middle" font-size="8" fill="#334155">pnl-engine.ts</text>
      <text x="540" y="63" text-anchor="middle" font-size="7.5" fill="#334155">Dated cost + alias match</text>
      <text x="540" y="76" text-anchor="middle" font-size="7.5" fill="#334155">COGS + RetLoss + GST + Ads</text>
      <text x="540" y="88" text-anchor="middle" font-size="7" fill="#b45309">computeAccountPnl()</text>

      <line x1="610" y1="55" x2="632" y2="55" stroke="#7c3aed" stroke-width="1.8" marker-end="url(#arr)"/>

      <!-- Box 5 -->
      <rect x="634" y="14" width="120" height="82" rx="10" fill="#fdf2f8" stroke="#be185d" stroke-width="1.5"/>
      <text x="694" y="34" text-anchor="middle" font-size="9" font-weight="800" fill="#9d174d">5. UI &amp; REPORTS</text>
      <text x="694" y="50" text-anchor="middle" font-size="7.5" fill="#334155">/ (Dashboard)</text>
      <text x="694" y="63" text-anchor="middle" font-size="7.5" fill="#334155">/cohorts &amp; /pnl</text>
      <text x="694" y="76" text-anchor="middle" font-size="7.5" fill="#334155">/net-earnings</text>
      <text x="694" y="88" text-anchor="middle" font-size="7" fill="#be185d">SKU / FSN / Order P&amp;L</text>
    </svg>
  </div>
  <p style="font-size:8.6px; color:#475569; margin-top:4px;"><strong>Single-Source Principle:</strong> Every page (Dashboard, Monthly Cohorts, P&amp;L Analytics, Net Earnings &amp; Ads) reads from the <strong>exact same Turso database tables</strong> and runs through <strong><code>computeAccountPnl()</code></strong> in <code>src/lib/pnl-engine.ts</code>. Nothing is computed twice with conflicting formulas.</p>
</div>

<!-- STEP 1: DATABASE SCHEMA -->
<div class="section">
  <h2><span class="step-pill">Step 1</span> Database Schema — Where Cost Sheet &amp; Aliases Are Stored <span class="file-ref">src/db/schema.ts (lines 34–79)</span></h2>
  <p>Nexton stores Cost Sheet master data in two dedicated SQLite/Turso tables, isolated per seller account via <code>account_id</code>:</p>
  <table>
    <thead>
      <tr>
        <th style="width:22%;">Column (<code>sku_costs</code>)</th>
        <th style="width:12%;">Type</th>
        <th style="width:11%;">Default</th>
        <th>How It Is Used in Net P&amp;L Calculation</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>sku</code></td><td>TEXT</td><td>Required</td><td>Seller SKU key (normalized lowercase + trimmed during matching).</td></tr>
      <tr><td><code>product_name</code></td><td>TEXT</td><td><code>null</code></td><td>Display title (falls back to Orders Excel <code>product_title</code> if empty).</td></tr>
      <tr><td><code>product_cost</code></td><td>REAL</td><td><code>0</code></td><td>Base purchase price per unit. <strong>Must be &gt; 0</strong> for a SKU to count as &ldquo;costed&rdquo;.</td></tr>
      <tr><td><code>packaging_cost</code></td><td>REAL</td><td><code>0</code></td><td>Box, polybag, tape, bubble wrap cost per delivered unit.</td></tr>
      <tr><td><code>freight_in</code>, <code>labour_cost</code>, <code>other_cost</code></td><td>REAL</td><td><code>null / 0</code></td><td>Optional inbound freight, labour &amp; misc. unit costs summed into <code>extraUnitCost</code>.</td></tr>
      <tr><td><code>selling_gst_pct</code></td><td>REAL</td><td><code>18</code></td><td>Output GST % on customer Net Sales (used as inclusive rate: <code>gst / (100 + gst)</code>).</td></tr>
      <tr><td><code>purchase_gst_pct</code></td><td>REAL</td><td><code>18</code></td><td>GST % on product purchase (used when stripping/adding GST &amp; ITC estimate).</td></tr>
      <tr><td><code>packaging_gst_pct</code></td><td>REAL</td><td><code>18</code></td><td>GST % on packaging material (used for UI total tax &amp; input GST credit estimate).</td></tr>
      <tr><td><code>is_cost_with_gst</code></td><td>BOOLEAN</td><td><code>false</code></td><td><code>true</code> = <code>product_cost</code> already includes GST; <code>false</code> = GST is exclusive.</td></tr>
      <tr><td><code>return_loss_pct</code></td><td>REAL</td><td><code>0</code></td><td>% of product + extra unit cost lost on RTO / Customer Returns (e.g., <code>10</code> = 10% damage).</td></tr>
      <tr><td><code>rto_packaging_loss</code></td><td>REAL</td><td><code>0</code></td><td>Flat packaging cost lost per returned / RTO unit.</td></tr>
      <tr><td><code>actual_weight_grams</code></td><td>REAL</td><td><code>null</code></td><td>Used to flag shipping weight overcharges (<code>chargedWeight &gt; actual + 50g</code>).</td></tr>
      <tr><td><code>valid_from</code>, <code>valid_to</code></td><td>TEXT</td><td><code>null</code></td><td>Optional <code>YYYY-MM-DD</code> dates enabling <strong>dated cost history</strong> per SKU.</td></tr>
    </tbody>
  </table>
  <p style="margin-top:4px;"><strong><code>sku_aliases</code> Table:</strong> Maps variant SKUs (e.g. <code>SKU-A-SHOPSY</code>) to one canonical Cost Sheet SKU (<code>SKU-A</code>) with a unique index on <code>(account_id, alias_sku)</code>, so one cost row covers both Flipkart and Shopsy listings.</p>
</div>

<!-- STEP 2: PARSING & UPLOADING -->
<div class="page-break"></div>
<div class="section emerald">
  <h2><span class="step-pill green">Step 2</span> How Cost Sheet Uploading &amp; Parsing Work (3 Entry Paths)</h2>
  <div class="grid-3" style="margin-bottom:6px;">
    <div class="mini-card">
      <div class="label">Path A — Uploads Page</div>
      <div class="val" style="font-size:9.2px;"><code>/uploads</code></div>
      <p style="font-size:8px; margin-top:3px;">Drag-and-drop any <code>.xlsx/.xls/.csv</code>. Auto-detected by headers (<code>product cost</code>, <code>packaging cost</code>) via <code>detectUploadTypeFromWorkbook()</code>, parsed client-side, then sent to <code>POST /api/uploads/ingest</code>.</p>
    </div>
    <div class="mini-card">
      <div class="label">Path B — Cost Sheet Page</div>
      <div class="val" style="font-size:9.2px;"><code>/cost-sheet</code></div>
      <p style="font-size:8px; margin-top:3px;"><strong>Direct Upload</strong> optimistically merges rows into the UI table in 0ms and posts to <code>POST /api/uploads/ingest</code>. Inline manual edits, Excel paste, or bulk updates save via <code>POST /api/cost-sheet</code>.</p>
    </div>
    <div class="mini-card">
      <div class="label">Path C — Auto-Discovery</div>
      <div class="val" style="font-size:9.2px;"><code>Sync / Ingest</code></div>
      <p style="font-size:8px; margin-top:3px;">Whenever Orders/Ads are uploaded, <code>ensureSkusInCostSheet()</code> inserts missing SKUs with <code>productCost = 0</code>. Clicking <strong>Sync SKUs</strong> calls <code>POST /api/cost-sheet/sync</code> to add any new Order SKUs.</p>
    </div>
  </div>

  <h3>2.1 Smart Header &amp; Column Mapping <span class="file-ref">src/lib/flipkart-parser.ts (lines 1155–1191)</span></h3>
  <p>The parser uses <code>fixSheetRef()</code> (to repair broken Excel <code>&lt;dimension ref=&quot;A1:Z1&quot;/&gt;</code> metadata) and <code>sheetToRowsSmart()</code> to locate the real header row in the first 12 rows. Column names are matched case-insensitively with flexible aliases:</p>
<pre><code><span class="kw">const</span> costs: NormalizedCost[] = (best?.normRows ?? [])
  .<span class="fn">filter</span>((r) =&gt; <span class="fn">cleanSku</span>(<span class="fn">pick</span>(r, [<span class="str">"sku"</span>, <span class="str">"sku id"</span>, <span class="str">"seller sku"</span>])) !== <span class="str">""</span>)
  .<span class="fn">map</span>((r) =&gt; ({
    sku:              <span class="fn">cleanSku</span>(<span class="fn">pick</span>(r, [<span class="str">"sku"</span>, <span class="str">"sku id"</span>, <span class="str">"seller sku"</span>])),
    productName:      <span class="fn">str</span>(<span class="fn">pick</span>(r, [<span class="str">"product name"</span>, <span class="str">"name"</span>, <span class="str">"item name"</span>])) || <span class="kw">null</span>,
    productCost:      <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"product cost"</span>, <span class="str">"cogs"</span>, <span class="str">"purchase price"</span>, <span class="str">"cost price"</span>, <span class="str">"landing cost"</span>]) ?? <span class="num-c">0</span>),
    packagingCost:    <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"packaging cost"</span>, <span class="str">"packing cost"</span>]) ?? <span class="num-c">0</span>),
    freightIn:        <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"freight in"</span>, <span class="str">"inward freight"</span>, <span class="str">"freight"</span>, <span class="str">"shipping in"</span>]) ?? <span class="num-c">0</span>),
    labourCost:       <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"labour"</span>, <span class="str">"labor"</span>, <span class="str">"labour cost"</span>]) ?? <span class="num-c">0</span>),
    otherCost:        <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"other cost"</span>, <span class="str">"misc cost"</span>]) ?? <span class="num-c">0</span>),
    sellingGstPct:    <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"selling gst"</span>, <span class="str">"selling gst pct"</span>, <span class="str">"selling gst %"</span>]) ?? <span class="num-c">18</span>),
    purchaseGstPct:   <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"purchase gst"</span>, <span class="str">"gst"</span>, <span class="str">"purchase gst %"</span>, <span class="str">"gst %"</span>]) ?? <span class="num-c">18</span>),
    packagingGstPct:  <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"packaging gst"</span>, <span class="str">"packaging gst %"</span>]) ?? <span class="num-c">18</span>),
    isCostWithGst:    [<span class="str">"yes"</span>, <span class="str">"true"</span>, <span class="str">"1"</span>, <span class="str">"y"</span>].<span class="fn">includes</span>(<span class="fn">str</span>(<span class="fn">pick</span>(r, [<span class="str">"is cost with gst"</span>, <span class="str">"cost with gst"</span>])).<span class="fn">toLowerCase</span>()),
    returnLossPct:    <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"return loss"</span>, <span class="str">"return loss %"</span>]) ?? <span class="num-c">0</span>),
    rtoPackagingLoss: <span class="fn">num</span>(<span class="fn">pick</span>(r, [<span class="str">"rto packaging loss"</span>, <span class="str">"rto loss"</span>]) ?? <span class="num-c">0</span>),
    actualWeightGrams: <span class="fn">pick</span>(r, [<span class="str">"actual weight"</span>, <span class="str">"weight (g)"</span>]) !== <span class="kw">undefined</span> ? <span class="fn">num</span>(...) : <span class="kw">null</span>,
    validFrom:        <span class="fn">normalizeDate</span>(<span class="fn">pick</span>(r, [<span class="str">"valid from"</span>, <span class="str">"effective from"</span>, <span class="str">"cost from"</span>])) || <span class="kw">null</span>,
    validTo:          <span class="fn">normalizeDate</span>(<span class="fn">pick</span>(r, [<span class="str">"valid to"</span>, <span class="str">"effective to"</span>, <span class="str">"cost to"</span>])) || <span class="kw">null</span>,
  }));</code></pre>

  <h3>2.2 Upsert, Deduplication &amp; Cache Invalidation <span class="file-ref">src/app/api/uploads/ingest/route.ts (lines 781–831)</span></h3>
  <p>Both <code>/api/uploads/ingest</code> and <code>/api/cost-sheet</code> build a composite key per SKU + date window so re-uploading updates existing costs without duplicating rows, and then immediately clears the 25-second P&amp;L cache:</p>
<pre><code><span class="cm">// Composite uniqueness key allows dated cost history for the same SKU</span>
<span class="kw">const</span> costKey = (sku, vf, vt) =&gt; <span class="str">\`\${normSku(sku)}|\${vf ?? ""}|\${vt ?? ""}\`</span>;
<span class="kw">const</span> existingMap = <span class="kw">new</span> <span class="fn">Map</span>(existingRows.<span class="fn">map</span>((r) =&gt; [<span class="fn">costKey</span>(r.sku, r.validFrom, r.validTo), r.id]));

<span class="kw">for</span> (<span class="kw">const</span> c <span class="kw">of</span> incoming) {
  <span class="kw">const</span> k = <span class="fn">costKey</span>(c.sku, c.validFrom, c.validTo);
  <span class="kw">const</span> existingId = existingMap.<span class="fn">get</span>(k);
  <span class="kw">if</span> (existingId) { toUpdate.<span class="fn">push</span>({ id: existingId, data: c }); } <span class="cm">// UPDATE via db.batch (100/batch)</span>
  <span class="kw">else</span>            { toInsert.<span class="fn">push</span>({ id: crypto.<span class="fn">randomUUID</span>(), accountId, ...c }); } <span class="cm">// INSERT (80/batch)</span>
}
<span class="fn">invalidateAccountRawCache</span>(accountId); <span class="cm">// Forces Dashboard / P&amp;L / Cohorts to recompute immediately</span></code></pre>
</div>

<!-- ==================== PAGE 2 ==================== -->

<!-- STEP 3: DATA FETCHING & MATCHING -->
<div class="section">
  <h2><span class="step-pill">Step 3</span> Fetching Data, SKU Aliasing &amp; Date-Aware Cost Lookup <span class="file-ref">src/lib/pnl-engine.ts</span></h2>
  <p>When any page calls <code>/api/pnl</code>, <code>/api/cohorts</code>, or <code>/api/net-earnings</code>, the engine executes <code>fetchAccountRawData(accountId)</code>:</p>
  <ol>
    <li><strong>Fast In-Memory Cache (25s TTL):</strong> Returns cached account arrays if fresh (<code>RAW_CACHE_TTL_MS = 25_000</code>). Any upload, cost save, delete, or reset calls <code>invalidateAccountRawCache(accountId)</code>.</li>
    <li><strong>Parallel Turso SQL Fetch (<code>Promise.all</code>):</strong> Fetches 7 tables concurrently — <code>orders</code>, <code>settlements</code>, <code>sku_costs</code>, <code>ads_reports</code>, <code>sku_aliases</code>, <code>fk_account_adjustments</code>, and <code>fk_ad_orders</code> — projecting only required columns (skipping large <code>rawJson</code> blobs).</li>
    <li><strong>SKU Normalization &amp; Alias Resolution:</strong> Every SKU is cleaned with <code>normSku()</code> (strips surrounding quotes <code>&quot;</code>, strips <code>SKU:</code> prefix, trims, lowercases) and passed through <code>aliasMap</code> so Shopsy/variant SKUs automatically inherit the canonical SKU&rsquo;s cost.</li>
    <li><strong>Order Deduplication:</strong> Physical orders are deduplicated by normalized <code>orderItemId</code> so overlapping <code>Orders.xlsx</code> + <code>Payments.xlsx</code> uploads never double-count quantities or sales.</li>
  </ol>

  <h3>3.1 Exact Date-Aware Cost Lookup Code <span class="file-ref">src/lib/pnl-engine.ts (lines 571–605)</span></h3>
<pre><code><span class="cm">// Multiple rows per SKU are supported via validFrom / validTo (dated cost history)</span>
<span class="kw">const</span> <span class="fn">getCostForSkuDate</span> = (sku: string, date: string | <span class="kw">null</span> | <span class="kw">undefined</span>) =&gt; {
  <span class="kw">const</span> arr = costBySku.<span class="fn">get</span>(sku);
  <span class="kw">if</span> (!arr || arr.length === <span class="num-c">0</span>) <span class="kw">return undefined</span>;
  <span class="kw">const</span> d = (date || <span class="str">""</span>).<span class="fn">slice</span>(<span class="num-c">0</span>, <span class="num-c">10</span>); <span class="cm">// YYYY-MM-DD (orderDate)</span>

  <span class="kw">if</span> (d &amp;&amp; arr.<span class="fn">some</span>((x) =&gt; x.validFrom || x.validTo)) {
    <span class="kw">const</span> <span class="fn">inRange</span> = (x) =&gt; (!x.validFrom || x.validFrom &lt;= d) &amp;&amp; (!x.validTo || d &lt;= x.validTo);
    <span class="cm">// Prefer an explicit dated row matching orderDate; fall back to undated row if none match</span>
    <span class="kw">const</span> match =
      arr.<span class="fn">find</span>((x) =&gt; (x.validFrom || x.validTo) &amp;&amp; <span class="fn">inRange</span>(x)) ??
      arr.<span class="fn">find</span>((x) =&gt; !x.validFrom &amp;&amp; !x.validTo);
    <span class="kw">if</span> (match) <span class="kw">return</span> match;
  }
  <span class="kw">return</span> costMap.<span class="fn">get</span>(sku); <span class="cm">// Latest row sorted by validFrom DESC</span>
};

<span class="cm">// Critical guard: productCost = 0 is treated as "UNCOSTED" (no fake 100% profit!)</span>
<span class="kw">const</span> rawCost = <span class="fn">getCostForSkuDate</span>(skuKey, o.orderDate);
<span class="kw">const</span> cost = rawCost &amp;&amp; rawCost.productCost &gt; <span class="num-c">0</span> ? rawCost : <span class="kw">undefined</span>;</code></pre>
</div>

<!-- STEP 4: CORE FORMULAS -->
<div class="page-break"></div>
<div class="section violet">
  <h2><span class="step-pill">Step 4</span> Step-by-Step Net P&amp;L Formulas &amp; Engine Code <span class="file-ref">src/lib/pnl-engine.ts (lines 838–1022)</span></h2>

  <h3>4.1 Sales Calculation (Per Order Item)</h3>
  <p>For settled items (or in <code>settlement</code> mode), Nexton uses Flipkart&rsquo;s <strong>actual settlement money fields</strong>; for unsettled orders, it falls back to <code>Orders</code> Excel:</p>
  <div class="formula">
    settleOfferAdj = totalOfferAmount + myShare + offerAdjustments + customerAddons<br/>
    itemGross      = settledSale + (settleOfferAdj &gt; 0 ? settleOfferAdj : 0)<br/>
    itemReturn     = |settledRefund| + (settleOfferAdj &lt; 0 ? |settleOfferAdj| : 0)<br/>
    orderNetSales  = itemGross - itemReturn
  </div>

  <h3>4.2 Cost Sheet &rarr; Base Product Cost &amp; Landed Unit Cost</h3>
  <p>The engine normalizes <code>productCost</code> according to the GST toggle (<code>includeTax</code>, default <code>false</code> = Excl. GST) and <code>isCostWithGst</code>, then adds packaging, inbound freight, labour, and other unit costs:</p>
<pre><code><span class="cm">// Only charge COGS when order has sales/return/settlement evidence (prevents fake COGS on zero rows)</span>
<span class="kw">if</span> (cost &amp;&amp; row.cogs !== <span class="kw">null</span> &amp;&amp; (hasSaleOrReturn || Boolean(settle))) {
  <span class="kw">const</span> baseProduct =
    includeTax &amp;&amp; !cost.isCostWithGst
      ? cost.productCost * (<span class="num-c">1</span> + cost.purchaseGstPct / <span class="num-c">100</span>)   <span class="cm">// Add GST</span>
      : !includeTax &amp;&amp; cost.isCostWithGst
      ? cost.productCost / (<span class="num-c">1</span> + cost.purchaseGstPct / <span class="num-c">100</span>)   <span class="cm">// Strip GST</span>
      : cost.productCost;                                       <span class="cm">// Already matches mode</span>

  <span class="kw">const</span> extraUnitCost = (cost.freightIn || <span class="num-c">0</span>) + (cost.labourCost || <span class="num-c">0</span>) + (cost.otherCost || <span class="num-c">0</span>);
  <span class="kw">const</span> landedUnit    = baseProduct + cost.packagingCost + extraUnitCost;</code></pre>

  <h3>4.3 Per-Order COGS &amp; Return / RTO Loss by Order Status</h3>
  <table>
    <thead>
      <tr>
        <th style="width:26%;">Order Status</th>
        <th>Exact Formula</th>
        <th style="width:30%;">Notes</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>DELIVERED</code> / <code>REPLACEMENT</code><br/><span style="font-size:7.3px; color:#64748b;">(with <code>grossSales &gt; 0</code>)</span></td>
        <td><code>orderCogs = landedUnit &times; quantity</code></td>
        <td>Full product + packaging + freight + labour + other cost charged.</td>
      </tr>
      <tr>
        <td><code>RTO</code> / <code>RETURNED</code> / <code>RETURN</code> / <code>RETURN_REQUESTED</code></td>
        <td><code>productLoss = baseProduct &times; (returnLossPct / 100)</code><br/><code>extraLoss = extraUnitCost &times; (returnLossPct / 100)</code><br/><code>orderCogs = (productLoss + rtoPackagingLoss + extraLoss) &times; quantity</code></td>
        <td>Conservative return damage/loss only. Also tracked visibly in <code>row.returnLoss</code> (already inside <code>row.cogs</code>, never double-counted).</td>
      </tr>
      <tr>
        <td><code>CANCELLED</code></td>
        <td><code>orderCogs = 0</code></td>
        <td>Pre-dispatch cancelled orders never leave warehouse &rarr; ₹0 product loss.</td>
      </tr>
    </tbody>
  </table>

  <h3>4.4 Output GST &amp; Informational Input GST Credit</h3>
<pre><code><span class="cm">// Output GST extracted inclusively from Accounted Net Sales</span>
<span class="kw">const</span> itemOutGst = orderNetSales !== <span class="num-c">0</span> &amp;&amp; sellingGstPct &gt; <span class="num-c">0</span>
  ? orderNetSales * (sellingGstPct / (<span class="num-c">100</span> + sellingGstPct))
  : <span class="num-c">0</span>;
row.estimatedOutputGst += itemOutGst;

<span class="cm">// Informational Input GST Credit (Purchase + Packaging + MP Fee GST + Ads GST)</span>
<span class="kw">if</span> (orderCogs &gt; <span class="num-c">0</span>) {
  row.estimatedInputGstCredit += productComponent   * (purchaseGstPct  / (<span class="num-c">100</span> + purchaseGstPct));
  row.estimatedInputGstCredit += packagingComponent * (packagingGstPct / (<span class="num-c">100</span> + packagingGstPct));
}
<span class="cm">// After SKU ads allocation:</span>
row.estimatedOutputGst = Math.<span class="fn">max</span>(<span class="num-c">0</span>, row.estimatedOutputGst);
row.estimatedInputGstCredit += (row.flipkartGstCredit || <span class="num-c">0</span>) + (row.adGstCredit || <span class="num-c">0</span>);</code></pre>

  <h3>4.5 Ads Spend Allocation (<code>sku</code> mode vs <code>payment</code> mode)</h3>
  <ul>
    <li><strong><code>sku</code> mode (default):</strong> Each SKU receives its direct <strong>PLA Consolidated FSN</strong> ad spend (<code>ad.spend * skuScale</code>, where <code>skuScale = 1</code> normally or <code>settled / active</code> in Settled-Only Mode). Any account-level <strong>PCA</strong> ads or orphan-SKU ads (whose SKU had no orders in that period) are pooled into <code>unattributedAds</code> and distributed proportionally by each SKU&rsquo;s positive <code>netSales</code> share so <strong>no rupee of ads is lost</strong>.</li>
    <li><strong><code>payment</code> mode:</strong> Spreads <code>totalAccountAds</code> across all SKUs proportionally by positive <code>netSales</code> share.</li>
  </ul>

  <h3>4.6 Tax Credits &amp; Final Verified Net P&amp;L Formula</h3>
  <p>In Flipkart&rsquo;s Settlement Excel, <code>tcs</code> and <code>tds</code> are stored as negative deductions, while <code>flipkartGstCredit</code> (<code>gstOnFees</code>) is negated on parse so it is positive. Combining them yields the recoverable tax credits:</p>
  <div class="formula green">
    taxCredits = -(row.tcs || 0) - (row.tds || 0) + (row.flipkartGstCredit || 0)<br/><br/>
    row.netPnl = (row.cogs !== null)<br/>
    &nbsp;&nbsp;? row.netSettlement + taxCredits - row.estimatedOutputGst - row.adsCost - row.cogs<br/>
    &nbsp;&nbsp;: null&nbsp;&nbsp;<span style="color:#64748b; font-weight:500;">// Missing Cost Sheet = null (never shown as fake ₹0 COGS profit!)</span>
  </div>
  <p style="font-size:8.6px; color:#475569;"><strong>Account Totals Layer (Bank Cash &amp; Actual Earnings):</strong> Alongside Verified Net Profit (for costed SKUs), the engine also computes passbook-reconciled account totals using <code>fk_account_adjustments</code> (Wallet Ads, Ads GST, Fines, Storage/Recall, Non-Order SPF):</p>
  <div class="formula">
    actualBankCash = summary.netSettlement + accountAdjustmentsTotal<br/>
    actualEarnings = actualBankCash + orderTaxCredits + accountTaxCredits&nbsp;&nbsp;<span style="color:#64748b; font-weight:500;">(Pre-COGS, matches Seller Hub)</span>
  </div>
</div>

<!-- ==================== PAGE 3 ==================== -->
<div class="page-break"></div>

<!-- STEP 5: COMPLETE WORKED NUMERICAL EXAMPLE -->
<div class="section emerald">
  <h2><span class="step-pill green">Step 5</span> Complete Worked Example — From Cost Sheet Row to Final Net P&amp;L</h2>
  <p>Suppose you upload a Cost Sheet row for <strong><code>SKU-OIL-1L</code></strong> with 2 orders in October: <strong>1 Delivered</strong> (₹1,000) and <strong>1 Returned</strong> (₹1,000), plus <strong>₹50.00</strong> PLA Ad Spend (<code>includeTax = false</code>).</p>

  <div class="grid-2">
    <div class="mini-card">
      <div class="label">Cost Sheet Inputs (<code>sku_costs</code>)</div>
      <table style="margin:4px 0 0 0; font-size:8px;">
        <tbody>
          <tr><td><code>product_cost</code> (Excl. GST)</td><td class="r b">₹300.00</td></tr>
          <tr><td><code>is_cost_with_gst</code></td><td class="r b">No (<code>false</code>)</td></tr>
          <tr><td><code>packaging_cost</code></td><td class="r b">₹20.00</td></tr>
          <tr><td><code>freight_in</code> + <code>labour</code> + <code>other</code></td><td class="r b">₹10 + ₹5 + ₹5 = ₹20.00</td></tr>
          <tr><td><code>selling_gst_pct</code> / <code>purchase_gst_pct</code></td><td class="r b">18% / 18%</td></tr>
          <tr><td><code>return_loss_pct</code></td><td class="r b">10%</td></tr>
          <tr><td><code>rto_packaging_loss</code></td><td class="r b">₹15.00</td></tr>
        </tbody>
      </table>
    </div>

    <div class="mini-card">
      <div class="label">Derived Unit Cost (Engine Step 4.2)</div>
      <table style="margin:4px 0 0 0; font-size:8px;">
        <tbody>
          <tr><td><code>baseProduct</code> (Excl. GST)</td><td class="r b">₹300.00</td></tr>
          <tr><td><code>packagingCost</code></td><td class="r b">₹20.00</td></tr>
          <tr><td><code>extraUnitCost</code> (10+5+5)</td><td class="r b">₹20.00</td></tr>
          <tr style="background:#ecfdf5;"><td class="b"><code>landedUnit</code> (Delivered)</td><td class="r pos">₹340.00</td></tr>
          <tr><td>Return Product Loss (10% &times; ₹300)</td><td class="r b">₹30.00</td></tr>
          <tr><td>Return Extra Loss (10% &times; ₹20)</td><td class="r b">₹2.00</td></tr>
          <tr style="background:#fffbeb;"><td class="b">Return Unit Loss (30+15+2)</td><td class="r neg">₹47.00</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <h3>Order-by-Order &amp; Final SKU Net P&amp;L Reconciliation</h3>
  <table>
    <thead>
      <tr>
        <th style="width:28%;">Calculation Step</th>
        <th class="r" style="width:18%;">Order 1 (DELIVERED)</th>
        <th class="r" style="width:18%;">Order 2 (RETURNED)</th>
        <th class="r" style="width:18%;">SKU Total</th>
        <th style="width:18%;">Formula Used</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Net Sales (<code>orderNetSales</code>)</td><td class="r">₹1,000.00</td><td class="r">₹0.00</td><td class="r b">₹1,000.00</td><td>Sale &minus; Refund &plusmn; Offers</td></tr>
      <tr><td>Bank Settlement (<code>settlementValue</code>)</td><td class="r">₹820.00</td><td class="r neg">&minus;₹118.00</td><td class="r b">₹702.00</td><td>From Payments Excel</td></tr>
      <tr><td>(+) Recoverable Tax Credits</td><td class="r pos">+₹30.00</td><td class="r pos">+₹18.00</td><td class="r pos">+₹48.00</td><td><code>-tcs - tds + gstOnFees</code></td></tr>
      <tr><td>(&minus;) Output GST (18% inclusive)</td><td class="r neg">&minus;₹152.54</td><td class="r">₹0.00</td><td class="r neg">&minus;₹152.54</td><td><code>1000 &times; (18 / 118)</code></td></tr>
      <tr><td>(&minus;) PLA Ad Spend</td><td class="r">&mdash;</td><td class="r">&mdash;</td><td class="r neg">&minus;₹50.00</td><td>Direct SKU Ads</td></tr>
      <tr><td>(&minus;) COGS (incl. Return Loss)</td><td class="r neg">&minus;₹340.00</td><td class="r neg">&minus;₹47.00</td><td class="r neg">&minus;₹387.00</td><td><code>landedUnit</code> / Return Loss</td></tr>
      <tr style="background:#ecfdf5; font-size:9.3px;">
        <td class="b"><strong>VERIFIED NET P&amp;L</strong></td>
        <td class="r b">₹357.46 (pre-ads)</td>
        <td class="r neg">&minus;₹147.00 (pre-ads)</td>
        <td class="r pos"><strong>+₹160.46 (16.0%)</strong></td>
        <td><code>702+48-152.54-50-387</code></td>
      </tr>
    </tbody>
  </table>
  <p style="font-size:8px; color:#065f46;"><strong>Check:</strong> <code>702.00 + 48.00 = 750.00</code> &rarr; <code>750.00 &minus; 152.54 = 597.46</code> &rarr; <code>597.46 &minus; 50.00 = 547.46</code> &rarr; <code>547.46 &minus; 387.00 = <strong>₹160.46</strong></code> (exact to the paisa!). Inside <code>/net-earnings</code>, the same SKU ads (<code>₹50</code>) are also allocated back down to orders so <code>sum(order.netProfit) === sku.netPnl</code>.</p>
</div>

<!-- STEP 6: COST SHEET UI PREVIEW VS ENGINE & ORDER RECONCILIATION -->
<div class="grid-2">
  <div class="section amber">
    <h2><span class="step-pill amber">Step 6</span> Cost Sheet UI Preview Formula <span class="file-ref">cost-sheet/page.tsx</span></h2>
    <p>Inside the Cost Sheet table itself, each row displays a live <code>totalTax</code> and <code>totalCost</code> preview using <code>calcTotals()</code>:</p>
<pre><code><span class="kw">const</span> prodBase = item.isCostWithGst
  ? item.productCost / (<span class="num-c">1</span> + item.purchaseGstPct / <span class="num-c">100</span>)
  : item.productCost;
<span class="kw">const</span> prodTax = item.isCostWithGst
  ? item.productCost - prodBase
  : item.productCost * (item.purchaseGstPct / <span class="num-c">100</span>);
<span class="kw">const</span> pkgTax    = item.packagingCost * (item.packagingGstPct / <span class="num-c">100</span>);
<span class="kw">const</span> totalTax  = prodTax + pkgTax;
<span class="kw">const</span> extraCost = freightIn + labourCost + otherCost;
<span class="kw">const</span> totalCost = prodBase + packagingCost + extraCost + totalTax;</code></pre>
    <p style="font-size:8.2px;"><strong>Smart Note:</strong> The UI preview shows the <em>GST-inclusive landed cost</em> so sellers see their real out-of-pocket invoice price, while the P&amp;L engine automatically respects <code>includeTax</code> so GST is never double-charged.</p>
  </div>

  <div class="section slate">
    <h2><span class="step-pill" style="background:#334155;">Step 7</span> Edge-Case &amp; Accuracy Protections</h2>
    <ul style="font-size:8.5px;">
      <li><strong>No Fake Profit on Missing Costs:</strong> SKUs with <code>productCost === 0</code> keep <code>cogs = null</code> and <code>netPnl = null</code>. Summary separates <code>verifiedNetProfit</code> (costed SKUs) from <code>uncostedProfitBeforeCogs</code>.</li>
      <li><strong>No Double-Counting Return Loss:</strong> <code>row.returnLoss</code> is reported separately for transparency, but is already inside <code>row.cogs</code> — <code>netPnlAfterLoss === netPnl</code>.</li>
      <li><strong>Zero-Sale Protection:</strong> Cashback-only rows with no sales or settlement do not trigger fake COGS.</li>
      <li><strong>Output GST Clamping:</strong> If heavy returns push a SKU&rsquo;s total Net Sales &le; 0, <code>row.estimatedOutputGst</code> is clamped to <code>0</code> (never negative tax charge).</li>
      <li><strong>Order-Level Exactness (<code>net-earnings-engine.ts</code>):</strong> Clamped Output GST and SKU Ads (including Campaign Order Report Paid vs. Organic splits) reconcile back to <code>sku.netPnl</code> with <strong>₹0.00 drift</strong>.</li>
      <li><strong>Instant Refresh:</strong> Every Cost Sheet upload, edit, sync, or delete calls <code>invalidateAccountRawCache(accountId)</code>.</li>
    </ul>
  </div>
</div>

<!-- QUICK REFERENCE: SUMMARY AGGREGATION & FILE MAP -->
<div class="section">
  <h2><span class="step-pill">Reference</span> Account Summary Rollup &amp; Exact Source Code File Map</h2>
  <p>After computing every SKU row, <code>computeAccountPnl()</code> sums across <code>filteredRows</code> (filtered by <code>verifiedCostOnly</code> when toggled):</p>
  <div class="grid-2" style="margin-bottom:6px;">
    <div class="formula" style="margin:0; font-size:7.9px;">
      costedSkuCount   = count(r.cogs !== null)<br/>
      uncostedSkuCount = count(r.cogs === null)<br/>
      costCoveragePct  = (costedSkus / totalSkus) &times; 100<br/>
      verifiedNetProfit = &Sigma; r.netPnl (costed SKUs only)<br/>
      uncostedProfitBeforeCogs = &Sigma;(uncostedSettlement - uncostedAds)
    </div>
    <table style="margin:0; font-size:7.9px;">
      <thead>
        <tr><th>Responsibility</th><th>File Path</th></tr>
      </thead>
      <tbody>
        <tr><td>DB Tables (<code>sku_costs</code>, <code>sku_aliases</code>)</td><td><code>src/db/schema.ts</code></td></tr>
        <tr><td>Excel/CSV Header Parser</td><td><code>src/lib/flipkart-parser.ts</code></td></tr>
        <tr><td>Bulk Upload Upsert + Auto-Discover</td><td><code>src/app/api/uploads/ingest/route.ts</code></td></tr>
        <tr><td>Cost Sheet CRUD &amp; Manual Save</td><td><code>src/app/api/cost-sheet/route.ts</code></td></tr>
        <tr><td>Sync Missing SKUs from Orders</td><td><code>src/app/api/cost-sheet/sync/route.ts</code></td></tr>
        <tr><td>Core Cost &rarr; Net P&amp;L Engine</td><td><code>src/lib/pnl-engine.ts</code></td></tr>
        <tr><td>Order / FSN / Ads Deep-Dive</td><td><code>src/lib/net-earnings-engine.ts</code></td></tr>
        <tr><td>Cost Sheet UI &amp; Live Preview</td><td><code>src/app/cost-sheet/page.tsx</code></td></tr>
      </tbody>
    </table>
  </div>

  <h3>External Software Comparison Checklist (Why Other Tools Often Differ from Nexton)</h3>
  <table style="font-size:8.2px;">
    <thead>
      <tr>
        <th style="width:24%;">Area</th>
        <th style="width:38%;">Common External Tool Mistake</th>
        <th style="width:38%;">How Nexton Calculates It Accurately</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="b">Missing Cost Sheet SKUs</td>
        <td>Treats missing cost as <code>₹0</code> COGS &rarr; inflates Net Profit.</td>
        <td>Flags <code>cogs = null</code>; keeps Verified Profit strictly for costed SKUs.</td>
      </tr>
      <tr>
        <td class="b">RTO / Returned Units</td>
        <td>Charges either 100% COGS or ₹0 loss on returned units.</td>
        <td>Uses configurable <code>returnLossPct</code> + flat <code>rtoPackagingLoss</code>.</td>
      </tr>
      <tr>
        <td class="b">GST on Cost &amp; Sales</td>
        <td>Double-counts GST or mixes Excl. &amp; Incl. cost rows.</td>
        <td>Respects <code>isCostWithGst</code> + <code>includeTax</code> per row, strips inclusive Output GST.</td>
      </tr>
      <tr>
        <td class="b">Price Changes Over Time</td>
        <td>Overwrites old months&rsquo; profit when purchase price changes.</td>
        <td>Supports dated rows (<code>validFrom</code> / <code>validTo</code>) matched to <code>orderDate</code>.</td>
      </tr>
      <tr>
        <td class="b">Unattributed / PCA Ads</td>
        <td>Drops ads for SKUs with 0 orders or brand banner campaigns.</td>
        <td>Pools orphan/PCA ads into positive <code>netSales</code> share &rarr; 100% accounted.</td>
      </tr>
    </tbody>
  </table>
</div>

<div class="footer">
  <span><strong>Nexton P&amp;L</strong> &bull; Cost Sheet &amp; Net P&amp;L Engineering Reference</span>
  <span>Single-Source Engine: <code>src/lib/pnl-engine.ts</code> &bull; Database: Turso LibSQL</span>
  <span>Generated 2026-12-19</span>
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
