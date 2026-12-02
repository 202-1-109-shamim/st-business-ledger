'use strict';
require('../src/load-env').loadEnv();
const { open } = require('../src/db');
const { hashPw } = require('../src/app');

(async () => {
  const username = process.env.ADMIN_USER || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  const display_name = process.env.ADMIN_NAME || '';
  const phone = process.env.ADMIN_PHONE || '';
  const email = process.env.ADMIN_EMAIL || '';
  if (!password || password.length < 10) {
    console.error('Set ADMIN_PASSWORD (10+ chars) in .env');
    process.exit(1);
  }
  const db = await open();
  try {
    const hash = await hashPw(password);
    const u = await db.prepare('SELECT id FROM users WHERE username=?').get(username);
    if (!u) {
      await db.prepare(
        "INSERT INTO users(username,password_hash,role,display_name,phone,email) VALUES(?,?,?,?,?,?)"
      ).run(username, hash, 'super_admin', display_name, phone, email);
      console.log('Super admin created:', username);
    } else {
      await db.prepare(
        'UPDATE users SET password_hash=?, display_name=?, phone=?, email=? WHERE id=?'
      ).run(hash, display_name, phone, email, u.id);
      console.log('Super admin updated:', username);
    }
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
