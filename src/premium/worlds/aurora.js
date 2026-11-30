'use strict';
// src/premium/worlds/aurora.js — "Aurora": night-sky ground with soft drifting light, frosted-glass panels, light-weight type,
// one glowing number per slide. Original art drawn in code (blurred colour fields + star dust); no template pieces.

const sharp = require('sharp');
const L = require('../layouts');
const { W, H, mix, fit, line, put, block, giantAt, rule, rect } = L;
const { makeWorld, M, RM, CW, pad } = require('../worldkit');
const { uz } = require('../../fast/content');

const palettes = [
  { name: 'violet-cyan', bg: '070B1E', card: '11173A', ink: 'F4F6FF', muted: 'C4CCEA', accent: '39E0F5', accent2: '9A6BFF', line: '2A3566', lo: '3A4586', dark: '070B1E', onDark: 'F4F6FF', mutedOnDark: 'B6BEE0', onAccent: '070B1E', blobs: ['6D4DF2', '1FB5E8', 'D14DDB'], grade: { dark: '050818', mid: '5A3FD1', light: 'C8F6FF' } },
  { name: 'rose-amber', bg: '0C0A1B', card: '1B1230', ink: 'FFF5FB', muted: 'DCCAE6', accent: 'FF7AC6', accent2: 'FFB86B', line: '3B2A5C', lo: '5B3F7A', dark: '0C0A1B', onDark: 'FFF5FB', mutedOnDark: 'D6C3E0', onAccent: '12081A', blobs: ['D42E8F', 'F59E3D', '6B3FE0'], grade: { dark: '12040F', mid: 'A1306F', light: 'FFE1F0' } },
  { name: 'emerald-ice', bg: '04120F', card: '0B2620', ink: 'EFFFF9', muted: 'BFE3D4', accent: '58F2B2', accent2: '3CC8FF', line: '1D4A3F', lo: '2A6B5B', dark: '04120F', onDark: 'EFFFF9', mutedOnDark: 'B3DACC', onAccent: '04120F', blobs: ['12A37A', '2B8CE0', '7B5CE6'], grade: { dark: '020D0A', mid: '137B63', light: 'D3FFEF' } },
];

const bgCache = new Map();
/** Night ground: blurred colour fields (positions change per slide), faint star dust. */
async function ground(pal, kind, variant) {
  const key = `${pal.name}${kind}${variant}`;
  if (bgCache.has(key)) return bgCache.get(key);
  const big = kind === 'cover' || kind === 'closing';
  const spots = [
    [[1250, 120, 520, 300], [250, 820, 560, 260], [800, 450, 300, 170]],
    [[250, 150, 520, 280], [1350, 760, 560, 300], [820, 470, 260, 150]],
    [[1400, 450, 420, 380], [200, 300, 480, 240], [700, 880, 520, 200]],
    [[820, 40, 620, 240], [1450, 840, 480, 280], [150, 640, 380, 300]],
  ][variant % 4];
  let s = variant * 7919 + 13; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const ell = spots.map((p, i) => `<ellipse cx="${p[0]}" cy="${p[1]}" rx="${p[2] * (big ? 1.2 : 0.9)}" ry="${p[3] * (big ? 1.2 : 0.9)}" fill="#${pal.blobs[i]}" fill-opacity="${big ? 0.55 : 0.34 - i * 0.05}" transform="rotate(${-18 + i * 24} ${p[0]} ${p[1]})"/>`).join('');
  let stars = '';
  for (let i = 0; i < 90; i++) stars += `<circle cx="${(rnd() * 1600).toFixed(0)}" cy="${(rnd() * 900).toFixed(0)}" r="${(0.6 + rnd() * 1.4).toFixed(1)}" fill="#fff" fill-opacity="${(0.12 + rnd() * 0.45).toFixed(2)}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="95"/></filter></defs>
    <rect width="1600" height="900" fill="#${pal.bg}"/><g filter="url(#b)">${ell}</g>${stars}</svg>`;
  const out = 'image/jpeg;base64,' + (await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer()).toString('base64');
  bgCache.set(key, out);
  return out;
}

