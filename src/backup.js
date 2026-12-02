'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const TABLES = [
  'shops', 'factory_owners', 'users', 'sessions', 'login_attempts', 'licenses', 'license_payments',
  'work_types', 'work_memos', 'work_memo_items', 'payments', 'account_adjustments', 'audit_logs',
  'password_resets', 'payment_methods', 'app_settings', 'notices',
];
const REQUIRED = ['shops', 'users', 'licenses', 'license_payments', 'factory_owners', 'work_types', 'work_memos', 'work_memo_items', 'payments', 'account_adjustments', 'audit_logs'];
const NAME_RE = /^stl-[0-9TZ-]+\.json$/;
class BackupError extends Error {}

function countOf(tables, name) {
  const rows = tables[name];
  return Array.isArray(rows) ? rows.length : 0;
}

function verifyBackupData(data) {
  if (!data || data.format !== 'st-ledger-mysql-json' || !data.tables || typeof data.tables !== 'object') {
    throw new BackupError('এটি বৈধ MySQL JSON ব্যাকআপ নয়');
  }
  const missing = REQUIRED.filter(t => !Array.isArray(data.tables[t]));
  if (missing.length) throw new BackupError('প্রয়োজনীয় টেবিল নেই: ' + missing.join(', '));
  return {
    ok: true,
    shops: countOf(data.tables, 'shops'),
    users: countOf(data.tables, 'users'),
    memos: countOf(data.tables, 'work_memos'),
    payments: countOf(data.tables, 'payments'),
  };
}

function verifyBackup(file) {
  if (!fs.existsSync(file)) throw new BackupError('ব্যাকআপ ফাইল পাওয়া যায়নি');
  if (!fs.statSync(file).isFile() || fs.statSync(file).size < 64) throw new BackupError('ফাইলটি খুব ছোট বা বৈধ ফাইল নয়');
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new BackupError('ব্যাকআপ JSON পড়া যায়নি'); }
  const info = verifyBackupData(data);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  return { ...info, size: fs.statSync(file).size, sha256 };
}

function listBackups(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(n => NAME_RE.test(n)).sort().reverse().map(n => ({
    name: n,
    size: fs.statSync(path.join(dir, n)).size,
    modified: fs.statSync(path.join(dir, n)).mtime.toISOString(),
  }));
}

async function dumpTables(db) {
  const tables = {};
  for (const t of TABLES) {
    tables[t] = await db.prepare(`SELECT * FROM \`${t}\``).all();
  }
  return {
    format: 'st-ledger-mysql-json',
    app: 'ST BUSINESS LEDGER',
    exported_at: new Date().toISOString(),
    tables,
  };
}

async function createBackup(db, dir, { keep = Number(process.env.BACKUP_KEEP || 30) } = {}) {
  if (!dir) throw new BackupError('ব্যাকআপ সম্ভব নয়');
  fs.mkdirSync(dir, { recursive: true });
  const name = 'stl-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  const final = path.join(dir, name);
  const tmp = final + '.partial';
  try {
    const data = await dumpTables(db);
    const info = verifyBackupData(data);
    fs.writeFileSync(tmp, JSON.stringify(data));
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(tmp)).digest('hex');
    fs.renameSync(tmp, final);
    for (const old of listBackups(dir).slice(keep)) fs.unlinkSync(path.join(dir, old.name));
    return { name, ...info, size: fs.statSync(final).size, sha256 };
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    if (e instanceof BackupError) throw e;
    throw new BackupError('ব্যাকআপ তৈরি ব্যর্থ: ' + e.message);
  }
}

async function restoreBackup(db, file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const info = verifyBackupData(raw);
  await db.exec('SET FOREIGN_KEY_CHECKS=0');
  try {
    for (const t of [...TABLES].reverse()) await db.exec(`DELETE FROM \`${t}\``);
    for (const t of TABLES) {
      const rows = raw.tables[t] || [];
      if (!rows.length) continue;
      // skip generated columns
      const skip = new Set(['pay_ref_key', 'opening_key']);
      const cols = Object.keys(rows[0]).filter(c => !skip.has(c));
      const placeholders = cols.map(() => '?').join(',');
      const sql = `INSERT INTO \`${t}\` (${cols.map(c => '`' + c + '`').join(',')}) VALUES (${placeholders})`;
      const st = db.prepare(sql);
      for (const row of rows) await st.run(...cols.map(c => row[c]));
    }
  } finally {
    await db.exec('SET FOREIGN_KEY_CHECKS=1');
  }
  return info;
}

function resolveBackup(dir, name) {
  if (!NAME_RE.test(String(name || ''))) throw new BackupError('ব্যাকআপের নাম সঠিক নয়');
  return path.join(dir, name);
}

module.exports = { verifyBackup, verifyBackupData, createBackup, restoreBackup, dumpTables, listBackups, resolveBackup, BackupError, NAME_RE, TABLES };
