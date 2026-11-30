'use strict';
// src/premium/layouts.js — helpers shared by every world: fitted text, crop marks, giant outline words, procedural art,
// baked picture slots, icons, native charts, speaker notes. Fonts are the Windows built-ins only.

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sharp = require('sharp');
const Lu = require('react-icons/lu');
const { fitText, lineH } = require('../fast/fit');
const { uz } = require('../fast/content');

const W = 13.333, H = 7.5, PX = 120; // 1600 x 900 px at 120 px per inch

// ---------- colours -----------------------------------------------------------------------------------------
const hex = c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- fonts: face, width factor against fit.js's Segoe UI model (k), caps factor -----------------------
const FONTS = {
  cond: { face: 'Bahnschrift SemiBold Condensed', k: 0.74, capK: 1.14, svg: { fam: 'Bahnschrift', at: 'font-weight="700" font-stretch="condensed"' } },
  light: { face: 'Bahnschrift Light', k: 0.95, capK: 1.15, svg: { fam: 'Bahnschrift', at: 'font-weight="300"' } },
  serifI: { face: 'Sitka Text', k: 1.07, capK: 1.1, italic: true },
  mono: { face: 'Cascadia Mono', k: 1.28, capK: 1, mono: true, svg: { fam: 'Cascadia Mono', at: '' } },
  black: { face: 'Segoe UI Black', k: 1.1, capK: 1.1, svg: { fam: 'Segoe UI Black', at: '' } },
  semi: { face: 'Segoe UI Semibold', k: 1.03, capK: 1.12, svg: { fam: 'Segoe UI Semibold', at: '' } },
  ui: { face: 'Segoe UI', k: 0.97, capK: 1.12 },
  uiLight: { face: 'Segoe UI Light', k: 0.93, capK: 1.12, svg: { fam: 'Segoe UI Light', at: '' } },
  serif: { face: 'Georgia', k: 1.02, capK: 1.1, svg: { fam: 'Georgia', at: '' } },
  serifB: { face: 'Sitka Banner', k: 0.95, capK: 1.1, svg: { fam: 'Sitka Banner', at: '' } },
};

const isCaps = t => t === t.toUpperCase() && /[A-ZА-Я]/.test(t);
/** Uzbek typography for EVERYTHING that reaches a slide: o' g' -> o‘ g‘, other apostrophes -> ’, "x" -> “x”. */
const typo = t => uz(t).replace(/"([^"]*)"/g, '“$1”');

/** Fit text into w x h with the real font's width: the largest size in [minPt,maxPt]; ellipsizes only at minPt. */
function fit(spec, text, w, h, maxPt, minPt, o = {}) {
  const F = FONTS[spec];
  text = typo(text);
  let k = F.k * (isCaps(text) ? F.capK : 1);
  if (o.cs) k += (o.cs / ((maxPt + minPt) / 2)) / 0.46; // letter spacing widens every character
  return fitText(text, w / k, h, maxPt, minPt, { font: 'Segoe UI' });
}
/** One line that never wraps: shrink, then ellipsize. */
function line(spec, text, w, maxPt, minPt, o) {
  for (let pt = maxPt; pt >= minPt - 1e-9; pt -= 0.5) { const f = fit(spec, text, w, lineH(pt) + 1e-4, pt, pt, o); if (f.lines === 1 && f.text === String(text)) return f; }
  return fit(spec, text, w, lineH(minPt) + 1e-4, minPt, minPt, o);
}

/** Equal-size card texts: same title size, same description size, one shared height. @returns {{tt:object[], dd:object[], th:number, ch:number}} */
function cardFits(ts, ds, c, w, o) {
  const tp = Math.min(...c.map(k => fit(ts, k.t, w, o.tH, o.tMax, o.tMin).pt));
  const tt = c.map(k => fit(ts, k.t, w, o.tH, tp, tp));
  const th = Math.max(...tt.map(f => f.h));
  const dh = o.maxCh - o.top - 0.12 - th - o.tail;
  const dp = Math.min(...c.map(k => fit(ds, k.d, w, dh, o.dMax, o.dMin).pt));
  const dd = c.map(k => fit(ds, k.d, w, dh, dp, dp));
  const ch = Math.max(o.minCh, Math.min(o.maxCh, o.top + th + 0.12 + Math.max(...dd.map(f => f.h)) + o.tail));
  return { tt, dd, th, ch };
}

