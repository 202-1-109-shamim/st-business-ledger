# ST BUSINESS LEDGER

Bangla job-work accounting and memo system for footwear factories / shoe-work shops.
Multi-tenant (many shops, isolated data), three roles: **Super Admin**, **Shop Owner**, **Factory Owner / Customer**.

**Stack:** Node.js 22.13+ (`node:http`, `node:crypto`, `node:test`) + **MySQL 8** via `mysql2`, vanilla HTML/CSS/JS single-page UI.

## 1. Requirements
| Need | Why |
|---|---|
| Node.js **22.13 or newer** (`node -v`) | runtime |
| MySQL 8+ listening on **localhost:3308** (default) | primary database |
| Google Chrome or Chromium + a Bengali font (e.g. `fonts-noto-core` / Noto Sans Bengali) | server-side **PDF** generation. Without Chrome everything else works, PDF buttons show a clear error (HTTP 503). |

Ubuntu/Debian example: `sudo apt install chromium fonts-noto-core` (binary may be `chromium` or `chromium-browser`). Set `CHROME_PATH=/path/to/chrome` if it is not auto-detected.

## 2. Install and run
```bash
cd st-business-ledger
npm install
npm run mysql:3308                                              # optional: local mysqld on :3308 (Windows MySQL 8 install)
npm test
# set ADMIN1_* / ADMIN2_* in .env, then:
npm run ensure-admins
npm start                                                       # http://localhost:3000
```
Tables are created automatically in database `st_ledger`. Public self-register is **off**; only the two fixed Super Admins log in via the UI. Create shops from Admin. To import an old SQLite file: `npm run migrate-sqlite`. Go-live: [`docs/go-live-checklist.md`](docs/go-live-checklist.md).

MySQL env (defaults shown):
```
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3308
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=st_ledger
```
Also: `PORT` (3000), `LISTEN_HOST` (`127.0.0.1` in production), `DATA_DIR` (`data/`), `NODE_ENV=production` (Secure cookies + HSTS; refuses empty `MYSQL_PASSWORD`), `CHROME_PATH`, `BACKUP_INTERVAL_HOURS` (24; `0` = off), `BACKUP_KEEP` (30).

## 3. First use
1. Splash → **অ্যাডমিন লগইন** with one of the two fixed accounts (`shamim` / `lamia` after `npm run ensure-admins`).
2. Super Admin creates/activates shops from **দোকান তালিকা** (no public signup).
3. Open a shop (admin mode) to set rates, add customers, memos, payments, reports.
4. Default work types are seeded per shop: স্ক্রিন মারা, রং মারা, ডাইস মারা, সেলাই, অন্যান্য কাজ (rate 0 until set; rename/add more in settings).

## 4. Production
* **Render (Git):** see [`docs/deploy-render.md`](docs/deploy-render.md) — binds `0.0.0.0` automatically; needs external MySQL.
* **Windows Server:** see [`docs/deploy-windows.md`](docs/deploy-windows.md) (service, HTTPS proxy, firewall, backup, SMTP).
* **Play Store (TWA):** see [`docs/play-store-twa.md`](docs/play-store-twa.md).
* Local production behind a proxy: `LISTEN_HOST=127.0.0.1`. Cloud/Render: leave unset or `0.0.0.0`.
* Keep `data/` out of git and private. No secrets are in frontend code; no API keys exist.
* Rate limiting is per username and per IP (login / OTP / reset).

## 5. Backup and restore
* **Create:** Super Admin → ব্যাকআপ → "এখনই ব্যাকআপ নিন". Creates a verified **JSON** dump of all tables (SHA-256). Scheduled backups run every `BACKUP_INTERVAL_HOURS`; the newest `BACKUP_KEEP` are kept in `data/backups/`.
* **Verify:** ব্যাকআপ → "যাচাই".
* **Restore (server must be stopped):**
```bash
npm run restore -- data/backups/stl-....json
npm start
```
  Refuses if the server is running or the backup is invalid; first writes a safety JSON backup, then loads the dump into MySQL.
* **Shop owners** can download their own shop's data as JSON (সেটিংস → ব্যাকআপ). That is an export, not a full restore tool.

## 6. Passwords
New and changed passwords use **Argon2id** (min 10 chars, letters + digits). Legacy scrypt hashes still verify and are upgraded on successful login. Resets use **email OTP** when SMTP is configured (Admin → ইমেইল/OTP), otherwise **one-time codes** issued by the shop owner (customer) or Super Admin (owner). Codes are single-use, hashed, and rate-limited.

## 7. Licenses
* `lifetime` (default): one payment, never expires, a second license payment is refused.
* `yearly`: verified payment gives 365 days; expiry is applied automatically at startup, hourly and on each request. An **expired** shop becomes **read-only** (can view, print, export, and pay for renewal; cannot create/edit). Renewal extends from the current end date. Expiry/suspension never deletes data.
* Payments are **recorded by the shop and verified manually by Super Admin**. There is **no payment-gateway integration**: bKash/Nagad/bank are only labels for a manually entered transaction ID.

## 8. Accounting rules (enforced on the server)
`current due = opening balance + memo charges + approved adjustments − payments` (voided memos excluded). Opening balance is one DB row per customer (unique index) so it cannot be counted twice. Memo items store the **applied rate**, so later default-rate changes never alter old memos. Payments are separate rows; duplicates are blocked by an idempotency key and by method+reference; overpayment is rejected. Memo edits/voids/adjustments require a reason and log old/new value, user and time. Money is stored as integer paisa.

## 9. Tests
* `npm test` — 17 automated API/security/accounting tests (tenant isolation, customer isolation, totals, rate history, opening balance, partial/full/duplicate payments, license expiry/renewal/lifetime, password reset, PDF content, CSV, audit logs, backup/restore).
* `npm run e2e` — optional browser test (needs `puppeteer-core` and Chrome; set `PUPP=` path to puppeteer-core and `CHROME=`). Drives the real UI at 390 px and 1280 px, downloads real PDFs through the buttons and audits every `onclick` target. Results from the delivery run: `docs/e2e-report.json`; screenshots: `docs/screenshots/`.

## 10. Known limitations / not done (please read)
* **Stack differs from the spec** (Node + SQLite instead of Laravel + MySQL).
* **No real payment gateway** (bKash/Nagad/card). Method fields are records only.
* **Excel:** CSV (UTF-8 with BOM, opens in Excel) only; no native .xlsx.
* PDF needs Chrome/Chromium and a Bengali font on the server; tested only with Chromium on Linux.
* Browsers tested: headless Chromium only (390 px phone and 1280 px desktop). **Not tested** on real Android/iOS devices, Safari, Firefox, or with screen readers; Web Share (the "শেয়ার" button) is untested on devices.
* HTTPS is not configured/tested here; Secure-cookie/HSTS code paths exist but were not exercised over TLS.
* Visual match is close but **not pixel-exact**: avatars are colored initials (mockup uses photos), date pickers use the browser's native format (not Bangla digits), the mockup's marketing strips/phone frames are not reproduced, and the admin sidebar uses অডিট লগ / ব্যাকআপ / পাসওয়ার্ড in place of the mockup's কাস্টমার তালিকা / রিপোর্ট / সেটিংস (the admin deliberately cannot browse shops' customers).
* Super Admin revenue summary covers license revenue only; "inspect tenant access/security issues" is limited to the audit log.
* "Yearly" means 365 days. Restore is command-line only (by design). Single-process SQLite; load/performance not tested.
* Accessibility has not been audited.
