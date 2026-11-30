'use strict';
// src/premium/worldkit.js — one layout engine for the newer premium worlds (aurora, blueprint, atlas).
// A world is only a STYLE: palettes, backgrounds, how a card / marker / picture frame / title is drawn.
// The kit lays out the twelve slide types (cover, agenda, hero_number, ...) and asks the style to draw the look.
// Nothing here copies a template: each world draws its own art in code (SVG -> PNG) and its own shapes.

const L = require('./layouts');
const { W, H, mix, fit, line, put, block, giantAt, rule, rect, icon, chart, notes, cardFits } = L;
const { uz } = require('../fast/content');

const M = 0.7, RM = W - 0.7, CW = RM - M;
const pad = (n, k = 2) => String(n).padStart(k, '0');
const manba = s => (s ? uz('Manba: ' + String(s).replace(/^manba:?\s*/i, '')) : '');

/**
 * @param {object} S style:
 *   name, palettes[], F{head,headB,body,label,num,quote}  font specs from layouts.FONTS
 *   prepare(ctx), bg(ctx,s,kind,n), chrome(ctx,s,n,kick,o), cover(ctx,s,sp,n)  (required)
 *   card(ctx,s,x,y,w,h,o), mark(ctx,s,i,x,y,w), iconBadge(ctx,s,name,x,y,d), picture(ctx,s,id,x,y,w,h,o),
 *   title(ctx,s,text,y,w,maxPt), accentRule(ctx,s,x,y,w), track(ctx,s,x1,x2,y,n), node(ctx,s,x,y,i), closing?(ctx,s,sp,n)
 */
