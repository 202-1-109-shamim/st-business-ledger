'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const { open } = require('../src/db');
const { createServer } = require('../src/app');

(async () => {
  // production guard (empty MYSQL_PASSWORD)
  {
    const { spawnSync } = require('node:child_process');
    const r = spawnSync(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'src', 'server.js')], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        MYSQL_PASSWORD: '',
        MYSQL_HOST: process.env.MYSQL_HOST || '127.0.0.1',
        RENDER: '',
        RENDER_EXTERNAL_URL: '',
        RENDER_EXTERNAL_HOSTNAME: '',
      },
      encoding: 'utf8',
    });
    const out = (r.stderr || '') + (r.stdout || '');
    if (r.status === 0 || !/MYSQL_PASSWORD/.test(out)) {
      console.error('FAIL: production empty MYSQL_PASSWORD should exit', r.status, out);
      process.exit(1);
    }
    console.log('OK production refuses empty MYSQL_PASSWORD');
  }

  const db = await open('st_ledger_smoke');
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync('legacyPass1', salt, 64).toString('hex');
  await db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE username=?)').run('smokeleg').catch(() => {});
  await db.prepare('DELETE FROM users WHERE username=?').run('smokeleg');
  await db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'super_admin')").run('smokeleg', `${salt}:${h}`);

  const publicDir = path.join(__dirname, '..', 'public');
  const srv = createServer(db, { secureCookie: true, publicDir });
  if (srv.ready) await srv.ready;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const login = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'smokeleg', password: 'legacyPass1' }),
  });
  const cookie = login.headers.get('set-cookie') || '';
  const row = await db.prepare('SELECT password_hash h FROM users WHERE username=?').get('smokeleg');
  const home = await fetch(`${base}/`);
  const man = await fetch(`${base}/manifest.webmanifest`);
  const al = await fetch(`${base}/.well-known/assetlinks.json`);

  const report = {
    login: login.status,
    argon2Upgrade: String(row.h).startsWith('$argon2'),
    setCookieSecure: /Secure/i.test(cookie),
    hsts: !!home.headers.get('strict-transport-security'),
    csp: !!home.headers.get('content-security-policy'),
    permissions: !!home.headers.get('permissions-policy'),
    manifest: man.status,
    assetlinks: al.status,
  };
  console.log(JSON.stringify(report, null, 2));
  const ok = report.login === 200 && report.argon2Upgrade && report.setCookieSecure
    && report.hsts && report.csp && report.permissions && report.manifest === 200 && report.assetlinks === 200;
  await new Promise((x) => srv.close(x));
  await db.close();
  if (!ok) {
    console.error('FAIL smoke checklist');
    process.exit(1);
  }
  console.log('OK smoke HTTPS-ready checklist');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
