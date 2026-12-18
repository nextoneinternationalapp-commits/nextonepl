import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "amazon-extension-plan.html");
const pdfPath = path.resolve("Nexton_Amazon_Extension_Plan.pdf");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Nexton P&amp;L — Amazon India Chrome Extension &amp; Portal Architecture Plan</title>
<style>
  @page {
    size: A4;
    margin: 12mm 12mm 14mm 12mm;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    color: #131921;
    background: #ffffff;
    font-size: 10.5px;
    line-height: 1.48;
  }
  .cover {
    background: linear-gradient(135deg, #131921 0%, #232F3E 65%, #37475A 100%);
    color: #fff;
    border-radius: 16px;
    padding: 24px 24px 22px;
    border-bottom: 5px solid #FF9900;
    margin-bottom: 16px;
  }
  .badge {
    display: inline-block;
    background: rgba(255, 153, 0, 0.2);
    border: 1px solid rgba(255, 153, 0, 0.6);
    color: #FFB84D;
    border-radius: 999px;
    padding: 3px 11px;
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .cover h1 { margin: 0 0 6px; font-size: 22px; font-weight: 800; line-height: 1.2; }
  .cover p { margin: 0; font-size: 10.5px; color: #cbd5e1; max-width: 700px; }
  .meta-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-top: 14px;
  }
  .meta-pill {
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.14);
    border-radius: 10px;
    padding: 7px 10px;
  }
  .meta-pill b { display: block; font-size: 9px; color: #FF9900; text-transform: uppercase; }
  .meta-pill span { font-size: 10px; color: #f8fafc; font-weight: 600; }

  .section {
    margin-bottom: 14px;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 13px 15px;
    background: #ffffff;
    page-break-inside: avoid;
  }
  .page-break { page-break-before: always; }
  .sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid #f1f5f9;
    padding-bottom: 6px;
    margin-bottom: 10px;
  }
  .sec-title { font-size: 13.5px; font-weight: 800; color: #232F3E; }
  .sec-tag {
    font-size: 8.5px; font-weight: 800; text-transform: uppercase;
    padding: 2px 8px; border-radius: 999px;
    background: #fef3c7; color: #92400e;
  }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 9px; }
  .card {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 10px 11px;
    background: #f8fafc;
  }
  .card h3 { margin: 0 0 4px; font-size: 11px; font-weight: 800; color: #131921; }
  .card p, .card li { font-size: 9.8px; color: #475569; margin: 0; }
  .card ul { margin: 4px 0 0; padding-left: 14px; }
  .card li { margin-bottom: 3px; }
  .diagram-box {
    border: 1px solid #cbd5e1;
    border-radius: 12px;
    background: #f8fafc;
    padding: 10px;
    margin: 8px 0;
  }
  .diagram-cap { font-size: 9px; color: #64748b; text-align: center; margin-top: 4px; font-weight: 600; }
  code {
    font-family: ui-monospace, Menlo, Consolas, monospace;
    background: #e2e8f0;
    padding: 1px 4px;
    border-radius: 4px;
    font-size: 9px;
  }

  /* UI Mockup Frames ("Image Examples") */
  .mockup-frame {
    border: 1.5px solid #cbd5e1;
    border-radius: 12px;
    overflow: hidden;
    background: #fff;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
  }
  .mockup-bar {
    background: #1e293b;
    color: #cbd5e1;
    padding: 5px 10px;
    font-size: 8.5px;
    font-family: ui-monospace, Menlo, monospace;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .dots { display: inline-flex; gap: 4px; }
  .dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .mock-body { padding: 10px; background: #f3f5f7; }

  /* Extension Mockup */
  .ext-panel {
    background: #f3f5f7;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    overflow: hidden;
  }
  .ext-top {
    background: #131921; color: #fff; padding: 8px 10px;
    border-bottom: 3px solid #FF9900;
    display: flex; justify-content: space-between; align-items: center;
    font-size: 10px; font-weight: 800;
  }
  .ext-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 8px;
    padding: 7px 9px; margin: 7px; font-size: 9px;
  }
  .pill { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 8px; font-weight: 800; }
  .pill-g { background: #dcfce7; color: #166534; }
  .pill-r { background: #fee2e2; color: #991b1b; }
  .pill-a { background: #fef3c7; color: #92400e; }
  .btn-m {
    display: block; width: 100%; text-align: center; border-radius: 6px;
    padding: 5px; font-weight: 800; font-size: 9px; margin-top: 4px;
  }
  .btn-amz { background: #FF9900; color: #131921; }
  .btn-dark { background: #232F3E; color: #fff; }

  /* Seller Central Table Mockup */
  .sc-table { width: 100%; border-collapse: collapse; font-size: 9px; background: #fff; }
  .sc-table th {
    background: #eaeded; color: #111; text-align: left; padding: 5px 7px;
    border-bottom: 1px solid #cbd5e1; font-size: 8.5px;
  }
  .sc-table td { padding: 6px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .nx-badge {
    display: inline-block; margin-top: 3px; padding: 2px 6px; border-radius: 999px;
    font-size: 8px; font-weight: 700;
  }
  .nx-g { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
  .nx-r { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
  .nx-w { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
  .inp-mock {
    border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px 5px; font-family: monospace; font-size: 9px; width: 58px; display: inline-block;
  }
  .inp-err { border: 1.5px solid #dc2626; background: #fef2f2; color: #991b1b; }

  table.data { width: 100%; border-collapse: collapse; font-size: 9.2px; }
  table.data th, table.data td { border-bottom: 1px solid #e2e8f0; padding: 5px 7px; text-align: left; vertical-align: top; }
  table.data th { background: #232F3E; color: #fff; font-size: 8.5px; text-transform: uppercase; }
  .steps { display: grid; gap: 6px; }
  .step {
    display: flex; gap: 9px; align-items: flex-start;
    border: 1px solid #e2e8f0; border-radius: 9px; padding: 7px 10px; background: #f8fafc;
  }
  .step-num {
    width: 20px; height: 20px; border-radius: 50%; background: #FF9900; color: #131921;
    font-weight: 900; font-size: 10px; display: grid; place-items: center; shrink: 0; flex-shrink: 0;
  }
  .footer { text-align: center; font-size: 8.5px; color: #64748b; margin-top: 10px; }
</style>
</head>
<body>

  <!-- COVER -->
  <div class="cover">
    <div class="badge">Nexton P&amp;L · Architecture &amp; Implementation Blueprint</div>
    <h1>Amazon India Chrome Extension &amp; Isolated Portal Integration</h1>
    <p>Complete plan for connecting Amazon Seller Central &amp; Ads directly to your live Vercel + Turso P&amp;L Portal via a Manifest V3 Chrome Extension — keeping Flipkart 100% untouched, locking multi-store accounts by Seller ID, and showing live Profit &amp; Break-Even badges inside Seller Central.</p>
    <div class="meta-strip">
      <div class="meta-pill"><b>Portal Host</b><span>Live Vercel Next.js 16</span></div>
      <div class="meta-pill"><b>Database</b><span>Turso LibSQL (amz_*)</span></div>
      <div class="meta-pill"><b>Extension</b><span>Chrome MV3 (extension/)</span></div>
      <div class="meta-pill"><b>Flipkart Safety</b><span>Zero Code Changes</span></div>
    </div>
  </div>

  <!-- SECTION 1: ISOLATION -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">1. Strict Platform &amp; Account Isolation (Flipkart Untouched vs Amazon Isolated)</div>
      <span class="sec-tag">Zero Cross-Contamination</span>
    </div>
    <p style="margin:0 0 8px">Flipkart and Amazon use completely separate account tables, React contexts, shell headers, API routes, and Turso tables. Creating, syncing, or deleting an Amazon store can never alter Flipkart data or UI.</p>

    <div class="diagram-box">
      <svg viewBox="0 0 760 190" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg">
        <!-- Flipkart Box -->
        <rect x="8" y="8" width="350" height="174" rx="12" fill="#f5f3ff" stroke="#7c3aed" stroke-width="2"/>
        <text x="24" y="30" font-size="12" font-weight="800" fill="#5b21b6">FLIPKART STACK (100% UNTOUCHED)</text>
        <rect x="22" y="42" width="322" height="28" rx="6" fill="#fff" stroke="#ddd6fe"/>
        <text x="32" y="60" font-size="10" font-weight="700" fill="#1e1b4b">UI &amp; Context: AccountContext + ShellInner (/ , /pnl, /cohorts)</text>
        <rect x="22" y="76" width="322" height="28" rx="6" fill="#fff" stroke="#ddd6fe"/>
        <text x="32" y="94" font-size="10" font-weight="700" fill="#1e1b4b">APIs: /api/accounts, /api/pnl, /api/uploads, /api/official-pnl</text>
        <rect x="22" y="110" width="322" height="28" rx="6" fill="#fff" stroke="#ddd6fe"/>
        <text x="32" y="128" font-size="10" font-weight="700" fill="#1e1b4b">Turso Tables: accounts, orders, settlements, fk_official_pnl_*</text>
        <rect x="22" y="146" width="322" height="24" rx="6" fill="#ede9fe"/>
        <text x="183" y="162" font-size="9.5" font-weight="800" text-anchor="middle" fill="#6d28d9">Locked — No Extension or Amazon Code Writes Here</text>

        <!-- Divider -->
        <line x1="380" y1="12" x2="380" y2="178" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.5"/>
        <rect x="355" y="76" width="50" height="22" rx="11" fill="#131921"/>
        <text x="380" y="90" font-size="8.5" font-weight="800" text-anchor="middle" fill="#FF9900">ISOLATED</text>

        <!-- Amazon Box -->
        <rect x="402" y="8" width="350" height="174" rx="12" fill="#fffbeb" stroke="#FF9900" stroke-width="2"/>
        <text x="418" y="30" font-size="12" font-weight="800" fill="#9a3412">AMAZON STACK (NEW EXTENSION READY)</text>
        <rect x="416" y="42" width="322" height="28" rx="6" fill="#fff" stroke="#fde68a"/>
        <text x="426" y="60" font-size="10" font-weight="700" fill="#131921">UI &amp; Context: AmazonAccountContext + AmazonShell (/amazon/*)</text>
        <rect x="416" y="76" width="322" height="28" rx="6" fill="#fff" stroke="#fde68a"/>
        <text x="426" y="94" font-size="10" font-weight="700" fill="#131921">APIs: /api/amazon/accounts, /ingest, /extension/*, /pnl</text>
        <rect x="416" y="110" width="322" height="28" rx="6" fill="#fff" stroke="#fde68a"/>
        <text x="426" y="128" font-size="10" font-weight="700" fill="#131921">Turso Tables: amz_accounts, amz_orders, amz_settlement_lines...</text>
        <rect x="416" y="146" width="322" height="24" rx="6" fill="#232F3E"/>
        <text x="577" y="162" font-size="9.5" font-weight="800" text-anchor="middle" fill="#FF9900">Connected to Chrome Extension via Seller ID Lock</text>
      </svg>
      <div class="diagram-cap">Figure 1: AppShell.tsx branches cleanly at /amazon/* so Flipkart and Amazon never share account state or DB tables.</div>
    </div>
  </div>

  <!-- SECTION 2: END-TO-END WORKFLOW -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">2. Two-Way Sync &amp; Live Overlay Workflow (Amazon ↔ Extension ↔ Vercel ↔ Turso)</div>
      <span class="sec-tag">End-to-End Architecture</span>
    </div>

    <div class="diagram-box">
      <svg viewBox="0 0 760 220" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="#334155"/>
          </marker>
          <marker id="arrG" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="#059669"/>
          </marker>
        </defs>

        <!-- Step 1: Seller Central -->
        <rect x="10" y="18" width="155" height="96" rx="10" fill="#232F3E"/>
        <text x="87" y="38" font-size="10.5" font-weight="800" text-anchor="middle" fill="#FF9900">1. Seller Central Tab</text>
        <text x="20" y="56" font-size="9" fill="#e2e8f0">• Manage Inventory DOM</text>
        <text x="20" y="71" font-size="9" fill="#e2e8f0">• Payments / Settlement V2</text>
        <text x="20" y="86" font-size="9" fill="#e2e8f0">• Orders, Returns, Ads</text>
        <text x="20" y="101" font-size="9" fill="#93c5fd">• Auto-detects Seller ID</text>

        <!-- Arrow 1->2 -->
        <line x1="165" y1="65" x2="205" y2="65" stroke="#334155" stroke-width="2" marker-end="url(#arr)"/>

        <!-- Step 2: Extension -->
        <rect x="207" y="18" width="165" height="96" rx="10" fill="#fff" stroke="#FF9900" stroke-width="2"/>
        <text x="289" y="38" font-size="10.5" font-weight="800" text-anchor="middle" fill="#131921">2. Chrome Extension (MV3)</text>
        <text x="217" y="56" font-size="9" fill="#334155">• Side Panel + Content Script</text>
        <text x="217" y="71" font-size="9" fill="#334155">• Parses TSV/CSV in browser</text>
        <text x="217" y="86" font-size="9" fill="#334155">• Computes SHA-256 fileHash</text>
        <text x="217" y="101" font-size="9" fill="#b45309" font-weight="700">• Slices 350 rows/chunk (CORS-free)</text>

        <!-- Arrow 2->3 -->
        <line x1="372" y1="65" x2="412" y2="65" stroke="#334155" stroke-width="2" marker-end="url(#arr)"/>

        <!-- Step 3: Vercel API -->
        <rect x="414" y="18" width="165" height="96" rx="10" fill="#fff" stroke="#0f4c45" stroke-width="2"/>
        <text x="496" y="38" font-size="10.5" font-weight="800" text-anchor="middle" fill="#0f4c45">3. Live Vercel APIs</text>
        <text x="424" y="56" font-size="9" fill="#334155">• proxy.ts Bearer Auth + CORS</text>
        <text x="424" y="71" font-size="9" fill="#334155">• /uploads/ingest (Idempotent)</text>
        <text x="424" y="86" font-size="9" fill="#334155">• /extension/catalog-sync</text>
        <text x="424" y="101" font-size="9" fill="#334155">• /extension/sku-metrics</text>

        <!-- Arrow 3->4 -->
        <line x1="579" y1="65" x2="615" y2="65" stroke="#334155" stroke-width="2" marker-end="url(#arr)"/>

        <!-- Step 4: Turso -->
        <rect x="617" y="18" width="133" height="96" rx="10" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
        <text x="683" y="38" font-size="10.5" font-weight="800" text-anchor="middle" fill="#065f46">4. Turso DB</text>
        <text x="626" y="56" font-size="8.8" fill="#064e3b">• amz_accounts</text>
        <text x="626" y="70" font-size="8.8" fill="#064e3b">• amz_orders (Upsert)</text>
        <text x="626" y="84" font-size="8.8" fill="#064e3b">• amz_settlement_lines</text>
        <text x="626" y="98" font-size="8.8" fill="#064e3b">• amz_sku_costs (Seeded)</text>
        <text x="626" y="110" font-size="8.8" fill="#064e3b">• amz_inventory_ledger</text>

        <!-- Return Loop: Live Overlay -->
        <path d="M 496 114 L 496 155 L 87 155 L 87 118" fill="none" stroke="#059669" stroke-width="2.2" marker-end="url(#arrG)"/>
        <rect x="148" y="140" width="295" height="28" rx="14" fill="#ecfdf5" stroke="#10b981" stroke-width="1.5"/>
        <text x="295" y="158" font-size="9.5" font-weight="800" text-anchor="middle" fill="#065f46">Return Loop: Live Profit/u, Margin % &amp; Break-Even ₹ Overlay on Seller Central</text>

        <!-- Bottom note -->
        <rect x="10" y="182" width="740" height="28" rx="8" fill="#f1f5f9"/>
        <text x="380" y="200" font-size="9.2" font-weight="700" text-anchor="middle" fill="#334155">Vercel 4.5 MB Limit Safe: Every report is chunked into 350 rows/request by background.js before hitting Turso.</text>
      </svg>
      <div class="diagram-cap">Figure 2: Seller-activated sync flow (top) and real-time profit overlay loop (bottom).</div>
    </div>
  </div>

  <!-- SECTION 3: ACCOUNT SAFETY LOCK -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">3. Multi-Store Account Routing &amp; Seller-ID Safety Lock</div>
      <span class="sec-tag">Prevents Wrong-Store Sync</span>
    </div>
    <p style="margin:0 0 8px">To solve the risk of pushing Seller A's Amazon data into Seller B's portal account, every <code>amz_accounts</code> row stores an Amazon <b>Seller ID / Merchant Token</b> (e.g. <code>A2NEXTON9988IN</code>). The extension verifies this ID before any upload or overlay.</p>
    <div class="grid-3">
      <div class="card" style="border-color:#86efac;background:#f0fdf4">
        <h3 style="color:#166534">Case 1: Matched &amp; Locked</h3>
        <p>Open tab Seller ID == Portal store's <code>sellerId</code>. Extension auto-selects that store and turns badge <b>Green</b>. Full sync + overlay enabled.</p>
      </div>
      <div class="card" style="border-color:#fde68a;background:#fffbeb">
        <h3 style="color:#92400e">Case 2: Unbound Store</h3>
        <p>Portal store has no <code>sellerId</code> saved yet. Extension displays a 1-click <b>"Bind Detected Seller ID"</b> button to lock it via <code>/bind-seller</code>.</p>
      </div>
      <div class="card" style="border-color:#fecaca;background:#fef2f2">
        <h3 style="color:#991b1b">Case 3: Mismatch Blocked</h3>
        <p>Open Seller Central is <code>A2YYY...</code> while Portal store is <code>A2XXX...</code>. Extension <b>blocks all uploads</b> and hides overlay until switched.</p>
      </div>
    </div>
  </div>

  <!-- PAGE BREAK FOR VISUAL UI EXAMPLES -->
  <div class="page-break"></div>

  <!-- SECTION 4: UI MOCKUP EXAMPLES -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">4. Visual UI Examples — Extension Side Panel &amp; Seller Central Overlay</div>
      <span class="sec-tag">Image Examples</span>
    </div>

    <div class="grid-2">
      <!-- Example 1: Chrome Extension Side Panel -->
      <div class="mockup-frame">
        <div class="mockup-bar">
          <div class="dots"><span class="dot" style="background:#ef4444"></span><span class="dot" style="background:#f59e0b"></span><span class="dot" style="background:#10b981"></span></div>
          <span>Example 1: Chrome Side Panel</span>
        </div>
        <div class="mock-body">
          <div class="ext-panel">
            <div class="ext-top">
              <span>N Nexton P&amp;L · Amazon</span>
              <span class="pill pill-g">Connected (2)</span>
            </div>
            <div class="ext-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <b>Portal &amp; Account Lock</b>
                <span class="pill pill-g">Matched &amp; Locked</span>
              </div>
              <div style="color:#475569;margin-bottom:3px">Detected Tab ID: <b style="font-family:monospace;color:#131921">A2NEXTON9988IN</b></div>
              <div style="border:1px solid #cbd5e1;border-radius:5px;padding:4px 6px;background:#f8fafc;font-weight:700">
                Store: Nexton Oils Amazon IN (A2NEXTON9988IN)
              </div>
            </div>
            <div class="ext-card">
              <b>Sync Directly from Seller Central</b>
              <span class="btn-m btn-amz">1. Sync Open Manage Inventory (42 SKUs)</span>
              <span class="btn-m btn-dark">2. Scan Page Report Download Links</span>
              <div style="margin-top:5px;border:1.5px dashed #FF9900;background:#fffbeb;padding:6px;text-align:center;border-radius:6px;color:#92400e;font-weight:700">
                Drop Settlement V2 / Orders / Ads (.tsv/.csv)
              </div>
            </div>
            <div class="ext-card" style="background:#0f172a;color:#a7f3d0;font-family:monospace;font-size:8px">
              [15:28:11] Parsed Settlement_V2.txt (1,420 rows)<br/>
              [15:28:13] Chunk 4/4 uploaded to Vercel → Turso<br/>
              [15:28:14] Done: +1,420 inserted, ₹0 unmapped!
            </div>
          </div>
        </div>
      </div>

      <!-- Example 2: Seller Central Manage Inventory Overlay -->
      <div class="mockup-frame">
        <div class="mockup-bar">
          <div class="dots"><span class="dot" style="background:#ef4444"></span><span class="dot" style="background:#f59e0b"></span><span class="dot" style="background:#10b981"></span></div>
          <span>Example 2: sellercentral.amazon.in Overlay</span>
        </div>
        <div class="mock-body">
          <div style="background:#232F3E;color:#fff;padding:6px 9px;border-radius:7px 7px 0 0;font-size:9.5px;font-weight:800;display:flex;justify-content:space-between">
            <span>Amazon Seller Central — Manage Inventory</span>
            <span style="color:#FF9900">Nexton Overlay: ON</span>
          </div>
          <table class="sc-table">
            <thead>
              <tr><th>SKU / ASIN</th><th>Channel</th><th>Your Price</th><th>Stock</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <b>CEO-20W50-4L</b><br/><span style="color:#64748b">B09X1122AB</span><br/>
                  <span class="nx-badge nx-g">● +₹142/u (18.4%) • BE ₹710 • Ret 4%</span>
                </td>
                <td>FBA</td>
                <td><span class="inp-mock">₹999</span></td>
                <td>84</td>
              </tr>
              <tr>
                <td>
                  <b>CEO-10W30-1L</b><br/><span style="color:#64748b">B09X3344CD</span><br/>
                  <span class="nx-badge nx-r">● -₹28/u (-9.1%) • BE ₹345 • Ret 14%</span>
                </td>
                <td>Easy Ship</td>
                <td>
                  <span class="inp-mock inp-err">₹310</span><br/>
                  <span style="color:#dc2626;font-size:7.5px;font-weight:800">Below Break-Even (₹345)</span>
                </td>
                <td>31</td>
              </tr>
              <tr>
                <td>
                  <b>CEO-5W30-5L</b><br/><span style="color:#64748b">B09X5566EF</span><br/>
                  <span class="nx-badge nx-w">● Missing Cost · Add COGS ↗</span>
                </td>
                <td>FBA</td>
                <td><span class="inp-mock">₹1,450</span></td>
                <td>19</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Example 3: Portal Screen -->
    <div class="mockup-frame" style="margin-top:10px">
      <div class="mockup-bar">
        <div class="dots"><span class="dot" style="background:#ef4444"></span><span class="dot" style="background:#f59e0b"></span><span class="dot" style="background:#10b981"></span></div>
        <span>Example 3: Nexton Portal — /amazon/pnl (Live on Vercel + Turso)</span>
      </div>
      <div class="mock-body">
        <div style="background:#232F3E;color:#fff;padding:8px 12px;border-radius:8px;border-bottom:3px solid #FF9900;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div>
            <div style="font-size:8px;color:#FF9900;font-weight:800">NEXTON AMAZON CENTRAL • STORE: NEXTON OILS AMAZON IN (A2NEXTON9988IN)</div>
            <div style="font-size:12px;font-weight:800">Amazon SKU-Wise P&amp;L, Margin % &amp; Break-Even</div>
          </div>
          <span class="pill pill-g">₹0 Unmapped</span>
        </div>
        <table class="sc-table">
          <thead>
            <tr><th>SKU</th><th>Channel</th><th>Sold / Ret</th><th>Net Sales</th><th>Settlement</th><th>Fees</th><th>Ads</th><th>COGS</th><th>Net P&amp;L</th><th>Margin %</th><th>Break-Even</th></tr>
          </thead>
          <tbody>
            <tr><td><b>CEO-20W50-4L</b></td><td>FBA</td><td>120 / <span style="color:#dc2626">5</span></td><td>₹1,14,885</td><td>₹91,340</td><td>₹16,800</td><td>₹4,200</td><td>₹39,600</td><td style="color:#15803d;font-weight:800">+₹16,330</td><td style="color:#15803d;font-weight:700">16.8%</td><td><b>₹710</b></td></tr>
            <tr><td><b>CEO-10W30-1L</b></td><td>Easy Ship</td><td>65 / <span style="color:#dc2626">9</span></td><td>₹17,360</td><td>₹12,180</td><td>₹4,950</td><td>₹1,800</td><td>₹10,400</td><td style="color:#dc2626;font-weight:800">-₹1,568</td><td style="color:#dc2626;font-weight:700">-10.6%</td><td><b>₹345</b></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- SECTION 5: FORMULAS & DEDUPE -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">5. Exact P&amp;L Formulas, Break-Even Math &amp; Turso Deduplication Rules</div>
      <span class="sec-tag">Accounting &amp; Data Integrity</span>
    </div>

    <div class="grid-2" style="margin-bottom:8px">
      <div class="card">
        <h3>Verified Amazon Net Profit Formula</h3>
        <p style="font-family:monospace;font-size:9px;color:#131921;line-height:1.5">
          Output GST = NetSales × g / (1 + g)<br/>
          Net P&amp;L = Settlement + TCS + TDS + Fee_GST<br/>
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&minus; Output_GST &minus; Ads_ExGST &minus; COGS_ExGST
        </p>
      </div>
      <div class="card">
        <h3>Live Break-Even Price Formula (for Overlay)</h3>
        <p style="font-family:monospace;font-size:9px;color:#131921;line-height:1.5">
          Fixed_ExGST = Landed + (Closing+Ship+FBA)/u + Ads/u + RetLoss/u<br/>
          BreakEven_Price = Fixed_ExGST / (1/(1+g) &minus; ReferralRate)
        </p>
      </div>
    </div>

    <table class="data">
      <thead>
        <tr><th>Data Source</th><th>Endpoint</th><th>Deduplication / Upsert Rule in Turso</th></tr>
      </thead>
      <tbody>
        <tr><td><b>Manage Inventory (DOM)</b></td><td><code>/api/amazon/extension/catalog-sync</code></td><td>Auto-seeds missing SKUs into <code>amz_sku_costs</code> (keeps existing COGS); upserts <code>amz_inventory_ledger</code> by <code>(accountId, sku)</code>.</td></tr>
        <tr><td><b>Settlement V2 (.txt/.tsv)</b></td><td><code>/api/amazon/uploads/ingest</code></td><td>Skips identical <code>fileHash</code>; replaces rows per <code>settlementId</code> on chunk 0 so repeat syncs never double-count.</td></tr>
        <tr><td><b>All Orders Report</b></td><td><code>/api/amazon/uploads/ingest</code></td><td>Upserts by <code>(accountId, orderId, sku)</code> so status updates (Shipped → Delivered/Cancelled) update cleanly.</td></tr>
        <tr><td><b>Customer Returns</b></td><td><code>/api/amazon/uploads/ingest</code></td><td>Skips existing <code>(accountId, orderId, sku, returnDate)</code> rows.</td></tr>
        <tr><td><b>Sponsored Products Ads</b></td><td><code>/api/amazon/uploads/ingest</code></td><td>Upserts by <code>(accountId, reportDate, campaignName, sku)</code>.</td></tr>
        <tr><td><b>FBA Ledger &amp; Business</b></td><td><code>/api/amazon/uploads/ingest</code></td><td>Merges by <code>(accountId, sku)</code> so Inventory stock and Business sessions/BuyBox % enrich the same SKU row.</td></tr>
      </tbody>
    </table>
  </div>

  <!-- SECTION 6: ROLLOUT CHECKLIST -->
  <div class="section">
    <div class="sec-head">
      <div class="sec-title">6. Deployment &amp; Testing Checklist</div>
      <span class="sec-tag">Go-Live Steps</span>
    </div>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><div><b>Deploy Updated Portal to Vercel:</b> Push changes and run <code>npm run db:push</code> (auto-schema helper also creates <code>amz_accounts</code> safely on cold start).</div></div>
      <div class="step"><div class="step-num">2</div><div><b>Create Amazon Store &amp; Copy Sync Key:</b> Open <code>/amazon/extension</code> on your live Vercel portal, click <b>Add Amazon Store</b>, and copy <b>Portal URL</b> + <b>Workspace Sync Key</b>.</div></div>
      <div class="step"><div class="step-num">3</div><div><b>Load Unpacked Extension:</b> In Chrome go to <code>chrome://extensions</code> → Developer Mode ON → Load Unpacked → select <code>f:\NEXTONEPL\extension</code>.</div></div>
      <div class="step"><div class="step-num">4</div><div><b>Verify &amp; Bind Seller ID:</b> Open <code>sellercentral.amazon.in</code>, open the Side Panel, click <b>Verify &amp; Connect</b>, and bind the detected Seller ID to your store.</div></div>
      <div class="step"><div class="step-num">5</div><div><b>Sync &amp; Reconcile:</b> Run <b>Sync Open Manage Inventory</b>, fill COGS in <code>/amazon/cost-sheet</code>, sync 1 month of Settlement V2 + Orders, confirm <code>₹0 Unmapped</code>, and verify live profit pills on Seller Central.</div></div>
    </div>
    <div class="footer">Nexton P&amp;L · Amazon India Extension Architecture Plan · Isolated from Flipkart · Turso Cloud + Vercel Ready</div>
  </div>

</body>
</html>`;

fs.writeFileSync(htmlPath, html, "utf8");

const chromeCandidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];
const browserExe = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserExe) {
  throw new Error("Chrome or Edge not found to render PDF");
}

execFileSync(browserExe, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--print-to-pdf=" + pdfPath,
  "--no-pdf-header-footer",
  "file:///" + htmlPath.replace(/\\/g, "/"),
]);

console.log("Generated Amazon Extension Plan PDF:", pdfPath, fs.statSync(pdfPath).size, "bytes");
