# OLIVIA Smart ERP + AI — audit and phased plan

Backup taken before any change: `C:\Users\pc\Olivia-backup-erp-20261227-023312\` (git bundle, js/css/html copies, %APPDATA%\Olivia).

## 1. Audit of the existing app

| Area | What exists | Gap vs spec |
|---|---|---|
| Storage | `localStorage['olivia_db_v3']` (single JSON), Supabase experimental sync, offline-first | No real backend: permissions can only be enforced in the client data/action layer |
| Auth | (before Phase 1) plaintext 4-digit PINs, demo PINs shown on login | Fixed in Phase 1 (see `docs/auth.md` section below) |
| Roles | `ROLES` in `js/p4.js` (manager/cashier/pharmacist/accountant) + tab lists | Granular permissions, employee role added in Phase 1 |
| Sales | POS, shifts, cash box, returns, discounts, invoices, print | Payment-method split, cancel-with-approval, cashier on every record |
| Purchases | Purchase/receive, batches with expiry (p7) | Bonus (percent/free pieces) and effective unit cost, payment type |
| Suppliers | Basic suppliers, debts | Settlement workflow, receipts, rating, price history |
| Analytics | Reports/profit in p3/p5 | True profit after bonus/discount/returns, dead stock, trends |
| Inventory | Batches, expiry, stocktake basic | FEFO, forecast, configurable alerts, approval for adjustments |
| Finance | Cash box, expenses | Bank/e-wallet accounts, capital, per-movement ledger |
| Audit | `Store.log` | old/new values, reasons, approval workflow, anomaly alerts |
| AI | `smart` page (rules) | Grounded manager answering from DB queries |
| Images | `js/images.js` | Integrate into sales/purchases/search |
| Mobile | Capacitor app sharing modules | No auth yet, no notifications |
| Multi-branch | none | Add `branchId` to records |

## 2. Main risk and proposed approach

With localStorage only, anyone with DevTools can edit data directly. Phase 1 enforces permissions at the Actions layer (every mutating action is gated and audited, denied attempts are logged) and strips cost/profit from the UI. True enforcement of "even via direct API calls" requires the data to live behind a service:

1. **Recommended:** Electron main-process service (IPC) owning the DB file; renderer holds only a session token; cost/profit fields are removed server-side for employees. Offline sales stay local.
2. **Cloud:** Supabase Auth + RLS + column-limited views (anon key only, never service_role); desktop keeps offline queue.
3. Both, with the local service as source of truth and Supabase as sync.

Needs the user's decision before Phase 2+.

## 3. Phases (each tested; stop on critical errors)

1. Login, roles, hashed passwords, forced change, permission gating — **done** (`js/auth.js`).
2. Sales/purchases/bonus: `purchases` (bonus, effectiveCost), `sales` (payment method, cashier).
3. Suppliers/debts/settlement: `suppliers`, new `supplierPayments`.
4. Inventory/batches/expiry/stocktake: `meds.batches`, `stocktakes`, approvals.
5. Finance/cash/capital: `accounts`, `ledger`, `capital`.
6. Sales and supplier analytics + price comparison (read-only over the above).
7. Forecasting / smart purchasing and supplier rating.
8. Employee monitoring / audit / approvals / anomaly alerts.
9. OLIVIA AI Manager (DB-grounded; recommends only).
10. Mobile, notifications, reports (WhatsApp only via official API after admin activation).
11. Full testing and final release (needs user approval).

Multi-branch: add `branchId` to records from Phase 2 onward, default `main`.

Open note: the term «فاقدي» in the suppliers section was **not** interpreted and is left out pending clarification.

## 4. Phase 1 behaviour

- Login with username + password; `admin` / `123123` forces a password change on first login (8+ chars, letters and digits, not weak, not the username).
- Passwords are stored as salted iterated SHA-256 (3000 rounds) — acceptable for Phase 1; move to PBKDF2/argon2 in the service layer.
- Existing PIN users are migrated (hashed, forced change); old demo users are disabled, not deleted. Pre-migration backup in `olivia_backup_pre_auth`.
- Roles: manager (all), accountant (cost, finance), pharmacist (discount, cancel), cashier, employee (name/image/barcode/qty/sale price only).
- Per-user extra permissions; users page at `#/employees/users` (last manager protected).
- 5 failed logins lock the account for 60 s; unauthorized actions are blocked, toasted and logged as «مرفوض».
- Not covered yet: mobile login, server-side enforcement.

