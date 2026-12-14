# Nexton P&L — Flipkart Seller Report Download & Upload Guide (Detailed)

This guide tells a **Flipkart seller / ops team** exactly which reports to download from **Flipkart Seller Hub**, how to download them (month-wise), and how to upload them into **Nexton P&L** so the Dashboard, P&L Analytics, and Monthly Cohorts show **accurate** numbers.

> **Important:** Flipkart Seller Hub menu names/labels can change slightly over time. Always confirm you downloaded the correct report by checking the **required columns** listed below (columns matter more than the file name).

---

## 1) What this system calculates (and where it comes from)

| Result in Nexton P&L | What it means | Source report (must upload) |
|---|---|---|
| **Gross Sales** | Total sale value before returns (sales-side) | Orders / Sales (Payment) report with sale amount columns |
| **Net Sales** | Gross Sales − Returns (sales-side, not bank money) | Orders / Sales (Payment) report |
| **Net Settlement (+ Claim/SPF)** | Actual money Flipkart settled/paid (bank/cash truth) | **Order-item-wise Settlement / Previous Payments** report |
| **Marketplace Fees / TCS / TDS / GST on fees** | Deductions/taxes from settlement | Detailed Settlement report (fee breakup columns) |
| **Ads Spend / Ad Revenue** | Ad cost and attributed revenue | Ads (PLA/PCA) performance report |
| **COGS / Net Profit** | Product+packaging cost and profit | **Your Cost Sheet** + settlement + ads |
| **Monthly Cohorts / Reconciliation** | Order-month performance, paid later; order-vs-bank match | Orders + Settlement (+ Ads + Cost sheet) |

### The 3 key numbers (simple)
- **Gross Sales** = total selling amount of items (before returns).
- **Net Sales** = Gross Sales − Return/Cancel sale amount. *(Sales value, not the amount received in bank.)*
- **Net Settlement** = actual payout settled by Flipkart (after fees/shipping/taxes/adjustments) + claim/SPF where applicable. *(Cash/bank truth.)*

**Verified Net Profit (cash-realized):**
`Net Settlement − Ads Cost − COGS`  
(COGS is applied only for SKUs whose cost is filled. Missing-cost SKUs are shown separately so profit is not faked.)

---

## 2) Golden rules (must follow for accurate/true data)

1. **Upload the detailed ORDER-ITEM-WISE Settlement report** (with fee breakup). This is the #1 money-truth file.
2. **Download settlements by SETTLEMENT DATE and include next 1–2 months** after the order month (COD/RTO/returns settle later). Otherwise profit/cohorts look “pending” or wrong.
3. **Do NOT upload the same file twice.** The system blocks exact duplicate files (content-hash). Re-uploading the same content is safely skipped.
4. **Upload Ads in only ONE granularity per period** (prefer **SKU + Date**). Do NOT upload both campaign-summary and SKU-detail for the same period (can double-count). The system warns/guards overlaps.
5. **Do NOT mix the wrong report type into the wrong slot.** (Orders ≠ Settlement ≠ Ads ≠ Cost Sheet). The app auto-detects, but always pick the correct slot.
6. **Fill the Cost Sheet** for every selling SKU. Missing cost = profit shown as *Unverified / Partial (missing cost)*.
7. **Multiple files are OK** (different months/chunks). The system merges safely by Order Item ID and dedupes. But avoid overlapping duplicate exports.
8. **Use Order Item ID** as the key. Reports without `Order Item ID` cannot be matched accurately.
9. **Check the Reconciliation panel + Profit Status** after upload (P&L Analytics page). It tells you exactly what is missing (pending settlement, missing fee breakup, missing cost, ads overlap).

---

## 3) The 4 files to upload (what, where, how)

## A. Orders Report (Order / Order Item report)
**Upload slot in app:** `Orders`

### Purpose
- Order identity & status (Delivered/RTO/Returned/Cancelled etc.)
- SKU, quantity, order date, fulfilment, state/pincode
- Sales amount (only if the export contains sale/price columns)

### Where to download (Seller Hub)
1. Log in to **Flipkart Seller Hub**.
2. Go to **Orders** (left menu) → **Orders / My Orders**.
3. Set filters:
   - **Date range:** select the month you want (e.g., `01-Oct-2026` to `31-Oct-2026`). For full history, download month-by-month.
   - **Status:** *All / include Delivered, Returned, RTO, Cancelled* (do not download only delivered).
