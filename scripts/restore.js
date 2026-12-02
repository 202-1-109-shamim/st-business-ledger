'use strict';
// Usage: node scripts/restore.js data/backups/stl-....json
// Restores a MySQL JSON backup. Stop the server first.
const fs = require('node:fs'), path = require('node:path');
const { open } = require('../src/db');
const { verifyBackup, restoreBackup, createBackup, BackupError } = require('../src/backup');

const fail = (m, c = 1) => { console.error('RESTORE FAILED: ' + m); process.exit(c); };
const src = process.argv[2];
if (!src) fail('ব্যবহার: node scripts/restore.js <backup-json-file>', 2);

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const pidFile = path.join(dataDir, 'server.pid');
if (fs.existsSync(pidFile)) {
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  let alive = false;
  try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
  if (alive) fail(`সার্ভার চালু আছে (pid ${pid}). আগে সার্ভার বন্ধ করুন।`);
}

(async () => {
  let info;
  try { info = verifyBackup(path.resolve(src)); }
  catch (e) { fail(e instanceof BackupError ? e.message : String(e)); }
  console.log(`Backup OK: ${info.shops} shops, ${info.users} users, ${info.memos} memos, ${info.payments} payments, sha256 ${info.sha256.slice(0, 12)}…`);

  const db = await open();
  const safetyDir = path.join(dataDir, 'backups');
  try {
    const safety = await createBackup(db, safetyDir);
    console.log('Safety backup saved:', safety.name);
  } catch (e) {
    fail('বর্তমান ডাটাবেসের সেফটি কপি নেওয়া যায়নি, তাই রিস্টোর বাতিল: ' + e.message);
  }
  await restoreBackup(db, path.resolve(src));
  const n = (await db.prepare('SELECT COUNT(*) c FROM users').get()).c;
  await db.close();
  console.log(`Restore complete. ${n} users in restored database.`);
})().catch((e) => fail(e.message || String(e)));
