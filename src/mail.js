'use strict';
const net = require('node:net');
const tls = require('node:tls');

class MailError extends Error {}

function envCfg() {
  return {
    host: process.env.MAIL_HOST || '',
    port: Number(process.env.MAIL_PORT || 587),
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || '',
    from: process.env.MAIL_FROM || process.env.MAIL_USER || '',
    secure: process.env.MAIL_SECURE === '1' || process.env.MAIL_PORT === '465',
  };
}

async function cfgFromDb(db) {
  const g = async (k) => {
    const r = await db.prepare('SELECT value FROM app_settings WHERE `key`=?').get(k);
    return r ? r.value : '';
  };
  const env = envCfg();
  const host = env.host || await g('mail_host');
  const portRaw = env.host ? env.port : ((await g('mail_port')) || env.port);
  const user = env.user || await g('mail_user');
  const pass = env.pass || await g('mail_pass');
  const fromDb = await g('mail_from');
  const secureDb = await g('mail_secure');
  const portDb = await g('mail_port');
  return {
    host,
    port: Number(portRaw || 587),
    user,
    pass,
    from: env.from || fromDb || env.user || user,
    secure: env.host ? env.secure : (secureDb === '1' || portDb === '465' || env.secure),
  };
}

function isConfigured(cfg) {
  return !!(cfg && cfg.host && cfg.from && (!cfg.user || cfg.pass));
}

function createReader(socket) {
  let buf = '';
  const wait = [];
  socket.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    while (true) {
      const lines = buf.split(/\r?\n/);
      if (lines.length < 2) break;
      let end = -1;
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) { end = i; break; }
      }
      if (end < 0) break;
      const msg = lines.slice(0, end + 1).join('\n');
      buf = lines.slice(end + 1).join('\n');
      if (wait.length) wait.shift()(msg);
    }
  });
  return () => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new MailError('মেইল সার্ভার থেকে উত্তর আসেনি')), 20000);
    wait.push((msg) => { clearTimeout(t); resolve(msg); });
    socket.once('error', (e) => { clearTimeout(t); reject(e); });
  });
}

async function expect(read, codes) {
  const raw = await read();
  const last = raw.split(/\r?\n/).filter(Boolean).pop() || '';
  const code = Number(last.slice(0, 3));
  const ok = Array.isArray(codes) ? codes.includes(code) : code === codes;
  if (!ok) throw new MailError('মেইল সার্ভার: ' + last.trim());
  return raw;
}

async function smtpSend(cfg, { to, subject, text }) {
  if (!isConfigured(cfg)) throw new MailError('ইমেইল সেটআপ করা নেই। অ্যাডমিন → ইমেইল/OTP এ SMTP দিন।');
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to).trim())) throw new MailError('প্রাপকের ইমেইল সঠিক নয়');
  to = String(to).trim().toLowerCase();

  const openSock = (opts) => new Promise((resolve, reject) => {
    const sock = opts.secure
      ? tls.connect({ host: opts.host, port: opts.port, servername: opts.host }, () => resolve(sock))
      : net.connect({ host: opts.host, port: opts.port }, () => resolve(sock));
    sock.setEncoding('utf8');
    sock.setTimeout(25000, () => { sock.destroy(); reject(new MailError('মেইল কানেক্ট timeout')); });
    sock.on('error', reject);
  });

  let socket = await openSock({ host: cfg.host, port: cfg.port || (cfg.secure ? 465 : 587), secure: !!cfg.secure });
  let read = createReader(socket);
  const w = (cmd) => socket.write(cmd + '\r\n');

  try {
    await expect(read, 220);
    w('EHLO st-ledger.local');
    await expect(read, 250);

    if (!cfg.secure) {
      w('STARTTLS');
      await expect(read, 220);
      socket = await new Promise((resolve, reject) => {
        const s = tls.connect({ socket, servername: cfg.host }, () => resolve(s));
        s.setEncoding('utf8');
        s.on('error', reject);
      });
      read = createReader(socket);
      w('EHLO st-ledger.local');
      await expect(read, 250);
    }

    if (cfg.user) {
      w('AUTH LOGIN');
      await expect(read, 334);
      w(Buffer.from(cfg.user).toString('base64'));
      await expect(read, 334);
      w(Buffer.from(cfg.pass).toString('base64'));
      await expect(read, 235);
    }

    w(`MAIL FROM:<${cfg.from}>`);
    await expect(read, 250);
    w(`RCPT TO:<${to}>`);
    await expect(read, 250);
    w('DATA');
    await expect(read, 354);

    const body = [
      `From: ST BUSINESS LEDGER <${cfg.from}>`,
      `To: <${to}>`,
      `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
      '.',
    ].join('\r\n');
    w(body);
    await expect(read, 250);
    w('QUIT');
    try { await expect(read, 221); } catch { /* ignore */ }
  } finally {
    try { socket.end(); } catch { /* ignore */ }
  }
  return { ok: true };
}

function maskEmail(email) {
  const [u, d] = String(email || '').split('@');
  if (!u || !d) return '***';
  return u.slice(0, Math.min(2, u.length)) + '***@' + d;
}

module.exports = { MailError, envCfg, cfgFromDb, isConfigured, smtpSend, maskEmail };