/** Draws fitted text; returns the bottom y. `runs` (array of {text, options}) replaces the plain string when given. */
function put(s, spec, f, x, y, w, o = {}) {
  const F = FONTS[spec], h = Math.max(f.h, lineH(f.pt)) + 0.03;
  const base = { fontFace: F.face, fontSize: f.pt, italic: !!F.italic, color: o.color || 'FFFFFF' };
  if (o.cs) base.charSpacing = o.cs;
  const content = o.runs ? o.runs.map(r => ({ text: typo(r.text), options: Object.assign({}, base, r.options || {}) })) : (typeof f.text === 'string' ? typo(f.text) : typo(f));
  s.addText(content, Object.assign({
    x, y, w, h, isTextBox: true, margin: 0, valign: o.valign || 'top', align: o.align || 'left', wrap: true, fit: 'none',
    lineSpacing: Math.round(f.pt * (o.lh || 1.2) * 10) / 10,
  }, o.runs ? { fontFace: F.face, fontSize: f.pt } : base));
  return y + f.h;
}

/** Fit + draw in one go. */
function block(s, spec, text, x, y, w, h, maxPt, minPt, o = {}) {
  const f = fit(spec, o.caps ? String(text).toUpperCase() : text, w, h, maxPt, minPt, o);
  return put(s, spec, f, x, y, w, o);
}

// ---------- real width of a giant one-line number (measured by rendering the actual font) --------------------
const emCache = new Map();
async function emWidth(spec, text) {
  const key = spec + '|' + text;
  if (emCache.has(key)) return emCache.get(key);
  const sv = FONTS[spec].svg;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(400, text.length * 120)}" height="200"><text x="20" y="150" font-family="${sv.fam}" ${sv.at} font-size="100" fill="#000">${esc(text)}</text></svg>`;
  const { info } = await sharp(Buffer.from(svg)).flatten({ background: '#fff' }).trim({ threshold: 12 }).toBuffer({ resolveWithObject: true });
  const em = info.width / 100 * 1.08 + 0.04; // + side bearings / hinting differences
  emCache.set(key, em);
  return em;
}
/** Largest point size at which `text` stays on ONE line inside boxW x boxH. */
async function giantPt(spec, text, boxW, boxH, maxPt) {
  const em = await emWidth(spec, text);
  return Math.floor(Math.min(maxPt, boxW * 72 / em, boxH * 72 / 1.0));
}
/** Draw a giant one-liner; `runs` optional. Returns the point size used. */
async function giant(s, spec, text, x, y, w, h, maxPt, o = {}) {
  const pt = await giantPt(spec, text, w, h, maxPt), F = FONTS[spec];
  const base = { fontFace: F.face, fontSize: pt, color: o.color || 'FFFFFF' };
  const content = o.runs ? o.runs.map(r => ({ text: typo(r.text), options: Object.assign({}, base, r.options || {}) })) : typo(text);
  s.addText(content, Object.assign({ x, y, w, h, isTextBox: true, margin: 0, valign: o.valign || 'middle', align: o.align || 'left', wrap: false, fit: 'none', lineSpacing: Math.round(pt * 1.0 * 10) / 10 }, o.runs ? {} : base));
  return pt;
}

/** Giant one-liner whose CAP TOP sits at yTop (glyph height ~ 0.74 em). @returns {{pt:number, gh:number, bottom:number}} */
async function giantAt(s, spec, text, x, yTop, w, maxPt, maxGh, o = {}) {
  const em = await emWidth(spec, text), F = FONTS[spec];
  const pt = Math.floor(Math.min(maxPt, w * 72 / em, maxGh * 72 / 0.74)), gh = pt * 0.74 / 72, bh = gh * 1.5 + 0.1;
  const by = yTop + gh / 2 - bh / 2 + (spec === 'black' ? 0.14 : 0.043) * pt / 72; // the glyph sits a little above the middle of its line box
  const base = { fontFace: F.face, fontSize: pt, color: o.color || 'FFFFFF' };
  const content = o.runs ? o.runs.map(r => ({ text: typo(r.text), options: Object.assign({}, base, r.options || {}) })) : typo(text);
  s.addText(content, Object.assign({ x, y: by, w, h: bh, isTextBox: true, margin: 0, valign: 'middle', align: o.align || 'left', wrap: false, fit: 'none', lineSpacing: pt }, o.runs ? {} : base));
  return { pt, gh, bottom: yTop + gh };
}

