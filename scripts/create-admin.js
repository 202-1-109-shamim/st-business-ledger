'use strict';
// Prefer: npm run ensure-admins (exactly two fixed super_admins from ADMIN1_*/ADMIN2_*).
// Legacy: ADMIN_USER=... ADMIN_PASSWORD=... node scripts/create-admin.js
require('../src/load-env').loadEnv();
const { open } = require('../src/db');
const { hashPw } = require('../src/app');

(async () => {
  const u = process.env.ADMIN_USER || process.env.ADMIN1_USER;
  const p = process.env.ADMIN_PASSWORD || process.env.ADMIN1_PASSWORD;
  if (!u || !p || p.length < 10) {
    console.error('Prefer: npm run ensure-admins');
    console.error('Or set ADMIN_USER and ADMIN_PASSWORD (10+ chars).');
    process.exit(1);
  }
  const db = await open();
  try {
    const n = Number((await db.prepare("SELECT COUNT(*) c FROM users WHERE role='super_admin' AND active=1").get()).c);
    if (n >= 2) {
      console.error('Already 2 active super_admins. Use npm run ensure-admins to update them.');
      process.exit(1);
    }
    if (await db.prepare('SELECT 1 FROM users WHERE username=?').get(u)) {
      console.error('User already exists:', u);
      process.exit(1);
    }
    await db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'super_admin')").run(u, await hashPw(p));
    console.log('Super admin created:', u);
    console.log('Tip: set ADMIN1_* / ADMIN2_* and run npm run ensure-admins for the fixed pair.');
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
