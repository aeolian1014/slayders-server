'use strict';
// src/premium/worlds/blueprint.js — "Blueprint": a technical drawing sheet. Graph-paper ground with a drawing frame, condensed caps titles,
// mono labels, outlined parts with corner ticks, dimension lines with arrowheads, a title block that carries the page number.
// Original: every line is drawn in code.

const sharp = require('sharp');
const L = require('../layouts');
const { W, H, mix, fit, line, put, block, giantAt, rule, rect } = L;
const { makeWorld, M, RM, CW, pad } = require('../worldkit');
const { uz } = require('../../fast/content');

const palettes = [
  { name: 'cobalt', bg: '0B2D6B', card: '0E3680', ink: 'F2F7FF', muted: 'B4CBF2', accent: 'FFE066', accent2: '7FD6FF', line: '5A87D6', lo: '3F6FC0', dark: '082357', onDark: 'F2F7FF', mutedOnDark: 'B4CBF2', onAccent: '0B2D6B', grid: ['FFFFFF', 0.07, 0.17], grade: { dark: '06183F', mid: '2F6FD0', light: 'E3F0FF' } },
  { name: 'graphite-lime', bg: '131921', card: '1B232E', ink: 'EEF3F7', muted: 'A3B2C1', accent: 'B6F23A', accent2: '5FD0FF', line: '4A5A6C', lo: '445366', dark: '0D1218', onDark: 'EEF3F7', mutedOnDark: 'A3B2C1', onAccent: '0D1218', grid: ['FFFFFF', 0.05, 0.13], grade: { dark: '0A0E13', mid: '3E5D78', light: 'E8F2F8' } },
  { name: 'mono-paper', mono: true, bg: 'EFEEE9', card: 'F7F6F2', ink: '1B1B1B', muted: '5E5E5A', accent: 'D6361C', accent2: '1B1B1B', line: '8E8E88', lo: 'A9A9A2', dark: '1B1B1B', onDark: 'F4F3EE', mutedOnDark: 'B7B6B0', onAccent: 'FFFFFF', grid: ['000000', 0.06, 0.15], grade: { dark: '101010', mid: '777770', light: 'F4F3EE' } },
];

const bgCache = new Map();
/** Graph-paper ground: 0.2 in minor grid, 1 in major grid, double drawing frame. */
async function paper(pal, dark) {
  const key = pal.name + dark;
  if (bgCache.has(key)) return bgCache.get(key);
  const base = dark && pal.mono ? pal.dark : pal.bg;
  const [gc, minorO, majorO] = dark && pal.mono ? ['FFFFFF', 0.06, 0.14] : pal.grid;
  const edge = dark && pal.mono ? pal.onDark : pal.ink;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs>
    <pattern id="m" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#${gc}" stroke-opacity="${minorO}" stroke-width="1"/></pattern>
    <pattern id="M" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M120 0H0V120" fill="none" stroke="#${gc}" stroke-opacity="${majorO}" stroke-width="1.5"/></pattern></defs>
    <rect width="1600" height="900" fill="#${base}"/><rect width="1600" height="900" fill="url(#m)"/><rect width="1600" height="900" fill="url(#M)"/>
    <rect x="30" y="30" width="1540" height="840" fill="none" stroke="#${edge}" stroke-opacity="0.55" stroke-width="2"/>
    <rect x="42" y="42" width="1516" height="816" fill="none" stroke="#${edge}" stroke-opacity="0.25" stroke-width="1"/></svg>`;
  const out = 'image/jpeg;base64,' + (await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer()).toString('base64');
  bgCache.set(key, out);
  return out;
}

/** Placeholder drawing: circle with crosshair, dimension arrows, hatch. Transparent PNG. */
async function drawing(pal, size = 900) {
  const c = size / 2, a = pal.accent2, k = pal.mono ? pal.ink : pal.ink;
  const hatch = Array.from({ length: 9 }, (_, i) => { const o = 140 + i * 24; return `<line x1="${c - 150 + o - 140}" y1="${c + 150}" x2="${c - 150 + o + 10}" y2="${c + 10}" stroke="#${a}" stroke-opacity="0.5" stroke-width="2"/>`; }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" fill="none" stroke-width="3">
    <circle cx="${c}" cy="${c}" r="${size * 0.34}" stroke="#${k}"/><circle cx="${c}" cy="${c}" r="${size * 0.22}" stroke="#${a}"/><circle cx="${c}" cy="${c}" r="${size * 0.05}" stroke="#${pal.accent}"/>
    <path d="M${c} ${size * 0.04}V${size * 0.96}M${size * 0.04} ${c}H${size * 0.96}" stroke="#${a}" stroke-opacity="0.8" stroke-dasharray="26 10 4 10"/>
    <path d="M${c - size * 0.34} ${size * 0.88}H${c + size * 0.34}M${c - size * 0.34} ${size * 0.85}V${size * 0.91}M${c + size * 0.34} ${size * 0.85}V${size * 0.91}" stroke="#${k}"/>
    <path d="M${size * 0.9} ${c - size * 0.22}V${c + size * 0.22}M${size * 0.87} ${c - size * 0.22}H${size * 0.93}M${size * 0.87} ${c + size * 0.22}H${size * 0.93}" stroke="#${k}"/>
    <rect x="${c - 150}" y="${c + 10}" width="150" height="150" stroke="#${a}" stroke-opacity="0.6"/>${hatch}</svg>`;
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}

