'use strict';
// src/premium/worlds/atlas.js — "Atlas": an old survey map. Aged parchment with a faint graticule, double-ruled frame, Sitka serif titles,
// Roman-numeral markers, plates with ruled borders, a compass rose, journeys drawn as dashed routes. Sepia-graded pictures.
// Original: parchment, graticule and compass are drawn in code.

const sharp = require('sharp');
const L = require('../layouts');
const { W, H, mix, fit, line, put, block, giantAt, rule, rect } = L;
const { makeWorld, M, RM, CW } = require('../worldkit');
const { uz } = require('../../fast/content');

const palettes = [
  { name: 'parchment', bg: 'E9DDC0', card: 'F3EAD3', ink: '33261A', muted: '6B5842', accent: '8E2F1D', accent2: '2F5E58', line: 'B5A27C', lo: 'A8956E', dark: '2A2017', onDark: 'F4E9CC', mutedOnDark: 'CDBF9C', accentOnDark: 'E0B25A', onAccent: 'F7EFD9', tone: ['8B6B43', 0.16], grade: { dark: '241709', mid: '8B6B43', light: 'F3E6C8' } },
  { name: 'sea-chart', bg: 'D5E1DA', card: 'E7F0EA', ink: '1B3237', muted: '4B6469', accent: 'B5482A', accent2: '1F5F70', line: '9DB4AB', lo: '8FA9A8', dark: '16303A', onDark: 'EAF3EE', mutedOnDark: 'B9D2CB', accentOnDark: 'F0B66B', onAccent: 'FBF4E8', tone: ['4F7C76', 0.14], grade: { dark: '10262B', mid: '4F8A8F', light: 'E8F4EF' } },
  { name: 'night-atlas', night: true, bg: '1D2A38', card: '263749', ink: 'F1E6C9', muted: 'BDB08F', accent: 'E0B25A', accent2: '86C1B2', line: '45586F', lo: '5A6E86', dark: '121B26', onDark: 'F1E6C9', mutedOnDark: 'BDB08F', accentOnDark: 'E0B25A', onAccent: '121B26', tone: ['0A1018', 0.3], grade: { dark: '0B1219', mid: '5C7A8C', light: 'F0E3C0' } },
];

