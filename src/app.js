'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const argon2 = require('argon2');
const { tx, isDuplicate } = require('./db');
const { renderPdf, memoHtml, statementHtml, reportHtml } = require('./pdf');
const { expireLicenses, purgeStale } = require('./maint');
const backup = require('./backup');
const mail = require('./mail');

class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }
const bad = (m) => new HttpError(400, m), forbid = (m = 'অনুমতি নেই') => new HttpError(403, m), nf = () => new HttpError(404, 'পাওয়া যায়নি');

// ---------- helpers ----------
const WEAK_PW = new Set(['password10', 'password12', '1234567890', '0123456789', 'qwerty1234', 'abcdefghij', 'adminadmin1', 'letmein1234']);
function assertPassword(p) {
  p = String(p || '');
  if (p.length < 10 || p.length > 200) throw bad('পাসওয়ার্ড কমপক্ষে ১০ অক্ষর হতে হবে');
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) throw bad('পাসওয়ার্ডে অক্ষর ও সংখ্যা দুটোই থাকতে হবে');
  if (WEAK_PW.has(p.toLowerCase()) || /^(.)\1{9,}$/.test(p)) throw bad('এই পাসওয়ার্ড খুব সাধারণ — অন্য কিছু দিন');
  return p;
}
async function hashPw(pw) {
  return argon2.hash(String(pw), { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
}
function isLegacyHash(stored) { return !String(stored || '').startsWith('$argon2'); }
async function checkPw(pw, stored) {
  if (!stored) return false;
  const s = String(stored);
  if (s.startsWith('$argon2')) {
    try { return await argon2.verify(s, String(pw)); } catch { return false; }
  }
  // legacy scrypt: saltHex:hashHex
  const [salt, h] = s.split(':');
  if (!salt || !h) return false;
  try {
    const c = crypto.scryptSync(String(pw), salt, 64);
    const b = Buffer.from(h, 'hex');
    return b.length === c.length && crypto.timingSafeEqual(b, c);
  } catch { return false; }
}
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = xf || req.socket?.remoteAddress || '';
  return String(ip).replace(/^::ffff:/, '').slice(0, 64) || 'unknown';
}
function money(v, field = 'amount', { allowZero = false } = {}) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(v ?? ''))) throw bad(`${field} সঠিক নয়`);
  const m = Math.round(Number(v) * 100); if (!allowZero && m <= 0) throw bad(`${field} শূন্যের বেশি হতে হবে`); return m;
}
function qty(v) { // dozens, up to 2 decimals -> hundredths
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(String(v ?? ''))) throw bad('ডজন সংখ্যা সঠিক নয়');
  const q = Math.round(Number(v) * 100); if (q <= 0) throw bad('ডজন সংখ্যা শূন্যের বেশি হতে হবে'); return q;
}
const logoVal = (v) => { v = v == null ? '' : String(v); if (v === '') return ''; if (v.length > 300000 || !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) throw bad('লোগো PNG/JPG/WEBP/GIF ছবি হতে হবে (সর্বোচ্চ ~২০০KB)'); return v; };
const itemTotal = (qh, rate) => Math.round(qh * rate / 100);
function dateStr(v, f = 'তারিখ') { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || isNaN(Date.parse(v))) throw bad(`${f} সঠিক নয় (YYYY-MM-DD)`); return v; }
const str = (v, f, { req = true, max = 200 } = {}) => { v = v == null ? '' : String(v).trim(); if (req && !v) throw bad(`${f} দিন`); if (v.length > max) throw bad(`${f} খুব বড়`); return v; };

async function audit(db, u, action, entity, id, oldV, newV, reason, shopId) {
  await db.prepare('INSERT INTO audit_logs(shop_id,user_id,action,entity,entity_id,old_value,new_value,reason) VALUES(?,?,?,?,?,?,?,?)')
    .run(shopId ?? u?.shop_id ?? null, u?.id ?? null, action, entity, id ?? null, oldV == null ? null : JSON.stringify(oldV), newV == null ? null : JSON.stringify(newV), reason ?? null);
}

// ---------- accounting core ----------
// current = opening + charges + approved adjustments - payments   (opening counted once; enforced by unique index)
// NOTE: MySQL returns SUM() as DECIMAL (string) -> always coerce with Number() before arithmetic.
async function ledger(db, shopId, cid) {
  const one = async (sql) => Number((await db.prepare(sql).get(shopId, cid)).v);
  const opening = await one("SELECT COALESCE(SUM(amount_minor),0) v FROM account_adjustments WHERE shop_id=? AND factory_owner_id=? AND kind='opening'");
  const adjustments = await one("SELECT COALESCE(SUM(amount_minor),0) v FROM account_adjustments WHERE shop_id=? AND factory_owner_id=? AND kind='adjustment'");
  const charges = await one("SELECT COALESCE(SUM(total_minor),0) v FROM work_memos WHERE shop_id=? AND factory_owner_id=? AND status='active'");
  const paid = await one('SELECT COALESCE(SUM(amount_minor),0) v FROM payments WHERE shop_id=? AND factory_owner_id=?');
  return { opening, charges, adjustments, paid, current: opening + charges + adjustments - paid };
}
async function statement(db, shopId, cid) {
  const rows = [
    ...(await db.prepare("SELECT 'opening' type, created_at sort, substr(created_at,1,10) date, amount_minor debit, 0 credit, reason ref FROM account_adjustments WHERE shop_id=? AND factory_owner_id=? AND kind='opening'").all(shopId, cid)),
    ...(await db.prepare("SELECT 'adjustment' type, created_at sort, substr(created_at,1,10) date, CASE WHEN amount_minor>0 THEN amount_minor ELSE 0 END debit, CASE WHEN amount_minor<0 THEN -amount_minor ELSE 0 END credit, reason ref FROM account_adjustments WHERE shop_id=? AND factory_owner_id=? AND kind='adjustment'").all(shopId, cid)),
    ...(await db.prepare("SELECT 'memo' type, created_at sort, memo_date date, total_minor debit, 0 credit, memo_no ref FROM work_memos WHERE shop_id=? AND factory_owner_id=? AND status='active'").all(shopId, cid)),
    ...(await db.prepare("SELECT 'payment' type, created_at sort, payment_date date, 0 debit, amount_minor credit, CONCAT(method,' ',IFNULL(reference,'')) ref FROM payments WHERE shop_id=? AND factory_owner_id=?").all(shopId, cid)),
  ].sort((a, b) => (a.type === 'opening' ? '0' : '1') + a.date + a.sort < (b.type === 'opening' ? '0' : '1') + b.date + b.sort ? -1 : 1); // opening balance always first, then by date
  let bal = 0; return rows.map(r => ({ ...r, balance: (bal += Number(r.debit) - Number(r.credit)) }));
}
async function memoFull(db, shopId, id) {
  const m = await db.prepare('SELECT m.*, f.factory_name, f.owner_name, f.mobile, f.customer_code FROM work_memos m JOIN factory_owners f ON f.id=m.factory_owner_id WHERE m.shop_id=? AND m.id=?').get(shopId, id);
  if (!m) return null;
  m.items = await db.prepare('SELECT * FROM work_memo_items WHERE memo_id=? AND shop_id=? ORDER BY id').all(id, shopId);
  m.shop = await db.prepare('SELECT shop_code,name,address,phone,logo FROM shops WHERE id=?').get(shopId);
  return m;
}
async function buildItems(db, shopId, items) {
  if (!Array.isArray(items) || !items.length || items.length > 50) throw bad('অন্তত একটি কাজ যোগ করুন');
  const out = [];
  for (const it of items) {
    const wt = await db.prepare('SELECT * FROM work_types WHERE id=? AND shop_id=? AND active=1').get(Number(it.work_type_id), shopId);
    if (!wt) throw bad('কাজের ধরন সঠিক নয়');
    const q = qty(it.quantity); const rate = it.rate == null || it.rate === '' ? wt.default_rate_minor : money(it.rate, 'রেট', { allowZero: true });
    out.push({ wt, q, rate, total: itemTotal(q, rate) });
  }
  return out;
}
async function insertItems(db, shopId, memoId, built) {
  const st = db.prepare('INSERT INTO work_memo_items(memo_id,shop_id,work_type_id,work_type_name,qty_hundredths,rate_minor,total_minor) VALUES(?,?,?,?,?,?,?)');
  for (const b of built) await st.run(memoId, shopId, b.wt.id, b.wt.name, b.q, b.rate, b.total); // applied rate frozen here
}
async function ownCustomer(db, shopId, cid) { const c = await db.prepare('SELECT * FROM factory_owners WHERE id=? AND shop_id=?').get(Number(cid), shopId); if (!c) throw nf(); return c; }

