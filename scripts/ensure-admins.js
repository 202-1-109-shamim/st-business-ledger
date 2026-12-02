'use strict';
/**
 * Upsert exactly two fixed super_admin accounts from .env (ADMIN1_*, ADMIN2_*).
 * Deactivates any other super_admin (e.g. legacy "admin").
 * Usage: npm run ensure-admins
 */
require('../src/load-env').loadEnv();
const { open } = require('../src/db');
const { hashPw } = require('../src/app');

function slot(n) {
  const user = process.env[`ADMIN${n}_USER`] || (n === 1 ? process.env.ADMIN_USER : '');
  const password = process.env[`ADMIN${n}_PASSWORD`] || (n === 1 ? process.env.ADMIN_PASSWORD : '');
  const display_name = process.env[`ADMIN${n}_NAME`] || (n === 1 ? process.env.ADMIN_NAME : '') || '';
  const phone = process.env[`ADMIN${n}_PHONE`] || (n === 1 ? process.env.ADMIN_PHONE : '') || '';
  const email = process.env[`ADMIN${n}_EMAIL`] || (n === 1 ? process.env.ADMIN_EMAIL : '') || '';
  return { user, password, display_name, phone, email };
}

(async () => {
  const a1 = slot(1), a2 = slot(2);
  if (!a1.user || !a1.password || a1.password.length < 10) {
    console.error('Set ADMIN1_USER and ADMIN1_PASSWORD (10+ chars) in .env');
    process.exit(1);
  }
  if (!a2.user || !a2.password || a2.password.length < 10) {
    console.error('Set ADMIN2_USER and ADMIN2_PASSWORD (10+ chars) in .env');
    process.exit(1);
  }
  if (a1.user.toLowerCase() === a2.user.toLowerCase()) {
    console.error('ADMIN1_USER and ADMIN2_USER must be different');
    process.exit(1);
  }

  const db = await open();
  try {
    const upsert = async (a) => {
      const hash = await hashPw(a.password);
      const existing = await db.prepare('SELECT id FROM users WHERE username=?').get(a.user);
      if (existing) {
        await db.prepare(
          "UPDATE users SET password_hash=?, role='super_admin', active=1, display_name=?, phone=?, email=?, shop_id=NULL, factory_owner_id=NULL WHERE id=?"
        ).run(hash, a.display_name, a.phone, a.email, existing.id);
        console.log('Updated super_admin:', a.user);
      } else {
        await db.prepare(
          "INSERT INTO users(username,password_hash,role,active,display_name,phone,email) VALUES(?,?,'super_admin',1,?,?,?)"
        ).run(a.user, hash, a.display_name, a.phone, a.email);
        console.log('Created super_admin:', a.user);
      }
    };
    await upsert(a1);
    await upsert(a2);

    const keep = [a1.user.toLowerCase(), a2.user.toLowerCase()];
    const others = await db.prepare("SELECT id, username FROM users WHERE role='super_admin'").all();
    for (const o of others) {
      if (keep.includes(String(o.username).toLowerCase())) continue;
      await db.prepare('UPDATE users SET active=0 WHERE id=?').run(o.id);
      await db.prepare('DELETE FROM sessions WHERE user_id=?').run(o.id);
      console.log('Deactivated legacy super_admin:', o.username);
    }
    console.log('Fixed super_admins:', a1.user, '+', a2.user);
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
