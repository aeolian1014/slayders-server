'use strict';
// src/ai.js — Run agy.exe, handle quota switching, return {ok, text}

const { spawn } = require('node:child_process');
const path = require('node:path');

const AGY = 'C:\\Users\\CENTODIECI\\.claude\\tools\\agy\\agy.exe';
const AGY_ACCOUNTS_PS1 = 'C:\\Users\\CENTODIECI\\.claude\\tools\\agy-accounts.ps1';

const CHAT_MODEL = 'gemini-3.8-flash-low';
const FILE_MODEL = 'claude-sonnet-4-6';

/**
 * Spawn a process and collect stdout + stderr.
 * @param {string} cmd
 * @param {string[]} args
 * @param {object} opts  - { cwd, windowsHide, timeoutMs }
 * @returns {Promise<{code:number, output:string}>}
 */
function spawnCollect(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      windowsHide: opts.windowsHide !== false,
      stdio: [opts.input != null ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });
    if (opts.input != null) child.stdin.end(opts.input);

    let output = '', done = false;
    // agy sometimes prints the whole answer and then never exits: opts.doneWhen(output) lets the caller end it early
    const grab = d => {
      output += d.toString();
      if (!done && opts.doneWhen && opts.doneWhen(output)) { done = true; if (timer) clearTimeout(timer); child.kill('SIGTERM'); resolve({ code: 0, output }); }
    };
    child.stdout.on('data', grab);
    child.stderr.on('data', grab);

    let timedOut = false;
    const timer = opts.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGTERM');
        }, opts.timeoutMs)
      : null;

    child.on('close', code => {
      if (timer) clearTimeout(timer);
      if (done) return;
      if (timedOut) {
        reject(new Error(`Process timed out after ${opts.timeoutMs}ms`));
      } else {
        resolve({ code: code ?? 1, output });
      }
    });

    child.on('error', err => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
  });
}

/**
 * Switch AGY account after quota is reached.
 * @param {'gemini'|'other'} family
 */
async function switchAccount(family) {
  try {
    const ps1 = `. '${AGY_ACCOUNTS_PS1}'; Switch-AgyAccount ${family} ([TimeSpan]::FromHours(5))`;
    await spawnCollect('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps1], { timeoutMs: 30000 });
  } catch (err) {
    // Non-fatal; log and continue
    console.error('[ai] switchAccount error:', err.message);
  }
}

// Time of the last "quota still reached after the account switch" (0 = never); premium uses it to report busy.
let lastQuotaExhaustedAt = 0;
function quotaExhaustedRecently(minutes = 30) {
  return Date.now() - lastQuotaExhaustedAt < minutes * 60000;
}

const isQuota = out => /quota reached|resource_exhausted/i.test(out);

// Last-resort models when the primary one's quota stays exhausted after the account switch.
const FALLBACK_FILE_MODEL = 'gemini-3.8-flash-high';
const FALLBACK_CHAT_MODEL = 'gemini-3.8-flash-medium';

/**
 * Run agy with given parameters.
 * @param {{ model: string, prompt: string, cwd: string, timeoutSec: number, family: 'gemini'|'other' }}
 * @returns {Promise<{ok: boolean, text: string}>}
 */
let lastClaudeQuotaAt = 0; // Claude quota gone on every account: skip the ~85 s try + account switch for 20 min

// Concurrency limiter for Gemini REST API so parallel sections never burst past RPM limits
const GEMINI_MAX_CONCURRENT = 3;
let geminiActive = 0;
const geminiQueue = [];
function acquireGemini() {
  return new Promise(resolve => {
    if (geminiActive < GEMINI_MAX_CONCURRENT) { geminiActive++; resolve(); }
    else geminiQueue.push(resolve);
  });
}
function releaseGemini() {
  if (geminiQueue.length > 0) geminiQueue.shift()();
  else geminiActive = Math.max(0, geminiActive - 1);
}

const GEMINI_API_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash'];

async function callGeminiApi(apiKey, prompt) {
  let lastErr = '';
  for (let attempt = 0; attempt < GEMINI_API_MODELS.length; attempt++) {
    const m = GEMINI_API_MODELS[attempt];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 8192 }
        })
      });
      const data = await res.json();
      if (data.error) {
        lastErr = `Gemini API Error (${m}): ${data.error.message}`;
        const msg = String(data.error.message || '');
        if (/quota|rate|demand|unavailable|overloaded|not found|429|503/i.test(msg) || res.status === 429 || res.status === 503 || res.status === 404) {
          await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        return { ok: false, text: lastErr };
      }
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) {
        lastErr = `Gemini API (${m}) returned empty text`;
        continue;
      }
      return { ok: true, text };
    } catch (e) {
      lastErr = `Gemini API Fetch error (${m}): ${e.message}`;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  return { ok: false, text: lastErr || 'Gemini API failed on all models' };
}

