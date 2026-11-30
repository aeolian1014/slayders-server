'use strict';
// src/fast/design-render.js — draws a slide the AI DESIGNED (premium decks).
// The AI decides the composition on a 12 x 8 grid: which blocks, where, how big, which photo, which ground.
// This file guarantees the craft: every block gets its own rectangle, all text is measured and fitted inside it,
// text blocks may never share grid cells, text sits on a photo only with a scrim. A design that breaks a rule throws,
// and render-pptx.js draws that slide with its normal measured layout instead.

const { fitText, fitLine, fitOne, measure, lineH } = require('./fit');
const { uz } = require('./content');

const COLS = 12, ROWS = 8, GAP = 0.22;
const TYPES = ['label', 'title', 'text', 'serif', 'number', 'list', 'cards', 'photo', 'cutout', 'chart', 'table', 'steps', 'quote', 'compare', 'diagram', 'bar', 'bigword', 'glow'];
const DECOR = ['bar', 'bigword', 'glow']; // may overlap anything (drawn first, behind)
const ICON_NAMES = new Set(Object.keys(require('react-icons/lu')));

/** Validate + clean one slide design. @returns {object|null} null = unusable (the normal layout is used) */
function normalizeDesign(raw) {
  if (!raw || !Array.isArray(raw.blocks) || !raw.blocks.length) return null;
  const ground = ['dark', 'light', 'accent', 'photo'].includes(raw.ground) ? raw.ground : 'dark';
  const str = (v, n) => uz(String(v == null ? '' : v)).replace(/\s+/g, ' ').trim().slice(0, n);
  const items = (v, max) => (Array.isArray(v) ? v : []).slice(0, max).map(i => (typeof i === 'string' ? { t: str(i, 60), d: '' } : { t: str(i && i.t, 60), d: str(i && i.d, 160), icon: i && ICON_NAMES.has(i.icon) ? i.icon : '' })).filter(i => i.t);
  const blocks = [];
  for (const b of raw.blocks) {
    if (!b || !TYPES.includes(b.type) || !Array.isArray(b.at) || b.at.length !== 4) continue;
    let [c, r, cs, rs] = b.at.map(v => Math.round(Number(v)));
    if (![c, r, cs, rs].every(Number.isFinite)) continue;
    c = Math.min(COLS, Math.max(1, c)); r = Math.min(ROWS, Math.max(1, r));
    cs = Math.min(COLS - c + 1, Math.max(1, cs)); rs = Math.min(ROWS - r + 1, Math.max(1, rs));
    const o = { type: b.type, at: [c, r, cs, rs], bleed: ['left', 'right', 'top', 'bottom', 'full'].includes(b.bleed) ? b.bleed : '', align: ['left', 'center', 'right'].includes(b.align) ? b.align : 'left' };
    switch (b.type) {
      case 'label': case 'serif': case 'bigword': o.text = str(b.text, b.type === 'serif' ? 200 : 60); break;
      case 'title': o.text = str(b.text, 90); o.size = ['xl', 'l', 'm'].includes(b.size) ? b.size : 'l'; break;
      case 'text': o.text = str(b.text, 420); o.size = ['l', 'm', 's'].includes(b.size) ? b.size : 'm'; break;
      case 'number': o.value = str(b.value, 12); o.caption = str(b.caption, 90); o.source = str(b.source, 60); break;
      case 'list': o.items = items(b.items, 6); o.style = ['numbered', 'bullets', 'icons', 'rows'].includes(b.style) ? b.style : 'numbered'; break;
      case 'cards': o.items = items(b.items, 6); o.cols = Math.max(1, Math.min(4, Math.round(Number(b.cols) || Math.min(4, o.items.length)))); break;
      case 'steps': o.items = items(b.items, 5); break;
      case 'photo': o.img = str(b.img, 10); o.scrim = !!b.scrim; break;
      case 'cutout': o.subject = String(b.subject || '').replace(/[^\w\s-]/g, '').trim().slice(0, 40); o.img = str(b.img, 10); o.key = str(b.key, 20); o.painted = !!b.painted; if (!o.subject) continue; break;
      case 'glow': o.color = /^[0-9a-f]{6}$/i.test(String(b.color || '').replace('#', '')) ? String(b.color).replace('#', '') : ''; break;
      case 'quote': o.text = str(b.text, 220); o.source = str(b.source, 80); break;
      case 'compare': o.left = { head: str(b.left && b.left.head, 40), points: items(b.left && b.left.points, 4).map(i => i.t + (i.d ? ' — ' + i.d : '')) };
        o.right = { head: str(b.right && b.right.head, 40), points: items(b.right && b.right.points, 4).map(i => i.t + (i.d ? ' — ' + i.d : '')) }; break;
      case 'diagram': o.kind = ['rings', 'pyramid', 'funnel', 'cycle', 'matrix', 'dots'].includes(b.kind) ? b.kind : 'pyramid'; o.items = items(b.items, 6); o.value = Math.max(0, Math.min(100, Number(b.value) || 0)); break;
      case 'chart': {
        const labels = (Array.isArray(b.labels) ? b.labels : []).slice(0, 8).map(l => str(l, 16));
        const values = (Array.isArray(b.values) ? b.values : []).slice(0, 8).map(v => Number(String(v).replace(',', '.').replace(/[^\d.\-]/g, '')));
        const n = Math.min(labels.length, values.length);
        if (n < 2 || !values.slice(0, n).every(Number.isFinite)) continue;
        Object.assign(o, { chart: ['bar', 'line', 'area', 'pie', 'doughnut'].includes(b.chart) ? b.chart : 'bar', labels: labels.slice(0, n), values: values.slice(0, n), unit: str(b.unit, 8) });
        break;
      }
      case 'table': {
        const columns = (Array.isArray(b.columns) ? b.columns : []).slice(0, 5).map(x => str(x, 30));
        const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 6).map(rw => columns.map((_, i) => str(Array.isArray(rw) ? rw[i] : '', 60)));
        if (columns.length < 2 || rows.length < 1) continue;
        Object.assign(o, { columns, rows });
        break;
      }
      case 'bar': break;
    }
    if (['list', 'cards', 'steps'].includes(o.type) && o.items.length < 1) continue;
    if (['label', 'title', 'text', 'serif', 'bigword', 'quote'].includes(o.type) && !o.text) continue;
    if (o.type === 'number' && !o.value) continue;
    blocks.push(o);
  }
  if (!blocks.some(b => !DECOR.includes(b.type))) return null;
  return { ground, photo: str(raw.photo, 10), blocks };
}

