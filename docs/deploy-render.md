# Deploy on Render

This app runs on Render as a **Node Web Service** + **external MySQL** (Render does not host MySQL).

## 1. MySQL first

Create a MySQL 8 database (Railway, Aiven, PlanetScale, or any host). Note:

- Host, port, user, password, database name
- Allow connections from the internet (or Render IPs)
- Usually enable TLS → set `MYSQL_SSL=1`

## 2. Push repo to GitHub

Connect the repo in Render → **New → Blueprint** (`render.yaml`) or **Web Service**.

- **Build:** `npm install --omit=dev`
- **Start:** `npm start`
- **Node:** 22+

## 3. Environment variables (required)

| Key | Value |
|-----|--------|
| `NODE_ENV` | `production` |
| `LISTEN_HOST` | `0.0.0.0` (auto on Render even if omitted) |
| `MYSQL_HOST` | your managed host (**not** `127.0.0.1`) |
| `MYSQL_PORT` | `3306` (or provider port) |
| `MYSQL_USER` | … |
| `MYSQL_PASSWORD` | non-empty |
| `MYSQL_DATABASE` | `st_ledger` |
| `MYSQL_SSL` | `1` if provider requires TLS |
| `ADMIN1_USER` / `ADMIN1_PASSWORD` / … | shamim + profile |
| `ADMIN2_USER` / `ADMIN2_PASSWORD` / … | lamia + profile |
| `ENSURE_ADMINS_ON_START` | `1` (default on Render when passwords set) |

`PORT` is set by Render automatically.

## 4. After first deploy

1. Open `https://YOUR-SERVICE.onrender.com`
2. Login: `shamim` / `lamia`
3. Admin → SMTP for OTP mail
4. Optional: custom domain in Render → use that URL for Play Store TWA / `assetlinks.json`

## 5. What was fixed for Render

- Bind **`0.0.0.0`** automatically when `RENDER` env is present (not `127.0.0.1`)
- Skip local **PID file** lock on PaaS
- Refuse start if cloud + MySQL host is localhost
- Optional **`MYSQL_SSL=1`**
- Auto **`ensure-admins`** on start when admin passwords are set
- Secure cookies in production / HTTPS

## 6. Limits

- Free Render web services **sleep** when idle — cold start can take ~1 minute
- Disk is ephemeral unless you add a **Persistent Disk** for `DATA_DIR` backups
- PDF needs Chrome — usually unavailable on Render (HTTP 503 on PDF buttons); rest of the app works
