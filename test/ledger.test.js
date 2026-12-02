'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const { boot } = require('./helpers');
let T, A, B, custA, custB, cA, cB;
const today = '2026-10-10';
const wt = async (c, name) => (await c.get('/api/work-types')).body.find(w => w.name === name);
const mkPay = (c, cid, amount, extra = {}) => c.post('/api/payments', { customer_id: cid, amount, payment_date: today, method: 'cash', idempotency_key: 'k' + Math.random(), ...extra });

test.before(async () => {
  T = await boot(); A = await T.newShop('Shop A'); B = await T.newShop('Shop B');
  custA = (await A.c.post('/api/customers', { factory_name: 'Rahim Shoes', owner_name: 'Rahim', mobile: '017', opening_balance: '1000', username: 'rahim', password: 'rahimpass1' })).body;
  custB = (await B.c.post('/api/customers', { factory_name: 'Karim Leather', owner_name: 'Karim', username: 'karim', password: 'karimpass1' })).body;
  cA = T.client(); await cA.login('rahim', 'rahimpass1'); cB = T.client(); await cB.login('karim', 'karimpass1');
});
test.after(async () => { await T.close(); });

test('1 tenant isolation: shop A cannot see or touch shop B data', async () => {
  const m = await B.c.post('/api/memos', { customer_id: custB.id, memo_date: today, items: [{ work_type_id: (await wt(B.c, 'রং মারা')).id, quantity: '2', rate: '100' }] });
  assert.equal(m.status, 201);
  assert.equal((await A.c.get('/api/customers/' + custB.id)).status, 404);
  assert.equal((await A.c.get('/api/memos/' + m.body.id)).status, 404);
  assert.equal((await A.c.put('/api/memos/' + m.body.id, { reason: 'x', items: [{ work_type_id: 1, quantity: 1 }] })).status, 404);
  assert.equal((await mkPay(A.c, custB.id, '10')).status, 404);
  assert.equal((await A.c.post('/api/memos', { customer_id: custB.id, memo_date: today, items: [{ work_type_id: 1, quantity: 1 }] })).status, 404);
  const bt = (await B.c.get('/api/work-types')).body[0];
  assert.equal((await A.c.post('/api/memos', { customer_id: custA.id, memo_date: today, items: [{ work_type_id: bt.id, quantity: 1 }] })).status, 400); // foreign work type
  assert.equal((await A.c.put('/api/work-types/' + bt.id, { default_rate: '1' })).status, 404);
  assert.ok((await A.c.get('/api/customers')).body.every(c => c.factory_name !== 'Karim Leather'));
  assert.equal((await A.c.get('/api/memos')).body.length, 0);
});

test('2 customer cannot access another customer or other roles', async () => {
  const mem = await A.c.post('/api/memos', { customer_id: custA.id, memo_date: today, items: [{ work_type_id: (await wt(A.c, 'সেলাই')).id, quantity: '1', rate: '50' }] });
  assert.equal((await cA.get('/api/memos/' + mem.body.id)).status, 200);
  assert.equal((await cB.get('/api/memos/' + mem.body.id)).status, 404);
  assert.equal((await cA.get('/api/customers/' + custA.id)).status, 403);
  assert.equal((await cA.get('/api/customers')).status, 403);
  assert.equal((await cA.post('/api/payments', { customer_id: custA.id, amount: '1', payment_date: today, method: 'cash', idempotency_key: 'z' })).status, 403);
  assert.equal((await cA.put('/api/memos/' + mem.body.id, {})).status, 403);
  assert.equal((await cA.get('/api/admin/shops')).status, 403);
  assert.equal((await A.c.get('/api/admin/shops')).status, 403);
  const acc = (await cA.get('/api/my/account')).body; assert.equal(acc.customer.id, custA.id);
  assert.equal((await T.client().get('/api/my/account')).status, 401);
});

test('3 memo total equals sum of items; 4 rate changes do not alter history', async () => {
  const hw = await wt(A.c, 'স্ক্রিন মারা'), dy = await wt(A.c, 'ডাইস মারা');
  await A.c.put('/api/work-types/' + hw.id, { default_rate: '200' });
  const m = (await A.c.post('/api/memos', { customer_id: custA.id, memo_date: today, notes: 't', items: [{ work_type_id: hw.id, quantity: '10' }, { work_type_id: dy.id, quantity: '2.5', rate: '300.50' }] })).body;
  assert.deepEqual(m.items.map(i => i.total_minor), [200000, 75125]);
  assert.equal(m.total_minor, m.items.reduce((s, i) => s + i.total_minor, 0));
  assert.match(m.memo_no, /^M-\d{4}$/);
  await A.c.put('/api/work-types/' + hw.id, { default_rate: '999' });
  const again = (await A.c.get('/api/memos/' + m.id)).body;
  assert.equal(again.items[0].rate_minor, 20000); assert.equal(again.total_minor, m.total_minor);
  const m2 = (await A.c.post('/api/memos', { customer_id: custA.id, memo_date: today, items: [{ work_type_id: hw.id, quantity: '1' }] })).body;
  assert.equal(m2.items[0].rate_minor, 99900); // new memo uses new default
});