/** Grid cell -> inches. Bleeding photos/bars run to the slide edge on that side. */
function rectOf(K, b, top) {
  const x0 = K.M, x1 = K.W - K.M, y0 = top, y1 = 6.8;
  const cw = (x1 - x0) / COLS, rh = (y1 - y0) / ROWS;
  const [c, r, cs, rs] = b.at;
  let x = x0 + (c - 1) * cw, y = y0 + (r - 1) * rh, w = cs * cw - GAP, h = rs * rh - GAP;
  if (c + cs - 1 === COLS) w = x1 - x; // the last column needs no gutter
  if (r + rs - 1 === ROWS) h = y1 - y;
  if (['photo', 'bar'].includes(b.type) && b.bleed) {
    if (b.bleed === 'left' || b.bleed === 'full') { w += x; x = 0; }
    if (b.bleed === 'right' || b.bleed === 'full') w = K.W - x;
    if (b.bleed === 'top' || b.bleed === 'full') { h += y; y = 0; }
    if (b.bleed === 'bottom' || b.bleed === 'full') h = K.H - y;
  }
  return { x, y, w, h };
}

/** The spacing guarantee: text blocks never share a grid cell; text on a photo needs that photo's scrim. */
function checkLayout(design) {
  const cells = new Map(); // "c,r" -> block
  const photos = design.blocks.filter(b => b.type === 'photo');
  for (const b of design.blocks) {
    if (DECOR.includes(b.type) || b.type === 'photo') continue;
    if (b.type === 'cutout') { // a cut-out subject owns its cells: no text on it
      const [c, r, cs, rs] = b.at;
      for (let i = c; i < c + cs; i++) for (let j = r; j < r + rs; j++) { const k = i + ',' + j; if (cells.has(k)) throw new Error('cutout overlaps ' + cells.get(k).type); cells.set(k, b); }
      continue;
    }
    const [c, r, cs, rs] = b.at;
    for (let i = c; i < c + cs; i++) for (let j = r; j < r + rs; j++) {
      const k = i + ',' + j;
      if (cells.has(k)) throw new Error(`${b.type} overlaps ${cells.get(k).type} at column ${i}, row ${j}`);
      cells.set(k, b);
      const under = photos.find(p => i >= p.at[0] && i < p.at[0] + p.at[2] && j >= p.at[1] && j < p.at[1] + p.at[3]);
      if (under && !under.scrim) throw new Error(`${b.type} sits on photo ${under.img} without a scrim`);
    }
  }
  const ph = photos.filter(p => !p.bleed);
  for (let a = 0; a < ph.length; a++) for (let b = a + 1; b < ph.length; b++) {
    const [p, q] = [ph[a].at, ph[b].at];
    if (p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3]) throw new Error('two photos overlap');
  }
}