// ---------- shapes ------------------------------------------------------------------------------------------
function rule(s, x1, y1, x2, y2, color, width = 0.75) {
  s.addShape('line', { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), line: { color, width } });
}
function rect(s, x, y, w, h, fill, line_) {
  s.addShape('rect', { x, y, w, h, fill: fill ? { color: fill } : { type: 'none' }, line: line_ ? { color: line_.color, width: line_.width || 0.75 } : { type: 'none' } });
}
/** L-shaped crop mark: corner (x,y), arms of length l pointing (dx,dy). */
function cropMark(s, x, y, dx, dy, l, color, width = 1.25) {
  rule(s, x, y, x + dx * l, y, color, width);
  rule(s, x, y, x, y + dy * l, color, width);
}

// ---------- pictures: bake a crop with soft edges into one JPEG (no transparency needed) ---------------------
const png = b => 'image/png;base64,' + b.toString('base64');
const jpg = b => 'image/jpeg;base64,' + b.toString('base64');

/**
 * @param {string} file graded picture
 * @param {number} w,h slot in inches
 * @param {{bg:string, shade?:{dir:'h'|'v', stops:Array<[number,number]>}, fades?:Array<{edge:'left'|'right'|'top'|'bottom', size:number}>, pos?:string}} o
 */
async function bake(file, w, h, o) {
  const wp = Math.round(w * PX), hp = Math.round(h * PX), c = hex(o.bg).join(',');
  let defs = '', rects = '', i = 0;
  const grad = (id, x2, y2, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([off, a]) => `<stop offset="${off}" stop-color="rgb(${c})" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
  if (o.shade) { defs += grad('sh', o.shade.dir === 'h' ? 1 : 0, o.shade.dir === 'v' ? 1 : 0, o.shade.stops); rects += `<rect width="${wp}" height="${hp}" fill="url(#sh)"/>`; }
  for (const f of o.fades || []) {
    const id = 'f' + i++, s = f.size, hz = f.edge === 'left' || f.edge === 'right';
    const stops = f.edge === 'left' || f.edge === 'top' ? [[0, 1], [s, 0]] : [[1 - s, 0], [1, 1]];
    defs += grad(id, hz ? 1 : 0, hz ? 0 : 1, stops);
    rects += `<rect width="${wp}" height="${hp}" fill="url(#${id})"/>`;
  }
  const ov = `<svg xmlns="http://www.w3.org/2000/svg" width="${wp}" height="${hp}"><defs>${defs}</defs>${rects}</svg>`;
  const img = sharp(file).resize(wp, hp, { fit: 'cover', position: o.pos || 'attention' });
  return jpg(await (rects ? img.composite([{ input: Buffer.from(ov) }]) : img).jpeg({ quality: 86 }).toBuffer());
}

// ---------- giant outline word (SVG -> PNG with transparency) ------------------------------------------------
/** Hollow giant lettering: the filled word is rendered, blurred, and only the ridge at its edge is kept. @returns {{data:string, ratio:number}} */
async function outlineWord(text, color, o = {}) {
  const wpx = o.wpx || 1500, sigma = o.sigma || 3.0, op = o.opacity == null ? 1 : o.opacity;
  const sv = FONTS.cond.svg;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(600, text.length * 520)}" height="800"><rect width="100%" height="100%" fill="#000"/><text x="30" y="640" font-family="${sv.fam}" ${sv.at} font-size="560" fill="#fff">${esc(text)}</text></svg>`;
  const trimmed = await sharp(Buffer.from(svg)).greyscale().trim({ threshold: 20 }).png().toBuffer();
  const mask = await sharp(trimmed).resize({ width: wpx - 40 }).extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#000' })
    .blur(sigma).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels: ch } = mask.info, [r, g, b] = hex(color), out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = Math.max(0, 255 - Math.abs(mask.data[i * ch] - 128) * 3.2) * op;
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a;
  }
  const buf = await sharp(out, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return { data: png(buf), ratio: width / height };
}

