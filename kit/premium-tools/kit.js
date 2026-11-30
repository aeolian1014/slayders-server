'use strict';
// Small helpers for build.js (NOT layouts: you still design every slide). Usage in build.js:
//   const K = require('./tools/kit');  const pres = K.deck();
//   K.photo(s, 'images/a.jpg', { x: 0, y: 0, w: 13.333, h: 7.5 });          // fills the box, crops, never stretches
//   K.cutout(s, 'images/car-cut.png', { x: 6, y: 1.5, h: 4.5, name: '!!hero' }); // keeps aspect from height (or w)
//   K.scrim(s, { x: 0, y: 0, w: 7, h: 7.5, color: '000000', transparency: 40 });
//   const h = K.textH('some text', 16, 5.5);  // box height in inches for that text at 16 pt in a 5.5 in wide box
//   K.frame(s, { left: 'TARIX // 2026', n: 3, total: 12, color: 'D4AF37', font: 'Segoe UI' }); // same header/footer everywhere
//   await pres.writeFile({ fileName: 'out/deck.pptx' });
const fs = require('node:fs');
const path = require('node:path');
const PptxGenJS = require('pptxgenjs');

const W = 13.333, H = 7.5;

function deck() {
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE';
  return p;
}

/** Pixel size of a JPEG or PNG without decoding it. */
function imgSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error('imgSize: unknown image ' + file);
}

/** A designer may write a slightly wrong name ("temur-cut.png" for "temur-1-cut.png"): use the closest existing file. */
function resolveImg(file) {
  if (fs.existsSync(file)) return file;
  const dir = path.dirname(file), base = path.basename(file).replace(/\.(jpe?g|png)$/i, '');
  const wantCut = /-cut$/.test(base), id = base.replace(/-cut$/, '').replace(/-\d$/, '');
  const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.(jpe?g|png)$/i.test(f) && !/-sheet\./.test(f)) : [];
  const pick = all.filter(f => f.startsWith(id) && /-cut\./.test(f) === wantCut).sort()[0] || all.filter(f => f.startsWith(id)).sort()[0];
  if (!pick) throw new Error(`picture not found: ${file}`);
  console.error(`kit: ${file} -> ${pick}`);
  return path.join(dir, pick);
}

/** Photo that fills the box (crop, no stretch). opts: x,y,w,h, name, transparency, rounding */
function photo(slide, file, o) {
  file = resolveImg(file);
  const { w: pw, h: ph } = imgSize(file);
  slide.addImage({
    path: path.resolve(file), x: o.x, y: o.y, w: o.w, h: o.w * ph / pw,
    sizing: { type: 'cover', w: o.w, h: o.h },
    objectName: o.name, transparency: o.transparency, rounding: o.rounding,
  });
}

/** Cut-out PNG at its true aspect: give h (or w). Returns the placed {x,y,w,h}. */
function cutout(slide, file, o) {
  file = resolveImg(file);
  const { w: pw, h: ph } = imgSize(file);
  const h = o.h != null ? o.h : o.w * ph / pw, w = o.w != null && o.h == null ? o.w : h * pw / ph;
  slide.addImage({ path: path.resolve(file), x: o.x, y: o.y, w, h, objectName: o.name, rotate: o.rotate });
  return { x: o.x, y: o.y, w, h };
}

/** Semi-transparent block to put text on a photo. */
function scrim(slide, o) {
  slide.addShape('rect', {
    x: o.x, y: o.y, w: o.w, h: o.h, line: { type: 'none' }, objectName: o.name,
    fill: { color: o.color || '000000', transparency: o.transparency == null ? 40 : o.transparency },
  });
}

// average character width in em per font family (condensed fonts are much narrower)
const EM = [[/condensed|tw cen/i, 0.42], [/cascadia|mono/i, 0.6], [/black/i, 0.62], [/sitka/i, 0.5], [/light/i, 0.48]];

/** Height (in) a text box needs at that font; line height 1.25. Pass { font } for condensed/mono/black fonts. */
function textH(text, pt, wIn, { bold = false, lineSpacing = 1.25, font = '' } = {}) {
  const em = (EM.find(([re]) => re.test(font)) || [0, 0.5])[1];
  const charW = pt / 72 * (em + (bold ? 0.05 : 0));
  const perLine = Math.max(1, Math.floor((wIn - 0.2) / charW));
  let lines = 0;
  for (const para of String(text).split('\n')) {
    let len = 0; lines++;
    for (const word of para.split(/\s+/)) {
      if (len && len + 1 + word.length > perLine) { lines++; len = word.length; } else len += (len ? 1 : 0) + word.length;
    }
  }
  return +(lines * pt * lineSpacing / 72 + 0.15).toFixed(2);
}

