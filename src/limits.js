'use strict';
// src/limits.js — Charge logic: free quota + balance deduction
// Settings are read from the DB at call time (not cached from module load).

const db = require('./db');

// reloadEnv is kept for backward compatibility (called in server.js after .env load).
// With DB-backed settings it is a no-op, but we keep it so server.js doesn't need changing.
function reloadEnv() {}

/**
 * Read FREE_MSG_PER_DAY from settings table, falling back to .env.
 */
function getFreeLimit() {
  const v = db.getSetting('FREE_MSG_PER_DAY');
  return v !== null ? parseInt(v, 10) : parseInt(process.env.FREE_MSG_PER_DAY || '100', 10);
}

/**
 * Read MSG_PRICE from settings table, falling back to .env.
 */
function getMsgPrice() {
  const v = db.getSetting('MSG_PRICE');
  return v !== null ? parseInt(v, 10) : parseInt(process.env.MSG_PRICE || '100', 10);
}

/**
 * Read START_BALANCE from settings table, falling back to .env.
 */
function getStartBalance() {
  const v = db.getSetting('START_BALANCE');
  return v !== null ? parseInt(v, 10) : parseInt(process.env.START_BALANCE || '0', 10);
}

/**
 * Upsert user (creates if new, resets day counter if day changed).
 * @param {number} id
 * @param {string} firstName
 * @param {string} username
 * @returns {object} user row
 */
function getUser(id, firstName, username) {
  let user = db.upsertUser(id, firstName, username, getStartBalance());
  // Reset used_today if new day in Tashkent timezone
  const today = db.getTashkentDate();
  if (user.day !== today) {
    db.db.prepare('UPDATE users SET used_today=0, day=? WHERE id=?').run(today, id);
    user = db.getUser(id);
  }
  return user;
}

/**
 * Check whether user may send a message, and charge if needed.
 * @param {number} userId
 * @returns {{ allowed: boolean, charged: boolean, freeLeft: number, balance: number }}
 */
function checkAndCharge(userId) {
  // Re-read fresh row (avoids stale state)
  let user = db.getUser(userId);
  if (!user) return { allowed: false, charged: false, freeLeft: 0, balance: 0 };
  if (require('./admins').isAdmin(userId)) return { allowed: true, charged: false, freeLeft: getFreeLimit(), balance: user.balance }; // admins: no counter, no charge

  // Reset day if needed
  const today = db.getTashkentDate();
  if (user.day !== today) {
    db.db.prepare('UPDATE users SET used_today=0, day=? WHERE id=?').run(today, userId);
    user = db.getUser(userId);
  }

  const FREE_MSG_PER_DAY = getFreeLimit();
  const MSG_PRICE        = getMsgPrice();

  const freeLeft = Math.max(0, FREE_MSG_PER_DAY - user.used_today);

  if (user.used_today < FREE_MSG_PER_DAY) {
    // Free message
    db.incrementUsedToday(userId);
    const newUser = db.getUser(userId);
    return {
      allowed: true,
      charged: false,
      freeLeft: Math.max(0, FREE_MSG_PER_DAY - newUser.used_today),
      balance: newUser.balance,
    };
  }

  if (user.balance >= MSG_PRICE) {
    // Paid message
    const newBalance = user.balance - MSG_PRICE;
    db.updateUserBalance(userId, newBalance);
    db.incrementUsedToday(userId);
    return {
      allowed: true,
      charged: true,
      freeLeft: 0,
      balance: newBalance,
    };
  }

  // Not allowed
  return {
    allowed: false,
    charged: false,
    freeLeft: 0,
    balance: user.balance,
  };
}

module.exports = { getUser, checkAndCharge, reloadEnv, getFreeLimit, getMsgPrice };
