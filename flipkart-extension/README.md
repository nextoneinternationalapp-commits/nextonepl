# Nexton P&L — Flipkart Manager Chrome Extension (MV3)

Dedicated, account-locked Chrome Extension for Flipkart Seller Hub account managers.

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select `f:\NEXTONEPL\flipkart-extension`.
4. In Nexton Portal, open **Seller Hub Sync** (`/seller-hub-sync`) → **Manager Sync Keys**.
5. Generate a key for the target Flipkart account (e.g., `LEVELUP`), then copy the **Portal URL** and **Sync Key** (`nxfk_...`).
6. Click the Nexton Flipkart Extension icon in Chrome to open the Side Panel, paste both values, and click **Verify & Connect**.

## Features

- **Account-Locked Security:** Each key is HMAC-signed and locked to one specific Flipkart seller account. Admin can revoke any key in 1 click.
- **SKU Profit & Loss View:** Instant search, filters (`Profit`, `Loss`, `No Cost`, `Ret >30%`), and sorting (`Biggest Loss`, `Highest Profit`, `Highest Ads`, `Return %`).
- **Ads Performance View:** SKU-wise and Campaign-wise spend, revenue, ROAS, TACoS, clicks, and verdicts (`SCALE`, `OPTIMIZE`, `STOP`, `MONITOR`).
- **Earnings Summary Capture & Submit:** Captures Seller Hub Payments → Earnings Summary (Tabular View) via JSON hook / DOM fallback, queues multiple months, and submits them to the Admin Review Queue on `/seller-hub-sync`.
- **Fast ETag Caching:** Uses `If-None-Match` (`304 Not Modified`) + `chrome.storage.local` caching for instant panel loads.
