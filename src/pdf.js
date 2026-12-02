'use strict';
// Server-side PDF: HTML -> headless Chrome/Chromium print-to-pdf (needed for correct Bangla shaping).
const { execFile } = require('node:child_process'); const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const LOGO = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, '..', 'public', 'logo.svg')).toString('base64');
const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tk = m => '৳ ' + bn((m / 100).toLocaleString('en-US', { minimumFractionDigits: m % 100 ? 2 : 0, maximumFractionDigits: 2 }));
const dz = q => bn(q / 100);
const dt = d => bn(String(d).slice(0, 10).split('-').reverse().join('-'));
const LOGO_OK = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const logoOf = s => (s && LOGO_OK.test(s) ? s : LOGO);

const CSS = `@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:'Noto Sans Bengali','Hind Siliguri','Siyam Rupali','Kalpurush','FreeSans',sans-serif;color:#16302a;font-size:12.5px;margin:0}
.head{display:flex;align-items:center;gap:14px;border-bottom:3px solid #0b5d3b;padding-bottom:10px}.head img.lg{width:64px;height:64px;border-radius:12px;object-fit:contain}.head h1{margin:0;font-size:22px;color:#0b5d3b}.sub{font-weight:700;margin-top:3px}
.brand{margin-left:auto;text-align:right;font-size:10.5px;color:#667a72}.brand img{width:26px;height:26px;vertical-align:middle;border-radius:6px}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin:12px 0}.meta b{color:#0b5d3b}
table{width:100%;border-collapse:collapse;margin-top:8px}th{background:#eaf6ee;color:#0b5d3b;text-align:left;padding:7px;border:1px solid #cfe0d5}td{padding:7px;border:1px solid #dbe6df}.n{text-align:right;white-space:nowrap}
tr.tot td,tr.tot th{font-weight:800;background:#f3faf5}.boxes{display:flex;gap:8px;margin:10px 0}.box{flex:1;border-radius:8px;padding:8px;text-align:center}.box b{display:block;font-size:15px}
.g{background:#dff3e6}.b{background:#dfe9fb}.r{background:#fde4df}.o{background:#fdebd9}.sign{display:flex;justify-content:space-between;margin-top:46px}.sign div{border-top:1px solid #16302a;padding-top:4px;width:40%;text-align:center}
.foot{margin-top:18px;font-size:10px;color:#667a72;text-align:center}.void{color:#d2452b;font-weight:800;border:2px solid #d2452b;display:inline-block;padding:2px 10px;border-radius:6px}h2{color:#0b5d3b;margin:16px 0 4px;font-size:15px}`;
const page = (title, body) => `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}<div class="foot">ST BUSINESS LEDGER • তৈরির তারিখ ${dt(new Date().toISOString())}</div></body></html>`;
const header = (shop, sub) => `<div class="head"><img class="lg" src="${logoOf(shop.logo)}"><div><h1>${esc(shop.name)}</h1><div>${esc(shop.address)}${shop.address && shop.phone ? ' • ' : ''}${shop.phone ? 'মোবাইল: ' + esc(bn(shop.phone)) : ''}</div><div class="sub">${esc(sub)}</div></div><div class="brand"><img src="${LOGO}"><br>ST BUSINESS LEDGER<br>Shop ID: ${esc(shop.shop_code || '')}</div></div>`;