// ---------- procedural art (so a missing picture never leaves an empty slide) --------------------------------
/** Sphere of dots with a target reticle, like the reference deck. */
async function dotSphere(acc, light, sizePx = 1000, n = 1100) {
  const R = sizePx * 0.46, c = sizePx / 2, golden = Math.PI * (3 - Math.sqrt(5)), tilt = 0.4;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, rr = Math.sqrt(1 - y * y), th = i * golden;
    let x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    const y2 = y * Math.cos(tilt) - z * Math.sin(tilt), z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
    pts.push([x, y2, z2]);
  }
  pts.sort((a, b) => a[2] - b[2]);
  const dots = pts.map(([x, y, z]) => {
    const front = z > 0, t = (z + 1) / 2, rad = 1.6 + t * 5.4, col = front ? (Math.abs(x) > 0.82 || Math.abs(y) > 0.82 ? acc : mix(acc, light, t)) : acc;
    return `<circle cx="${(c + x * R).toFixed(1)}" cy="${(c + y * R).toFixed(1)}" r="${rad.toFixed(1)}" fill="#${col}" fill-opacity="${front ? 0.55 + t * 0.45 : 0.22}"/>`;
  }).join('');
  const cr = R * 0.17;
  const reticle = `<circle cx="${c}" cy="${c}" r="${cr}" fill="none" stroke="#${acc}" stroke-width="3"/><path d="M${c} ${c - cr - 36}V${c - cr + 18}M${c} ${c + cr - 18}V${c + cr + 36}M${c - cr - 36} ${c}H${c - cr + 18}M${c + cr - 18} ${c}H${c + cr + 36}" stroke="#${acc}" stroke-width="3"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}"><defs><radialGradient id="g"><stop offset="0" stop-color="#${acc}" stop-opacity="0.38"/><stop offset="1" stop-color="#${acc}" stop-opacity="0"/></radialGradient></defs><circle cx="${c}" cy="${c}" r="${R * 1.05}" fill="url(#g)"/>${dots}${reticle}</svg>`;
  return png(await sharp(Buffer.from(svg)).png().toBuffer());
}

