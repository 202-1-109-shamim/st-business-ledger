'use strict';
require('../src/load-env').loadEnv();
const { open } = require('../src/db');
const { createServer, hashPw } = require('../src/app');

async function boot() {
  const dbName = process.env.MYSQL_DATABASE_TEST || ('st_ledger_test_' + process.pid + '_' + Math.random().toString(36).slice(2, 7));
  process.env.MYSQL_DATABASE = dbName;
  process.env.ALLOW_PUBLIC_REGISTER = '1'; // tests still use /api/register-shop
  const db = await open(dbName);
  // clean slate for tests
  await db.exec('SET FOREIGN_KEY_CHECKS=0');
  const { TABLES } = require('../src/backup');
  for (const t of [...TABLES].reverse()) await db.exec(`DELETE FROM \`${t}\``);
  await db.exec('SET FOREIGN_KEY_CHECKS=1');

  const srv = createServer(db, { publicDir: '/nonexistent' });
  if (srv.ready) await srv.ready;
  await new Promise(r => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  await db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'super_admin')").run('root', await hashPw('rootpassword1'));
  const client = () => {
    let cookie = '', csrf = '';
    const c = {
      async call(method, url, body) {
        const r = await fetch(base + url, {
          method,
          headers: { 'Content-Type': 'application/json', cookie, 'x-csrf-token': csrf },
          body: body ? JSON.stringify(body) : undefined,
        });
        const sc = r.headers.get('set-cookie');
        if (sc) cookie = sc.split(';')[0];
        const t = await r.text();
        let j;
        try { j = JSON.parse(t); } catch { j = t; }
        return { status: r.status, body: j };
      },
      async raw(u) {
        const r = await fetch(base + u, { headers: { cookie } });
        return { status: r.status, buf: Buffer.from(await r.arrayBuffer()), headers: r.headers };
      },
      get: (u) => c.call('GET', u),
      post: (u, b) => c.call('POST', u, b || {}),
      put: (u, b) => c.call('PUT', u, b || {}),
      async login(u, p) {
        const r = await c.post('/api/login', { username: u, password: p });
        if (r.body.csrf) csrf = r.body.csrf;
        return r;
      },
      setCsrf(x) { csrf = x; },
    };
    return c;
  };
  const admin = client();
  await admin.login('root', 'rootpassword1');
  let n = 0;
  async function newShop(name) {
    n++;
    const c = client();
    const un = 'owner' + n;
    const r = await c.post('/api/register-shop', { shop_name: name, phone: '017000000' + n, username: un, password: 'password' + n + n });
    await admin.post(`/api/admin/shops/${r.body.shop_id}/status`, { status: 'active' });
    await c.login(un, 'password' + n + n);
    return { c, shopId: r.body.shop_id, un };
  }
  return {
    db, srv, base, client, admin, newShop,
    close: async () => {
      try { if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections(); } catch { /* ignore */ }
      await Promise.race([
        new Promise(r => srv.close(r)),
        new Promise(r => setTimeout(r, 2000)),
      ]);
      try { await db.close(); } catch { /* ignore */ }
    },
  };
}
module.exports = { boot };