/** Same thin header + page counter on every content slide (named so morph keeps them still). */
// positions measured from the owner's decks: both at y 0.38, letter-spaced 9 pt labels
function frame(slide, { left = '', n, total, color = 'FFFFFF', muted = '9AA0A6', font = 'Segoe UI' }) {
  slide.addText(String(left).toUpperCase(), { x: 0.6, y: 0.38, w: 8, h: 0.25, fontFace: font, fontSize: 9, color: muted, charSpacing: 4, objectName: '!!hdr', margin: 0 });
  slide.addText(`${String(n).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, { x: 11.13, y: 0.38, w: 1.6, h: 0.25, fontFace: font, fontSize: 9, color, align: 'right', charSpacing: 3, objectName: '!!pg', margin: 0 });
}

// ── style devices: pictures our code renders (the designer only places them). Files go to gen/.
const { execFileSync } = require('node:child_process');
const PX = 150; // pixels per inch for generated art
function gen(op, args) {
  fs.mkdirSync('gen', { recursive: true });
  return String(execFileSync('node', [path.join(__dirname, 'kit-img.js'), op, ...args.map(String)], { windowsHide: true })).trim();
}
const slug = s => String(s).replace(/[^\w]+/g, '_').slice(-40);

/** Photo cut into n rounded vertical pills (Nature style). opts: x,y,w,h,n=6,gap=0.12,wave=0.25,name -> pill rects */
function pills(slide, file, o) {
  file = resolveImg(file);
  const n = o.n || 6, gap = o.gap == null ? 0.12 : o.gap, wave = o.wave == null ? 0.25 : o.wave;
  const lines = gen('pills', [file, path.join('gen', `pill_${slug(file)}_${n}_${o.w}_${o.h}_${wave}`), n, o.w * PX, o.h * PX, gap * PX, wave]).split('\n');
  return lines.map((l, i) => {
    const [f, left, top, pw, ph] = l.split(' ');
    const r = { x: o.x + left / PX, y: o.y + top / PX, w: pw / PX, h: ph / PX };
    slide.addImage({ path: path.resolve(f), ...r, objectName: o.name ? `${o.name}${i + 1}` : undefined });
    return r;
  });
}

/** Photo as a slanted parallelogram card (Car Cards style). opts: x,y,w,h,skew=18 (deg),name */
function card(slide, file, o) {
  file = resolveImg(file);
  const skew = o.skew == null ? 18 : o.skew, extra = o.h * Math.tan(skew * Math.PI / 180);
  const f = gen('card', [file, path.join('gen', `card_${slug(file)}_${o.w}_${o.h}_${skew}.png`), o.w * PX, o.h * PX, skew]);
  slide.addImage({ path: path.resolve(f), x: o.x, y: o.y, w: o.w + extra, h: o.h, objectName: o.name });
}

/** Soft round colour glow behind text/subject (Editorial/Dossier). opts: x,y,size,color */
function glow(slide, o) {
  const f = gen('glow', [o.color || 'FFFFFF', path.join('gen', `glow_${slug(o.color)}_${o.size}.png`), Math.round(o.size * 80)]);
  slide.addImage({ path: path.resolve(f), x: o.x, y: o.y, w: o.size, h: o.size, objectName: o.name });
}

/** Round photo thumbnail with a thin white ring (Nature/Carousel nav). opts: x,y,size,name */
function round(slide, file, o) {
  file = resolveImg(file);
  const f = gen('round', [file, path.join('gen', `round_${slug(file)}_${o.size}.png`), Math.round(o.size * PX)]);
  slide.addImage({ path: path.resolve(f), x: o.x, y: o.y, w: o.size, h: o.size, objectName: o.name });
}

/** One-colour icon (react-icons name, e.g. 'LuBrain', 'TbHeartbeat'). opts: x,y,size,color,name */
function icon(slide, iconName, o) {
  fs.mkdirSync('gen', { recursive: true });
  const f = path.join('gen', `icon_${slug(iconName)}_${slug(o.color)}.png`);
  if (!fs.existsSync(f)) execFileSync('node', [path.join(__dirname, 'icon.js'), iconName, '#' + String(o.color || 'FFFFFF').replace('#', ''), f, '256'], { windowsHide: true });
  slide.addImage({ path: path.resolve(f), x: o.x, y: o.y, w: o.size, h: o.size, objectName: o.name });
}

module.exports = { W, H, deck, imgSize, photo, cutout, scrim, textH, frame, pills, card, glow, round, icon };