test('5-7 balances: opening once, partial and full payment', async () => {
  const S = await T.newShop('Shop C'); const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', opening_balance: '500' })).body;
  const w = await wt(S.c, 'রং মারা');
  await S.c.post('/api/memos', { customer_id: c.id, memo_date: today, items: [{ work_type_id: w.id, quantity: '10', rate: '30' }] }); // 300
  let l = (await S.c.get('/api/customers/' + c.id)).body.ledger;
  assert.deepEqual([l.opening, l.charges, l.paid, l.current], [50000, 30000, 0, 80000]);
  assert.equal((await mkPay(S.c, c.id, '300')).body.current, 50000);
  l = (await S.c.get('/api/customers/' + c.id)).body.ledger; assert.equal(l.opening, 50000); assert.equal(l.current, 50000); // opening not doubled
  await S.c.post(`/api/customers/${c.id}/adjustments`, { amount: '50', direction: 'decrease', reason: 'discount' });
  assert.equal((await mkPay(S.c, c.id, '450.01')).status, 400); // more than due
  assert.equal((await mkPay(S.c, c.id, '450')).body.current, 0); // full payment clears
  const st = (await S.c.get(`/api/customers/${c.id}/statement`)).body; assert.equal(st.rows.at(-1).balance, 0); assert.equal(st.summary.current, 0);
  await assert.rejects(() => T.db.prepare("INSERT INTO account_adjustments(shop_id,factory_owner_id,kind,amount_minor,reason) VALUES(?,?,'opening',1,'dup')").run(S.shopId, c.id)); // DB-level guard
});

test('8 duplicate payments rejected safely', async () => {
  const S = await T.newShop('Shop D'); const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', opening_balance: '1000' })).body;
  const body = { customer_id: c.id, amount: '100', payment_date: today, method: 'bkash', reference: 'TX1', idempotency_key: 'same' };
  const r1 = await S.c.post('/api/payments', body); const r2 = await S.c.post('/api/payments', body);
  assert.equal(r1.status, 201); assert.equal(r2.status, 200); assert.equal(r2.body.duplicate, true);
  assert.equal((await S.c.post('/api/payments', { ...body, idempotency_key: 'other' })).status, 409); // same txn reference
  assert.equal((await S.c.get('/api/customers/' + c.id)).body.ledger.paid, 10000);
  const par = await Promise.all([1, 2, 3, 4].map(() => S.c.post('/api/payments', { ...body, reference: '', idempotency_key: 'race' })));
  assert.equal((await S.c.get('/api/customers/' + c.id)).body.ledger.paid, 20000); assert.ok(par.every(p => p.status < 300));
});

test('9 invalid amounts, CSRF and edits are rejected; edits are audited', async () => {
  const c = custA.id; for (const a of ['0', '-5', 'abc', '1e3', '10.999', '', null]) assert.equal((await mkPay(A.c, c, a)).status, 400, String(a));
  assert.equal((await A.c.post('/api/memos', { customer_id: c, memo_date: 'bad', items: [{ work_type_id: 1, quantity: 1 }] })).status, 400);
  assert.equal((await A.c.post('/api/memos', { customer_id: c, memo_date: today, items: [{ work_type_id: 1, quantity: '-1' }] })).status, 400);
  assert.equal((await A.c.post('/api/memos', { customer_id: c, memo_date: today, items: [] })).status, 400);
  A.c.setCsrf('wrong'); assert.equal((await mkPay(A.c, c, '1')).status, 403); A.c.setCsrf((await A.c.get('/api/me')).body.csrf);
  const m = (await A.c.get('/api/memos')).body[0];
  assert.equal((await A.c.put('/api/memos/' + m.id, { items: [{ work_type_id: 1, quantity: 1 }] })).status, 400); // reason required
  const ok = await A.c.put('/api/memos/' + m.id, { reason: 'ভুল ডজন', items: [{ work_type_id: (await wt(A.c, 'সেলাই')).id, quantity: '3', rate: '10' }] });
  assert.equal(ok.status, 200);
  const log = await T.db.prepare("SELECT * FROM audit_logs WHERE action='memo.update' AND entity_id=?").get(m.id);
  assert.ok(log.old_value && log.new_value && log.reason === 'ভুল ডজন' && log.user_id && log.at);
});

