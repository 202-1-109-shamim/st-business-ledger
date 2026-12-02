'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { boot } = require('./helpers'); const { findChrome } = require('../src/pdf'); const { expireLicenses } = require('../src/maint');
const { open } = require('../src/db'); const backup = require('../src/backup');
const today = new Date().toISOString().slice(0, 10); const addDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let T; test.before(async () => { T = await boot(); }); test.after(async () => { await T.close(); });
const wt = async (c, n) => (await c.get('/api/work-types')).body.find(w => w.name === n);
const pay = (c, cid, amount, extra = {}) => c.post('/api/payments', { customer_id: cid, amount, payment_date: today, method: 'cash', idempotency_key: 'k' + Math.random(), ...extra });
const pdfText = (buf) => { const f = path.join(os.tmpdir(), 'chk' + Math.random() + '.pdf'); fs.writeFileSync(f, buf); try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } finally { fs.unlinkSync(f); } };
const bnd = (s) => String(s).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const hasChrome = !!findChrome();

test('license: yearly expires automatically, becomes read-only, keeps data, renews; lifetime never expires', async () => {
  const S = await T.newShop('Yearly Shop'); await T.admin.post(`/api/admin/shops/${S.shopId}/license-type`, { type: 'yearly' });
  const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', opening_balance: '100' })).body;
  const lp = await S.c.post('/api/license-payments', { amount: '1500', method: 'bkash', reference: 'Y1' }); await T.admin.post(`/api/admin/license-payments/${lp.body.id}/verify`, {});
  let lic = (await S.c.get('/api/license')).body.license; assert.deepEqual([lic.type, lic.status, lic.expires_at], ['yearly', 'active', addDays(365)]);
  assert.equal((await S.c.get('/api/me')).body.license.status, 'active');
  await T.db.prepare('UPDATE licenses SET expires_at=? WHERE shop_id=?').run(addDays(-1), S.shopId);
  assert.equal((await S.c.get('/api/customers')).status, 200);
  lic = (await S.c.get('/api/license')).body.license; assert.equal(lic.status, 'expired');
  assert.ok(await T.db.prepare("SELECT 1 FROM audit_logs WHERE shop_id=? AND action='license.expire'").get(S.shopId));
  assert.equal((await S.c.post('/api/memos', { customer_id: c.id, memo_date: today, items: [{ work_type_id: 1, quantity: 1 }] })).status, 403);
  assert.equal((await pay(S.c, c.id, '10')).status, 403);
  assert.equal((await S.c.get('/api/customers/' + c.id)).body.ledger.opening, 10000);
  const lp2 = await S.c.post('/api/license-payments', { amount: '1500', method: 'bkash', reference: 'Y2' }); assert.equal(lp2.status, 201);
  assert.equal((await S.c.post('/api/license-payments', { amount: '1500', method: 'bkash', reference: 'Y3' })).status, 409);
  const v = await T.admin.post(`/api/admin/license-payments/${lp2.body.id}/verify`, {}); assert.equal(v.body.expires_at, addDays(365));
  assert.equal((await S.c.get('/api/license')).body.license.status, 'active');
  assert.equal((await pay(S.c, c.id, '10')).status, 201);
  await T.db.prepare('UPDATE licenses SET expires_at=? WHERE shop_id=?').run(addDays(10), S.shopId);
  const lp3 = await S.c.post('/api/license-payments', { amount: '1500', method: 'bkash', reference: 'Y4' }); const v3 = await T.admin.post(`/api/admin/license-payments/${lp3.body.id}/verify`, {});
  assert.equal(v3.body.expires_at, addDays(375));
  const L = await T.newShop('Life Shop'); const lpl = await L.c.post('/api/license-payments', { amount: '5000', method: 'bkash', reference: 'L1' }); await T.admin.post(`/api/admin/license-payments/${lpl.body.id}/verify`, {});
  await T.db.prepare("UPDATE licenses SET expires_at='2000-01-01' WHERE shop_id=?").run(L.shopId); assert.equal(await expireLicenses(T.db), 0);
  assert.equal((await L.c.get('/api/license')).body.license.status, 'active'); assert.equal((await L.c.post('/api/license-payments', { amount: '1', method: 'x', reference: 'L2' })).status, 409);
  assert.ok((await T.admin.get('/api/admin/summary')).body.expired >= 0);
});

