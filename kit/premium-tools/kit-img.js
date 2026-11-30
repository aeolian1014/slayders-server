'use strict';
// node kit-img.js <op> ... -> prints the PNG path(s) it wrote (one per line). Called by kit.js (sync) for style devices:
//   pills <photo> <out-prefix> <n> <wPx> <hPx> <gapPx> <hJitter 0-1>   photo cut into n rounded vertical pills (transparent PNGs)
//   card  <photo> <out.png> <wPx> <hPx> <skewDeg>                     photo as a slanted parallelogram card (transparent)
//   glow  <hex> <out.png> <sizePx>                                   soft round colour glow (radial fade to transparent)
//   round <photo> <out.png> <sizePx>                                 round thumbnail with a thin white ring
const fs = require('node:fs');
const sharp = require('sharp');

const [op, ...a] = process.argv.slice(2);
const svg = s => Buffer.from(s);

async function cover(file, w, h) { return sharp(file).resize(Math.round(w), Math.round(h), { fit: 'cover' }).toBuffer(); }

(async () => {
  if (op === 'pills') {
    const [photo, prefix, n, W, H, gap, jit] = [a[0], a[1], +a[2], +a[3], +a[4], +a[5], +(a[6] || 0)];
    const full = await cover(photo, W, H);
    const pw = Math.floor((W - gap * (n - 1)) / n);
    for (let i = 0; i < n; i++) {
      // heights wave a little (like the owner's Nature deck); deterministic, no randomness
      const ph = Math.round(H * (1 - jit * (0.5 + 0.5 * Math.sin(i * 1.7))));
      const top = Math.round((H - ph) / 2), left = i * (pw + gap);
      const mask = svg(`<svg width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${pw / 2}" ry="${pw / 2}"/></svg>`);
      const out = `${prefix}-${i + 1}.png`;
      await sharp(full).extract({ left, top, width: pw, height: ph }).composite([{ input: mask, blend: 'dest-in' }]).png().toFile(out);
      console.log(`${out} ${left} ${top} ${pw} ${ph}`);
    }
  } else if (op === 'card') {
    const [photo, out, W, H, deg] = [a[0], a[1], +a[2], +a[3], +a[4]];
    const off = Math.round(H * Math.tan(deg * Math.PI / 180));
    const img = await cover(photo, W + off, H);
    const mask = svg(`<svg width="${W + off}" height="${H}"><polygon points="${off},0 ${W + off},0 ${W},${H} 0,${H}"/></svg>`);
    await sharp(img).composite([{ input: mask, blend: 'dest-in' }]).png().toFile(out);
    console.log(out);
  } else if (op === 'glow') {
    const [hex, out, S] = [a[0].replace('#', ''), a[1], +a[2]];
    await sharp(svg(`<svg width="${S}" height="${S}"><defs><radialGradient id="g"><stop offset="0" stop-color="#${hex}" stop-opacity="0.85"/><stop offset="0.45" stop-color="#${hex}" stop-opacity="0.35"/><stop offset="1" stop-color="#${hex}" stop-opacity="0"/></radialGradient></defs><circle cx="${S / 2}" cy="${S / 2}" r="${S / 2}" fill="url(#g)"/></svg>`)).png().toFile(out);
    console.log(out);
  } else if (op === 'round') {
    const [photo, out, S] = [a[0], a[1], +a[2]];
    const r = S / 2, ring = Math.max(2, Math.round(S / 60));
    const img = await cover(photo, S, S);
    await sharp(img).composite([
      { input: svg(`<svg width="${S}" height="${S}"><circle cx="${r}" cy="${r}" r="${r}"/></svg>`), blend: 'dest-in' },
      { input: svg(`<svg width="${S}" height="${S}"><circle cx="${r}" cy="${r}" r="${r - ring / 2}" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="${ring}"/></svg>`) },
    ]).png().toFile(out);
    console.log(out);
  } else throw new Error('unknown op ' + op);
})().catch(e => { console.error(e.message); process.exit(1); });