// ---------- routes ----------
const MEM = (n) => n;
function routes(db) {
  const R = [];
  const add = (method, p, roles, fn) => R.push({ method, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), roles, fn });
  const OWN = ['shop_owner', 'super_admin'], ADM = ['super_admin'], CUS = ['customer'];

  const wipeShopRows = async (shopId) => {
    const s = await db.prepare('SELECT * FROM shops WHERE id=?').get(shopId); if (!s) return null;
    const uids = (await db.prepare('SELECT id FROM users WHERE shop_id=?').all(s.id)).map(x => x.id);
    for (const uid of uids) {
      await db.prepare('DELETE FROM sessions WHERE user_id=?').run(uid);
      await db.prepare('DELETE FROM password_resets WHERE user_id=?').run(uid);
    }
    await db.prepare('DELETE FROM work_memo_items WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM work_memos WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM payments WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM account_adjustments WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM work_types WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM license_payments WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM licenses WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM users WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM factory_owners WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM audit_logs WHERE shop_id=?').run(s.id);
    await db.prepare('DELETE FROM shops WHERE id=?').run(s.id);
    return s;
  };
  const purgeDemoShops = async (actor) => {
    const demos = await db.prepare('SELECT id FROM shops WHERE is_demo=1').all();
    for (const d of demos) {
      const s = await wipeShopRows(d.id);
      if (s) await audit(db, actor || null, 'shop.demo_purge', 'shop', s.id, { name: s.name, shop_code: s.shop_code }, null, 'রিয়েল ইউজার আসায় ডেমো সরানো হয়েছে');
    }
    return demos.length;
  };
  const createShopAccount = async (actor, body, { status = 'pending', activate = false, licenseType = 'lifetime', isDemo = false } = {}) => {
    const name = str(body.shop_name || body.name, 'দোকানের নাম'), phone = str(body.phone, 'মোবাইল', { max: 20 }), un = str(body.username, 'ইউজারনেম', { max: 40 });
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(un)) throw bad('ইউজারনেম ৩-৪০ অক্ষর (ইংরেজি/সংখ্যা)');
    assertPassword(body.password);
    if (await db.prepare('SELECT 1 FROM users WHERE username=?').get(un)) throw new HttpError(409, 'এই ইউজারনেম আগে থেকেই আছে');
    const ownerHash = await hashPw(body.password);
    return tx(db, async () => {
      if (!isDemo) await purgeDemoShops(actor);
      const n = Number((await db.prepare('SELECT COUNT(*) c FROM shops').get()).c) + 1001;
      const code = 'S' + n;
      const sid = Number((await db.prepare('INSERT INTO shops(shop_code,name,phone,address,status,is_demo) VALUES(?,?,?,?,?,?)').run(code, name, phone, str(body.address, 'ঠিকানা', { req: false }), status, isDemo ? 1 : 0)).lastInsertRowid);
      const uid = Number((await db.prepare("INSERT INTO users(username,password_hash,role,shop_id,display_name) VALUES(?,?,'shop_owner',?,?)").run(un, ownerHash, sid, name)).lastInsertRowid);
      const type = licenseType === 'yearly' ? 'yearly' : 'lifetime';
      if (activate) {
        const exp = type === 'yearly' ? (() => { const x = new Date(); x.setUTCDate(x.getUTCDate() + 365); return x.toISOString().slice(0, 10); })() : null;
        await db.prepare("INSERT INTO licenses(shop_id,type,status,activated_at,expires_at) VALUES(?,?, 'active', CURRENT_TIMESTAMP, ?)").run(sid, type, exp);
      } else await db.prepare('INSERT INTO licenses(shop_id,type) VALUES(?,?)').run(sid, type);
      const wt = db.prepare('INSERT INTO work_types(shop_id,name,default_rate_minor) VALUES(?,?,0)');
      for (const w of ['স্ক্রিন মারা', 'রং মারা', 'ডাইস মারা', 'সেলাই', 'অন্যান্য কাজ']) await wt.run(sid, w);
      await audit(db, actor || { id: uid, shop_id: sid }, 'shop.register', 'shop', sid, null, { name, status, username: un, activate, is_demo: !!isDemo });
      return { shop_id: sid, shop_code: code, status, username: un, owner_id: uid };
    });
  };
  add('POST', '/api/register-shop', null, async ({ body }) => {
    // Public self-signup disabled for live; tests may set ALLOW_PUBLIC_REGISTER=1
    if (process.env.ALLOW_PUBLIC_REGISTER !== '1') {
      throw new HttpError(403, 'পাবলিক রেজিস্টার বন্ধ। দোকান শুধু সুপার অ্যাডমিন তৈরি করেন।');
    }
    const r = await createShopAccount(null, body, { status: 'pending', isDemo: false });
    return [201, { ...r, message: 'নিবন্ধন সম্পন্ন। অনুমোদনের অপেক্ষায়।' }];
  });

  // ---- shop settings & work types ----
  add('PUT', '/api/shop', OWN, async ({ user, body }) => {
    const old = await db.prepare('SELECT name,address,phone,logo FROM shops WHERE id=?').get(user.shop_id);
    const n = { name: str(body.name, 'দোকানের নাম'), address: str(body.address, 'ঠিকানা', { req: false }), phone: str(body.phone, 'মোবাইল', { max: 20 }), logo: logoVal(body.logo ?? old.logo) };
    await db.prepare('UPDATE shops SET name=?,address=?,phone=?,logo=? WHERE id=?').run(n.name, n.address, n.phone, n.logo, user.shop_id);
    await audit(db, user, 'shop.update', 'shop', user.shop_id, old, { ...n, logo: n.logo ? '[logo]' : '' }); return [200, { ok: true }];
  });
  add('GET', '/api/work-types', [...OWN], async ({ user }) => [200, await db.prepare('SELECT id,name,default_rate_minor,active FROM work_types WHERE shop_id=? ORDER BY id').all(user.shop_id)]);
  add('PUT', '/api/work-types/:id', OWN, async ({ user, params, body }) => {
    const wt = await db.prepare('SELECT * FROM work_types WHERE id=? AND shop_id=?').get(Number(params.id), user.shop_id); if (!wt) throw nf();
    const r = money(body.default_rate, 'রেট', { allowZero: true }); // affects only future memos
    await db.prepare('UPDATE work_types SET default_rate_minor=? WHERE id=?').run(r, wt.id);
    await audit(db, user, 'work_type.rate', 'work_type', wt.id, { rate: wt.default_rate_minor }, { rate: r }); return [200, { ok: true }];
  });
  add('POST', '/api/work-types', OWN, async ({ user, body }) => {
    const name = str(body.name, 'কাজের নাম', { max: 60 }), r = money(body.default_rate ?? 0, 'রেট', { allowZero: true });
    try { const id = Number((await db.prepare('INSERT INTO work_types(shop_id,name,default_rate_minor) VALUES(?,?,?)').run(user.shop_id, name, r)).lastInsertRowid); return [201, { id }]; }
    catch (e) { if (isDuplicate(e)) throw new HttpError(409, 'এই কাজের ধরন আছে'); throw e; }
  });

  // ---- customers ----
  add('POST', '/api/customers', OWN, async ({ user, body }) => {
    const factory = str(body.factory_name, 'কারখানার নাম'), owner = str(body.owner_name, 'মালিকের নাম'), mob = str(body.mobile, 'মোবাইল', { req: false, max: 20 });
    const opening = body.opening_balance ? money(body.opening_balance, 'আগের বাকি', { allowZero: true }) : 0;
    const un = body.username ? str(body.username, 'ইউজারনেম', { max: 40 }) : null;
    if (un && !/^[A-Za-z0-9_.-]{3,40}$/.test(un)) throw bad('ইউজারনেম ৩-৪০ অক্ষর (ইংরেজি/সংখ্যা)');
    if (un) assertPassword(body.password);
    if (un && await db.prepare('SELECT 1 FROM users WHERE username=?').get(un)) throw new HttpError(409, 'এই ইউজারনেম আগে থেকেই আছে');
    const custHash = un ? await hashPw(body.password) : null;
    return tx(db, async () => {
      const n = Number((await db.prepare('SELECT COUNT(*) c FROM factory_owners WHERE shop_id=?').get(user.shop_id)).c) + 1;
      const code = 'C-' + String(n).padStart(3, '0');
      const id = Number((await db.prepare('INSERT INTO factory_owners(shop_id,customer_code,factory_name,owner_name,mobile,address) VALUES(?,?,?,?,?,?)').run(user.shop_id, code, factory, owner, mob, str(body.address, 'ঠিকানা', { req: false }))).lastInsertRowid);
      if (opening > 0) await db.prepare("INSERT INTO account_adjustments(shop_id,factory_owner_id,kind,amount_minor,reason,created_by) VALUES(?,?,'opening',?,?,?)").run(user.shop_id, id, opening, 'Opening balance', user.id);
      if (un) await db.prepare("INSERT INTO users(username,password_hash,role,shop_id,factory_owner_id) VALUES(?,?,'customer',?,?)").run(un, custHash, user.shop_id, id);
      await audit(db, user, 'customer.create', 'factory_owner', id, null, { code, factory, opening });
      return [201, { id, customer_code: code }];
    });
  });
  add('GET', '/api/customers', OWN, async ({ user, query }) => {
    const q = '%' + (query.q || '') + '%';
    const rows = await db.prepare('SELECT * FROM factory_owners WHERE shop_id=? AND (factory_name LIKE ? OR owner_name LIKE ? OR mobile LIKE ? OR customer_code LIKE ?) ORDER BY id').all(user.shop_id, q, q, q, q);
    const out = [];
    for (const c of rows) out.push({ ...c, ...(await ledger(db, user.shop_id, c.id)) });
    return [200, out];
  });
  add('GET', '/api/customers/:id', OWN, async ({ user, params }) => { const c = await ownCustomer(db, user.shop_id, params.id); return [200, { ...c, ledger: await ledger(db, user.shop_id, c.id), has_login: !!(await db.prepare('SELECT 1 FROM users WHERE factory_owner_id=? AND shop_id=?').get(c.id, user.shop_id)) }]; });
  add('GET', '/api/customers/:id/statement', OWN, async ({ user, params }) => { const c = await ownCustomer(db, user.shop_id, params.id); return [200, { customer: c, summary: await ledger(db, user.shop_id, c.id), rows: await statement(db, user.shop_id, c.id) }]; });
  add('POST', '/api/customers/:id/adjustments', OWN, async ({ user, params, body }) => {
    const c = await ownCustomer(db, user.shop_id, params.id); const reason = str(body.reason, 'কারণ', { max: 300 });
    const neg = body.direction === 'decrease'; const amt = money(body.amount) * (neg ? -1 : 1);
    return tx(db, async () => {
      const before = (await ledger(db, user.shop_id, c.id)).current;
      const id = Number((await db.prepare("INSERT INTO account_adjustments(shop_id,factory_owner_id,kind,amount_minor,reason,created_by) VALUES(?,?,'adjustment',?,?,?)").run(user.shop_id, c.id, amt, reason, user.id)).lastInsertRowid);
      const after = (await ledger(db, user.shop_id, c.id)).current;
      await audit(db, user, 'adjustment.create', 'account_adjustment', id, { balance: before }, { balance: after }, reason); return [201, { id, current: after }];
    });
  });

  // ---- memos ----
  add('POST', '/api/memos', OWN, async ({ user, body }) => {
    const c = await ownCustomer(db, user.shop_id, body.customer_id); const date = dateStr(body.memo_date, 'মেমোর তারিখ');
    const built = await buildItems(db, user.shop_id, body.items); const total = built.reduce((s, b) => s + b.total, 0);
    return tx(db, async () => {
      const seq = Number((await db.prepare('SELECT COUNT(*) c FROM work_memos WHERE shop_id=?').get(user.shop_id)).c) + 1;
      const no = 'M-' + String(seq).padStart(4, '0');
      const id = Number((await db.prepare('INSERT INTO work_memos(shop_id,factory_owner_id,memo_no,memo_date,notes,total_minor,created_by) VALUES(?,?,?,?,?,?,?)').run(user.shop_id, c.id, no, date, str(body.notes, 'নোট', { req: false, max: 500 }), total, user.id)).lastInsertRowid);
      await insertItems(db, user.shop_id, id, built);
      await audit(db, user, 'memo.create', 'work_memo', id, null, { memo_no: no, total });
      return [201, await memoFull(db, user.shop_id, id)];
    });
  });
  add('PUT', '/api/memos/:id', OWN, async ({ user, params, body }) => {
    const old = await memoFull(db, user.shop_id, Number(params.id)); if (!old) throw nf();
    if (old.status === 'void') throw bad('বাতিল মেমো সংশোধন করা যাবে না');
    const reason = str(body.reason, 'সংশোধনের কারণ', { max: 300 });
    const built = await buildItems(db, user.shop_id, body.items); const total = built.reduce((s, b) => s + b.total, 0);
    return tx(db, async () => {
      await db.prepare('DELETE FROM work_memo_items WHERE memo_id=? AND shop_id=?').run(old.id, user.shop_id);
      await insertItems(db, user.shop_id, old.id, built);
      await db.prepare('UPDATE work_memos SET total_minor=?, notes=?, memo_date=? WHERE id=? AND shop_id=?').run(total, str(body.notes ?? old.notes, 'নোট', { req: false, max: 500 }), body.memo_date ? dateStr(body.memo_date) : old.memo_date, old.id, user.shop_id);
      await audit(db, user, 'memo.update', 'work_memo', old.id, { total: old.total_minor, items: old.items.map(i => [i.work_type_name, i.qty_hundredths, i.rate_minor]) }, { total, items: built.map(b => [b.wt.name, b.q, b.rate]) }, reason);
      return [200, await memoFull(db, user.shop_id, old.id)];
    });
  });
  add('POST', '/api/memos/:id/void', OWN, async ({ user, params, body }) => {
    const m = await memoFull(db, user.shop_id, Number(params.id)); if (!m) throw nf(); const reason = str(body.reason, 'কারণ', { max: 300 });
    await db.prepare("UPDATE work_memos SET status='void' WHERE id=? AND shop_id=?").run(m.id, user.shop_id);
    await audit(db, user, 'memo.void', 'work_memo', m.id, { status: m.status, total: m.total_minor }, { status: 'void' }, reason); return [200, { ok: true }];
  });
  add('GET', '/api/memos', OWN, async ({ user, query }) => {
    const w = ['m.shop_id=?'], a = [user.shop_id];
    if (query.from) { w.push('m.memo_date>=?'); a.push(dateStr(query.from)); } if (query.to) { w.push('m.memo_date<=?'); a.push(dateStr(query.to)); }
    if (query.customer_id) { w.push('m.factory_owner_id=?'); a.push(Number(query.customer_id)); }
    if (query.memo_no) { w.push('m.memo_no LIKE ?'); a.push('%' + query.memo_no + '%'); }
    if (query.work_type_id) { w.push('EXISTS(SELECT 1 FROM work_memo_items i WHERE i.memo_id=m.id AND i.work_type_id=?)'); a.push(Number(query.work_type_id)); }
    return [200, await db.prepare(`SELECT m.id,m.memo_no,m.memo_date,m.total_minor,m.status,f.factory_name,f.customer_code FROM work_memos m JOIN factory_owners f ON f.id=m.factory_owner_id WHERE ${w.join(' AND ')} ORDER BY m.memo_date DESC,m.id DESC LIMIT 500`).all(...a)];
  });
  add('GET', '/api/memos/:id', ['shop_owner', 'customer', 'super_admin'], async ({ user, params }) => {
    const m = await memoFull(db, user.shop_id, Number(params.id));
    if (!m || (user.role === 'customer' && m.factory_owner_id !== user.factory_owner_id)) throw nf(); return [200, m];
  });

  // ---- payments ----
  add('POST', '/api/payments', OWN, async ({ user, body }) => {
    const c = await ownCustomer(db, user.shop_id, body.customer_id); const amt = money(body.amount, 'জমার পরিমাণ'); const date = dateStr(body.payment_date, 'তারিখ');
    const key = str(body.idempotency_key, 'idempotency_key', { max: 100 }), method = str(body.method, 'পদ্ধতি', { max: 30 }), ref = str(body.reference, 'রেফারেন্স', { req: false, max: 100 });
    try {
      return await tx(db, async () => {
        const dup = await db.prepare('SELECT id FROM payments WHERE shop_id=? AND idempotency_key=?').get(user.shop_id, key);
        if (dup) return [200, { id: dup.id, duplicate: true, current: (await ledger(db, user.shop_id, c.id)).current }]; // safe replay
        if (ref && await db.prepare('SELECT 1 FROM payments WHERE shop_id=? AND method=? AND reference=?').get(user.shop_id, method, ref)) throw new HttpError(409, 'এই রেফারেন্সে পেমেন্ট আগেই এন্ট্রি হয়েছে');
        const l = await ledger(db, user.shop_id, c.id); if (amt > l.current) throw bad('জমার পরিমাণ বর্তমান বাকির চেয়ে বেশি');
        const id = Number((await db.prepare('INSERT INTO payments(shop_id,factory_owner_id,payment_date,amount_minor,method,reference,notes,idempotency_key,created_by) VALUES(?,?,?,?,?,?,?,?,?)').run(user.shop_id, c.id, date, amt, method, ref, str(body.notes, 'নোট', { req: false, max: 300 }), key, user.id)).lastInsertRowid);
        await audit(db, user, 'payment.create', 'payment', id, { balance: l.current }, { balance: l.current - amt, amount: amt });
        return [201, { id, current: l.current - amt }];
      });
    } catch (e) {
      // MySQL aborts the TX on duplicate — resolve idempotent replay outside the rolled-back transaction
      if (isDuplicate(e)) {
        const again = await db.prepare('SELECT id FROM payments WHERE shop_id=? AND idempotency_key=?').get(user.shop_id, key);
        if (again) return [200, { id: again.id, duplicate: true, current: (await ledger(db, user.shop_id, c.id)).current }];
        throw new HttpError(409, 'এই রেফারেন্সে পেমেন্ট আগেই এন্ট্রি হয়েছে');
      }
      throw e;
    }
  });

  // ---- dashboard & reports ----
  const report = async (shopId, from, to) => {
    const A = [shopId, from, to];
    const charges = Number((await db.prepare("SELECT COALESCE(SUM(total_minor),0) v FROM work_memos WHERE shop_id=? AND status='active' AND memo_date BETWEEN ? AND ?").get(...A)).v);
    const collections = Number((await db.prepare('SELECT COALESCE(SUM(amount_minor),0) v FROM payments WHERE shop_id=? AND payment_date BETWEEN ? AND ?').get(...A)).v);
    const by_work_type = (await db.prepare("SELECT i.work_type_name name, SUM(i.qty_hundredths) qty_hundredths, SUM(i.total_minor) income_minor FROM work_memo_items i JOIN work_memos m ON m.id=i.memo_id WHERE m.shop_id=? AND m.status='active' AND m.memo_date BETWEEN ? AND ? GROUP BY i.work_type_name ORDER BY income_minor DESC").all(...A))
      .map(r => ({ ...r, qty_hundredths: Number(r.qty_hundredths), income_minor: Number(r.income_minor) }));
    const custRows = await db.prepare("SELECT f.id,f.customer_code,f.factory_name, COALESCE((SELECT SUM(total_minor) FROM work_memos m WHERE m.factory_owner_id=f.id AND m.status='active' AND m.memo_date BETWEEN ? AND ?),0) work_minor, COALESCE((SELECT SUM(amount_minor) FROM payments p WHERE p.factory_owner_id=f.id AND p.payment_date BETWEEN ? AND ?),0) paid_minor FROM factory_owners f WHERE f.shop_id=? ORDER BY f.id").all(from, to, from, to, shopId);
    const by_customer = [];
    for (const r of custRows) by_customer.push({ ...r, work_minor: Number(r.work_minor), paid_minor: Number(r.paid_minor), outstanding_minor: (await ledger(db, shopId, r.id)).current });
    return { from, to, charges, collections, by_work_type, by_customer };
  };
  add('GET', '/api/reports', OWN, async ({ user, query }) => {
    const from = dateStr(query.from, 'শুরুর তারিখ'), to = dateStr(query.to, 'শেষ তারিখ'); if (from > to) throw bad('তারিখের সীমা সঠিক নয়');
    const r = await report(user.shop_id, from, to);
    const d = (s, n) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1; r.previous = (({ charges, collections }) => ({ charges, collections }))(await report(user.shop_id, d(from, -days), d(from, -1)));
    return [200, r];
  });
  add('GET', '/api/dashboard', OWN, async ({ user, query }) => {
    const today = query.today ? dateStr(query.today) : new Date().toISOString().slice(0, 10);
    const monthStart = today.slice(0, 8) + '01';
    const t = await report(user.shop_id, today, today); const month = await report(user.shop_id, monthStart, today);
    const owners = await db.prepare('SELECT id,customer_code,factory_name,owner_name,mobile FROM factory_owners WHERE shop_id=? ORDER BY owner_name').all(user.shop_id);
    const khatas = [];
    for (const c of owners) khatas.push({ ...c, ...(await ledger(db, user.shop_id, c.id)) });
    khatas.sort((a, b) => b.current - a.current);
    const dues = khatas.map(c => c.current);
    const recent_memos = await db.prepare('SELECT m.id,m.memo_no,m.memo_date,m.total_minor,f.factory_name FROM work_memos m JOIN factory_owners f ON f.id=m.factory_owner_id WHERE m.shop_id=? AND m.status=\'active\' ORDER BY m.id DESC LIMIT 5').all(user.shop_id);
    return [200, { today, today_charges: t.charges, today_collections: t.collections, total_due: dues.reduce((a, b) => a + b, 0), customer_count: dues.length, due_customer_count: dues.filter(x => x > 0).length,
      month_by_work_type: month.by_work_type, month_charges: month.charges, month_collections: month.collections,
      khatas, recent_memos }];
  });

  // ---- customer (factory owner) self-service: identity comes only from the session ----
  add('GET', '/api/my/account', CUS, async ({ user }) => {
    const c = await db.prepare('SELECT id,customer_code,factory_name,owner_name,mobile FROM factory_owners WHERE id=? AND shop_id=?').get(user.factory_owner_id, user.shop_id);
    const work_lines = await db.prepare(`SELECT m.memo_date date, m.memo_no, m.id memo_id, i.work_type_name, i.qty_hundredths, i.rate_minor, i.total_minor
      FROM work_memo_items i JOIN work_memos m ON m.id=i.memo_id
      WHERE m.shop_id=? AND m.factory_owner_id=? AND m.status='active' ORDER BY m.memo_date DESC, m.id DESC, i.id`).all(user.shop_id, c.id);
    return [200, { customer: c, shop: await db.prepare('SELECT name,address,phone,logo FROM shops WHERE id=?').get(user.shop_id), summary: await ledger(db, user.shop_id, c.id), rows: await statement(db, user.shop_id, c.id),
      memos: await db.prepare("SELECT id,memo_no,memo_date,total_minor FROM work_memos WHERE shop_id=? AND factory_owner_id=? AND status='active' ORDER BY memo_date DESC,id DESC").all(user.shop_id, c.id),
      work_lines, payments: await db.prepare('SELECT payment_date,amount_minor,method,reference FROM payments WHERE shop_id=? AND factory_owner_id=? ORDER BY payment_date DESC,id DESC').all(user.shop_id, c.id) }];
  });

  // ---- licensing (shop side) ----
  const PAY_METHODS = ['bkash', 'nagad', 'rocket', 'upay', 'bank', 'cash'];
  const payMethodRow = (body, partial = false) => {
    const method = str(body.method, 'মাধ্যম', { max: 20 });
    if (!PAY_METHODS.includes(method)) throw bad('পেমেন্ট মাধ্যম সঠিক নয়');
    const label = str(body.label || method, 'লেবেল', { max: 60 });
    const account_name = str(body.account_name || '', 'অ্যাকাউন্ট নাম', { req: false, max: 80 });
    const active = body.active === false || body.active === 0 || body.active === '0' ? 0 : 1;
    const account_number = str(body.account_number || '', 'নম্বর', { req: method !== 'cash' && !!active, max: 80 });
    const details = str(body.details || '', 'বিবরণ', { req: false, max: 120 });
    const instructions = str(body.instructions || '', 'নির্দেশনা', { req: false, max: 300 });
    const sort_order = Number.isFinite(Number(body.sort_order)) ? Math.max(0, Math.min(999, Number(body.sort_order))) : 0;
    return { method, label, account_name, account_number, details, instructions, sort_order, active };
  };
  const pricing = async () => {
    const g = async (k, d) => { const r = await db.prepare('SELECT value FROM app_settings WHERE `key`=?').get(k); return r ? r.value : d; };
    return { lifetime: Number(await g('price_lifetime', '5000')) || 0, yearly: Number(await g('price_yearly', '1500')) || 0 };
  };
  add('GET', '/api/payment-methods', ['super_admin', 'shop_owner', 'customer'], async () => [200, {
    methods: await db.prepare('SELECT id,method,label,account_name,account_number,details,instructions,sort_order FROM payment_methods WHERE active=1 ORDER BY sort_order,id').all(),
    prices: await pricing(),
  }]);
  add('GET', '/api/admin/payment-methods', ADM, async () => [200, {
    methods: await db.prepare('SELECT * FROM payment_methods ORDER BY sort_order,id').all(),
    prices: await pricing(),
  }]);
  add('POST', '/api/admin/payment-methods', ADM, async ({ user, body }) => {
    const m = payMethodRow(body);
    const id = Number((await db.prepare('INSERT INTO payment_methods(method,label,account_name,account_number,details,instructions,sort_order,active) VALUES(?,?,?,?,?,?,?,?)')
      .run(m.method, m.label, m.account_name, m.account_number, m.details, m.instructions, m.sort_order, m.active)).lastInsertRowid);
    await audit(db, user, 'payment_method.create', 'payment_method', id, null, m); return [201, { id, ...m }];
  });
  add('PUT', '/api/admin/payment-methods/:id', ADM, async ({ user, params, body }) => {
    const id = Number(params.id); const old = await db.prepare('SELECT * FROM payment_methods WHERE id=?').get(id); if (!old) throw nf();
    const m = payMethodRow({ ...old, ...body, method: body.method || old.method });
    await db.prepare('UPDATE payment_methods SET method=?,label=?,account_name=?,account_number=?,details=?,instructions=?,sort_order=?,active=? WHERE id=?')
      .run(m.method, m.label, m.account_name, m.account_number, m.details, m.instructions, m.sort_order, m.active, id);
    await audit(db, user, 'payment_method.update', 'payment_method', id, old, m); return [200, { ok: true, id, ...m }];
  });
  add('POST', '/api/admin/payment-methods/:id/delete', ADM, async ({ user, params }) => {
    const id = Number(params.id); const old = await db.prepare('SELECT * FROM payment_methods WHERE id=?').get(id); if (!old) throw nf();
    await db.prepare('DELETE FROM payment_methods WHERE id=?').run(id);
    await audit(db, user, 'payment_method.delete', 'payment_method', id, old, null); return [200, { ok: true }];
  });
  add('PUT', '/api/admin/pricing', ADM, async ({ user, body }) => {
    const lifetime = money(body.lifetime ?? body.price_lifetime, 'লাইফটাইম মূল্য', { allowZero: true });
    const yearly = money(body.yearly ?? body.price_yearly, 'বার্ষিক মূল্য', { allowZero: true });
    const set = async (k, v) => {
      if (await db.prepare('SELECT 1 FROM app_settings WHERE `key`=?').get(k)) await db.prepare('UPDATE app_settings SET value=? WHERE `key`=?').run(String(v / 100), k);
      else await db.prepare('INSERT INTO app_settings(`key`,value) VALUES(?,?)').run(k, String(v / 100));
    };
    const old = await pricing();
    await set('price_lifetime', lifetime); await set('price_yearly', yearly);
    const next = { lifetime: lifetime / 100, yearly: yearly / 100 };
    await audit(db, user, 'pricing.update', 'app_settings', null, old, next); return [200, { ok: true, prices: next }];
  });
  add('GET', '/api/license', OWN, async ({ user }) => [200, {
    license: await db.prepare('SELECT type,status,activated_at,expires_at FROM licenses WHERE shop_id=?').get(user.shop_id),
    payments: await db.prepare('SELECT id,amount_minor,method,reference,status,created_at FROM license_payments WHERE shop_id=? ORDER BY id DESC').all(user.shop_id),
    payment_methods: await db.prepare('SELECT id,method,label,account_name,account_number,details,instructions FROM payment_methods WHERE active=1 ORDER BY sort_order,id').all(),
    prices: await pricing(),
  }]);

  // ---- super admin ----
  add('GET', '/api/admin/shops', ADM, async ({ query }) => {
    let rows = await db.prepare(`SELECT s.*, l.type license_type, l.status license_status, l.expires_at,
      (SELECT username FROM users u WHERE u.shop_id=s.id AND u.role='shop_owner' LIMIT 1) owner
      FROM shops s LEFT JOIN licenses l ON l.shop_id=s.id ORDER BY s.is_demo DESC, s.id DESC`).all();
    if (query.status) rows = rows.filter(r => r.status === query.status);
    if (query.license) rows = rows.filter(r => r.license_status === query.license);
    if (query.q) {
      const q = String(query.q).toLowerCase();
      rows = rows.filter(r => `${r.name} ${r.shop_code} ${r.owner || ''} ${r.phone || ''}`.toLowerCase().includes(q));
    }
    return [200, rows];
  });
  add('POST', '/api/admin/shops', ADM, async ({ user, body }) => {
    const activate = body.activate !== false;
    const status = activate ? 'active' : 'pending';
    const r = await createShopAccount(user, body, { status, activate, licenseType: body.license_type === 'yearly' ? 'yearly' : 'lifetime' });
    return [201, { ...r, message: activate ? 'দোকান তৈরি ও সক্রিয় হয়েছে।' : 'দোকান তৈরি হয়েছে (অনুমোদনের অপেক্ষায়)।' }];
  });
  add('POST', '/api/admin/shops/:id/status', ADM, async ({ user, params, body }) => {
    if (!['active', 'suspended'].includes(body.status)) throw bad('স্ট্যাটাস সঠিক নয়');
    const s = await db.prepare('SELECT * FROM shops WHERE id=?').get(Number(params.id)); if (!s) throw nf();
    const reason = str(body.reason || '', 'কারণ', { req: false, max: 200 });
    await db.prepare('UPDATE shops SET status=? WHERE id=?').run(body.status, s.id); // data is never deleted
    await audit(db, user, 'shop.status', 'shop', s.id, { status: s.status }, { status: body.status }, reason || null, s.id); return [200, { ok: true }];
  });
  const wipeShop = (user, shopId, reason, action = 'shop.remove') => tx(db, async () => {
    const s = await wipeShopRows(shopId); if (!s) throw nf();
    await audit(db, user, action, 'shop', s.id, { name: s.name, shop_code: s.shop_code, status: s.status, is_demo: s.is_demo }, null, reason);
    return { ok: true, shop_code: s.shop_code, name: s.name };
  });
  add('POST', '/api/admin/shops/:id/reject', ADM, async ({ user, params, body }) => {
    const s = await db.prepare('SELECT * FROM shops WHERE id=?').get(Number(params.id)); if (!s) throw nf();
    if (s.status !== 'pending') throw bad('শুধু অপেক্ষমাণ দোকান বাতিল করা যায় — সক্রিয় দোকান সরাতে “অ্যাপ থেকে সরান” ব্যবহার করুন');
    return [200, await wipeShop(user, s.id, str(body.reason || 'অ্যাডমিন বাতিল করেছেন', 'কারণ', { max: 200 }), 'shop.reject')];
  });
  add('POST', '/api/admin/shops/:id/remove', ADM, async ({ user, params, body }) => {
    const s = await db.prepare('SELECT * FROM shops WHERE id=?').get(Number(params.id)); if (!s) throw nf();
    const reason = str(body.reason, 'সরানোর কারণ', { max: 200 });
    const confirmName = str(body.confirm_name || '', 'নিশ্চিতকরণ', { req: false, max: 120 });
    if (confirmName && confirmName !== s.name && confirmName !== s.shop_code) throw bad('নিশ্চিত করতে দোকানের নাম বা কোড লিখুন');
    return [200, await wipeShop(user, s.id, reason, 'shop.remove')];
  });
  add('GET', '/api/admin/license-payments', ADM, async ({ query }) => {
    let rows = await db.prepare('SELECT p.*, s.name shop_name, s.shop_code FROM license_payments p JOIN shops s ON s.id=p.shop_id ORDER BY p.id DESC').all();
    if (query.status) rows = rows.filter(r => r.status === query.status);
    if (query.q) {
      const q = String(query.q).toLowerCase();
      rows = rows.filter(r => `${r.shop_name} ${r.shop_code} ${r.method} ${r.reference}`.toLowerCase().includes(q));
    }
    return [200, rows];
  });
  add('GET', '/api/admin/audit-logs', ADM, async ({ query }) => {
    const args = []; let where = ' WHERE 1=1';
    if (query.q) {
      where += ' AND (a.action LIKE ? OR IFNULL(a.entity,\'\') LIKE ? OR IFNULL(u.username,\'\') LIKE ? OR IFNULL(a.reason,\'\') LIKE ? OR IFNULL(a.new_value,\'\') LIKE ?)';
      const p = '%' + String(query.q).slice(0, 80) + '%'; args.push(p, p, p, p, p);
    }
    if (query.action) { where += ' AND a.action=?'; args.push(String(query.action).slice(0, 80)); }
    const rows = await db.prepare(`SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id${where} ORDER BY a.id DESC LIMIT 500`).all(...args);
    return [200, rows];
  });
  add('GET', '/api/admin/revenue', ADM, async ({ query }) => {
    const todayStr2 = () => new Date().toISOString().slice(0, 10);
    const addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    const from = query.from ? dateStr(query.from, 'শুরুর তারিখ') : addD(todayStr2(), -30);
    const to = query.to ? dateStr(query.to, 'শেষ তারিখ') : todayStr2();
    if (from > to) throw bad('তারিখের সীমা সঠিক নয়');
    const rows = await db.prepare(`SELECT p.id,p.amount_minor,p.method,p.reference,p.status,p.created_at,s.name shop_name,s.shop_code
      FROM license_payments p JOIN shops s ON s.id=p.shop_id
      WHERE p.status='verified' AND substr(p.created_at,1,10) BETWEEN ? AND ? ORDER BY p.id DESC`).all(from, to);
    const by_method = {}, by_shop = {};
    for (const r of rows) {
      by_method[r.method] = (by_method[r.method] || 0) + r.amount_minor;
      const k = r.shop_code;
      if (!by_shop[k]) by_shop[k] = { shop_code: r.shop_code, shop_name: r.shop_name, amount_minor: 0, count: 0 };
      by_shop[k].amount_minor += r.amount_minor; by_shop[k].count += 1;
    }
    return [200, {
      from, to, count: rows.length, total_minor: rows.reduce((a, r) => a + r.amount_minor, 0),
      by_method: Object.entries(by_method).map(([method, amount_minor]) => ({ method, amount_minor })).sort((a, b) => b.amount_minor - a.amount_minor),
      by_shop: Object.values(by_shop).sort((a, b) => b.amount_minor - a.amount_minor),
      rows,
    }];
  });
  add('GET', '/api/admin/revenue.csv', ADM, async ({ query }) => {
    const todayStr2 = () => new Date().toISOString().slice(0, 10);
    const addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    const from = query.from ? dateStr(query.from, 'শুরুর তারিখ') : addD(todayStr2(), -30);
    const to = query.to ? dateStr(query.to, 'শেষ তারিখ') : todayStr2();
    const rows = await db.prepare(`SELECT p.created_at,s.shop_code,s.name shop_name,p.method,p.reference,p.amount_minor
      FROM license_payments p JOIN shops s ON s.id=p.shop_id
      WHERE p.status='verified' AND substr(p.created_at,1,10) BETWEEN ? AND ? ORDER BY p.id`).all(from, to);
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = ['date,shop_code,shop_name,method,reference,amount_taka', ...rows.map(r => [cell(String(r.created_at).slice(0, 10)), cell(r.shop_code), cell(r.shop_name), cell(r.method), cell(r.reference), (r.amount_minor / 100).toFixed(2)].join(','))];
    return [200, '\uFEFF' + lines.join('\r\n'), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="revenue-${from}_${to}.csv"` }];
  });
  add('GET', '/api/admin/notices', ADM, async () => [200, await db.prepare('SELECT * FROM notices ORDER BY id DESC').all()]);
  add('POST', '/api/admin/notices', ADM, async ({ user, body }) => {
    const title = str(body.title, 'শিরোনাম', { max: 120 });
    const bodyText = str(body.body, 'বার্তা', { max: 1000 });
    const level = ['info', 'warn', 'error'].includes(body.level) ? body.level : 'info';
    const audience = body.audience === 'all' ? 'all' : 'shop_owner';
    const expires_at = body.expires_at ? dateStr(body.expires_at, 'মেয়াদ') : null;
    const id = Number((await db.prepare('INSERT INTO notices(title,body,level,audience,active,created_by,expires_at) VALUES(?,?,?,?,1,?,?)')
      .run(title, bodyText, level, audience, user.id, expires_at)).lastInsertRowid);
    await audit(db, user, 'notice.create', 'notice', id, null, { title, level, audience }); return [201, { id }];
  });
  add('POST', '/api/admin/notices/:id/delete', ADM, async ({ user, params }) => {
    const id = Number(params.id); const old = await db.prepare('SELECT * FROM notices WHERE id=?').get(id); if (!old) throw nf();
    await db.prepare('DELETE FROM notices WHERE id=?').run(id);
    await audit(db, user, 'notice.delete', 'notice', id, old, null); return [200, { ok: true }];
  });
  add('POST', '/api/admin/notices/:id/toggle', ADM, async ({ user, params }) => {
    const id = Number(params.id); const old = await db.prepare('SELECT * FROM notices WHERE id=?').get(id); if (!old) throw nf();
    await db.prepare('UPDATE notices SET active=? WHERE id=?').run(old.active ? 0 : 1, id);
    await audit(db, user, 'notice.toggle', 'notice', id, { active: old.active }, { active: old.active ? 0 : 1 }); return [200, { ok: true, active: old.active ? 0 : 1 }];
  });

  // ===================== v2 additions =====================
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const shopInfo = async (id) => await db.prepare('SELECT shop_code,name,address,phone,logo FROM shops WHERE id=?').get(id);
  const fullReport = async (shopId, from, to) => {
    const r = await report(shopId, from, to); const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
    r.previous = (({ charges, collections }) => ({ charges, collections }))(await report(shopId, addDays(from, -days), addDays(from, -1))); return r;
  };

  // ---- PDF (server-side; tenant/customer checks identical to the JSON endpoints) ----
  const pdfReply = async (html, name) => {
    try { return [200, await renderPdf(html), 'application/pdf', { 'Content-Disposition': `attachment; filename="${name}"` }]; }
    catch (e) { throw new HttpError(e.status || 500, e.message); }
  };
  add('GET', '/api/memos/:id/pdf', ['shop_owner', 'customer', 'super_admin'], async ({ user, params }) => {
    const m = await memoFull(db, user.shop_id, Number(params.id));
    if (!m || (user.role === 'customer' && m.factory_owner_id !== user.factory_owner_id)) throw nf();
    return pdfReply(memoHtml(m), `memo-${m.memo_no}.pdf`);
  });
  add('GET', '/api/customers/:id/statement.pdf', OWN, async ({ user, params }) => {
    const c = await ownCustomer(db, user.shop_id, params.id);
    return pdfReply(statementHtml({ shop: await shopInfo(user.shop_id), customer: c, summary: await ledger(db, user.shop_id, c.id), rows: await statement(db, user.shop_id, c.id) }), `statement-${c.customer_code}.pdf`);
  });
  add('GET', '/api/my/statement.pdf', CUS, async ({ user }) => {
    const c = await ownCustomer(db, user.shop_id, user.factory_owner_id);
    return pdfReply(statementHtml({ shop: await shopInfo(user.shop_id), customer: c, summary: await ledger(db, user.shop_id, c.id), rows: await statement(db, user.shop_id, c.id) }), `statement-${c.customer_code}.pdf`);
  });
  add('GET', '/api/reports.pdf', OWN, async ({ user, query }) => {
    const from = dateStr(query.from, 'শুরুর তারিখ'), to = dateStr(query.to, 'শেষ তারিখ'); if (from > to) throw bad('তারিখের সীমা সঠিক নয়');
    return pdfReply(reportHtml({ shop: await shopInfo(user.shop_id), report: await fullReport(user.shop_id, from, to) }), `report-${from}_${to}.pdf`);
  });

  // ---- CSV (UTF-8 BOM for Excel; formula-injection safe) ----
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  add('GET', '/api/reports.csv', OWN, async ({ user, query }) => {
    const from = dateStr(query.from, 'শুরুর তারিখ'), to = dateStr(query.to, 'শেষ তারিখ'); const r = await fullReport(user.shop_id, from, to); const t = (m) => (m / 100).toFixed(2);
    const lines = [['report', from, to].map(cell).join(','), ['total_work', t(r.charges)].join(','), ['total_collected', t(r.collections)].join(','), '',
      'work_type,dozen,income', ...r.by_work_type.map(w => [cell(w.name), (w.qty_hundredths / 100).toFixed(2), t(w.income_minor)].join(',')), '',
      'customer_code,factory,work,paid,outstanding', ...r.by_customer.map(c => [cell(c.customer_code), cell(c.factory_name), t(c.work_minor), t(c.paid_minor), t(c.outstanding_minor)].join(','))];
    return [200, '\uFEFF' + lines.join('\r\n'), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="report-${from}_${to}.csv"` }];
  });

  // ---- licensing (yearly auto-expiry; lifetime never charged twice) ----
  const licInfo = async (shopId) => { const l = await db.prepare('SELECT type,status,activated_at,expires_at FROM licenses WHERE shop_id=?').get(shopId); if (l) l.days_left = l.expires_at ? Math.ceil((Date.parse(l.expires_at + 'T23:59:59Z') - Date.now()) / 864e5) : null; return l; };
  const emailVal = (v, { req = false } = {}) => {
    v = str(v || '', 'ইমেইল', { req, max: 120 }).toLowerCase();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw bad('ইমেইল সঠিক নয়');
    return v;
  };
  add('GET', '/api/me', ['super_admin', 'shop_owner', 'customer'], async ({ user }) => {
    const u = await db.prepare('SELECT id,username,role,shop_id,factory_owner_id,display_name,phone,bio,photo,email FROM users WHERE id=?').get(user.id);
    const shop = user.shop_id ? await db.prepare('SELECT id,shop_code,name,address,phone,logo,status FROM shops WHERE id=?').get(user.shop_id) : null;
    const mcfg = await mail.cfgFromDb(db);
    return [200, { id: u.id, username: u.username, role: u.role, shop, factory_owner_id: u.factory_owner_id, csrf: user.csrf, license: user.shop_id ? await licInfo(user.shop_id) : null, acting_shop_id: user.acting_as_shop ? user.shop_id : null,
      display_name: u.display_name || u.username, phone: u.phone || '', bio: u.bio || '', photo: u.photo || '', email: u.email || '',
      mail_ready: mail.isConfigured(mcfg) }];
  });
  add('PUT', '/api/profile', ['super_admin', 'shop_owner', 'customer'], async ({ user, body }) => {
    const display_name = str(body.display_name || user.username, 'নাম', { max: 80 });
    const phone = str(body.phone || '', 'মোবাইল', { req: false, max: 20 });
    const bio = str(body.bio || '', 'বায়ো', { req: false, max: 300 });
    const email = emailVal(body.email, { req: false });
    const photo = body.photo === undefined ? ((await db.prepare('SELECT photo FROM users WHERE id=?').get(user.id)).photo || '') : logoVal(body.photo || '');
    if (email) {
      const taken = await db.prepare('SELECT id FROM users WHERE email=? AND id<>?').get(email, user.id);
      if (taken) throw new HttpError(409, 'এই ইমেইল অন্য অ্যাকাউন্টে ব্যবহার হয়েছে');
    }
    const old = await db.prepare('SELECT display_name,phone,bio,email FROM users WHERE id=?').get(user.id);
    await db.prepare('UPDATE users SET display_name=?, phone=?, bio=?, photo=?, email=? WHERE id=?').run(display_name, phone, bio, photo, email, user.id);
    if (user.role === 'customer' && user.factory_owner_id) {
      await db.prepare('UPDATE factory_owners SET owner_name=?, mobile=CASE WHEN ?<>\'\' THEN ? ELSE mobile END WHERE id=? AND shop_id=?')
        .run(display_name, phone, phone, user.factory_owner_id, user.shop_id);
    }
    await audit(db, user, 'profile.update', 'user', user.id, old, { display_name, phone, bio, email, photo: photo ? '[photo]' : '' }, null, user.shop_id);
    return [200, { ok: true, display_name, phone, bio, photo, email }];
  });
  add('GET', '/api/admin/shops/:id/overview', ADM, async ({ params }) => {
    const s = await db.prepare('SELECT s.*, l.type license_type, l.status license_status, l.expires_at, (SELECT username FROM users u WHERE u.shop_id=s.id AND u.role=\'shop_owner\' LIMIT 1) owner FROM shops s LEFT JOIN licenses l ON l.shop_id=s.id WHERE s.id=?').get(Number(params.id));
    if (!s) throw nf();
    const owners = await db.prepare('SELECT id,customer_code,factory_name,owner_name,mobile FROM factory_owners WHERE shop_id=?').all(s.id);
    const khatas = [];
    for (const c of owners) khatas.push({ ...c, ...(await ledger(db, s.id, c.id)) });
    const today = todayStr();
    const t = await report(s.id, today, today);
    return [200, { shop: s, customer_count: owners.length, total_due: khatas.reduce((a, c) => a + c.current, 0), today_charges: t.charges, today_collections: t.collections,
      memos: (await db.prepare("SELECT COUNT(*) c FROM work_memos WHERE shop_id=? AND status='active'").get(s.id)).c,
      payments: (await db.prepare('SELECT COUNT(*) c FROM payments WHERE shop_id=?').get(s.id)).c, khatas: khatas.sort((a, b) => b.current - a.current).slice(0, 20) }];
  });
  add('POST', '/api/license-payments', OWN, async ({ user, body }) => {
    const lic = await db.prepare('SELECT * FROM licenses WHERE shop_id=?').get(user.shop_id);
    if (lic.type === 'lifetime' && lic.status === 'active') throw new HttpError(409, 'লাইফটাইম লাইসেন্স আগে থেকেই সক্রিয়; আবার পেমেন্ট দরকার নেই');
    if (await db.prepare("SELECT 1 FROM license_payments WHERE shop_id=? AND status='pending'").get(user.shop_id)) throw new HttpError(409, 'আগের লাইসেন্স পেমেন্ট এখনো যাচাইয়ের অপেক্ষায়');
    try { const id = Number((await db.prepare('INSERT INTO license_payments(shop_id,amount_minor,method,reference) VALUES(?,?,?,?)').run(user.shop_id, money(body.amount), str(body.method, 'পদ্ধতি', { max: 30 }), str(body.reference, 'রেফারেন্স', { max: 100 }))).lastInsertRowid); return [201, { id, status: 'pending' }]; }
    catch (e) { if (e instanceof HttpError) throw e; if (isDuplicate(e)) throw new HttpError(409, 'এই রেফারেন্স আগেই জমা হয়েছে'); throw e; }
  });
  add('POST', '/api/admin/shops/:id/license-type', ADM, async ({ user, params, body }) => {
    if (!['lifetime', 'yearly'].includes(body.type)) throw bad('লাইসেন্সের ধরন সঠিক নয়');
    const s = Number(params.id); const o = await db.prepare('SELECT * FROM licenses WHERE shop_id=?').get(s); if (!o) throw nf();
    let exp = o.expires_at;
    if (body.type === 'lifetime') exp = null; else if (o.status === 'active' && !exp) exp = addDays(todayStr(), 365); // a yearly license must always carry an end date
    await db.prepare('UPDATE licenses SET type=?, expires_at=? WHERE shop_id=?').run(body.type, exp, s);
    await audit(db, user, 'license.type', 'license', o.id, { type: o.type, expires_at: o.expires_at }, { type: body.type, expires_at: exp }, null, s); return [200, { ok: true }];
  });
  add('POST', '/api/admin/license-payments/:id/verify', ADM, async ({ user, params, body }) => tx(db, async () => {
    const p = await db.prepare('SELECT * FROM license_payments WHERE id=?').get(Number(params.id)); if (!p) throw nf(); if (p.status !== 'pending') throw bad('এই পেমেন্ট আগেই যাচাই হয়েছে');
    const accept = body.accept !== false; let newExp = null;
    await db.prepare('UPDATE license_payments SET status=?,verified_by=?,verified_at=CURRENT_TIMESTAMP WHERE id=?').run(accept ? 'verified' : 'rejected', user.id, p.id);
    if (accept) {
      const lic = await db.prepare('SELECT * FROM licenses WHERE shop_id=?').get(p.shop_id);
      if (lic.type === 'yearly') { const base = lic.status === 'active' && lic.expires_at && lic.expires_at >= todayStr() ? lic.expires_at : todayStr(); newExp = addDays(base, 365); } // renewal extends, never shortens
      await db.prepare("UPDATE licenses SET status='active',activated_at=COALESCE(activated_at,CURRENT_TIMESTAMP),expires_at=? WHERE shop_id=?").run(newExp, p.shop_id);
      await db.prepare("UPDATE shops SET status='active' WHERE id=? AND status='pending'").run(p.shop_id);
    }
    await audit(db, user, 'license_payment.verify', 'license_payment', p.id, { status: 'pending' }, { status: accept ? 'verified' : 'rejected', expires_at: newExp }, null, p.shop_id); return [200, { ok: true, expires_at: newExp }];
  }));
  add('GET', '/api/admin/summary', ADM, async () => {
    const now = Date.now();
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const startOfDay = start.getTime();
    return [200, {
      shops: (await db.prepare('SELECT COUNT(*) c FROM shops').get()).c,
      active: (await db.prepare("SELECT COUNT(*) c FROM shops WHERE status='active'").get()).c,
      pending: (await db.prepare("SELECT COUNT(*) c FROM shops WHERE status='pending'").get()).c,
      suspended: (await db.prepare("SELECT COUNT(*) c FROM shops WHERE status='suspended'").get()).c,
      unpaid_license: (await db.prepare("SELECT COUNT(*) c FROM licenses WHERE status='unpaid'").get()).c,
      pending_payments: (await db.prepare("SELECT COUNT(*) c FROM license_payments WHERE status='pending'").get()).c,
      expiring: (await db.prepare("SELECT COUNT(*) c FROM licenses WHERE type='yearly' AND status='active' AND expires_at<=?").get(addDays(todayStr(), 30))).c,
      expired: (await db.prepare("SELECT COUNT(*) c FROM licenses WHERE status='expired'").get()).c,
      license_revenue_minor: Number((await db.prepare("SELECT COALESCE(SUM(amount_minor),0) v FROM license_payments WHERE status='verified'").get()).v),
      users_total: (await db.prepare('SELECT COUNT(*) c FROM users WHERE active=1').get()).c,
      users_owners: (await db.prepare("SELECT COUNT(*) c FROM users WHERE role='shop_owner' AND active=1").get()).c,
      users_customers: (await db.prepare("SELECT COUNT(*) c FROM users WHERE role='customer' AND active=1").get()).c,
      users_admins: (await db.prepare("SELECT COUNT(*) c FROM users WHERE role='super_admin' AND active=1").get()).c,
      users_online: (await db.prepare('SELECT COUNT(DISTINCT user_id) c FROM sessions WHERE expires_at>?').get(now)).c,
      // unique people who successfully logged in since local midnight (not every login click)
      logins_today: (await db.prepare('SELECT COUNT(DISTINCT username) c FROM login_attempts WHERE ok=1 AND at>=?').get(startOfDay)).c,
      recent_payments: await db.prepare(`SELECT p.id,p.amount_minor,p.method,p.reference,p.status,p.created_at,s.name shop_name,s.shop_code
        FROM license_payments p JOIN shops s ON s.id=p.shop_id ORDER BY p.id DESC LIMIT 8`).all(),
    }];
  });
  add('GET', '/api/admin/users', ADM, async () => {
    const now = Date.now();
    const rows = await db.prepare(`SELECT u.id,u.username,u.role,u.display_name,u.phone,u.active,u.created_at,u.shop_id,
      s.name shop_name, s.shop_code,
      (SELECT MAX(s2.expires_at) FROM sessions s2 WHERE s2.user_id=u.id AND s2.expires_at>?) online_until,
      (SELECT MAX(la.at) FROM login_attempts la WHERE la.username=u.username AND la.ok=1) last_login_at
      FROM users u LEFT JOIN shops s ON s.id=u.shop_id
      ORDER BY CASE u.role WHEN 'super_admin' THEN 0 WHEN 'shop_owner' THEN 1 ELSE 2 END, u.id DESC`).all(now);
    return [200, rows.map(u => ({
      ...u,
      online: u.online_until != null && u.online_until > now,
      last_login_at: u.last_login_at ? new Date(Number(u.last_login_at)).toISOString() : null,
    }))];
  });
  add('POST', '/api/admin/shops/:id/sell-access', ADM, async ({ user, params, body }) => tx(db, async () => {
    const s = await db.prepare('SELECT * FROM shops WHERE id=?').get(Number(params.id)); if (!s) throw nf();
    const type = body.type === 'yearly' ? 'yearly' : 'lifetime';
    const amount = money(body.amount, 'বিক্রির পরিমাণ');
    const method = str(body.method || 'cash', 'মাধ্যম', { max: 30 });
    const reference = str(body.reference || ('ADMIN-SELL-' + Date.now()), 'রেফারেন্স', { max: 100 });
    const lic = await db.prepare('SELECT * FROM licenses WHERE shop_id=?').get(s.id); if (!lic) throw nf();
    if (lic.type === 'lifetime' && lic.status === 'active') throw new HttpError(409, 'এই দোকানে লাইফটাইম অ্যাক্সেস আগেই সক্রিয়');
    let payId;
    try { payId = Number((await db.prepare("INSERT INTO license_payments(shop_id,amount_minor,method,reference,status,verified_by,verified_at) VALUES(?,?,?,?, 'verified', ?, CURRENT_TIMESTAMP)").run(s.id, amount, method, reference, user.id)).lastInsertRowid); }
    catch (e) { if (isDuplicate(e)) throw new HttpError(409, 'এই রেফারেন্স আগেই ব্যবহার হয়েছে'); throw e; }
    const newExp = type === 'yearly' ? addDays(todayStr(), 365) : null;
    await db.prepare("UPDATE licenses SET type=?, status='active', activated_at=COALESCE(activated_at,CURRENT_TIMESTAMP), expires_at=? WHERE shop_id=?").run(type, newExp, s.id);
    await db.prepare("UPDATE shops SET status='active' WHERE id=?").run(s.id);
    await audit(db, user, 'license.sell', 'shop', s.id, { license_status: lic.status, type: lic.type }, { license_status: 'active', type, amount, method, reference, payment_id: payId }, body.note, s.id);
    return [201, { ok: true, payment_id: payId, type, expires_at: newExp, shop_status: 'active' }];
  }));

  // ---- backup (admin): create+verify, list, verify ----
  const bkErr = (e) => { if (e instanceof backup.BackupError) throw new HttpError(422, e.message); throw e; };
  add('POST', '/api/admin/backup', ADM, async ({ user, backupDir }) => {
    try { const b = await backup.createBackup(db, backupDir); await audit(db, user, 'backup.create', 'backup', null, null, { file: b.name, sha256: b.sha256.slice(0, 16) }); return [201, b]; } catch (e) { bkErr(e); }
  });
  add('GET', '/api/admin/backups', ADM, async ({ backupDir }) => [200, backup.listBackups(backupDir)]);
  add('POST', '/api/admin/backups/verify', ADM, async ({ body, backupDir }) => {
    try { if (!backupDir) throw new backup.BackupError('ব্যাকআপ ফোল্ডার নেই'); return [200, backup.verifyBackup(backup.resolveBackup(backupDir, body.name))]; } catch (e) { bkErr(e); }
  });
  add('GET', '/api/admin/backups/:name', ADM, async ({ params, backupDir }) => {
    try {
      if (!backupDir) throw new backup.BackupError('ব্যাকআপ ফোল্ডার নেই');
      const file = backup.resolveBackup(backupDir, params.name);
      if (!fs.existsSync(file)) throw nf();
      return [200, fs.readFileSync(file), 'application/octet-stream', { 'Content-Disposition': `attachment; filename="${params.name}"` }];
    } catch (e) { bkErr(e); }
  });

  // ---- passwords: email OTP (preferred) + manual codes issued by owner/admin (fallback) ----
  const checkPwNew = (p) => assertPassword(p);
  async function issueReset(actor, target, { digits = false, minutes = 60 } = {}) {
    let code;
    if (digits) {
      code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    } else {
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; code = ''; for (let i = 0; i < 10; i++) code += A[crypto.randomInt(A.length)];
    }
    await db.prepare('DELETE FROM password_resets WHERE user_id=? AND used_at IS NULL').run(target.id); // only the newest code works
    await db.prepare('INSERT INTO password_resets(user_id,token_hash,expires_at,created_by) VALUES(?,?,?,?)').run(target.id, sha(code), Date.now() + minutes * 60e3, actor?.id ?? null); // only a hash is stored
    await audit(db, actor || { id: null, shop_id: target.shop_id }, digits ? 'password.otp_issued' : 'password.reset_issued', 'user', target.id, null, { via: digits ? 'email' : 'manual' }, null, target.shop_id);
    return { username: target.username, code, expires_in_minutes: minutes };
  }
  add('GET', '/api/mail/status', null, async () => {
    const cfg = await mail.cfgFromDb(db);
    return [200, { configured: mail.isConfigured(cfg), from: cfg.from ? mail.maskEmail(cfg.from) : '', host: cfg.host ? cfg.host.replace(/^(.{2}).+(.{2})$/, '$1***$2') : '' }];
  });
  add('GET', '/api/admin/mail', ADM, async () => {
    const g = async (k) => { const r = await db.prepare('SELECT value FROM app_settings WHERE `key`=?').get(k); return r ? r.value : ''; };
    const cfg = await mail.cfgFromDb(db);
    return [200, {
      configured: mail.isConfigured(cfg),
      host: await g('mail_host'), port: (await g('mail_port')) || '587', user: await g('mail_user'),
      from: await g('mail_from'), secure: (await g('mail_secure')) === '1',
      has_pass: !!((await g('mail_pass')) || process.env.MAIL_PASS),
      env_override: !!(process.env.MAIL_HOST),
    }];
  });
  add('PUT', '/api/admin/mail', ADM, async ({ user, body }) => {
    if (process.env.MAIL_HOST) throw bad('MAIL_HOST env সেট আছে — UI থেকে বদলানো যাবে না। .env আপডেট করুন।');
    const host = str(body.host || '', 'SMTP হোস্ট', { req: false, max: 120 });
    const port = str(body.port || '587', 'পোর্ট', { max: 6 });
    const userName = str(body.user || '', 'ইউজার', { req: false, max: 120 });
    const from = emailVal(body.from || userName || '', { req: false });
    const secure = body.secure ? '1' : '0';
    const set = async (k, v) => {
      if (await db.prepare('SELECT 1 FROM app_settings WHERE `key`=?').get(k)) await db.prepare('UPDATE app_settings SET value=? WHERE `key`=?').run(v, k);
      else await db.prepare('INSERT INTO app_settings(`key`,value) VALUES(?,?)').run(k, v);
    };
    await set('mail_host', host); await set('mail_port', port); await set('mail_user', userName); await set('mail_from', from); await set('mail_secure', secure);
    if (body.pass != null && String(body.pass) !== '') await set('mail_pass', String(body.pass).slice(0, 200));
    await audit(db, user, 'mail.config', 'app_settings', null, null, { host, port, user: userName, from, secure });
    return [200, { ok: true, configured: mail.isConfigured(await mail.cfgFromDb(db)) }];
  });
  add('POST', '/api/admin/mail/test', ADM, async ({ user, body }) => {
    const cfg = await mail.cfgFromDb(db);
    const to = emailVal(body.to || user.email || cfg.user || cfg.from, { req: true });
    try {
      await mail.smtpSend(cfg, {
        to,
        subject: 'ST BUSINESS LEDGER — টেস্ট মেইল',
        text: `এটি একটি টেস্ট ইমেইল।\nসময়: ${new Date().toLocaleString('bn-BD')}\nসব ঠিক আছে — OTP পাঠানো যাবে।`,
      });
      await audit(db, user, 'mail.test', 'app_settings', null, null, { to: mail.maskEmail(to) });
      return [200, { ok: true, to: mail.maskEmail(to) }];
    } catch (e) {
      if (e instanceof mail.MailError) throw new HttpError(422, e.message);
      throw new HttpError(422, 'ইমেইল পাঠানো যায়নি: ' + (e.message || 'unknown'));
    }
  });
  add('POST', '/api/otp/send', null, async ({ body, req }) => {
    const id = String(body.username || body.email || '').trim().slice(0, 120);
    const key = 'otp:' + id.toLowerCase(), now = Date.now();
    const ipKey = 'ip:otp:' + (req ? clientIp(req) : 'unknown');
    if ((await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(key, now - 15 * 60e3)).c >= 5
      || (await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(ipKey, now - 15 * 60e3)).c >= 20) {
      throw new HttpError(429, 'অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন');
    }
    const cfg = await mail.cfgFromDb(db);
    if (!mail.isConfigured(cfg)) throw new HttpError(503, 'ইমেইল OTP এখন চালু নেই। অ্যাডমিন SMTP সেট করুন, অথবা মালিক/অ্যাডমিনের কাছ থেকে রিসেট কোড নিন।');
    const u = await db.prepare('SELECT * FROM users WHERE active=1 AND (username=? OR (email<>\'\' AND lower(email)=?))').get(id, id.toLowerCase());
    if (!u || !u.email) {
      await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(key, 0, now);
      await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(ipKey, 0, now);
      throw new HttpError(400, 'ইউজারনেম/ইমেইল পাওয়া যায়নি অথবা অ্যাকাউন্টে ইমেইল সেট নেই। প্রোফাইলে ইমেইল যোগ করুন।');
    }
    const issued = await issueReset(null, u, { digits: true, minutes: 10 });
    try {
      await mail.smtpSend(cfg, {
        to: u.email,
        subject: 'ST BUSINESS LEDGER — OTP কোড',
        text: `আপনার পাসওয়ার্ড রিসেট OTP: ${issued.code}\n\nইউজারনেম: ${u.username}\nমেয়াদ: ${issued.expires_in_minutes} মিনিট\nএই কোড কাউকে দিবেন না।\n\n— ST BUSINESS LEDGER`,
      });
    } catch (e) {
      await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(key, 0, now);
      await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(ipKey, 0, now);
      if (e instanceof mail.MailError) throw new HttpError(422, e.message);
      throw new HttpError(422, 'OTP ইমেইল পাঠানো যায়নি');
    }
    await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(key, 1, now);
    await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(ipKey, 1, now);
    return [200, { ok: true, username: u.username, email: mail.maskEmail(u.email), expires_in_minutes: issued.expires_in_minutes }];
  });
  add('POST', '/api/customers/:id/reset-password', OWN, async ({ user, params }) => {
    const c = await ownCustomer(db, user.shop_id, params.id);
    const t = await db.prepare("SELECT * FROM users WHERE factory_owner_id=? AND shop_id=? AND role='customer'").get(c.id, user.shop_id); if (!t) throw new HttpError(404, 'এই কাস্টমারের লগইন নেই। আগে লগইন তৈরি করুন');
    const issued = await issueReset(user, t);
    let emailed = false;
    const mcfg = await mail.cfgFromDb(db);
    if (t.email && mail.isConfigured(mcfg)) {
      try {
        await mail.smtpSend(mcfg, { to: t.email, subject: 'ST BUSINESS LEDGER — রিসেট কোড', text: `রিসেট কোড: ${issued.code}\nইউজারনেম: ${issued.username}\nমেয়াদ: ${issued.expires_in_minutes} মিনিট` });
        emailed = true;
      } catch { /* still return code to owner */ }
    }
    return [200, { ...issued, emailed }];
  });
  add('POST', '/api/admin/shops/:id/reset-owner-password', ADM, async ({ user, params }) => {
    const t = await db.prepare("SELECT * FROM users WHERE shop_id=? AND role='shop_owner' ORDER BY id LIMIT 1").get(Number(params.id)); if (!t) throw nf();
    const issued = await issueReset(user, t);
    let emailed = false;
    const mcfg = await mail.cfgFromDb(db);
    if (t.email && mail.isConfigured(mcfg)) {
      try {
        await mail.smtpSend(mcfg, { to: t.email, subject: 'ST BUSINESS LEDGER — রিসেট কোড', text: `রিসেট কোড: ${issued.code}\nইউজারনেম: ${issued.username}\nমেয়াদ: ${issued.expires_in_minutes} মিনিট` });
        emailed = true;
      } catch { /* still return code */ }
    }
    return [200, { ...issued, emailed }];
  });
  add('POST', '/api/customers/:id/login', OWN, async ({ user, params, body }) => {
    const c = await ownCustomer(db, user.shop_id, params.id); const un = str(body.username, 'ইউজারনেম', { max: 40 }); checkPwNew(body.password);
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(un)) throw bad('ইউজারনেম ৩-৪০ অক্ষর (ইংরেজি/সংখ্যা)');
    if (await db.prepare('SELECT 1 FROM users WHERE factory_owner_id=? AND shop_id=?').get(c.id, user.shop_id)) throw new HttpError(409, 'এই কাস্টমারের লগইন আগেই আছে');
    if (await db.prepare('SELECT 1 FROM users WHERE username=?').get(un)) throw new HttpError(409, 'এই ইউজারনেম আগে থেকেই আছে');
    const id = Number((await db.prepare("INSERT INTO users(username,password_hash,role,shop_id,factory_owner_id) VALUES(?,?,'customer',?,?)").run(un, await hashPw(body.password), user.shop_id, c.id)).lastInsertRowid);
    await audit(db, user, 'customer.login_create', 'user', id, null, { username: un }); return [201, { id }];
  });
  add('POST', '/api/reset-password', null, async ({ body, req }) => {
    const id = String(body.username || body.email || '').trim().slice(0, 120);
    const codeRaw = String(body.code || '').trim();
    const code = /^\d{6}$/.test(codeRaw) ? codeRaw : codeRaw.toUpperCase().slice(0, 20);
    const key = 'reset:' + id.toLowerCase(), now = Date.now();
    const ipKey = 'ip:reset:' + (req ? clientIp(req) : 'unknown');
    if ((await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(key, now - 15 * 60e3)).c >= 5) throw new HttpError(429, 'অনেকবার ভুল কোড। ১৫ মিনিট পরে চেষ্টা করুন');
    if ((await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(ipKey, now - 15 * 60e3)).c >= 20) throw new HttpError(429, 'অনেকবার ভুল চেষ্টা। ১৫ মিনিট পরে চেষ্টা করুন');
    checkPwNew(body.new_password);
    const u = await db.prepare('SELECT id,shop_id,username FROM users WHERE active=1 AND (username=? OR (email<>\'\' AND lower(email)=?))').get(id, id.toLowerCase());
    const r = u && (await db.prepare('SELECT * FROM password_resets WHERE user_id=? AND used_at IS NULL AND expires_at>?').get(u.id, now));
    const a = Buffer.from(sha(code)), b = Buffer.from(r ? r.token_hash : sha('x'));
    const ok = !!r && a.length === b.length && crypto.timingSafeEqual(a, b);
    await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(key, ok ? 1 : 0, now); // unknown users are counted too: no user enumeration
    await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(ipKey, ok ? 1 : 0, now);
    if (!ok) throw new HttpError(400, 'কোড/OTP সঠিক নয় বা মেয়াদ শেষ');
    const newHash = await hashPw(body.new_password);
    return tx(db, async () => {
      await db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(newHash, u.id);
      await db.prepare('UPDATE password_resets SET used_at=? WHERE id=?').run(now, r.id); // single use
      await db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id); // force re-login everywhere
      await db.prepare('DELETE FROM login_attempts WHERE username=? AND ok=0').run(u.username);
      await audit(db, { id: u.id, shop_id: u.shop_id }, 'password.reset_done', 'user', u.id, null, null, null, u.shop_id); return [200, { ok: true }];
    });
  });
  add('POST', '/api/change-password', ['super_admin', 'shop_owner', 'customer'], async ({ user, body }) => {
    const key = 'chg:' + user.id, now = Date.now();
    if ((await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(key, now - 15 * 60e3)).c >= 5) throw new HttpError(429, 'অনেকবার ভুল পাসওয়ার্ড। ১৫ মিনিট পরে চেষ্টা করুন');
    checkPwNew(body.new_password);
    const ok = await checkPw(String(body.old_password || ''), user.password_hash);
    await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(key, ok ? 1 : 0, now);
    if (!ok) throw new HttpError(400, 'বর্তমান পাসওয়ার্ড ভুল');
    await db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await hashPw(body.new_password), user.id);
    await db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(user.id, user.token);
    await audit(db, user, 'password.change', 'user', user.id, null, null); return [200, { ok: true }];
  });

  // ---- shop-level data export (tenant-scoped backup the owner can download) and in-app notices ----
  add('GET', '/api/shop/export', OWN, async ({ user }) => {
    const s = user.shop_id, all = async (sql) => await db.prepare(sql).all(s);
    const data = { app: 'ST BUSINESS LEDGER', exported_at: new Date().toISOString(), shop: await db.prepare('SELECT id,shop_code,name,address,phone,status,created_at FROM shops WHERE id=?').get(s),
      factory_owners: await all('SELECT * FROM factory_owners WHERE shop_id=?'), work_types: await all('SELECT * FROM work_types WHERE shop_id=?'), work_memos: await all('SELECT * FROM work_memos WHERE shop_id=?'),
      work_memo_items: await all('SELECT * FROM work_memo_items WHERE shop_id=?'), payments: await all('SELECT * FROM payments WHERE shop_id=?'), account_adjustments: await all('SELECT * FROM account_adjustments WHERE shop_id=?'), audit_logs: await all('SELECT * FROM audit_logs WHERE shop_id=?') };
    await audit(db, user, 'shop.export', 'shop', s, null, null);
    return [200, JSON.stringify(data, null, 1), 'application/json; charset=utf-8', { 'Content-Disposition': `attachment; filename="shop-${data.shop.shop_code}-${todayStr()}.json"` }];
  });
  add('GET', '/api/notifications', OWN, async ({ user }) => {
    const n = [], l = await licInfo(user.shop_id);
    if (l.status === 'expired') n.push({ level: 'error', text: 'লাইসেন্সের মেয়াদ শেষ। এখন শুধু দেখা যাবে; নবায়ন করতে সেটিংস > লাইসেন্স।' });
    else if (l.type === 'yearly' && l.days_left != null && l.days_left <= 30) n.push({ level: 'warn', text: `লাইসেন্সের মেয়াদ আর ${l.days_left} দিন বাকি (${l.expires_at})।` });
    if (await db.prepare("SELECT 1 FROM license_payments WHERE shop_id=? AND status='pending'").get(user.shop_id)) n.push({ level: 'info', text: 'আপনার লাইসেন্স পেমেন্ট যাচাইয়ের অপেক্ষায় আছে।' });
    let due = 0;
    for (const c of await db.prepare('SELECT id FROM factory_owners WHERE shop_id=?').all(user.shop_id)) if ((await ledger(db, user.shop_id, c.id)).current > 0) due++;
    if (due) n.push({ level: 'info', text: `${due} জন কাস্টমারের বাকি আছে।` });
    const today = todayStr();
    const notices = await db.prepare(`SELECT title,body,level FROM notices WHERE active=1 AND audience IN('shop_owner','all')
      AND (expires_at IS NULL OR expires_at>=?) ORDER BY id DESC LIMIT 20`).all(today);
    for (const x of notices) n.push({ level: x.level, text: `${x.title}: ${x.body}`, broadcast: true });
    return [200, n];
  });

  return R;
}

