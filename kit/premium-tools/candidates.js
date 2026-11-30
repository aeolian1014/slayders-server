'use strict';
// node candidates.js <jobDir>
// Reads research.json "pictures", downloads 3 candidates each (4 searches at a time), makes cut-outs where asked
// (2 at a time) and one labelled contact sheet per picture: images/<id>-sheet.png. Never throws on a single failure.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const sharp = require('sharp');

const job = path.resolve(process.argv[2] || '.');
const pics = (JSON.parse(fs.readFileSync(path.join(job, 'research.json'), 'utf8').replace(/^﻿/, '')).pictures || []).slice(0, 10)
  .filter(p => p && p.id && p.query).map(p => ({ ...p, id: String(p.id).replace(/[^\w-]/g, '_').slice(0, 40) }));
const img = path.join(job, 'images');
fs.mkdirSync(img, { recursive: true });

const run = (args, ms) => new Promise(r => execFile('node', args, { cwd: job, timeout: ms, windowsHide: true }, e => r(!e)));
async function pool(items, n, fn) {
  const q = items.slice();
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}

(async () => {
  await pool(pics, 4, p => run([path.join(__dirname, 'fetch-image.js'), String(p.query), path.join(img, p.id + '.jpg'), '--min', '1400', '--n', '3'], 60000));
  const cuts = [];
  // cut-outs cost 7-25 s each on this PC: only the first 2 candidates of the first 3 cut-out pictures
  for (const p of pics.filter(x => x.cutout).slice(0, 3)) for (let k = 1; k <= 2; k++) { const f = path.join(img, `${p.id}-${k}.jpg`); if (fs.existsSync(f)) cuts.push([f, path.join(img, `${p.id}-${k}-cut.png`)]); }
  // one process per half of the list: the model loads once per process
  const half = Math.ceil(cuts.length / 2);
  await Promise.all([cuts.slice(0, half), cuts.slice(half)].filter(c => c.length)
    .map(c => run([path.join(__dirname, 'cutout.js'), ...c.flat()], 150000)));
  // a good cut-out is one solid object: drop cuts that kept specks all over (wrong subject, e.g. a passer-by + paving)
  for (const [, cut] of cuts) {
    if (!fs.existsSync(cut)) continue;
    const { data, info } = await sharp(cut).ensureAlpha().extractChannel(3).resize(200, 200, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
    let n = 0, x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const fill = n / (info.width * info.height), solid = x1 < 0 ? 0 : n / ((x1 - x0 + 1) * (y1 - y0 + 1));
    if (fill < 0.04 || solid < 0.3) { fs.unlinkSync(cut); console.log(`${path.basename(cut)}: dropped (fill ${fill.toFixed(2)}, solid ${solid.toFixed(2)})`); }
  }
  for (const p of pics) {
    const tiles = [];
    for (let k = 1; k <= 3; k++) for (const f of [`${p.id}-${k}.jpg`, `${p.id}-${k}-cut.png`]) {
      const full = path.join(img, f);
      if (!fs.existsSync(full)) continue;
      const pic = await sharp(full).resize(560, 380, { fit: 'contain', background: '#808080' }).toBuffer();
      const label = Buffer.from(`<svg width="560" height="40"><rect width="560" height="40" fill="#000"/><text x="10" y="28" font-size="24" fill="#fff" font-family="Arial">${f}</text></svg>`);
      tiles.push(await sharp({ create: { width: 560, height: 420, channels: 3, background: '#808080' } }).composite([{ input: pic, top: 40, left: 0 }, { input: label, top: 0, left: 0 }]).png().toBuffer());
    }
    if (!tiles.length) { console.log(`${p.id}: no picture found`); continue; }
    const cols = Math.min(3, tiles.length), rows = Math.ceil(tiles.length / cols);
    await sharp({ create: { width: cols * 566, height: rows * 426, channels: 3, background: '#333' } })
      .composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * 566, top: Math.floor(i / cols) * 426 }))).png()
      .toFile(path.join(img, `${p.id}-sheet.png`));
    console.log(`${p.id}: ${tiles.length} file(s)`);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
