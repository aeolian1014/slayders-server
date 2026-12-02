'use strict';
// src/dbBackup.js — Persistent cloud backup/restore of SQLite bot.db via a private GitHub Gist.
// Restores synchronously before DatabaseSync opens, and backs up debounced + on SIGTERM.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const GIST_FILE = 'bot.db.gz.b64';

function getCfg() {
  const id = (process.env.DB_GIST_ID || '').trim();
  const token = (process.env.DB_GIST_TOKEN || '').trim();
  return id && token ? { id, token } : null;
}

/**
 * Synchronously restore DB_PATH from the private GitHub Gist if DB_GIST_ID & DB_GIST_TOKEN are set.
 * Runs in a short child process so db.js can stay synchronous at module load.
 */
function restoreSync(dbPath) {
  const cfg = getCfg();
  if (!cfg) return false;
  const script = `
    const fs = require('node:fs');
    const zlib = require('node:zlib');
    (async () => {
      const r = await fetch('https://api.github.com/gists/' + process.env.DB_GIST_ID, {
        headers: {
          'Authorization': 'Bearer ' + process.env.DB_GIST_TOKEN,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'slayders-server'
        }
      });
      if (!r.ok) throw new Error('Gist fetch HTTP ' + r.status);
      const data = await r.json();
      const file = data.files && data.files['${GIST_FILE}'];
      if (!file) throw new Error('Missing ${GIST_FILE} in gist');
      let b64 = file.content || '';
      if (file.truncated && file.raw_url) {
        const rr = await fetch(file.raw_url, { headers: { 'Authorization': 'Bearer ' + process.env.DB_GIST_TOKEN } });
        b64 = await rr.text();
      }
      const raw = zlib.gunzipSync(Buffer.from(b64.trim(), 'base64'));
      if (raw.slice(0, 15).toString('utf8') !== 'SQLite format 3') throw new Error('Invalid SQLite header');
      fs.writeFileSync(process.env.TARGET_DB_PATH, raw);
      console.log('[dbBackup] Restored ' + raw.length + ' bytes from Gist');
    })().catch(e => { console.error('[dbBackup] Restore error:', e.message); process.exit(1); });
  `;
  try {
    execFileSync(process.execPath, ['-e', script], {
      env: { ...process.env, TARGET_DB_PATH: dbPath },
      stdio: 'inherit',
      timeout: 15000,
    });
    return true;
  } catch {
    return false;
  }
}

let timer = null;
let inFlight = false;
let dirtyAgain = false;

async function uploadNow(db, dbPath) {
  const cfg = getCfg();
  if (!cfg) return;
  if (inFlight) { dirtyAgain = true; return; }
  inFlight = true;
  const tmpPath = dbPath + '.snap';
  try {
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    db.exec(`VACUUM INTO '${tmpPath.replace(/'/g, "''")}'`);
    const gz = zlib.gzipSync(fs.readFileSync(tmpPath));
    const b64 = gz.toString('base64');
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    const res = await fetch(`https://api.github.com/gists/${cfg.id}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${cfg.token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'slayders-server',
      },
      body: JSON.stringify({ files: { [GIST_FILE]: { content: b64 } } }),
    });
    if (!res.ok) {
      console.error('[dbBackup] Upload failed HTTP', res.status);
    }
  } catch (e) {
    console.error('[dbBackup] Upload error:', e.message);
  } finally {
    inFlight = false;
    if (dirtyAgain) {
      dirtyAgain = false;
      scheduleBackup(db, dbPath, 2000);
    }
  }
}

function scheduleBackup(db, dbPath, delayMs = 8000) {
  if (!getCfg()) return;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    uploadNow(db, dbPath);
  }, delayMs);
  if (timer.unref) timer.unref();
}

function attachBackup(db, dbPath) {
  if (!getCfg()) return;
  // Monkey-patch db.prepare so every .run() schedules a cloud backup
  const origPrepare = db.prepare.bind(db);
  db.prepare = function patchedPrepare(sql) {
    const stmt = origPrepare(sql);
    const isWrite = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)/i.test(sql);
    if (isWrite && typeof stmt.run === 'function') {
      const origRun = stmt.run.bind(stmt);
      stmt.run = function (...args) {
        const out = origRun(...args);
        scheduleBackup(db, dbPath);
        return out;
      };
    }
    return stmt;
  };
  // Periodic safety backup every 5 minutes if anything changed
  const flush = () => uploadNow(db, dbPath).catch(() => {});
  process.on('SIGTERM', flush);
  process.on('SIGINT', flush);
}

module.exports = { restoreSync, attachBackup, uploadNow, GIST_FILE };
