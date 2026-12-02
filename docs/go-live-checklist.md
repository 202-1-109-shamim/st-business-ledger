# Go-live checklist

In-repo hardening is done (admin-only login, two fixed super admins, public register off). Complete these on the server before public traffic / Play Store.

## 1. Hosting (pick one)

**A. Render (Git push)** — see [deploy-render.md](./deploy-render.md)

- [ ] External MySQL ready (`MYSQL_HOST` not localhost)
- [ ] GitHub connected; `render.yaml` or Web Service
- [ ] Env: `MYSQL_*`, `ADMIN1_*`, `ADMIN2_*`, `MYSQL_SSL=1` if needed
- [ ] Deploy → login `shamim` / `lamia`

**B. Windows Server / VPS** — see [deploy-windows.md](./deploy-windows.md)

- [ ] Domain DNS A/AAAA → server
- [ ] Copy app, `npm install --omit=dev`


## 2. Production `.env`

- [ ] `NODE_ENV=production`
- [ ] `LISTEN_HOST=127.0.0.1`
- [ ] `MYSQL_*` with **non-empty** `MYSQL_PASSWORD`
- [ ] `ADMIN1_*` / `ADMIN2_*` set (`shamim` / `lamia`)
- [ ] Run: `npm run ensure-admins`
- [ ] App as Windows service / process manager

## 3. HTTPS + firewall

- [ ] Caddy or IIS reverse proxy → `127.0.0.1:3000`
- [ ] HTTPS works at `https://yourdomain.com`
- [ ] Only ports **80/443** public; MySQL and Node port closed
- [ ] Login cookie has `Secure; HttpOnly; SameSite=Strict`

## 4. App ops

- [ ] Super Admin login: `shamim` and `lamia`
- [ ] Admin → ইমেইল/OTP (SMTP) tested
- [ ] Create a shop from Admin (no public register)
- [ ] JSON backup + copy off-box
- [ ] Restore dry-run once (server stopped)

## 5. Play Store (TWA)

- [ ] Web live on HTTPS first
- [ ] [play-store-twa.md](./play-store-twa.md): Bubblewrap / Capacitor
- [ ] `/.well-known/assetlinks.json` with real package + SHA-256
- [ ] Privacy policy URL, content rating, screenshots
- [ ] Signed AAB uploaded to Play Console

## Quick verify commands (on server)

```powershell
npm run ensure-admins
$env:NODE_ENV="production"; $env:MYSQL_PASSWORD=""; node src/server.js
# must exit: refuses empty MYSQL_PASSWORD

# With real password:
npm start
```
