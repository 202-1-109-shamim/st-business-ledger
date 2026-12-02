'use strict';
require('../src/load-env').loadEnv();
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { open } = require('../src/db');
const { createServer } = require('../src/app');

(async () => {
  // 1) production empty MYSQL_PASSWORD
  {
    const r = spawnSync(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'src', 'server.js')], {
      env: { ...process.env, NODE_ENV: 'production', MYSQL_PASSWORD: '' },
      encoding: 'utf8',
    });
    const out = (r.stderr || '') + (r.stdout || '');
    if (r.status === 0 || !/MYSQL_PASSWORD/.test(out)) {
      console.error('FAIL prod empty password guard', r.status, out);
      process.exit(1);
    }
    console.log('OK production refuses empty MYSQL_PASSWORD');
  }

  const db = await open();
  const shamim = await db.prepare("SELECT username,role,active FROM users WHERE username='shamim'").get();
  const lamia = await db.prepare("SELECT username,role,active FROM users WHERE username='lamia'").get();
  const legacy = await db.prepare("SELECT username,active FROM users WHERE username='admin'").get();
  if (!shamim?.active || shamim.role !== 'super_admin' || !lamia?.active || lamia.role !== 'super_admin') {
    console.error('FAIL expected active shamim+lamia', { shamim, lamia });
    process.exit(1);
  }
  if (legacy && legacy.active) {
    console.error('FAIL legacy admin should be inactive', legacy);
    process.exit(1);
  }
  console.log('OK dual admins in DB');

  const prev = process.env.ALLOW_PUBLIC_REGISTER;
  delete process.env.ALLOW_PUBLIC_REGISTER;
  const srv = createServer(db, { publicDir: path.join(__dirname, '..', 'public') });
  if (srv.ready) await srv.ready;
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const login = async (user, pass) => {
    const res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user, password: pass }),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };

  const u1 = process.env.ADMIN1_USER, p1 = process.env.ADMIN1_PASSWORD;
  const u2 = process.env.ADMIN2_USER, p2 = process.env.ADMIN2_PASSWORD;
  const l1 = await login(u1, p1);
  const l2 = await login(u2, p2);
  if (l1.status !== 200 || l1.body.role !== 'super_admin' || l2.status !== 200 || l2.body.role !== 'super_admin') {
    console.error('FAIL dual login', l1, l2);
    process.exit(1);
  }
  console.log('OK both admins login');

  const reg = await fetch(`${base}/api/register-shop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shop_name: 'X', phone: '017', username: 'xshop', password: 'password11' }),
  });
  if (reg.status !== 403) {
    console.error('FAIL register should 403', reg.status, await reg.text());
    process.exit(1);
  }
  console.log('OK public register blocked');

  await new Promise((x) => srv.close(x));
  await db.close();
  if (prev !== undefined) process.env.ALLOW_PUBLIC_REGISTER = prev;
  console.log('OK smoke live-ready');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
