import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "user-manual-en-gu.html");
const pdfPath = path.resolve("Nexton_PL_Complete_User_Manual_EN_GU.pdf");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Nexton P&amp;L — Complete User Manual (English + ગુજરાતી)</title>
<style>
  @page {
    size: A4;
    margin: 14mm 14mm 16mm 14mm;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Nirmala UI", "Shruti", "Segoe UI", system-ui, sans-serif;
    color: #1e1b4b;
    background: #ffffff;
    font-size: 10.5px;
    line-height: 1.5;
  }
  .cover {
    background: linear-gradient(135deg, #6d28d9 0%, #7c3aed 55%, #a78bfa 100%);
    color: #fff;
    border-radius: 18px;
    padding: 28px 26px;
    margin-bottom: 18px;
  }
  .cover-tag {
    display: inline-block;
    background: rgba(255,255,255,0.2);
    border: 1px solid rgba(255,255,255,0.35);
    border-radius: 999px;
    padding: 4px 12px;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  .cover h1 {
    margin: 0 0 6px 0;
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
  }
  .cover h2 {
    margin: 0 0 12px 0;
    font-size: 15px;
    font-weight: 700;
    color: #ede9fe;
  }
  .cover p {
    margin: 0;
    font-size: 10.5px;
    color: #f5f3ff;
  }
  .section {
    margin-bottom: 16px;
    page-break-inside: avoid;
    border: 1px solid #e9d5ff;
    border-radius: 14px;
    background: #fcfaff;
    padding: 14px 16px;
  }
  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1.5px solid #ede9fe;
    padding-bottom: 7px;
    margin-bottom: 10px;
  }
  .section-title {
    font-size: 13.5px;
    font-weight: 800;
    color: #4c1d95;
  }
  .route-pill {
    background: #ede9fe;
    color: #6d28d9;
    font-weight: 800;
    font-size: 9px;
    padding: 3px 9px;
    border-radius: 999px;
  }
  .dual-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .lang-box {
    background: #ffffff;
    border: 1px solid #f3e8ff;
    border-radius: 10px;
    padding: 10px 12px;
  }
  .lang-box.gu {
    background: #faf5ff;
    border-color: #e9d5ff;
  }
  .lang-label {
    font-size: 8.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #7c3aed;
    margin-bottom: 5px;
  }
  ul {
    margin: 4px 0 0 0;
    padding-left: 15px;
  }
  li {
    margin-bottom: 4px;
  }
  .badge-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 9.5px;
  }
  .badge-table th {
    background: #ede9fe;
    color: #4c1d95;
    text-align: left;
    padding: 6px 8px;
    font-weight: 800;
  }
  .badge-table td {
    border-bottom: 1px solid #f3e8ff;
    padding: 6px 8px;
    vertical-align: top;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    margin-right: 5px;
  }
  .dot-green { background: #10b981; }
  .dot-amber { background: #f59e0b; }
  .dot-rose { background: #e11d48; }
  .dot-violet { background: #7c3aed; }
  .footer-note {
    text-align: center;
    font-size: 9px;
    color: #6b7280;
    margin-top: 12px;
  }
  .page-break { page-break-before: always; }
</style>
</head>
<body>

  <div class="cover">
    <div class="cover-tag">Nexton P&amp;L • First-Time User Manual • English + ગુજરાતી</div>
    <h1>Nexton E-Commerce P&amp;L &amp; Cohort Guide</h1>
    <h2>નેક્સ્ટન ઈ-કોમર્સ P&amp;L અને મંથલી કોહોર્ટ સંપૂર્ણ માર્ગદર્શિકા</h2>
    <p>
      Everything a first-time seller, accountant, or team member needs to know: every page, every badge &amp; status indicator, every shortcut, and exact step-by-step usage in both <strong>English</strong> and <strong>ગુજરાતી</strong>.
    </p>
  </div>

  <!-- 1. TOP BAR & NAVIGATION -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">1. Top Navigation Bar &amp; Workspace Controls / ટોપ બાર અને એકાઉન્ટ કંટ્રોલ</div>
      <span class="route-pill">Global Header</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>Store Account Switcher:</strong> Switch between client Flipkart stores anytime. An animated <em>"Logging in to [Store]"</em> popup confirms Turso sync.</li>
          <li><strong>+ Add Account:</strong> Create a new store profile (Flipkart Live; Meesho &amp; Amazon upcoming).</li>
          <li><strong>Month Dropdown:</strong> Pick <em>All Loaded Periods</em> or any specific month (highlighted with ✓).</li>
          <li><strong>Turso Connected (Green Dot):</strong> Indicates live cloud database connection is active and synced.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>સ્ટોર એકાઉન્ટ સ્વિચર:</strong> કોઈપણ સમયે અલગ-અલગ Flipkart સ્ટોર બદલી શકો છો. એકાઉન્ટ બદલતા એનિમેટેડ <em>"Logging in to [Store]"</em> પોપઅપ દેખાશે.</li>
          <li><strong>+ Add Account:</strong> નવા ક્લાયન્ટનો સ્ટોર ઉમેરવા માટે.</li>
          <li><strong>મહિનાનું ડ્રોપડાઉન:</strong> <em>All Loaded Periods</em> અથવા કોઈ એક મહિનો (✓ સાથે હાઈલાઈટ) પસંદ કરો.</li>
          <li><strong>Turso Connected (લીલું ટપકું):</strong> તમારો ડેટાબેઝ લાઈવ અને સુરક્ષિત જોડાયેલો છે તે બતાવે છે.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 2. DASHBOARD -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">2. Executive Dashboard / મુખ્ય ડેશબોર્ડ</div>
      <span class="route-pill">/ (Dashboard)</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>3-Step Workflow Bar:</strong> Shows if Reports are uploaded (Step 1), how many SKUs still need costs (Step 2), and quick jump to P&amp;L (Step 3).</li>
          <li><strong>4 KPI Cards:</strong> <em>Net Sales</em> (Gross − Returns), <em>Net Settlement</em> (Bank payout + SPF Claim), <em>Total Ads Spend</em>, and <em>Verified Net Profit</em> (matches P&amp;L 100%).</li>
          <li><strong>Store Health Score (3D Globe):</strong> 0–100 score based on Delivery %, Margin %, and Cost Coverage (<em>Healthy</em> ≥ 75, <em>Moderate</em> 50–74, <em>Needs Attention</em> &lt; 50).</li>
          <li><strong>Sales vs. Profit Trend &amp; Financial Funnel:</strong> Monthly trajectory chart + Gross-to-Net waterfall + Top Profit Stars &amp; Watchlist SKUs.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>૩-સ્ટેપ વર્કફ્લો બાર:</strong> રિપોર્ટ અપલોડ થયા છે કે નહીં (સ્ટેપ 1), કેટલા SKU ની કોસ્ટ બાકી છે (સ્ટેપ 2), અને P&amp;L રિપોર્ટ (સ્ટેપ 3) બતાવે છે.</li>
          <li><strong>૪ મુખ્ય કાર્ડ્સ:</strong> <em>Net Sales</em> (કુલ વેચાણ − રિટર્ન), <em>Net Settlement</em> (બેંકમાં આવેલા પૈસા + SPF ક્લેમ), <em>Ads Spend</em>, અને <em>Verified Net Profit</em> (સાચો ચોખ્ખો નફો).</li>
          <li><strong>Store Health Score (3D ગ્લોબ):</strong> ડિલિવરી %, નફો અને કોસ્ટ કવરેજ પરથી ૦ થી ૧૦૦ સ્કોર બતાવે છે (લીલો = Healthy, પીળો = Moderate).</li>
          <li><strong>ટ્રેન્ડ અને ફાઈનાન્સિયલ ફનલ:</strong> દર મહિનાની નફાની લાઈન, ગ્રોસથી નેટ નફાનો ચાર્ટ, અને સૌથી વધુ/ઓછા નફાવાળા SKU બતાવે છે.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 3. MONTHLY COHORTS -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">3. Monthly Cohorts &amp; Cross-Month Payouts / મંથલી કોહોર્ટ</div>
      <span class="route-pill">/cohorts</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>Why It Exists:</strong> Flipkart orders placed in October often pay out in November, December, or January (COD &amp; Returns). Normal software misses them.</li>
          <li><strong>Order Cohort Mode (Recommended):</strong> Selects 100% of orders <em>placed</em> in October and attaches all payouts even if settled 1–3 months later.</li>
          <li><strong>Settlement Date Mode (For CA/Bank):</strong> Shows only cash <em>received in bank</em> during the selected month to match your bank passbook 1-to-1.</li>
          <li><strong>Manual Month &amp; Year Picker:</strong> Pick any year/month manually. Months with uploaded orders show a <strong>green dot + order count</strong>; selected month is highlighted in violet.</li>
          <li><strong>Diagnostics &amp; Matrix:</strong> Shows <em>Settled %</em>, <em>Same Month / +1M / +2+M</em> payouts, <em>Unpaid Orders</em>, <em>Bank Payout Timeline</em>, <em>Top SKUs</em>, and <strong>Open P&amp;L</strong> for that exact month.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>આ પેજનો ઉપયોગ શું છે?:</strong> ઓક્ટોબરમાં આવેલા ઓર્ડરના પૈસા (ખાસ કરીને COD અને રિટર્ન) નવેમ્બર, ડિસેમ્બર કે જાન્યુઆરીમાં આવે છે. આ પેજ આખા મહિનાનો સાચો હિસાબ એકસાથે બતાવે છે.</li>
          <li><strong>Order Cohort Mode (ભલામણ કરેલ):</strong> ઓક્ટોબરમાં આવેલા ૧૦૦% ઓર્ડર અને તેના પછીના મહિનાઓમાં આવેલા તમામ પેમેન્ટ જોડીને સાચો નફો બતાવે છે.</li>
          <li><strong>Settlement Date Mode (CA/બેંક માટે):</strong> પસંદ કરેલા મહિનામાં બેંકમાં જેટલા પૈસા જમા થયા હોય તે જ બતાવે છે (બેંક પાસબુક મેચ કરવા માટે).</li>
          <li><strong>મેન્યુઅલ મહિનો અને વર્ષ પિકર:</strong> કોઈપણ વર્ષ કે મહિનો પસંદ કરી શકો છો. જે મહિનામાં ઓર્ડર હશે ત્યાં <strong>લીલું ટપકું અને ઓર્ડરની સંખ્યા</strong> દેખાશે.</li>
          <li><strong>કોહોર્ટ મેટ્રિક્સ અને ટાઈમલાઈન:</strong> તે જ મહિનામાં કેટલા પેમેન્ટ આવ્યા, +૧ કે +૨ મહિના પછી કેટલા આવ્યા, કેટલા બાકી છે, અને સીધું તે મહિનાનું <strong>Open P&amp;L</strong> બટન મળે છે.</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="page-break"></div>

  <!-- 4. UPLOADS -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">4. 4-File Smart Uploads / રિપોર્ટ અપલોડ</div>
      <span class="route-pill">/uploads</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>4 Upload Slots:</strong> (1) <em>Orders Report</em> (.xlsx/.csv), (2) <em>Payments / Sales Report</em>, (3) <em>Ads Report</em> (PLA or PCA), (4) <em>Cost Sheet</em>.</li>
          <li><strong>100% Safe Multi-Month Merge:</strong> Uploading a new month's file <strong>never deletes old months</strong>. Duplicate Order Item IDs and duplicate settlements are automatically merged/skipped.</li>
          <li><strong>Auto SKU Registration:</strong> Any new SKU in Orders/Payments is automatically added to Cost Sheet so nothing is missed.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>૪ અપલોડ સ્લોટ:</strong> (૧) <em>Orders Report</em>, (૨) <em>Payments / Sales Report</em>, (૩) <em>Ads Report</em> (PLA/PCA), અને (૪) <em>Cost Sheet</em>.</li>
          <li><strong>જૂનો ડેટા ક્યારેય ડિલીટ થતો નથી:</strong> નવા મહિનાની ફાઈલ અપલોડ કરવાથી જૂના મહિનાનો ડેટા જતો નથી. ડુપ્લિકેટ ઓર્ડર આપમેળે મર્જ થઈ જાય છે.</li>
          <li><strong>ઓટો SKU એન્ટ્રી:</strong> ઓર્ડર ફાઈલમાં કોઈ નવો SKU આવે તો તે આપમેળે કોસ્ટ શીટમાં ઉમેરાઈ જાય છે.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 5. P&L ANALYTICS -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">5. P&amp;L Analytics, 3D Funnel &amp; Margin Guard / P&amp;L અને 3D ફનલ</div>
      <span class="route-pill">/pnl</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>3D Interactive Financial Funnel:</strong> Tilt with cursor to inspect Gross Sales → Net Sales → Net Settlement → Verified Net P&amp;L, paired with right-side summary badges.</li>
          <li><strong>Filters &amp; Toggles:</strong> Switch <em>Ads Mode</em> (Per-SKU vs Pro-Rated), <em>Platform</em> (All / Flipkart / Shopsy), <em>Tax Columns</em> (TCS, TDS, Ads GST ITC), and <em>Hide Uncosted</em>.</li>
          <li><strong>Margin Guard (Smart Loss &amp; RTO Triggers):</strong> Red alert card automatically flags any SKU with <strong>Net Margin &lt; 5%</strong> or <strong>RTO/Return &gt; 25%</strong>, shows exact <strong>Break-Even Price</strong>, and offers 1-click <strong>Fix Price</strong>.</li>
          <li><strong>Inspect Math &amp; Simulator:</strong> Click <em>Math</em> on any SKU to view Order-ID level payouts, or the Calculator icon to send it straight to the 3D Price Simulator.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>3D ઈન્ટરેક્ટિવ ફનલ:</strong> માઉસ ફેરવીને Gross Sales થી Verified Net P&amp;L સુધીનો આખો ચાર્ટ અને બાજુમાં તેના બેજ જોઈ શકો છો.</li>
          <li><strong>ફિલ્ટર અને ટોગલ:</strong> <em>Ads Mode</em> (SKU મુજબ અથવા કુલ), <em>Platform</em> (Flipkart / Shopsy), <em>Tax</em> (TCS, TDS, GST ITC) અને <em>Excel/PDF Export</em>.</li>
          <li><strong>Margin Guard (નુકસાન અને RTO એલર્ટ):</strong> જે SKU માં <strong>નફો ૫% થી ઓછો</strong> હોય અથવા <strong>RTO/રિટર્ન ૨૫% થી વધુ</strong> હોય તેને લાલ કાર્ડમાં બતાવે છે, Break-Even ભાવ આપે છે અને ૧ ક્લિકમાં <strong>Fix Price</strong> બટન આપે છે.</li>
          <li><strong>Math અને Simulator:</strong> કોઈપણ SKU ની બાજુમાં <em>Math</em> પર ક્લિક કરીને દરેક Order ID નો હિસાબ જુઓ, અથવા કેલ્ક્યુલેટર આઈકોનથી સીધું પ્રાઈસ સિમ્યુલેટરમાં મોકલો.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 6. COST SHEET & 5 SHORTCUTS -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">6. Cost Sheet &amp; 5 Smart Shortcuts / કોસ્ટ શીટ અને ૫ સ્માર્ટ શોર્ટકટ</div>
      <span class="route-pill">/cost-sheet</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>1. Auto-Match Siblings:</strong> 1 click copies Cost, Packaging, GST %, and Weight from base SKUs to <code>_Shopsy</code> &amp; <code>MOQ_</code> duplicates.</li>
          <li><strong>2. Copy from Account:</strong> Import matching SKU costs from any other store account in 1 click.</li>
          <li><strong>3. Smart Volume / Pack Estimator:</strong> Detects <code>1L → 2L, 5L</code> or <code>Pack 3</code> and suggests scaled prices with 1-click <em>Accept</em>.</li>
          <li><strong>4. Bulk Checkboxes &amp; Excel Paste (Ctrl+V):</strong> Select multiple rows to bulk-set Cost/Pkg, or copy columns from Excel and paste directly.</li>
          <li><strong>5. Send to 3D Simulator:</strong> Calculator icon on every row opens Simulator pre-filled with that SKU's cost.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>૧. Auto-Match Siblings:</strong> ૧ ક્લિકમાં મુખ્ય SKU ની કોસ્ટ, પેકેજિંગ, GST % અને વજન તેના <code>_Shopsy</code> અને <code>MOQ_</code> SKU માં કોપી થઈ જાય છે.</li>
          <li><strong>૨. Copy from Account:</strong> બીજા કોઈ એકાઉન્ટમાંથી મેચ થતા SKU ની કોસ્ટ સીધી આ એકાઉન્ટમાં ઈમ્પોર્ટ કરો.</li>
          <li><strong>૩. Volume / Pack એસ્ટિમેટર:</strong> <code>1L → 5L</code> કે <code>Pack 3</code> જેવા નામ ઓળખીને આપમેળે અંદાજિત કોસ્ટ સૂચવે છે, ફક્ત <em>Accept</em> ક્લિક કરો.</li>
          <li><strong>૪. ચેકબોક્સ અને Excel Paste (Ctrl+V):</strong> એકસાથે ઘણા SKU પસંદ કરીને કોસ્ટ બદલો અથવા Excel માંથી સીધું કોપી-પેસ્ટ કરો.</li>
          <li><strong>૫. 3D સિમ્યુલેટર લિંક:</strong> દરેક લાઈનમાં કેલ્ક્યુલેટર આઈકોન દબાવી સીધું નવું વેચાણ પ્રાઈસ ટેસ્ટ કરો.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 7. ACTION REQUIRED & SIMULATOR -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">7. Action Required &amp; 3D Price Simulator / એક્શન રિક્વાયર્ડ અને પ્રાઈસ સિમ્યુલેટર</div>
      <span class="route-pill">/action-required • /simulator</span>
    </div>
    <div class="dual-grid">
      <div class="lang-box">
        <div class="lang-label">English</div>
        <ul>
          <li><strong>Action Required (/action-required):</strong> Lists (1) <em>Unpaid / Overdue Orders</em> delivered but not yet settled by Flipkart, (2) <em>Weight Overcharge Anomalies</em> where Flipkart charged higher weight than Cost Sheet, and (3) <em>Missing Cost SKUs</em>.</li>
          <li><strong>3D Price Simulator (/simulator):</strong> Select any real SKU from your account (or use sliders) to view 3D Profit vs. RTO pillars, exact <strong>Break-Even Price</strong>, and <strong>20% Target Margin Price</strong>.</li>
        </ul>
      </div>
      <div class="lang-box gu">
        <div class="lang-label">ગુજરાતી (Gujarati)</div>
        <ul>
          <li><strong>Action Required (/action-required):</strong> અહીં ૩ ખામીઓ તરત પકડાય છે: (૧) ડિલિવરી થઈ ગઈ હોય પણ પેમેન્ટ ન આવ્યું હોય તેવા <em>Unpaid Orders</em>, (૨) Flipkart એ વધુ વજનનો ચાર્જ કાપ્યો હોય તેવા <em>Weight Overcharge</em>, અને (૩) કોસ્ટ વગરના SKU.</li>
          <li><strong>3D Price Simulator (/simulator):</strong> તમારા એકાઉન્ટમાંથી કોઈપણ SKU પસંદ કરો અથવા સ્લાઈડર ફેરવીને નવો ભાવ, <strong>Break-Even Price</strong> (નો-લોસ ભાવ), અને <strong>૨૦% નફાનો ભાવ</strong> જુઓ.</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- 8. COLOR & STATUS BADGE LEGEND -->
  <div class="section">
    <div class="section-head">
      <div class="section-title">8. Quick Status &amp; Badge Legend / કલર અને સ્ટેટસ બેજની ઓળખ</div>
      <span class="route-pill">Indicator Guide</span>
    </div>
    <table class="badge-table">
      <thead>
        <tr>
          <th>Indicator / Badge</th>
          <th>English Meaning</th>
          <th>ગુજરાતી અર્થ</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><span class="dot dot-green"></span><strong>Green / 100% Settled &amp; Costed</strong></td>
          <td>Profitable SKU, healthy store score, or month with all orders settled &amp; costed.</td>
          <td>નફો કરતું SKU, સારો સ્ટોર સ્કોર, અથવા મહિનાના તમામ ઓર્ડરનું પેમેન્ટ અને કોસ્ટ પૂર્ણ છે.</td>
        </tr>
        <tr>
          <td><span class="dot dot-amber"></span><strong>Amber / Pending / Missing Cost</strong></td>
          <td>Delivered orders still waiting for Flipkart bank payout, or SKU cost is ₹0.</td>
          <td>ઓર્ડર ડિલિવર થઈ ગયો છે પણ Flipkart નું પેમેન્ટ આવવાનું બાકી છે, અથવા કોસ્ટ ભરવાની બાકી છે.</td>
        </tr>
        <tr>
          <td><span class="dot dot-rose"></span><strong>Rose / Margin Guard Alert</strong></td>
          <td>Net loss, Net Margin &lt; 5%, or Return/RTO &gt; 25% — reprice in Simulator.</td>
          <td>ખોટ જતું SKU, નફો ૫% થી ઓછો, અથવા રિટર્ન/RTO ૨૫% થી વધુ — તરત ભાવ સુધારો.</td>
        </tr>
        <tr>
          <td><span class="dot dot-violet"></span><strong>Violet Highlight / Cohort Active</strong></td>
          <td>Currently selected Month, Mode, or Active Account workspace.</td>
          <td>હાલમાં પસંદ કરેલો મહિનો, મોડ, અથવા એક્ટિવ સ્ટોર એકાઉન્ટ.</td>
        </tr>
      </tbody>
    </table>
    <div class="footer-note">
      Nexton P&amp;L • Built for 100% Accounting Accuracy • Live Turso Cloud Sync • Zero Fake Data
    </div>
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

console.log("Generated bilingual PDF:", pdfPath, fs.statSync(pdfPath).size, "bytes");