const F = { head: 'cond', headB: 'semi', body: 'ui', label: 'mono', num: 'cond', quote: 'light' };
const fg = (ctx, dark) => (dark && ctx.pal.mono ? ctx.pal.onDark : ctx.pal.ink);
const mut = (ctx, dark) => (dark && ctx.pal.mono ? ctx.pal.mutedOnDark : ctx.pal.muted);
const ln = (ctx, dark) => (dark && ctx.pal.mono ? '77776F' : ctx.pal.line);

function arrowLine(s, x1, y1, x2, y2, color, width = 0.9, both = true) {
  s.addShape('line', { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), line: { color, width, beginArrowType: both ? 'triangle' : undefined, endArrowType: 'triangle' } });
}
function corners(s, x, y, w, h, color, l = 0.16) {
  L.cropMark(s, x, y, 1, 1, l, color, 1.25); L.cropMark(s, x + w, y, -1, 1, l, color, 1.25);
  L.cropMark(s, x, y + h, 1, -1, l, color, 1.25); L.cropMark(s, x + w, y + h, -1, -1, l, color, 1.25);
}
const caps = t => uz(String(t || '')).toUpperCase();

const style = {
  name: 'blueprint', palettes, F,
  async prepare(ctx) { ctx.art.placeholder = await drawing(ctx.pal); ctx.fig = 0; },
  async bg(ctx, s, kind) { s.background = { data: await paper(ctx.pal, kind === 'statement' || kind === 'quote' || kind === 'closing') }; },

  chrome(ctx, s, n, kick, o = {}) {
    const { pal } = ctx, dark = !!o.dark, c = fg(ctx, dark), m = mut(ctx, dark), x1 = o.x1 == null ? M : o.x1, x2 = o.x2 == null ? RM : o.x2;
    if (kick) put(s, 'mono', line('mono', `FIG. ${pad(n - 1)}  —  ${caps(kick)}`, Math.min(8.5, x2 - x1), 11, 8, { cs: 2 }), x1, 0.55, Math.min(8.5, x2 - x1), { color: pal.accent, cs: 2 });
    // title block: three cells in the lower right corner of the sheet
    const bw = Math.min(4.6, x2 - x1), bx = x2 - bw, by = 6.68, bh = 0.5;
    s.addShape('rect', { x: bx, y: by, w: bw, h: bh, fill: { type: 'none' }, line: { color: c, width: 1 } });
    [0.5, 0.78].forEach(f => s.addShape('line', { x: bx + bw * f, y: by, w: 0, h: bh, line: { color: c, width: 0.75 } }));
    const cell = (label, val, cx, cw) => {
      put(s, 'mono', line('mono', label, cw - 0.16, 7.5, 6, { cs: 1 }), cx + 0.08, by + 0.05, cw - 0.16, { color: m, cs: 1 });
      put(s, 'mono', line('mono', val, cw - 0.16, 10.5, 7.5), cx + 0.08, by + 0.22, cw - 0.16, { color: c });
    };
    cell('MAVZU', caps(ctx.plan.subject || ctx.plan.title || ''), bx, bw * 0.5);
    cell('LIST', `${pad(n)}/${pad(ctx.total)}`, bx + bw * 0.5, bw * 0.28);
    cell('MASSHTAB', '1 : 1', bx + bw * 0.78, bw * 0.22);
  },

  card(ctx, s, x, y, w, h, o = {}) {
    const { pal } = ctx, dark = !!o.dark;
    s.addShape('rect', { x, y, w, h, fill: { color: pal.mono ? pal.card : mix(pal.bg, 'FFFFFF', 0.045) }, line: { color: fg(ctx, dark), width: 1 } });
    corners(s, x - 0.07, y - 0.07, w + 0.14, h + 0.14, pal.accent2, 0.14);
    if (o.i != null) { // part tag on the top edge, like a callout in a drawing
      const tag = `A${o.i + 1}`;
      s.addShape('rect', { x: x + 0.22, y: y - 0.15, w: 0.52, h: 0.3, fill: { color: pal.mono ? pal.bg : pal.bg }, line: { color: pal.accent, width: 1 } });
      put(s, 'mono', line('mono', tag, 0.44, 10.5, 8), x + 0.22, y - 0.1, 0.52, { color: pal.accent, align: 'center' });
    }
  },
  mark(ctx, s, i, x, y, w) {
    s.addShape('rect', { x, y, w: 0.72, h: 0.44, fill: { type: 'none' }, line: { color: ctx.pal.accent, width: 1.25 } });
    put(s, 'mono', line('mono', `A${i + 1}`, 0.6, 16, 11), x, y + 0.075, 0.72, { color: ctx.pal.accent, align: 'center' });
  },
  async iconBadge(ctx, s, name, x, y, d) {
    s.addShape('rect', { x, y, w: d, h: d, fill: { type: 'none' }, line: { color: ctx.pal.accent2, width: 1.25 } });
    corners(s, x - 0.06, y - 0.06, d + 0.12, d + 0.12, ctx.pal.accent, 0.1);
    const p = d * 0.25;
    s.addImage({ data: await L.icon(name, ctx.pal.accent2), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
  },
  accentRule(ctx, s, x, y, w) { arrowLine(s, x, y + 0.03, x + Math.min(w, 1.3), y + 0.03, ctx.pal.accent, 1.25); },
  title(ctx, s, text, y = 0.95, w = CW, maxPt = 38) {
    const f = fit('cond', caps(text), w, 1.35, maxPt + 6, 26, { lh: 1.0 });
    const b = put(s, 'cond', f, M, y, w, { color: ctx.pal.ink, lh: 1.0 });
    arrowLine(s, M, b + 0.14, M + Math.min(w, 6.2), b + 0.14, ctx.pal.accent2, 0.9);
    return b;
  },
  track(ctx, s, x1, x2, y, n) {
    const { pal } = ctx;
    arrowLine(s, x1, y, x2, y, pal.accent2, 1.25);
    const seg = (x2 - x1) / n;
    for (let i = 0; i <= n; i++) s.addShape('line', { x: x1 + i * seg, y: y - 0.1, w: 0, h: 0.2, line: { color: pal.accent2, width: 1 } });
  },
  node(ctx, s, x, y) {
    s.addShape('rect', { x: x - 0.1, y: y - 0.1, w: 0.2, h: 0.2, fill: { color: ctx.pal.accent }, line: { color: ctx.pal.bg, width: 1.5 } });
  },
  async picture(ctx, s, id, x, y, w, h, o = {}) {
    const { pal } = ctx, pic = ctx.pics[id], dark = !!o.dark;
    ctx.fig += 1;
    if (pic) s.addImage({ data: await L.bake(pic, w, h, { bg: pal.bg }), x, y, w, h });
    else {
      rect(s, x, y, w, h, pal.mono ? pal.card : mix(pal.bg, 'FFFFFF', 0.05));
      const size = Math.min(w, h) * 0.92;
      s.addImage({ data: ctx.art.placeholder, x: x + (w - size) / 2, y: y + (h - size) / 2, w: size, h: size });
    }
    s.addShape('rect', { x, y, w, h, fill: { type: 'none' }, line: { color: fg(ctx, dark), width: 1.25 } });
    corners(s, x - 0.1, y - 0.1, w + 0.2, h + 0.2, pal.accent, 0.2);
    put(s, 'mono', line('mono', `FIG. ${pad(ctx.fig)}  —  1:1`, Math.min(w, 3), 9, 7, { cs: 1 }), x, y + h + 0.14, Math.min(w, 3), { color: mut(ctx, dark), cs: 1 });
    return !!pic;
  },

  async cover(ctx, s, sp, n) {
    const { pal, plan } = ctx;
    style.chrome(ctx, s, n, sp.kicker || 'TAQDIMOT', { x2: 8.4 });
    const ta = caps(sp.title_a), tb = caps(sp.title_b || ''), full = (ta + ' ' + tb).trim();
    const f = fit('cond', full, 7.2, 2.4, 72, 34, { lh: 0.98 });
    const runs = f.text === full && tb ? [{ text: ta + ' ', options: { color: pal.ink } }, { text: tb, options: { color: pal.accent } }] : null;
    put(s, 'cond', { ...f, h: 2.4 }, M, 1.25, 7.2, { color: pal.ink, lh: 0.98, runs, valign: 'bottom' }); // box 1.25-3.65
    arrowLine(s, M, 3.85, M + 6.4, 3.85, pal.accent2, 1);
    if (sp.subtitle) block(s, 'mono', sp.subtitle, M, 4.1, 6.7, 1.0, 15, 10, { color: pal.muted });
    s.addImage({ data: ctx.art.placeholder, x: 1.2, y: 3.15, w: 3.7, h: 3.7 });
    await style.picture(ctx, s, sp.image, 8.7, 0.95, W - 8.7 - 0.7, 3.85, {});
    // drawing title block
    const bx = 8.7, by = 5.2, bw = W - 8.7 - 0.7, rows = [['LOYIHA', caps(plan.topic || plan.title)], ['MUALLIF', caps(plan.author)], ['GURUH', caps(plan.group)], ['RAHBAR', caps(plan.teacher)], ['YIL', String(ctx.year)]].filter(r => r[1]);
    const rh = Math.min(0.33, 1.45 / rows.length);
    s.addShape('rect', { x: bx, y: by, w: bw, h: rh * rows.length, fill: { type: 'none' }, line: { color: pal.ink, width: 1 } });
    rows.forEach(([k, v], i) => {
      const yy = by + i * rh;
      if (i) s.addShape('line', { x: bx, y: yy, w: bw, h: 0, line: { color: pal.ink, width: 0.75 } });
      s.addShape('line', { x: bx + 1.15, y: yy, w: 0, h: rh, line: { color: pal.ink, width: 0.75 } });
      put(s, 'mono', line('mono', k, 1.0, 8.5, 7, { cs: 1 }), bx + 0.1, yy + rh * 0.2, 1.0, { color: pal.muted, cs: 1 });
      put(s, 'mono', line('mono', v, bw - 1.3, 10.5, 7.5), bx + 1.25, yy + rh * 0.18, bw - 1.3, { color: pal.accent });
    });
  },

  async closing(ctx, s, sp, n) {
    const { pal } = ctx, dark = true, c = fg(ctx, dark);
    await style.picture(ctx, s, sp.image, 8.2, 1.0, W - 8.2 - 0.7, 5.0, { dark });
    style.chrome(ctx, s, n, sp.kicker || 'XULOSA', { x2: 7.7, dark });
    const g = await giantAt(s, 'cond', caps(sp.big_word || 'RAHMAT'), M - 0.05, 1.3, 7.2, 130, 1.8, { color: pal.accent });
    arrowLine(s, M, g.bottom + 0.2, M + 6.6, g.bottom + 0.2, pal.accent2, 1);
    let y = g.bottom + 0.55;
    if (sp.statement) y = block(s, 'mono', sp.statement, M, y, 6.7, 1.9, 18, 11, { color: mut(ctx, dark) }) + 0.35;
    if (sp.line) block(s, 'mono', '> ' + caps(sp.line), M, Math.min(y, 5.9), 6.7, 0.4, 13, 9, { color: pal.accent, cs: 2 });
  },
};

module.exports = makeWorld(style);
