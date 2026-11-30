'use strict';
// src/telegram-auth.js — Telegram WebApp initData HMAC verification

const crypto = require('node:crypto');

/**
 * Verify Telegram WebApp initData string.
 * @param {string} initDataStr  - raw initData from Telegram.WebApp.initData
 * @param {string} botToken     - Telegram bot token
 * @returns {{ ok: boolean, userId: number|null }}
 */
function verifyInitData(initDataStr, botToken) {
  try {
    if (!initDataStr) return { ok: false, userId: null };

    const params = new URLSearchParams(initDataStr);
    const hash = params.get('hash');
    if (!hash) return { ok: false, userId: null };

    // Check auth_date freshness (max 24h)
    const authDate = parseInt(params.get('auth_date') || '0', 10);
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - authDate > 86400) return { ok: false, userId: null };

    // Build data-check-string: sorted key=value pairs excluding 'hash'
    const entries = [];
    for (const [k, v] of params.entries()) {
      if (k !== 'hash') entries.push(`${k}=${v}`);
    }
    entries.sort();
    const dataCheckString = entries.join('\n');

    // Compute secret key = HMAC-SHA256("WebAppData", botToken)
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    // Compute expected hash
    const expectedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (expectedHash !== hash) return { ok: false, userId: null };

    // Extract user id
    let userId = null;
    const userStr = params.get('user');
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        userId = user.id ?? null;
      } catch {
        // ignore parse error
      }
    }

    return { ok: true, userId };
  } catch (err) {
    return { ok: false, userId: null };
  }
}

module.exports = { verifyInitData };
