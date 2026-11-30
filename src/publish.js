'use strict';
// src/publish.js — keeps the GitHub Pages copy of the Mini App in sync:
// api.json (current tunnel address) on every start, public/ files when they change.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const OWNER = 'aeolian1014';
const REPO = 'slayders';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Uses the GitHub sign-in Git Credential Manager already saved on this PC or env var.
function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  const r = spawnSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', windowsHide: true });
  const m = /^password=(.+)$/m.exec(r.stdout || '');
  if (!m) throw new Error('no saved GitHub credential');
  return m[1].trim();
}

async function gh(method, url, body) {
  const res = await fetch('https://api.github.com' + url, {
    method,
    headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'User-Agent': 'slayders-bot' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, data };
}

async function putFile(file, buf, message) {
  const url = `/repos/${OWNER}/${REPO}/contents/${encodeURIComponent(file).replace(/%2F/g, '/')}`;
  let cur = await gh('GET', url + '?t=' + Date.now());
  let sha = cur.status === 200 ? cur.data.sha : undefined;
  // git blob sha: skip the commit when the content is unchanged
  const blobSha = crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
  if (sha === blobSha) return false;
  let r = await gh('PUT', url, { message, content: buf.toString('base64'), sha });
  if (r.status === 409) {
    // Retry once with fresh SHA
    await new Promise(res => setTimeout(res, 1000));
    cur = await gh('GET', url + '?t=' + Date.now());
    sha = cur.status === 200 ? cur.data.sha : undefined;
    r = await gh('PUT', url, { message, content: buf.toString('base64'), sha });
  }
  if (r.status >= 300) throw new Error(`PUT ${file}: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return true;
}

async function ensureRepo() {
  const r = await gh('GET', `/repos/${OWNER}/${REPO}`);
  if (r.status === 200) return;
  const c = await gh('POST', '/user/repos', { name: REPO, description: 'Slayders AI Telegram Mini App', auto_init: true });
  if (c.status >= 300) throw new Error('create repo: ' + c.status);
  await gh('POST', `/repos/${OWNER}/${REPO}/pages`, { source: { branch: 'main', path: '/' } });
}

function getAllFiles(dir, base = '') {
  let results = [];
  for (const item of fs.readdirSync(dir)) {
    const full = path.join(dir, item);
    const rel = base ? base + '/' + item : item;
    if (fs.statSync(full).isDirectory()) {
      results = results.concat(getAllFiles(full, rel));
    } else {
      results.push({ rel, full });
    }
  }
  return results;
}

async function publishSite() {
  await ensureRepo();
  let changed = 0;
  for (const { rel, full } of getAllFiles(PUBLIC_DIR)) {
    if (await putFile(rel, fs.readFileSync(full), 'Update ' + rel)) changed++;
  }
  return changed;
}

async function publishApi(apiUrl) {
  await putFile('api.json', Buffer.from(JSON.stringify({ api: apiUrl, at: new Date().toISOString() }) + '\n'), 'Server address');
}

module.exports = { publishSite, publishApi };

if (require.main === module) {
  publishSite().then(n => console.log('published, files changed:', n)).catch(e => { console.error(e.message); process.exit(1); });
}