/** Orb: soft glowing sphere with thin orbit rings (used where no photo arrived). Transparent PNG. */
async function orb(pal, size = 900) {
  const c = size / 2;
  const rings = [0.28, 0.4, 0.5].map((r, i) => `<ellipse cx="${c}" cy="${c}" rx="${size * r}" ry="${size * r * (0.32 + i * 0.12)}" fill="none" stroke="#${i % 2 ? pal.accent2 : pal.accent}" stroke-width="2" stroke-opacity="${0.7 - i * 0.15}" transform="rotate(${-24 + i * 36} ${c} ${c})"/>`).join('');
  const dots = [[0.62, 0.3], [0.2, 0.55], [0.74, 0.7]].map(([x, y], i) => `<circle cx="${size * x}" cy="${size * y}" r="${7 - i}" fill="#${pal.accent}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><radialGradient id="g" cx="0.42" cy="0.38" r="0.7"><stop offset="0" stop-color="#${mix(pal.accent2, 'FFFFFF', 0.45)}"/><stop offset="0.45" stop-color="#${pal.accent2}"/><stop offset="1" stop-color="#${pal.bg}"/></radialGradient>
    <filter id="f"><feGaussianBlur stdDeviation="26"/></filter></defs><circle cx="${c}" cy="${c}" r="${size * 0.3}" fill="#${pal.accent}" fill-opacity="0.35" filter="url(#f)"/><circle cx="${c}" cy="${c}" r="${size * 0.22}" fill="url(#g)"/>${rings}${dots}</svg>`;
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}

/** Rings + dots: where no picture arrived. The offsets change with the slide number, so no two slides carry the same art. */
function rings(s, pal, cx, cy, base, n) {
  const dir = n % 2 ? 1 : -1;
  s.addShape('ellipse', { x: cx - base * 0.55, y: cy - base * 0.55, w: base * 1.1, h: base * 1.1, fill: { color: pal.accent2, transparency: 88 }, line: { type: 'none' } });
  [1, 0.78, 0.56, 0.34].forEach((k, i) => {
    const ox = dir * i * 0.11 * (1 + (n % 3) * 0.4), r = base * k;
    s.addShape('ellipse', { x: cx - r + ox, y: cy - r, w: 2 * r, h: 2 * r, fill: { type: 'none' }, line: { color: i % 2 ? pal.accent2 : pal.accent, width: i ? 1 : 1.75, transparency: 38 + i * 14 } });
  });
  [[0.3 + (n % 4) * 0.12, 0.9], [1.9 - (n % 3) * 0.2, 0.78], [3.9, 0.56]].forEach(([a, k], i) => {
    const r = base * k;
    s.addShape('ellipse', { x: cx + Math.cos(a) * r - 0.07, y: cy + Math.sin(a) * r - 0.07, w: 0.14, h: 0.14, fill: { color: i % 2 ? pal.accent2 : pal.accent }, line: { type: 'none' } });
  });
}

const glass = { fill: { color: 'FFFFFF', transparency: 91 }, line: { color: 'FFFFFF', width: 0.75, transparency: 76 } };
const F = { head: 'uiLight', headB: 'semi', body: 'ui', label: 'semi', num: 'uiLight', quote: 'serifI' };

const style = {
  name: 'aurora', palettes, F,
  async prepare(ctx) { ctx.art.placeholder = await orb(ctx.pal); },
  async bg(ctx, s, kind, n) { s.background = { data: await ground(ctx.pal, kind, n) }; },

  chrome(ctx, s, n, kick, o = {}) {
    const { pal } = ctx, x1 = o.x1 == null ? M : o.x1, x2 = o.x2 == null ? RM : o.x2;
    if (kick) {
      const f = line('semi', uz(kick).toUpperCase(), 5, 10.5, 8, { cs: 3 }), w = Math.min(5.8, f.text.length * 0.16 + 0.9);
      s.addShape('roundRect', { x: x1, y: 0.42, w, h: 0.38, rectRadius: 0.19, ...glass });
      s.addShape('ellipse', { x: x1 + 0.17, y: 0.55, w: 0.12, h: 0.12, fill: { color: pal.accent }, line: { type: 'none' } });
      put(s, 'semi', f, x1 + 0.4, 0.5, w - 0.5, { color: pal.accent, cs: 3 });
    }
    const foot = uz(`${ctx.plan.subject ? ctx.plan.subject + '  ·  ' : ''}${ctx.plan.title || ctx.plan.topic || ''}`);
    put(s, 'uiLight', line('uiLight', foot, Math.min(8.5, x2 - x1 - 1.2), 10.5, 8, { cs: 0.5 }), x1, 7.0, Math.min(8.5, x2 - x1 - 1.2), { color: pal.muted, cs: 0.5 });
    s.addShape('ellipse', { x: x2 - 0.5, y: 6.88, w: 0.5, h: 0.5, fill: { type: 'none' }, line: { color: pal.accent, width: 1, transparency: 35 } });
    put(s, 'semi', line('semi', pad(n), 0.5, 11, 9), x2 - 0.5, 7.03, 0.5, { color: pal.accent, align: 'center' });
  },

  card(ctx, s, x, y, w, h, o = {}) {
    s.addShape('roundRect', { x, y, w, h, rectRadius: 0.2, ...(o.over ? { fill: { color: ctx.pal.bg, transparency: 12 }, line: glass.line } : glass) });
    s.addShape('line', { x: x + 0.3, y: y + 0.015, w: w - 0.6, h: 0, line: { color: 'FFFFFF', width: 0.75, transparency: 62 } });
  },
  mark(ctx, s, i, x, y, w) {
    put(s, 'uiLight', line('uiLight', pad(i + 1), w, 30, 20), x, y - 0.06, w, { color: ctx.pal.accent, lh: 1.0 });
  },
  async iconBadge(ctx, s, name, x, y, d) {
    s.addShape('ellipse', { x, y, w: d, h: d, fill: { color: 'FFFFFF', transparency: 90 }, line: { color: ctx.pal.accent, width: 1, transparency: 40 } });
    const p = d * 0.26;
    s.addImage({ data: await L.icon(name, ctx.pal.accent), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
  },
  accentRule(ctx, s, x, y, w) {
    s.addShape('roundRect', { x, y, w: Math.min(w, 1.0), h: 0.06, rectRadius: 0.03, fill: { color: ctx.pal.accent }, line: { type: 'none' } });
    s.addShape('roundRect', { x: x + 1.05, y, w: 0.3, h: 0.06, rectRadius: 0.03, fill: { color: ctx.pal.accent2 }, line: { type: 'none' } });
  },
  title(ctx, s, text, y = 0.95, w = CW, maxPt = 38) {
    const f = fit('uiLight', text, w, 1.3, maxPt + 2, 24, { lh: 1.05 });
    const b = put(s, 'uiLight', f, M, y, w, { color: ctx.pal.ink, lh: 1.05 });
    style.accentRule(ctx, s, M, b + 0.12, 1);
    return b;
  },
  track(ctx, s, x1, x2, y) {
    rule(s, x1, y, x2, y, ctx.pal.accent2, 1);
    s.addShape('ellipse', { x: x2 - 0.06, y: y - 0.06, w: 0.12, h: 0.12, fill: { color: ctx.pal.accent2 }, line: { type: 'none' } });
  },
  node(ctx, s, x, y) {
    s.addShape('ellipse', { x: x - 0.2, y: y - 0.2, w: 0.4, h: 0.4, fill: { color: ctx.pal.accent, transparency: 80 }, line: { type: 'none' } });
    s.addShape('ellipse', { x: x - 0.09, y: y - 0.09, w: 0.18, h: 0.18, fill: { color: ctx.pal.accent }, line: { type: 'none' } });
  },
  async picture(ctx, s, id, x, y, w, h, o = {}) {
    const pic = ctx.pics[id], { pal } = ctx;
    if (pic) {
      s.addImage({ data: await L.bake(pic, w, h, { bg: pal.bg, fades: o.fades }), x, y, w, h });
      s.addShape('roundRect', { x, y, w, h, rectRadius: 0.04, fill: { type: 'none' }, line: { color: 'FFFFFF', width: 1, transparency: 70 } });
      return true;
    }
    s.addShape('roundRect', { x, y, w, h, rectRadius: 0.2, ...glass });
    rings(s, pal, x + w / 2, y + h / 2, Math.min(w, h) * 0.42, ctx.fig = (ctx.fig || 0) + 1);
    return false;
  },

  async cover(ctx, s, sp, n) {
    const { pal, plan } = ctx;
    const pic = ctx.pics[sp.image];
    if (pic) {
      s.addImage({ data: await L.bake(pic, 6.6, H, { bg: pal.bg, fades: [{ edge: 'left', size: 0.6 }], shade: { dir: 'v', stops: [[0, 0.1], [0.7, 0], [1, 0.55]] } }), x: W - 6.6, y: 0, w: 6.6, h: H });
    } else {
      rings(s, pal, 10.2, 3.75, 3.0, n);
    }
    style.chrome(ctx, s, n, sp.kicker || 'TAQDIMOT', { x2: 6.4 });
    const ta = uz(sp.title_a), tb = uz(sp.title_b || ''), full = (ta + ' ' + tb).trim();
    const f = fit('uiLight', full, 6.7, 2.3, 60, 30, { lh: 1.02 });
    const runs = f.text === full && tb ? [{ text: ta + ' ', options: { color: pal.ink } }, { text: tb, options: { color: pal.accent } }] : null;
    put(s, 'uiLight', { ...f, h: 2.3 }, M, 1.4, 6.7, { color: pal.ink, lh: 1.02, runs, valign: 'bottom' }); // box 1.4-3.7, text sits on its bottom edge
    style.accentRule(ctx, s, M, 3.95, 1);
    if (sp.subtitle) block(s, 'uiLight', sp.subtitle, M, 4.3, 5.7, 1.0, 22, 14, { color: pal.mutedOnDark });
    const meta = [['BAJARDI', plan.author], ['GURUH', plan.group], ['ILMIY RAHBAR', plan.teacher]].filter(m => m[1]).slice(0, 3);
    meta.forEach(([k, v], i) => {
      const x = M + i * 2.2;
      s.addShape('roundRect', { x, y: 5.55, w: 2.05, h: 0.95, rectRadius: 0.14, ...glass });
      put(s, 'semi', line('semi', k, 1.8, 9, 7.5, { cs: 2 }), x + 0.16, 5.67, 1.8, { color: pal.accent, cs: 2 });
      block(s, 'ui', v, x + 0.16, 5.95, 1.8, 0.45, 13, 9.5, { color: pal.ink });
    });
  },

  async closing(ctx, s, sp, n) {
    const { pal } = ctx;
    const hasPic = await style.picture(ctx, s, sp.image, 8.3, 1.0, W - 8.3 - 0.7, 5.4, { fades: [] });
    style.chrome(ctx, s, n, sp.kicker || 'XULOSA', { x2: 7.8 });
    style.accentRule(ctx, s, M, 1.45, 1);
    const g = await giantAt(s, 'uiLight', (sp.big_word || 'RAHMAT').toUpperCase(), M - 0.05, 1.85, 7.2, 130, 1.7, { color: pal.accent });
    let y = g.bottom + 0.5;
    if (sp.statement) y = block(s, 'uiLight', sp.statement, M, y, 6.9, 1.9, 26, 15, { color: pal.ink }) + 0.4;
    if (sp.line) block(s, 'semi', sp.line.toUpperCase(), M, Math.min(y, 6.2), 6.9, 0.4, 13, 9, { color: pal.accent2, cs: 3 });
    return hasPic;
  },
};

module.exports = makeWorld(style);
