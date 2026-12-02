'use strict';
// src/db.js — SQLite schema and helpers (uses built-in node:sqlite, Node 24+)

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, process.env.LOCAL_TEST === '1' ? 'test-bot.db' : 'bot.db');

const dbBackup = require('./dbBackup');

// Ensure data/ directory exists
fs.mkdirSync(DB_DIR, { recursive: true });

// Restore persistent cloud snapshot before opening SQLite (when DB_GIST_ID + DB_GIST_TOKEN are set)
dbBackup.restoreSync(DB_PATH);

const db = new DatabaseSync(DB_PATH);
dbBackup.attachBackup(db, DB_PATH);

// Enable WAL for better concurrency
db.exec('PRAGMA journal_mode=WAL;');
db.exec('PRAGMA foreign_keys=ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY,
    first_name TEXT,
    username   TEXT,
    balance    INTEGER DEFAULT 0,
    used_today INTEGER DEFAULT 0,
    day        TEXT,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    role       TEXT,
    text       TEXT,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS plans (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    json       TEXT,
    status     TEXT DEFAULT 'proposed',
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id          TEXT PRIMARY KEY,
    user_id     INTEGER,
    plan_id     INTEGER,
    kind        TEXT,
    status      TEXT DEFAULT 'queued',
    file_path   TEXT,
    error       TEXT,
    created_at  TEXT,
    finished_at TEXT
  );

  CREATE TABLE IF NOT EXISTS attachments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    name       TEXT,
    path       TEXT,
    mime       TEXT,
    size       INTEGER,
    created_at TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT
  );
`);

try {
  db.exec('ALTER TABLE messages ADD COLUMN attachment_ids TEXT');
} catch {
  // Column already exists — ignore
}

// Migration: add charged column to messages if not present
try {
  db.exec('ALTER TABLE messages ADD COLUMN charged INTEGER DEFAULT 0');
} catch {
  // Column already exists — ignore
}

// Migration: add tier column to jobs if not present ('ordinary' | 'premium')
try {
  db.exec('ALTER TABLE jobs ADD COLUMN tier TEXT');
} catch {
  // Column already exists — ignore
}

// Migration: what a job cost (so'm) and whether that money was given back
for (const col of ['price INTEGER DEFAULT 0', 'refunded INTEGER DEFAULT 0']) {
  try { db.exec('ALTER TABLE jobs ADD COLUMN ' + col); } catch { /* already there */ }
}

// Migration: referrals table and columns
db.exec(`
  CREATE TABLE IF NOT EXISTS referrals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    referrer_id INTEGER NOT NULL,
    referred_id INTEGER NOT NULL UNIQUE,
    created_at  TEXT NOT NULL
  );
`);

for (const col of ['referred_by INTEGER', 'referral_credits INTEGER DEFAULT 0']) {
  try { db.exec('ALTER TABLE users ADD COLUMN ' + col); } catch { /* already there */ }
}

try {
  db.exec('ALTER TABLE jobs ADD COLUMN used_ref_credit INTEGER DEFAULT 0');
} catch { /* already there */ }

// ── Users ───────────────────────────────────────────────────────────────────

const stmtGetUser    = db.prepare('SELECT * FROM users WHERE id = ?');
const stmtInsertUser = db.prepare(`
  INSERT INTO users (id, first_name, username, balance, used_today, day, created_at)
  VALUES (?, ?, ?, ?, 0, ?, ?)
`);
const stmtUpdateUser = db.prepare(`
  UPDATE users SET first_name=?, username=?, balance=?, used_today=?, day=? WHERE id=?
