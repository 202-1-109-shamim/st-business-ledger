'use strict';
// Yearly licenses move active -> expired once expires_at (last valid day) is before today. Lifetime licenses are never touched.
// Expired shops keep all data and stay readable; only writes are blocked (see app.js) until a renewal payment is verified.
async function expireLicenses(db, today = new Date().toISOString().slice(0, 10)) {
  const rows = await db.prepare("SELECT shop_id,expires_at FROM licenses WHERE type='yearly' AND status='active' AND expires_at IS NOT NULL AND expires_at < ?").all(today);
  for (const r of rows) {
    await db.prepare("UPDATE licenses SET status='expired' WHERE shop_id=? AND status='active'").run(r.shop_id);
    await db.prepare("INSERT INTO audit_logs(shop_id,user_id,action,entity,old_value,new_value,reason) VALUES(?,NULL,'license.expire','license',?,?,?)")
      .run(r.shop_id, JSON.stringify({ status: 'active' }), JSON.stringify({ status: 'expired' }), 'expires_at ' + r.expires_at);
  }
  return rows.length;
}
// Housekeeping: drop expired sessions, old login attempts and stale reset codes (never touches accounting data).
async function purgeStale(db, now = Date.now()) {
  await db.prepare('DELETE FROM sessions WHERE expires_at<?').run(now);
  await db.prepare('DELETE FROM login_attempts WHERE at<?').run(now - 864e5);
  await db.prepare('DELETE FROM password_resets WHERE expires_at<?').run(now - 864e5);
}
module.exports = { expireLicenses, purgeStale };
