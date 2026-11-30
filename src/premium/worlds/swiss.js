'use strict';
// src/premium/worlds/swiss.js — clean light data world: strict grid, navy ink + ONE bright accent, Segoe UI Black titles,
// native charts, big number cards, duotone photos. Dark slides (cover, statement, quote, closing) set the rhythm.

const L = require('../layouts');
const { W, H, mix, fit, line, put, block, giantAt, rule, rect, bake, squares, icon, chart, notes } = L;
const { uz } = require('../../fast/content');

const M = 0.7, RM = W - 0.7, CW = RM - M;
const pad = (n, k = 2) => String(n).padStart(k, '0');
const manba = s => (s ? uz('Manba: ' + String(s).replace(/^manba:?\s*/i, '')) : '');
const shadow = () => ({ type: 'outer', color: '0A1A2A', opacity: 0.1, blur: 14, offset: 3, angle: 90 });

// 3 palette variants: navy + coral / ink + electric blue / forest + amber.
const palettes = [
  { bg: 'F3F6F9', card: 'FFFFFF', ink: '0B1F3A', muted: '5B6B7F', accent: 'FF5A36', dark: '0B1F3A', grade: { dark: '0B1F3A', mid: '5E4A5C', light: 'F1ECE8' } },
  { bg: 'F6F5F2', card: 'FFFFFF', ink: '14171C', muted: '64666B', accent: '2563EB', dark: '12161E', grade: { dark: '12161E', mid: '3A4A78', light: 'ECEFF6' } },
  { bg: 'F2F6F3', card: 'FFFFFF', ink: '0E3B2E', muted: '5C6E66', accent: 'F59E0B', dark: '0E3B2E', grade: { dark: '0A2A21', mid: '4F5C3A', light: 'F4EFDF' } },
];
const onDark = p => ({ text: 'FFFFFF', soft: mix(p.dark, 'FFFFFF', 0.72), faint: mix(p.dark, 'FFFFFF', 0.45), rule: mix(p.dark, 'FFFFFF', 0.16) });

function chrome(ctx, s, n, dark, kick, o = {}) {
  const x1 = o.x1 == null ? M : o.x1, x2 = o.x2 == null ? RM : o.x2;
  const { pal } = ctx, d = onDark(pal), col = dark ? d.faint : pal.muted;
  if (kick) put(s, 'semi', line('semi', `${pad(n - 1)} — ${uz(kick).toUpperCase()}`, 9, 11.5, 9, { cs: 3 }), M, 0.5, 9, { color: pal.accent, cs: 3 });
  rule(s, x1, 6.93, x2, 6.93, dark ? d.rule : mix(pal.bg, pal.ink, 0.13), 0.75);
  const foot = uz(`${ctx.plan.subject ? ctx.plan.subject + ' · ' : ''}${ctx.plan.title || ctx.plan.topic || ''}`);
  put(s, 'ui', line('ui', foot, Math.min(9.5, x2 - x1 - 1), 10, 8, { cs: 0.5 }), x1, 7.05, Math.min(9.5, x2 - x1 - 1), { color: col, cs: 0.5 });
  put(s, 'semi', line('semi', pad(n), 1, 12, 9), x2 - 1, 7.05, 1, { color: pal.accent, align: 'right' });
}

const title = (ctx, s, text, y = 0.95, w = CW, maxPt = 38, dark = false) =>
  block(s, 'black', text, M, y, w, 1.3, maxPt, 26, { color: dark ? '#FFFFFF'.slice(1) : ctx.pal.ink, lh: 1.05 });

/** Picture slot (graded, crisp edges) or the squares art on a tinted panel. */
async function visual(ctx, s, id, x, y, w, h, o = {}) {
  const pic = ctx.pics[id], { pal } = ctx;
  if (pic) { s.addImage({ data: await bake(pic, w, h, { bg: o.bg || pal.dark, fades: o.fades }), x, y, w, h }); return true; }
  rect(s, x, y, w, h, o.dark ? mix(pal.dark, pal.accent, 0.1) : mix(pal.bg, pal.accent, 0.1));
  const size = Math.min(w, h) * 0.95;
  s.addImage({ data: ctx.art.squares, x: x + (w - size) / 2, y: y + (h - size) / 2, w: size, h: size });
  return false;
}

