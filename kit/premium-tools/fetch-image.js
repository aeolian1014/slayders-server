'use strict';
/**
 * fetch-image.js — download a photo from Openverse API (no key) then Wikimedia Commons.
 *
 * Usage:
 *   node fetch-image.js "<english query>" <out.jpg> [--min 1600] [--n 4]
 *
 *   --min <px>   minimum width (default 1200)
 *   --n  <num>   save N candidates <out>-1.jpg .. <out>-N.jpg for the agent to pick (default: 1)
 *
 * Saves <out.jpg> + <out>.json  {source_url, license, author, title, w, h}
 * With --n it saves <out>-1.jpg..<out>-N.jpg and <out>-1.json..<out>-N.json
 * Exit 0 on success, 1 on failure.
 */

const fs   = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

// ── resolve node_modules relative to this file's project root (two levels up: kit/premium-tools -> talaba-bot)
const ROOT = path.resolve(__dirname, '..', '..');
function req(m) {
  try { return require(m); } catch {
    return require(path.join(ROOT, 'node_modules', m));
  }
}
const sharp = req('sharp');

const UA = 'PremiumTools/1.0 (talaba-bot; educational)';

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node fetch-image.js "<query>" <out.jpg> [--min 1600] [--n 4]');
  process.exit(1);
}
const query   = args[0];
const outArg  = args[1];
const minW    = parseInt(args[args.indexOf('--min') + 1] || '1200', 10) || 1200;
const nCands  = parseInt(args[args.indexOf('--n')   + 1] || '1',    10) || 1;

const outBase = outArg.replace(/\.(jpg|jpeg|png)$/i, '');
const outExt  = '.jpg';

// ── helpers ───────────────────────────────────────────────────────────────────
async function fetchJSON(url, timeout = 12000) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
  return res.json();
}

async function downloadAndResize(url, destPath, minWidth) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(buf).metadata();
  if (meta.width < minWidth) throw new Error(`too narrow: ${meta.width}px < ${minWidth}`);
  await sharp(buf)
    .rotate()
    .resize(Math.min(meta.width, 1920), null, { withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toFile(destPath);
  return meta;
}

// ── Openverse ─────────────────────────────────────────────────────────────────
async function searchOpenverse(q, minWidth, maxResults = 20) {
  // Openverse public API — no key needed for basic searches
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial,modification&page_size=${maxResults}&mature=false`;
  let data;
  try { data = await fetchJSON(url, 15000); } catch (e) { return []; }
  const results = data.results || [];
  return results
    .filter(r => (r.width || 0) >= minWidth)
    .map(r => ({
      url: r.url,
      source_url: r.foreign_landing_url || r.url,
      license: r.license_url || r.license || '',
      author: r.creator || '',
      title: r.title || q,
      w: r.width || 0,
      h: r.height || 0,
    }));
}

// ── Wikimedia Commons ─────────────────────────────────────────────────────────
const BAD_FILE = /sign|book|document|newspaper|poster|banner|faculty|court|typewriter|text|letter|label|plaque|map/i;
const BAD_META = /\b(sign|document|newspaper|poster|banner|typewriter|text|label|plaque|map)\b/i;

async function searchWikimedia(q, minWidth, maxResults = 30) {
  const API = 'https://commons.wikimedia.org/w/api.php';
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${maxResults}`
    + `&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}`
    + `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920`;
  let data;
  try { data = await fetchJSON(url, 15000); } catch { return []; }
  const pages = Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index);
  const results = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii?.url) continue;
    if (!/jpeg|png/i.test(ii.mime || '')) continue;
    if ((ii.width || 0) < minWidth) continue;
    const fn = decodeURIComponent((ii.url || '').split('/').pop() || '').toLowerCase();
    if (BAD_FILE.test(fn) || BAD_FILE.test(p.title || '')) continue;
    const desc = `${p.title} ${ii.extmetadata?.ImageDescription?.value || ''} ${ii.extmetadata?.ObjectName?.value || ''}`.replace(/<[^>]*>/g, ' ');
    if (BAD_META.test(desc)) continue;
    results.push({
      url: ii.thumburl || ii.url,
      source_url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title || '')}`,
      license: ii.extmetadata?.LicenseShortName?.value || ii.extmetadata?.License?.value || 'CC',
      author: ii.extmetadata?.Artist?.value?.replace(/<[^>]*>/g, '') || '',
      title: p.title?.replace(/^File:/, '') || q,
      w: ii.width || 0,
      h: ii.height || 0,
    });
  }
  return results;
}

// ── main ──────────────────────────────────────────────────────────────────────
async function main() {
  // Long queries ("Registan square Samarkand aerial view blue domes") find nothing: drop words from the end until hits
  const words = String(query).split(/\s+/).filter(Boolean);
  let candidates = [];
  for (let n = words.length; n >= Math.min(2, words.length) && candidates.length < 3; n--) {
    const q = words.slice(0, n).join(' ');
    const [ovResults, wkResults] = await Promise.all([
      searchOpenverse(q, minW, 20).catch(() => []),
      searchWikimedia(q, minW, 30).catch(() => []),
    ]);
    // Openverse first, then Wikimedia (Wikimedia often has better quality for landmarks)
    candidates = [...ovResults, ...wkResults];
  }

  if (candidates.length === 0) {
    console.error(`No suitable images found for: "${query}" (min ${minW}px wide)`);
    process.exit(1);
  }

  let saved = 0;
  const errors = [];

  for (let i = 0; i < candidates.length && saved < nCands; i++) {
    const c = candidates[i];
    const suffix = nCands === 1 ? '' : `-${saved + 1}`;
    const destPath = outBase + suffix + outExt;
    const metaPath = outBase + suffix + '.json';
    try {
      const meta = await downloadAndResize(c.url, destPath, minW);
      const info = {
        source_url: c.source_url,
        license: c.license,
        author: c.author,
        title: c.title,
        w: meta.width,
        h: meta.height,
      };
      fs.writeFileSync(metaPath, JSON.stringify(info, null, 2));
      console.log(`saved ${destPath} (${info.w}x${info.h}) — ${c.title}`);
      saved++;
    } catch (e) {
      errors.push(e.message);
    }
  }

  if (saved === 0) {
    console.error('Failed to download any image. Last errors:', errors.slice(-3).join('; '));
    process.exit(1);
  }

  process.exit(0);
}

main().catch(e => { console.error(e.message); process.exit(1); });
