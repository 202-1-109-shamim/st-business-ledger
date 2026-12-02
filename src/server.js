'use strict';
require('./load-env').loadEnv();
const path = require('node:path'), fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { open, mysqlCfg } = require('./db');
const { createServer } = require('./app');
const backup = require('./backup');
const {
  isCloudPaaS,
  isProduction,
  listenHost: resolveListenHost,
  useSecureCookies,
  shouldEnsureAdminsOnStart,
} = require('./platform');

const isProd = isProduction();
if (isProd) {
  const cfg = mysqlCfg();
  if (!cfg.password) {
    console.error('Production requires MYSQL_PASSWORD (empty MySQL password refused).');
    process.exit(1);
  }
  if (!cfg.host || cfg.host === 'localhost' || cfg.host === '127.0.0.1') {
    if (isCloudPaaS()) {
      console.error('On Render/cloud set MYSQL_HOST to your managed MySQL hostname (not 127.0.0.1).');
      process.exit(1);
    }
  }
}

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
fs.mkdirSync(dataDir, { recursive: true });

// PID lock is for single-box Windows/local; skip on PaaS (ephemeral FS / rolling deploys)
if (!isCloudPaaS()) {
  const pidFile = path.join(dataDir, 'server.pid');
  if (fs.existsSync(pidFile)) {
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
    if (alive && pid !== process.pid) {
      console.error(`Another server (pid ${pid}) is already running`);
      process.exit(1);
    }
  }
  fs.writeFileSync(pidFile, String(process.pid));
  const cleanup = () => { try { fs.unlinkSync(pidFile); } catch { /* ignore */ } };
  process.on('exit', cleanup);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => process.exit(0));
}

const backupDir = path.join(dataDir, 'backups');
const port = Number(process.env.PORT || 3000);
const listenHost = resolveListenHost();
const secureCookie = useSecureCookies();

(async () => {
  if (shouldEnsureAdminsOnStart()) {
    console.log('Ensuring fixed super admins…');
    const r = spawnSync(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'scripts', 'ensure-admins.js')], {
      env: process.env,
      encoding: 'utf8',
    });
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    if (r.status !== 0) {
      console.error('ensure-admins failed — set ADMIN1_* / ADMIN2_* correctly');
      process.exit(r.status || 1);
    }
  }

  const db = await open();
  const server = createServer(db, { backupDir, secureCookie });
  if (server.ready) await server.ready;
  server.listen(port, listenHost, () => {
    const cloud = isCloudPaaS() ? ' [cloud]' : '';
    console.log(`ST BUSINESS LEDGER listening ${listenHost}:${port} → MySQL ${process.env.MYSQL_HOST || '127.0.0.1'}:${process.env.MYSQL_PORT || 3308}/${process.env.MYSQL_DATABASE || 'st_ledger'}${isProd ? ' [production]' : ''}${cloud}${secureCookie ? ' [secure-cookie]' : ''}`);
  });
  const hours = Number(process.env.BACKUP_INTERVAL_HOURS ?? 24);
  if (hours > 0) {
    const run = async () => {
      try {
        const b = await backup.createBackup(db, backupDir);
        console.log('Scheduled backup OK:', b.name);
      } catch (e) {
        console.error('Scheduled backup FAILED:', e.message);
      }
    };
    setTimeout(run, 60e3).unref();
    setInterval(run, hours * 3600e3).unref();
  }
})().catch((e) => {
  console.error('Failed to start:', e.message || e);
  process.exit(1);
});