4. Click **Download / Request Report / Export** (Order Item level report).
5. Save the file (Excel/CSV).

### Must-have columns (confirm these exist)
- `Order ID`
- `Order Item ID` (**required**)
- `SKU` / `Seller SKU`
- `Order Date` (or Dispatch Date)
- `Order Item Status` / `Status`
- `Quantity`
- *(optional but useful)* `Selling Price / Invoice Amount / Gross`, `Fulfilment type`, `State`, `Pincode`

### Important note
- Some Order exports do **NOT** contain sale amount. That is OK for status mapping, but sales/settlement numbers will come from the Payments/Sales+Settlement reports. (The system reads sale amount if the column exists.)

### Suggested file naming
`Orders_Oct-2026_<account>.xlsx`

---

## B. Payments / Settlement Report (MOST IMPORTANT — money truth)
**Upload slot in app:** `Payments`

### Purpose
- Actual bank-settled amount (Net Settlement)
- Fee breakup: commission, fixed fee, collection fee, shipping, reverse shipping
- TCS, TDS, GST on fees
- SPF/Claim/Protection fund
- Also may include sale amount / return info (used as money truth)

### Where to download (Seller Hub)
1. Go to **Payments** (left menu).
2. Open **Settlements / Reports / Payouts / Previous Payments** (name varies).
3. Download the **Order Item wise / Order-level detailed settlement report** (the one with fee breakup columns). 
   - Prefer: *Order item wise settlement* / *Settled transactions* / *Previous payments* (detailed).
4. Select **Settlement Date** range (see month-wise rule below).
5. Export/Download the file.

### Month-wise rule (CRITICAL)
Download by **settlement date**, not only by order month:
- For **October orders**, download settlement reports for **October + November + December** (at least +1 to +2 months).
- Reason: COD, returns, RTO, SPF claims settle later. If you skip later months, orders show as *pending settlement* and profit will be incomplete.

### Must-have columns (confirm these exist)
- `Order Item ID` (**required**)
- `Order ID` (recommended)
- `Settlement Date` / `NEFT Date` / `Payment Date`
- `Bank Settlement Value` / `Net Settlement` / `Settlement Value` (**required**)
- `Sale Amount` / `Invoice Amount` (recommended)
- Fee breakup columns: `Commission Fee`, `Fixed Fee`, `Collection Fee`, `Shipping Fee/Charge`, `Reverse Shipping Fee`
- `TCS`, `TDS`
- `GST on MP Fees` / Taxes on fees
- `SPF Claim` / `Claim` / `Protection Fund` (if available)
- *(optional)* `Order Date`, `SKU`, `Quantity`, `Return Type`, `Dead/Charged Weight`

### What to avoid
- Do NOT use a summary-only payout total that has no Order Item ID.
- Do NOT use a mixed export that you don’t understand without checking columns. If Net Settlement looks bigger than Net Sales for the same set, it usually means the file is a mixed/period-mismatched settlement dump — download the clean order-item-wise settlement report instead.

### Suggested file naming
`Payments_Settlement_Settled-Oct-2026_<account>.xlsx`  
`Payments_Settlement_Settled-Nov-2026_<account>.xlsx` (lag month for Oct orders)

---

## C. Ads Report (PLA / PCA / Product Ads)
**Upload slot in app:** `Ads`

### Purpose
- Ad spend, clicks, views, units, ad revenue (to calculate real profit after ads)

### Where to download (Seller Hub)
1. Go to **Advertising / Ads Manager / Growth / Product Performance Ads**.
2. Open **Reports / Performance Reports**.
3. Choose report type: **Product / SKU performance** (date-wise) — preferred.
4. Select date range (month-wise).
5. Download/export.

### Must-have columns
- `Date` / report date
- `SKU` / `SKU ID` (strongly recommended)
- `Campaign Name` / Ad name (recommended)
- `Views` / Impressions
- `Clicks`
- `Ad Spend` / `Spend`
- `Total Revenue` / `Revenue` (if available)
- `Direct/Indirect Units Sold` (if available)

