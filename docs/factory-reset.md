# Factory reset (schema 7)

`js/reset.js` empties all commercial data once per data set (flag `settings.factoryReset`), on desktop and in `mobile/` (it is one of the shared modules).

Emptied: `meds`, `catalog`, `suppliers`, `purchases`, `sales`, `expenses`, `transfers`, `pharmacies`, `cashTx`, `patients`, `log`, `locations`, `shifts`, `recurring`, `orders`, `repayments`, `remLog`, `branchStock`.
Reset: all cash boxes to 0, `pos.no` to 1, `settings.catalog` to 0. `js/catalog-seed.js` is now an empty `CAT_PDF`.

Kept: code, UI, users/employees and permissions, branches, settings, Supabase settings, the data structure.

Backups:
- Existing data is copied to `localStorage['olivia_backup_pre_reset']` before it is wiped (restore from the browser console if needed).
- A file backup made before the reset (outside the repo): `%USERPROFILE%\Olivia-backup-<timestamp>\` (`olivia-localStorage-backup.json`, `catalog-seed.js.bak`).
- The old catalog is also in git history.

After a reset the first sale asks to open a shift (normal first-run flow); the mobile sale screen needs that shift to be open on the desktop first.

## Schema 8: drug list restored

js/catalog-seed.js holds the PDF list again (21,666 entries: 21,340 + 326 barcode-only items named `صنف بدون اسم (barcode)`). js/reset.js re-imports it once (`settings.pdfReloaded`): all entries go to the drug directory, and the 54 with stock become inventory items with one batch each (no purchase or cash entry). Existing items are matched by barcode and never duplicated; sales, suppliers and cash boxes stay empty.
