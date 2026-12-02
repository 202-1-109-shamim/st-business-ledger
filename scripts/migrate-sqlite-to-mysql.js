'use strict';
// One-shot: copy data/stl.sqlite → MySQL (localhost:3308 / st_ledger by default).
// Usage: node scripts/migrate-sqlite-to-mysql.js [path-to-sqlite]
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { open } = require('../src/db');
const { TABLES } = require('../src/backup');

const src = path.resolve(process.argv[2] || path.join(__dirname, '..', 'data', 'stl.sqlite'));
if (!fs.existsSync(src)) {
  console.error('SQLite file not found:', src);
  process.exit(1);
}

const SKIP_COLS = new Set(['pay_ref_key', 'opening_key']);

(async () => {
  const sqlite = new DatabaseSync(src, { readOnly: true });
  const mysql = await open();
  const existing = Number((await mysql.prepare('SELECT COUNT(*) c FROM users').get()).c);
  if (existing > 0 && process.env.FORCE !== '1') {
    console.error(`MySQL already has ${existing} users. Set FORCE=1 to wipe and re-import.`);
    await mysql.close();
    process.exit(1);
  }

  await mysql.exec('SET FOREIGN_KEY_CHECKS=0');
  try {
    for (const t of [...TABLES].reverse()) await mysql.exec(`DELETE FROM \`${t}\``);

    for (const t of TABLES) {
      let rows;
      try { rows = sqlite.prepare(`SELECT * FROM ${t}`).all(); }
      catch { console.log('skip missing sqlite table:', t); continue; }
      if (!rows.length) { console.log(t + ': 0'); continue; }
      const cols = Object.keys(rows[0]).filter(c => !SKIP_COLS.has(c));
      const sql = `INSERT INTO \`${t}\` (${cols.map(c => '`' + c + '`').join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
      const st = mysql.prepare(sql);
      for (const row of rows) await st.run(...cols.map(c => row[c]));
      console.log(`${t}: ${rows.length}`);
    }
  } finally {
    await mysql.exec('SET FOREIGN_KEY_CHECKS=1');
  }

  // Reset AUTO_INCREMENT to max(id)+1
  for (const t of TABLES) {
    try {
      const r = await mysql.prepare(`SELECT COALESCE(MAX(id),0) m FROM \`${t}\``).get();
      if (r && r.m != null) await mysql.exec(`ALTER TABLE \`${t}\` AUTO_INCREMENT=${Number(r.m) + 1}`);
    } catch { /* tables without id */ }
  }

  const users = Number((await mysql.prepare('SELECT COUNT(*) c FROM users').get()).c);
  const shops = Number((await mysql.prepare('SELECT COUNT(*) c FROM shops').get()).c);
  await mysql.close();
  sqlite.close();
  console.log(`Done. MySQL now has ${shops} shops, ${users} users.`);
})().catch((e) => {
  console.error('Migration failed:', e.message || e);
  process.exit(1);
});
