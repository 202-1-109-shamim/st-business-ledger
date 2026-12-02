// Dev-only browser test (needs puppeteer-core + Chrome/Chromium). Starts its own server on a temp database.
// Usage: PUPP=<path to puppeteer-core> CHROME=<chrome binary> node scripts/e2e.js     Screenshots -> $OUT (default /tmp/shots)
const { spawn, spawnSync } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const puppeteer = require(process.env.PUPP || '/home/claude/.npm-global/lib/node_modules/@mermaid-js/mermaid-cli/node_modules/puppeteer-core');
const OUT = process.env.OUT || '/tmp/shots', PORT = process.env.PORT || 3222, BASE = `http://localhost:${PORT}`; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-e2e-')), env = { ...process.env, MYSQL_DATABASE: 'st_ledger_e2e', PORT, ADMIN_USER: 'admin', ADMIN_PASSWORD: 'SuperSecret123', BACKUP_INTERVAL_HOURS: '0' };
const root = path.join(__dirname, '..'); spawnSync('node', ['--no-warnings', 'scripts/create-admin.js'], { cwd: root, env });
const srv = spawn('node', ['--no-warnings', 'src/server.js'], { cwd: root, env, stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms)); const results = { checks: [], errors: [], overflow: [], audit: {} };
const check = (name, ok, extra) => { results.checks.push({ name, ok: !!ok, extra }); if (!ok) console.error('CHECK FAILED:', name, extra ?? ''); };
(async () => {
  for (let i = 0; i < 40; i++) { try { await fetch(BASE); break; } catch { await sleep(150); } }
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--no-sandbox'], headless: true });
  global.__b = b; const p = await b.newPage(); const dl = path.join(tmp, 'dl'); fs.mkdirSync(dl); const cdp = await p.createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  const reload = async () => { await p.goto(BASE); await sleep(700); }; // changing isMobile reloads the page
const mobile = async () => { await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await reload(); }, desktop = async () => { await p.setViewport({ width: 1280, height: 800 }); await reload(); };
  p.on('pageerror', e => results.errors.push(e.message)); p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/401 \(Unauthorized\)|40[39] \(/.test(t)) results.errors.push(t); });
  const shot = async (n) => { await sleep(450); await p.screenshot({ path: `${OUT}/${n}.png` }); const o = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); if (o) results.overflow.push(n); };
  const type = (sel, t) => p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, t);
  const click = (sel) => p.$eval(sel, e => e.click());
  const clickText = (txt) => p.evaluate((t) => { const e = [...document.querySelectorAll('button,.rowcard,a')].find(x => x.textContent.includes(t)); if (!e) throw new Error('no button: ' + t); e.click(); }, txt);
  const view = async (v, a) => { await p.evaluate((v, a) => go(v, a), v, a); await sleep(500); };
  let dn = 0; const download = async (name, fn) => { const d = path.join(dl, 'd' + (++dn)); fs.mkdirSync(d); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: d }); await fn(); for (let i = 0; i < 80; i++) { await sleep(250); const n = fs.readdirSync(d).filter(f => !f.endsWith('.crdownload')); if (n.length) return path.join(d, n[0]); } return null; };
  const isPdf = (f) => f && fs.readFileSync(f).subarray(0, 4).toString() === '%PDF';
  const U = 'shop' + (Date.now() % 100000);

  await mobile(); await shot('01_splash'); await clickText('শুরু করুন'); await sleep(300); await shot('02_login');
  await clickText('নতুন অ্যাকাউন্ট খুলুন'); await sleep(300); await type('#sn', 'ST Shoes & Leather Works'); await type('#ph', '01712345678'); await type('#ad', 'সিলেট বাজার, ঢাকা'); await type('#un', U); await type('#pw', 'password123'); await shot('03_register');
  await click('#b'); await sleep(700); check('register shows pending message', await p.evaluate(() => /অনুমোদন/.test(document.body.innerText)));
  await view('login'); check('pending shop cannot log in', await (async () => { await type('#u', U); await type('#p', 'password123'); await click('#b'); await sleep(600); return p.evaluate(() => /অনুমোদিত হয়নি/.test(document.body.innerText)); })());
  await type('#u', 'admin'); await type('#p', 'SuperSecret123'); await click('#b'); await sleep(800); await shot('13a_admin_mobile'); await view('adminshops'); await shot('13b_admin_shops');
  await clickText('অনুমোদন'); await sleep(700); check('admin approves shop via button', await p.evaluate(() => /স্থগিত/.test(document.body.innerText)));
  await view('adminbk'); await click('#b'); await sleep(2300); check('admin backup via button', await p.evaluate(() => /ব্যাকআপ তৈরি ও যাচাই সম্পন্ন/.test(document.body.innerText) || /stl-/.test(document.body.innerText)));
  await click('button.sm.mint'); await sleep(700); check('admin verify backup button', await p.evaluate(() => /ঠিক আছে/.test(document.body.innerText)));
  await view('adminlogs'); await shot('13c_admin_logs'); await view('adminlic'); await view('setpass'); await p.evaluate(() => logout()); await sleep(400);

  await view('ownerlogin'); await shot('12_owner_login'); await type('#u', U); await type('#p', 'password123'); await click('#b'); await sleep(900);
  await p.evaluate(async () => { // development seed data through the real API (clearly dev data; DB is a throwaway temp file)
    const w = await G('/api/work-types'); const rate = { 'স্ক্রিন মারা': 200, 'রং মারা': 300, 'ডাইস মারা': 250, 'সেলাই': 150 };
    for (const x of w) await U('/api/work-types/' + x.id, { default_rate: String(rate[x.name] ?? 100) });
    const names = [['Rahim Shoes', 'রহিম উদ্দিন', '01711111111', 'মিরপুর, ঢাকা', '1000'], ['Karim Leather', 'করিম মিয়া', '01722222222', 'ঢাকা', ''], ['Salam Footwear', 'মোঃ সালাউদ্দিন', '01733333333', 'ঢাকা', '500']];
    const ids = []; for (const [f, o, m, a, ob] of names) ids.push((await P('/api/customers', { factory_name: f, owner_name: o, mobile: m, address: a, opening_balance: ob, username: ob === '1000' ? 'rahimdev' : '', password: ob === '1000' ? 'rahimpass1' : '' })).id);
    const t = (await G('/api/work-types')); const id = n => t.find(x => x.name === n).id;
    await P('/api/memos', { customer_id: ids[0], memo_date: '2026-06-01', items: [{ work_type_id: id('স্ক্রিন মারা'), quantity: '10' }, { work_type_id: id('রং মারা'), quantity: '5' }] });
    await P('/api/memos', { customer_id: ids[1], memo_date: '2026-06-05', items: [{ work_type_id: id('ডাইস মারা'), quantity: '8' }] });
    await P('/api/payments', { customer_id: ids[0], amount: '2000', payment_date: '2026-06-10', method: 'cash', idempotency_key: crypto.randomUUID() });
    await P('/api/payments', { customer_id: ids[0], amount: '1500', payment_date: '2026-06-09', method: 'cash', idempotency_key: crypto.randomUUID() });
  });
  await view('home'); await shot('04_home'); await view('customers'); await shot('05_customers'); await clickText('রহিম উদ্দিন'); await sleep(600); await shot('06_customer_details');
  await view('newmemo', 1); await p.evaluate(() => { document.querySelector('#items input').focus(); }); await p.type('#items input', '10'); await sleep(200); await shot('07_new_memo_a');
  const tot = await p.$eval('#tot', e => e.textContent); check('memo form live total (10 x 200 = 2,000)', tot.includes('২,০০০'), tot);
  await click('#add'); await sleep(200); await p.evaluate(() => { const i = document.querySelectorAll('#items input'); i[2].focus(); }); await p.keyboard.type('5'); await p.evaluate(() => items_(1, 'w', 2)); await sleep(200);
  await click('#b'); await sleep(900); check('memo created via UI', await p.evaluate(() => /M-0003/.test(document.body.innerText)), await p.evaluate(() => document.body.innerText.slice(0, 200))); await shot('08_invoice');
  const f1 = await download('memo pdf', () => clickText('PDF ডাউনলোড')); check('memo PDF button downloads a real PDF', isPdf(f1), f1);
  await view('payment', 1); await shot('09_payment'); await type('#a', '500'); await type('#rf', 'TX-DEV-1'); await click('#b'); await sleep(1700); check('payment via UI then ledger shown', await p.evaluate(() => /হিসাব বিবরণী/.test(document.body.innerText))); await shot('10_ledger');
  await clickText('সম্পূর্ণ বিবরণ'); await sleep(300); await shot('10b_ledger_full'); const f2 = await download('stmt', () => clickText('PDF ডাউনলোড')); check('statement PDF button downloads a real PDF', isPdf(f2), f2);
  await view('reports'); await sleep(700); await shot('11_reports'); const f3 = await download('rep', () => click('#rp')); check('report PDF button', isPdf(f3)); const f4 = await download('csv', () => click('#rc')); check('report CSV button', f4 && fs.readFileSync(f4, 'utf8').startsWith('\uFEFF'));
  await view('settings'); await shot('14_settings'); for (const v of ['setshop', 'setrates', 'setpass', 'setnotif', 'setbackup', 'setlicense', 'setabout']) { await view(v); await shot('14_' + v); }
  await view('setbackup'); const f6 = await download('shop export', () => click('#b')); check('shop data export button', f6 && JSON.parse(fs.readFileSync(f6, 'utf8')).factory_owners.length === 3);
  await view('more'); await shot('15_menu'); await view('memos'); await shot('16_memos'); await view('adjust', 1); await view('custpay', 1); await shot('17_custpay');
  await view('customer', 1); await clickText('রিসেট কোড'); await sleep(600); const code = await p.evaluate(() => document.querySelector('#code b + div, #code div[style*=letter]')?.textContent); check('owner issues customer reset code', /^[A-Z2-9]{10}$/.test(code || ''), code);
  await p.evaluate(() => logout()); await sleep(400); await view('forgot'); await shot('18_forgot'); await type('#u', 'rahimdev'); await type('#c', code); await type('#p', 'brandnewpass1'); await click('#b'); await sleep(900); check('customer resets password with code (UI)', await p.evaluate(() => /বদলানো হয়েছে/.test(document.body.innerText)));
  await sleep(1700); await type('#u', 'rahimdev'); await type('#p', 'brandnewpass1'); await click('#b'); await sleep(900); await shot('19_customer_dashboard'); check('customer logs in with new password', await p.evaluate(() => /আমার হিসাব/.test(document.body.innerText)));
  const f7 = await download('my stmt', () => click('#pdf')); check('customer PDF statement button', isPdf(f7)); for (const v of ['mymemos', 'mypay', 'more']) await view(v); await view('mymemos'); await p.evaluate(() => document.querySelector('tr[onclick]').click()); await sleep(600); check('customer sees memo but no edit/void buttons', await p.evaluate(() => !/সংশোধন|বাতিল করুন/.test(document.body.innerText)));
  await p.evaluate(() => logout()); await sleep(400);
  // ---- desktop sizes ----
  await desktop(); await view('login'); await type('#u', 'admin'); await type('#p', 'SuperSecret123'); await click('#b'); await sleep(900); await shot('d1_admin_desktop'); await view('adminshops'); await shot('d2_admin_shops_desktop'); await p.evaluate(() => logout()); await sleep(400);
  await view('login'); await type('#u', U); await type('#p', 'password123'); await click('#b'); await sleep(900); await shot('d3_home_desktop'); await view('reports'); await sleep(600); await shot('d4_reports_desktop'); await view('newmemo'); await shot('d5_memo_desktop');
  // ---- static button audit: every go('x') / function target in onclick attributes must exist ----
  await mobile(); const names = await p.evaluate(() => Object.keys(V)); let bad = [], total = 0;
  const ownerViews = ['home', 'customers', 'newcust', 'customer', 'custpay', 'newmemo', 'memos', 'payment', 'statement', 'adjust', 'reports', 'settings', 'setshop', 'setrates', 'setpass', 'setnotif', 'setbackup', 'setlicense', 'setabout', 'more', 'memo'];
  for (const v of ownerViews) { await view(v, (['customer', 'custpay', 'statement', 'adjust', 'newmemo', 'payment'].includes(v) ? 1 : v === 'memo' ? 1 : undefined)); const r = await p.evaluate((names) => { const out = []; let n = 0; document.querySelectorAll('[onclick]').forEach(e => { n++; const s = e.getAttribute('onclick'); for (const m of s.matchAll(/go\('(\w+)'/g)) if (!names.includes(m[1])) out.push(s); for (const m of s.matchAll(/\b(\w+)\(/g)) if (!['go', 'this', 'const', 'if', 'document', 'window', 'return', 'querySelector', 'toString'].includes(m[1]) && typeof window[m[1]] !== 'function' && !/^(i|e)$/.test(m[1])) out.push(s); }); document.querySelectorAll('button').forEach(b => { if (!b.onclick && !b.getAttribute('onclick') && !b.id && !b.closest('header') ) out.push('button without handler: ' + b.textContent.trim()); }); return { out, n }; }, names); bad.push(...r.out.map(x => v + ': ' + x)); total += r.n; }
  results.audit = { screensChecked: ownerViews.length, onclickHandlersChecked: total, broken: bad }; check('no broken/dead buttons found by audit', bad.length === 0, bad.slice(0, 5));
  check('no horizontal overflow on any screenshot', results.overflow.length === 0, results.overflow); check('no unexpected console/page errors', results.errors.length === 0, results.errors.slice(0, 5));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 1)); const failed = results.checks.filter(c => !c.ok);
  console.log(`E2E: ${results.checks.length - failed.length}/${results.checks.length} checks passed; screenshots in ${OUT}; handlers audited: ${total}`); await b.close(); srv.kill(); process.exit(failed.length ? 1 : 0);
})().catch(async e => { try { const pg = (await (global.__b || { pages: async () => [] }).pages())[0]; if (pg) { await pg.screenshot({ path: OUT + '/crash.png' }); console.error('PAGE TEXT:', (await pg.evaluate(() => document.body.innerText)).slice(0, 300)); } } catch {} console.error('ERRORS:', JSON.stringify(results.errors.slice(0,5))); console.error('E2E CRASH', e); srv.kill(); process.exit(2); });
