'use strict';
// node tools/assemble.js [--only 3,4,5] [--out out/deck.pptx]
// Builds the deck from research.json + one module per slide: slides/s01.js, slides/s02.js, ...
// A slide module:  module.exports = function (pres, K, S, n, total) { const s = pres.addSlide(); ...; s.addNotes('...'); }
//   K = tools/kit.js helpers, S = research.json "direction" (palette, fonts...), n = slide number, total = slide count.
// A missing or crashing module becomes a plain title slide (reported), so a deck always exists.
const fs = require('node:fs');
const path = require('node:path');
const K = require('./kit');

const job = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const R = JSON.parse(fs.readFileSync(path.join(job, 'research.json'), 'utf8').replace(/^﻿/, ''));
const S = R.direction || {};
const slides = R.slides || [];
const total = slides.length;
const only = opt('--only') ? new Set(opt('--only').split(',').map(Number)) : null;
const out = path.resolve(job, opt('--out') || 'out/deck.pptx');

const pres = K.deck();
// designers often write chart type 'col'/'column' (not a pptxgenjs type): it silently corrupts the whole file
const CHARTS = new Set(Object.values(pres.ChartType || {}));
const addSlide = pres.addSlide.bind(pres);
pres.addSlide = (...a) => {
  const s = addSlide(...a), addChart = s.addChart.bind(s);
  s.addChart = (type, data, o = {}) => {
    if (typeof type === 'string' && /^col(umn)?$/i.test(type)) { type = 'bar'; o = { barDir: 'col', ...o }; }
    if (typeof type === 'string' && !CHARTS.has(type)) throw new Error(`unknown chart type '${type}', use one of ${[...CHARTS].join(', ')}`);
    return addChart(type, data, o);
  };
  return s;
};
const hex = v => String(v || '').replace('#', '') || null;
let bad = 0;
slides.forEach((sl, i) => {
  const n = i + 1;
  if (only && !only.has(n)) return;
  const file = path.join(job, 'slides', `s${String(n).padStart(2, '0')}.js`);
  const before = pres._slides.length;
  try {
    delete require.cache[require.resolve(file)];
    require(file)(pres, K, S, n, total);
    if (pres._slides.length === before) throw new Error('module added no slide');
  } catch (e) {
    bad++;
    console.error(`slide ${n}: ${e.message.split('\n')[0]}`);
    pres._slides.length = before; // drop a half-built slide
    const s = pres.addSlide();
    s.background = { color: hex(S.bg || (S.palette && S.palette.base)) || '111111' };
    s.addText(String(sl.title || ''), { x: 0.6, y: 2.6, w: 12, h: 1.2, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Segoe UI' });
  }
});
fs.mkdirSync(path.dirname(out), { recursive: true });
pres.writeFile({ fileName: out }).then(() => console.log(`wrote ${path.relative(job, out)} (${pres._slides.length} slides, ${bad} broken module(s))`));