`);

function getUser(id) {
  return stmtGetUser.get(id) || null;
}

function upsertUser(id, firstName, username, defaultBalance) {
  const now   = new Date().toISOString();
  const today = getTashkentDate();
  const existing = stmtGetUser.get(id);
  if (!existing) {
    stmtInsertUser.run(id, firstName || '', username || '', defaultBalance ?? 0, today, now);
    return stmtGetUser.get(id);
  }
  // Update name/username in case they changed, keep balance and used_today
  stmtUpdateUser.run(
    firstName || existing.first_name,
    username  || existing.username,
    existing.balance,
    existing.used_today,
    existing.day,
    id
  );
  return stmtGetUser.get(id);
}

function updateUserBalance(id, balance) {
  db.prepare('UPDATE users SET balance=? WHERE id=?').run(balance, id);
}

function incrementUsedToday(id) {
  db.prepare('UPDATE users SET used_today=used_today+1 WHERE id=?').run(id);
}

function resetDayIfNeeded(id) {
  const user = stmtGetUser.get(id);
  if (!user) return null;
  const today = getTashkentDate();
  if (user.day !== today) {
    db.prepare('UPDATE users SET used_today=0, day=? WHERE id=?').run(today, id);
    return stmtGetUser.get(id);
  }
  return user;
}

// ── Messages ────────────────────────────────────────────────────────────────

const stmtInsertMsg = db.prepare(`
  INSERT INTO messages (user_id, role, text, created_at, attachment_ids) VALUES (?, ?, ?, ?, ?)
`);
const HISTORY_DAYS = 7; // chat history the student sees (and the model remembers) is the last seven days
const stmtGetHistory = db.prepare(`
  SELECT role, text, created_at, attachment_ids FROM messages WHERE user_id=? AND created_at >= ? ORDER BY id DESC LIMIT 200
`);

function pruneOldHistory() {
  try {
    const cutoff = new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString();
    db.prepare('DELETE FROM messages WHERE created_at < ?').run(cutoff);
    const oldJobs = db.prepare('SELECT file_path FROM jobs WHERE created_at < ?').all(cutoff);
    for (const j of oldJobs) {
      if (j.file_path && fs.existsSync(j.file_path)) {
        try { fs.unlinkSync(j.file_path); } catch { /* ignore */ }
      }
    }
    db.prepare('DELETE FROM jobs WHERE created_at < ?').run(cutoff);
    db.prepare('DELETE FROM attachments WHERE created_at < ?').run(cutoff);
  } catch (err) {
    console.error('[db] pruneOldHistory failed:', err.message);
  }
}

function addMessage(userId, role, text, attachmentIds) {
  const ids = attachmentIds && attachmentIds.length ? JSON.stringify(attachmentIds) : null;
  stmtInsertMsg.run(userId, role, text, new Date().toISOString(), ids);
}

// ── Attachments ─────────────────────────────────────────────────────────────

function addAttachment(userId, name, filePath, mime, size) {
  return Number(db.prepare(
    'INSERT INTO attachments (user_id, name, path, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(userId, name, filePath, mime, size, new Date().toISOString()).lastInsertRowid);
}

/** Attachments by id, only those owned by userId (input order kept). */
function getAttachments(userId, ids) {
  const out = [];
  for (const id of ids || []) {
    const row = Number.isInteger(id) ? db.prepare('SELECT * FROM attachments WHERE id=? AND user_id=?').get(id, userId) : null;
    if (row) out.push(row);
  }
  return out;
}

/** Attachment ids the user sent in messages since an ISO timestamp. */
function getAttachmentIdsSince(userId, sinceIso) {
  const rows = db.prepare(
    `SELECT attachment_ids FROM messages WHERE user_id=? AND role='user' AND attachment_ids IS NOT NULL AND created_at>=? ORDER BY id`
  ).all(userId, sinceIso);
  return rows.flatMap(r => { try { return JSON.parse(r.attachment_ids); } catch { return []; } });
}

function getLastPlanTime(userId) {
  return db.prepare('SELECT created_at FROM plans WHERE user_id=? ORDER BY id DESC LIMIT 1').get(userId)?.created_at || null;
}

function getHistory(userId) {
  pruneOldHistory();
  const rows = stmtGetHistory.all(userId, new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString());
  return rows.reverse(); // chronological order
}

/**
 * Mark the most-recent message for a user as charged.
 */
function setLastMessageCharged(userId) {
  db.prepare(
    'UPDATE messages SET charged=1 WHERE id=(SELECT MAX(id) FROM messages WHERE user_id=?)'
  ).run(userId);
}

/**
 * Return the last 100 messages for a user (for admin detail view).
 */
function getUserMessages(userId, limit = 100) {
  return db.prepare(
    'SELECT id, role, text, charged, created_at FROM messages WHERE user_id=? ORDER BY id DESC LIMIT ?'
  ).all(userId, limit).reverse();
}

// ── Plans ───────────────────────────────────────────────────────────────────

const stmtInsertPlan = db.prepare(`
  INSERT INTO plans (user_id, json, status, created_at) VALUES (?, ?, 'proposed', ?)