async function runAgy({ model, prompt, cwd, timeoutSec = 120, family = 'gemini', skipPerms: skipOpt, doneWhen }) {
  if (process.env.GEMINI_API_KEY) {
    await acquireGemini();
    try {
      return await callGeminiApi(process.env.GEMINI_API_KEY.trim(), prompt);
    } finally {
      releaseGemini();
    }
  }

  if (family === 'other' && Date.now() - lastClaudeQuotaAt < 20 * 60000) model = FALLBACK_FILE_MODEL;
  const timeoutMs = (timeoutSec + 30) * 1000; // give extra 30s buffer
  // File jobs ('other') need --dangerously-skip-permissions, even on the Gemini fallback
  const skipPerms = skipOpt !== undefined ? skipOpt : family === 'other';
  const once = async m => {
    // Windows caps a command line at 32K chars (ENAMETOOLONG): long prompts go in through stdin as stream-json,
    // and the "result" event ends the process (agy may otherwise sit idle after answering)
    if (prompt.length > 8000) {
      const args = ['--model', m, '--print-timeout', timeoutSec + 's', '--input-format', 'stream-json', '--output-format', 'stream-json'];
      if (skipPerms) args.push('--dangerously-skip-permissions');
      args.push('-p', '');
      const input = JSON.stringify({ event: 'user', message: { role: 'user', content: prompt } }) + '\n';
      const resultLine = out => out.split('\n').find(l => l.startsWith('{"event":"result"'));
      const r = await spawnCollect(AGY, args, { cwd, windowsHide: true, timeoutMs, input, doneWhen: out => /\{"event":"result".*\n/.test(out) });
      const line = resultLine(r.output);
      if (!line) return { code: r.code || 1, output: r.output.split('\n').filter(l => !l.startsWith('{')).join('\n') };
      const res = JSON.parse(line).result || {};
      return { code: res.status === 'SUCCESS' ? 0 : 1, output: res.response || String(res.error || '') };
    }
    const args = ['-p', prompt, '--model', m, '--print-timeout', timeoutSec + 's'];
    if (skipPerms) args.push('--dangerously-skip-permissions');
    return spawnCollect(AGY, args, { cwd, windowsHide: true, timeoutMs, doneWhen });
  };
  // agy now and then answers "model ... is not recognized" for a moment (model list not loaded yet): retry once
  const run = async m => {
    const r = await once(m);
    if (r.code === 0 || !/not recognized/i.test(r.output)) return r;
    await new Promise(res => setTimeout(res, 3000));
    return once(m);
  };

  let result;
  try {
    result = await run(model);
  } catch (err) {
    return { ok: false, text: 'Spawn error: ' + err.message };
  }

  if (isQuota(result.output)) {
    console.warn('[ai] Quota reached, switching account and retrying...');
    await switchAccount(family);

    try {
      result = await run(model);
    } catch (err) {
      return { ok: false, text: 'Retry spawn error: ' + err.message };
    }

    if (isQuota(result.output)) {
      if (family === 'gemini') lastQuotaExhaustedAt = Date.now(); // premium runs on Gemini only
      else if (model !== FALLBACK_FILE_MODEL) lastClaudeQuotaAt = Date.now();
      const fb = family === 'other' ? FALLBACK_FILE_MODEL : model === CHAT_MODEL ? FALLBACK_CHAT_MODEL : null;
      if (!fb) return { ok: false, text: 'AGY quota reached even after account switch.' };
      console.warn('[ai] Quota still exhausted for ' + model + ', falling back to ' + fb);
      try {
        result = await run(fb);
      } catch (err) {
        return { ok: false, text: 'Fallback spawn error: ' + err.message };
      }
      if (isQuota(result.output)) return { ok: false, text: 'AGY quota reached on fallback model ' + fb + '.' };
    }
  }

  if (result.code !== 0) {
    return { ok: false, text: 'AGY exited with code ' + result.code + ': ' + result.output.slice(0, 500) };
  }

  return { ok: true, text: result.output };
}

// Image generation: the generator subagent times out when too many run at once (6 premium + 6 basic pictures: 1 of 12 arrived).
const IMG_LIMIT = 1; // measured: 1 picture alone = 65 s; 2 at once both time out
let imgActive = 0;
const imgWaiters = [];
async function withImageSlot(fn) {
  while (imgActive >= IMG_LIMIT) await new Promise(r => imgWaiters.push(r));
  imgActive++;
  try { return await fn(); } finally { imgActive--; const next = imgWaiters.shift(); if (next) next(); }
}

module.exports = { withImageSlot, runAgy, quotaExhaustedRecently, CHAT_MODEL, FILE_MODEL };
