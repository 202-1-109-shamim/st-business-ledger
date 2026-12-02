'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const mysql = require('mysql2/promise');
// Money is stored as INTEGER paisa (taka x100): exact, no floating-point drift.
const txStore = new AsyncLocalStorage();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS shops(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  address VARCHAR(300) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  logo LONGTEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  is_demo TINYINT NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  CHECK (status IN ('pending','active','suspended'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS factory_owners(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  customer_code VARCHAR(40) NOT NULL,
  factory_name VARCHAR(200) NOT NULL,
  owner_name VARCHAR(200) NOT NULL,
  mobile VARCHAR(40) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  UNIQUE KEY uq_fo_code (shop_id, customer_code),
  CONSTRAINT fk_fo_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users(
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL,
  shop_id INT NULL,
  factory_owner_id INT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  display_name VARCHAR(120) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  bio VARCHAR(500) NOT NULL DEFAULT '',
  photo LONGTEXT,
  email VARCHAR(120) NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  CHECK (role IN ('super_admin','shop_owner','customer')),
  CHECK ((role='super_admin' AND shop_id IS NULL) OR (role='shop_owner' AND shop_id IS NOT NULL) OR (role='customer' AND shop_id IS NOT NULL AND factory_owner_id IS NOT NULL)),
  CONSTRAINT fk_users_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_users_fo FOREIGN KEY (factory_owner_id) REFERENCES factory_owners(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions(
  token VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  csrf VARCHAR(64) NOT NULL,
  expires_at BIGINT NOT NULL,
  CONSTRAINT fk_sess_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_attempts(
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(120) NOT NULL,
  ok TINYINT NOT NULL,
  at BIGINT NOT NULL,
  KEY ix_la (username, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS licenses(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL UNIQUE,
  type VARCHAR(20) NOT NULL DEFAULT 'lifetime',
  status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
  activated_at VARCHAR(30) NULL,
  expires_at VARCHAR(30) NULL,
  CHECK (type IN ('lifetime','yearly')),
  CHECK (status IN ('unpaid','active','expired')),
  CONSTRAINT fk_lic_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS license_payments(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  amount_minor INT NOT NULL,
  method VARCHAR(40) NOT NULL,
  reference VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  verified_by INT NULL,
  verified_at VARCHAR(30) NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  UNIQUE KEY uq_lic_ref (method, reference),
  CHECK (amount_minor > 0),
  CHECK (status IN ('pending','verified','rejected')),
  CONSTRAINT fk_lp_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_lp_user FOREIGN KEY (verified_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS work_types(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  default_rate_minor INT NOT NULL DEFAULT 0,
  active TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_wt (shop_id, name),
  CHECK (default_rate_minor >= 0),
  CONSTRAINT fk_wt_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS work_memos(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  factory_owner_id INT NOT NULL,
  memo_no VARCHAR(40) NOT NULL,
  memo_date CHAR(10) NOT NULL,
  notes VARCHAR(500) NOT NULL DEFAULT '',
  total_minor INT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  UNIQUE KEY uq_memo (shop_id, memo_no),
  KEY ix_memo_c (shop_id, factory_owner_id, memo_date),
  CHECK (total_minor >= 0),
  CHECK (status IN ('active','void')),
  CONSTRAINT fk_wm_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_wm_fo FOREIGN KEY (factory_owner_id) REFERENCES factory_owners(id),
  CONSTRAINT fk_wm_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS work_memo_items(
  id INT AUTO_INCREMENT PRIMARY KEY,
  memo_id INT NOT NULL,
  shop_id INT NOT NULL,
  work_type_id INT NOT NULL,
  work_type_name VARCHAR(80) NOT NULL,
  qty_hundredths INT NOT NULL,
  rate_minor INT NOT NULL,
  total_minor INT NOT NULL,
  CHECK (qty_hundredths > 0),
  CHECK (rate_minor >= 0),
  CONSTRAINT fk_wmi_memo FOREIGN KEY (memo_id) REFERENCES work_memos(id),
  CONSTRAINT fk_wmi_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_wmi_wt FOREIGN KEY (work_type_id) REFERENCES work_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  factory_owner_id INT NOT NULL,
  payment_date CHAR(10) NOT NULL,
  amount_minor INT NOT NULL,
  method VARCHAR(40) NOT NULL,
  reference VARCHAR(120) NOT NULL DEFAULT '',
  notes VARCHAR(300) NOT NULL DEFAULT '',
  idempotency_key VARCHAR(100) NOT NULL,
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  UNIQUE KEY uq_pay_idem (shop_id, idempotency_key),
  pay_ref_key VARCHAR(200) AS (IF(reference = '', NULL, CONCAT(shop_id, ':', method, ':', reference))) STORED,
  UNIQUE KEY uq_pay_ref (pay_ref_key),
  CHECK (amount_minor > 0),
  CONSTRAINT fk_pay_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_pay_fo FOREIGN KEY (factory_owner_id) REFERENCES factory_owners(id),
  CONSTRAINT fk_pay_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS account_adjustments(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NOT NULL,
  factory_owner_id INT NOT NULL,
  kind VARCHAR(20) NOT NULL,
  amount_minor INT NOT NULL,
  reason VARCHAR(300) NOT NULL,
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  opening_key VARCHAR(80) AS (IF(kind = 'opening', CONCAT(shop_id, ':', factory_owner_id), NULL)) STORED,
  UNIQUE KEY uq_opening (opening_key),
  CHECK (kind IN ('opening','adjustment')),
  CONSTRAINT fk_adj_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_adj_fo FOREIGN KEY (factory_owner_id) REFERENCES factory_owners(id),
  CONSTRAINT fk_adj_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs(
  id INT AUTO_INCREMENT PRIMARY KEY,
  shop_id INT NULL,
  user_id INT NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(80) NULL,
  entity_id INT NULL,
  old_value MEDIUMTEXT NULL,
  new_value MEDIUMTEXT NULL,
  reason VARCHAR(300) NULL,
  at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS password_resets(
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expires_at BIGINT NOT NULL,
  used_at BIGINT NULL,
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  KEY ix_pr_user (user_id),
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_pr_by FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payment_methods(
  id INT AUTO_INCREMENT PRIMARY KEY,
  method VARCHAR(20) NOT NULL,
  label VARCHAR(80) NOT NULL DEFAULT '',
  account_name VARCHAR(120) NOT NULL DEFAULT '',
  account_number VARCHAR(80) NOT NULL DEFAULT '',
  details VARCHAR(120) NOT NULL DEFAULT '',
  instructions VARCHAR(300) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  active TINYINT NOT NULL DEFAULT 1,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  CHECK (method IN ('bkash','nagad','rocket','upay','bank','cash'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_settings(
  \`key\` VARCHAR(80) PRIMARY KEY,
  value TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notices(
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(1000) NOT NULL,
  level VARCHAR(20) NOT NULL DEFAULT 'info',
  audience VARCHAR(20) NOT NULL DEFAULT 'shop_owner',
  active TINYINT NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
  expires_at CHAR(10) NULL,
  CHECK (level IN ('info','warn','error')),
  CHECK (audience IN ('shop_owner','all')),
  CONSTRAINT fk_notice_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

function mysqlCfg(overrides = {}) {
  const { mysqlSslOption } = require('./platform');
  const ssl = mysqlSslOption();
  return {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3308),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'st_ledger',
    ...(ssl ? { ssl } : {}),
    ...overrides,
  };
}

class Statement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql.replace(/\bkey\b(?!\s*\()/gi, (m, offset, s) => {
      // leave bare key in app_settings contexts — callers should use `key`; normalize common forms
      return m;
    });
    // Quote reserved `key` column when used as WHERE key=? / INSERT (key,value)
    this.sql = sql
      .replace(/\bWHERE\s+key\s*=/gi, 'WHERE `key`=')
      .replace(/\bINSERT\s+INTO\s+app_settings\s*\(\s*key\s*,/gi, 'INSERT INTO app_settings(`key`,')
      .replace(/\bUPDATE\s+app_settings\s+SET\s+value\s*=\s*\?\s+WHERE\s+key\s*=/gi, 'UPDATE app_settings SET value=? WHERE `key`=');
  }
  _conn() { return txStore.getStore() || this.db.pool; }
  async get(...params) {
    const [rows] = await this._conn().execute(this.sql, params.map(normalizeParam));
    return rows[0];
  }
  async all(...params) {
    const [rows] = await this._conn().execute(this.sql, params.map(normalizeParam));
    return rows;
  }
  async run(...params) {
    const [r] = await this._conn().execute(this.sql, params.map(normalizeParam));
    return { lastInsertRowid: Number(r.insertId) || 0, changes: r.affectedRows || 0 };
  }
}

function normalizeParam(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

class Db {
  constructor(pool) {
    this.pool = pool;
  }
  prepare(sql) { return new Statement(this, sql); }
  async exec(sql) {
    const c = txStore.getStore() || this.pool;
    const parts = String(sql).split(/;\s*(?=\S)/).map(s => s.trim()).filter(Boolean);
    for (const part of parts) await c.query(part);
  }
  async close() {
    await this.pool.end();
  }
}

async function tableColumns(db, table) {
  const rows = await db.prepare(
    'SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?'
  ).all(table);
  return rows.map(r => r.name);
}

async function migrate(db) {
  const cols = await tableColumns(db, 'users');
  const add = async (name, ddl) => {
    if (!cols.includes(name)) await db.exec(`ALTER TABLE users ADD COLUMN ${ddl}`);
  };
  await add('display_name', "display_name VARCHAR(120) NOT NULL DEFAULT ''");
  await add('phone', "phone VARCHAR(40) NOT NULL DEFAULT ''");
  await add('bio', "bio VARCHAR(500) NOT NULL DEFAULT ''");
  await add('photo', 'photo LONGTEXT NULL');
  await add('email', "email VARCHAR(120) NOT NULL DEFAULT ''");
  // widen password_hash for Argon2id encoded strings
  try {
    const col = (await db.prepare(
      "SELECT CHARACTER_MAXIMUM_LENGTH AS n FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='password_hash'"
    ).get());
    if (col && Number(col.n) < 255) await db.exec('ALTER TABLE users MODIFY password_hash VARCHAR(255) NOT NULL');
  } catch { /* ignore */ }
  const shopCols = await tableColumns(db, 'shops');
  if (!shopCols.includes('is_demo')) await db.exec('ALTER TABLE shops ADD COLUMN is_demo TINYINT NOT NULL DEFAULT 0');

  const n = (await db.prepare('SELECT COUNT(*) c FROM payment_methods').get()).c;
  if (Number(n) === 0) {
    const ins = db.prepare('INSERT INTO payment_methods(method,label,account_name,account_number,details,instructions,sort_order,active) VALUES(?,?,?,?,?,?,?,?)');
    await ins.run('bkash', 'bKash', '', '', 'Personal', 'এই নম্বরে Send Money করুন, তারপর TrxID জমা দিন।', 1, 0);
    await ins.run('nagad', 'Nagad', '', '', 'Personal', 'এই নম্বরে Send Money করুন, তারপর TrxID জমা দিন।', 2, 0);
    await ins.run('bank', 'ব্যাংক ট্রান্সফার', '', '', '', 'ব্যাংকে জমা/ট্রান্সফার করে রেফারেন্স নম্বর জমা দিন।', 3, 0);
    await ins.run('cash', 'নগদ', '', '', '', 'সরাসরি অ্যাডমিনকে নগদ দিয়ে অ্যাকাউন্ট চালু করাতে পারেন।', 4, 1);
  }
  const get = async (k) => db.prepare('SELECT value FROM app_settings WHERE `key`=?').get(k);
  const set = async (k, v) => { if (!(await get(k))) await db.prepare('INSERT INTO app_settings(`key`,value) VALUES(?,?)').run(k, v); };
  await set('price_lifetime', '5000');
  await set('price_yearly', '1500');
}

async function open(databaseOverride) {
  const base = mysqlCfg();
  const database = databaseOverride || base.database;
  const connOpts = {
    host: base.host,
    port: base.port,
    user: base.user,
    password: base.password,
    ...(base.ssl ? { ssl: base.ssl } : {}),
  };
  const boot = await mysql.createConnection({
    ...connOpts,
    multipleStatements: true,
  });
  try {
    await boot.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await boot.end();
  }
  const pool = mysql.createPool({
    ...connOpts,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: false,
    dateStrings: true,
  });
  const db = new Db(pool);
  await db.exec(SCHEMA);
  await migrate(db);
  return db;
}

async function tx(db, fn) {
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await txStore.run(conn, fn);
    await conn.commit();
    return r;
  } catch (e) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw e;
  } finally {
    conn.release();
  }
}

function isDuplicate(err) {
  return err && (err.errno === 1062 || err.code === 'ER_DUP_ENTRY');
}

module.exports = { open, tx, SCHEMA, mysqlCfg, Db, isDuplicate };
