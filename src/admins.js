'use strict';
// src/admins.js — admins (ADMIN_ID, plus FREE_ADMIN_IDS = comma separated Telegram ids) are never charged:
// unlimited chat messages, and every file is free.

const ids = new Set([process.env.ADMIN_ID, ...String(process.env.FREE_ADMIN_IDS || '').split(',')]
  .map(s => parseInt(String(s || '').trim(), 10)).filter(Boolean));

const names = new Set(String(process.env.FREE_ADMIN_USERNAMES || '').toLowerCase().split(',').map(s => s.trim().replace(/^@/, '')).filter(Boolean));

// free by id, or by Telegram @username (looked up in the users table)
const isAdmin = userId => {
  if (ids.has(Number(userId))) return true;
  if (!names.size) return false;
  try { const u = require('./db').getUser(Number(userId)); return !!u && names.has(String(u.username || '').toLowerCase()); } catch { return false; }
};

module.exports = { isAdmin };
