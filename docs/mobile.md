# Olivia Mobile (Android + iPhone)

## Architecture decision: Capacitor
`mobile/` is a **Capacitor** project that wraps a mobile-specific shell (`mobile/src/`: `index.html`, `m.css`, `m.js`). The shell loads the **same desktop modules** (`../js/core.js`, `p1..p8.js`, `catalog-seed.js`, `supa.js`, `supa-sync.js`): `Store`, `D` (balances/profit/expiry logic), `Cat` (21k catalog) and `Supa` are reused unchanged. `scripts/build-www.js` copies them into `mobile/www` at build time (nothing is duplicated in git). Expo/React Native was rejected: it would need a full rewrite of the data logic. The desktop app, `index.html` and the Electron `dist\Olivia-Setup-3.0.0.exe` build are untouched (`mobile/` is not in electron-builder `files`).

## Screens
Bottom tabs: الرئيسية (balance, today sales, invoices, alerts KPI strip), المبيعات (invoices + detail sheet), المخزن (filters: low / near expiry / expired / out), الأدوية (search by name, barcode or ingredient in stock + 21k catalog), المزيد (menu).
Menu: المشتريات والدفعات، الموردين، المراجعين، التقارير، الخدمات الذكية (shortage forecast from the last 30 days of sales)، الموظفين، سجل العمليات، المزامنة.
Barcode: native ML Kit scanner under Capacitor (`@capacitor-mlkit/barcode-scanning`), else `BarcodeDetector` + camera, else manual entry.

## How the phone gets the data (same figures as desktop)
Local storage is the source of truth on each device. To share data, enable Supabase (Settings → System on desktop, or "المزامنة" in the app), run `docs/supabase.sql` once, then:
1. Desktop: "مزامنة الآن" (push) uploads sales, purchases, suppliers, patients, employees, log, tickets, inventory, **boxes (cash balances)**, cash transactions and expenses.
2. Phone: "سحب" (pull) merges them in; so the phone shows the same cash balance and figures. Phone → desktop works the same way in reverse.

### Conflict policy (`js/supa-sync.js`, additive, off by default)
- Match by `id`. A pull **never deletes** local records.
- Missing locally → added. Present on both → the copy with the newer `_u` stamp wins (no stamp = oldest).
- `_u` is stamped only on records whose content changed since the last push/pull (hash map in `localStorage` key `olivia_supa_hash`).
- Limitation: balances (`boxes`) are last-writer-wins per box, not summed; sync before working on a second device. The mobile app can record a cash sale (see below); credit sales, returns and purchases stay on desktop. The 21k catalog is bundled, not synced. The SQL policy is open demo-grade; restrict it before production.

## Recording a sale on mobile (المزيد ← فاتورة بيع، or the button on Home)
Search/scan an item → cart (± / delete) → "بيع نقدي" → confirm sheet → done. It calls the **desktop functions unchanged** (`Actions.posAdd/posQty/posDel/posSell` → `completeSale`), so these stay identical to desktop: price comes from the item (no edits), stock cannot go below zero and expired/out-of-stock items are rejected, the sale goes to the "صندوق المبيعات" box, invoice number comes from `pos.no`, an audit-log entry is written, an open shift is required, and drug-interaction/allergy warnings (`Ix.check`) are shown on the confirm sheet and must be acknowledged. Only the UI hooks (`App.render`, `UI.toast`) are redirected to the mobile shell. Cash only, no discount, no credit. The cart is shared with the desktop POS data (`db.pos.cart`).

## Setting up Supabase safely (experimental sync)
1. Back up first: on desktop export/copy your data (Settings → backup) and keep the file; the sync never deletes local records but a newer remote copy overwrites a local record.
2. Create a free project at supabase.com. In **SQL Editor** paste and run `docs/supabase.sql` (creates the JSON tables with RLS enabled).
3. **The shipped policy `olivia_all` is open (anyone with the anon key can read/write).** Before real data: create a Supabase Auth user or restrict the policy (e.g. `using (auth.role() = 'authenticated')`), and keep the project URL private.
4. Settings → API: copy **Project URL** and the **anon / public key only**. Never put the `service_role` key in the app or in git — it bypasses RLS.
5. Enter them in Desktop: الإعدادات → النظام → "الربط مع Supabase" (URL, anon key, tick تفعيل, حفظ). Mobile: المزيد ← المزامنة والإعدادات.
6. Test: on desktop press "مزامنة الآن" (push), check rows in Supabase Table Editor; then on the phone press "سحب" and confirm the cash balance equals desktop's. Test with a copy/demo data before the real pharmacy database.

## Android build status
`npm install`, `npx cap add android` and `npm run sync` (= build www + `cap sync`) succeed; the generated Android project contains the web assets and the ML Kit barcode plugin. `assembleDebug` was **not** run: no Android SDK/ANDROID_HOME in the build environment. Run it locally: `cd mobile/android && gradlew assembleDebug` (needs Android Studio / SDK + JDK 17), after adding the CAMERA permission to `AndroidManifest.xml`.

## Quick run
```
cd mobile
npm install
npm run serve            # browser preview at http://localhost:8100 (use Chrome devtools phone mode)
npm run add:android      # once (needs Android Studio + JDK 17)
npm run android          # build www, cap sync, open Android Studio -> Run
npm run add:ios          # once (macOS only, Xcode + CocoaPods)
npm run ios
```
Camera permissions: add `NSCameraUsageDescription` to `ios/App/App/Info.plist`; Android needs `<uses-permission android:name="android.permission.CAMERA"/>` (the ML Kit plugin docs cover both).

## Verified / not verified
Verified headlessly: build script, all 13 mobile routes render at 390x844 with 0 JS errors, no horizontal overflow, cash balance equals desktop (2,902,711.33), invoice sheet, drug search, desktop 19 routes still 0 errors. Not verified: real Android device, any iOS build (needs Mac/Xcode), native barcode scan, live Supabase (push/pull logic tested against a mocked REST backend: push 199 rows, pull added 1 / updated 1 by newer _u, local data kept).
