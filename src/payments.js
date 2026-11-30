'use strict';
// src/payments.js — top-up amounts, 10-minute reservations and bank-SMS auto-confirmation.
// Same idea as logistinger_bot: every user gets a slightly different exact amount, the SMS tells who paid.

const db = require('./db');
const { db: sql } = db;

const OPTIONS = [10000, 20000, 50000, 100000];
const MIN_CUSTOM = 3000;
const MAX_CUSTOM = 1000000;
const MAX_OFFSET = 99; // pay base, base-1 ... base-99 (bases are multiples of 1000, so ranges never overlap)
const RESERVE_MIN = parseInt(process.env.RESERVE_MIN || '10', 10);

sql.exec(`
  CREATE TABLE IF NOT EXISTS payments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    base       INTEGER,
    amount     INTEGER,
    status     TEXT DEFAULT 'pending', -- pending | paid | expired | cancelled
    expires_at INTEGER,
    created_at TEXT,
    paid_at    TEXT
  );
`);

// ── Shared registry with logistinger_bot (same card): each bot announces reserved amounts on a private ntfy topic ──
const SHARED = process.env.PAY_SHARED_TOPIC;
const BOT_NAME = 'slaydai';

/** Amounts other bots hold right now. Fails open (empty set) if ntfy is unreachable. */
async function foreignTaken() {
  const taken = new Map();
  if (!SHARED) return new Set();
  try {
    const res = await fetch(`https://ntfy.sh/${SHARED}/json?poll=1&since=30m`, { signal: AbortSignal.timeout(3000) });
    for (const line of (await res.text()).split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [amount, expires, bot] = (JSON.parse(line).message || '').split('|');
      if (bot && bot !== BOT_NAME) taken.set(Number(amount), Number(expires)); // later lines override: expires 0 = released
    }
  } catch (e) { console.log('[pay] shared registry unreachable:', e.message); }
  return new Set([...taken].filter(([, exp]) => exp > Date.now()).map(([a]) => a));
}

function announce(amount, expires) {
  if (!SHARED) return;
  fetch(`https://ntfy.sh/${SHARED}`, { method: 'POST', body: `${amount}|${expires}|${BOT_NAME}`, signal: AbortSignal.timeout(3000) })
    .catch(e => console.log('[pay] announce failed:', e.message));
}