### Granularity rule (VERY IMPORTANT)
- Upload **ONLY ONE** ads file/granularity per period:
  - ✅ Best: **SKU + Date** (detailed)
  - ⚠️ OK: Campaign + Date (less accurate for SKU-level)
  - ❌ Do NOT upload both SKU-detail and campaign-summary for the same dates (double-count risk)
- The system detects overlap and warns/skips likely duplicates, but you should still keep one clean file per period.

### Suggested file naming
`Ads_SKU_Date_Oct-2026_<account>.csv`

---

## D. Cost Sheet (your own master file)
**Upload slot in app:** `Cost Sheet`

### Purpose
- Your actual product cost / packaging / GST / return-RTO loss
- Needed to compute **true Net Profit** (COGS). Without this, profit is “missing cost / unverified”.

### Where to get it
- This is **NOT a Flipkart report**. It is your internal sheet (from purchase/packing team).
- You can start from the app’s Cost Sheet page (format) and export/fill.

### Supported columns (template)
| Column (header) | Required | Example | Notes |
|---|---:|---|---|
| `SKU` | YES | `ABC_250ml` | Must match Flipkart SKU (system normalizes simple prefixes) |
| `Product Name` | Recommended | `Rat Repellent 250ml` | Display only |
| `Product Cost` (or `COGS`) | YES | `120` | Your purchase/base cost |
| `Packaging Cost` | Recommended | `18` | Per unit packaging |
| `Selling GST %` | Optional | `18` | Used for GST estimate |
| `Purchase GST %` / `GST %` | Optional | `18` | Input GST estimate |
| `Packaging GST %` | Optional | `18` |  |
| `Is Cost With GST` | Optional | `Yes/No` | Whether product cost already includes GST |
| `Return Loss %` | Recommended | `50` | % loss on return/RTO (your rule) |
| `RTO Packaging Loss` | Recommended | `18` | Packaging loss on RTO |
| `Actual Weight` | Optional | `350` | grams (for weight checks) |

### Suggested file naming
`CostSheet_Master_<account>.xlsx`

---

## 4) Month-wise download plan (recommended)

Use this plan for each account.

| Month you want to analyze | Download Orders | Download Settlement (Payments) by SETTLEMENT DATE | Download Ads | Cost Sheet |
|---|---|---|---|---|
| Oct 2026 | Orders: 01–31 Oct | Settlements: Oct + Nov + Dec (lag months) | Ads: 01–31 Oct (SKU+Date) | Once (keep updated) |
| Nov 2026 | Orders: 01–30 Nov | Settlements: Nov + Dec + Jan | Ads: 01–30 Nov (SKU+Date) | Same master |
| Dec 2026 | Orders: 01–31 Dec | Settlements: Dec + Jan + Feb | Ads: 01–31 Dec (SKU+Date) | Same master |

**Tip:** If you want “true final profit” for a month, wait until at least +45–60 days of settlements have arrived (or upload lag settlement months).

---

## 5) How to upload in Nexton P&L (app steps)

1. Open app → select the correct **Account** (top account selector).
2. Go to **Upload Reports** page.
3. For each file:
   - Choose the correct slot (**Orders / Payments / Ads / Cost Sheet**) or confirm auto-detect.
   - Drag & drop the file (or click to select). You can add multiple files.
   - Check the detected **type + sheet + row count + period/granularity** shown on the file card.
4. Click **Import** (per file) or **Import all ready**.
5. Watch the **progress bar / % / file count**. Do not close while importing large files.
6. After import completes, review:
   - import stats: `inserted / updated / skipped duplicates / conflicts / warnings`
   - smart warnings (ads overlap, missing settlement rows, missing cost sheet etc.)
7. Open **P&L Analytics** and **Monthly Cohorts** to view results.
8. Confirm accuracy using **Profit Status** and **Reconciliation** panel.

### What the system does automatically (safety)
- Blocks exact duplicate file re-uploads (same content).
- Merges same Order Item ID (no double-count).
- Treats Payments/Settlement as money-truth for amounts.
- Dedupes settlements/ads and warns on overlap.
- Flags missing cost / missing fee breakup / pending settlement.

---

## 6) How to verify the numbers are correct (after upload)

Go to **P&L Analytics** and check:

1. **Profit Status**
   - `Verified (cash-realized)` = good.
   - `Partial (missing costs)` = fill cost sheet for missing SKUs.
   - `Pending settlement` = upload lag-month settlement reports.