// ---------- server ----------
function createServer(db, { backupDir = null, secureCookie = false, publicDir = path.join(__dirname, '..', 'public') } = {}) {
  const R = routes(db);
  const parseCookies = (h) => Object.fromEntries((h || '').split(';').map(s => s.trim().split('=')).filter(a => a[0]).map(([k, ...v]) => [k, v.join('=')]));
  const send = (res, status, data, type = 'application/json; charset=utf-8', extra = {}) => {
    const isApi = type.startsWith('application/json') || type.startsWith('text/csv') || type === 'application/pdf' || type === 'application/octet-stream';
    const csp = isApi
      ? "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
      : "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
    res.writeHead(status, {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Content-Security-Policy': csp,
      'Cache-Control': isApi ? 'no-store' : 'no-cache',
      ...(secureCookie ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
      ...extra,
    });
    res.end(type.startsWith('application/json') && typeof data !== 'string' ? JSON.stringify(data) : data);
  };
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

  // createServer stays synchronous (returns the server); startup maintenance runs in the background.
  const maintain = async () => { await expireLicenses(db); await purgeStale(db); };
  const ready = maintain().catch((e) => console.error(e));
  const timer = setInterval(async () => { try { await maintain(); } catch (e) { console.error(e); } }, 3600e3); timer.unref();
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'); const query = Object.fromEntries(url.searchParams);
      if (!url.pathname.startsWith('/api/')) { // static
        let p = path.normalize(path.join(publicDir, url.pathname === '/' ? 'index.html' : url.pathname)); if (!p.startsWith(publicDir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(publicDir, 'index.html');
        if (!fs.existsSync(p)) return send(res, 404, 'Not found', 'text/plain');
        return send(res, 200, fs.readFileSync(p), MIME[path.extname(p)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
      }
      let raw = ''; for await (const ch of req) { raw += ch; if (raw.length > 600000) throw new HttpError(413, 'অনুরোধ খুব বড়'); }
      let body = {}; if (raw) { try { body = JSON.parse(raw); } catch { throw bad('JSON সঠিক নয়'); } }
      const method = req.method;

      if (url.pathname === '/api/login' && method === 'POST') {
        const un = String(body.username || '').slice(0, 60); const now = Date.now();
        const ipKey = 'ip:login:' + clientIp(req);
        const fails = (await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(un, now - 15 * 60e3)).c;
        const ipFails = (await db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE username=? AND ok=0 AND at>?').get(ipKey, now - 15 * 60e3)).c;
        if (fails >= 5 || ipFails >= 30) throw new HttpError(429, 'অনেকবার ভুল চেষ্টা। ১৫ মিনিট পরে চেষ্টা করুন');
        const u = await db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(un);
        const ok = !!(u && await checkPw(String(body.password || ''), u.password_hash)); // generic message: no user enumeration
        await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(un, ok ? 1 : 0, now);
        await db.prepare('INSERT INTO login_attempts(username,ok,at) VALUES(?,?,?)').run(ipKey, ok ? 1 : 0, now);
        if (!ok) throw new HttpError(401, 'ইউজারনেম বা পাসওয়ার্ড ভুল');
        if (u.shop_id) { const s = await db.prepare('SELECT status FROM shops WHERE id=?').get(u.shop_id); if (s.status === 'pending') throw forbid('দোকানের অ্যাকাউন্ট এখনো অনুমোদিত হয়নি'); if (s.status === 'suspended') throw forbid('দোকানের অ্যাকাউন্ট স্থগিত। অ্যাডমিনের সাথে যোগাযোগ করুন'); }
        if (isLegacyHash(u.password_hash)) {
          try { await db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await hashPw(String(body.password || '')), u.id); } catch (e) { console.error('password rehash failed', e.message); }
        }
        const token = crypto.randomBytes(32).toString('hex'), csrf = crypto.randomBytes(16).toString('hex');
        const life = body.remember ? 30 * 864e5 : 12 * 3600e3;
        await db.prepare('INSERT INTO sessions(token,user_id,csrf,expires_at) VALUES(?,?,?,?)').run(token, u.id, csrf, now + life);
        return send(res, 200, { role: u.role, csrf }, undefined, { 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/${body.remember ? '; Max-Age=' + Math.floor(life / 1000) : ''}${secureCookie ? '; Secure' : ''}` });
      }
      if (url.pathname === '/api/logout' && method === 'POST') {
        const tok = parseCookies(req.headers.cookie).sid; if (tok) await db.prepare('DELETE FROM sessions WHERE token=?').run(tok);
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie ? '; Secure' : ''}` });
      }
      // route lookup
      let hit = null; for (const r of R) { if (r.method !== method) continue; const m = r.re.exec(url.pathname); if (m) { hit = { r, params: { ...m.groups } }; break; } }
      if (!hit) throw nf();
      let user = null;
      if (hit.r.roles) {
        const tok = parseCookies(req.headers.cookie).sid;
        const s = tok && (await db.prepare('SELECT s.token, s.csrf, s.expires_at, u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND u.active=1').get(tok));
        if (!s || s.expires_at < Date.now()) throw new HttpError(401, 'আবার লগইন করুন');
        if (method !== 'GET' && req.headers['x-csrf-token'] !== s.csrf) throw forbid('CSRF যাচাই ব্যর্থ');
        user = { ...s, csrf: s.csrf };
        if (!hit.r.roles.includes(user.role)) throw forbid();
        // Super admin can open any shop via x-shop-id / ?shop_id= and use all shop-owner APIs
        if (user.role === 'super_admin') {
          const sid = Number(req.headers['x-shop-id'] || query.shop_id || body.shop_id || 0);
          if (sid) {
            const shopRow = await db.prepare('SELECT id FROM shops WHERE id=?').get(sid); if (!shopRow) throw nf();
            user.shop_id = sid; user.acting_as_shop = true;
          }
        }
        const userGlobal = ['/api/me', '/api/profile', '/api/change-password', '/api/payment-methods'];
        if (user.role === 'super_admin' && hit.r.roles.includes('shop_owner') && !userGlobal.includes(url.pathname) && !user.shop_id) {
          throw bad('দোকান নির্বাচন করুন (x-shop-id)');
        }
        if (user.shop_id && user.role !== 'super_admin') { const st = (await db.prepare('SELECT status FROM shops WHERE id=?').get(user.shop_id)).status; if (st !== 'active') throw forbid('দোকানের অ্যাকাউন্ট সক্রিয় নয়'); } // checked on every request, not only at login
        if (user.shop_id && user.role !== 'super_admin') { // license: yearly licenses expire automatically; expired shops become read-only (data is never removed)
          await expireLicenses(db);
          const lic = await db.prepare('SELECT status FROM licenses WHERE shop_id=?').get(user.shop_id);
          if (lic && lic.status === 'expired' && method !== 'GET' && hit.r.re.source.indexOf('license-payments') < 0 && hit.r.re.source.indexOf('change-password') < 0 && hit.r.re.source.indexOf('profile') < 0) throw new HttpError(403, 'লাইসেন্সের মেয়াদ শেষ — এখন শুধু দেখা যাবে। নবায়ন করুন।');
        }
      }
      const [status, data, type, extra] = await hit.r.fn({ user, body, params: hit.params, query, backupDir, req });
      return send(res, status, data, type, extra);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e); return send(res, 500, { error: 'সার্ভারে সমস্যা হয়েছে' }); // no internals leaked
    }
  });
  server.ready = ready; // resolves when the initial expireLicenses/purgeStale pass finishes
  server.on('close', () => clearInterval(timer));
  return server;
}
module.exports = { createServer, hashPw, ledger, money, itemTotal };