const bgCache = new Map();
/** Aged paper: grain, soft stains, graticule arcs, darkened edges. dark = leather page (statement / quote / closing). */
async function parchment(pal, dark, variant) {
  const key = `${pal.name}${dark}${variant % 3}`;
  if (bgCache.has(key)) return bgCache.get(key);
  const base = dark ? pal.dark : pal.bg, gl = dark ? pal.accentOnDark : (pal.night ? pal.accent : pal.ink), go = dark ? 0.11 : (pal.night ? 0.12 : 0.08);
  const cx = [-150, 1750, -100][variant % 3], cy = [1050, 1000, -140][variant % 3];
  const arcs = Array.from({ length: 9 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${380 + i * 210}" fill="none" stroke="#${gl}" stroke-opacity="${go}" stroke-width="${i % 3 === 0 ? 2.2 : 1.2}"/>`).join('');
  const rays = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(a) * 2600}" y2="${cy + Math.sin(a) * 2600}" stroke="#${gl}" stroke-opacity="${go * 0.7}" stroke-width="1"/>`; }).join('');
  const tone = dark ? ['000000', 0.2] : pal.tone;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs>
    <filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${variant + 3}"/><feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  0 0 0 0.09 0"/></filter>
    <filter id="s"><feGaussianBlur stdDeviation="70"/></filter>
    <radialGradient id="v" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#${tone[0]}" stop-opacity="0"/><stop offset="1" stop-color="#${tone[0]}" stop-opacity="${tone[1] * 2}"/></radialGradient></defs>
    <rect width="1600" height="900" fill="#${base}"/>
    <g filter="url(#s)"><circle cx="${300 + variant * 400 % 900}" cy="${250 + variant * 170 % 500}" r="190" fill="#${tone[0]}" fill-opacity="${tone[1]}"/><circle cx="${1250 - variant * 210 % 500}" cy="${700 - variant * 90 % 300}" r="230" fill="#${tone[0]}" fill-opacity="${tone[1] * 0.8}"/></g>
    ${arcs}${rays}<rect width="1600" height="900" filter="url(#n)"/><rect width="1600" height="900" fill="url(#v)"/></svg>`;
  const out = 'image/jpeg;base64,' + (await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer()).toString('base64');
  bgCache.set(key, out);
  return out;
}

/** Compass rose: 16-point star, ring with ticks, N marker. Transparent PNG. */
async function compass(color, color2, size = 900) {
  const c = size / 2, R = size * 0.45;
  const pt = (a, r) => `${(c + Math.sin(a) * r).toFixed(1)},${(c - Math.cos(a) * r).toFixed(1)}`;
  let star = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, long = i % 4 === 0, mid = i % 2 === 0, r = long ? R : mid ? R * 0.72 : R * 0.5, w = Math.PI / (long ? 16 : 22);
    star += `<polygon points="${pt(a, r)} ${pt(a + w, R * 0.14)} ${pt(a - w, R * 0.14)}" fill="#${i % 8 === 0 ? color : color2}" fill-opacity="${long ? 0.92 : 0.6}" stroke="#${color}" stroke-width="2"/>`;
  }
  let ticks = '';
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, l = i % 6 === 0 ? 26 : 12; ticks += `<line x1="${pt(a, R * 1.12).split(',')[0]}" y1="${pt(a, R * 1.12).split(',')[1]}" x2="${pt(a, R * 1.12 + l).split(',')[0]}" y2="${pt(a, R * 1.12 + l).split(',')[1]}" stroke="#${color}" stroke-width="2.5"/>`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${R * 1.1}" fill="none" stroke="#${color}" stroke-width="4"/><circle cx="${c}" cy="${c}" r="${R * 0.96}" fill="none" stroke="#${color}" stroke-width="1.5" stroke-dasharray="3 9"/>${ticks}${star}<circle cx="${c}" cy="${c}" r="${R * 0.08}" fill="#${color}"/></svg>`;
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
const roman = n => ROMAN[n - 1] || String(n);
const F = { head: 'serifB', headB: 'serifB', body: 'serifI', label: 'serifB', num: 'serifB', quote: 'serifI' };
const caps = t => uz(String(t || '')).toUpperCase();
const fgOn = (ctx, dark) => (dark ? ctx.pal.onDark : ctx.pal.ink);
const acOn = (ctx, dark) => (dark ? ctx.pal.accentOnDark : ctx.pal.accent);

function diamond(s, x, y, d, color) { s.addShape('diamond', { x: x - d / 2, y: y - d / 2, w: d, h: d, fill: { color }, line: { type: 'none' } }); }

const style = {
  name: 'atlas', palettes, F,
  async prepare(ctx) { ctx.art.placeholder = await compass(ctx.pal.night ? ctx.pal.accent : ctx.pal.ink, ctx.pal.accent2); ctx.art.gold = await compass(ctx.pal.accentOnDark, ctx.pal.mutedOnDark); ctx.fig = 0; },
  async bg(ctx, s, kind, n) { s.background = { data: await parchment(ctx.pal, kind === 'statement' || kind === 'quote' || kind === 'closing', n) }; },

  chrome(ctx, s, n, kick, o = {}) {
    const { pal } = ctx, dark = !!o.dark, c = fgOn(ctx, dark), a = acOn(ctx, dark), x1 = o.x1 == null ? M : o.x1, x2 = o.x2 == null ? RM : o.x2;
    const fl = dark ? pal.accentOnDark : (pal.night ? pal.accent : pal.ink);
    s.addShape('rect', { x: 0.28, y: 0.28, w: W - 0.56, h: H - 0.56, fill: { type: 'none' }, line: { color: fl, width: 1.75, transparency: 25 } });
    s.addShape('rect', { x: 0.38, y: 0.38, w: W - 0.76, h: H - 0.76, fill: { type: 'none' }, line: { color: fl, width: 0.6, transparency: 35 } });
    [[0.33, 0.33], [W - 0.33, 0.33], [0.33, H - 0.33], [W - 0.33, H - 0.33]].forEach(([x, y]) => diamond(s, x, y, 0.2, a));
    if (kick) {
      const f = line('serifB', caps(kick), Math.min(6, x2 - x1 - 1), 11, 8, { cs: 4 }), w = Math.min(6, x2 - x1 - 1), cx = (x1 + x2) / 2;
      put(s, 'serifB', f, cx - w / 2, 0.58, w, { color: a, cs: 4, align: 'center' });
      rule(s, x1, 0.74, cx - w / 2 - 0.15, 0.74, fl, 0.75); rule(s, cx + w / 2 + 0.15, 0.74, x2, 0.74, fl, 0.75);
    }
    const foot = uz(`${ctx.plan.subject ? ctx.plan.subject + ' — ' : ''}${ctx.plan.title || ctx.plan.topic || ''}`);
    put(s, 'serifI', line('serifI', foot, Math.min(8.5, x2 - x1 - 1.2), 11, 8), x1, 6.95, Math.min(8.5, x2 - x1 - 1.2), { color: dark ? pal.mutedOnDark : pal.muted });
    s.addShape('ellipse', { x: x2 - 0.55, y: 6.78, w: 0.5, h: 0.5, fill: { type: 'none' }, line: { color: a, width: 1.25 } });
    put(s, 'serifB', line('serifB', roman(n), 0.46, 12, 7.5), x2 - 0.55, 6.93, 0.5, { color: a, align: 'center' });
  },

  card(ctx, s, x, y, w, h, o = {}) {
    const { pal } = ctx, fl = pal.night ? pal.accent : pal.ink;
    s.addShape('rect', { x, y, w, h, fill: { color: pal.card }, line: { color: fl, width: 1.25 } });
    s.addShape('rect', { x: x + 0.08, y: y + 0.08, w: w - 0.16, h: h - 0.16, fill: { type: 'none' }, line: { color: fl, width: 0.5, transparency: 40 } });
    [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([px, py]) => diamond(s, px, py, 0.14, pal.accent));
  },
  mark(ctx, s, i, x, y) {
    const { pal } = ctx;
    s.addShape('ellipse', { x, y: y - 0.02, w: 0.56, h: 0.56, fill: { type: 'none' }, line: { color: pal.accent, width: 1.5 } });
    s.addShape('ellipse', { x: x + 0.05, y: y + 0.03, w: 0.46, h: 0.46, fill: { type: 'none' }, line: { color: pal.accent, width: 0.5 } });
    put(s, 'serifB', line('serifB', roman(i + 1), 0.5, 15, 8), x, y + 0.12, 0.56, { color: pal.accent, align: 'center' });
  },
  async iconBadge(ctx, s, name, x, y, d) {
    const { pal } = ctx;
    s.addShape('ellipse', { x, y, w: d, h: d, fill: { type: 'none' }, line: { color: pal.accent2, width: 1.5 } });
    s.addShape('ellipse', { x: x + 0.06, y: y + 0.06, w: d - 0.12, h: d - 0.12, fill: { type: 'none' }, line: { color: pal.accent2, width: 0.5 } });
    const p = d * 0.27;
    s.addImage({ data: await L.icon(name, pal.accent2), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
  },
  accentRule(ctx, s, x, y, w) {
    const l = Math.min(w, 1.1), a = ctx.pal.accent;
    rule(s, x, y + 0.04, x + l / 2 - 0.12, y + 0.04, a, 1); diamond(s, x + l / 2, y + 0.04, 0.14, a); rule(s, x + l / 2 + 0.12, y + 0.04, x + l, y + 0.04, a, 1);
  },
  title(ctx, s, text, y = 0.95, w = CW, maxPt = 38) {
    const f = fit('serifB', text, w, 1.35, maxPt + 2, 24, { lh: 1.05 });
    const b = put(s, 'serifB', f, M, y, w, { color: ctx.pal.ink, lh: 1.05 });
    style.accentRule(ctx, s, M, b + 0.1, 1.3);
    return b;
  },
  track(ctx, s, x1, x2, y) {
    const { pal } = ctx;
    s.addShape('line', { x: x1, y, w: x2 - x1, h: 0, line: { color: pal.accent, width: 1.75, dashType: 'dash' } });
    diamond(s, x2 + 0.05, y, 0.22, pal.accent);
  },
  node(ctx, s, x, y) {
    const { pal } = ctx;
    s.addShape('ellipse', { x: x - 0.17, y: y - 0.17, w: 0.34, h: 0.34, fill: { color: pal.bg }, line: { color: pal.accent, width: 1.5 } });
    s.addShape('ellipse', { x: x - 0.07, y: y - 0.07, w: 0.14, h: 0.14, fill: { color: pal.accent }, line: { type: 'none' } });
  },
  async picture(ctx, s, id, x, y, w, h, o = {}) {
    const { pal } = ctx, pic = ctx.pics[id], fl = pal.night ? pal.accent : pal.ink;
    ctx.fig += 1;
    if (pic) s.addImage({ data: await L.bake(pic, w, h, { bg: pal.bg }), x, y, w, h });
    else {
      rect(s, x, y, w, h, pal.card);
      const size = Math.min(w, h) * 0.9;
      s.addImage({ data: ctx.art.placeholder, x: x + (w - size) / 2, y: y + (h - size) / 2, w: size, h: size });
    }
    s.addShape('rect', { x, y, w, h, fill: { type: 'none' }, line: { color: fl, width: 1.75 } });
    s.addShape('rect', { x: x - 0.09, y: y - 0.09, w: w + 0.18, h: h + 0.18, fill: { type: 'none' }, line: { color: fl, width: 0.6, transparency: 30 } });
    [[x - 0.09, y - 0.09], [x + w + 0.09, y - 0.09], [x - 0.09, y + h + 0.09], [x + w + 0.09, y + h + 0.09]].forEach(([px, py]) => diamond(s, px, py, 0.14, pal.accent));
    put(s, 'serifI', line('serifI', `Rasm ${roman(ctx.fig)}`, Math.min(w, 3), 10.5, 8), x, y + h + 0.17, Math.min(w, 3), { color: pal.muted });
    return !!pic;
  },

  async cover(ctx, s, sp, n) {
    const { pal, plan } = ctx;
    style.chrome(ctx, s, n, sp.kicker || 'ATLAS', {});
    s.addImage({ data: ctx.art.placeholder, x: -2.2, y: 5.0, w: 4.4, h: 4.4 });
    const ta = uz(sp.title_a), tb = uz(sp.title_b || ''), full = (ta + ' ' + tb).trim();
    const f = fit('serifB', full, 7.2, 2.4, 56, 30, { lh: 1.02 });
    const runs = f.text === full && tb ? [{ text: ta + ' ', options: { color: pal.ink } }, { text: tb, options: { color: pal.accent } }] : null;
    put(s, 'serifB', { ...f, h: 2.4 }, M + 0.2, 1.3, 7.2, { color: pal.ink, lh: 1.02, runs, valign: 'bottom' }); // box 1.3-3.7
    style.accentRule(ctx, s, M + 0.2, 3.9, 1.6);
    if (sp.subtitle) block(s, 'serifI', sp.subtitle, M + 0.2, 4.2, 6.6, 0.95, 22, 14, { color: pal.muted });
    const meta = [['Muallif', plan.author], ['Guruh', plan.group], ['Ilmiy rahbar', plan.teacher]].filter(m => m[1]).slice(0, 3);
    meta.forEach(([k, v], i) => {
      const yy = 5.35 + i * 0.42;
      put(s, 'serifI', line('serifI', k + ':', 1.5, 13, 10), 4.0, yy, 1.5, { color: pal.accent });
      block(s, 'serifB', v, 5.4, yy - 0.01, 3.1, 0.4, 15, 10, { color: pal.ink });
    });
    await style.picture(ctx, s, sp.image, 9.0, 1.0, W - 9.0 - 0.8, 4.7, {});
    s.addImage({ data: ctx.art.placeholder, x: W - 3.3, y: 4.3, w: 2.7, h: 2.7 });
  },

  async closing(ctx, s, sp, n) {
    const { pal } = ctx, ad = pal.accentOnDark;
    await style.picture(ctx, s, sp.image, 8.3, 1.1, W - 8.3 - 0.8, 5.0, { dark: true });
    style.chrome(ctx, s, n, sp.kicker || 'XULOSA', { x2: 7.8, dark: true });
    s.addImage({ data: ctx.art.gold, x: W - 2.5, y: 5.0, w: 3.4, h: 3.4 });
    const g = await giantAt(s, 'serifB', (sp.big_word || 'RAHMAT').toUpperCase(), M + 0.1, 1.45, 7.0, 120, 1.7, { color: ad });
    let y = g.bottom + 0.45;
    if (sp.statement) y = block(s, 'serifI', sp.statement, M + 0.1, y, 6.8, 1.9, 26, 15, { color: pal.onDark }) + 0.35;
    if (sp.line) block(s, 'serifB', caps(sp.line), M + 0.1, Math.min(y, 6.1), 6.8, 0.4, 13, 9, { color: ad, cs: 3 });
  },
};

module.exports = makeWorld(style);