/** Full-slide data-rain field: tiny glyph columns + bokeh, in the world accent. Returns a JPEG data URI. */
async function dataField(bg, acc, seed = 1) {
  let s = seed * 9301 + 49297; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  let marks = '';
  for (let i = 0; i < 520; i++) {
    const x = rnd() * 1600, y = rnd() * 900, a = 0.05 + rnd() * 0.32, big = rnd() < 0.06;
    marks += big ? `<circle cx="${x}" cy="${y}" r="${3 + rnd() * 5}" fill="#${acc}" fill-opacity="${a + 0.2}" filter="url(#b)"/>`
      : `<rect x="${x}" y="${y}" width="${3 + rnd() * 8}" height="${3 + rnd() * 9}" fill="#${acc}" fill-opacity="${a}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><filter id="b"><feGaussianBlur stdDeviation="3.5"/></filter>
    <radialGradient id="v" cx="0.7" cy="0.5" r="0.8"><stop offset="0" stop-color="#${acc}" stop-opacity="0.16"/><stop offset="1" stop-color="#${bg}" stop-opacity="0"/></radialGradient></defs>
    <rect width="1600" height="900" fill="#${bg}"/><rect width="1600" height="900" fill="url(#v)"/>${marks}</svg>`;
  return jpg(await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer());
}

/** Concentric rotated squares (swiss art). Transparent PNG. */
async function squares(acc, acc2, sizePx = 1000) {
  const c = sizePx / 2; let g = '';
  for (let i = 0; i < 6; i++) {
    const r = sizePx * (0.1 + i * 0.075);
    g += `<rect x="${c - r}" y="${c - r}" width="${2 * r}" height="${2 * r}" fill="none" stroke="#${i % 3 === 2 ? acc2 : acc}" stroke-width="${i % 3 === 2 ? 3 : 2.5}" stroke-opacity="${0.85 - i * 0.1}" transform="rotate(${i % 2 ? 45 : 0} ${c} ${c})"/>`;
  }
  return png(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}">${g}</svg>`)).png().toBuffer());
}

// ---------- icons (react-icons/lu) --------------------------------------------------------------------------
const iconCache = new Map();
async function icon(name, color) {
  const key = name + color;
  if (!iconCache.has(key)) {
    const Comp = Lu[name] || Lu.LuLightbulb;
    const svg = renderToStaticMarkup(React.createElement(Comp, { size: 256, strokeWidth: 2 })).replace(/currentColor/g, '#' + color);
    iconCache.set(key, png(await sharp(Buffer.from(svg)).png().toBuffer()));
  }
  return iconCache.get(key);
}

// ---------- native charts ------------------------------------------------------------------------------------
const decimals = vals => (vals.every(v => Number.isInteger(v)) ? '#,##0' : '#,##0.0');

/**
 * @param {object} pres pptxgenjs instance
 * @param {object} c    {type:'bar'|'line'|'doughnut', labels, values, name}
 * @param {object} T    {x,y,w,h, face, text, muted, grid, colors:[], hi, lo, bg}
 */
function chart(s, pres, c, T) {
  const n = c.values.length, hv = parseFloat(String(c.highlight || '').replace(/\s/g, '').replace(',', '.').replace(/[^0-9.\-]/g, ''));
  let last = c.values.findIndex(v => Math.abs(v - hv) < 1e-9); // the bar the headline number talks about, else the tallest
  if (last < 0) last = c.values.indexOf(Math.max(...c.values));
  const base = {
    x: T.x, y: T.y, w: T.w, h: T.h, catAxisLabelColor: T.text, catAxisLabelFontFace: T.face, catAxisLabelFontSize: 12,
    valAxisHidden: true, valGridLine: { color: T.grid, size: 0.5 }, catAxisLineShow: false, valAxisLineShow: false,
    showValue: true, dataLabelColor: T.text, dataLabelFontFace: T.face, dataLabelFontSize: 13, dataLabelFormatCode: decimals(c.values),
    showLegend: false, showTitle: false, plotArea: { fill: { color: T.bg, transparency: 100 } }, catAxisLabelFontBold: false,
  };
  const data = [{ name: typo(c.name || 'Qiymat'), labels: c.labels.map(typo), values: c.values }];
  if (c.type === 'line') {
    s.addChart(pres.charts.LINE, data, Object.assign(base, { chartColors: [T.hi], lineSize: 3.5, lineDataSymbol: 'circle', lineDataSymbolSize: 10, lineDataSymbolLineColor: T.hi, dataLabelPosition: 't', valGridLine: { color: T.grid, size: 0.5 } }));
  } else if (c.type === 'doughnut') {
    const cols = T.colors.slice(0, n);
    s.addChart(pres.charts.DOUGHNUT, data, Object.assign(base, { chartColors: cols, holeSize: 58, showPercent: true, showValue: false, dataLabelFormatCode: '0%', dataLabelColor: T.onDark || T.text, dataLabelFontSize: 13, showLegend: true, legendPos: 'r', legendColor: T.text, legendFontFace: T.face, legendFontSize: 13, dataBorder: { pt: 2, color: T.bg } }));
  } else {
    const colors = Array.from({ length: n }, (_, i) => (i === last ? T.hi : T.lo));
    s.addChart(pres.charts.BAR, data, Object.assign(base, { barDir: 'col', chartColors: n > 1 ? colors : [T.hi], barGapWidthPct: 45, dataLabelPosition: 'outEnd' }));
  }
}

/** Speaker notes (premium extra). */
const notes = (s, t) => { if (t) s.addNotes(typo(t)); };

/** Colour for the n-th picture: deterministic variety of grading modes. */
const gradeMode = i => ['duotone', 'duotone', 'tint', 'duotone', 'mono', 'duotone'][i % 6];

module.exports = {
  W, H, PX, FONTS, hex, mix, esc, fit, cardFits, line, put, block, giant, giantAt, giantPt, emWidth, rule, rect, cropMark, bake, outlineWord, dotSphere, dataField, squares,
  icon, chart, notes, gradeMode, lineH,
};