---

## Update: option A (service layer) + Phase 2

### Service architecture (Phase 1 migrated)
- `service/olivia-service.js` owns the database (`userData/olivia-data/olivia-vault.json`, atomic writes + `.bak`) in the Electron main process. The renderer never holds hashes, and receives a **snapshot filtered per user** (no cost/bonus/supplier/finance data without `cost.view` / `finance.view`).
- Every write goes through `commit()`, which validates the whole change set atomically (rejected = nothing applied + audited). Sessions are token based (8 h idle), scrypt passwords, lockout after 5 failures.
- Transports: Electron IPC (`preload.js` -> `olivia:call`) and an optional HTTP/LAN transport (`service/http.js`, port 8787) enabled with `OLIVIA_LAN=1` or an `enable-lan` file in userData. Mobile can later call `POST /api/<method>` with `{token,payload}` using the same methods. Off by default.
- In a plain browser (no Electron/service) the app keeps the previous client-side mode, so offline local sales are never blocked.
- First launch in service mode migrates the browser's localStorage DB into the vault once (a `legacy-import-backup.json` is kept) and then removes the localStorage copy.

### Phase 2 (sales / purchases / bonus)
- `js/calc.js` is shared by the UI and the service: effective unit cost = total cost / (qty + bonus pieces); bonus = free pieces and/or percentage of qty. Example 100 x 5,000 + 10% = 500,000 / 110 = 4,545.45.
- Receive page (`#/purchases/receive`): bonus pieces, bonus %, effective cost column, payment type cash / credit / partial. Free pieces are added to stock and the batch records qty received, effective cost and bonus.
- The service recomputes bonus, received qty, effective cost, total, paid and remaining for every new purchase (client values are ignored). Credit sales are forced unpaid with `remaining`; the cashier and COGS are stamped by the server.
- Not in this phase: dedicated purchase-return flow, price-history/comparison (Phase 6), stock-qty approval (Phase 4).

### Tests
`apitest.js` (service over HTTP, 30 checks incl. tamper attempts) ALL PASS; `phase2.js` (11 server checks) ALL PASS; `rcvui.js` (UI receive flow) ALL PASS; legacy `authtest2.js` ALL PASS; 21 desktop routes 0 JS errors.
## Phase 3 - Suppliers, debts, settlement (done)
- New permission `supplier.settle` (manager only). Service method `suppliers.settle` runs `Calc.settle` on the server DB (FIFO allocation; modes full / partial / advance), reduces the cash box, writes cashTx (with user), `supPayments` (history + receipt data) and the audit log. Unauthorised calls are denied and audited.
- `commit()` guards: `supPayments` and supplier `credit` are server-owned; `paid` of existing purchases cannot be changed by clients; purchases with a disabled payType are rejected. Employees/non-finance users get empty `supPayments`.
- UI (`js/p9.js`): supplier detail (totals, paid, remaining, credit, last purchase, status, invoices, payment history, linked cash movements), settlement modal, printable receipt, payment types card in Inventory > Settings (`settings.payTypes`, labels/enabled; cash always on). Receive page payType options come from settings.
- Left out: the term `فاقدي` (not assumed).
- Tests: phase3.js 18/18, apitest, phase2, rcvui, authtest2 all pass; settleui (UI settlement + receipt + pay types) pass; 21 routes 0 JS errors; Electron IPC smoke test against dist\win-unpacked (OliviaIPC exposed, token rejection, login, settle guard) pass.
- Limitations: Supabase sync and mobile are not service-aware yet; advance credit is recorded, not auto-applied to new invoices.

