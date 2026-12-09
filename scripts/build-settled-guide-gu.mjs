import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const htmlPath = path.resolve("scripts", "settled-mode-guide-gu.html");
const pdfPath = path.resolve("Nexton_PL_Settled_Mode_Guide_GU.pdf");

const html = `<!DOCTYPE html>
<html lang="gu">
<head>
<meta charset="UTF-8" />
<title>Nexton P&amp;L — Settled-Only Mode અને Smart Upload માર્ગદર્શિકા</title>
<style>
  @page { size: A4; margin: 14mm 14mm 16mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Nirmala UI", "Shruti", "Segoe UI", sans-serif;
    color: #1e1b4b;
    background: #ffffff;
    font-size: 11px;
    line-height: 1.65;
  }
  .hero {
    background: linear-gradient(135deg, #5b21b6 0%, #7c3aed 55%, #10b981 120%);
    color: #fff;
    border-radius: 18px;
    padding: 24px 26px;
    margin-bottom: 16px;
  }
  .tag {
    display: inline-block;
    background: rgba(255,255,255,0.22);
    border: 1px solid rgba(255,255,255,0.35);
    border-radius: 999px;
    padding: 4px 12px;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.06em;
    margin-bottom: 8px;
  }
  .hero h1 { margin: 0 0 6px 0; font-size: 21px; font-weight: 800; }
  .hero p { margin: 0; font-size: 11px; color: #f5f3ff; }

  .card {
    border: 1px solid #e9d5ff;
    border-radius: 14px;
    background: #fcfaff;
    padding: 14px 16px;
    margin-bottom: 14px;
    page-break-inside: avoid;
  }
  .card.warn { border-left: 5px solid #f59e0b; background: #fffbeb; border-color: #fde68a; }
  .card.good { border-left: 5px solid #10b981; background: #ecfdf5; border-color: #a7f3d0; }
  .card.violet { border-left: 5px solid #7c3aed; background: #f5f3ff; border-color: #ddd6fe; }

  h2 {
    margin: 0 0 8px 0;
    font-size: 14px;
    font-weight: 800;
    color: #4c1d95;
  }
  .card.warn h2 { color: #92400e; }
  .card.good h2 { color: #065f46; }

  ul { margin: 4px 0 0 0; padding-left: 18px; }
  li { margin-bottom: 5px; }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 10.5px;
    background: #fff;
    border-radius: 10px;
    overflow: hidden;
  }
  th {
    background: #ede9fe;
    color: #4c1d95;
    text-align: left;
    padding: 8px 10px;
    font-weight: 800;
  }
  td {
    border-bottom: 1px solid #f3e8ff;
    padding: 8px 10px;
    vertical-align: top;
  }
  .num { font-weight: 800; text-align: right; white-space: nowrap; }
  .red { color: #be123c; }
  .green { color: #047857; }
  .footer {
    text-align: center;
    font-size: 9.5px;
    color: #6b7280;
    margin-top: 10px;
  }
</style>
</head>
<body>

  <div class="hero">
    <div class="tag">NEXTON P&amp;L • ક્લાયન્ટ માર્ગદર્શિકા (GUJARATI GUIDE)</div>
    <h1>અધૂરા પેમેન્ટ ડેટામાં પણ ૧૦૦% સાચો P&amp;L હિસાબ</h1>
    <p>
      Flipkart ના COD અને રિટર્ન પેમેન્ટ ૧ થી ૩ મહિના પછી આવે ત્યારે ખોટું નુકસાન ન દેખાય અને કઈ ફાઈલ અપલોડ કરવી તે ઓટોમેટિક ખબર પડે તે માટેનું નવું ફીચર.
    </p>
  </div>

  <!-- 1. REAL-LIFE PROBLEM -->
  <div class="card warn">
    <h2>૧. વાસ્તવિક સમસ્યા શું હતી? (Real-Life Problem)</h2>
    <ul>
      <li>Flipkart પર ધારો કે <strong>નવેમ્બર ૨૦૨૬</strong> માં તમારા સ્ટોર પર કુલ <strong>૩,૩૫૭ ઓર્ડર</strong> આવ્યા અને આખા મહિનાની <strong>Ads Spend ₹૩૫,૪૬૮</strong> થઈ.</li>
      <li>પરંતુ Flipkart બધા ઓર્ડરના પૈસા એક જ મહિનામાં નથી આપતું — COD અને રિટર્ન ઓર્ડરના પૈસા <strong>ડિસેમ્બર અને જાન્યુઆરી</strong> માં આવે છે.</li>
      <li>જ્યારે તમે શરૂઆતમાં પેમેન્ટ ફાઈલ અપલોડ કરો છો ત્યારે તેમાં ફક્ત <strong>૨૧૯ ઓર્ડર (૬.૫%)</strong> ના જ પૈસા આવ્યા હોય છે, અને બાકીના <strong>૩,૧૩૮ ઓર્ડર</strong> પેન્ડિંગ હોય છે.</li>
      <li>જૂના સોફ્ટવેરમાં ફક્ત <strong>૬.૫% ઓર્ડરની કમાણી (₹૩૩,૮૩૧)</strong> સામે <strong>આખા મહિનાની ૧૦૦% Ads (₹૩૫,૪૬૮)</strong> બાદ થતી હતી — જેના કારણે વગર કારણે <strong>ખોટું મોટું નુકસાન (Loss)</strong> દેખાતું હતું અને ક્લાયન્ટ ગભરાઈ જતા હતા!</li>
    </ul>
  </div>

  <!-- 2. OUR SOLUTION -->
  <div class="card good">
    <h2>૨. અમારો ઉકેલ: ૨ મોડ + Smart Upload Alert</h2>
    <ul>
      <li><strong>(A) Full Data Mode (Default):</strong> આખા મહિનાનો કુલ ડેટા બતાવે છે — જ્યારે તમારા મહિનાના ૮૫%–૧૦૦% પેમેન્ટ ફાઈલો અપલોડ થઈ જાય ત્યારે આ મોડ સંપૂર્ણ ચિત્ર આપે છે.</li>
      <li><strong>(B) Settled-Only Mode (એક ક્લિક ટોગલ):</strong> ટોપ બારમાંથી <strong>Settled Only</strong> પસંદ કરતા જ સિસ્ટમ:
        <ul>
          <li>ફક્ત <strong>જેટલા ઓર્ડરના પૈસા બેંકમાં આવી ગયા છે (દા.ત. ૨૧૯ ઓર્ડર)</strong> તેનો જ Net Sales, Settlement અને COGS ગણે છે.</li>
          <li>બાકીના <strong>૩,૧૩૮ અનપેઈડ ઓર્ડરને અલગ રાખે છે</strong> (તેની ખોટ ગણતી નથી).</li>
          <li><strong>Ads Spend ને પણ પ્રમાણસર (Proportional)</strong> વહેંચે છે — એટલે કે જો ૬.૫% ઓર્ડરના પૈસા આવ્યા હોય તો ફક્ત તેટલા ઓર્ડરના ભાગની જ Ads બાદ થાય, આખા મહિનાની નહીં!</li>
        </ul>
      </li>
      <li><strong>(C) Smart "Which File to Upload" Alert:</strong> દરેક એકાઉન્ટ અને મહિનાની સ્થિતિ મુજબ સિસ્ટમ ઓટોમેટિક જણાવે છે કે:
        <ul>
          <li>કેટલા ઓર્ડરના પૈસા બાકી છે અને <strong>Flipkart Seller Hub માંથી કઈ ફાઈલ (દા.ત. Dec/Jan Settled Orders Report)</strong> ડાઉનલોડ કરીને અપલોડ કરવાની છે.</li>
          <li>જો અપલોડ કરેલી Payment ફાઈલમાં <em>Marketplace Fee</em> ન હોય (ફક્ત Invoice/Cashback હોય), તો તરત ચેતવણી આપે છે કે <strong>Payment Settlement Report</strong> અપલોડ કરો.</li>
        </ul>
      </li>
    </ul>
  </div>

  <!-- 3. REAL-LIFE EXAMPLE -->
  <div class="card violet">
    <h2>૩. વાસ્તવિક ઉદાહરણ (Example: નવેમ્બર માં ૩,૩૫૭ ઓર્ડર, હાલ ફક્ત ૨૧૯ ના પૈસા આવ્યા)</h2>
    <table>
      <thead>
        <tr>
          <th>વિગત (Metric)</th>
          <th class="num">Full Data Mode (Default)</th>
          <th class="num">Settled-Only Mode (૨૧૯ ઓર્ડર)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>ગણતરીમાં લેવાયેલા ઓર્ડર</strong></td>
          <td class="num">૩,૩૫૭ કુલ (૨૧૯ પેઈડ + ૩,૧૩૮ બાકી)</td>
          <td class="num green">ફક્ત ૨૧૯ પેઈડ ઓર્ડર (૬.૫%)</td>
        </tr>
        <tr>
          <td><strong>Net Sales / Net Settlement</strong></td>
          <td class="num">₹૩૩,૮૦૯ / ₹૩૩,૮૩૧</td>
          <td class="num">₹૩૩,૮૦૯ / ₹૩૩,૮૩૧</td>
        </tr>
        <tr>
          <td><strong>Ads Spend ની ગણતરી</strong></td>
          <td class="num red">₹૩૫,૪૬૮ (આખા મહિનાની ૧૦૦% Ads)</td>
          <td class="num green">ફક્ત ૨૧૯ ઓર્ડરના ભાગની પ્રમાણસર Ads</td>
        </tr>
        <tr>
          <td><strong>પરિણામ અને ફાયદો</strong></td>
          <td class="num red">અધૂરા પેમેન્ટને કારણે મોટું નુકસાન દેખાય</td>
          <td class="num green">પેઈડ ઓર્ડરનો ૧૦૦% સાચો નફો/માર્જિન દેખાય</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- 4. CLIENT WORKFLOW -->
  <div class="card">
    <h2>૪. ક્લાયન્ટે દર મહિને શું કરવાનું રહેશે? (Step-by-Step)</h2>
    <ul>
      <li><strong>સ્ટેપ ૧:</strong> મહિનો પૂરો થાય એટલે <em>Orders, Payments, Ads અને Cost Sheet</em> અપલોડ કરો.</li>
      <li><strong>સ્ટેપ ૨:</strong> જો સિસ્ટમ ઉપર પીળું <strong>Incomplete Payment Data</strong> બોક્સ બતાવે, તો <strong>Settled Only</strong> બટન દબાવીને આવેલા પેમેન્ટનો સાચો P&amp;L જુઓ.</li>
      <li><strong>સ્ટેપ ૩:</strong> આવતા મહિને (ડિસેમ્બર/જાન્યુઆરી) Flipkart માંથી નવી <strong>Settled Orders / Payment Report</strong> ડાઉનલોડ કરીને <em>Uploads → Payments</em> માં અપલોડ કરતા રહો (જૂનો ડેટા ક્યારેય ડિલીટ નહીં થાય!).</li>
      <li><strong>સ્ટેપ ૪:</strong> જેમ-જેમ પેમેન્ટ અપલોડ થશે તેમ <strong>Settled % (૬.૫% → ૫૦% → ૯૫%+)</strong> આપમેળે વધશે અને આખા મહિનાનો ૧૦૦% સાચો નફો તૈયાર થઈ જશે!</li>
    </ul>
  </div>

  <div class="footer">
    Nexton P&amp;L • 100% Accurate Cohort &amp; Settled-Only Analytics • Zero Fake Numbers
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

console.log("Generated Gujarati guide PDF:", pdfPath, fs.statSync(pdfPath).size, "bytes");