// ---------------------------------------------------------------------------------------------------------------
async function renderDesigned(ctx, raw, content) {
  const K = require('./render-pptx').kit;
  const design = normalizeDesign(raw);
  if (!design) throw new Error('no usable design');
  checkLayout(design);
  const { T } = ctx;
  const ground = design.ground === 'photo' && !ctx.pictures[design.photo] ? 'dark' : design.ground;
  const dark = ground !== 'light';
  const acc = ground === 'accent' ? T.d1 : dark ? T.accD : T.accL;
  const C = { // colours for this ground
    title: ground === 'accent' ? T.d1 : dark ? 'FFFFFF' : T.ink,
    body: ground === 'accent' ? T.d1 : dark ? K.mix(T.d1, 'FFFFFF', 0.82) : K.mix(T.ink, T.light, 0.18),
    muted: ground === 'accent' ? K.mix(T.accD, T.d1, 0.6) : dark ? K.mix(T.d1, 'FFFFFF', 0.55) : T.muted,
    acc, line: ground === 'accent' ? T.d1 : dark ? K.mix(T.d1, 'FFFFFF', 0.2) : K.mix(T.light, T.ink, 0.2),
    ground: ground === 'accent' ? T.accD : dark ? T.d1 : T.light,
  };
  // faint outline words: a whisper of the ground's own colour (owner-approved "IMPORT" level), never a strong line
  C.ghost = K.mix(C.ground, ground === 'light' || ground === 'accent' ? (ground === 'accent' ? T.d1 : T.ink) : 'FFFFFF', ground === 'accent' ? 0.22 : 0.16);
  let s;
  if (ground === 'accent') s = K.colorSlide(ctx, T.accD);
  else s = await K.newSlide(ctx, dark);
  if (ground === 'photo') s.addImage({ data: await K.bakePicture(ctx.pictures[design.photo], 1920, 1080, 'full', T), x: 0, y: 0, w: K.W, h: K.H });
  const top = T.st === 'p-iconnav' ? 1.2 : 0.72;
  // photos + decoration first (behind), then the text blocks
  const rank = b => (DECOR.includes(b.type) ? 0 : b.type === 'photo' ? 1 : 2);
  const order = [...design.blocks].sort((a, b) => rank(a) - rank(b));
  const photos = design.blocks.filter(b => b.type === 'photo' && b.scrim && ctx.pictures[b.img]);
  const onPhoto = b => photos.some(p => b.at[0] < p.at[0] + p.at[2] && p.at[0] < b.at[0] + b.at[2] && b.at[1] < p.at[1] + p.at[3] && p.at[1] < b.at[1] + b.at[3]);
  const CP = { title: 'FFFFFF', body: K.mix(T.d1, 'FFFFFF', 0.85), muted: K.mix(T.d1, 'FFFFFF', 0.6), acc: T.accD, line: K.mix(T.d1, 'FFFFFF', 0.3) };
  // numbers that start on the same row share one size (a row of 3 giant numbers at 3 sizes looks accidental)
  const nums = design.blocks.filter(b => b.type === 'number');
  for (const b of nums) {
    const r = rectOf(K, b, top), room = Math.max(0.4, r.h * 0.62);
    b._own = fitOne(b.value, r.w * 0.75, Math.max(24, Math.min(220, Math.floor(room * 72 / 1.2))), 22, { font: T.num || T.head, bold: T.headBold !== false && !T.num }).pt;
  }
  for (const b of nums) b._maxPt = Math.min(...nums.filter(o => o.at[1] === b.at[1]).map(o => o._own));
  const used = new Set();
  for (const b of order) {
    const r = rectOf(K, b, top), lit = rank(b) === 2 && onPhoto(b); // text on a scrimmed photo is always light
    await BLOCKS[b.type](ctx, s, b, r, lit ? CP : C, K, lit ? true : dark, used);
  }
  ctx.dark = dark; // the next normal slide alternates from here
  await K.chrome(ctx, s, dark);
  if (content && content.notes) s.addNotes(String(content.notes));
}

// ---------- blocks: each draws ONLY inside its rectangle r = {x,y,w,h} ------------------------------------------
const tb = T => T.headBold !== false;