test('10 suspension blocks access but preserves all records; lifetime not double-charged', async () => {
  const S = await T.newShop('Shop E'); const c = (await S.c.post('/api/customers', { factory_name: 'F', owner_name: 'O', username: 'efac', password: 'efacpass12' })).body;
  await S.c.post('/api/memos', { customer_id: c.id, memo_date: today, items: [{ work_type_id: (await wt(S.c, 'রং মারা')).id, quantity: '1', rate: '10' }] });
  const before = (await T.db.prepare('SELECT COUNT(*) n FROM work_memos WHERE shop_id=?').get(S.shopId)).n;
  await T.admin.post(`/api/admin/shops/${S.shopId}/status`, { status: 'suspended' });
  assert.equal((await S.c.get('/api/customers')).status, 403);
  assert.equal((await T.client().login('efac', 'efacpass12')).status, 403);
  assert.equal((await T.db.prepare('SELECT COUNT(*) n FROM work_memos WHERE shop_id=?').get(S.shopId)).n, before);
  await T.admin.post(`/api/admin/shops/${S.shopId}/status`, { status: 'active' });
  assert.equal((await S.c.get('/api/customers')).body.length, 1);
  const lp = await S.c.post('/api/license-payments', { amount: '5000', method: 'bkash', reference: 'LIC1' }); assert.equal(lp.status, 201);
  assert.equal((await T.admin.post(`/api/admin/license-payments/${lp.body.id}/verify`, {})).status, 200);
  assert.equal((await T.admin.post(`/api/admin/license-payments/${lp.body.id}/verify`, {})).status, 400);
  const lic = (await S.c.get('/api/license')).body.license; assert.deepEqual([lic.type, lic.status, lic.expires_at], ['lifetime', 'active', null]);
  assert.equal((await S.c.post('/api/license-payments', { amount: '5000', method: 'bkash', reference: 'LIC2' })).status, 409);
  assert.equal((await T.admin.get('/api/admin/summary')).body.license_revenue_minor, 500000);
});

test('12 reports match underlying transactions; CSV export', async () => {
  const S = await T.newShop('Shop F'); const w = await wt(S.c, 'রং মারা');
  const c1 = (await S.c.post('/api/customers', { factory_name: 'One', owner_name: 'O' })).body, c2 = (await S.c.post('/api/customers', { factory_name: 'Two', owner_name: 'O', opening_balance: '100' })).body;
  await S.c.post('/api/memos', { customer_id: c1.id, memo_date: '2026-10-01', items: [{ work_type_id: w.id, quantity: '10', rate: '20' }] });
  await S.c.post('/api/memos', { customer_id: c2.id, memo_date: '2026-10-05', items: [{ work_type_id: w.id, quantity: '5', rate: '40' }] });
  await S.c.post('/api/memos', { customer_id: c2.id, memo_date: '2026-09-20', items: [{ work_type_id: w.id, quantity: '1', rate: '70' }] });
  await mkPay(S.c, c1.id, '50', { payment_date: '2026-10-02' });
  const r = (await S.c.get('/api/reports?from=2026-10-01&to=2026-10-31')).body;
  assert.equal(r.charges, 40000); assert.equal(r.collections, 5000);
  assert.equal(r.previous.charges, 7000); // Sep 1-30 comparison window
  assert.deepEqual([r.by_work_type[0].qty_hundredths, r.by_work_type[0].income_minor], [1500, 40000]);
  const one = r.by_customer.find(x => x.id === c1.id); assert.deepEqual([one.work_minor, one.paid_minor, one.outstanding_minor], [20000, 5000, 15000]);
  assert.equal(r.by_customer.find(x => x.id === c2.id).outstanding_minor, 10000 + 20000 + 7000);
  const d = (await S.c.get('/api/dashboard?today=2026-10-02')).body; assert.deepEqual([d.today_charges, d.today_collections, d.customer_count, d.due_customer_count], [0, 5000, 2, 2]);
  const csv = await S.c.get('/api/reports.csv?from=2026-10-01&to=2026-10-31'); assert.match(csv.body, /One/);
});

test('security: login rate limit, no user enumeration, passwords hashed', async () => {
  const c = T.client(); let last;
  for (let i = 0; i < 6; i++) last = await c.login('rahim', 'wrong');
  assert.equal(last.status, 429); assert.equal((await T.client().login('rahim', 'rahimpass1')).status, 429);
  const u = await T.client().login('nobody', 'x'); assert.equal(u.status, 401);
  assert.ok(!(await T.db.prepare("SELECT password_hash h FROM users WHERE username='owner1'").get()).h.includes('password11'));
  assert.equal((await T.client().get('/api/customers')).status, 401);
});

test('backup works as JSON dump', async () => {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const { verifyBackup, TABLES } = require('../src/backup');
  const { open } = require('../src/db'); const { createServer, hashPw } = require('../src/app');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-bk-'));
  const db = await open('st_ledger_backup_test');
  await db.exec('SET FOREIGN_KEY_CHECKS=0');
  for (const t of [...TABLES].reverse()) await db.exec(`DELETE FROM \`${t}\``);
  await db.exec('SET FOREIGN_KEY_CHECKS=1');
  await db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'super_admin')").run('r', await hashPw('rootpassword1'));
  const srv = createServer(db, { backupDir: dir, publicDir: '/x' });
  if (srv.ready) await srv.ready;
  await new Promise(res => srv.listen(0, res));
  const base = 'http://127.0.0.1:' + srv.address().port;
  let res = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'r', password: 'rootpassword1' }) });
  const cookie = res.headers.get('set-cookie').split(';')[0], csrf = (await res.json()).csrf;
  res = await fetch(base + '/api/admin/backup', { method: 'POST', headers: { cookie, 'x-csrf-token': csrf, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 201);
  const name = (await res.json()).name;
  const info = verifyBackup(path.join(dir, name));
  assert.equal(info.users, 1);
  await new Promise(x => srv.close(x));
  await db.close();
});
