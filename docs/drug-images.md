# Drug images (صور الأدوية)

Route `#/images` (desktop only; the mobile app has no thumbnails).

- Storage: IndexedDB `olivia_images` (never localStorage). Keyed by unique item id, with source, URL, fetch date and SHA-256 hash (duplicate images are not stored twice).
- Sources (each rate limited, skipped on failure): Open Food/Beauty/Products Facts, Wikimedia Commons, and optional custom https JSON endpoints in `settings.images.custom`. No manufacturer-site scraping (robots.txt/terms); add licensed sources via custom endpoints.
- Matching: name, strength, company, generic, form, pack, barcode. A strength conflict rejects. **Confirmed** (score >= 0.85, or exact barcode with name similarity) is linked automatically; **review** goes to manual approve/reject; weak is rejected. Quality: min 200px, sane aspect ratio, white-corner check (otherwise review).
- Run: start/stop/resume in batches from the dashboard; re-search missing; stock items first.
- Display: thumbnails beside names in inventory, sales, purchases and search; a default 💊 icon when no image.
- Real sample (6 barcode items, headless): 0 confirmed, 1 review, 5 none. Pharma products are rarely in these open databases, so expect low coverage without a licensed source. Not tested: Electron file:// runs (falls back to FNV hash), long runs.
- No financial data or secrets are touched.
