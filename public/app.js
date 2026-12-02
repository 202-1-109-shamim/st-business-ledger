'use strict';
const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const tk = m => '৳ ' + bn((m / 100).toLocaleString('en-US', { minimumFractionDigits: m % 100 ? 2 : 0, maximumFractionDigits: 2 }));
const dz = q => bn(q / 100);
const dd = d => bn(String(d).slice(0, 10).split('-').reverse().join('-'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const IC = { home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c3 0 5 1.8 5 5"/>',
  wallet: '<path d="M3 7h17a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 7l2-3h12v3M16 14h3"/>', more: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  shop: '<path d="M3 9l1.5-5h15L21 9M4 9v11h16V9"/><path d="M3 9c0 2 2 3 3 3s3-1 3-3c0 2 2 3 3 3s3-1 3-3c0 2 2 3 3 3s3-1 3-3M10 20v-6h4v6"/>', plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>', phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>', pin: '<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  factory: '<path d="M3 21V10l6 4V10l6 4V6h4v15z"/>', history: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2"/>', print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><path d="M7 14h10v7H7z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.6l6.8-4.2M8.6 13.4l6.8 4.2"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>', backup: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9z"/><path d="M12 11v6M9 14l3-3 3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/>', dash: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', check: '<path d="M5 12l5 5 9-10"/>', scale: '<path d="M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>' };
const ic = (n, s) => `<svg class="i" viewBox="0 0 24 24" ${s ? `style="width:${s}px;height:${s}px"` : ''}>${IC[n] || ''}</svg>`;
const COL = ['#2a63e8', '#d9381e', '#f27b21', '#8b4bd8', '#0b8a6a', '#c0397d', '#6a7d00'];
const avatar = (n, sz, photo) => {
  const s = sz ? `width:${sz}px;height:${sz}px;flex-basis:${sz}px;font-size:${(sz || 46) / 2.2}px` : '';
  if (photo) return `<div class="av av-pic" style="${s}"><img src="${esc(photo)}" alt=""></div>`;
  return `<div class="av" style="background:${COL[[...String(n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % COL.length]};${s}">${esc(String(n || '?').trim()[0] || '?')}</div>`;
};
const meName = () => S.me?.display_name || S.me?.username || '';
const meAv = (sz = 46) => avatar(meName(), sz, S.me?.photo);
const readPic = (input, max = 150000) => new Promise((resolve, reject) => {
  const f = input?.files?.[0]; if (!f) return resolve(null);
  if (f.size > max) return reject(new Error('ছবি ১৫০KB এর কম হতে হবে'));
  const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = () => reject(new Error('ছবি পড়া যায়নি')); fr.readAsDataURL(f);
});
let S = { me: null, csrf: '', view: 'splash', arg: null, actShop: null };
const roleOf = () => (S.me?.role === 'super_admin' && S.actShop ? 'shop_owner' : S.me?.role);
async function api(method, url, body) {
  const headers = { 'Content-Type': 'application/json', 'x-csrf-token': S.csrf };
  if (S.me?.role === 'super_admin' && S.actShop) headers['x-shop-id'] = String(S.actShop);
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || ''; const d = ct.includes('json') ? await r.json() : await r.text();
  if (r.status === 401 && S.me) { S.me = null; S.actShop = null; go('login'); }
  if (!r.ok) throw new Error(d.error || 'ত্রুটি হয়েছে'); return d;
}
async function enterShop(id) {
  S.actShop = Number(id);
  S.me = await G('/api/me'); S.csrf = S.me.csrf;
  if (!S.me.shop) throw new Error('দোকান খোলা যায়নি');
  go('home');
}
async function exitShop() {
  S.actShop = null;
  S.me = await G('/api/me'); S.csrf = S.me.csrf;
  go('admin');
}
const G = u => api('GET', u), P = (u, b) => api('POST', u, b || {}), U = (u, b) => api('PUT', u, b || {});
async function download(url, name) { // server-side files (PDF/CSV/JSON) via fetch so errors show as messages, not raw JSON pages
  try {
    const headers = {};
    if (S.me?.role === 'super_admin' && S.actShop) headers['x-shop-id'] = String(S.actShop);
    const r = await fetch(url, { headers }); if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'ডাউনলোড ব্যর্থ'); }
    const b = await r.blob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg('ডাউনলোড শুরু হয়েছে', 1);
  } catch (e) { msg(e.message); }
}
function go(v, a) { S.view = v; S.arg = a; render(); window.scrollTo(0, 0); }
function msg(t, ok, kind) { const e = document.createElement('div'); e.className = kind || (ok ? 'good' : 'err'); e.textContent = t; (document.querySelector('main') || app).prepend(e); setTimeout(() => e.remove(), 6000); }
const tryDo = async fn => { try { await fn(); } catch (e) { msg(e.message); } };
const NAVT = { shop_owner: [['home', 'home', 'খাতা'], ['memos', 'doc', 'মেমো'], ['customers', 'users', 'নাম'], ['payment', 'wallet', 'জমা'], ['reports', 'chart', 'রিপোর্ট']], customer: [['mine', 'home', 'খাতা'], ['mymemos', 'doc', 'মেমো'], ['mypay', 'wallet', 'জমা'], ['more', 'more', 'আরও']], super_admin: [['admin', 'dash', 'ড্যাশবোর্ড'], ['adminshops', 'shop', 'দোকান'], ['adminlic', 'card', 'লাইসেন্স'], ['adminlogs', 'shield', 'লগ'], ['more', 'more', 'আরও']] };
const SIDE = [['admin', 'dash', 'ড্যাশবোর্ড'], ['adminshops', 'shop', 'দোকান অ্যাকাউন্ট'], ['adminusers', 'users', 'ইউজার'], ['adminlic', 'wallet', 'পেমেন্ট যাচাই'], ['adminrev', 'chart', 'আয় রিপোর্ট'], ['adminpay', 'card', 'পেমেন্ট মেথড'], ['adminmail', 'send', 'ইমেইল / OTP'], ['adminnotice', 'bell', 'নোটিস'], ['adminlogs', 'shield', 'অডিট লগ'], ['adminbk', 'backup', 'ব্যাকআপ'], ['profile', 'user', 'প্রোফাইল']];
const ROLEBN = { super_admin: 'সুপার অ্যাডমিন', shop_owner: 'দোকান মালিক', customer: 'কাস্টমার' };
const PAYL = { cash: 'নগদ', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', upay: 'Upay', bank: 'ব্যাংক' };
const payOpts = (sel, list) => {
  const src = list?.length ? list : Object.keys(PAYL).map(k => ({ method: k, label: PAYL[k] }));
  return src.map(m => `<option value="${esc(m.method)}" ${sel === m.method ? 'selected' : ''}>${esc(m.label || PAYL[m.method] || m.method)}</option>`).join('');
};
const payCards = (methods) => !methods?.length ? '<div class="warn">অ্যাডমিন এখনো পেমেন্ট নম্বর সেট করেননি। সরাসরি অ্যাডমিনের সাথে যোগাযোগ করুন।</div>' : `<div class="pay-grid">${methods.map(m => `<div class="pay-card"><div class="pay-h"><b>${esc(m.label || PAYL[m.method] || m.method)}</b>${m.details ? `<span class="badge fit">${esc(m.details)}</span>` : ''}</div>
 ${m.account_name ? `<div class="mut">নাম: <b style="color:var(--ink)">${esc(m.account_name)}</b></div>` : ''}
 ${m.account_number ? `<div class="pay-num" data-copy="${esc(m.account_number)}">${esc(m.account_number)} <small>কপি</small></div>` : ''}
 ${m.instructions ? `<div class="mut" style="margin-top:4px">${esc(m.instructions)}</div>` : ''}</div>`).join('')}</div>`;
window.addEventListener('click', e => { const n = e.target.closest?.('.pay-num[data-copy]'); if (!n) return; const t = n.getAttribute('data-copy'); if (t) navigator.clipboard.writeText(t).then(() => msg('নম্বর কপি হয়েছে', 1)).catch(() => msg(t, 1)); });
function head(title, back, o = {}) {
  const left = back ? `<button onclick="go('${back}'${o.backArg !== undefined ? ',' + o.backArg : ''})" aria-label="ফিরে যান">${ic('back', 24)}</button>` : o.menu ? `<button onclick="go('more')" aria-label="মেনু">${ic('menu', 26)}</button>` : '<span class="sp"></span>';
  return `<header class="top">${left}<h1>${o.logo ? '<img src="/logo.svg" alt="">' : ''}${title}</h1><span class="sp"></span></header>`;
}
function shell(title, body, back, o = {}) {
  const role = roleOf();
  document.body.classList.toggle('admin', S.me?.role === 'super_admin' && !S.actShop);
  const n = role ? NAVT[role] : [], side = (S.me?.role === 'super_admin' && !S.actShop) ? `<aside class="sidebar"><div class="brand"><img src="/logo.svg" alt="">ST BUSINESS LEDGER</div>${SIDE.map(([v, i, l]) => `<a class="${S.view === v ? 'on' : ''}" onclick="go('${v}')">${ic(i)} ${l}</a>`).join('')}<a onclick="logout()">${ic('logout')} লগআউট</a></aside>` : '';
  const adminBar = (S.me?.role === 'super_admin' && S.actShop && S.me.shop) ? `<div class="admin-act noprint"><span>অ্যাডমিন মোড · ${esc(S.me.shop.name)} (${esc(S.me.shop.shop_code)})</span><button type="button" onclick="exitShop()">← অ্যাডমিনে ফিরুন</button></div>` : '';
  app.innerHTML = side + head(title, back, o) + '<main>' + adminBar + licBanner() + body + '</main>' + (S.me ? `<nav class="bot">${n.map(([v, i, l]) => `<button class="${S.view === v ? 'on' : ''}" onclick="go('${v}')">${ic(i)}${l}</button>`).join('')}</nav>` : '');
}
function licBanner() { const l = S.me?.license; if (!l || roleOf() !== 'shop_owner') return ''; if (S.me?.role === 'super_admin') return ''; if (l.status === 'expired') return `<div class="err">লাইসেন্সের মেয়াদ শেষ — এখন শুধু দেখা যাবে। <a href="#" onclick="go('setlicense');return false">নবায়ন করুন</a></div>`; if (l.type === 'yearly' && l.days_left != null && l.days_left <= 30) return `<div class="warn">লাইসেন্সের মেয়াদ আর ${bn(l.days_left)} দিন বাকি। <a href="#" onclick="go('setlicense');return false">নবায়ন করুন</a></div>`; return ''; }
const field = (id, label, type = 'text', val = '', extra = '', icon = '') => `<label for="${id}">${label}</label>${icon ? `<div class="ifield">${ic(icon)}<input id="${id}" type="${type}" value="${esc(val)}" ${extra}>${type === 'password' ? `<button type="button" class="eye" aria-label="পাসওয়ার্ড দেখান/লুকান" title="দেখান" onclick="event.preventDefault();const i=this.parentNode.querySelector('input');i.type=i.type==='password'?'text':'password';i.focus()">${ic('eye')}</button>` : ''}</div>` : `<input id="${id}" type="${type}" value="${esc(val)}" ${extra}>`}`;
const v = id => $('#' + id).value;
const stat3 = (a, b, c) => `<div class="stat3"><div class="st ${a[2]}">${a[0]}<b>${a[1]}</b></div><div class="st ${b[2]}">${b[0]}<b>${b[1]}</b></div><div class="st ${c[2]}">${c[0]}<b>${c[1]}</b></div></div>`;
const TXL = { opening: 'আগের বাকি / ওপেনিং', adjustment: 'সমন্বয়', memo: 'কাজের মেমো', payment: 'জমা / পরিশোধ' };
const khataRows = (rows) => rows.map(x => `<tr><td>${dd(x.date)}</td><td>${TXL[x.type] || x.type}${x.ref ? ' · ' + esc(x.ref) : ''}</td><td class="n debit">${x.debit ? tk(x.debit) : '—'}</td><td class="n credit">${x.credit ? tk(x.credit) : '—'}</td><td class="n bal">${tk(x.balance)}</td></tr>`).join('');
const khataTable = (rows) => rows.length
  ? `<div class="tblw"><table class="khatatbl"><thead><tr><th>তারিখ</th><th>বিবরণ</th><th class="n">দেনা (কাজ)</th><th class="n">পাওনা (জমা)</th><th class="n">বাকি</th></tr></thead><tbody>${khataRows(rows)}<tr class="tot"><td colspan="4" class="n">বর্তমান বাকি</td><td class="n bal">${tk(rows[rows.length - 1].balance)}</td></tr></tbody></table></div>`
  : '<div class="empty">এই খাতায় এখনো কোনো এন্ট্রি নেই।</div>';
const khataShell = ({ title, sub, metaLeft, metaRight, summary, body, actions }) => `<div class="khata"><div class="khata-head"><h2>${title}</h2><div class="sub">${sub || 'ডিজিটাল ট্যালি খাতা · ST BUSINESS LEDGER'}</div></div>
 <div class="khata-meta"><span>${metaLeft || ''}</span><span>${metaRight || ''}</span></div>
 <div class="khata-sum"><div class="k-work">মোট কাজ / দেনা<b>${summary.work}</b></div><div class="k-in">মোট জমা / পাওনা<b>${summary.paid}</b></div><div class="k-due">বর্তমান বাকি<b>${summary.due}</b></div></div>
 ${body}${actions ? `<div class="khata-actions noprint">${actions}</div>` : ''}</div>`;

const V = {
  splash() { document.body.classList.remove('admin'); app.innerHTML = `<div class="splash"><img class="lg" src="/logo.svg" alt="ST"><h1>ST BUSINESS<br>LEDGER</h1><p>দোকানের হিসাব<br>ডিজিটাল ট্যালি খাতা</p><div class="splash-mark" aria-hidden="true"><svg viewBox="0 0 280 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2aa866"/><stop offset="1" stop-color="#0a4f34"/></linearGradient></defs><rect x="18" y="18" width="244" height="84" rx="16" fill="#fff" stroke="#c9b896" stroke-width="2"/><path d="M42 18 V102" stroke="#0b5d3b" stroke-width="2.5" opacity=".2"/><g stroke="#d4c7ae" stroke-width="1.5"><path d="M56 40 H240"/><path d="M56 56 H240"/><path d="M56 72 H240"/><path d="M56 88 H200"/></g><rect x="0" y="0" width="280" height="120" fill="none"/><circle cx="230" cy="34" r="22" fill="url(#sg)"/><path d="M220 34 l6 6 12-14" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div><button class="btn" onclick="go('login')">অ্যাডমিন লগইন ${ic('chev')}</button></div>`; },
  login() {
    document.body.classList.remove('admin');
    app.innerHTML = `<div class="auth"><div class="hd"><img src="/logo.svg" alt=""><h2>সুপার অ্যাডমিন লগইন</h2></div><div id="m"></div>${field('u', 'ইউজারনেম', 'text', '', 'autocomplete="username" placeholder="ইউজারনেম"', 'user')}${field('p', 'পাসওয়ার্ড', 'password', '', 'autocomplete="current-password" placeholder="পাসওয়ার্ড"', 'lock')}
 <div class="row sp-b" style="margin-bottom:12px"><label class="check" style="margin:0"><input type="checkbox" id="rm" checked> আমাকে মনে রাখুন</label></div>
 <button class="btn" id="b">লগইন</button>
 <div class="mut center" style="margin-top:14px">শুধু নির্ধারিত সুপার অ্যাডমিন অ্যাকাউন্ট। পাবলিক রেজিস্টার বন্ধ।</div></div>`;
    const doLogin = async () => {
      try {
        const r = await P('/api/login', { username: v('u'), password: v('p'), remember: $('#rm').checked });
        S.csrf = r.csrf; S.me = await G('/api/me'); S.csrf = S.me.csrf;
        if (S.me.role !== 'super_admin') {
          await P('/api/logout', {}); S.me = null; S.csrf = '';
          throw new Error('শুধু সুপার অ্যাডমিন লগইন করতে পারবেন');
        }
        go('admin');
      } catch (e) { $('#m').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $('#b').onclick = doLogin; $('#p').onkeydown = e => e.key === 'Enter' && doLogin();
  },
  ownerlogin() { go('login'); },
  register() { go('login'); },
  forgot() { go('login'); },

  async home() {
    const d = await G('/api/dashboard'), sh = S.me.shop, K = d.khatas || [];
    const list = K.length
      ? `<div class="khata khata-index"><div class="khata-head"><h2>কাস্টমার খাতা</h2><div class="sub">নাম ধরে খাতা খুলুন · বাকি আছে ${bn(d.due_customer_count)} জনের</div></div>${K.map(c => `<div class="rowcard" onclick="go('statement',${c.id})">${avatar(c.owner_name)}<div class="grow"><b>${esc(c.owner_name)}</b><div class="mut">${esc(c.factory_name)} · ${c.customer_code}</div></div><div style="text-align:right"><div class="${c.current > 0 ? 'due' : 'ok'}" style="font-size:16px">${c.current > 0 ? tk(c.current) : 'ক্লিয়ার'}</div><div class="mut">খাতা খুলুন</div></div></div>`).join('')}</div>`
      : '<div class="empty">এখনো কোনো কাস্টমার খাতা নেই। “নতুন খাতা” চাপুন।</div>';
    shell('ট্যালি খাতা', `<div class="khata"><div class="khata-head"><h2>${esc(sh.name)}</h2><div class="sub">${esc(sh.address)} · ${esc(bn(sh.phone))} · Shop ${esc(sh.shop_code)}</div></div>
 <div class="khata-sum"><div class="k-work">আজকের কাজ<b>${tk(d.today_charges)}</b></div><div class="k-in">আজকের জমা<b>${tk(d.today_collections)}</b></div><div class="k-due">মোট বাকি<b>${tk(d.total_due)}</b></div></div></div>
 <div class="quick-acts"><button onclick="go('newmemo')">${ic('plus')}নতুন কাজ</button><button onclick="go('payment')">${ic('wallet')}জমা লিখুন</button><button onclick="go('newcust')">${ic('users')}নতুন খাতা</button><button onclick="go('memos')">${ic('doc')}মেমো</button></div>
 ${list}`, null, { menu: 1, logo: 1 });
  },
  async customers() {
    const draw = async (q = '') => { const L = await G('/api/customers?q=' + encodeURIComponent(q));
      $('#list').innerHTML = L.length ? `<div class="khata khata-index"><div class="khata-head"><h2>সব খাতার তালিকা</h2><div class="sub">${bn(L.length)} জন কাস্টমার</div></div>${L.map(c => `<div class="rowcard" onclick="go('statement',${c.id})">${avatar(c.owner_name)}<div class="grow"><b>${esc(c.owner_name)}</b><div class="mut">${esc(c.factory_name)} · ID: ${c.customer_code}</div></div><div class="${c.current > 0 ? 'due' : 'ok'}" style="font-size:15px">${c.current > 0 ? 'বাকি ' + tk(c.current) : 'ক্লিয়ার'}</div></div>`).join('')}</div>` : '<div class="empty">কোনো খাতা নেই। “নতুন খাতা” চাপুন।</div>'; };
    shell('কাস্টমার খাতা', `<div class="ifield">${ic('search')}<input id="q" placeholder="নাম বা মোবাইল খুঁজুন..."></div><button class="btn pill" onclick="go('newcust')">${ic('plus')} নতুন খাতা</button><div id="list"></div>`, 'home');
    $('#q').oninput = e => draw(e.target.value); await draw();
  },
  newcust() {
    shell('নতুন খাতা', `<div id="m"></div><div class="info">নতুন কাস্টমারের জন্য আলাদা ট্যালি খাতা খুলবে। আগের বাকি থাকলে Opening-এ লিখুন।</div>${field('fn', 'কারখানার নাম')}${field('on', 'মালিকের নাম')}${field('mb', 'মোবাইল', 'tel')}${field('ad', 'ঠিকানা')}${field('ob', 'আগের বাকি (৳)', 'number', '', 'min="0" step="0.01" inputmode="decimal"')}<hr style="border:0;border-top:1px solid var(--line)"><div class="mut" style="margin:8px 0">কাস্টমার লগইন (ঐচ্ছিক — পরেও তৈরি করা যায়)</div>${field('un', 'ইউজারনেম')}${field('pw', 'পাসওয়ার্ড (১০+)', 'password')}<button class="btn" id="b">খাতা খুলুন</button>`, 'customers');
    $('#b').onclick = () => tryDo(async () => { const r = await P('/api/customers', { factory_name: v('fn'), owner_name: v('on'), mobile: v('mb'), address: v('ad'), opening_balance: v('ob'), username: v('un'), password: v('pw') }); go('statement', r.id); });
  },
  async customer() {
    const id = S.arg, c = await G('/api/customers/' + id), l = c.ledger;
    shell('খাতার তথ্য', `${khataShell({ title: esc(c.owner_name) + ' এর খাতা', sub: esc(c.factory_name) + ' · ID ' + esc(c.customer_code), metaLeft: esc(bn(c.mobile)), metaRight: esc(c.address || '—'), summary: { work: tk(l.charges), paid: tk(l.paid), due: tk(l.current) }, body: `<div style="padding:12px">${l.opening ? `<div class="mut" style="margin-bottom:8px">ওপেনিং বাকি: ${tk(l.opening)}</div>` : ''}<div class="menu"><div class="rowcard" onclick="go('statement',${id})">${ic('doc')}<div class="grow">পূর্ণ ট্যালি খাতা দেখুন</div><span class="ch">${ic('chev')}</span></div><div class="rowcard" onclick="go('memos',${id})">${ic('history')}<div class="grow">কাজের মেমো</div><span class="ch">${ic('chev')}</span></div><div class="rowcard" onclick="go('custpay',${id})">${ic('wallet')}<div class="grow">জমার ইতিহাস</div><span class="ch">${ic('chev')}</span></div></div></div>`, actions: `<button class="btn" onclick="go('newmemo',${id})">${ic('plus')} কাজ লিখুন</button><button class="btn blue" onclick="go('payment',${id})">${ic('wallet')} জমা লিখুন</button><button class="btn alt" onclick="go('adjust',${id})">${ic('scale')} সমন্বয়</button>${c.has_login ? `<button class="btn alt" id="rs">${ic('lock')} রিসেট কোড</button>` : `<button class="btn alt" onclick="go('custlogin',${id})">${ic('user')} লগইন তৈরি</button>`}` })}<div id="code"></div>`, 'customers');
    if ($('#rs')) $('#rs').onclick = () => tryDo(async () => { const r = await P(`/api/customers/${id}/reset-password`); $('#code').innerHTML = `<div class="card" style="margin-top:12px"><b>রিসেট কোড (একবারই দেখানো হবে)</b><div style="font-size:28px;letter-spacing:3px;font-weight:800;color:var(--g);margin:6px 0">${r.code}</div><div class="mut">ইউজারনেম: ${esc(r.username)} • ${bn(r.expires_in_minutes)} মিনিট বৈধ</div></div>`; });
  },
  async custlogin() { const id = S.arg; shell('কাস্টমার লগইন তৈরি', `<div id="m"></div>${field('un', 'ইউজারনেম')}${field('pw', 'পাসওয়ার্ড (১০+)', 'password')}<button class="btn" id="b">তৈরি করুন</button>`, 'customer', { backArg: id }); $('#b').onclick = () => tryDo(async () => { await P(`/api/customers/${id}/login`, { username: v('un'), password: v('pw') }); go('customer', id); }); },
  async custpay() { const id = S.arg, r = await G(`/api/customers/${id}/statement`), p = r.rows.filter(x => x.type === 'payment').reverse();
    shell('পেমেন্ট ইতিহাস', `<div class="mut" style="margin-bottom:8px">${esc(r.customer.owner_name)} (${r.customer.customer_code})</div>${p.length ? `<div class="card flush">${p.map(x => `<div class="tx"><span class="d">${dd(x.date)}</span><span class="m">${esc(x.ref)}</span><span class="a ok">${tk(x.credit)}</span></div>`).join('')}</div>` : '<div class="empty">কোনো পেমেন্ট নেই।</div>'}`, 'customer', { backArg: id }); },

  async newmemo() {
    const [cs, wts] = await Promise.all([G('/api/customers'), G('/api/work-types')]); const pre = S.arg; let items = []; const act = wts.filter(w => w.active); if (!cs.length) return shell('নতুন কাজের মেমো', '<div class="empty">আগে একজন কাস্টমার যোগ করুন।</div><button class="btn" onclick="go(\'newcust\')">নতুন কাস্টমার</button>', 'home');
    const sum = () => items.reduce((s, i) => s + Math.round((Number(i.q) || 0) * 100 * Math.round((Number(i.r) || 0) * 100) / 100), 0);
    const draw = () => { $('#items').innerHTML = items.map((it, i) => `<div class="card" style="padding:12px"><label>কাজের ধরন</label><select onchange="items_(${i},'w',this.value)">${act.map(w => `<option value="${w.id}" ${it.w == w.id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select><div class="row"><div><label>ডজন সংখ্যা</label><input type="number" min="0" step="0.01" inputmode="decimal" value="${it.q ?? ''}" oninput="items_(${i},'q',this.value,1)"></div><div><label>প্রতি ডজনের রেট</label><input type="number" min="0" step="0.01" inputmode="decimal" value="${it.r ?? ''}" oninput="items_(${i},'r',this.value,1)"></div></div>${items.length > 1 ? `<button class="btn sm red" onclick="items_(${i},'del')">মুছুন</button>` : ''}</div>`).join(''); $('#tot').textContent = tk(sum()); };
    window.items_ = (i, k, val, quiet) => { if (k === 'del') items.splice(i, 1); else { items[i][k] = val; if (k === 'w') items[i].r = wts.find(x => x.id == val).default_rate_minor / 100; } quiet ? $('#tot').textContent = tk(sum()) : draw(); };
    shell('নতুন কাজের মেমো', `<div id="m"></div><label>কাস্টমার নির্বাচন</label><select id="c">${cs.map(c => `<option value="${c.id}" ${pre == c.id ? 'selected' : ''}>${esc(c.owner_name)} (${c.customer_code})</option>`).join('')}</select>${field('d', 'তারিখ', 'date', today())}<div id="items"></div>
 <div class="card" style="background:#dff3e6;border-color:#c2e6cf"><div class="mut" style="color:var(--g);font-weight:600">মোট টাকা</div><b id="tot" style="font-size:24px;color:var(--g)"></b></div><button class="btn peach" id="add" style="margin-bottom:12px">${ic('plus')} আরও কাজ যোগ করুন</button>${field('n', 'নোট (ঐচ্ছিক)')}<button class="btn" id="b">${ic('send')} মেমো তৈরি করুন</button>`, 'home');
    items = [{ w: act[0].id, q: '', r: act[0].default_rate_minor / 100 }]; draw(); $('#add').onclick = () => { items.push({ w: act[0].id, q: '', r: act[0].default_rate_minor / 100 }); draw(); };
    $('#b').onclick = () => tryDo(async () => { const m = await P('/api/memos', { customer_id: v('c'), memo_date: v('d'), notes: v('n'), items: items.map(i => ({ work_type_id: i.w, quantity: i.q, rate: i.r })) }); go('memo', m.id); });
  },
  async memos() {
    const cid = S.arg, wts = await G('/api/work-types'); const show = L => $('#l').innerHTML = L.length ? `<div class="card flush">${L.map(m => `<div class="rowcard" onclick="go('memo',${m.id})">${avatar(m.factory_name)}<div class="grow"><b>${m.memo_no}</b> ${m.status === 'void' ? '<span class="badge red">বাতিল</span>' : ''}<div class="mut">${esc(m.factory_name)} • ${dd(m.memo_date)}</div></div><b>${tk(m.total_minor)}</b></div>`).join('')}</div>` : '<div class="empty">কোনো মেমো পাওয়া যায়নি।</div>';
    shell('মেমো তালিকা', `<input id="mn" placeholder="মেমো নম্বর (M-0001)"><div class="row"><input id="fd" type="date" aria-label="শুরুর তারিখ"><input id="td" type="date" aria-label="শেষ তারিখ"></div><select id="wt"><option value="">সব কাজের ধরন</option>${wts.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select><button class="btn mint" id="f">${ic('search')} খুঁজুন</button><div id="l" style="margin-top:12px"></div>`, cid ? 'customer' : 'home', { backArg: cid });
    const run = () => tryDo(async () => { const p = new URLSearchParams(); [['mn', 'memo_no'], ['fd', 'from'], ['td', 'to'], ['wt', 'work_type_id']].forEach(([i, k]) => v(i) && p.set(k, v(i))); if (cid) p.set('customer_id', cid); show(await G('/api/memos?' + p)); }); $('#f').onclick = run; run();
  },
  async memo() {
    const m = await G('/api/memos/' + S.arg), own = S.me.role === 'shop_owner';
    shell('মেমো / ইনভয়েস', `<div class="memo"><div class="mh">${m.shop.logo ? `<img src="${esc(m.shop.logo)}" alt="">` : '<img src="/logo.svg" alt="">'}<div><h2>${esc(m.shop.name)}</h2><div class="mut">ST BUSINESS LEDGER • কাজের মেমো</div></div></div>
 <div style="background:#f3faf6;border-radius:12px;padding:10px;margin:12px 0;line-height:1.7">মেমো নং: <b>${m.memo_no}</b> ${m.status === 'void' ? '<span class="badge red">বাতিল</span>' : ''}<br>তারিখ: <b>${dd(m.memo_date)}</b><br>কাস্টমার: ${esc(m.owner_name)} (${m.customer_code}) • ${esc(m.factory_name)}<br><span class="mut">${esc(bn(m.mobile))}</span></div>
 <div class="tblw"><table class="tbl"><tr><th>কাজ</th><th class="n">ডজন</th><th class="n">রেট</th><th class="n">মোট</th></tr>${m.items.map(i => `<tr><td>${esc(i.work_type_name)}</td><td class="n">${dz(i.qty_hundredths)}</td><td class="n">${bn(i.rate_minor / 100)}</td><td class="n">${bn(i.total_minor / 100)}</td></tr>`).join('')}<tr class="tot"><td colspan="3" class="n">মোট:</td><td class="n">${tk(m.total_minor)}</td></tr></table></div>${m.notes ? `<p class="mut">নোট: ${esc(m.notes)}</p>` : ''}</div>
 <div class="row noprint" style="margin-top:12px"><button class="btn" id="pdf">${ic('download')} PDF ডাউনলোড</button><button class="btn blue" onclick="window.print()">${ic('print')} প্রিন্ট</button></div>
 <div class="row noprint" style="margin-top:10px"><button class="btn mint" id="sh">${ic('share')} শেয়ার</button>${own && m.status === 'active' ? `<button class="btn alt" onclick="go('editmemo',${m.id})">${ic('edit')} সংশোধন</button>` : ''}</div>${own && m.status === 'active' ? '<button class="btn red noprint" id="vd" style="margin-top:10px">মেমো বাতিল করুন</button>' : ''}`, own ? 'memos' : 'mymemos');
    $('#pdf').onclick = () => download(`/api/memos/${m.id}/pdf`, `memo-${m.memo_no}.pdf`);
    $('#sh').onclick = async () => { const t = `${m.shop.name} - মেমো ${m.memo_no}: ${tk(m.total_minor)} (${dd(m.memo_date)})`; if (navigator.share) navigator.share({ title: 'ST BUSINESS LEDGER', text: t }).catch(() => {}); else { try { await navigator.clipboard.writeText(t); msg('টেক্সট কপি হয়েছে', 1); } catch { msg(t, 1); } } };
    if ($('#vd')) $('#vd').onclick = () => { const r = prompt('বাতিলের কারণ লিখুন'); r && tryDo(async () => { await P(`/api/memos/${m.id}/void`, { reason: r }); go('memo', m.id); }); };
  },
  async editmemo() {
    const m = await G('/api/memos/' + S.arg), wts = (await G('/api/work-types')).filter(w => w.active || m.items.some(i => i.work_type_id === w.id));
    shell('মেমো সংশোধন', `<div id="m"></div><div class="info">${m.memo_no} • ${esc(m.owner_name)} — পুরোনো ও নতুন মান অডিট লগে সংরক্ষিত হবে।</div>${m.items.map(i => `<div class="card"><label>কাজের ধরন</label><select class="w">${wts.map(w => `<option value="${w.id}" ${w.id === i.work_type_id ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select><div class="row"><div><label>ডজন</label><input class="q" type="number" step="0.01" value="${i.qty_hundredths / 100}"></div><div><label>রেট</label><input class="r" type="number" step="0.01" value="${i.rate_minor / 100}"></div></div></div>`).join('')}${field('rs', 'সংশোধনের কারণ (আবশ্যক)')}<button class="btn" id="b">সংরক্ষণ</button>`, 'memo', { backArg: m.id });
    $('#b').onclick = () => tryDo(async () => { const ws = [...document.querySelectorAll('.w')], qs = [...document.querySelectorAll('.q')], rs = [...document.querySelectorAll('.r')]; await U('/api/memos/' + m.id, { reason: v('rs'), items: ws.map((w, i) => ({ work_type_id: w.value, quantity: qs[i].value, rate: rs[i].value })) }); go('memo', m.id); });
  },
  async payment() {
    const cs = await G('/api/customers'), pre = S.arg, key = crypto.randomUUID(); if (!cs.length) return shell('পেমেন্ট এন্ট্রি', '<div class="empty">আগে একজন কাস্টমার যোগ করুন।</div>', 'home');
    shell('পেমেন্ট এন্ট্রি', `<div id="m"></div><label>কাস্টমার নির্বাচন</label><select id="c">${cs.map(c => `<option value="${c.id}" ${pre == c.id ? 'selected' : ''}>${esc(c.owner_name)} (${c.customer_code}) — বাকি ${tk(c.current)}</option>`).join('')}</select><label>পেমেন্টের তারিখ</label><div class="dr"><input id="d" type="date" value="${today()}">${ic('calendar')}</div>
 <label>পেমেন্টের ধরন</label><select id="mt">${payOpts('cash')}</select>
 <label>জমার পরিমাণ</label><div class="ifield"><span style="position:absolute;left:14px;top:14px;font-weight:700">৳</span><input id="a" type="number" min="0" step="0.01" inputmode="decimal" style="padding-left:34px" placeholder="0"></div>${field('rf', 'ট্রানজেকশন রেফারেন্স (ঐচ্ছিক)')}${field('n', 'নোট (ঐচ্ছিক)')}
 <div class="info" style="font-size:13px">এখানে শুধু পেমেন্টের তথ্য <b>রেকর্ড</b> করা হয়। bKash/Nagad গেটওয়ে সংযুক্ত নেই — অ্যাপ থেকে টাকা পাঠানো বা লেনদেন যাচাই হয় না।</div><button class="btn" id="b">জমা করুন</button>`, 'home');
    $('#b').onclick = async function () { this.disabled = true; try { const r = await P('/api/payments', { customer_id: v('c'), payment_date: v('d'), method: v('mt'), amount: v('a'), reference: v('rf'), notes: v('n'), idempotency_key: key }); msg(r.duplicate ? 'এই পেমেন্ট আগেই জমা হয়েছে' : 'জমা সম্পন্ন। বর্তমান বাকি ' + tk(r.current), 1); const cid = Number(v('c')); setTimeout(() => go('statement', cid), 1000); } catch (e) { this.disabled = false; msg(e.message); } };
  },
  async statement() {
    const id = S.arg, r = await G(`/api/customers/${id}/statement`), s = r.summary, c = r.customer;
    shell('ট্যালি খাতা', `${khataShell({ title: esc(c.owner_name) + ' এর খাতা', sub: esc(c.factory_name) + ' · খাতা নং ' + esc(c.customer_code), metaLeft: 'মোবাইল: ' + esc(bn(c.mobile || '')), metaRight: s.opening ? 'ওপেনিং: ' + tk(s.opening) : 'ওপেনিং নেই', summary: { work: tk(s.charges), paid: tk(s.paid), due: tk(s.current) }, body: khataTable(r.rows), actions: `<button class="btn" onclick="go('newmemo',${id})">${ic('plus')} কাজ লিখুন</button><button class="btn blue" onclick="go('payment',${id})">${ic('wallet')} জমা লিখুন</button><button class="btn mint" id="pdf">${ic('download')} PDF</button><button class="btn alt" onclick="window.print()">${ic('print')} প্রিন্ট</button><button class="btn alt" onclick="go('customer',${id})">খাতার তথ্য</button>` })}`, 'customers');
    $('#pdf').onclick = () => download(`/api/customers/${id}/statement.pdf`, `khata-${c.customer_code}.pdf`);
  },
  async adjust() { const id = S.arg; shell('হিসাব সমন্বয়', `<div id="m"></div><div class="info">প্রতিটি সমন্বয় কারণসহ অডিট লগে সংরক্ষিত হয়; পুরোনো মেমো/পেমেন্ট বদলায় না।</div><label>ধরন</label><select id="dr"><option value="increase">বাকি বাড়ান</option><option value="decrease">বাকি কমান (ছাড়/সংশোধন)</option></select>${field('a', 'পরিমাণ (৳)', 'number', '', 'step="0.01" min="0"')}${field('rs', 'কারণ (আবশ্যক)')}<button class="btn" id="b">সংরক্ষণ</button>`, 'customer', { backArg: id }); $('#b').onclick = () => tryDo(async () => { await P(`/api/customers/${id}/adjustments`, { direction: v('dr'), amount: v('a'), reason: v('rs') }); go('statement', id); }); },
  async reports() {
    const t = today(), m0 = t.slice(0, 8) + '01';
    shell('রিপোর্ট ও বিশ্লেষণ', `<div class="dr" style="gap:6px"><input id="f" type="date" value="${m0}"><span>→</span><input id="t" type="date" value="${t}"></div><div class="row"><button class="btn mint sm" id="rd">আজ</button><button class="btn mint sm" id="rm">এই মাস</button><button class="btn sm" id="go">দেখুন</button></div><div id="out"></div>`, 'home');
    $('#rd').onclick = () => { $('#f').value = today(); $('#t').value = today(); $('#go').click(); }; $('#rm').onclick = () => { $('#f').value = today().slice(0, 8) + '01'; $('#t').value = today(); $('#go').click(); };
    $('#go').onclick = () => tryDo(async () => {
      const r = await G(`/api/reports?from=${v('f')}&to=${v('t')}`); const tot = r.by_work_type.reduce((a, w) => a + w.income_minor, 0), C = ['#1b8a4f', '#f2a321', '#2a63e8', '#0b5d3b', '#8b4bd8', '#d9381e']; const diff = (a, b) => b ? bn(Math.round((a - b) / b * 100)) + '%' : '—'; let acc = 0;
      const arcs = r.by_work_type.map((w, i) => { const p = w.income_minor / tot * 100, o = acc; acc += p; return `<circle r="15.9" cx="21" cy="21" fill="none" stroke="${C[i % 6]}" stroke-width="7" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${-o}" transform="rotate(-90 21 21)"/>`; }).join('');
      $('#out').innerHTML = `<div class="stat2" style="margin-top:12px"><div class="st solid-g" style="padding:14px">মোট কাজ<b>${tk(r.charges)}</b></div><div class="st solid-b" style="padding:14px">মোট জমা<b>${tk(r.collections)}</b></div></div><div class="st solid-o" style="width:calc(50% - 5px);padding:14px">বাকি (এখন)<b>${tk(r.by_customer.reduce((s, c) => s + c.outstanding_minor, 0))}</b></div>
 <div class="mut" style="margin-top:8px">আগের সমান সময়ের তুলনা: কাজ ${tk(r.previous.charges)} (${diff(r.charges, r.previous.charges)}), জমা ${tk(r.previous.collections)} (${diff(r.collections, r.previous.collections)})</div>
 ${tot ? `<div class="donutw"><svg viewBox="0 0 42 42" width="150" height="150"><circle r="15.9" cx="21" cy="21" fill="none" stroke="#eef3f0" stroke-width="7"/>${arcs}</svg><div class="legend">${r.by_work_type.map((w, i) => `<div><i style="background:${C[i % 6]}"></i>${esc(w.name)}<b>${bn(Math.round(w.income_minor / tot * 100))}%</b></div>`).join('')}</div></div>` : '<div class="empty">এই সময়ে কোনো কাজ নেই।</div>'}
 <h3>কাজভিত্তিক পরিমাণ ও আয়</h3><div class="tblw"><table class="tbl"><tr><th>কাজ</th><th class="n">ডজন</th><th class="n">আয়</th></tr>${r.by_work_type.map(w => `<tr><td>${esc(w.name)}</td><td class="n">${dz(w.qty_hundredths)}</td><td class="n">${tk(w.income_minor)}</td></tr>`).join('')}</table></div>
 <h3>কাস্টমারভিত্তিক</h3><div class="tblw"><table class="tbl"><tr><th>কাস্টমার</th><th class="n">কাজ</th><th class="n">জমা</th><th class="n">বাকি</th></tr>${r.by_customer.map(c => `<tr><td>${esc(c.factory_name)}</td><td class="n">${tk(c.work_minor)}</td><td class="n">${tk(c.paid_minor)}</td><td class="n">${tk(c.outstanding_minor)}</td></tr>`).join('')}</table></div>
 <div class="row noprint" style="margin-top:12px"><button class="btn" id="rp">${ic('doc')} PDF রিপোর্ট</button><button class="btn mint" id="rc">${ic('download')} CSV (Excel)</button></div>`;
      $('#rp').onclick = () => download(`/api/reports.pdf?from=${r.from}&to=${r.to}`, `report-${r.from}_${r.to}.pdf`); $('#rc').onclick = () => download(`/api/reports.csv?from=${r.from}&to=${r.to}`, `report-${r.from}_${r.to}.csv`);
    }); $('#go').click();
  },

  settings() { shell('সেটিংস', `<div class="menu">${[['profile', 'user', 'আমার প্রোফাইল'], ['setshop', 'shop', 'দোকানের তথ্য'], ['setrates', 'chart', 'কাজের ধরন ও রেট'], ['setpass', 'lock', 'পাসওয়ার্ড পরিবর্তন'], ['setnotif', 'bell', 'নোটিফিকেশন'], ['setbackup', 'backup', 'ব্যাকআপ'], ['setlicense', 'card', 'লাইসেন্স'], ['setabout', 'info', 'অ্যাপ সম্পর্কে']].map(([a, i, l]) => `<div class="rowcard" onclick="go('${a}')">${ic(i)}<div class="grow">${l}</div><span class="ch">${ic('chev')}</span></div>`).join('')}</div>`, 'more'); },
  profile() {
    const home = { shop_owner: 'home', customer: 'mine', super_admin: S.actShop ? 'home' : 'admin' }[S.me.role] || 'home';
    const back = { shop_owner: 'settings', customer: 'more', super_admin: S.actShop ? 'settings' : 'admin' }[S.me.role] || 'more';
    const roleBn = { super_admin: 'সুপার অ্যাডমিন', shop_owner: 'দোকান মালিক', customer: 'কাস্টমার' }[S.me.role] || S.me.role;
    let photo = S.me.photo || '';
    shell('প্রোফাইল এডিট', `<div id="m"></div><div class="prof-edit">
 <div class="prof-pic-wrap"><div id="pp">${photo ? `<img src="${esc(photo)}" alt="">` : `<span>${esc((meName()[0] || '?').toUpperCase())}</span>`}</div>
 <label class="prof-cam" for="pic">${ic('edit', 18)}</label><input id="pic" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
 <div class="mut center" style="margin:-4px 0 14px">প্রোফাইল ছবি বদলাতে ক্যামেরা আইকনে চাপুন</div>
 ${field('dn', 'নাম', 'text', S.me.display_name || S.me.username, 'maxlength="80"', 'user')}
 ${field('ph', 'মোবাইল', 'tel', S.me.phone || '', 'maxlength="20"', 'phone')}
 ${field('em', 'ইমেইল (OTP এর জন্য)', 'email', S.me.email || '', 'maxlength="120" placeholder="name@email.com"', 'send')}
 <div class="mut" style="margin:-6px 0 12px">পাসওয়ার্ড ভুলে গেলে এই ইমেইলে OTP যাবে${S.me.mail_ready ? '' : ' (অ্যাডমিন SMTP চালু করলে)'}।</div>
 <label for="bio">আপনার সম্পর্কে</label><textarea id="bio" rows="3" maxlength="300" placeholder="সংক্ষেপে লিখুন...">${esc(S.me.bio || '')}</textarea>
 <div class="mut" style="margin-bottom:12px">ইউজারনেম: <b>${esc(S.me.username)}</b> · ${esc(roleBn)}</div>
 <button class="btn" id="sv">প্রোফাইল সেভ করুন</button>
 <button class="btn alt" style="margin-top:10px" onclick="go('setpass')">${ic('lock')} পাসওয়ার্ড পরিবর্তন</button>
</div>`, back, { logo: 1 });
    $('#pic').onchange = async () => { try { const p = await readPic($('#pic')); if (p) { photo = p; $('#pp').innerHTML = `<img src="${esc(photo)}" alt="">`; } } catch (e) { msg(e.message); } };
    $('#sv').onclick = () => tryDo(async () => {
      await U('/api/profile', { display_name: v('dn'), phone: v('ph'), email: v('em'), bio: $('#bio').value, photo });
      S.me = await G('/api/me'); S.csrf = S.me.csrf;
      msg('প্রোফাইল আপডেট হয়েছে', 1);
      go(home);
    });
  },
  async setshop() {
    const sh = S.me.shop; shell('দোকানের তথ্য', `<div id="m"></div>${field('sn', 'দোকানের নাম', 'text', sh.name)}${field('ph', 'মোবাইল', 'tel', sh.phone)}${field('ad', 'ঠিকানা', 'text', sh.address)}<label>লোগো (PNG/JPG, ১৫০KB এর কম)</label><input id="lg" type="file" accept="image/png,image/jpeg,image/webp">${sh.logo ? `<img src="${esc(sh.logo)}" alt="" style="height:60px;margin-bottom:10px">` : ''}<button class="btn" id="sv">সংরক্ষণ</button>`, 'settings');
    $('#sv').onclick = () => tryDo(async () => { let logo = sh.logo; const f = $('#lg').files[0]; if (f) { if (f.size > 150000) throw new Error('লোগো ১৫০KB এর কম হতে হবে'); logo = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); } await U('/api/shop', { name: v('sn'), phone: v('ph'), address: v('ad'), logo }); S.me = await G('/api/me'); msg('সংরক্ষিত হয়েছে', 1); });
  },
  async setrates() {
    const wts = await G('/api/work-types'); shell('কাজের ধরন ও রেট', `<div class="info">রেট বদলালে শুধু নতুন মেমোতে প্রযোজ্য হবে; পুরোনো মেমো অপরিবর্তিত থাকে।</div>${wts.map(w => `<div class="row" style="margin:6px 0"><span>${esc(w.name)}</span><input id="r${w.id}" type="number" step="0.01" value="${w.default_rate_minor / 100}" style="margin:0"><button class="btn sm fit" onclick="saveRate(${w.id})">সেভ</button></div>`).join('')}<div class="row" style="margin-top:12px"><input id="nw" placeholder="নতুন কাজের নাম" style="margin:0"><button class="btn sm fit mint" id="aw">${ic('plus')} যোগ</button></div>`, 'settings');
    window.saveRate = id => tryDo(async () => { await U('/api/work-types/' + id, { default_rate: v('r' + id) }); msg('রেট সংরক্ষিত', 1); }); $('#aw').onclick = () => tryDo(async () => { await P('/api/work-types', { name: v('nw') }); go('setrates'); });
  },
  setpass() { shell('পাসওয়ার্ড পরিবর্তন', `<div id="m"></div>${field('o', 'বর্তমান পাসওয়ার্ড', 'password', '', 'autocomplete="current-password"', 'lock')}${field('n', 'নতুন পাসওয়ার্ড (১০+ অক্ষর)', 'password', '', 'autocomplete="new-password"', 'lock')}<button class="btn" id="b">পাসওয়ার্ড বদলান</button>`, S.me.role === 'super_admin' ? 'admin' : 'settings'); $('#b').onclick = () => tryDo(async () => { await P('/api/change-password', { old_password: v('o'), new_password: v('n') }); msg('পাসওয়ার্ড বদলানো হয়েছে', 1); $('#o').value = $('#n').value = ''; }); },
  async setnotif() { const L = await G('/api/notifications'); shell('নোটিফিকেশন', L.length ? L.map(n => `<div class="${{ error: 'err', warn: 'warn', info: 'info' }[n.level]}">${esc(n.text)}</div>`).join('') : '<div class="empty">নতুন কোনো নোটিফিকেশন নেই।</div>', 'settings'); },
  setbackup() { shell('ব্যাকআপ', `<div class="info">আপনার দোকানের সব ডাটা (কাস্টমার, মেমো, পেমেন্ট, সমন্বয়, অডিট লগ) একটি JSON ফাইলে ডাউনলোড করুন। সার্ভারের পূর্ণ ব্যাকআপ/রিস্টোর অ্যাডমিন করেন।</div><button class="btn" id="b">${ic('download')} আমার দোকানের ডাটা ডাউনলোড</button>`, 'settings'); $('#b').onclick = () => download('/api/shop/export', `shop-${S.me.shop.shop_code}-${today()}.json`); },
  async setlicense() {
    const l = await G('/api/license'), x = l.license, methods = l.payment_methods || [], prices = l.prices || {};
    const sug = x.type === 'yearly' ? prices.yearly : prices.lifetime;
    const needPay = !(x.status === 'active' && x.type === 'lifetime');
    shell('লাইসেন্স / অ্যাকাউন্ট কেনা', `<div id="m"></div><div class="card">ধরন: <b>${x.type === 'lifetime' ? 'লাইফটাইম (একবার কিনলেই আজীবন)' : 'বার্ষিক'}</b><br>অবস্থা: <span class="badge ${x.status === 'active' ? '' : x.status === 'expired' ? 'red' : 'yellow'}">${x.status === 'unpaid' ? 'কেনা হয়নি' : x.status === 'active' ? 'সক্রিয়' : x.status}</span>${x.expires_at ? `<br>মেয়াদ শেষ: <b>${dd(x.expires_at)}</b>` : x.type === 'lifetime' && x.status === 'active' ? '<br>মেয়াদ: কখনো শেষ হয় না' : ''}${sug ? `<br>নির্দেশিত মূল্য: <b>৳ ${bn(sug)}</b>` : ''}</div>
 ${!needPay ? '<div class="good">আপনার দোকান অ্যাকাউন্ট সক্রিয়। আর পেমেন্ট লাগবে না।</div>' : `<div class="card"><b>কোথায় টাকা পাঠাবেন</b><div class="info" style="font-size:13px;margin-bottom:8px">নিচের কোনো মাধ্যমে টাকা পাঠিয়ে TrxID/রেফারেন্স জমা দিন। সুপার অ্যাডমিন যাচাই করলে অ্যাকাউন্ট চালু হবে।</div>${payCards(methods)}
 ${field('la', 'পরিমাণ (৳)', 'number', sug ? String(sug) : '', 'step="0.01"')}<label>মাধ্যম</label><select id="lm">${payOpts(methods[0]?.method || 'bkash', methods.length ? methods : null)}</select>${field('lr', 'ট্রানজেকশন আইডি / রেফারেন্স')}<button class="btn" id="lp">পেমেন্ট জমা দিন</button></div>`}
 ${l.payments.map(p => `<div class="mut" style="margin:4px 0">${dd(p.created_at)} • ${tk(p.amount_minor)} • ${esc(PAYL[p.method] || p.method)} • <span class="badge ${p.status === 'verified' ? '' : p.status === 'rejected' ? 'red' : 'yellow'}">${{ pending: 'অপেক্ষমাণ', verified: 'যাচাইকৃত', rejected: 'বাতিল' }[p.status] || p.status}</span></div>`).join('')}`, 'settings');
    if ($('#lp')) $('#lp').onclick = () => tryDo(async () => { await P('/api/license-payments', { amount: v('la'), method: v('lm'), reference: v('lr') }); go('setlicense'); });
  },
  setabout() { shell('অ্যাপ সম্পর্কে', `<div class="center"><img src="/logo.svg" width="96" alt="" style="border-radius:22px"><h2 style="margin:10px 0 2px">ST BUSINESS LEDGER</h2><div class="mut">দোকানের হিসাব এখন সহজে রাখুন</div><div class="mut" style="margin-top:8px">সংস্করণ 1.0 • ডিজিটাল ট্যালি খাতা ও মেমো ম্যানেজমেন্ট</div></div><div class="info" style="margin-top:16px">পেমেন্ট মাধ্যম (bKash/Nagad ইত্যাদি) শুধু রেকর্ডের জন্য। কোনো পেমেন্ট গেটওয়ে সংযুক্ত নয়।</div>`, S.me.role === 'shop_owner' ? 'settings' : 'more'); },

  async mine() {
    const a = await G('/api/my/account'), s = a.summary, c = a.customer;
    shell('আমার খাতা', `${khataShell({ title: esc(c.owner_name) + ' এর খাতা', sub: esc(a.shop.name) + ' · ' + esc(c.factory_name) + ' · ' + esc(c.customer_code), metaLeft: 'মোবাইল: ' + esc(bn(c.mobile)), metaRight: s.opening ? 'ওপেনিং: ' + tk(s.opening) : esc(a.shop.address || ''), summary: { work: tk(s.charges), paid: tk(s.paid), due: tk(s.current) }, body: khataTable(a.rows), actions: `<button class="btn mint" onclick="go('mymemos')">সব মেমো</button><button class="btn" onclick="go('mypay')">জমার ইতিহাস</button><button class="btn" id="pdf">${ic('download')} PDF খাতা</button><button class="btn alt" onclick="window.print()">${ic('print')} প্রিন্ট</button>` })}`, null, { menu: 1, logo: 1 });
    $('#pdf').onclick = () => download('/api/my/statement.pdf', `khata-${c.customer_code}.pdf`);
  },
  async mymemos() { const a = await G('/api/my/account'); shell('আমার মেমো', a.memos.length ? `<div class="tblw"><table class="tbl"><tr><th>তারিখ</th><th>মেমো নং</th><th class="n">মোট</th></tr>${a.memos.map(m => `<tr onclick="go('memo',${m.id})" style="cursor:pointer"><td>${dd(m.memo_date)}</td><td>${m.memo_no}</td><td class="n">${tk(m.total_minor)}</td></tr>`).join('')}</table></div>` : '<div class="empty">কোনো মেমো নেই।</div>', 'mine'); },
  async mypay() { const a = await G('/api/my/account'); shell('পেমেন্ট ইতিহাস', a.payments.length ? `<div class="card flush">${a.payments.map(p => `<div class="tx"><span class="d">${dd(p.payment_date)}</span><span class="m">${esc(p.method)} ${esc(p.reference)}</span><span class="a ok">${tk(p.amount_minor)}</span></div>`).join('')}</div>` : '<div class="empty">কোনো পেমেন্ট নেই।</div>', 'mine'); },

  async admin() {
    const s = await G('/api/admin/summary'), sh = await G('/api/admin/shops');
    const pendingShops = sh.filter(x => x.status === 'pending');
    const needPay = sh.filter(x => x.license_status === 'unpaid' || x.license_status === 'expired');
    const pays = s.recent_payments || [];
    shell('সুপার অ্যাডমিন', `<div class="admin-hero"><div class="profile" style="margin:0;background:transparent;padding:0;cursor:pointer" onclick="go('profile')">${meAv(52)}<div><b style="font-size:18px">${esc(meName())}</b><div style="opacity:.85;font-size:13px">সুপার অ্যাডমিন · দোকান অ্যাকাউন্ট বিক্রি ও নিয়ন্ত্রণ</div></div></div></div>
 <div class="stat3" style="margin-top:12px"><div class="st s-g">মোট দোকান<b>${bn(s.shops)}</b></div><div class="st s-g">সক্রিয়<b>${bn(s.active)}</b></div><div class="st s-o">পেন্ডিং<b>${bn(s.pending)}</b></div></div>
 <div class="stat3"><div class="st s-r">স্থগিত<b>${bn(s.suspended || 0)}</b></div><div class="st s-o">কেনা বাকি<b>${bn(s.unpaid_license || 0)}</b></div><div class="st s-r">মেয়াদ শেষ<b>${bn(s.expired || 0)}</b></div></div>
 ${s.expiring ? `<div class="warn">বার্ষিক লাইসেন্সের মেয়াদ <b>${bn(s.expiring)}</b> টি দোকানে ৩০ দিনের মধ্যে শেষ হবে।</div>` : ''}
 <div class="stat3"><div class="st solid-g" style="padding:12px;cursor:pointer" onclick="go('adminusers')">মোট ইউজার<b>${bn(s.users_total || 0)}</b></div><div class="st solid-b" style="padding:12px;cursor:pointer" onclick="go('adminusers')">এখন অনলাইন<b>${bn(s.users_online || 0)}</b></div><div class="st solid-o" style="padding:12px" title="আজ কতজন আলাদা ইউজার লগইন করেছে">আজ লগইন (জন)<b>${bn(s.logins_today || 0)}</b></div></div>
 <div class="stat3"><div class="st s-g">দোকান মালিক<b>${bn(s.users_owners || 0)}</b></div><div class="st s-b">কাস্টমার<b>${bn(s.users_customers || 0)}</b></div><div class="st s-o">অ্যাডমিন<b>${bn(s.users_admins || 0)}</b></div></div>
 <div class="stat2"><div class="st solid-g" style="padding:14px;cursor:pointer" onclick="go('adminrev')">লাইসেন্স আয়<b>${tk(s.license_revenue_minor)}</b></div><div class="st solid-o" style="padding:14px">যাচাই বাকি<b>${bn(s.pending_payments)}</b></div></div>
 <div class="quick-acts" style="grid-template-columns:repeat(4,1fr)"><button onclick="go('adminshops')">${ic('shop')}দোকান</button><button onclick="go('adminusers')">${ic('users')}ইউজার</button><button onclick="go('adminmail')">${ic('send')}ইমেইল</button><button onclick="go('adminnotice')">${ic('bell')}নোটিস</button></div>
 ${s.pending_payments ? `<div class="warn">এখন <b>${bn(s.pending_payments)}</b> টি অ্যাকাউন্ট কেনার পেমেন্ট যাচাইয়ের অপেক্ষায়। <a href="#" onclick="go('adminlic');return false">দেখুন</a></div>` : ''}
 ${pendingShops.length ? `<h3 style="margin:14px 0 8px">অনুমোদনের অপেক্ষায়</h3><div class="card flush">${pendingShops.map(x => `<div class="rowcard" onclick="go('adminshops')">${avatar(x.name)}<div class="grow"><b>${esc(x.name)}</b><div class="mut">${x.shop_code} · ${esc(x.owner || '—')}</div></div><span class="badge yellow fit">Pending</span></div>`).join('')}</div>` : ''}
 ${needPay.length ? `<h3 style="margin:14px 0 8px">অ্যাকাউন্ট কেনা বাকি</h3><div class="card flush">${needPay.slice(0, 6).map(x => `<div class="rowcard" onclick="go('adminsell',${x.id})">${avatar(x.name)}<div class="grow"><b>${esc(x.name)}</b><div class="mut">${x.shop_code} · লাইসেন্স ${x.license_status}</div></div><button class="btn sm fit" onclick="event.stopPropagation();go('adminsell',${x.id})">বিক্রি</button></div>`).join('')}</div>` : ''}
 <h3 style="margin:14px 0 8px">সব দোকান (পূর্ণ অ্যাক্সেস)</h3>${sh.length ? `<div class="card flush">${sh.map(x => `<div class="rowcard" onclick="go('adminshopview',${x.id})">${avatar(x.name)}<div class="grow"><b>${esc(x.name)}</b>${x.is_demo ? ' <span class="badge yellow fit">ডেমো</span>' : ''}<div class="mut">${x.shop_code} · ${esc(x.owner || '—')}${x.is_demo ? ' · রিয়েল ইউজার এলে মুছে যাবে' : ''}</div></div><button class="btn sm fit" onclick="event.stopPropagation();openShop(${x.id})">খুলুন</button></div>`).join('')}</div>` : '<div class="empty">কোনো দোকান নেই।</div>'}
 <h3 style="margin:14px 0 8px">সাম্প্রতিক অ্যাকাউন্ট পেমেন্ট</h3>${pays.length ? `<div class="card flush">${pays.map(p => `<div class="rowcard" onclick="go('adminlic')"><div class="grow"><b>${esc(p.shop_name)}</b><div class="mut">${p.shop_code} · ${esc(p.method)} · ${esc(p.reference)}</div></div><div style="text-align:right"><b>${tk(p.amount_minor)}</b><div><span class="badge ${p.status === 'verified' ? '' : p.status === 'rejected' ? 'red' : 'yellow'} fit">${{ pending: 'অপেক্ষা', verified: 'OK', rejected: 'বাতিল' }[p.status] || p.status}</span></div></div></div>`).join('')}</div>` : '<div class="empty">এখনো কোনো অ্যাকাউন্ট বিক্রি/পেমেন্ট নেই।</div>'}`, null, { menu: 1, logo: 1 });
  },
  async adminusers() {
    const users = await G('/api/admin/users'), s = await G('/api/admin/summary');
    const q = (S.arg && typeof S.arg === 'string') ? S.arg : '';
    const filt = (role) => {
      let L = users;
      if (role && role !== 'all') L = L.filter(u => u.role === role);
      if (q) { const n = q.toLowerCase(); L = L.filter(u => (u.username + ' ' + (u.display_name || '') + ' ' + (u.shop_name || '') + ' ' + (u.shop_code || '')).toLowerCase().includes(n)); }
      return L;
    };
    const role = (S._ur || 'all');
    const L = filt(role);
    const last = (u) => u.last_login_at ? dd(u.last_login_at) + ' ' + bn(new Date(u.last_login_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : 'কখনো লগইন নেই';
    shell('অ্যাপ ইউজার', `<div class="stat3"><div class="st s-g">মোট<b>${bn(s.users_total || 0)}</b></div><div class="st s-b">অনলাইন<b>${bn(s.users_online || 0)}</b></div><div class="st s-o">আজ লগইন (জন)<b>${bn(s.logins_today || 0)}</b></div></div>
 <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap">
 <button class="btn sm ${role === 'all' ? '' : 'alt'} fit" onclick="S._ur='all';go('adminusers')">সব</button>
 <button class="btn sm ${role === 'shop_owner' ? '' : 'alt'} fit" onclick="S._ur='shop_owner';go('adminusers')">মালিক ${bn(s.users_owners || 0)}</button>
 <button class="btn sm ${role === 'customer' ? '' : 'alt'} fit" onclick="S._ur='customer';go('adminusers')">কাস্টমার ${bn(s.users_customers || 0)}</button>
 <button class="btn sm ${role === 'super_admin' ? '' : 'alt'} fit" onclick="S._ur='super_admin';go('adminusers')">অ্যাডমিন ${bn(s.users_admins || 0)}</button></div>
 <div class="ifield">${ic('search')}<input id="uq" placeholder="নাম / ইউজারনেম / দোকান খুঁজুন..." value="${esc(q)}"></div>
 <div class="card flush">${L.length ? L.map(u => `<div class="rowcard"><div class="grow"><b>${esc(u.display_name || u.username)}</b>
 <div class="mut">@${esc(u.username)} · ${ROLEBN[u.role] || u.role}${u.shop_code ? ' · ' + esc(u.shop_code) + ' ' + esc(u.shop_name || '') : ''}</div>
 <div class="mut">শেষ লগইন: ${last(u)}</div></div>
 <span class="badge ${u.online ? '' : 'yellow'} fit">${u.online ? 'অনলাইন' : 'অফলাইন'}</span></div>`).join('') : '<div class="empty">কোনো ইউজার নেই।</div>'}</div>`, 'admin');
    $('#uq').oninput = () => { clearTimeout(window._uq); window._uq = setTimeout(() => go('adminusers', $('#uq').value.trim()), 280); };
  },
  async adminshops() {
    const stF = S._ss || 'all', licF = S._sl || 'all', q = typeof S.arg === 'string' ? S.arg : (S._sq || '');
    S._sq = q;
    const params = new URLSearchParams(); if (stF !== 'all') params.set('status', stF); if (licF !== 'all') params.set('license', licF); if (q) params.set('q', q);
    const sh = await G('/api/admin/shops' + (params.toString() ? '?' + params : ''));
    const stBn = { active: 'সক্রিয়', pending: 'অপেক্ষমাণ', suspended: 'স্থগিত' };
    const licBn = { unpaid: 'কেনা হয়নি', active: 'সক্রিয়', expired: 'মেয়াদ শেষ' };
    shell('দোকান অ্যাকাউন্ট', `<button class="btn mint" onclick="go('adminnewshop')">${ic('plus')} অ্যাডমিন থেকে দোকান তৈরি</button>
 <div class="row" style="gap:6px;margin:10px 0;flex-wrap:wrap">
 <button class="btn sm ${stF === 'all' ? '' : 'alt'} fit" onclick="S._ss='all';go('adminshops',S._sq)">সব</button>
 <button class="btn sm ${stF === 'pending' ? '' : 'alt'} fit" onclick="S._ss='pending';go('adminshops',S._sq)">পেন্ডিং</button>
 <button class="btn sm ${stF === 'active' ? '' : 'alt'} fit" onclick="S._ss='active';go('adminshops',S._sq)">সক্রিয়</button>
 <button class="btn sm ${stF === 'suspended' ? '' : 'alt'} fit" onclick="S._ss='suspended';go('adminshops',S._sq)">স্থগিত</button>
 <button class="btn sm ${licF === 'unpaid' ? '' : 'alt'} fit" onclick="S._sl='unpaid';go('adminshops',S._sq)">কেনা বাকি</button>
 <button class="btn sm ${licF === 'expired' ? '' : 'alt'} fit" onclick="S._sl='expired';go('adminshops',S._sq)">মেয়াদ শেষ</button></div>
 <div class="ifield">${ic('search')}<input id="sq" placeholder="নাম / কোড / মালিক / মোবাইল..." value="${esc(q)}"></div>
 ${sh.length ? sh.map(s => `<div class="card"><div class="row sp-b"><b>${esc(s.name)}</b><span class="badge ${s.status} fit">${stBn[s.status] || s.status}</span>${s.is_demo ? ' <span class="badge yellow fit">ডেমো</span>' : ''}</div>
 <div class="mut">${s.shop_code} · মালিক: ${esc(s.owner || '—')} · ${esc(bn(s.phone))}${s.is_demo ? ' · রিয়েল ইউজার এলে অটো মুছে যাবে' : ''}<br>অ্যাকাউন্ট: ${s.license_type === 'lifetime' ? 'লাইফটাইম' : 'বার্ষিক'} / ${licBn[s.license_status] || s.license_status}${s.expires_at ? ' (' + dd(s.expires_at) + ')' : ''}</div>
 <div class="row noprint" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm" onclick="openShop(${s.id})">${ic('shop')} দোকান খুলুন</button>
 ${s.status !== 'active' ? `<button class="btn sm mint" onclick="setSt(${s.id},'active')">${s.status === 'pending' ? 'অনুমোদন' : 'চালু'}</button>` : `<button class="btn sm peach" onclick="setSt(${s.id},'suspended')">স্থগিত</button>`}
 ${s.status === 'pending' ? `<button class="btn sm red" onclick="rejShop(${s.id})">বাতিল</button>` : ''}
 <button class="btn sm mint" onclick="go('adminsell',${s.id})">${ic('wallet')} অ্যাকাউন্ট বিক্রি</button>
 <button class="btn sm alt" onclick="setTy(${s.id},'${s.license_type === 'lifetime' ? 'yearly' : 'lifetime'}')">→ ${s.license_type === 'lifetime' ? 'বার্ষিক' : 'লাইফটাইম'}</button>
 <button class="btn sm alt" onclick="rsOwner(${s.id})">রিসেট কোড</button>
 <button class="btn sm red" onclick="rmShop(${s.id},${JSON.stringify(s.name)},${JSON.stringify(s.shop_code)})">অ্যাপ থেকে সরান</button></div><div id="rc${s.id}"></div></div>`).join('') : '<div class="empty">কোনো দোকান নেই।</div>'}`, 'admin');
    $('#sq').oninput = () => { clearTimeout(window._sqt); window._sqt = setTimeout(() => { S._sq = $('#sq').value.trim(); go('adminshops', S._sq); }, 280); };
    window.setSt = (id, st) => tryDo(async () => {
      let reason = '';
      if (st === 'suspended') { reason = prompt('স্থগিত করার কারণ লিখুন'); if (reason == null) return; if (!String(reason).trim()) throw new Error('কারণ দিন'); }
      await P(`/api/admin/shops/${id}/status`, { status: st, reason }); go('adminshops', S._sq);
    });
    window.rejShop = id => tryDo(async () => {
      const reason = prompt('বাতিলের কারণ লিখুন (পেন্ডিং দোকান মুছে যাবে)'); if (reason == null) return;
      if (!confirm('নিশ্চিত? এই পেন্ডিং দোকান ও মালিক অ্যাকাউন্ট মুছে যাবে।')) return;
      await P(`/api/admin/shops/${id}/reject`, { reason }); msg('দোকান বাতিল হয়েছে', 1); go('adminshops', S._sq);
    });
    window.setTy = (id, t) => tryDo(async () => { await P(`/api/admin/shops/${id}/license-type`, { type: t }); go('adminshops', S._sq); });
    window.rsOwner = id => tryDo(async () => { const r = await P(`/api/admin/shops/${id}/reset-owner-password`); $('#rc' + id).innerHTML = `<div class="info" style="margin-top:8px">ইউজারনেম <b>${esc(r.username)}</b> — কোড: <b style="font-size:20px;letter-spacing:2px">${r.code}</b> (১ ঘণ্টা)</div>`; });
  },
  adminnewshop() {
    shell('নতুন দোকান তৈরি', `<div id="m"></div><div class="info">অ্যাডমিন সরাসরি দোকান মালিক অ্যাকাউন্ট তৈরি করতে পারেন।</div>
 ${field('sn', 'দোকানের নাম')}${field('ph', 'মোবাইল', 'tel')}${field('ad', 'ঠিকানা')}
 ${field('un', 'মালিক ইউজারনেম')}${field('pw', 'পাসওয়ার্ড (১০+)', 'password')}
 <label>লাইসেন্স ধরন</label><select id="ty"><option value="lifetime">লাইফটাইম</option><option value="yearly">বার্ষিক</option></select>
 <label class="check"><input type="checkbox" id="ac" checked> সাথে সাথে সক্রিয় করুন</label>
 <button class="btn" id="b">${ic('plus')} তৈরি করুন</button>`, 'adminshops');
    $('#b').onclick = () => tryDo(async () => {
      const r = await P('/api/admin/shops', { shop_name: v('sn'), phone: v('ph'), address: v('ad'), username: v('un'), password: v('pw'), license_type: v('ty'), activate: $('#ac').checked });
      $('#m').innerHTML = `<div class="good">${esc(r.message)} কোড: <b>${esc(r.shop_code)}</b> · ইউজার: <b>${esc(r.username)}</b></div>`;
      setTimeout(() => go('adminshops'), 1200);
    });
  },
  async adminshopview() {
    const id = S.arg, o = await G('/api/admin/shops/' + id + '/overview'), s = o.shop;
    shell('দোকান ওভারভিউ', `<div class="card"><div class="row sp-b"><b style="font-size:18px">${esc(s.name)}</b><span class="badge ${s.status} fit">${s.status}</span></div>
 <div class="mut">${s.shop_code} · মালিক: ${esc(s.owner || '—')} · ${esc(bn(s.phone))}<br>${esc(s.address || '')}<br>লাইসেন্স: ${s.license_type}/${s.license_status}</div>
 <button class="btn" style="margin-top:10px" onclick="openShop(${s.id})">${ic('shop')} পূর্ণ অ্যাক্সেসে দোকান খুলুন</button>
 <button class="btn red" style="margin-top:8px" onclick="rmShop(${s.id},${JSON.stringify(s.name)},${JSON.stringify(s.shop_code)})">অ্যাপ থেকে সরান</button></div>
 ${stat3(['কাস্টমার', bn(o.customer_count), 's-g'], ['মেমো', bn(o.memos), 's-b'], ['মোট বাকি', tk(o.total_due), 's-r'])}
 <div class="stat2"><div class="st s-g">আজকের কাজ<b>${tk(o.today_charges)}</b></div><div class="st s-b">আজকের জমা<b>${tk(o.today_collections)}</b></div></div>
 <h3 style="margin:14px 0 8px">কাস্টমার খাতা</h3>${o.khatas.length ? `<div class="card flush">${o.khatas.map(c => `<div class="rowcard"><div class="grow"><b>${esc(c.owner_name)}</b><div class="mut">${esc(c.factory_name)} · ${c.customer_code}</div></div><b class="${c.current > 0 ? 'due' : 'ok'}">${tk(c.current)}</b></div>`).join('')}</div>` : '<div class="empty">কোনো কাস্টমার নেই।</div>'}`, 'adminshops');
  },
  async adminsell() {
    const id = S.arg, sh = (await G('/api/admin/shops')).find(x => x.id === id), px = (await G('/api/admin/payment-methods')).prices || {};
    if (!sh) return shell('অ্যাকাউন্ট বিক্রি', '<div class="err">দোকান পাওয়া যায়নি।</div>', 'adminshops');
    const sug = sh.license_type === 'yearly' ? px.yearly : px.lifetime;
    shell('অ্যাকাউন্ট বিক্রি', `<div id="m"></div><div class="card"><b>${esc(sh.name)}</b><div class="mut">${sh.shop_code} · মালিক: ${esc(sh.owner || '—')} · ${esc(bn(sh.phone))}<br>বর্তমান: ${sh.license_type}/${sh.license_status}</div></div>
 <div class="info">দোকান মালিকের কাছ থেকে টাকা নিয়ে এখানে অ্যাকাউন্ট সক্রিয় করুন। যাচাইকৃত পেমেন্ট হিসাবে সেভ হবে।</div>
 <label>অ্যাকাউন্ট ধরন</label><select id="ty"><option value="lifetime" ${sh.license_type === 'lifetime' ? 'selected' : ''}>লাইফটাইম (একবার)</option><option value="yearly" ${sh.license_type === 'yearly' ? 'selected' : ''}>বার্ষিক</option></select>
 ${field('am', 'নেওয়া টাকা (৳)', 'number', sug != null ? String(sug) : '', 'step="0.01" min="1"')}<label>মাধ্যম</label><select id="mt">${payOpts('cash')}</select>
 ${field('rf', 'রেফারেন্স / ট্রানজেকশন আইডি', 'text', 'SELL-' + sh.shop_code + '-' + Date.now().toString().slice(-6))}${field('nt', 'নোট (ঐচ্ছিক)')}
 <button class="btn" id="b">${ic('check')} টাকা নিয়ে অ্যাকাউন্ট চালু করুন</button>`, 'adminshops');
    $('#b').onclick = () => tryDo(async () => { const r = await P(`/api/admin/shops/${id}/sell-access`, { type: v('ty'), amount: v('am'), method: v('mt'), reference: v('rf'), note: v('nt') }); $('#m').innerHTML = `<div class="good">অ্যাকাউন্ট সক্রিয় হয়েছে${r.expires_at ? ' · মেয়াদ ' + dd(r.expires_at) : ' · লাইফটাইম'}।</div>`; setTimeout(() => go('adminshops'), 1200); });
  },
  async adminlic() {
    const st = S._lp || 'all', q = typeof S.arg === 'string' ? S.arg : (S._lq || '');
    S._lq = q;
    const params = new URLSearchParams(); if (st !== 'all') params.set('status', st); if (q) params.set('q', q);
    const L = await G('/api/admin/license-payments' + (params.toString() ? '?' + params : ''));
    const pending = L.filter(p => p.status === 'pending'), rest = L.filter(p => p.status !== 'pending');
    const card = p => `<div class="card"><div class="row sp-b"><b>${esc(p.shop_name)}</b><span class="badge ${p.status === 'verified' ? '' : p.status === 'rejected' ? 'red' : 'yellow'} fit">${{ pending: 'যাচাই বাকি', verified: 'যাচাইকৃত', rejected: 'বাতিল' }[p.status]}</span></div>
 <div class="mut">${p.shop_code} · ${tk(p.amount_minor)} · ${esc(PAYL[p.method] || p.method)} · ${esc(p.reference)}<br>${dd(p.created_at)}</div>
 ${p.status === 'pending' ? `<div class="row" style="margin-top:8px"><button class="btn sm" onclick="vf(${p.id},true)">${ic('check')} অ্যাকাউন্ট চালু</button><button class="btn sm red" onclick="vf(${p.id},false)">বাতিল</button></div>` : ''}</div>`;
    shell('অ্যাকাউন্ট পেমেন্ট যাচাই', `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">
 <button class="btn sm ${st === 'all' ? '' : 'alt'} fit" onclick="S._lp='all';go('adminlic',S._lq)">সব</button>
 <button class="btn sm ${st === 'pending' ? '' : 'alt'} fit" onclick="S._lp='pending';go('adminlic',S._lq)">অপেক্ষা</button>
 <button class="btn sm ${st === 'verified' ? '' : 'alt'} fit" onclick="S._lp='verified';go('adminlic',S._lq)">যাচাইকৃত</button>
 <button class="btn sm ${st === 'rejected' ? '' : 'alt'} fit" onclick="S._lp='rejected';go('adminlic',S._lq)">বাতিল</button></div>
 <div class="ifield">${ic('search')}<input id="lq" placeholder="দোকান / রেফারেন্স খুঁজুন..." value="${esc(q)}"></div>
 ${pending.length && st !== 'verified' && st !== 'rejected' ? `<div class="warn">${bn(pending.length)} টি পেমেন্ট যাচাই করুন।</div>${pending.map(card).join('')}` : (st === 'pending' || st === 'all' ? '<div class="good">নতুন কোনো পেমেন্ট অপেক্ষমাণ নেই।</div>' : '')}
 ${rest.length ? `<h3 style="margin:16px 0 8px">পেমেন্ট তালিকা</h3>${rest.map(card).join('')}` : (st !== 'pending' && !pending.length ? '<div class="empty">কোনো পেমেন্ট নেই।</div>' : '')}`, 'admin');
    $('#lq').oninput = () => { clearTimeout(window._lqt); window._lqt = setTimeout(() => { S._lq = $('#lq').value.trim(); go('adminlic', S._lq); }, 280); };
    window.vf = (id, a) => tryDo(async () => { await P(`/api/admin/license-payments/${id}/verify`, { accept: a }); go('adminlic', S._lq); });
  },
  async adminrev() {
    const from = S._rf || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const to = S._rt || today();
    const r = await G(`/api/admin/revenue?from=${from}&to=${to}`);
    shell('লাইসেন্স আয় রিপোর্ট', `<div class="row"><div class="dr" style="flex:1;margin:0">${ic('calendar')}<input id="rf" type="date" value="${from}" style="border:0;margin:0;padding:10px 0"></div><div class="dr" style="flex:1;margin:0">${ic('calendar')}<input id="rt" type="date" value="${to}" style="border:0;margin:0;padding:10px 0"></div></div>
 <button class="btn sm mint" id="go" style="margin:8px 0">দেখুন</button>
 <button class="btn sm alt" id="csv">CSV ডাউনলোড</button>
 <div class="stat2" style="margin-top:10px"><div class="st solid-g">মোট আয়<b>${tk(r.total_minor)}</b></div><div class="st solid-b">পেমেন্ট সংখ্যা<b>${bn(r.count)}</b></div></div>
 <h3 style="margin:14px 0 8px">মাধ্যম অনুযায়ী</h3>${r.by_method.length ? `<div class="card flush">${r.by_method.map(m => `<div class="rowcard"><div class="grow"><b>${esc(PAYL[m.method] || m.method)}</b></div><b>${tk(m.amount_minor)}</b></div>`).join('')}</div>` : '<div class="empty">নেই</div>'}
 <h3 style="margin:14px 0 8px">দোকান অনুযায়ী</h3>${r.by_shop.length ? `<div class="card flush">${r.by_shop.map(s => `<div class="rowcard"><div class="grow"><b>${esc(s.shop_name)}</b><div class="mut">${s.shop_code} · ${bn(s.count)} টি</div></div><b>${tk(s.amount_minor)}</b></div>`).join('')}</div>` : '<div class="empty">নেই</div>'}
 <h3 style="margin:14px 0 8px">বিস্তারিত</h3>${r.rows.length ? `<div class="tblw"><table class="tbl"><tr><th>তারিখ</th><th>দোকান</th><th>মাধ্যম</th><th class="n">টাকা</th></tr>${r.rows.map(x => `<tr><td>${dd(x.created_at)}</td><td>${esc(x.shop_code)}</td><td>${esc(PAYL[x.method] || x.method)}</td><td class="n">${tk(x.amount_minor)}</td></tr>`).join('')}</table></div>` : '<div class="empty">এই সময়ে কোনো আয় নেই।</div>'}`, 'admin');
    $('#go').onclick = () => { S._rf = v('rf'); S._rt = v('rt'); go('adminrev'); };
    $('#csv').onclick = () => download(`/api/admin/revenue.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, `revenue-${from}_${to}.csv`);
  },
  async adminnotice() {
    const L = await G('/api/admin/notices');
    shell('নোটিস / ব্রডকাস্ট', `<div id="m"></div><div class="card"><b>নতুন নোটিস</b>
 ${field('nt', 'শিরোনাম')}${field('nb', 'বার্তা')}
 <label>লেভেল</label><select id="nl"><option value="info">তথ্য</option><option value="warn">সতর্কতা</option><option value="error">জরুরি</option></select>
 <label>কাদের জন্য</label><select id="na"><option value="shop_owner">দোকান মালিক</option><option value="all">সবাই (মালিক)</option></select>
 ${field('ne', 'মেয়াদ শেষ (ঐচ্ছিক)', 'date', '')}
 <button class="btn" id="ns">পাঠান / সেভ</button></div>
 <h3 style="margin:14px 0 8px">সেভ করা নোটিস</h3>${L.length ? L.map(n => `<div class="card"><div class="row sp-b"><b>${esc(n.title)}</b><span class="badge ${n.active ? '' : 'yellow'} fit">${n.active ? 'চালু' : 'বন্ধ'}</span></div>
 <div class="${n.level === 'error' ? 'err' : n.level === 'warn' ? 'warn' : 'info'}" style="margin:8px 0">${esc(n.body)}</div>
 <div class="mut">${dd(n.created_at)}${n.expires_at ? ' · মেয়াদ ' + dd(n.expires_at) : ''}</div>
 <div class="row" style="margin-top:8px"><button class="btn sm mint" onclick="tgN(${n.id})">${n.active ? 'বন্ধ' : 'চালু'}</button><button class="btn sm red" onclick="delN(${n.id})">মুছুন</button></div></div>`).join('') : '<div class="empty">কোনো নোটিস নেই।</div>'}`, 'admin');
    $('#ns').onclick = () => tryDo(async () => {
      await P('/api/admin/notices', { title: v('nt'), body: v('nb'), level: v('nl'), audience: v('na'), expires_at: v('ne') || null });
      msg('নোটিস সেভ হয়েছে', 1); go('adminnotice');
    });
    window.tgN = id => tryDo(async () => { await P('/api/admin/notices/' + id + '/toggle'); go('adminnotice'); });
    window.delN = id => { if (confirm('নোটিস মুছবেন?')) tryDo(async () => { await P('/api/admin/notices/' + id + '/delete'); go('adminnotice'); }); };
  },
  async adminmail() {
    const c = await G('/api/admin/mail');
    shell('ইমেইল / OTP', `<div id="m"></div>
 <div class="info">${c.configured ? 'SMTP চালু — পাসওয়ার্ড ভুলে গেলে ইমেইলে ৬ সংখ্যার OTP যাবে।' : 'SMTP সেট করলে ইউজার প্রোফাইলের ইমেইলে OTP পাবে। এখনো বন্ধ থাকলে ম্যানুয়াল রিসেট কোডই কাজ করবে।'}
 ${c.env_override ? '<br><b>MAIL_HOST env সেট আছে</b> — এখান থেকে বদলানো যাবে না।' : ''}</div>
 <div class="card"><b>SMTP সেটিংস</b>
 ${field('mh', 'SMTP হোস্ট', 'text', c.host || '', 'placeholder="smtp.gmail.com"', 'send')}
 <div class="row">${field('mp', 'পোর্ট', 'number', c.port || '587', 'placeholder="587"')}<label class="check" style="margin-top:22px"><input type="checkbox" id="ms" ${c.secure ? 'checked' : ''}> SSL (৪৬৫)</label></div>
 ${field('mu', 'SMTP ইউজার / ইমেইল', 'text', c.user || '', 'placeholder="you@gmail.com"', 'user')}
 ${field('mw', 'SMTP পাসওয়ার্ড / App Password', 'password', '', `placeholder="${c.has_pass ? '•••••••• (খালি রাখলে আগেরটাই থাকবে)' : 'App Password'}"`, 'lock')}
 ${field('mf', 'From ইমেইল', 'email', c.from || '', 'placeholder="you@gmail.com"', 'send')}
 <button class="btn" id="sv" ${c.env_override ? 'disabled' : ''}>সেভ করুন</button></div>
 <div class="card" style="margin-top:12px"><b>টেস্ট মেইল</b>
 ${field('tt', 'প্রাপক ইমেইল', 'email', c.user || c.from || S.me.email || '', '', 'send')}
 <button class="btn mint" id="ts">${ic('send')} টেস্ট পাঠান</button>
 <div class="mut" style="margin-top:8px;line-height:1.55">Gmail: Google Account → Security → App passwords। পোর্ট ৫৮৭ (STARTTLS) বা ৪৬৫ (SSL)।</div></div>`, 'admin');
    $('#sv').onclick = () => tryDo(async () => {
      const r = await U('/api/admin/mail', { host: v('mh'), port: v('mp'), user: v('mu'), pass: v('mw'), from: v('mf'), secure: $('#ms').checked });
      msg(r.configured ? 'মেইল সেভ — OTP চালু' : 'সেভ হয়েছে (SMTP এখনো অসম্পূর্ণ)', 1);
      go('adminmail');
    });
    $('#ts').onclick = () => tryDo(async () => {
      const r = await P('/api/admin/mail/test', { to: v('tt') });
      $('#m').innerHTML = `<div class="good">টেস্ট মেইল পাঠানো হয়েছে: <b>${esc(r.to)}</b></div>`;
      msg('টেস্ট মেইল OK', 1);
    });
  },
  async adminpay() {
    const d = await G('/api/admin/payment-methods'), list = d.methods || [], prices = d.prices || {};
    const form = (m = {}) => `<div class="card" id="pf"><b>${m.id ? 'মেথড এডিট' : 'নতুন পেমেন্ট মেথড'}</b>
 <label>মাধ্যম</label><select id="pm">${['bkash', 'nagad', 'rocket', 'upay', 'bank', 'cash'].map(k => `<option value="${k}" ${m.method === k ? 'selected' : ''}>${PAYL[k]}</option>`).join('')}</select>
 ${field('pl', 'লেবেল', 'text', m.label || '')}${field('pn', 'অ্যাকাউন্ট নাম', 'text', m.account_name || '')}${field('pnum', 'নম্বর / অ্যাকাউন্ট নং', 'text', m.account_number || '')}
 ${field('pd', 'টাইপ/বিবরণ (Personal/Agent/ব্যাংক নাম)', 'text', m.details || '')}${field('pi', 'নির্দেশনা', 'text', m.instructions || '')}
 <label class="check"><input type="checkbox" id="pa" ${m.active !== 0 ? 'checked' : ''}> সক্রিয় (দোকান মালিক দেখতে পাবে)</label>
 <div class="row"><button class="btn" id="ps">${m.id ? 'আপডেট' : 'যোগ করুন'}</button>${m.id ? '<button class="btn alt" id="pc">বাতিল</button>' : ''}</div></div>`;
    const rows = list.length ? list.map(m => `<div class="card"><div class="row sp-b"><div><b>${esc(m.label || PAYL[m.method])}</b> <span class="badge ${m.active ? '' : 'yellow'} fit">${m.active ? 'চালু' : 'বন্ধ'}</span>
 <div class="mut">${esc(PAYL[m.method] || m.method)}${m.account_number ? ' · ' + esc(m.account_number) : ''}${m.account_name ? ' · ' + esc(m.account_name) : ''}</div>
 ${m.instructions ? `<div class="mut">${esc(m.instructions)}</div>` : ''}</div></div>
 <div class="row" style="margin-top:8px"><button class="btn sm mint" onclick="edPay(${m.id})">এডিট</button><button class="btn sm ${m.active ? 'peach' : ''}" onclick="tgPay(${m.id},${m.active ? 0 : 1})">${m.active ? 'বন্ধ' : 'চালু'}</button><button class="btn sm red" onclick="delPay(${m.id})">মুছুন</button></div></div>`).join('') : '<div class="empty">এখনো কোনো মেথড নেই।</div>';
    shell('পেমেন্ট মেথড', `<div id="m"></div><div class="card"><b>লাইসেন্স মূল্য</b><div class="row" style="margin-top:8px">${field('prl', 'লাইফটাইম (৳)', 'number', String(prices.lifetime ?? ''), 'step="1" min="0"')}${field('pry', 'বার্ষিক (৳)', 'number', String(prices.yearly ?? ''), 'step="1" min="0"')}</div><button class="btn sm mint" id="svp">মূল্য সেভ</button></div>
 <div class="info" style="font-size:13px">bKash/Nagad/ব্যাংক নম্বর সেট করলে দোকান মালিক লাইসেন্স কেনার পেজে দেখতে পাবে। গেটওয়ে নেই — শুধু নম্বর ও রেকর্ড।</div>
 <div id="editbox">${form()}</div><h3 style="margin:14px 0 8px">সেভ করা মেথড</h3>${rows}`, 'admin');
    $('#svp').onclick = () => tryDo(async () => { await U('/api/admin/pricing', { lifetime: v('prl'), yearly: v('pry') }); msg('মূল্য সেভ হয়েছে', 1); go('adminpay'); });
    const bindForm = (m) => {
      $('#editbox').innerHTML = form(m || {});
      $('#ps').onclick = () => tryDo(async () => {
        const body = { method: v('pm'), label: v('pl'), account_name: v('pn'), account_number: v('pnum'), details: v('pd'), instructions: v('pi'), active: $('#pa').checked };
        if (m?.id) await U('/api/admin/payment-methods/' + m.id, body); else await P('/api/admin/payment-methods', body);
        msg('পেমেন্ট মেথড সেভ হয়েছে', 1); go('adminpay');
      });
      if ($('#pc')) $('#pc').onclick = () => { $('#editbox').innerHTML = form(); bindForm(null); };
    };
    bindForm(null);
    window.edPay = id => { const m = list.find(x => x.id === id); bindForm(m); window.scrollTo(0, 0); };
    window.tgPay = (id, active) => tryDo(async () => { const m = list.find(x => x.id === id); await U('/api/admin/payment-methods/' + id, { ...m, active: !!active }); go('adminpay'); });
    window.delPay = id => { if (confirm('এই পেমেন্ট মেথড মুছে ফেলবেন?')) tryDo(async () => { await P('/api/admin/payment-methods/' + id + '/delete'); go('adminpay'); }); };
  },
  async adminprofile() {
    shell('সুপার অ্যাডমিন প্রোফাইল', `<div class="admin-hero"><div class="profile" style="margin:0;background:transparent;padding:0;cursor:pointer" onclick="go('profile')">${meAv(56)}<div><b style="font-size:20px">${esc(meName())}</b><div style="opacity:.85">Super Admin · সব অ্যাক্সেস</div></div></div></div>
 <div class="card" style="margin-top:12px"><b>পূর্ণ নিয়ন্ত্রণ</b><div class="mut" style="margin-top:6px;line-height:1.6">আপনি সব দোকানের অ্যাকাউন্ট বিক্রি/অনুমোদন করতে পারবেন এবং যেকোনো দোকান <b>খুলে</b> তার খাতা, কাস্টমার, মেমো, জমা, রিপোর্ট ও সেটিংসে পূর্ণ অ্যাক্সেস পাবেন।</div></div>
 <div class="menu m15"><div class="rowcard" onclick="go('profile')">${ic('user')}<div class="grow">প্রোফাইল এডিট / ছবি</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminshops')">${ic('shop')}<div class="grow">দোকান অ্যাকাউন্ট তালিকা</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminusers')">${ic('users')}<div class="grow">অ্যাপ ইউজার / অনলাইন</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminlic')">${ic('wallet')}<div class="grow">কেনার পেমেন্ট যাচাই</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminrev')">${ic('chart')}<div class="grow">লাইসেন্স আয় রিপোর্ট</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminpay')">${ic('card')}<div class="grow">পেমেন্ট মেথড / মূল্য</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminmail')">${ic('send')}<div class="grow">ইমেইল / OTP (SMTP)</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminnotice')">${ic('bell')}<div class="grow">নোটিস ব্রডকাস্ট</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('setpass')">${ic('lock')}<div class="grow">পাসওয়ার্ড পরিবর্তন</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard" onclick="go('adminbk')">${ic('backup')}<div class="grow">ব্যাকআপ</div><span class="ch">${ic('chev')}</span></div>
 <div class="rowcard logout" onclick="logout()">${ic('logout')}<div class="grow">লগআউট</div></div></div>`, 'admin', { logo: 1 });
  },
  async adminlogs() {
    const q = typeof S.arg === 'string' ? S.arg : (S._aq || '');
    S._aq = q;
    const L = await G('/api/admin/audit-logs' + (q ? '?q=' + encodeURIComponent(q) : ''));
    shell('অডিট লগ', `<div class="ifield">${ic('search')}<input id="aq" placeholder="ঘটনা / ইউজার / কারণ খুঁজুন..." value="${esc(q)}"></div>
 ${L.length ? `<div class="tblw"><table class="tbl"><tr><th>সময়</th><th>ইউজার</th><th>ঘটনা</th><th>বিবরণ</th></tr>${L.map(l => `<tr><td>${esc(l.at)}</td><td>${esc(l.username || '-')}</td><td>${esc(l.action)}</td><td style="white-space:normal;min-width:220px">${esc((l.reason ? l.reason + ' | ' : '') + (l.old_value || '') + ' → ' + (l.new_value || ''))}</td></tr>`).join('')}</table></div>` : '<div class="empty">কোনো লগ নেই।</div>'}`, 'admin');
    $('#aq').oninput = () => { clearTimeout(window._aqt); window._aqt = setTimeout(() => { S._aq = $('#aq').value.trim(); go('adminlogs', S._aq); }, 280); };
  },
  async adminbk() {
    const L = await G('/api/admin/backups'); shell('ব্যাকআপ', `<div id="m"></div><button class="btn" id="b">${ic('backup')} এখনই ব্যাকআপ নিন (যাচাইসহ)</button><div style="margin-top:12px">${L.length ? L.map(b => `<div class="card" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1;font-size:14px;word-break:break-all">${esc(b.name)}<div class="mut">${bn(Math.round(b.size / 1024))} KB</div></div><button class="btn sm mint" onclick="vb('${esc(b.name)}')">যাচাই</button><button class="btn sm alt" onclick="dlB('${esc(b.name)}')">${ic('download')} ডাউনলোড</button></div>`).join('') : '<div class="empty">কোনো ব্যাকআপ নেই।</div>'}</div><div class="info" style="font-size:13px">রিস্টোর: সার্ভার বন্ধ করে <code>node scripts/restore.js data/backups/&lt;ফাইল&gt;</code></div>`, 'admin');
    $('#b').onclick = () => tryDo(async () => { const r = await P('/api/admin/backup'); msg(`ব্যাকআপ তৈরি ও যাচাই সম্পন্ন: ${r.name} (${bn(r.shops)} দোকান, ${bn(r.memos)} মেমো)`, 1); setTimeout(() => go('adminbk'), 1500); });
    window.vb = n => tryDo(async () => { const r = await P('/api/admin/backups/verify', { name: n }); msg(`ঠিক আছে ✓ ${bn(r.shops)} দোকান, ${bn(r.users)} ইউজার, ${bn(r.memos)} মেমো, ${bn(r.payments)} পেমেন্ট • sha256 ${r.sha256.slice(0, 12)}`, 1); });
    window.dlB = n => download('/api/admin/backups/' + encodeURIComponent(n), n);
  },
  more() {
    const r = roleOf(), L = { shop_owner: [['profile', 'user', 'আমার প্রোফাইল'], ['home', 'home', 'হোম'], ['memos', 'doc', 'কাজের মেমো'], ['customers', 'users', 'কাস্টমার'], ['payment', 'wallet', 'পেমেন্ট'], ['reports', 'chart', 'রিপোর্ট'], ['settings', 'settings', 'সেটিংস']], customer: [['profile', 'user', 'আমার প্রোফাইল'], ['mine', 'home', 'হোম'], ['mymemos', 'doc', 'কাজের মেমো'], ['mypay', 'wallet', 'পেমেন্ট ইতিহাস'], ['setpass', 'lock', 'পাসওয়ার্ড পরিবর্তন'], ['setabout', 'info', 'অ্যাপ সম্পর্কে']], super_admin: [['profile', 'user', 'আমার প্রোফাইল'], ['admin', 'dash', 'ড্যাশবোর্ড'], ['adminshops', 'shop', 'দোকান অ্যাকাউন্ট'], ['adminusers', 'users', 'ইউজার'], ['adminlic', 'wallet', 'পেমেন্ট যাচাই'], ['adminrev', 'chart', 'আয় রিপোর্ট'], ['adminpay', 'card', 'পেমেন্ট মেথড'], ['adminmail', 'send', 'ইমেইল / OTP'], ['adminnotice', 'bell', 'নোটিস'], ['adminprofile', 'user', 'অ্যাডমিন প্যানেল'], ['adminlogs', 'shield', 'অডিট লগ'], ['adminbk', 'backup', 'ব্যাকআপ'], ['setpass', 'lock', 'পাসওয়ার্ড']] }[r];
    const code = r === 'customer' ? (S.me.phone || '') : S.me.shop ? S.me.shop.shop_code : 'SUPER ADMIN';
    const back = { shop_owner: 'home', customer: 'mine', super_admin: 'admin' }[r];
    const exit = (S.me?.role === 'super_admin' && S.actShop) ? `<div class="rowcard" onclick="exitShop()">${ic('back')}<div class="grow">অ্যাডমিন প্যানেলে ফিরুন</div></div>` : '';
    shell('ST BUSINESS LEDGER', `<div class="profile" style="cursor:pointer" onclick="go('profile')">${meAv(46)}<div><b style="font-size:18px">${esc(meName())}</b><div style="opacity:.8;font-size:14px">${esc(code)}${S.actShop ? ' · অ্যাডমিন অ্যাক্সেস' : ''}</div></div></div><div class="menu m15">${exit}${L.map(([a, i, t]) => `<div class="rowcard" onclick="go('${a}')">${ic(i)}<div class="grow">${t}</div><span class="ch">${ic('chev')}</span></div>`).join('')}<div class="rowcard logout" onclick="logout()">${ic('logout')}<div class="grow">লগআউট</div></div></div>`, back, { logo: 1 });
  },
};
async function logout() { try { await P('/api/logout'); } catch {} S = { me: null, csrf: '', view: 'login', arg: null, actShop: null }; render(); }
async function render() { try { const f = V[S.view]; if (!f) return go('login'); if (!['splash', 'login', 'ownerlogin', 'register', 'forgot'].includes(S.view) && !S.me) return V.login(); await f(); } catch (e) { if (S.me) shell('ত্রুটি', `<div class="err">${esc(e.message)}</div>`, S.actShop ? 'home' : 'more'); else console.error(e); } }
window.exitShop = () => tryDo(exitShop);
window.openShop = id => tryDo(() => enterShop(id));
window.rmShop = (id, name, code) => tryDo(async () => {
  const reason = prompt(`"${name}" অ্যাপ থেকে সরিয়ে দিলে মালিক/কাস্টমার লগইন ও সব খাতা মুছে যাবে।\nসরানোর কারণ লিখুন:`); if (reason == null) return;
  if (!String(reason).trim()) throw new Error('কারণ দিন');
  const conf = prompt(`নিশ্চিত করতে দোকানের কোড লিখুন: ${code}`); if (conf == null) return;
  if (String(conf).trim() !== code) throw new Error('কোড মিলছে না — সরানো হয়নি');
  if (!confirm('শেষবার নিশ্চিত? এটি আর ফেরত আনা যাবে না।')) return;
  await P(`/api/admin/shops/${id}/remove`, { reason: String(reason).trim(), confirm_name: code });
  if (S.actShop === id) { S.actShop = null; try { S.me = await G('/api/me'); S.csrf = S.me.csrf; } catch {} }
  msg(`"${name}" অ্যাপ থেকে সরানো হয়েছে`, 1); go('adminshops', S._sq || '');
});
(async () => { try { S.me = await G('/api/me'); S.csrf = S.me.csrf; go({ shop_owner: 'home', customer: 'mine', super_admin: 'admin' }[S.me.role]); } catch { go('splash'); } })();