## Phase 4 - Inventory, batches, expiry, stocktake (done)
- `js/stock.js` (shared by browser + Electron service): per-batch records (`id`, `left`), FEFO allocation, configurable expiry levels (`settings.expiryLevels`, default 30/60/90 + expired), rescue list, supplier return list (`returnWindowDays`), dead stock (`deadDays`), stock-out forecast and suggested purchase (`forecastDays`, `coverDays`) - real sales only.
- Service: new perms `stock.count` (pharmacist) and `stock.approve` (manager). Methods `stock.adjust`, `stock.decide`, `stocktake.start/count/submit/decide`. `stocktakes`, `approvals`, `stockMoves` are server-owned (client cannot forge/wipe).
- Stock gate in `commit()`: a quantity change not explained by a sale/return/purchase/transfer is rejected unless the user has `stock.approve` (then logged as a manual stock move). Sales get an `item.fefo` lot stamp.
- Stocktake: full / partial (location or type) / barcode; applies `counted - systemAtStart` only after approval, so sales during the count are kept. Cost/value hidden without `cost.view`.
- UI: inventory pages "الدفعات والصلاحية", "الجرد الذكي", "التوقع والراكد", settings card; `medStock`/`medDispose` now need a reason and an approval for non-managers.
- Tests: phase4.js 52/52, stkui.js, regressions phase2/3, rcvui, settleui, authtest2, apitest all pass; 25 routes 0 JS errors.
- Limitations: legacy (no service) mode has no server enforcement; Supabase/mobile are not service-aware; pharmacists cannot add a med with qty>0 directly; counters see system qty (no blind count).
## Phases 5-11 (implemented)
- `js/erp.js` (shared by browser and service): finance (cash boxes, accounts, capital, income, shifts expected-vs-counted), true-profit analytics (after bonus, discounts, returns, COGS), supplier price comparison incl. bonus, cheaper-supplier alert, ratings, purchase split, purchase plan, anomalies, approvals, grounded AI (`ask`, `dailyReport` 10 items), notifications, smart search, camera-text recognition, branch report.
- Service (`erp.query`, `fin.op`, `shift.open/close`, `supplier.rate`, `ops.decide`, `whatsapp.send`): permissions `finance.manage` / `ops.approve`; discount above limit, invoice cancel/return and large price changes need a single-use approved grant (pending request is queued on rejection); price changes are audited old/new/user/time.
- WhatsApp: official Cloud API only, admin-triggered, needs `settings.whatsapp.enabled` and token from env `OLIVIA_WA_TOKEN` (never stored); never auto-sent. Not tested against the live API (fetch is injected in tests).
- UI: tab "الإدارة الذكية" (`js/p11.js`): dashboard cards, finance, analytics, prices, plan, security/approvals, AI manager, search, branches, notifications. Non-blocking cheaper-price alert on the receive form.
- Tests: accept.js 87/87 (17 acceptance scenarios + WhatsApp), phase2/3/4 pass, 39 routes 0 JS errors/no NaN, authtest2/apitest/rcvui/settleui/stkui pass. Fixed a Phase-4 bug (UI.stat argument order on batches/stocktake cards).
- Limitations: legacy mode has no server enforcement; mobile and Supabase sync not service-aware; per-branch stock not implemented (multi-branch report ready, disabled by default); box recognition is barcode/text only; credit auto-apply not implemented; «فاقدي» intentionally left out.

## Mobile link + OLIVIA AI (final phase)
- **Mobile link (LAN 8787):** admin enables LAN in Notifications -> LAN card (address list shown; off by default). HTTP allowlist only: status, login, logout, me, get, changePassword, sales.sync, erp.query, ai.*; import/commit/users/lan/backup/fin.op/whatsapp/med.import/ai.config are 403 remotely. Login rate-limited, 4 MB body cap. Mobile (`mobile/src/link.js`) logs in with the same accounts, stores only the token, pulls a per-user snapshot (employees get no cost/bonus/profit), queues sales offline and syncs via `sales.sync` (idempotent by id, server computes price/cost/stock; oversold flagged).
- **AI assistant:** `service/ai.js`. Key only from env `OLIVIA_OPENAI_KEY` or the encrypted key file (machine+user bound); never in frontend. Function-calling over permission-scoped read tools (25 rows max); writes staged as pending actions and only executed after `ai.decide` by the owner; all audited; can be disabled; clear Arabic message with no key. UI: `js/ai-chat.js` (`#/smart/chat`).
- **Extras:** `service/extras.js` liquidity 7/15/30 (debt payments never counted as expenses), debt plan (recommendation, 14-day reserve), customer analytics (names masked unless admin), medical interaction/alternatives structure (`med.import` with source + date; empty until an admin imports a licensed dataset), backups (auto daily + manual + restore with pre-restore backup), daily/monthly reports, login registry.
- **Tests:** `node test/ai.test.js` 58/58, `node test/extras.test.js` 32/32, browser route test in service mode (admin, 25 routes + chat): 0 JS errors, no NaN.
- **Needs from the user:** OpenAI key (live test pending; mocked endpoint tested), licensed medical dataset, OCR engine for prescriptions, WhatsApp official API credentials. Limitations: LAN is plain HTTP; per-branch stock not implemented; device registry = login audit only.
