# Nexton P&L — Amazon India Chrome Extension (MV3)

Seller-activated Chrome Extension connecting **Amazon Seller Central India** (`sellercentral.amazon.in`) and **Amazon Ads Console** (`advertising.amazon.in`) directly to your live **Nexton P&L** portal (Vercel + Turso DB).

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select `f:\NEXTONEPL\extension`.
4. Open your Nexton Portal → switch to **Amazon** → go to **Chrome Extension** (`/amazon/extension`).
5. Copy your **Portal URL** and **Workspace Sync Key** (or single-store token).
6. Click the Nexton Extension icon in Chrome to open the Side Panel, paste both values, and click **Verify & Connect**.

## Features

- **Account Safety Lock:** Reads the active Merchant / Seller ID from Seller Central and blocks uploads if it does not match the selected Portal Amazon store.
- **1-Click Manage Inventory Sync:** Extracts SKU, ASIN, Fulfilment type (`FBA` / `Easy Ship` / `Self-ship`), and stock from Seller Central and auto-seeds missing SKUs into `amz_sku_costs` + `amz_inventory_ledger`.
- **In-Page Report Link Fetcher + Dropzone:** Fetches Settlement V2, All Orders, Returns, and Ads reports using your active Seller Central session and uploads in 350-row deduplicated chunks to `/api/amazon/uploads/ingest`.
- **Live Profit & Break-Even Overlay:** Shows `Net Profit/unit`, `Margin %`, and `Break-Even ₹` right inside Manage Inventory, with a red guardrail warning if a price input drops below break-even.