function memoHtml(m) {
  const rows = m.items.map((i, k) => `<tr><td>${bn(k + 1)}</td><td>${esc(i.work_type_name)}</td><td class="n">${dz(i.qty_hundredths)}</td><td class="n">${tk(i.rate_minor)}</td><td class="n">${tk(i.total_minor)}</td></tr>`).join('');
  return page('মেমো ' + m.memo_no, header(m.shop, 'কাজের মেমো / ইনভয়েস') +
    `<div class="meta"><div><b>মেমো নং:</b> ${esc(m.memo_no)} ${m.status === 'void' ? '<span class="void">বাতিল</span>' : ''}</div><div><b>তারিখ:</b> ${dt(m.memo_date)}</div><div><b>কাস্টমার ID:</b> ${esc(m.customer_code)}</div><div><b>কারখানা:</b> ${esc(m.factory_name)}</div><div><b>মালিক:</b> ${esc(m.owner_name)}</div><div><b>মোবাইল:</b> ${esc(bn(m.mobile))}</div></div>` +
    `<table><tr><th>#</th><th>কাজের ধরন</th><th class="n">ডজন</th><th class="n">প্রতি ডজনের রেট</th><th class="n">মোট</th></tr>${rows}<tr class="tot"><td colspan="4" class="n">সর্বমোট</td><td class="n">${tk(m.total_minor)}</td></tr></table>` +
    (m.notes ? `<p><b>নোট:</b> ${esc(m.notes)}</p>` : '') + `<div class="sign"><div>গ্রহণকারীর স্বাক্ষর</div><div>দোকানের স্বাক্ষর</div></div>`);
}
function statementHtml({ shop, customer, summary: s, rows }) {
  const lbl = { opening: 'আগের বাকি', adjustment: 'সমন্বয়', memo: 'মেমো', payment: 'জমা' };
  return page('স্টেটমেন্ট ' + customer.customer_code, header(shop, 'কাস্টমার স্টেটমেন্ট / হিসাব বিবরণী') +
    `<div class="meta"><div><b>কাস্টমার ID:</b> ${esc(customer.customer_code)}</div><div><b>কারখানা:</b> ${esc(customer.factory_name)}</div><div><b>মালিক:</b> ${esc(customer.owner_name)}</div><div><b>মোবাইল:</b> ${esc(bn(customer.mobile || ''))}</div></div>` +
    `<div class="boxes"><div class="box o">আগের বাকি<b>${tk(s.opening)}</b></div><div class="box g">মোট কাজ<b>${tk(s.charges)}</b></div><div class="box b">মোট জমা<b>${tk(s.paid)}</b></div><div class="box r">বর্তমান বাকি<b>${tk(s.current)}</b></div></div>` +
    `<table><tr><th>তারিখ</th><th>বিবরণ</th><th class="n">কাজ/ডেবিট</th><th class="n">জমা/ক্রেডিট</th><th class="n">বাকি</th></tr>${rows.map(r => `<tr><td>${dt(r.date)}</td><td>${lbl[r.type]} ${esc(r.ref || '')}</td><td class="n">${r.debit ? tk(r.debit) : ''}</td><td class="n">${r.credit ? tk(r.credit) : ''}</td><td class="n">${tk(r.balance)}</td></tr>`).join('') || '<tr><td colspan="5">কোনো লেনদেন নেই</td></tr>'}<tr class="tot"><td colspan="4" class="n">বর্তমান বাকি</td><td class="n">${tk(s.current)}</td></tr></table>`);
}
function reportHtml({ shop, report: r }) {
  return page('রিপোর্ট', header(shop, `রিপোর্ট: ${dt(r.from)} থেকে ${dt(r.to)}`) +
    `<div class="boxes"><div class="box g">মোট কাজ<b>${tk(r.charges)}</b></div><div class="box b">মোট জমা<b>${tk(r.collections)}</b></div><div class="box o">আগের সময়: কাজ ${tk(r.previous.charges)}<br>জমা ${tk(r.previous.collections)}</div></div>` +
    `<h2>কাজের ধরনভিত্তিক</h2><table><tr><th>কাজ</th><th class="n">ডজন</th><th class="n">আয়</th></tr>${r.by_work_type.map(w => `<tr><td>${esc(w.name)}</td><td class="n">${dz(w.qty_hundredths)}</td><td class="n">${tk(w.income_minor)}</td></tr>`).join('') || '<tr><td colspan="3">কোনো কাজ নেই</td></tr>'}</table>` +
    `<h2>কাস্টমারভিত্তিক</h2><table><tr><th>ID</th><th>কারখানা</th><th class="n">কাজ</th><th class="n">জমা</th><th class="n">বর্তমান বাকি</th></tr>${r.by_customer.map(c => `<tr><td>${esc(c.customer_code)}</td><td>${esc(c.factory_name)}</td><td class="n">${tk(c.work_minor)}</td><td class="n">${tk(c.paid_minor)}</td><td class="n">${tk(c.outstanding_minor)}</td></tr>`).join('')}</table>`);
}

function findChrome() {
  const c = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].filter(Boolean);
  return c.find(p => fs.existsSync(p)) || null;
}
let running = 0; const waiting = [];
const acquire = () => new Promise(res => { const go = () => { running++; res(); }; running < 2 ? go() : waiting.push(go); });
const release = () => { running--; const n = waiting.shift(); n && n(); };
async function renderPdf(html) {
  const chrome = findChrome();
  if (!chrome) { const e = new Error('PDF তৈরির জন্য Google Chrome/Chromium প্রয়োজন কিন্তু পাওয়া যায়নি (CHROME_PATH সেট করুন)'); e.status = 503; throw e; }
  await acquire();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-pdf-'));
  try {
    const inp = path.join(dir, 'in.html'), out = path.join(dir, 'out.pdf'); fs.writeFileSync(inp, html);
    const args = ['--headless', '--disable-gpu', '--disable-dev-shm-usage', '--no-pdf-header-footer', '--user-data-dir=' + path.join(dir, 'profile'), '--print-to-pdf=' + out, 'file://' + inp];
    if (process.env.CHROME_SANDBOX !== '1') args.unshift('--no-sandbox'); // containers usually cannot use Chrome's sandbox; input is our own escaped HTML under a strict CSP
    await new Promise((res, rej) => execFile(chrome, args, { timeout: 30000 }, (err) => err && !fs.existsSync(out) ? rej(err) : res()));
    const buf = fs.readFileSync(out); if (buf.subarray(0, 4).toString() !== '%PDF') throw new Error('invalid pdf');
    return buf;
  } catch (e) { if (e.status) throw e; const x = new Error('PDF তৈরি করা যায়নি'); x.status = 500; x.cause = e; console.error('pdf error', e.message); throw x; }
  finally { release(); fs.rmSync(dir, { recursive: true, force: true }); }
}
module.exports = { renderPdf, memoHtml, statementHtml, reportHtml, findChrome, LOGO_OK };