`);
const stmtGetLatestPlan = db.prepare(`
  SELECT * FROM plans WHERE user_id=? AND status='proposed' ORDER BY id DESC LIMIT 1
`);
const stmtUpdatePlanStatus = db.prepare('UPDATE plans SET status=? WHERE id=?');

function addPlan(userId, planJson) {
  const now = new Date().toISOString();
  const result = stmtInsertPlan.run(userId, JSON.stringify(planJson), now);
  return result.lastInsertRowid;
}

function getLatestProposedPlan(userId) {
  const row = stmtGetLatestPlan.get(userId);
  if (!row) return null;
  return { ...row, json: JSON.parse(row.json) };
}

function setPlanStatus(planId, status) {
  stmtUpdatePlanStatus.run(status, planId);
}

function getPlanById(planId) {
  const row = db.prepare('SELECT * FROM plans WHERE id=?').get(planId);
  if (!row) return null;
  return { ...row, json: JSON.parse(row.json) };
}

// ── Jobs ────────────────────────────────────────────────────────────────────

const stmtInsertJob = db.prepare(`
  INSERT INTO jobs (id, user_id, plan_id, kind, status, created_at) VALUES (?, ?, ?, ?, 'queued', ?)
`);
const stmtGetJob = db.prepare('SELECT * FROM jobs WHERE id=?');
const stmtGetUserJobs = db.prepare(`
  SELECT id, kind, status, tier, plan_id, file_path, created_at FROM jobs WHERE user_id=? AND created_at >= ? ORDER BY rowid DESC LIMIT 50