test('password reset: one-time code, expiry, single use, rate limit, tenant scoping, session invalidation', async () => {
  const A = await T.newShop('PA'), B = await T.newShop('PB');
  const ca = (await A.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', username: 'pcust', password: 'oldpassword1' })).body, cb = (await B.c.post('/api/customers', { factory_name: 'G', owner_name: 'P', username: 'pcustb', password: 'oldpassword2' })).body;
  const cust = T.client(); await cust.login('pcust', 'oldpassword1'); assert.equal((await cust.get('/api/my/account')).status, 200);
  assert.equal((await A.c.post(`/api/customers/${cb.id}/reset-password`)).status, 404);
  assert.equal((await cust.post(`/api/customers/${ca.id}/reset-password`)).status, 403);
  const r = await A.c.post(`/api/customers/${ca.id}/reset-password`); assert.equal(r.status, 200); assert.match(r.body.code, /^[A-Z2-9]{10}$/);
  assert.ok(!(await T.db.prepare('SELECT token_hash FROM password_resets').all()).some(x => x.token_hash.includes(r.body.code)));
  const anon = T.client();
  assert.equal((await anon.post('/api/reset-password', { username: 'pcust', code: 'WRONGCODE1', new_password: 'newpassword1' })).status, 400);
  assert.equal((await anon.post('/api/reset-password', { username: 'pcust', code: r.body.code, new_password: 'short' })).status, 400);
  assert.equal((await anon.post('/api/reset-password', { username: 'pcustb', code: r.body.code, new_password: 'newpassword1' })).status, 400);
  const ok = await anon.post('/api/reset-password', { username: 'pcust', code: r.body.code.toLowerCase(), new_password: 'newpassword1' }); assert.equal(ok.status, 200);
  assert.equal((await cust.get('/api/my/account')).status, 401);
  assert.equal((await anon.post('/api/reset-password', { username: 'pcust', code: r.body.code, new_password: 'another1234' })).status, 400);
  assert.equal((await T.client().login('pcust', 'oldpassword1')).status, 401); assert.equal((await T.client().login('pcust', 'newpassword1')).status, 200);
  const r2 = await A.c.post(`/api/customers/${ca.id}/reset-password`); await T.db.prepare('UPDATE password_resets SET expires_at=? WHERE user_id IS NOT NULL AND used_at IS NULL').run(Date.now() - 1000);
  assert.equal((await anon.post('/api/reset-password', { username: 'pcust', code: r2.body.code, new_password: 'newpassword2' })).status, 400);
  let last; for (let i = 0; i < 6; i++) last = await T.client().post('/api/reset-password', { username: 'victim', code: 'AAAAAAAAAA', new_password: 'newpassword1' }); assert.equal(last.status, 429);
  const adm = await T.admin.post(`/api/admin/shops/${A.shopId}/reset-owner-password`); assert.equal(adm.status, 200); assert.equal((await A.c.post(`/api/admin/shops/${A.shopId}/reset-owner-password`)).status, 403);
  await T.client().post('/api/reset-password', { username: adm.body.username, code: adm.body.code, new_password: 'ownernewpass1' }); assert.equal((await A.c.login(adm.body.username, 'ownernewpass1')).status, 200);
  const cc = T.client(); await cc.login('pcust', 'newpassword1'); assert.equal((await cc.post('/api/change-password', { old_password: 'bad', new_password: 'whatever123' })).status, 400);
  assert.equal((await cc.post('/api/change-password', { old_password: 'newpassword1', new_password: 'changed12345' })).status, 200); assert.equal((await cc.get('/api/my/account')).status, 200);
  assert.equal((await T.client().login('pcust', 'changed12345')).status, 200);
  const nl = (await A.c.post('/api/customers', { factory_name: 'NoLogin', owner_name: 'N' })).body; assert.equal((await A.c.post(`/api/customers/${nl.id}/reset-password`)).status, 404);
  assert.equal((await A.c.post(`/api/customers/${nl.id}/login`, { username: 'nlogin', password: 'nlpassword1' })).status, 201); assert.equal((await T.client().login('nlogin', 'nlpassword1')).status, 200);
  assert.ok((await T.db.prepare("SELECT COUNT(*) c FROM audit_logs WHERE action LIKE 'password.%'").get()).c >= 4);
});

test('PDF: memo, statement, report are real PDFs with correct figures; access rules hold', { skip: hasChrome ? false : 'Chrome/Chromium not installed' }, async () => {
  const A = await T.newShop('PDF Shop A'), B = await T.newShop('PDF Shop B');
  const c = (await A.c.post('/api/customers', { factory_name: 'Rahim Shoes', owner_name: 'রহিম উদ্দিন', mobile: '01711111111', opening_balance: '1000', username: 'pdfcust', password: 'pdfpassword1' })).body;
  const cb = (await B.c.post('/api/customers', { factory_name: 'Other', owner_name: 'X', username: 'pdfcustb', password: 'pdfpassword2' })).body;
  const w = await wt(A.c, 'রং মারা'); const m = (await A.c.post('/api/memos', { customer_id: c.id, memo_date: today, notes: '<script>alert(1)</script> ভঙ্গুর', items: [{ work_type_id: w.id, quantity: '10', rate: '300' }, { work_type_id: w.id, quantity: '2.5', rate: '120.50' }] })).body;
  await pay(A.c, c.id, '500'); const total = 300000 + 30125;
  const mb = (await B.c.post('/api/memos', { customer_id: cb.id, memo_date: today, items: [{ work_type_id: (await wt(B.c, 'সেলাই')).id, quantity: '1', rate: '10' }] })).body;
  const r = await A.c.raw(`/api/memos/${m.id}/pdf`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.match(r.headers.get('content-disposition'), /attachment; filename="memo-M-0001\.pdf"/); assert.equal(r.buf.subarray(0, 4).toString(), '%PDF');
  const t = pdfText(r.buf); assert.ok(t.includes('M-0001') && t.includes('Rahim Shoes') && t.includes(bnd('3,301.25')) && t.includes(bnd('120.50')), t); assert.ok(t.includes('<script>'));
  const st = pdfText((await A.c.raw(`/api/customers/${c.id}/statement.pdf`)).buf); const due = 100000 + total - 50000; assert.ok(st.includes(bnd((due / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }))) && st.includes('C-001'), st);
  const cu = T.client(); await cu.login('pdfcust', 'pdfpassword1');
  assert.equal((await cu.raw(`/api/memos/${m.id}/pdf`)).status, 200); assert.equal((await cu.raw('/api/my/statement.pdf')).status, 200);
  assert.equal((await cu.raw(`/api/memos/${mb.id}/pdf`)).status, 404); assert.equal((await cu.raw(`/api/customers/${c.id}/statement.pdf`)).status, 403);
  assert.equal((await A.c.raw(`/api/memos/${mb.id}/pdf`)).status, 404); assert.equal((await A.c.raw(`/api/customers/${cb.id}/statement.pdf`)).status, 404); assert.equal((await T.client().raw(`/api/memos/${m.id}/pdf`)).status, 401);
  const rp = await A.c.raw(`/api/reports.pdf?from=${today}&to=${today}`); assert.equal(rp.status, 200); assert.ok(pdfText(rp.buf).includes(bnd('3,301.25')));
  assert.equal((await A.c.raw('/api/reports.pdf?from=bad&to=x')).status, 400);
});

test('CSV export: BOM, totals, injection-safe; shop export is tenant-scoped; logo validation; notices; remember-me', async () => {
  const S = await T.newShop('CSV Shop'), O = await T.newShop('Other Shop');
  const c = (await S.c.post('/api/customers', { factory_name: '=HYPERLINK("x")', owner_name: 'O' })).body; const oc = (await O.c.post('/api/customers', { factory_name: 'SECRET-OTHER', owner_name: 'Z' })).body;
  await S.c.post('/api/memos', { customer_id: c.id, memo_date: today, items: [{ work_type_id: (await wt(S.c, 'রং মারা')).id, quantity: '2', rate: '50' }] });
  const csv = await S.c.raw(`/api/reports.csv?from=${today}&to=${today}`); const txt = csv.buf.toString('utf8'); assert.ok(txt.startsWith('\uFEFF')); assert.ok(txt.includes("\"'=HYPERLINK(\"\"x\"\")\"") && txt.includes('total_work,100.00'), txt);
  const ex = JSON.parse((await S.c.raw('/api/shop/export')).buf.toString()); assert.equal(ex.factory_owners.length, 1); assert.ok(!JSON.stringify(ex).includes('SECRET-OTHER')); assert.ok(!JSON.stringify(ex).includes('password_hash'));
  assert.equal((await S.c.put('/api/shop', { name: 'S', phone: '1', address: '', logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
  assert.equal((await S.c.put('/api/shop', { name: 'S', phone: '1', address: '', logo: 'javascript:alert(1)' })).status, 400);
  assert.equal((await S.c.put('/api/shop', { name: 'S', phone: '1', address: '', logo: 'data:image/png;base64,iVBORw0KGgo=' })).status, 200);
  assert.ok((await S.c.get('/api/notifications')).body.some(n => /বাকি/.test(n.text)));
  const r1 = await fetch(T.base + '/api/login', { method: 'POST', body: JSON.stringify({ username: S.un, password: 'password' + S.un.slice(5) + S.un.slice(5), remember: true }) }); assert.match(r1.headers.get('set-cookie'), /Max-Age=2592000/);
  const r2 = await fetch(T.base + '/api/login', { method: 'POST', body: JSON.stringify({ username: S.un, password: 'password' + S.un.slice(5) + S.un.slice(5) }) }); assert.ok(!/Max-Age/.test(r2.headers.get('set-cookie'))); assert.match(r2.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.ok(oc);
});

test('accounting + audit: every financial change is logged with old/new values, user and time', async () => {
  const S = await T.newShop('Audit Shop'); const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', opening_balance: '200' })).body; const w = await wt(S.c, 'ডাইস মারা');
  const m = (await S.c.post('/api/memos', { customer_id: c.id, memo_date: today, items: [{ work_type_id: w.id, quantity: '4', rate: '25' }] })).body;
  await pay(S.c, c.id, '50'); await S.c.post(`/api/customers/${c.id}/adjustments`, { amount: '25', direction: 'increase', reason: 'ভাড়া' });
  await S.c.put('/api/memos/' + m.id, { reason: 'রেট ভুল', items: [{ work_type_id: w.id, quantity: '4', rate: '30' }] }); await S.c.post(`/api/memos/${m.id}/void`, { reason: 'বাতিল' });
  const l = (await S.c.get('/api/customers/' + c.id)).body.ledger; assert.deepEqual([l.opening, l.charges, l.adjustments, l.paid, l.current], [20000, 0, 2500, 5000, 17500]);
  const acts = (await T.db.prepare('SELECT * FROM audit_logs WHERE shop_id=? ORDER BY id').all(S.shopId)).map(a => a.action); for (const a of ['customer.create', 'memo.create', 'payment.create', 'adjustment.create', 'memo.update', 'memo.void']) assert.ok(acts.includes(a), a);
  const pu = await T.db.prepare("SELECT * FROM audit_logs WHERE action='payment.create' AND shop_id=?").get(S.shopId); assert.deepEqual([JSON.parse(pu.old_value).balance, JSON.parse(pu.new_value).balance], [30000, 25000]); assert.ok(pu.user_id && pu.at);
  const st = (await S.c.get(`/api/customers/${c.id}/statement`)).body; assert.equal(st.rows.at(-1).balance, 17500);
  assert.equal((await T.db.prepare('SELECT COUNT(*) n FROM work_memo_items WHERE memo_id=?').get(m.id)).n, 1); assert.equal((await T.db.prepare('SELECT rate_minor r FROM work_memo_items WHERE memo_id=?').get(m.id)).r, 3000);
});

test('backup: verified JSON creation, garbage rejected, restore script safe', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-bk-'));
  const dbName = 'st_ledger_bk_' + Date.now();
  const db = await open(dbName);
  await db.exec('SET FOREIGN_KEY_CHECKS=0');
  for (const t of [...backup.TABLES].reverse()) await db.exec(`DELETE FROM \`${t}\``);
  await db.exec('SET FOREIGN_KEY_CHECKS=1');
  await db.prepare("INSERT INTO shops(shop_code,name,status) VALUES('S1','Keep Me','active')").run();
  const b = await backup.createBackup(db, path.join(dir, 'bk'));
  assert.ok(b.sha256 && b.shops === 1);
  assert.ok(!fs.readdirSync(path.join(dir, 'bk')).some(n => n.endsWith('.partial')));
  assert.throws(() => backup.verifyBackup(path.join(dir, 'nope.json')), /পাওয়া যায়নি/);
  fs.writeFileSync(path.join(dir, 'garbage.json'), Buffer.alloc(9000, 7));
  assert.throws(() => backup.verifyBackup(path.join(dir, 'garbage.json')), /JSON/);
  fs.writeFileSync(path.join(dir, 'corrupt.json'), JSON.stringify({ format: 'st-ledger-mysql-json', tables: { shops: [] }, pad: 'x'.repeat(80) }));
  assert.throws(() => backup.verifyBackup(path.join(dir, 'corrupt.json')), /প্রয়োজনীয় টেবিল নেই/);
  assert.throws(() => backup.resolveBackup(dir, '../../etc/passwd'), /নাম সঠিক নয়/);
  await db.prepare("INSERT INTO shops(shop_code,name,status) VALUES('S2','Added After Backup','active')").run();
  const dataDir = path.join(dir, 'data'); fs.mkdirSync(dataDir, { recursive: true });
  const run = (f) => spawnSync('node', ['--no-warnings', path.join(__dirname, '..', 'scripts', 'restore.js'), f], {
    env: { ...process.env, MYSQL_DATABASE: dbName, DATA_DIR: dataDir, MYSQL_HOST: process.env.MYSQL_HOST || 'localhost', MYSQL_PORT: process.env.MYSQL_PORT || '3308' },
    encoding: 'utf8',
  });
  const rb = run(path.join(dir, 'corrupt.json')); assert.notEqual(rb.status, 0); assert.match(rb.stderr, /RESTORE FAILED/);
  assert.equal((await db.prepare('SELECT COUNT(*) c FROM shops').get()).c, 2);
  fs.writeFileSync(path.join(dataDir, 'server.pid'), String(process.pid));
  const rl = run(path.join(dir, 'bk', b.name)); assert.notEqual(rl.status, 0); assert.match(rl.stderr, /সার্ভার চালু/); fs.unlinkSync(path.join(dataDir, 'server.pid'));
  const ok = run(path.join(dir, 'bk', b.name)); assert.equal(ok.status, 0, ok.stderr + ok.stdout); assert.match(ok.stdout, /Restore complete/);
  assert.equal((await db.prepare('SELECT COUNT(*) c FROM shops').get()).c, 1);
  assert.ok(fs.readdirSync(path.join(dataDir, 'backups')).some(n => n.endsWith('.json')));
  await db.close();
  assert.equal((await T.admin.post('/api/admin/backup')).status, 422);
  const A = await T.newShop('x'); assert.equal((await A.c.post('/api/admin/backup')).status, 403);
  assert.equal((await T.admin.post('/api/admin/backups/verify', { name: '../x.json' })).status, 422);
});

test('statement: opening balance is first row even with backdated memos; running balance ends at current due', async () => {
  const S = await T.newShop('Order Shop'); const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', opening_balance: '1000' })).body; const w = await wt(S.c, 'রং মারা');
  await S.c.post('/api/memos', { customer_id: c.id, memo_date: '2020-01-05', items: [{ work_type_id: w.id, quantity: '10', rate: '30' }] });
  await pay(S.c, c.id, '200', { payment_date: '2020-01-06' });
  const st = (await S.c.get(`/api/customers/${c.id}/statement`)).body; assert.equal(st.rows[0].type, 'opening'); assert.deepEqual(st.rows.map(r => r.balance), [100000, 130000, 110000]); assert.equal(st.rows.at(-1).balance, st.summary.current);
});