2. **Reconciliation panel (month-wise)**
   - Compare **Order Net** vs **Bank Net (settled)**, **Fees+GST**, **TCS/TDS**, **Settled/Orders**.
   - Status meanings:
     - `ok` = settled and fee breakup present.
     - `pending_settlement` = some/all orders not settled yet (upload later settlement months).
     - `missing_fee_breakup` = settlement value exists but fee columns missing (upload detailed settlement report).
3. **Smart warnings on Upload page**
   - Fix any ads-overlap or missing-settlement-rows warnings.

---

## 7) Troubleshooting (common problems)

### Problem: “Net Settlement is more than Net Sales” (or numbers look strange)
**Likely causes (file issue, not calculator):**
- You uploaded a **mixed/period-mismatched payment export** (contains extra credit/adjustment/claim lines or mixed periods) instead of a clean order-item-wise settlement report.
- You compared settlement (cash settled in a period, incl. adjustments) with net sales of a different period.
- Order report had **no sale amount columns** (gross/net sales became 0) but settlement had values.

**Fix:**
- Download **Order-item-wise detailed Settlement/Previous Payments** report by **settlement date** (include lag months) and upload to Payments.
- Download proper Orders/Sales report with sale amount columns.
- Check Reconciliation panel.

### Problem: Profit shows Unverified / Missing Cost
- Cost sheet not uploaded or SKU cost missing.
**Fix:** upload/fill Cost Sheet (Product Cost, Packaging Cost etc.) for all SKUs.

### Problem: Pending settlement / low settled %
- Settlement lag months not uploaded.
**Fix:** download and upload settlement reports for next 1–2 months (by settlement date).

### Problem: Duplicate/overlap warning
- Same file uploaded again, or ads summary + SKU detail uploaded for same period.
**Fix:** keep one clean file per period/granularity (prefer SKU+Date). Exact duplicate will be auto-skipped.

### Problem: 0 rows detected
- Wrong sheet/header format or wrong file.
**Fix:** open the file, confirm headers match required columns; re-export as Excel/CSV with headers.

### Problem: Numbers don’t match Flipkart dashboard exactly
- Check same date basis: **Order Date (cohort)** vs **Settlement Date (bank)** are different views.
- Confirm all lag settlement months uploaded.
- Confirm no missing ads/cost rows.
- Use Reconciliation panel to find the gap.

---

## 8) Team handoff checklist (give this to seller/ops)

Before sharing files with the Nexton team, confirm:

- [ ] Correct account name selected
- [ ] Orders report downloaded (month-wise, all statuses) — has `Order Item ID`
- [ ] Detailed order-item-wise settlement report downloaded by **settlement date** (month + next 1–2 months) — has `Order Item ID`, `Settlement Value`, fee breakup
- [ ] Ads report downloaded (SKU+Date, ONE granularity per period)
- [ ] Cost sheet included/updated for all SKUs
- [ ] Files named clearly: `Type_Month_Account.ext`
- [ ] No duplicate same-content files
- [ ] After upload: Profit Status checked + Reconciliation checked + warnings resolved

---

## 9) What “accurate” means in this app

- **Accurate for the uploaded data:** yes (deduped, merged by Order Item ID, cash-truth from settlement).
- **100% true final business profit:** yes, when the correct complete reports are uploaded (all lag settlements + one ads granularity + full cost sheet). If something is missing, the app shows **Partial/Pending** with reasons instead of guessing.

---

## 10) Quick column reference (for validation)

**Orders:** Order Item ID, Order ID, SKU, Order Date, Status, Quantity, (Selling Price/Invoice Amount optional)  
**Payments/Settlement:** Order Item ID, Settlement Date, Bank Settlement Value, Sale Amount, Commission/Fixed/Collection/Shipping/Reverse Shipping, TCS, TDS, GST on MP Fees, SPF Claim  
**Ads:** Date, SKU, Campaign, Views, Clicks, Ad Spend, Revenue  
**Cost Sheet:** SKU, Product Cost, Packaging Cost (+ GST/loss/weight fields)

---

*Guide version: generated for Nexton P&L (Phase 1–3 accuracy model). If Flipkart changes report names, match by required columns.*