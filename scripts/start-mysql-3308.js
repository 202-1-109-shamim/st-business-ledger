'use strict';
// Starts a project-local mysqld on port 3308 (datadir: data/mysql, config: data/my-stl.ini).
// Requires MySQL Server 8.0 installed. Safe to re-run if already listening.
require('../src/load-env').loadEnv();
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ini = path.join(root, 'data', 'my-stl.ini');
const datadir = path.join(root, 'data', 'mysql');
const mysqld = process.env.MYSQLD || 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe';
const basedir = process.env.MYSQL_BASEDIR || 'C:\\Program Files\\MySQL\\MySQL Server 8.0';
const port = Number(process.env.MYSQL_PORT || 3308);

function listening() {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); resolve(true); });
    s.on('error', () => resolve(false));
  });
}

(async () => {
  if (await listening()) {
    console.log(`MySQL already listening on ${port}`);
    return;
  }
  if (!fs.existsSync(mysqld)) {
    console.error('mysqld not found:', mysqld);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(ini), { recursive: true });
  if (!fs.existsSync(datadir) || !fs.existsSync(path.join(datadir, 'mysql'))) {
    console.log('Initializing insecure datadir…');
    fs.mkdirSync(datadir, { recursive: true });
    const init = spawnSync(mysqld, [`--initialize-insecure`, `--datadir=${datadir}`, `--basedir=${basedir}`], { encoding: 'utf8' });
    if (init.status !== 0) {
      console.error(init.stderr || init.stdout);
      process.exit(init.status || 1);
    }
  }
  if (!fs.existsSync(ini)) {
    fs.writeFileSync(ini, `[mysqld]
basedir=${basedir.replace(/\\/g, '/')}
datadir=${datadir.replace(/\\/g, '/')}
port=${port}
bind-address=127.0.0.1
mysqlx=0
lc-messages-dir=${basedir.replace(/\\/g, '/')}/share
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
`);
  }
  console.log(`Starting mysqld on port ${port}…`);
  const child = spawn(mysqld, [`--defaults-file=${ini}`], { detached: true, stdio: 'ignore' });
  child.unref();
  for (let i = 0; i < 120; i++) { // InnoDB recovery can take ~60s on Windows
    await new Promise(r => setTimeout(r, 500));
    if (await listening()) {
      console.log(`MySQL ready on 127.0.0.1:${port} (root, empty password)`);
      return;
    }
  }
  console.error('MySQL did not start listening in time');
  process.exit(1);
})();