function makeWorld(S) {
  const F = Object.assign({ head: 'black', headB: 'semi', body: 'uiLight', label: 'semi', num: 'black', quote: 'serifB' }, S.F);

  const defaults = {
    card(ctx, s, x, y, w, h) { s.addShape('roundRect', { x, y, w, h, rectRadius: 0.1, fill: { color: ctx.pal.card }, line: { type: 'none' } }); },
    mark(ctx, s, i, x, y, w) { put(s, F.num, line(F.num, pad(i + 1), w, 26, 18), x, y, w, { color: ctx.pal.accent, lh: 1.0 }); },
    async iconBadge(ctx, s, name, x, y, d) {
      s.addShape('ellipse', { x, y, w: d, h: d, fill: { color: mix(ctx.pal.card, ctx.pal.accent, 0.16) }, line: { type: 'none' } });
      const p = d * 0.24;
      s.addImage({ data: await icon(name, ctx.pal.accent), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
    },
    accentRule(ctx, s, x, y, w) { rect(s, x, y, Math.min(w, 0.9), 0.07, ctx.pal.accent); },
    title(ctx, s, text, y = 0.95, w = CW, maxPt = 38) { return block(s, F.head, text, M, y, w, 1.3, maxPt, 24, { color: ctx.pal.ink, lh: 1.05 }); },
    track(ctx, s, x1, x2, y) { rule(s, x1, y, x2, y, ctx.pal.line, 1.5); },
    node(ctx, s, x, y) { s.addShape('ellipse', { x, y: y - 0.11, w: 0.22, h: 0.22, fill: { color: ctx.pal.accent }, line: { color: ctx.pal.bg, width: 2 } }); },
    async picture(ctx, s, id, x, y, w, h, o = {}) {
      const pic = ctx.pics[id];
      if (pic) { s.addImage({ data: await L.bake(pic, w, h, { bg: ctx.pal.bg, fades: o.fades }), x, y, w, h }); return true; }
      rect(s, x, y, w, h, mix(ctx.pal.bg, ctx.pal.accent, 0.1));
      if (ctx.art.placeholder) { const size = Math.min(w, h) * 0.95; s.addImage({ data: ctx.art.placeholder, x: x + (w - size) / 2, y: y + (h - size) / 2, w: size, h: size }); }
      return false;
    },
  };
  const D = new Proxy(S, { get: (t, k) => (k in t ? t[k] : defaults[k]) });

  const layouts = {
    async cover(ctx, s, sp, n) { await D.bg(ctx, s, 'cover', n); await S.cover(ctx, s, sp, n); },

    async agenda(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker || 'REJA');
      D.title(ctx, s, sp.title, 0.95, 7.5, 44);
      const items = sp.items, top = 2.3, rowH = Math.min(0.88, (6.65 - top) / items.length);
      items.forEach((it, i) => {
        const y = top + i * rowH;
        D.mark(ctx, s, i, M, y + 0.02, 0.95);
        const tb = block(s, F.headB, it.t, M + 1.15, y, 6.2, 0.45, 24, 16, { color: pal.ink, lh: 1.1 });
        if (it.d) block(s, F.body, it.d, M + 1.15, tb + 0.02, 6.2, 0.3, 16, 12, { color: pal.muted });
        if (i < items.length - 1) rule(s, M + 1.15, y + rowH - 0.07, M + 7.35, y + rowH - 0.07, pal.line, 0.75);
      });
      D.card(ctx, s, 8.6, 1.0, RM - 8.6, 5.6, {});
      put(s, F.label, line(F.label, 'MAQSAD', 3, 10.5, 8, { cs: 3 }), 9.0, 1.5, 3, { color: pal.accent, cs: 3 });
      block(s, F.headB, sp.lead || ctx.plan.topic || '', 9.0, 1.95, RM - 9.4, 3.6, 22, 14, { color: pal.ink });
      if (ctx.art.placeholder) s.addImage({ data: ctx.art.placeholder, x: 9.5, y: 4.1, w: 2.5, h: 2.5 });
    },

    async hero_number(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      if (!ctx.pics[sp.image]) {
        const bw0 = 6.8, lab0 = fit(F.label, sp.label, bw0, 1.1, 22, 14);
        const em0 = await L.emWidth(F.num, sp.number), gh0 = Math.min(190, bw0 * 72 / em0, 2.8 * 72 / 0.74) * 0.74 / 72;
        const y00 = 1.35 + Math.max(0, (4.9 - (0.5 + gh0 + 0.5 + lab0.h)) / 2);
        D.accentRule(ctx, s, M, y00, 0.9);
        await giantAt(s, F.num, sp.number, M - 0.05, y00 + 0.5, bw0, 190, 2.8, { color: pal.accent });
        put(s, F.label, lab0, M, y00 + 0.5 + gh0 + 0.45, bw0, { color: pal.ink });
        D.card(ctx, s, 8.0, 1.5, RM - 8.0, 4.5, { over: true });
        put(s, F.label, line(F.label, 'DALIL', 3, 10.5, 8, { cs: 3 }), 8.45, 1.9, 3, { color: pal.accent, cs: 3 });
        block(s, F.body, sp.statement, 8.45, 2.4, RM - 8.0 - 0.9, 2.6, 28, 16, { color: pal.ink, lh: 1.25 });
        if (sp.source) block(s, F.body, manba(sp.source), 8.45, 5.45, RM - 8.0 - 0.9, 0.4, 12, 9, { color: pal.muted });
        return;
      }
      const vx = 8.3, hasPic = await D.picture(ctx, s, sp.image, vx, 0.75, W - vx - 0.5, 5.35, { fades: [] });
      const bw = 7.3, lab = fit(F.label, sp.label, bw, 0.95, 20, 14), st = fit(F.body, sp.statement, bw, 1.4, 24, 15);
      const em = await L.emWidth(F.num, sp.number), gh = Math.min(170, bw * 72 / em, 2.6 * 72 / 0.74) * 0.74 / 72;
      const total = 0.5 + gh + 0.5 + lab.h + 0.25 + st.h, y0 = 1.25 + Math.max(0, (5.1 - total) / 2);
      D.accentRule(ctx, s, M, y0, 0.9);
      await giantAt(s, F.num, sp.number, M - 0.05, y0 + 0.5, bw, 170, 2.6, { color: pal.accent });
      const y = put(s, F.label, lab, M, y0 + 0.5 + gh + 0.5, bw, { color: pal.ink });
      put(s, F.body, st, M, y + 0.25, bw, { color: pal.muted });
      if (sp.source) block(s, F.body, manba(sp.source), M, 6.42, 7.5, 0.3, 11, 8, { color: pal.muted });
      if (sp.number2 && hasPic) {
        D.card(ctx, s, vx + 0.25, 4.7, W - vx - 1.0, 1.2, { over: true });
        await giantAt(s, F.num, sp.number2.value, vx + 0.5, 4.88, 2.4, 40, 0.5, { color: pal.accent });
        block(s, F.body, sp.number2.label, vx + 0.5, 5.5, W - vx - 1.5, 0.35, 12, 9, { color: pal.ink });
      }
    },

    async statement(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'statement', n);
      const pic = ctx.pics[sp.image];
      if (pic) s.addImage({ data: await L.bake(pic, W, H, { bg: pal.dark, shade: { dir: 'h', stops: [[0, 0.95], [0.55, 0.75], [1, 0.3]] } }), x: 0, y: 0, w: W, h: H });
      else {
        const k = n % 3, cx = [11.1, 11.7, 10.7][k], cy = [3.7, 2.9, 4.4][k];
        [2.5, 1.9, 1.3, 0.75].forEach((r, i) => s.addShape('ellipse', { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, fill: { type: 'none' }, line: { color: i % 2 ? pal.accent2 : (pal.accentOnDark || pal.accent), width: i ? 1 : 1.75, transparency: 55 + i * 8 } }));
        s.addShape('ellipse', { x: cx - 0.12, y: cy - 0.12, w: 0.24, h: 0.24, fill: { color: pal.accentOnDark || pal.accent }, line: { type: 'none' } });
      }
      D.chrome(ctx, s, n, sp.kicker, { dark: true });
      D.accentRule(ctx, s, M, 1.2, 0.9);
      let y = block(s, F.head, sp.title, M, 1.55, 8.4, 2.8, 50, 28, { color: pal.onDark || pal.ink, lh: 1.05 });
      if (sp.punch) y = block(s, F.head, sp.punch, M, y + 0.25, 8.4, 0.9, 44, 26, { color: pal.accentOnDark || pal.accent, lh: 1.05 });
      if (sp.punch_label) y = block(s, F.label, sp.punch_label.toUpperCase(), M, y + 0.08, 8.4, 0.4, 12, 9, { color: pal.mutedOnDark || pal.muted, cs: 1.5 });
      if (sp.body) block(s, F.body, sp.body, M, y + 0.3, 7.6, Math.max(0.7, 6.65 - y - 0.3), 20, 13, { color: pal.mutedOnDark || pal.muted });
    },

    async chart(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      D.title(ctx, s, sp.title, 0.95, CW, 36);
      D.card(ctx, s, M, 2.35, 8.3, 4.25, {});
      chart(s, ctx.pres, { type: sp.chart_type, labels: sp.labels, values: sp.values, name: sp.series_name, highlight: sp.highlight && sp.highlight.value }, {
        x: M + 0.2, y: 2.5, w: 7.9, h: 3.95, face: 'Segoe UI', text: pal.ink, grid: pal.line, hi: pal.accent, lo: pal.lo, bg: pal.card,
        colors: [pal.accent, pal.accent2, mix(pal.accent, pal.card, 0.45), mix(pal.accent2, pal.card, 0.45), pal.lo], onDark: pal.onAccent || 'FFFFFF',
      });
      let y = 2.4;
      if (sp.highlight) {
        const g = await giantAt(s, F.num, sp.highlight.value, 9.4, y + 0.1, RM - 9.4, 70, 0.85, { color: pal.accent });
        y = block(s, F.label, sp.highlight.label, 9.4, g.bottom + 0.25, RM - 9.4, 0.9, 15, 11, { color: pal.ink }) + 0.3;
      }
      if (sp.takeaway) block(s, F.body, sp.takeaway, 9.4, y, RM - 9.4, Math.max(0.8, 6.0 - y), 20, 13, { color: pal.muted });
      if (sp.source) block(s, F.body, manba(sp.source), 9.4, 6.3, RM - 9.4, 0.3, 10.5, 8, { color: pal.muted });
    },

    async image_split(ctx, s, sp, n) {
      if (!ctx.pics[sp.image]) {
        const icons = ['LuMap', 'LuLightbulb', 'LuTarget'];
        return layouts.cards(ctx, s, { ...sp, cards: sp.points.map((p, i) => ({ icon: icons[i % 3], t: p.t, d: p.d })) }, n);
      }
      const { pal } = ctx, right = ctx.side++ % 2 === 0, vw = 5.4, vx = right ? W - vw - 0.5 : 0.5;
      await D.bg(ctx, s, 'content', n);
      await D.picture(ctx, s, sp.image, vx, 0.75, vw, 5.6, { fades: [] });
      D.chrome(ctx, s, n, sp.kicker, right ? { x2: W - vw - 0.9 } : { x1: vw + 1.1 });
      const tx = right ? M : vx + vw + 0.5, tw = right ? vx - 0.5 - M : RM - tx;
      let y = block(s, F.head, sp.title, tx, 1.05, tw, 1.9, 36, 24, { color: pal.ink, lh: 1.05 }) + 0.35;
      const per = (6.6 - y) / sp.points.length;
      sp.points.forEach((p, i) => {
        D.mark(ctx, s, i, tx, y, 0.85);
        const tb = block(s, F.headB, p.t, tx + 0.95, y, tw - 0.95, 0.55, 26, 16, { color: pal.ink, lh: 1.1 });
        block(s, F.body, p.d, tx + 0.95, tb + 0.06, tw - 0.95, Math.max(0.5, per - (tb - y) - 0.25), 20, 13, { color: pal.muted });
        y += per;
      });
    },

    async cards(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      D.title(ctx, s, sp.title, 0.95, CW, 38);
      const c = sp.cards, gap = 0.35, cw = (CW - gap * (c.length - 1)) / c.length;
      const cf = cardFits(F.headB, F.body, c, cw - 0.7, { tH: 1.1, tMax: 30, tMin: 17, dMax: 24, dMin: 14, top: 1.55, tail: 0.5, minCh: 3.4, maxCh: 4.1 });
      const ch = cf.ch, y0 = 2.5 + (4.1 - ch) / 2;
      for (let i = 0; i < c.length; i++) {
        const x = M + i * (cw + gap);
        D.card(ctx, s, x, y0, cw, ch, { i });
        await D.iconBadge(ctx, s, c[i].icon, x + 0.35, y0 + 0.4, 0.85);
        put(s, F.headB, cf.tt[i], x + 0.35, y0 + 1.5, cw - 0.7, { color: pal.ink, lh: 1.1 });
        put(s, F.body, cf.dd[i], x + 0.35, y0 + 1.5 + cf.th + 0.12, cw - 0.7, { color: pal.muted });
      }
    },

    async timeline(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      D.title(ctx, s, sp.title, 0.95, CW, 38);
      const st = sp.steps, cw = CW / st.length, ly = 4.3;
      D.track(ctx, s, M, RM, ly, st.length);
      st.forEach((p, i) => {
        const x = M + i * cw;
        D.node(ctx, s, x + 0.11, ly, i);
        put(s, F.num, line(F.num, p.label || pad(i + 1), cw - 0.25, 46, 22), x, 3.15, cw - 0.25, { color: pal.accent, lh: 1.0 });
        const tb = block(s, F.headB, p.t, x, ly + 0.4, cw - 0.3, 1.0, 26, 15, { color: pal.ink, lh: 1.1 });
        block(s, F.body, p.d, x, tb + 0.12, cw - 0.3, Math.max(0.6, 6.5 - tb - 0.12), 19, 12.5, { color: pal.muted });
      });
    },

    async compare(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      D.title(ctx, s, sp.title, 0.95, CW, 38);
      const gap = 0.4, cw = (CW - gap) / 2;
      [[M, sp.left, pal.accent2], [M + cw + gap, sp.right, pal.accent]].forEach(([x, side, col]) => {
        D.card(ctx, s, x, 2.4, cw, 4.2, {});
        rect(s, x, 2.4, cw, 0.8, col);
        const hf = fit(F.head, side.head, cw - 0.7, 0.7, 24, 16);
        put(s, F.head, hf, x + 0.35, 2.4 + (0.8 - hf.h) / 2, cw - 0.7, { color: pal.onAccent || 'FFFFFF' });
        const per = (6.45 - 3.45) / side.points.length;
        side.points.forEach((p, i) => {
          rect(s, x + 0.38, 3.52 + i * per + 0.1, 0.14, 0.14, col);
          block(s, F.body, p, x + 0.75, 3.45 + i * per, cw - 1.1, per - 0.15, 24, 14, { color: pal.ink });
        });
      });
    },

    async quote(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'quote', n);
      const hasVisual = !!sp.image;
      if (hasVisual) await D.picture(ctx, s, sp.image, W - 4.7, 0.9, 4.1, 5.3, { fades: [] });
      D.chrome(ctx, s, n, sp.kicker || 'TEZIS', hasVisual ? { x2: W - 5.1, dark: true } : { dark: true });
      s.addText('“', { x: M, y: 1.0, w: 1.6, h: 2.0, fontFace: 'Georgia', fontSize: 130, color: pal.accentOnDark || pal.accent, margin: 0, valign: 'top', wrap: false, fit: 'none' });
      const w = hasVisual ? 7.2 : 10.8;
      const y = block(s, F.quote, sp.quote, M + 0.1, 2.75, w, 3.0, 36, 22, { color: pal.onDark || pal.ink });
      if (sp.source) block(s, F.label, '— ' + sp.source.toUpperCase(), M + 0.1, Math.max(y + 0.35, 5.8), w, 0.4, 13, 9, { color: pal.accentOnDark || pal.accent, cs: 2 });
    },

    async stats_grid(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'content', n);
      D.chrome(ctx, s, n, sp.kicker);
      D.title(ctx, s, sp.title, 0.95, CW, 38);
      const st = sp.stats, gap = 0.35, cw = (CW - gap * (st.length - 1)) / st.length, y0 = 2.5, ch = 4.1;
      const same = Math.min(...await Promise.all(st.map(v => L.giantPt(F.num, v.value, cw - 0.6, 1.2, 96))));
      for (let i = 0; i < st.length; i++) {
        const x = M + i * (cw + gap);
        D.card(ctx, s, x, y0, cw, ch, { i });
        D.accentRule(ctx, s, x + 0.35, y0 + 0.4, 0.7);
        await giantAt(s, F.num, st[i].value, x + 0.3, y0 + 0.85, cw - 0.6, same, 1.2, { color: i % 2 ? pal.accent2 : pal.accent });
        block(s, F.headB, st[i].label, x + 0.35, y0 + 2.25, cw - 0.7, 1.15, 21, 13, { color: pal.ink });
        if (st[i].source) block(s, F.body, st[i].source, x + 0.35, y0 + ch - 0.6, cw - 0.7, 0.35, 11, 8, { color: pal.muted });
      }
    },

    async closing(ctx, s, sp, n) {
      const { pal } = ctx;
      await D.bg(ctx, s, 'closing', n);
      if (S.closing) return S.closing(ctx, s, sp, n);
      await D.picture(ctx, s, sp.image, 7.9, 0.9, W - 7.9 - 0.7, 5.7, { fades: [] });
      D.chrome(ctx, s, n, sp.kicker || 'XULOSA', { x2: 7.4, dark: true });
      D.accentRule(ctx, s, M, 1.35, 0.9);
      const g = await giantAt(s, F.num, (sp.big_word || 'RAHMAT').toUpperCase(), M - 0.05, 1.75, 6.9, 120, 1.6, { color: pal.onDark || pal.ink });
      let y = g.bottom + 0.5;
      if (sp.statement) y = block(s, F.body, sp.statement, M, y, 6.6, 1.9, 26, 15, { color: pal.mutedOnDark || pal.muted }) + 0.4;
      if (sp.line) block(s, F.label, sp.line.toUpperCase(), M, Math.min(y, 6.2), 6.6, 0.4, 13, 9, { color: pal.accent, cs: 3 });
    },
  };

  async function renderSlide(ctx, sp, n) {
    const s = ctx.pres.addSlide();
    s.background = { color: ctx.pal.bg };
    await layouts[sp.layout](ctx, s, sp, n);
    notes(s, sp.notes);
  }
  async function prepare(ctx) { ctx.side = 0; ctx.art = {}; await D.prepare(ctx); }

  return { name: S.name, palettes: S.palettes, prepare, renderSlide, layouts: Object.keys(layouts) };
}

module.exports = { makeWorld, M, RM, CW, pad, manba };