const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Returns an Uzbek error text, or null when the custom amount is allowed. */
function customError(text) {
  const raw = String(text).replace(/[\s,.']/g, '');
  if (!/^\d+$/.test(raw)) return '🔴 Faqat raqam yozing. Masalan: <code>15000</code>';
  const n = Number(raw);
  if (n < MIN_CUSTOM) return `🔴 Minimal summa <b>${fmt(MIN_CUSTOM)} so'm</b>.`;
  if (n > MAX_CUSTOM) return `🔴 Maksimal summa <b>${fmt(MAX_CUSTOM)} so'm</b>.`;
  if (n % 1000) {
    return "🔴 Summa <b>000</b> bilan tugashi kerak (masalan 6000, 8000, 15000). 6545 yoki 8700 kabi summalar qabul qilinmaydi.";
  }
  return null;
}

function expireOld() {
  sql.prepare("UPDATE payments SET status='expired' WHERE status='pending' AND expires_at < ?").run(Date.now());
}

/** The user's live reservation for this base, else the first free slightly-lower amount. null if all taken. */
async function reserve(userId, base) {
  expireOld();
  const live = sql.prepare("SELECT * FROM payments WHERE user_id=? AND status='pending'").get(userId);
  if (live && live.base === base) return live;
  if (live) sql.prepare("UPDATE payments SET status='cancelled' WHERE id=?").run(live.id);
  const taken = await foreignTaken();
  for (const r of sql.prepare("SELECT amount FROM payments WHERE status IN ('pending','review')").all()) taken.add(r.amount);
  for (let off = 0; off <= MAX_OFFSET; off++) {
    if (taken.has(base - off)) continue;
    const r = sql.prepare('INSERT INTO payments (user_id, base, amount, expires_at, created_at) VALUES (?,?,?,?,?)')
      .run(userId, base, base - off, Date.now() + RESERVE_MIN * 60000, new Date().toISOString());
    announce(base - off, Date.now() + RESERVE_MIN * 60000);
    return sql.prepare('SELECT * FROM payments WHERE id=?').get(Number(r.lastInsertRowid));
  }
  return null;
}

function get(id) {
  expireOld();
  return sql.prepare('SELECT * FROM payments WHERE id=?').get(id);
}

function cancel(id, userId) {
  sql.prepare("UPDATE payments SET status='cancelled' WHERE id=? AND user_id=? AND status='pending'").run(id, userId);
}

function history(userId, limit = 10) {
  expireOld();
  return sql.prepare('SELECT * FROM payments WHERE user_id=? ORDER BY id DESC LIMIT ?').all(userId, limit);
}

/** Credits the base amount once; announces the release to the other bot. */
function markPaid(p) {
  sql.exec('BEGIN');
  try {
    const r = sql.prepare("UPDATE payments SET status='paid', paid_at=? WHERE id=? AND status IN ('pending','review','expired')").run(new Date().toISOString(), p.id);
    if (!r.changes) { sql.exec('ROLLBACK'); return null; }
    db.upsertUser(p.user_id, '', '', 0); // chat-only users may have no row yet; without it the credit is lost
    db.adjustUserBalance(p.user_id, p.base);
    sql.exec('COMMIT');
  } catch (e) { sql.exec('ROLLBACK'); throw e; }
  if (p.status !== 'expired') announce(p.amount, 0); // an expired amount may already belong to someone else
  return { ...p, status: 'paid' };
}

/** User sent a receipt photo: their live (or just-expired, <1h) payment goes to admin review. */
function receipt(userId) {
  expireOld();
  const p = sql.prepare("SELECT * FROM payments WHERE user_id=? AND status IN ('pending','expired') AND expires_at > ? ORDER BY id DESC LIMIT 1").get(userId, Date.now() - 3600000);
  if (p) sql.prepare("UPDATE payments SET status='review' WHERE id=?").run(p.id);
  return p ? { ...p, status: 'review' } : null;
}

function reject(id) {
  const r = sql.prepare("UPDATE payments SET status='rejected' WHERE id=? AND status='review'").run(id);
  return r.changes ? sql.prepare('SELECT * FROM payments WHERE id=?').get(id) : null;
}

/**
 * Notification text -> credits the payment whose reservation was live at the notification's own time.
 * opts.ts = when the bank/bot message was sent (ms); opts.id = unique message id (duplicates are ignored).
 */
function confirmText(text, opts = {}) {
  expireOld();
  const ts = opts.ts || Date.now();
  if (opts.id) {
    if (db.getSetting('seen:' + opts.id)) return null;
    db.setSetting('seen:' + opts.id, 1);
  }
  // shortcut: first reserved amount found wins; a balance equal to another user's amount could misfire
  let flat = String(text).replace(/(?<=\d)[ ,']+(?=\d{3}(?!\d))/g, '');
  // CardXabar alerts: only the "➕ amount" line is money received (other lines hold dates, card digits, balance)
  if (/💳|🟢|➕/.test(flat)) {
    const inc = flat.match(/➕\s*([\d ,.']+?)\s*UZS/i);
    if (!inc) return null;
    flat = inc[1].replace(/[ ,']/g, '');
  }
  for (const m of flat.matchAll(/(?<![\d.])(\d+)(?:\.\d{1,2})?(?!\d)/g)) {
    const p = sql.prepare(
      "SELECT * FROM payments WHERE amount=? AND (status='review' OR (status IN ('pending','expired') AND created_at <= ? AND expires_at >= ?)) ORDER BY id DESC"
    ).get(Number(m[1]), new Date(ts).toISOString(), ts);
    if (p) return markPaid(p);
  }
  return null;
}

/**
 * Listens to a private ntfy.sh topic: the phone's SMS-forward app POSTs the bank SMS there
 * (stable address, unlike the quick tunnel). onPaid(payment) is called after a match.
 */
function listenNtfy(topic, onPaid, log) {
  let stop = false;
  (async () => {
    while (!stop) {
      try {
        const since = db.getSetting('NTFY_SINCE') || '10m';
        const res = await fetch(`https://ntfy.sh/${topic}/json?since=${since}`);
        const dec = new TextDecoder();
        let buf = '';
        for await (const chunk of res.body) {
          buf += dec.decode(chunk, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i); buf = buf.slice(i + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line);
            if (ev.event !== 'message') continue;
            db.setSetting('NTFY_SINCE', ev.id);
            let text = ev.message || '', o = {};
            try { const j = JSON.parse(text); if (j && j.text) { text = j.text; o = { ts: j.ts || j.sentStamp, id: j.id }; } } catch {}
            const p = confirmText(text, o);
            log(`[pay] sms ${p ? 'matched ' + p.amount : 'no match'}`);
            if (p) await onPaid(p);
          }
        }
      } catch (e) { log('[pay] ntfy error:', e.message); }
      await new Promise(r => setTimeout(r, 5000));
    }
  })();
  return () => { stop = true; };
}

module.exports = { OPTIONS, MIN_CUSTOM, RESERVE_MIN, fmt, customError, reserve, get, cancel, history, confirmText, markPaid, receipt, reject, listenNtfy };
