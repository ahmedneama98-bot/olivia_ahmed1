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
- Limitation: balances (`boxes`) are last-writer-wins per box, not summed; sync before working on a second device. The mobile app is read/lookup oriented (no sale entry); the 21k catalog is bundled, not synced. The SQL policy is open demo-grade; restrict it before production.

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