const layouts = {
  async cover(ctx, s, sp, n) {
    const { pal, plan } = ctx, d = onDark(pal);
    s.background = { color: pal.dark };
    await visual(ctx, s, sp.image, 7.3, 0, W - 7.3, H, { dark: true, fades: [{ edge: 'left', size: 0.45 }] });
    chrome(ctx, s, n, true, null, { x2: 6.9 });
    put(s, 'semi', line('semi', (sp.kicker || 'TAQDIMOT') + (plan.subject ? '  ·  ' + plan.subject.toUpperCase() : ''), 6.4, 12, 9, { cs: 4 }), M, 0.95, 6.4, { color: pal.accent, cs: 4 });
    const ta = uz(sp.title_a), tb = uz(sp.title_b || '');
    const full = (ta + ' ' + tb).trim(), f = fit('black', full, 6.5, 3.2, 54, 30, { lh: 1.05 });
    const runs = f.text === full && tb ? [{ text: ta + ' ', options: { color: 'FFFFFF' } }, { text: tb, options: { color: pal.accent } }] : null;
    let y = put(s, 'black', f, M, 1.5, 6.5, { color: 'FFFFFF', lh: 1.05, runs });
    rect(s, M, y + 0.3, 0.9, 0.07, pal.accent);
    if (sp.subtitle) y = block(s, 'uiLight', sp.subtitle, M, y + 0.6, 6.2, 1.2, 22, 14, { color: d.soft });
    const meta = [['BAJARDI', plan.author], ['GURUH', plan.group], ['ILMIY RAHBAR', plan.teacher]].filter(m => m[1]).slice(0, 3);
    meta.forEach(([k, v], i) => {
      const x = M + i * 2.25;
      put(s, 'semi', line('semi', k, 2.1, 10, 8, { cs: 2 }), x, 5.75, 2.1, { color: pal.accent, cs: 2 });
      block(s, 'ui', v, x, 6.05, 2.1, 0.5, 14, 10, { color: 'FFFFFF' });
    });
  },

  async agenda(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker || 'REJA');
    title(ctx, s, sp.title, 0.9, 7.5, 46);
    const items = sp.items, top = 2.2, rowH = Math.min(0.88, (6.7 - top) / items.length);
    items.forEach((it, i) => {
      const y = top + i * rowH;
      put(s, 'black', line('black', pad(i + 1), 1, 34, 24), M, y + 0.03, 0.9, { color: pal.accent, lh: 1.0 });
      const tb = block(s, 'semi', it.t, M + 1.0, y, 6.3, 0.4, 22, 15, { color: pal.ink, lh: 1.1 });
      if (it.d) block(s, 'uiLight', it.d, M + 1.0, tb + 0.02, 6.3, 0.3, 14, 10.5, { color: pal.muted });
      if (i < items.length - 1) rule(s, M + 1.0, y + rowH - 0.07, M + 7.3, y + rowH - 0.07, mix(pal.bg, pal.ink, 0.12), 0.75);
    });
    s.addShape('roundRect', { x: 8.6, y: 1.0, w: RM - 8.6, h: 5.6, rectRadius: 0.12, fill: { color: pal.dark }, line: { type: 'none' }, shadow: shadow() });
    s.addImage({ data: ctx.art.squares, x: 9.3, y: 4.0, w: 3.0, h: 3.0 });
    put(s, 'semi', line('semi', 'MAQSAD', 3, 10.5, 8, { cs: 3 }), 9.0, 1.5, 3, { color: pal.accent, cs: 3 });
    block(s, 'semi', sp.lead || ctx.plan.topic || '', 9.0, 1.9, RM - 9.4, 2.4, 22, 14, { color: 'FFFFFF' });
  },

  async hero_number(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    const vx = 8.3, hasPic = await visual(ctx, s, sp.image, vx, 0, W - vx, 6.93, { fades: [] });
    const bw = 7.3, lab = fit('semi', sp.label, bw, 0.95, 20, 14), st = fit('uiLight', sp.statement, bw, 1.4, 24, 15);
    const em = await L.emWidth('black', sp.number), gh = Math.min(170, bw * 72 / em, 2.6 * 72 / 0.74) * 0.74 / 72;
    const total = 0.5 + gh + 0.5 + lab.h + 0.25 + st.h, y0 = 1.25 + Math.max(0, (5.1 - total) / 2);
    rect(s, M, y0, 0.9, 0.08, pal.accent);
    await giantAt(s, 'black', sp.number, M - 0.05, y0 + 0.5, bw, 170, 2.6, { color: pal.accent });
    let y = put(s, 'semi', lab, M, y0 + 0.5 + gh + 0.5, bw, { color: pal.ink });
    put(s, 'uiLight', st, M, y + 0.25, bw, { color: pal.muted });
    if (sp.source) block(s, 'ui', manba(sp.source), M, 6.42, 7.5, 0.3, 11, 8, { color: pal.muted });
    if (sp.number2 && hasPic) {
      s.addShape('rect', { x: vx, y: 5.3, w: W - vx, h: 1.63, fill: { color: pal.dark }, line: { type: 'none' } });
      await giantAt(s, 'black', sp.number2.value, vx + 0.3, 5.55, 2.4, 54, 0.6, { color: pal.accent });
      block(s, 'ui', sp.number2.label, vx + 0.3, 6.3, 4.0, 0.5, 12, 9, { color: 'FFFFFF' });
    }
  },

  async statement(ctx, s, sp, n) {
    const { pal } = ctx, d = onDark(pal), pic = ctx.pics[sp.image];
    s.background = { color: pal.dark };
    if (pic) s.addImage({ data: await bake(pic, W, H, { bg: pal.dark, shade: { dir: 'h', stops: [[0, 0.94], [0.55, 0.72], [1, 0.3]] } }), x: 0, y: 0, w: W, h: H });
    else s.addImage({ data: ctx.art.squares, x: 7.6, y: 0.8, w: 5.8, h: 5.8 });
    chrome(ctx, s, n, true, sp.kicker);
    rect(s, M, 1.2, 0.9, 0.08, pal.accent);
    let y = block(s, 'black', sp.title, M, 1.55, 8.4, 2.8, 50, 28, { color: 'FFFFFF', lh: 1.05 });
    if (sp.punch) y = block(s, 'black', sp.punch, M, y + 0.25, 8.4, 0.9, 44, 26, { color: pal.accent, lh: 1.05 });
    if (sp.punch_label) y = block(s, 'semi', sp.punch_label.toUpperCase(), M, y + 0.08, 8.4, 0.4, 12, 9, { color: d.faint, cs: 1.5 });
    if (sp.body) block(s, 'uiLight', sp.body, M, y + 0.3, 7.6, Math.max(0.7, 6.65 - y - 0.3), 20, 13, { color: d.soft });
  },

  async chart(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    title(ctx, s, sp.title, 0.95, CW, 36);
    s.addShape('roundRect', { x: M, y: 2.35, w: 8.3, h: 4.25, rectRadius: 0.1, fill: { color: pal.card }, line: { type: 'none' }, shadow: shadow() });
    chart(s, ctx.pres, { type: sp.chart_type, labels: sp.labels, values: sp.values, name: sp.series_name, highlight: sp.highlight && sp.highlight.value }, {
      x: M + 0.2, y: 2.5, w: 7.9, h: 3.95, face: 'Segoe UI', text: pal.ink, grid: mix(pal.card, pal.ink, 0.1), hi: pal.accent, lo: mix(pal.card, pal.ink, 0.72), bg: pal.card,
      colors: [pal.accent, pal.ink, mix(pal.ink, pal.card, 0.35), mix(pal.accent, pal.card, 0.45), mix(pal.ink, pal.card, 0.7)], onDark: 'FFFFFF',
    });
    let y = 2.4;
    if (sp.highlight) {
      const g = await giantAt(s, 'black', sp.highlight.value, 9.4, y + 0.1, RM - 9.4, 70, 0.85, { color: pal.accent });
      y = block(s, 'semi', sp.highlight.label, 9.4, g.bottom + 0.25, RM - 9.4, 0.9, 15, 11, { color: pal.ink }) + 0.3;
    }
    if (sp.takeaway) block(s, 'uiLight', sp.takeaway, 9.4, y, RM - 9.4, Math.max(0.8, 6.0 - y), 20, 13, { color: pal.muted });
    if (sp.source) block(s, 'ui', manba(sp.source), 9.4, 6.3, RM - 9.4, 0.3, 10.5, 8, { color: pal.muted });
  },

  async image_split(ctx, s, sp, n) {
    const { pal } = ctx, right = ctx.side++ % 2 === 0, vw = 5.7, vx = right ? W - vw : 0;
    await visual(ctx, s, sp.image, vx, 0, vw, H, { fades: [] });
    chrome(ctx, s, n, false, sp.kicker, right ? { x2: W - vw - 0.4 } : { x1: vw + 0.7 });
    const tx = right ? M : vw + 0.7, tw = right ? W - vw - M - 0.6 : RM - tx;
    let y = block(s, 'black', sp.title, tx, 1.05, tw, 1.9, 36, 24, { color: pal.ink, lh: 1.05 }) + 0.35;
    const per = (6.65 - y) / sp.points.length;
    sp.points.forEach((p, i) => {
      put(s, 'black', line('black', pad(i + 1), 0.8, 26, 18), tx, y, 0.8, { color: pal.accent, lh: 1.0 });
      const tb = block(s, 'semi', p.t, tx + 0.85, y, tw - 0.85, 0.5, 21, 15, { color: pal.ink, lh: 1.1 });
      block(s, 'uiLight', p.d, tx + 0.85, tb + 0.04, tw - 0.85, Math.max(0.4, per - (tb - y) - 0.25), 16, 11, { color: pal.muted });
      y += per;
    });
  },

  async cards(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    title(ctx, s, sp.title, 0.95, CW, 38);
    const c = sp.cards, gap = 0.35, cw = (CW - gap * (c.length - 1)) / c.length;
    const cf = L.cardFits('semi', 'uiLight', c, cw - 0.7, { tH: 0.95, tMax: 26, tMin: 16, dMax: 19, dMin: 12, top: 1.5, tail: 0.45, minCh: 3.6, maxCh: 4.1 });
    const ch = cf.ch, y0 = 2.5 + (4.1 - ch) / 2;
    for (let i = 0; i < c.length; i++) {
      const x = M + i * (cw + gap);
      s.addShape('roundRect', { x, y: y0, w: cw, h: ch, rectRadius: 0.1, fill: { color: pal.card }, line: { type: 'none' }, shadow: shadow() });
      s.addShape('ellipse', { x: x + 0.35, y: y0 + 0.4, w: 0.85, h: 0.85, fill: { color: mix(pal.card, pal.accent, 0.14) }, line: { type: 'none' } });
      s.addImage({ data: await icon(c[i].icon, pal.accent), x: x + 0.35 + 0.2, y: y0 + 0.4 + 0.2, w: 0.45, h: 0.45 });
      put(s, 'semi', cf.tt[i], x + 0.35, y0 + 1.5, cw - 0.7, { color: pal.ink, lh: 1.1 });
      put(s, 'uiLight', cf.dd[i], x + 0.35, y0 + 1.5 + cf.th + 0.12, cw - 0.7, { color: pal.muted });
    }
  },

  async timeline(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    title(ctx, s, sp.title, 0.95, CW, 38);
    const st = sp.steps, cw = CW / st.length, ly = 4.3;
    rule(s, M, ly, RM, ly, mix(pal.bg, pal.ink, 0.25), 1.5);
    st.forEach((p, i) => {
      const x = M + i * cw;
      s.addShape('ellipse', { x, y: ly - 0.11, w: 0.22, h: 0.22, fill: { color: pal.accent }, line: { color: pal.bg, width: 2 } });
      put(s, 'black', line('black', (p.label || pad(i + 1)), cw - 0.25, 40, 20), x, 3.35, cw - 0.25, { color: pal.accent, lh: 1.0 });
      const tb = block(s, 'semi', p.t, x, ly + 0.4, cw - 0.3, 0.9, 21, 14, { color: pal.ink, lh: 1.1 });
      block(s, 'uiLight', p.d, x, tb + 0.1, cw - 0.3, Math.max(0.5, 6.6 - tb - 0.1), 15, 10.5, { color: pal.muted });
    });
  },

  async compare(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    title(ctx, s, sp.title, 0.95, CW, 38);
    const gap = 0.4, cw = (CW - gap) / 2;
    [[M, sp.left, pal.dark], [M + cw + gap, sp.right, pal.accent]].forEach(([x, side, col]) => {
      s.addShape('roundRect', { x, y: 2.4, w: cw, h: 4.2, rectRadius: 0.1, fill: { color: pal.card }, line: { type: 'none' }, shadow: shadow() });
      rect(s, x, 2.4, cw, 0.8, col);
      const hf = fit('black', side.head, cw - 0.7, 0.7, 24, 16);
      put(s, 'black', hf, x + 0.35, 2.4 + (0.8 - hf.h) / 2, cw - 0.7, { color: 'FFFFFF' });
      const per = (6.45 - 3.45) / side.points.length;
      side.points.forEach((p, i) => {
        rect(s, x + 0.38, 3.52 + i * per + 0.1, 0.14, 0.14, col);
        block(s, 'ui', p, x + 0.75, 3.45 + i * per, cw - 1.1, per - 0.15, 19, 12, { color: pal.ink });
      });
    });
  },

  async quote(ctx, s, sp, n) {
    const { pal } = ctx, d = onDark(pal);
    s.background = { color: pal.dark };
    const hasVisual = !!sp.image;
    if (hasVisual) await visual(ctx, s, sp.image, W - 4.6, 0, 4.6, H, { dark: true, fades: [{ edge: 'left', size: 0.5 }] });
    chrome(ctx, s, n, true, sp.kicker || 'TEZIS', hasVisual ? { x2: W - 4.6 - 0.4 } : {});
    s.addText('“', { x: M, y: 1.0, w: 1.6, h: 2.0, fontFace: 'Georgia', fontSize: 130, color: pal.accent, margin: 0, valign: 'top', wrap: false, fit: 'none' });
    const w = hasVisual ? 7.6 : 10.8;
    const y = block(s, 'serifB', sp.quote, M + 0.1, 2.75, w, 3.0, 38, 22, { color: 'FFFFFF' });
    if (sp.source) block(s, 'semi', '— ' + sp.source.toUpperCase(), M + 0.1, Math.max(y + 0.35, 5.8), w, 0.4, 13, 9, { color: pal.accent, cs: 2 });
  },

  async stats_grid(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n, false, sp.kicker);
    title(ctx, s, sp.title, 0.95, CW, 38);
    const st = sp.stats, gap = 0.35, cw = (CW - gap * (st.length - 1)) / st.length, y0 = 2.5, ch = 4.1;
    const same = Math.min(...await Promise.all(st.map(v => L.giantPt('black', v.value, cw - 0.6, 1.2, 96))));
    for (let i = 0; i < st.length; i++) {
      const x = M + i * (cw + gap);
      s.addShape('roundRect', { x, y: y0, w: cw, h: ch, rectRadius: 0.1, fill: { color: pal.card }, line: { type: 'none' }, shadow: shadow() });
      rect(s, x + 0.35, y0 + 0.4, 0.7, 0.07, pal.accent);
      await giantAt(s, 'black', st[i].value, x + 0.3, y0 + 0.85, cw - 0.6, same, 1.2, { color: i % 2 ? pal.accent : pal.ink });
      block(s, 'semi', st[i].label, x + 0.35, y0 + 2.25, cw - 0.7, 1.15, 17, 11.5, { color: pal.ink });
      if (st[i].source) block(s, 'ui', st[i].source, x + 0.35, y0 + ch - 0.6, cw - 0.7, 0.35, 11, 8, { color: pal.muted });
    }
  },

  async closing(ctx, s, sp, n) {
    const { pal } = ctx, d = onDark(pal);
    s.background = { color: pal.dark };
    await visual(ctx, s, sp.image, 7.6, 0, W - 7.6, H, { dark: true, fades: [{ edge: 'left', size: 0.45 }] });
    chrome(ctx, s, n, true, sp.kicker || 'XULOSA', { x2: 7.2 });
    rect(s, M, 1.35, 0.9, 0.08, pal.accent);
    const g = await giantAt(s, 'black', (sp.big_word || 'RAHMAT').toUpperCase(), M - 0.05, 1.75, 7.0, 120, 1.6, { color: 'FFFFFF' });
    let y = g.bottom + 0.5;
    if (sp.statement) y = block(s, 'uiLight', sp.statement, M, y, 6.6, 1.9, 26, 15, { color: d.soft }) + 0.4;
    if (sp.line) block(s, 'semi', sp.line.toUpperCase(), M, Math.min(y, 6.2), 6.6, 0.4, 13, 9, { color: pal.accent, cs: 3 });
  },
};

async function renderSlide(ctx, sp, n) {
  const s = ctx.pres.addSlide();
  s.background = { color: ctx.pal.bg };
  await layouts[sp.layout](ctx, s, sp, n);
  notes(s, sp.notes);
}

async function prepare(ctx) {
  ctx.art = { squares: await squares(ctx.pal.accent, mix(ctx.pal.accent, 'FFFFFF', 0.4)) };
  ctx.heroN = 0; ctx.side = 0;
}

module.exports = { name: 'swiss', palettes, prepare, renderSlide, layouts: Object.keys(layouts) };