`);

function addJob(id, userId, planId, kind) {
  stmtInsertJob.run(id, userId, planId, kind, new Date().toISOString());
}

function getJob(id) {
  return stmtGetJob.get(id) || null;
}

function updateJob(id, fields) {
  const keys = Object.keys(fields);
  const sets = keys.map(k => `${k}=?`).join(', ');
  const vals = keys.map(k => fields[k]);
  db.prepare(`UPDATE jobs SET ${sets} WHERE id=?`).run(...vals, id);
}

function getUserJobs(userId) {
  const cutoff = new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString();
  return stmtGetUserJobs.all(userId, cutoff);
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function getTashkentDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' }); // 'YYYY-MM-DD'
}

// ── Settings ─────────────────────────────────────────────────────────────────

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(key, String(value));
}

// ── Admin query helpers ───────────────────────────────────────────────────────

/**
 * Count of total users.
 */
function countUsers() {
  return db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
}

/**
 * Count of new users registered today (Tashkent date).
 */
function countNewUsersToday() {
  const today = getTashkentDate();
  return db.prepare("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?").get(today + 'T00:00:00.000Z').n;
}

/**
 * Count of messages created today.
 */
function countMessagesToday() {
  const today = getTashkentDate();
  return db.prepare("SELECT COUNT(*) AS n FROM messages WHERE created_at >= ?").get(today + 'T00:00:00.000Z').n;
}

/**
 * Count of jobs created today.
 */
function countJobsToday() {
  const today = getTashkentDate();
  return db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE created_at >= ?").get(today + 'T00:00:00.000Z').n;
}

/**
 * Count of charged messages today (for revenue calc).
 */
function countChargedMessagesToday() {
  const today = getTashkentDate();
  return db.prepare("SELECT COUNT(*) AS n FROM messages WHERE charged=1 AND created_at >= ?").get(today + 'T00:00:00.000Z').n;
}

/**
 * Count of jobs grouped by status.
 */
function getJobsByStatus() {
  const rows = db.prepare('SELECT status, COUNT(*) AS n FROM jobs GROUP BY status').all();
  const result = {};
  for (const r of rows) result[r.status] = r.n;
  return result;
}

/**
 * Paginated list of users with aggregate counts.
 */
function listUsers({ q = '', page = 1, pageSize = 50 } = {}) {
  const offset = (page - 1) * pageSize;
  const like = `%${q}%`;
  return db.prepare(`
    SELECT u.id, u.first_name AS name, u.username, u.balance, u.used_today, u.created_at,
      (SELECT COUNT(*) FROM messages m WHERE m.user_id=u.id) AS messages_count,
      (SELECT COUNT(*) FROM jobs j WHERE j.user_id=u.id) AS jobs_count
    FROM users u
    WHERE u.first_name LIKE ? OR u.username LIKE ? OR CAST(u.id AS TEXT) LIKE ?
    ORDER BY u.id DESC
    LIMIT ? OFFSET ?
  `).all(like, like, like, pageSize, offset);
}

/**
 * Single user detail.
 */
function getUserDetail(userId) {
  return db.prepare('SELECT * FROM users WHERE id=?').get(userId) || null;
}

/**
 * Get user's plans.
 */
function getUserPlans(userId) {
  return db.prepare('SELECT * FROM plans WHERE user_id=? ORDER BY id DESC LIMIT 20').all(userId);
}

/**
 * Get user's jobs.
 */
function getUserJobsAdmin(userId) {
  return db.prepare('SELECT * FROM jobs WHERE user_id=? ORDER BY rowid DESC LIMIT 20').all(userId);
}

/**
 * List all jobs (optionally filtered by status), with user name.
 */
function listJobs({ status = '' } = {}) {
  if (status) {
    return db.prepare(`
      SELECT j.*, u.first_name AS user_name, u.username
      FROM jobs j LEFT JOIN users u ON j.user_id=u.id
      WHERE j.status=? ORDER BY j.rowid DESC LIMIT 200
    `).all(status);
  }
  return db.prepare(`
    SELECT j.*, u.first_name AS user_name, u.username
    FROM jobs j LEFT JOIN users u ON j.user_id=u.id
    ORDER BY j.rowid DESC LIMIT 200
  `).all();
}

/**
 * Adjust user balance by delta (positive or negative).
 */
function adjustUserBalance(userId, delta) {
  db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(delta, userId);
}

/**
 * Reset used_today for a user.
 */
function resetUserToday(userId) {
  db.prepare('UPDATE users SET used_today=0 WHERE id=?').run(userId);
}

/**
 * Reset a job's status to 'queued' (for retry).
 */
function requeueJob(jobId) {
  db.prepare("UPDATE jobs SET status='queued', error=NULL, finished_at=NULL WHERE id=?").run(jobId);
}

const KIND_ALIASES = { boshqa: 'mustaqil_ish', mini_esse: 'esse', asoslangan_esse: 'esse' };

function getUsedFreeKinds(userId) {
  const rows = db.prepare("SELECT DISTINCT kind FROM jobs WHERE user_id = ? AND status = 'done'").all(userId);
  const doneKinds = new Set();
  for (const r of rows) {
    const canonical = KIND_ALIASES[r.kind] || r.kind;
    doneKinds.add(canonical);
  }
  return Array.from(doneKinds);
}

function hasUsedFreeForKind(userId, kind) {
  const canonical = KIND_ALIASES[kind] || kind;
  const kinds = [canonical];
  for (const [alias, target] of Object.entries(KIND_ALIASES)) {
    if (target === canonical && !kinds.includes(alias)) kinds.push(alias);
  }
  const placeholders = kinds.map(() => '?').join(',');
  const row = db.prepare(`SELECT count(*) as count FROM jobs WHERE user_id = ? AND kind IN (${placeholders}) AND status = 'done'`).get(userId, ...kinds);
  return (row?.count || 0) > 0;
}

function recordReferral(referrerId, referredId) {
  referrerId = parseInt(referrerId, 10);
  referredId = parseInt(referredId, 10);
  if (!referrerId || !referredId || referrerId === referredId) return { success: false, reason: 'invalid_id' };

  const existing = db.prepare('SELECT id FROM referrals WHERE referred_id = ?').get(referredId);
  if (existing) return { success: false, reason: 'already_referred' };

  const referrer = stmtGetUser.get(referrerId);
  if (!referrer) return { success: false, reason: 'referrer_not_found' };

  const now = new Date().toISOString();
  try {
    db.prepare('INSERT INTO referrals (referrer_id, referred_id, created_at) VALUES (?, ?, ?)').run(referrerId, referredId, now);
    try {
      db.prepare('UPDATE users SET referred_by = ? WHERE id = ?').run(referrerId, referredId);
    } catch {}

    const countRow = db.prepare('SELECT count(*) as count FROM referrals WHERE referrer_id = ?').get(referrerId);
    const count = countRow ? countRow.count : 0;
    let earnedCredit = false;

    // Har 5 ta do'st uchun 1 ta bepul universal imkoniyat
    if (count > 0 && count % 5 === 0) {
      db.prepare('UPDATE users SET referral_credits = COALESCE(referral_credits, 0) + 1 WHERE id = ?').run(referrerId);
      earnedCredit = true;
    }

    return { success: true, count, earnedCredit, referrerId };
  } catch (err) {
    return { success: false, reason: err.message };
  }
}

function getReferralStats(userId) {
  const countRow = db.prepare('SELECT count(*) as count FROM referrals WHERE referrer_id = ?').get(userId);
  const count = countRow ? countRow.count : 0;
  const user = stmtGetUser.get(userId);
  const credits = user ? (user.referral_credits || 0) : 0;
  return { count, credits, nextIn: (5 - (count % 5)) % 5 || 5 };
}

function getReferralCredits(userId) {
  const user = stmtGetUser.get(userId);
  return user ? (user.referral_credits || 0) : 0;
}

function useReferralCredit(userId) {
  const user = stmtGetUser.get(userId);
  if (!user || (user.referral_credits || 0) <= 0) return false;
  db.prepare('UPDATE users SET referral_credits = MAX(0, COALESCE(referral_credits, 0) - 1) WHERE id = ?').run(userId);
  return true;
}

function restoreReferralCredit(userId) {
  db.prepare('UPDATE users SET referral_credits = COALESCE(referral_credits, 0) + 1 WHERE id = ?').run(userId);
}

module.exports = {
  db,
  getUser,
  getUsedFreeKinds,
  hasUsedFreeForKind,
  recordReferral,
  getReferralStats,
  getReferralCredits,
  useReferralCredit,
  restoreReferralCredit,
  upsertUser,
  updateUserBalance,
  incrementUsedToday,
  resetDayIfNeeded,
  addMessage,
  getHistory,
  setLastMessageCharged,
  getUserMessages,
  addAttachment,
  getAttachments,
  getAttachmentIdsSince,
  getLastPlanTime,
  addPlan,
  getLatestProposedPlan,
  setPlanStatus,
  getPlanById,
  addJob,
  getJob,
  updateJob,
  getUserJobs,
  getTashkentDate,
  getSetting,
  setSetting,
  countUsers,
  countNewUsersToday,
  countMessagesToday,
  countJobsToday,
  countChargedMessagesToday,
  getJobsByStatus,
  listUsers,
  getUserDetail,
  getUserPlans,
  getUserJobsAdmin,
  listJobs,
  adjustUserBalance,
  resetUserToday,
  requeueJob,
  crm,
};

/** Everything the admin CRM dashboard shows, in one read-only pass. Days are Tashkent days. */
function crm() {
  const q = (s, ...a) => db.prepare(s).all(...a), one = (s, ...a) => db.prepare(s).get(...a);
  const TZ = "'+5 hours'"; // Tashkent
  const day = col => `date(${col}, ${TZ})`;
  const today = getTashkentDate();
  const active = n => one(`SELECT count(DISTINCT user_id) n FROM messages WHERE role='user' AND created_at >= datetime('now', '-${n} days')`).n;
  const paidSum = (where = '') => one(`SELECT coalesce(sum(amount),0) s, count(*) n FROM payments WHERE status='paid' ${where}`);
  const series = [];
  const per = (sql) => Object.fromEntries(q(sql).map(r => [r.d, r.n]));
  const nu = per(`SELECT ${day('created_at')} d, count(*) n FROM users GROUP BY d`);
  const nm = per(`SELECT ${day('created_at')} d, count(*) n FROM messages WHERE role='user' GROUP BY d`);
  const nj = per(`SELECT ${day('created_at')} d, count(*) n FROM jobs GROUP BY d`);
  const nr = per(`SELECT ${day('coalesce(paid_at, created_at)')} d, sum(amount) n FROM payments WHERE status='paid' GROUP BY d`);
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() + 5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10);
    series.push({ d, users: nu[d] || 0, messages: nm[d] || 0, jobs: nj[d] || 0, revenue: nr[d] || 0 });
  }
  const users = one('SELECT count(*) n FROM users').n;
  const funnel = [
    { step: 'Botga kirdi', n: users },
    { step: 'Xabar yozdi', n: one("SELECT count(DISTINCT user_id) n FROM messages WHERE role='user'").n },
    { step: 'Reja oldi', n: one('SELECT count(DISTINCT user_id) n FROM plans').n },
    { step: 'Buyurtma qildi', n: one('SELECT count(DISTINCT user_id) n FROM jobs').n },
    { step: "To'lov qildi", n: one("SELECT count(DISTINCT user_id) n FROM payments WHERE status='paid'").n },
  ];
  const topUsers = q(`SELECT u.id, u.first_name, u.username, u.balance, u.created_at,
      (SELECT count(*) FROM messages m WHERE m.user_id=u.id AND m.role='user') msgs,
      (SELECT count(*) FROM jobs j WHERE j.user_id=u.id) jobs,
      (SELECT coalesce(sum(amount),0) FROM payments p WHERE p.user_id=u.id AND p.status='paid') paid,
      (SELECT max(created_at) FROM messages m WHERE m.user_id=u.id) last_seen
    FROM users u ORDER BY paid DESC, jobs DESC, msgs DESC LIMIT 50`);
  const feed = q(`SELECT * FROM (
      SELECT created_at t, 'user' type, id user_id, coalesce(first_name,'') || coalesce(' @' || username,'') info FROM users
      UNION ALL SELECT coalesce(finished_at, created_at), 'job', user_id, kind || ' · ' || coalesce(tier,'') || ' · ' || status FROM jobs
      UNION ALL SELECT coalesce(paid_at, created_at), 'payment', user_id, status || ' · ' || amount || ' so''m' FROM payments
    ) ORDER BY t DESC LIMIT 40`);
  const names = Object.fromEntries(q('SELECT id, first_name, username FROM users').map(u => [u.id, u.first_name || (u.username ? '@' + u.username : String(u.id))]));
  feed.forEach(f => { f.name = names[f.user_id] || String(f.user_id); });
  const payments = q('SELECT id, user_id, base, amount, status, created_at, paid_at FROM payments ORDER BY id DESC LIMIT 50').map(p => ({ ...p, name: names[p.user_id] || String(p.user_id) }));
  return {
    today,
    kpi: {
      users, newToday: one(`SELECT count(*) n FROM users WHERE ${day('created_at')} = ?`, today).n,
      active1: active(1), active7: active(7), active30: active(30),
      messagesToday: one(`SELECT count(*) n FROM messages WHERE role='user' AND ${day('created_at')} = ?`, today).n,
      messagesTotal: one("SELECT count(*) n FROM messages WHERE role='user'").n,
      jobsTotal: one('SELECT count(*) n FROM jobs').n,
      jobsToday: one(`SELECT count(*) n FROM jobs WHERE ${day('created_at')} = ?`, today).n,
      jobsFailed: one("SELECT count(*) n FROM jobs WHERE status='failed'").n,
      jobsQueued: one("SELECT count(*) n FROM jobs WHERE status IN ('queued','running')").n,
      revenueTotal: paidSum().s, paymentsPaid: paidSum().n,
      revenueToday: paidSum(`AND ${day('coalesce(paid_at, created_at)')} = '${today}'`).s,
      revenue7: paidSum("AND coalesce(paid_at, created_at) >= datetime('now','-7 days')").s,
      revenue30: paidSum("AND coalesce(paid_at, created_at) >= datetime('now','-30 days')").s,
      payingUsers: funnel[4].n, balances: one('SELECT coalesce(sum(balance),0) s FROM users').s,
      paymentsPending: one("SELECT count(*) n FROM payments WHERE status='pending'").n,
      paymentsLost: one("SELECT count(*) n FROM payments WHERE status IN ('expired','cancelled')").n,
    },
    jobsBy: q('SELECT kind, coalesce(tier, \'—\') tier, status, count(*) n FROM jobs GROUP BY kind, tier, status ORDER BY n DESC'),
    series, funnel, topUsers, feed, payments,
  };
}
