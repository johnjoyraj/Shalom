# Shalom Kerala Stores — Progress & Deployment Log

Last Updated: 2026-12-18
Live URL: `https://store.shalomconnect.in`
Latest Deployed Commit: `efb3297` (plus Mobile Barcode Scanning & Checkout Repair commit)
Active Service Worker: `sw.js` (`shalom-store-v23`, `cache: 'no-store'` for HTML + `controllerchange` auto-reload)

## Completed Levels (`see-latest-update.txt`)

| Level | Scope | Status | Key Files |
|---|---|---|---|
| **Mobile Barcode Scanning & Checkout Repair** | Added explicit `barcode` (830 valid manufacturer barcodes `^\d{8,14}$`) and `sku` (1,383 unique SKUs) to `js/products.js` without altering product IDs/stock; updated `findProductByBarcode` & `onBarcodeScanned` in `js/app.js` to search `barcode/ean/gtin/productCode/sku/code/id` across full catalog, report out-of-stock clearly, and prevent invalid barcode false matches; fixed `shalomCart.getTotals().itemCount`; fixed `pickup` vs delivery state in `js/app.js` & `js/billing.js`; added validated create-only `PENDING` guest checkout rule in `database.rules.json` (deployed to `adonaibroadcast-11095`), idempotent async cloud sync in `js/orders.js` & `js/cloud-sync.js`, and authenticated REST fallback in `billing.html`; verified via RTDB emulator (order/barcode + 9/9 stock-check) and browser QA | **DEPLOYED & VERIFIED** | `js/products.js`, `js/app.js`, `js/orders.js`, `js/cloud-sync.js`, `js/billing.js`, `billing.html`, `database.rules.json`, `tests/orders-checkout-rtdb.emulator.test.js`, `sw.js` |
| **Production Reset & Fresh Ops** | Cleared all sample transactional nodes in `adonaibroadcast-11095`, imported 1,383 authoritative products (`shalom_inventory_exact_web_structure.xlsx`) into `js/products.js` and `/stock` (4 categories, 12,340.67 opening units, 0 rejected), preserved 5 staff / 10 suppliers / 110 customers, added weekly Sunday 11:00 PM IST backup (`backup_manager.py`, `.github/workflows/weekly-backup.yml`), admin-only `/system_backups` rules, and Backup/Restore UI in `dashboard.html` | **DEPLOYED & VERIFIED** | `js/products.js`, `js/admin-erp.js`, `dashboard.html`, `database.rules.json`, `backup_manager.py`, `.github/workflows/weekly-backup.yml`, `sw.js` |
|---|---|---|---|
| **Staff Stock Check** | Billing Stock Check modal, multi-match search across full active catalog, per-UID auto-saved/recoverable drafts (`localStorage` + `/stock_check_drafts/{uid}`), `canEditMrp` permission flag in `/approved_staff` & RTDB rules, Admin approval/rejection/history & staff/date filters, counting-staff identity preserved in `stock_movements`, 9/9 RTDB emulator tests passing, RTDB rules published to `adonaibroadcast-11095` | **DEPLOYED & EMULATOR-VERIFIED (Live Auth E2E Pending Google Sign-In)** | `billing.html`, `dashboard.html`, `database.rules.json`, `js/admin-erp.js`, `js/firebase-google-auth.js`, `tests/stock-check-rtdb.emulator.test.js`, `sw.js` |
|---|---|---|---|
| **Level 1** | Cart GST Slabs (`0/5/12/18/28%`), Store Pickup default (`₹0`), Home Delivery zones (`<5km: ₹50`, `5–10km: ₹80`, `>10km: ₹120`), Header/Category consolidation, Search UX (`#catalogHeading`, `#searchClearBtn`), Featured Priority Sorting, Trust Policies (`#policyModal`) | **DONE & VERIFIED LIVE** | `index.html`, `js/cart.js`, `js/app.js`, `css/styles.css` |
| **Level 2** | 4 UI Bugs: `Noto Sans Malayalam` font, crisp `×` SVG close buttons, Modal Z-Index hierarchy + In-Modal Add-to-Kart feedback, `#floatingScanFab` hidden while modals/drawer open, Shalom Kart drawer right-edge overflow fix | **DONE & VERIFIED LIVE** | `index.html`, `css/styles.css`, `js/app.js` |
| **Level 3** | Firebase RTDB Rules (`database.rules.json` with `/approved_staff`, `.validate`, `email_verified`, least-privilege staff check), 3-Tier Google Auth (Admin, Max-3 Billing Staff, Open Customer), Pause/Activate/Remove staff helpers | **DONE & VERIFIED LIVE** | `database.rules.json`, `js/firebase-google-auth.js`, `dashboard.html`, `billing.html` |
| **Level 4** | Single Source of Truth Stock Counts (`ShalomERPCore.getInventorySummary()`), Dashboard Valuation Load More (`+120`) + `DATE` nowrap, `inventory.html` default **Stock Inventory** tab (`?tab=stock`), consolidated header, no nested vertical scrollbars, active pill states, color-coded badges, `🏷️ Barcode` + `✏️ Edit` actions, `+ Add New Product` modal, Edit Product modal, Column Sorting, Page Jump, and safe Reset Confirmation modal | **DONE & VERIFIED LIVE** | `js/erp-core.js`, `js/admin-erp.js`, `dashboard.html`, `inventory.html`, `js/inventory.js` |

## Additional Completed Updates
- **Storefront & Marketing:** Updated Basharatpur address, continuous Mon–Sat `10:00 AM – 8:30 PM` hours, Sunday urgent call (`+91 73793 25499`), `GroceryStore` JSON-LD, `sitemap.xml`, `robots.txt`, `campaign/index.html`, `campaign-kit/` (`google-ads-assets.md`, `google-ads-import.csv`, `top-25-gbp-products.csv`, `whatsapp-broadcast.txt`, `promo-poster.html`).
- **Automations & Admin Reminders:** `js/store-automations.js` (IST Open/Closed & Sunday Urgent Call switch, WhatsApp bill footer + Google Review link, Bulk Order 7-day notice, Weekly Fresh Post generator) and `js/admin-reminders.js` (Queue A & Queue B).
- **Google OAuth & Firebase Auth Console Setup:** Added `store.shalomconnect.in`, `localhost:8085`, `localhost:8086`, `localhost` to Google Cloud OAuth Client `799568472830-4odid77nfbjb8ca1uac8ps97liccpi1r.apps.googleusercontent.com`; enabled Google Sign-In on Firebase project `adonaibroadcast-11095`, set public-facing name to `ShalomStores`, and safelisted the `799568472830-...` Client ID.

## Pending Manual / Optional Follow-Ups for Next Session
1. **Publish `database.rules.json`:** Paste and publish [database.rules.json](database.rules.json) in **Firebase Console → Realtime Database → Rules** (if not yet published).
2. **Minor CSS Polish (Optional):**
   - Toggle `.active` class cleanly between `#fulfillmentPickupBtn` and `#fulfillmentDeliveryBtn` in `js/app.js`.
   - Give `#cartBadgeCount` slightly more right offset or smaller badge size so it doesn't touch the top-right corner of the cart SVG icon.