const BLOCKS = {
  bigword(ctx, s, b, r, C, K) {
    const { T } = ctx, BF = 'Bahnschrift SemiBold Condensed';
    const f = fitOne(b.text.toUpperCase(), r.w, 300, 60, { font: 'Segoe UI', bold: true });
    K.text(s, f.text, { x: r.x, y: r.y, w: r.w, h: Math.max(r.h, lineH(f.pt)), pt: f.pt, color: C.ground, transparency: 100, wrap: false, fontFace: BF, outline: { size: 1.25, color: C.ghost || K.mix(T.d1, 'FFFFFF', 0.16) } });
  },
  bar(ctx, s, b, r, C) { s.addShape('rect', { x: r.x, y: r.y, w: r.w, h: Math.min(r.h, 0.12), fill: { color: C.acc }, line: { type: 'none' } }); },

  label(ctx, s, b, r, C, K) {
    const L = K.lbl(ctx.T), f = fitLine(b.text.toUpperCase(), r.w, 11, 8, { font: L });
    K.text(s, f.text, { x: r.x, y: r.y, w: r.w, h: lineH(f.pt) + 0.04, pt: f.pt, color: C.acc, fontFace: L, charSpacing: 3, align: b.align });
  },
  title(ctx, s, b, r, C, K) {
    const { T } = ctx, cond = /Condensed/.test(T.head);
    const max = { xl: cond ? 130 : 84, l: cond ? 80 : 58, m: cond ? 50 : 40 }[b.size]; // premium: titles fill their block
    const f = fitText(b.text, r.w, r.h, max, 18, { font: T.head, bold: tb(T) });
    K.text(s, f.text, { x: r.x, y: r.y, w: r.w, h: f.h + 0.04, pt: f.pt, bold: tb(T), color: C.title, fontFace: T.head, align: b.align });
  },
  text(ctx, s, b, r, C, K) {
    const { T } = ctx, max = { l: 20, m: 16, s: 13 }[b.size];
    const f = fitText(b.text, r.w, r.h, max, 10.5, { font: T.body });
    K.text(s, f.text, { x: r.x, y: r.y, w: r.w, h: f.h + 0.04, pt: f.pt, color: C.body, fontFace: T.body, align: b.align });
  },
  serif(ctx, s, b, r, C, K) {
    const { T } = ctx, F = T.serif || 'Sitka Banner';
    const f = fitText(b.text, r.w, r.h, 36, 13, { font: F });
    K.text(s, f.text, { x: r.x, y: r.y, w: r.w, h: f.h + 0.04, pt: f.pt, italic: true, color: C.title, fontFace: F, align: b.align });
  },
  number(ctx, s, b, r, C, K) {
    const { T } = ctx, NF = T.num || T.head, NB = tb(T) && !T.num;
    const cap = b.caption ? fitText(b.caption, r.w, Math.max(0.3, r.h * 0.34), 18, 10, { font: T.body, bold: true }) : { h: 0 };
    const src = b.source ? 0.28 : 0;
    const room = Math.max(0.4, r.h - cap.h - src - (b.caption ? 0.12 : 0));
    // heavy display digits run ~30% wider than the average-letter estimate: measure against 75% of the width, never wrap
    const v = fitOne(b.value, r.w * 0.75, Math.max(24, Math.min(b._maxPt || 220, Math.floor(room * 72 / 1.2))), 22, { font: NF, bold: NB });
    K.text(s, v.text, { x: r.x, y: r.y, w: r.w, h: lineH(v.pt) + 0.02, pt: v.pt, bold: NB, color: C.acc, fontFace: NF, align: b.align, wrap: false });
    let y = r.y + lineH(v.pt) + 0.12;
    if (b.caption) { K.text(s, cap.text, { x: r.x, y, w: r.w, h: cap.h + 0.04, pt: cap.pt, bold: true, color: C.title, fontFace: T.body, align: b.align }); y += cap.h + 0.08; }
    if (b.source) K.text(s, fitLine(b.source.toUpperCase(), r.w, 9, 7, { font: K.lbl(T) }).text, { x: r.x, y, w: r.w, h: 0.24, pt: 8.5, color: C.muted, fontFace: K.lbl(T), align: b.align });
  },
  async list(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, n = b.items.length, gap = 0.16;
    const ih = (r.h - gap * (n - 1)) / n, mw = b.style === 'bullets' ? 0.32 : 0.62, tw = r.w - mw - 0.12;
    const tPt = Math.min(...b.items.map(i => fitText(i.t, tw, i.d ? ih * 0.45 : ih, 22, 11, { bold: true, font: T.body }).pt));
    for (let k = 0; k < n; k++) {
      const it = b.items[k], y = r.y + k * (ih + gap);
      const tt = fitText(it.t, tw, it.d ? ih * 0.45 : ih, tPt, Math.min(tPt, 11), { bold: true, font: T.body });
      const dd = it.d ? fitText(it.d, tw, Math.max(0.2, ih - tt.h - 0.06), 17, 11, { font: T.body }) : null;
      if (b.style === 'rows' && k > 0) s.addShape('line', { x: r.x, y: y - gap / 2, w: r.w, h: 0, line: { color: C.line, width: 0.75 } });
      if (b.style === 'numbered' || b.style === 'rows') {
        const np = Math.max(12, Math.min(30, Math.floor(Math.min(ih, 0.7) * 72 / 1.2)));
        K.text(s, String(k + 1).padStart(2, '0'), { x: r.x, y, w: mw, h: lineH(np) + 0.02, pt: np, bold: tb(T), color: C.acc, fontFace: T.num || T.head });
      } else if (b.style === 'icons') {
        const d = Math.min(0.5, ih);
        await K.iconBadge(s, T, dark, it.icon || 'LuCircleCheck', r.x, y, d);
      } else s.addShape('ellipse', { x: r.x + 0.04, y: y + lineH(tt.pt) / 2 - 0.07, w: 0.14, h: 0.14, fill: { color: C.acc }, line: { type: 'none' } });
      K.text(s, tt.text, { x: r.x + mw + 0.12, y, w: tw, h: tt.h + 0.03, pt: tt.pt, bold: true, color: C.title, fontFace: T.body });
      if (dd) K.text(s, dd.text, { x: r.x + mw + 0.12, y: y + tt.h + 0.06, w: tw, h: dd.h + 0.03, pt: dd.pt, color: C.body, fontFace: T.body });
    }
  },
  async cards(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, n = b.items.length, cols = Math.min(b.cols, n), rows = Math.ceil(n / cols), gap = 0.22;
    const cw = (r.w - gap * (cols - 1)) / cols, ch = (r.h - gap * (rows - 1)) / rows, pad = Math.min(0.28, cw * 0.1), tw = cw - 2 * pad;
    const badge = ch >= 2.0 ? Math.min(0.72, ch * 0.24) : 0;
    const room = ch - 2 * pad - (badge ? badge + 0.2 : 0);
    const tPt = Math.min(...b.items.map(i => fitText(i.t, tw, room * 0.42, 20, 11, { bold: true, font: T.body }).pt));
    const tH = Math.max(...b.items.map(i => measure(i.t, tw, tPt, T.body, true).h));
    const dPt = Math.min(...b.items.map(i => (i.d ? fitText(i.d, tw, Math.max(0.2, room - tH - 0.1), 17, 11, { font: T.body }).pt : 15)));
    for (let k = 0; k < n; k++) {
      const it = b.items[k], x = r.x + (k % cols) * (cw + gap), y = r.y + Math.floor(k / cols) * (ch + gap);
      K.card(s, T, dark, x, y, cw, ch);
      let ty = y + pad;
      if (badge) { await K.iconBadge(s, T, dark, it.icon || 'LuLightbulb', x + pad, ty, badge); ty += badge + 0.2; }
      const tt = fitText(it.t, tw, room * 0.5, tPt, Math.min(tPt, 11), { bold: true, font: T.body });
      K.text(s, tt.text, { x: x + pad, y: ty, w: tw, h: tt.h + 0.03, pt: tt.pt, bold: true, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
      if (it.d) {
        const dd = fitText(it.d, tw, Math.max(0.2, y + ch - pad - (ty + tH + 0.1)), dPt, Math.min(dPt, 11), { font: T.body });
        K.text(s, dd.text, { x: x + pad, y: ty + tH + 0.1, w: tw, h: dd.h + 0.03, pt: dd.pt, color: dark ? K.mix(T.cardD, 'FFFFFF', 0.8) : K.mix(T.ink, 'FFFFFF', 0.25), fontFace: T.body });
      }
    }
  },
  async cutout(ctx, s, b, r, C, K, dark, used) { // a subject without background, standing on the bottom of its area
    const file = ctx.pictures[b.key];
    if (!file) { if (b.img && ctx.pictures[b.img] && !used.has(b.img)) return BLOCKS.photo(ctx, s, { img: b.img, scrim: false }, r, C, K, dark, used); return; }
    if (b.painted) { // AI hero painted on the ground colour: fill the area, feather the edges into the slide
      const sharp = require('sharp'), W = Math.round(r.w * 150), H = Math.round(r.h * 150);
      const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="m" cx="0.5" cy="0.5" r="0.62"><stop offset="0.62" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#m)"/></svg>`);
      const buf = await sharp(file).resize(W, H, { fit: 'cover', position: 'centre' }).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
      s.addImage({ data: 'image/png;base64,' + buf.toString('base64'), x: r.x, y: r.y, w: r.w, h: r.h });
      return;
    }
    const m = await require('sharp')(file).metadata();
    const k = Math.min(r.w / m.width, r.h / m.height), w = m.width * k, h = m.height * k;
    s.addImage({ path: file, x: r.x + (r.w - w) / 2, y: r.y + r.h - h, w, h });
  },
  async glow(ctx, s, b, r, C, K) { // soft round light behind a subject or a number (the owner's red / colour glows)
    const c = b.color || C.acc, d = Math.max(r.w, r.h) * 1.3;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><radialGradient id="g"><stop offset="0" stop-color="#${c}" stop-opacity="0.55"/><stop offset="0.5" stop-color="#${c}" stop-opacity="0.18"/><stop offset="1" stop-color="#${c}" stop-opacity="0"/></radialGradient></defs><circle cx="300" cy="300" r="300" fill="url(#g)"/></svg>`;
    const data = 'image/png;base64,' + (await require('sharp')(Buffer.from(svg)).png().toBuffer()).toString('base64');
    s.addImage({ data, x: r.x + r.w / 2 - d / 2, y: r.y + r.h / 2 - d / 2, w: d, h: d });
  },  async photo(ctx, s, b, r, C, K, dark, used) {
    const { T } = ctx, img = ctx.pictures[b.img];
    if (!img) { K.card(s, T, dark, r.x, r.y, r.w, r.h); return; } // picture did not arrive: a quiet panel, never a hole
    used.add(b.img);
    s.addImage({ data: await K.bakePicture(img, Math.round(r.w * 150), Math.round(r.h * 150), b.scrim ? 'full' : 'none', T), x: r.x, y: r.y, w: r.w, h: r.h });
  },
  quote(ctx, s, b, r, C, K) {
    const { T } = ctx, F = T.serif || T.head;
    const markH = Math.min(1.0, r.h * 0.3);
    K.text(s, '“', { x: r.x - 0.05, y: r.y, w: 1.2, h: markH, pt: Math.max(40, Math.floor(markH * 72 / 1.1)), bold: true, color: C.acc, fontFace: F });
    const src = b.source ? 0.42 : 0;
    const f = fitText(b.text, r.w, Math.max(0.4, r.h - markH - src - 0.1), 40, 15, { font: F });
    K.text(s, f.text, { x: r.x, y: r.y + markH, w: r.w, h: f.h + 0.04, pt: f.pt, italic: true, color: C.title, fontFace: F });
    if (b.source) {
      const y = r.y + markH + f.h + 0.18;
      s.addShape('rect', { x: r.x, y: y + 0.11, w: 0.5, h: 0.04, fill: { color: C.acc }, line: { type: 'none' } });
      K.text(s, fitLine(b.source, r.w - 0.7, 14, 10, { font: T.body, bold: true }).text, { x: r.x + 0.7, y, w: r.w - 0.7, h: 0.28, pt: 13, bold: true, color: C.body, fontFace: T.body });
    }
  },
  steps(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, n = b.items.length, gap = 0.25, cw = (r.w - gap * (n - 1)) / n, badge = Math.min(0.6, r.h * 0.2);
    s.addShape('line', { x: r.x + badge / 2, y: r.y + badge / 2, w: r.w - badge, h: 0, line: { color: C.acc, width: 2 } });
    const room = r.h - badge - 0.25;
    const tPt = Math.min(...b.items.map(i => fitText(i.t, cw, room * 0.4, 19, 11, { bold: true, font: T.body }).pt));
    const tH = Math.max(...b.items.map(i => measure(i.t, cw, tPt, T.body, true).h));
    for (let k = 0; k < n; k++) {
      const it = b.items[k], x = r.x + k * (cw + gap);
      s.addShape('ellipse', { x, y: r.y, w: badge, h: badge, fill: { color: C.acc }, line: { color: dark ? T.d1 : T.light, width: 3 } });
      K.text(s, String(k + 1), { x, y: r.y, w: badge, h: badge, pt: Math.max(11, Math.floor(badge * 30)), bold: true, color: dark ? T.d1 : 'FFFFFF', fontFace: T.head, align: 'center', valign: 'middle' });
      const ty = r.y + badge + 0.25;
      K.text(s, fitText(it.t, cw, tH, tPt, Math.min(tPt, 11), { bold: true, font: T.body }).text, { x, y: ty, w: cw, h: tH + 0.03, pt: tPt, bold: true, color: C.title, fontFace: T.body });
      if (it.d) { const dd = fitText(it.d, cw, Math.max(0.2, room - tH - 0.1), 17, 11, { font: T.body }); K.text(s, dd.text, { x, y: ty + tH + 0.1, w: cw, h: dd.h + 0.03, pt: dd.pt, color: C.body, fontFace: T.body }); }
    }
  },
  compare(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, gap = 0.35, cw = (r.w - gap) / 2, hh = Math.min(0.6, r.h * 0.18), pad = 0.22;
    const all = [...b.left.points, ...b.right.points];
    const maxN = Math.max(b.left.points.length, b.right.points.length, 1);
    const per = (r.h - hh - pad * 2) / maxN;
    const pPt = Math.min(...all.map(p => fitText(p, cw - 2 * pad - 0.3, per - 0.06, 17, 10, { font: T.body }).pt));
    [b.left, b.right].forEach((side, c) => {
      const x = r.x + c * (cw + gap), col = c === 0 ? C.acc : (T.acc2 || C.acc);
      K.card(s, T, dark, x, r.y, cw, r.h);
      s.addShape('rect', { x, y: r.y, w: cw, h: hh, fill: { color: col }, line: { type: 'none' } });
      K.text(s, fitLine(side.head, cw - 2 * pad, 18, 11, { bold: true, font: T.head }).text, { x: x + pad, y: r.y, w: cw - 2 * pad, h: hh, pt: Math.min(18, Math.floor(hh * 40)), bold: true, color: dark ? T.d1 : 'FFFFFF', fontFace: T.head, valign: 'middle' });
      side.points.forEach((p, i) => {
        const py = r.y + hh + pad + i * per;
        s.addShape('ellipse', { x: x + pad, y: py + 0.08, w: 0.14, h: 0.14, fill: { color: col }, line: { type: 'none' } });
        const f = fitText(p, cw - 2 * pad - 0.3, per - 0.06, pPt, Math.min(pPt, 10), { font: T.body });
        K.text(s, f.text, { x: x + pad + 0.3, y: py, w: cw - 2 * pad - 0.3, h: f.h + 0.03, pt: f.pt, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
      });
    });
  },
  table(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, nc = b.columns.length, pad = 0.12;
    const wts = b.columns.map((c, i) => Math.max(8, c.length, ...b.rows.map(rw => rw[i].length)));
    const tot = wts.reduce((a, v) => a + v, 0);
    const colW = wts.map(v => (v / tot) * r.w);
    let pt = 16, rowHs = [];
    for (; pt >= 9.5; pt -= 0.5) {
      const hdr = Math.max(...b.columns.map((c, i) => measure(c, colW[i] - 2 * pad, pt, T.body, true).h)) + 0.24;
      rowHs = [hdr, ...b.rows.map(rw => Math.max(...rw.map((c, i) => measure(c, colW[i] - 2 * pad, pt, T.body, false).h)) + 0.22)];
      if (rowHs.reduce((a, v) => a + v, 0) <= r.h) break;
    }
    const sum = rowHs.reduce((a, v) => a + v, 0);
    if (sum < r.h * 0.85) rowHs = rowHs.map(h => h * Math.min(1.4, (r.h * 0.85) / sum));
    let y = r.y;
    rowHs.forEach((rh, ri) => {
      const cells = ri === 0 ? b.columns : b.rows[ri - 1];
      const fill = ri === 0 ? C.acc : (ri % 2 ? K.cardFill(T, dark) : K.mix(K.cardFill(T, dark), dark ? 'FFFFFF' : T.ink, 0.05));
      s.addShape('rect', { x: r.x, y, w: r.w, h: rh, fill: { color: fill }, line: { type: 'none' } });
      let x = r.x;
      cells.forEach((c, i) => {
        const f = fitText(c, colW[i] - 2 * pad, rh - 0.08, pt, Math.min(pt, 9), { bold: ri === 0 || i === 0, font: T.body });
        K.text(s, f.text, { x: x + pad, y, w: colW[i] - 2 * pad, h: rh, pt: f.pt, bold: ri === 0 || i === 0, color: ri === 0 ? (dark ? T.d1 : 'FFFFFF') : (dark ? 'FFFFFF' : T.ink), fontFace: T.body, valign: 'middle' });
        x += colW[i];
      });
      y += rh;
    });
  },
  chart(ctx, s, b, r, C, K, dark) {
    const { T, pres } = ctx;
    const type = { bar: pres.charts.BAR, line: pres.charts.LINE, area: pres.charts.AREA, pie: pres.charts.PIE, doughnut: pres.charts.DOUGHNUT }[b.chart];
    const round = b.chart === 'pie' || b.chart === 'doughnut';
    const palette = T.neon || T.band || [C.acc, T.acc2 || C.acc, K.mix(C.acc, dark ? T.d1 : T.light, 0.4), K.mix(T.acc2 || C.acc, dark ? T.d1 : T.light, 0.4)];
    const opts = {
      x: r.x, y: r.y, w: r.w, h: r.h, showLegend: round, legendPos: 'r', legendFontSize: 11, legendColor: C.body, legendFontFace: T.body, showTitle: false,
      chartColors: round ? palette : [C.acc], catAxisLabelColor: C.muted, valAxisLabelColor: C.muted, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
      catAxisLabelFontFace: T.body, valAxisLabelFontFace: T.body, valGridLine: { color: C.line, size: 0.5 }, catGridLine: { style: 'none' },
      showValue: true, dataLabelColor: round ? 'FFFFFF' : C.title, dataLabelFontSize: 11, dataLabelFontFace: T.body, dataLabelFormatCode: '#,##0.##' + (b.unit === '%' ? '"%"' : ''),
    };
    if (b.chart === 'bar') Object.assign(opts, { barDir: 'col', barGapWidthPct: 55 });
    if (b.chart === 'line') Object.assign(opts, { lineSize: 3, lineDataSymbolSize: 8, dataLabelPosition: 't' });
    if (b.chart === 'doughnut') opts.holeSize = 60;
    s.addChart(type, [{ name: b.unit || 'Qiymat', labels: b.labels, values: b.values }], opts);
  },
  async diagram(ctx, s, b, r, C, K, dark) {
    const { T } = ctx, n = b.items.length, ground = dark ? T.d1 : T.light;
    const shades = k => (T.neon ? T.neon[k % T.neon.length] : K.mix(C.acc, ground, Math.min(0.6, k * 0.16)));
    if (b.kind === 'dots') { // 10 x 10 dots = 100 %, the first b.value in the accent (the owner's "62-90%" slide)
      const side = Math.min(r.h - (n ? 0.6 : 0), r.w), step = side / 10, d = step * 0.7;
      for (let k = 0; k < 100; k++) s.addShape('ellipse', { x: r.x + (k % 10) * step, y: r.y + Math.floor(k / 10) * step, w: d, h: d, fill: { color: k < Math.round(b.value) ? C.acc : K.mix(ground, dark ? 'FFFFFF' : T.ink, 0.12) }, line: { type: 'none' } });
      if (n) K.text(s, fitLine(b.items[0].t, r.w, 13, 9, { font: T.body }).text, { x: r.x, y: r.y + side + 0.15, w: r.w, h: 0.3, pt: 12, color: C.body, fontFace: T.body });
      return;
    }
    if (b.kind === 'matrix') return BLOCKS.cards(ctx, s, Object.assign({}, b, { cols: 2 }), r, C, K, dark);
    if (!n) return;
    if (b.kind === 'pyramid' || b.kind === 'funnel') { // levels as centred bars, narrow at the top (pyramid) or bottom (funnel)
      const gap = 0.08, lh = (r.h - gap * (n - 1)) / n;
      for (let k = 0; k < n; k++) {
        const t = b.kind === 'pyramid' ? (k + 1) / n : 1 - k / n * 0.65, w = r.w * Math.max(0.3, t), x = r.x + (r.w - w) / 2, y = r.y + k * (lh + gap);
        s.addShape('rect', { x, y, w, h: lh, fill: { color: shades(k) }, line: { type: 'none' } });
        const it = b.items[k], fg = T.neon ? T.d1 : (dark ? T.d1 : 'FFFFFF');
        const tt = fitText(it.d ? `${it.t} — ${it.d}` : it.t, w - 0.3, lh - 0.06, 16, 9, { bold: !it.d, font: T.body });
        K.text(s, tt.text, { x: x + 0.15, y, w: w - 0.3, h: lh, pt: tt.pt, bold: !it.d, color: fg, fontFace: T.body, align: 'center', valign: 'middle' });
      }
      return;
    }
    if (b.kind === 'rings') { // concentric rings on the left, the labels as a list on the right
      const side = Math.min(r.h, r.w * 0.48);
      for (let k = 0; k < n; k++) {
        const d = side * (1 - k / n * 0.8), o = (side - d) / 2;
        s.addShape('ellipse', { x: r.x + o, y: r.y + (r.h - side) / 2 + o, w: d, h: d, fill: { color: shades(k), transparency: 80 }, line: { color: shades(k), width: 2 } });
      }
      return BLOCKS.list(ctx, s, { items: b.items, style: 'numbered' }, { x: r.x + side + 0.35, y: r.y, w: r.w - side - 0.35, h: r.h }, C, K, dark);
    }
    // cycle: circles round a centre, each with its label inside
    const side = Math.min(r.w, r.h), R = side / 2, cx = r.x + r.w / 2, cy = r.y + r.h / 2, d = Math.min(R * 0.95, (2 * Math.PI * R * 0.62) / n);
    s.addShape('ellipse', { x: cx - R * 0.62, y: cy - R * 0.62, w: R * 1.24, h: R * 1.24, fill: { type: 'none' }, line: { color: C.line, width: 1.25, dashType: 'dash' } });
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + k * 2 * Math.PI / n, x = cx + Math.cos(a) * R * 0.62 - d / 2, y = cy + Math.sin(a) * R * 0.62 - d / 2;
      s.addShape('ellipse', { x, y, w: d, h: d, fill: { color: shades(k) }, line: { type: 'none' } });
      const f = fitText(b.items[k].t, d * 0.72, d * 0.6, 14, 8, { bold: true, font: T.body });
      K.text(s, f.text, { x: x + d * 0.14, y, w: d * 0.72, h: d, pt: f.pt, bold: true, color: T.neon ? T.d1 : (dark ? T.d1 : 'FFFFFF'), fontFace: T.body, align: 'center', valign: 'middle' });
    }
  },
};

module.exports = { renderDesigned, normalizeDesign, checkLayout, COLS, ROWS };
