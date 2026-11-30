'use strict';
// src/fast/stock.js — free stock photos from Wikimedia Commons (no API key, no quota, ~1-3 s).
// Openverse was tried first but its API hangs under repeated use.

const sharp = require('sharp');

// Wikimedia refuses generic user agents; it asks for a contact URL.
const UA = 'SlaydersAI/1.0 (https://t.me/sldrsbot)';
const API = 'https://commons.wikimedia.org/w/api.php';

async function search(query, ms) {
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=15`
    + `&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1920`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const pages = Object.values((await res.json()).query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.map(p => p.imageinfo?.[0]).filter(Boolean);
}

/** Saves a 1600x900 JPEG for `query` to `outPath`; returns outPath or null. `used` avoids repeats in one deck. */
async function stockPhoto(query, outPath, used = new Set(), deadline = Date.now() + 20000) {
  const words = String(query).trim().split(/\s+/).slice(0, 5);
  // full query first, then a shorter one when nothing usable comes back
  for (const q of [words.join(' '), words.slice(0, 2).join(' ')].filter((x, i, a) => x && a.indexOf(x) === i)) {
    if (Date.now() > deadline - 3000) return null;
    let list;
    try { list = await search(q, Math.min(8000, deadline - Date.now())); } catch { continue; }
    // landscape photos only, big enough for a full slide
    // Commons search also matches descriptions, which brings unrelated photos; require a query
    // word in the file name itself (Gur-e_Amir_in_Samarkand.jpg for "Gur-e-Amir Samarkand").
    const keys = q.toLowerCase().split(/[\s-]+/).filter(w => w.length > 3);
    const named = i => { const n = decodeURIComponent(i.url.split('/').pop()).toLowerCase(); return keys.some(k => n.includes(k)); };
    const picks = list.filter(i => /jpeg|png/.test(i.mime) && i.width >= 1400 && i.width >= i.height * 1.2 && !used.has(i.url) && named(i));
    for (const i of picks.slice(0, 3)) {
      if (Date.now() > deadline - 2000) return null;
      try {
        const res = await fetch(i.thumburl || i.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(Math.min(10000, deadline - Date.now())) });
        if (!res.ok) continue;
        await sharp(Buffer.from(await res.arrayBuffer())).rotate()
          .resize(1600, 900, { fit: 'cover', position: 'attention' }).jpeg({ quality: 86 }).toFile(outPath);
        used.add(i.url);
        return outPath;
      } catch { /* try the next one */ }
    }
  }
  return null;
}

module.exports = { stockPhoto };

if (require.main === module) {
  const t = Date.now();
  stockPhoto(process.argv[2] || 'Registan Samarkand', process.argv[3] || 'stock-test.jpg').then(p => console.log('saved', p, (Date.now() - t) / 1000 + 's'));
}
