'use strict';
// src/premium/worlds/dossier.js — dark "classified file" world: crop marks, mono kickers, giant condensed numbers,
// outline lettering, duotone photos bleeding off the edge. Bahnschrift Condensed / Sitka italic / Cascadia Mono.

const L = require('../layouts');
const { W, H, mix, fit, line, put, block, giant, giantAt, rule, rect, cropMark, bake, outlineWord, dotSphere, dataField, icon, chart, notes } = L;
const { uz } = require('../../fast/content');

const M = 0.7, RM = W - 0.7, CW = RM - M;
const pad = (n, k = 2) => String(n).padStart(k, '0');
const manba = s => (s ? uz('MANBA: ' + String(s).replace(/^manba:?\s*/i, '').toUpperCase()) : '');

// 3 palette variants: signal red / amber / ice cyan. grade = duotone ramp for pictures.
const palettes = [
  { bg: '0A0A0C', accent: 'E8272D', bone: 'EDEAE4', muted: '8E8E92', grade: { dark: '0A0204', mid: '6E0F14', light: 'FFB7AA' } },
  { bg: '0C0A07', accent: 'F2A516', bone: 'F1ECE2', muted: '918A7C', grade: { dark: '0C0803', mid: '7B4B06', light: 'FFE3A6' } },
  { bg: '05090D', accent: '2FD3E6', bone: 'E6F1F3', muted: '849299', grade: { dark: '03090C', mid: '0B5868', light: 'C2F4FA' } },
];

function chrome(ctx, s, n) {
  const { pal } = ctx, mark = mix(pal.bg, 'FFFFFF', 0.6);
  cropMark(s, 0.3, 0.3, 1, 1, 0.32, mark); cropMark(s, W - 0.3, 0.3, -1, 1, 0.32, mark);
  cropMark(s, 0.3, H - 0.3, 1, -1, 0.32, mark); cropMark(s, W - 0.3, H - 0.3, -1, -1, 0.32, mark);
  const small = (t, x, y, w, o = {}) => put(s, 'mono', line('mono', t, w, 10, 8), x, y, w, Object.assign({ color: pal.muted, cs: 1 }, o));
  small(`${ctx.deck.code}  //  DOSSIER ${ctx.year}`, 0.5, 0.4, 6);
  const fl = line('mono', `● REC   FAYL ${pad(n)} / ${pad(ctx.total)}`, 4, 10, 8);
  put(s, 'mono', fl, W - 0.5 - 4, 0.4, 4, { align: 'right', color: pal.bone, cs: 1, runs: [{ text: '● ', options: { color: pal.accent } }, { text: `REC   FAYL ${pad(n)} / ${pad(ctx.total)}` }] });
  small(`41.2995° N  69.2401° E  //  TOSHKENT  //  KADR ${pad(n * 137 % 1500, 4)}`, 0.5, H - 0.62, 7);
  small(`${pad(n)} — ${pad(ctx.total)}`, W - 0.5 - 2, H - 0.62, 2, { align: 'right' });
}

const kicker = (ctx, s, n, text, y = 0.95, x = 0.74) => text && put(s, 'mono', line('mono', `FAYL ${pad(n - 1)} // ${uz(text)}`, 10, 12.5, 9, { cs: 3 }), x, y, 10, { color: ctx.pal.accent, cs: 3 });

/** Right-hand visual: the graded picture bleeding off the edge, or the dot sphere when no picture arrived. */
async function visual(ctx, s, id, x, y, w, h, fades, k) {
  const pic = ctx.pics[id];
  if (pic) { s.addImage({ data: await bake(pic, w, h, { bg: ctx.pal.bg, fades, shade: { dir: 'v', stops: y < 0.5 ? [[0, 0], [0.8, 0], [1, 0.85]] : [[0, 0.8], [0.12, 0], [0.82, 0], [1, 0.88]] } }), x, y, w, h }); return true; }
  const size = Math.min(w, h) * 0.98;
  s.addImage({ data: ctx.art.sphere, x: x + (w - size) / 2, y: y + (h - size) / 2, w: size, h: size });
  return false;
}

