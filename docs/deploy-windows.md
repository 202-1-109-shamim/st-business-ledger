# Windows Server deployment (HTTPS + MySQL)

Run ST Business Ledger on Windows Server behind HTTPS for browser and Play Store (TWA) clients.

## Architecture

```
Internet (80/443) → Caddy or IIS ARR → Node on 127.0.0.1:3000 → MySQL on 127.0.0.1:3308
```

Only **80/443** should be reachable from the public internet. Do not expose MySQL or the Node port.

## 1. MySQL (localhost only)

1. Install MySQL 8+. Prefer a dedicated instance or bind to `127.0.0.1` only (`my.ini`: `bind-address=127.0.0.1`).
2. Create database and least-privilege user:

```sql
CREATE DATABASE st_ledger CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'st_ledger'@'localhost' IDENTIFIED BY 'STRONG_PASSWORD_HERE';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES
  ON st_ledger.* TO 'st_ledger'@'localhost';
FLUSH PRIVILEGES;
```

3. Never use an empty password in production. Root should also have a strong password and not be used by the app.

This project’s default local port is **3308** (`MYSQL_PORT`). Point production at your real MySQL port (often `3306`).

## 2. App install

```powershell
cd C:\apps\st-business-ledger
npm install --omit=dev
```

Exactly **two** fixed Super Admins (set `ADMIN1_*` / `ADMIN2_*` in `.env`, then):

```powershell
npm run ensure-admins
```

This upserts both accounts and deactivates any other `super_admin`. Public shop self-register is disabled; create shops from the Admin panel. Full go-live steps: [go-live-checklist.md](./go-live-checklist.md).

## 3. Environment (production)

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `production` — enables Secure cookies, HSTS, refuses empty `MYSQL_PASSWORD`, default listen `127.0.0.1` |
| `MYSQL_HOST` | yes | `127.0.0.1` |
| `MYSQL_PORT` | yes | e.g. `3306` or `3308` |
| `MYSQL_USER` | yes | least-privilege user |
| `MYSQL_PASSWORD` | yes | non-empty in production |
| `MYSQL_DATABASE` | yes | `st_ledger` |
| `PORT` | no | default `3000` |
| `LISTEN_HOST` | no | default `127.0.0.1` when `NODE_ENV=production`; set explicitly if needed |
| `DATA_DIR` | no | default `data\` under the app (backups, pid) |
| `BACKUP_INTERVAL_HOURS` | no | default `24`; `0` disables scheduled backups |
| `BACKUP_KEEP` | no | default `30` |
| `CHROME_PATH` | no | path to Chrome/Chromium for PDF |

Example PowerShell env for a service wrapper:

```powershell
$env:NODE_ENV = "production"
$env:LISTEN_HOST = "127.0.0.1"
$env:PORT = "3000"
$env:MYSQL_HOST = "127.0.0.1"
$env:MYSQL_PORT = "3306"
$env:MYSQL_USER = "st_ledger"
$env:MYSQL_PASSWORD = "STRONG_PASSWORD_HERE"
$env:MYSQL_DATABASE = "st_ledger"
$env:DATA_DIR = "C:\apps\st-business-ledger\data"
```

## 4. Run as a Windows service (NSSM)

1. Download [NSSM](https://nssm.cc/).
2. Install:

```powershell
nssm install STBusinessLedger "C:\Program Files\nodejs\node.exe" "--no-warnings C:\apps\st-business-ledger\src\server.js"
nssm set STBusinessLedger AppDirectory C:\apps\st-business-ledger
nssm set STBusinessLedger AppEnvironmentExtra NODE_ENV=production LISTEN_HOST=127.0.0.1 PORT=3000 MYSQL_HOST=127.0.0.1 MYSQL_PORT=3306 MYSQL_USER=st_ledger MYSQL_PASSWORD=STRONG_PASSWORD_HERE MYSQL_DATABASE=st_ledger DATA_DIR=C:\apps\st-business-ledger\data
nssm set STBusinessLedger Start SERVICE_AUTO_START
nssm start STBusinessLedger
```

Confirm locally: `Invoke-WebRequest http://127.0.0.1:3000/` — should return HTML. From another host, port 3000 must fail.

## 5. HTTPS reverse proxy

Play Store / Android TWA **requires HTTPS**. Terminate TLS in front of Node.

### Option A — Caddy (simple)

`Caddyfile`:

```
yourdomain.com {
  encode gzip
  reverse_proxy 127.0.0.1:3000
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
  }
}
```

Run Caddy as a service; it obtains Let’s Encrypt certificates automatically when DNS points to the server.

### Option B — IIS ARR

1. Install IIS + URL Rewrite + Application Request Routing.
2. Enable ARR proxy.
3. Bind the site to `yourdomain.com` with an HTTPS certificate.
4. Reverse-proxy `/` → `http://127.0.0.1:3000`.
5. Forward `X-Forwarded-For` so login/OTP IP rate limits see the real client IP.

## 6. Firewall

Windows Firewall (or edge firewall):

* Allow inbound **TCP 80, 443** (public).
* Do **not** allow inbound **3000** or **3306/3308** from the internet.
* RDP/admin ports only from trusted IPs.

## 7. Backups

* App writes JSON backups under `%DATA_DIR%\backups\` (scheduled + Admin UI).
* Copy those files **off-box** daily (OneDrive sync, S3, second disk, or robocopy to a backup host).
* Restore (server stopped):

```powershell
nssm stop STBusinessLedger
npm run restore -- data\backups\stl-....json
nssm start STBusinessLedger
```

## 8. SMTP before launch

Super Admin → **ইমেইল/OTP**: configure SMTP (e.g. Gmail App Password) so password-reset OTP mail works. Without SMTP, owners still get manual reset codes.

Optional local smoke (with MySQL up): `node --no-warnings scripts/smoke-security.js`

## 9. Pre-launch checklist

- [ ] `NODE_ENV=production`, non-empty `MYSQL_PASSWORD`
- [ ] Node listens on `127.0.0.1` only; MySQL localhost only
- [ ] HTTPS works; login cookie has `Secure; HttpOnly; SameSite=Strict`
- [ ] Firewall: 80/443 only public
- [ ] Super Admin created once via `create-admin` (no public signup)
- [ ] SMTP tested (OTP mail)
- [ ] Backup created + off-box copy; restore dry-run once
- [ ] Shop owner + customer flows over HTTPS
- [ ] Digital Asset Links live at `https://yourdomain.com/.well-known/assetlinks.json` (see `docs/play-store-twa.md`)

## 10. Security notes (already in the app)

* Passwords: **Argon2id** for new/changed passwords; legacy scrypt hashes still verify and upgrade on login.
* Policy: min 10 characters, letters + digits, rejects common weak patterns.
* Rate limits: per username and per IP for login, OTP send, and password reset.
* CSRF on mutating APIs; HttpOnly cookies; CSP / Permissions-Policy / nosniff / frame deny.
