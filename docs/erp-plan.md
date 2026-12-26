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