const layouts = {
  async cover(ctx, s, sp, n) {
    const { pal } = ctx, pic = ctx.pics[sp.image];
    if (pic) s.addImage({ data: await bake(pic, W, H, { bg: pal.bg, shade: { dir: 'h', stops: [[0, 0.95], [0.45, 0.72], [1, 0.12]] } }), x: 0, y: 0, w: W, h: H });
    else s.addImage({ data: ctx.art.field, x: 0, y: 0, w: W, h: H });
    // the outline word lives in the upper right only, never behind the title
    const o = await ctx.word();
    const maxH = 2.25, maxW = 6.2;
    const hh = Math.min(maxH, maxW / o.ratio), ww = hh * o.ratio;
    s.addImage({ data: o.data, x: RM - ww, y: 0.9, w: ww, h: hh });
    chrome(ctx, s, n);
    put(s, 'mono', line('mono', `FAYL 00 // ${sp.kicker || 'KIRISH'} // TASNIF: OCHIQ`, 11, 13, 9, { cs: 3 }), M + 0.04, 3.4, 11, { color: pal.accent, cs: 3 });
    await giant(s, 'cond', sp.title_a.toUpperCase(), M, 3.7, CW, 1.1, 76, { color: pal.bone });
    if (sp.title_b) await giant(s, 'cond', sp.title_b.toUpperCase(), M, 4.8, CW, 1.1, 76, { color: pal.accent });
    block(s, 'serifI', sp.subtitle, M + 0.04, 5.95, 9.4, 0.78, 24, 15, { color: mix(pal.bone, pal.bg, 0.2) });
  },

  async agenda(ctx, s, sp, n) {
    const { pal } = ctx;
    s.addImage({ data: ctx.art.sphere, x: 7.9, y: 1.15, w: 5.1, h: 5.1 });
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker || 'MUNDARIJA');
    block(s, 'cond', sp.title, M, 1.3, 7, 1.2, 66, 40, { color: pal.bone, lh: 1.0 });
    const items = sp.items, top = 2.55, rowH = Math.min(0.8, (6.6 - top) / items.length);
    items.forEach((it, i) => {
      const y = top + i * rowH;
      put(s, 'mono', line('mono', `[${pad(i + 1)}]`, 0.8, 13, 10), M + 0.04, y + 0.12, 0.8, { color: pal.accent });
      const tb = block(s, 'cond', it.t, M + 0.95, y, 6.2, 0.42, 25, 17, { color: pal.bone, lh: 1.0 });
      if (it.d) block(s, 'mono', it.d, M + 0.95, tb + 0.03, 6.2, 0.2, 10, 8, { color: pal.muted });
      rule(s, M, y + rowH - 0.02, M + 7.15, y + rowH - 0.02, mix(pal.bg, 'FFFFFF', 0.16), 0.75);
    });
  },

  async hero_number(ctx, s, sp, n) {
    const { pal } = ctx, k = ctx.heroN++;
    const noRoom = !ctx.pics[sp.image] && sp.number2;
    const hasImg = !!ctx.pics[sp.image]; // no picture: the sphere gets the upper part, the 2nd number the lower
    const hasPic = await visual(ctx, s, sp.image, 8.2, 0.95, W - 8.2, noRoom ? 3.8 : H - 0.95, [{ edge: 'left', size: 0.6 }, { edge: 'top', size: 0.1 }], k);
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    const m = /^([^\p{L}\p{N}]*)(.*)$/su.exec(sp.number), sym = m[1], rest = m[2];
    const allAccent = k % 2 === 1, bw = hasImg ? 8.4 : 7.3;
    const lab = fit('mono', sp.label.toUpperCase(), 7.6, 0.62, 13.5, 10, { cs: 1.2 }), st = fit('serifI', sp.statement, 8.0, 1.2, 30, 19);
    const maxGh = Math.max(1.6, Math.min(3.4, 4.8 - (0.75 + lab.h + st.h)));
    const em = await L.emWidth('cond', sp.number), gh = Math.min(240, bw * 72 / em, maxGh * 72 / 0.74) * 0.74 / 72;
    const total = gh + 0.45 + lab.h + 0.3 + st.h, y0 = 1.5 + Math.max(0, (4.95 - total) / 2);
    await giantAt(s, 'cond', sp.number, M - 0.1, y0, bw, 240, maxGh, {
      color: allAccent ? pal.accent : pal.bone,
      runs: allAccent || !sym ? null : [{ text: sym, options: { color: pal.accent } }, { text: rest, options: { color: pal.bone } }],
    });
    const y = put(s, 'mono', lab, M + 0.04, y0 + gh + 0.45, 7.6, { color: pal.bone, cs: 1.2 });
    put(s, 'serifI', st, M + 0.04, y + 0.3, 8.0, { color: mix(pal.bone, pal.bg, 0.12) });
    if (sp.source) block(s, 'mono', manba(sp.source), M + 0.04, 6.5, 8, 0.24, 10, 8, { color: pal.muted, cs: 0.8 });
    if (sp.number2) {
      await giantAt(s, 'cond', sp.number2.value, 9.4, 5.15, 3.2, 90, 0.9, { color: pal.bone, align: 'right' });
      block(s, 'mono', sp.number2.label.toUpperCase(), 9.4, 6.35, 3.2, 0.45, 10.5, 8, { color: pal.bone, align: 'right', cs: 1 });
    }
  },

  async statement(ctx, s, sp, n) {
    const { pal } = ctx, pic = ctx.pics[sp.image];
    if (pic) s.addImage({ data: await bake(pic, W, H, { bg: pal.bg, shade: { dir: 'h', stops: [[0, 0.95], [0.5, 0.8], [1, 0.5]] } }), x: 0, y: 0, w: W, h: H });
    else s.addImage({ data: ctx.art.field, x: 0, y: 0, w: W, h: H });
    const o = await outlineWord(sp.word || ctx.deck.motif_word, pal.bone, { opacity: 0.9 }), ww = Math.min(5.4, 3.2 * o.ratio), hh = ww / o.ratio;
    s.addImage({ data: o.data, x: RM - 0.1 - ww, y: 6.3 - hh, w: ww, h: hh });
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    let y = block(s, 'cond', sp.title, M, 1.35, 6.9, 2.5, 66, 34, { color: pal.bone, lh: 1.0 });
    y += 0.2;
    if (sp.punch) { y = block(s, 'cond', sp.punch.toUpperCase(), M + 0.04, y, 6.9, 0.9, 54, 30, { color: pal.accent, lh: 1.0 }) + 0.08; }
    if (sp.punch_label) y = block(s, 'mono', sp.punch_label.toUpperCase(), M + 0.04, y, 6.1, 0.5, 11.5, 9, { color: pal.muted, cs: 1 }) + 0.2;
    if (sp.body) block(s, 'light', sp.body, M + 0.04, y, 6.1, Math.max(0.6, 6.75 - y), 18, 12, { color: pal.bone });
  },

  async chart(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    block(s, 'cond', sp.title, M, 1.3, CW, 1.15, 48, 30, { color: pal.bone, lh: 1.0 });
    rect(s, 0.55, 2.55, 8.35, 3.95, mix(pal.bg, 'FFFFFF', 0.035), { color: mix(pal.bg, 'FFFFFF', 0.12), width: 0.75 });
    chart(s, ctx.pres, { type: sp.chart_type, labels: sp.labels, values: sp.values, name: sp.series_name, highlight: sp.highlight && sp.highlight.value }, {
      x: 0.7, y: 2.7, w: 8.05, h: 3.65, face: 'Cascadia Mono', text: pal.bone, grid: mix(pal.bg, 'FFFFFF', 0.13), hi: pal.accent, lo: mix(pal.bg, pal.accent, 0.5), bg: pal.bg,
      colors: [pal.accent, mix(pal.accent, pal.bone, 0.4), mix(pal.accent, pal.bg, 0.45), 'A8A8AC', '5C5C60'],
    });
    let y = 2.6;
    if (sp.highlight) {
      const g = await giantAt(s, 'cond', sp.highlight.value, 9.3, y + 0.1, 3.35, 100, 1.0, { color: pal.accent });
      y = block(s, 'mono', sp.highlight.label.toUpperCase(), 9.3, g.bottom + 0.3, 3.35, 0.7, 11, 8.5, { color: pal.bone, cs: 1 }) + 0.25;
    }
    if (sp.takeaway) block(s, 'serifI', sp.takeaway, 9.3, y, 3.35, Math.max(0.8, 6.5 - y), 22, 14, { color: mix(pal.bone, pal.bg, 0.12) });
    if (sp.source) block(s, 'mono', manba(sp.source), M + 0.04, 6.6, 9, 0.24, 10, 8, { color: pal.muted, cs: 0.8 });
  },

  async image_split(ctx, s, sp, n) {
    const { pal } = ctx, right = ctx.side++ % 2 === 0, vw = 6.1;
    const vx = right ? W - vw : 0;
    await visual(ctx, s, sp.image, vx, 0.9, vw, H - 0.9, [{ edge: right ? 'left' : 'right', size: 0.55 }, { edge: 'top', size: 0.1 }], ctx.heroN++);
    chrome(ctx, s, n);
    const tx = right ? M : 6.9, tw = right ? 6.4 : RM - 6.9;
    kicker(ctx, s, n, sp.kicker, 0.95, tx + 0.04);
    let y = block(s, 'cond', sp.title, tx, 1.35, tw, 1.9, 54, 32, { color: pal.bone, lh: 1.0 }) + 0.3;
    const per = (6.6 - y) / sp.points.length;
    sp.points.forEach((p, i) => {
      put(s, 'mono', line('mono', `[${pad(i + 1)}]`, 0.8, 12, 10), tx + 0.04, y + 0.08, 0.8, { color: pal.accent });
      const tb = block(s, 'cond', p.t, tx + 0.85, y, tw - 0.9, 0.5, 28, 18, { color: pal.bone, lh: 1.0 });
      block(s, 'light', p.d, tx + 0.85, tb + 0.04, tw - 0.9, Math.max(0.4, per - (tb - y) - 0.2), 15, 11, { color: mix(pal.bone, pal.bg, 0.15) });
      y += per;
    });
  },

  async cards(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    block(s, 'cond', sp.title, M, 1.3, CW, 1.15, 50, 30, { color: pal.bone, lh: 1.0 });
    const c = sp.cards, gap = 0.3, cw = (CW - gap * (c.length - 1)) / c.length;
    const cf = L.cardFits('cond', 'light', c, cw - 0.55, { tH: 1.0, tMax: 32, tMin: 22, dMax: 24, dMin: 14, top: 1.95, tail: 0.35, minCh: 4.4, maxCh: 4.4 });
    const ch = cf.ch, y0 = 2.3;
    for (let i = 0; i < c.length; i++) {
      const x = M + i * (cw + gap);
      rect(s, x, y0, cw, ch, mix(pal.bg, 'FFFFFF', 0.045), { color: mix(pal.bg, 'FFFFFF', 0.16), width: 0.75 });
      cropMark(s, x, y0, 1, 1, 0.22, pal.accent, 2);
      put(s, 'mono', line('mono', `[${pad(i + 1)}]`, 1, 12, 10), x + 0.3, y0 + 0.35, 1, { color: pal.accent });
      s.addImage({ data: await icon(c[i].icon, pal.accent), x: x + 0.3, y: y0 + 0.85, w: 0.85, h: 0.85 });
      put(s, 'cond', cf.tt[i], x + 0.3, y0 + 1.95, cw - 0.55, { color: pal.bone, lh: 1.0 });
      put(s, 'light', cf.dd[i], x + 0.3, y0 + 1.95 + cf.th + 0.15, cw - 0.55, { color: mix(pal.bone, pal.bg, 0.15), lh: 1.25 });
    }
  },

  async timeline(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    block(s, 'cond', sp.title, M, 1.3, CW, 1.15, 50, 30, { color: pal.bone, lh: 1.0 });
    const st = sp.steps, cw = CW / st.length, ly = 4.2;
    rule(s, M, ly, RM, ly, mix(pal.bg, 'FFFFFF', 0.3), 1);
    st.forEach((p, i) => {
      const x = M + i * cw;
      rect(s, x, ly - 0.08, 0.16, 0.16, pal.accent);
      const lab = p.label || pad(i + 1);
      put(s, 'cond', line('cond', lab.toUpperCase(), cw - 0.25, 58, 26), x, 3.15, cw - 0.25, { color: pal.accent, lh: 1.0 });
      const tb = block(s, 'cond', p.t, x, ly + 0.35, cw - 0.3, 0.95, 28, 16, { color: pal.bone, lh: 1.0 });
      block(s, 'light', p.d, x, tb + 0.1, cw - 0.3, Math.max(0.5, 6.6 - tb - 0.1), 16, 10.5, { color: mix(pal.bone, pal.bg, 0.15) });
    });
  },

  async compare(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    block(s, 'cond', sp.title, M, 1.3, CW, 1.15, 50, 30, { color: pal.bone, lh: 1.0 });
    const cw = 5.5, cols = [[M, sp.left, pal.bone, '–'], [RM - cw, sp.right, pal.accent, '+']];
    rule(s, W / 2, 2.75, W / 2, 6.6, mix(pal.bg, 'FFFFFF', 0.18), 0.75);
    s.addShape('rect', { x: W / 2 - 0.3, y: 4.35, w: 0.6, h: 0.42, fill: { color: pal.bg }, line: { color: pal.accent, width: 0.75 } });
    put(s, 'mono', line('mono', 'VS', 0.6, 12, 10), W / 2 - 0.3, 4.45, 0.6, { color: pal.accent, align: 'center', cs: 2 });
    for (const [x, side, col, mark] of cols) {
      block(s, 'cond', side.head, x, 2.7, cw, 0.7, 36, 22, { color: col, lh: 1.0 });
      rule(s, x, 3.5, x + cw, 3.5, col, 2);
      const per = (6.6 - 3.75) / side.points.length;
      side.points.forEach((p, i) => {
        put(s, 'mono', line('mono', `[${mark}]`, 0.6, 13, 10), x, 3.8 + i * per + 0.04, 0.6, { color: col });
        block(s, 'light', p, x + 0.65, 3.78 + i * per, cw - 0.7, per - 0.15, 18, 12, { color: pal.bone });
      });
    }
  },

  async quote(ctx, s, sp, n) {
    const { pal } = ctx, pic = ctx.pics[sp.image];
    if (pic) s.addImage({ data: await bake(pic, W, H, { bg: pal.bg, shade: { dir: 'v', stops: [[0, 0.82], [1, 0.9]] } }), x: 0, y: 0, w: W, h: H });
    else s.addImage({ data: ctx.art.field, x: 0, y: 0, w: W, h: H });
    s.addText('“', { x: M, y: 1.35, w: 1.6, h: 1.9, fontFace: 'Georgia', fontSize: 120, color: pal.accent, margin: 0, valign: 'top', wrap: false, fit: 'none' });
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker || 'TEZIS');
    const y = block(s, 'serifI', sp.quote, 1.5, 2.9, 10.4, 2.9, 40, 22, { color: pal.bone });
    if (sp.source) block(s, 'mono', '— ' + sp.source.toUpperCase(), 1.5, Math.max(y + 0.35, 5.9), 10.4, 0.4, 13.5, 9.5, { color: pal.accent, cs: 2 });
  },

  async stats_grid(ctx, s, sp, n) {
    const { pal } = ctx;
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker);
    block(s, 'cond', sp.title, M, 1.3, CW, 1.15, 50, 30, { color: pal.bone, lh: 1.0 });
    const st = sp.stats, cw = CW / st.length;
    const same = Math.min(...await Promise.all(st.map(v => L.giantPt('cond', v.value.toUpperCase(), cw - 0.4, 1.25, 120))));
    for (let i = 0; i < st.length; i++) {
      const x = M + i * cw, pw = cw - 0.4;
      if (i) rule(s, x - 0.2, 3.0, x - 0.2, 6.5, mix(pal.bg, 'FFFFFF', 0.15), 0.75);
      rect(s, x, 3.0, 0.6, 0.05, pal.accent);
      await giantAt(s, 'cond', st[i].value.toUpperCase(), x, 3.45, pw, same, 1.25, { color: i % 2 ? pal.accent : pal.bone });
      block(s, 'mono', st[i].label.toUpperCase(), x, 4.95, pw, 1.0, 12, 9, { color: pal.bone, cs: 1 });
      if (st[i].source) block(s, 'mono', st[i].source.toUpperCase(), x, 6.05, pw, 0.45, 9.5, 8, { color: pal.muted, cs: 0.5 });
    }
  },

  async closing(ctx, s, sp, n) {
    const { pal } = ctx, pic = ctx.pics[sp.image];
    if (pic) s.addImage({ data: await bake(pic, W, H, { bg: pal.bg, shade: { dir: 'v', stops: [[0, 0.78], [1, 0.9]] } }), x: 0, y: 0, w: W, h: H });
    else s.addImage({ data: ctx.art.field, x: 0, y: 0, w: W, h: H });
    s.addImage({ data: ctx.art.sphere, x: 8.5, y: 1.4, w: 4.7, h: 4.7 });
    chrome(ctx, s, n);
    kicker(ctx, s, n, sp.kicker || 'XULOSA');
    if (sp.statement) block(s, 'serifI', sp.statement, M + 0.04, 1.45, 7.5, 2.4, 36, 20, { color: pal.bone });
    await giantAt(s, 'cond', (sp.big_word || 'RAHMAT').toUpperCase(), M, 4.2, 8.0, 230, 2.0, { color: pal.bone });
    block(s, 'mono', (sp.line || '').toUpperCase(), M + 0.04, 6.55, 8, 0.3, 13, 9, { color: pal.accent, cs: 2 });
  },
};

/** Renders one slide; ctx has {pres, pal, deck, pics, art, word(), total, year, heroN, side}. */
async function renderSlide(ctx, sp, n) {
  const s = ctx.pres.addSlide();
  s.background = { color: ctx.pal.bg };
  await layouts[sp.layout](ctx, s, sp, n);
  notes(s, sp.notes);
}

/** Per-deck cached art. */
async function prepare(ctx) {
  const { pal } = ctx;
  ctx.art = { sphere: await dotSphere(pal.accent, pal.bone), field: await dataField(pal.bg, pal.accent, 3) };
  let w = null;
  ctx.word = async () => (w = w || await outlineWord(ctx.deck.motif_word, pal.accent));
  ctx.heroN = 0; ctx.side = 0;
}

module.exports = { name: 'dossier', palettes, prepare, renderSlide, layouts: Object.keys(layouts) };
