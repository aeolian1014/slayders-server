'use strict';
// src/premium/grade.js — colour-grades any picture to a world palette so stock photos and AI pictures look like one designed set.
// duotone: luminance -> dark/mid/light ramp | tint: part of the original colour kept | mono: neutral high-contrast with a faint tone.

const sharp = require('sharp');

const hex = c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
const lerp = (a, b, t) => a + (b - a) * t;

/** 256-entry RGB ramp through the stops [dark, mid, light]. */
function ramp(stops) {
  const [d, m, l] = stops.map(hex);
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255, a = t < 0.5 ? d : m, b = t < 0.5 ? m : l, u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(lerp(a[c], b[c], u));
  }
  return lut;
}

/**
 * @param {string} input  any jpg/png
 * @param {string} output .jpg, w x h px (default 1600x900)
 * @param {{mode?:'duotone'|'tint'|'mono', pal:{dark:string,mid:string,light:string}, gain?:number, vignette?:number, grain?:number, scan?:boolean, w?:number, h?:number}} o
 */
async function grade(input, output, o) {
  const w = o.w || 1600, h = o.h || 900, mode = o.mode || 'duotone';
  const vig = o.vignette == null ? 0.55 : o.vignette, grain = o.grain == null ? 0.05 : o.grain, gain = o.gain || 1;
  const { data } = await sharp(input).rotate().resize(w, h, { fit: 'cover', position: 'attention' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w * h, luma = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const l = (data[i * 3] * 0.299 + data[i * 3 + 1] * 0.587 + data[i * 3 + 2] * 0.114) | 0; luma[i] = l; hist[l]++; }
  // stretch between the 2% and 98% points so flat pictures get contrast too
  let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.02) { lo = i; break; } }
  acc = 0;
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.02) { hi = i; break; } }
  if (hi - lo < 40) { lo = 0; hi = 255; }
  const curve = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let t = Math.min(1, Math.max(0, (i - lo) / (hi - lo))) * gain;
    t = Math.min(1, t);
    t = t * t * (3 - 2 * t) * 0.6 + t * 0.4; // gentle S-curve
    curve[i] = Math.round(t * 255);
  }
  const lut = ramp([o.pal.dark, o.pal.mid, o.pal.light]);
  const out = Buffer.alloc(n * 3), cx = w / 2, cy = h / 2, maxR = Math.hypot(cx, cy);
  const mono = mode === 'mono', tint = mode === 'tint';
  for (let y = 0; y < h; y++) {
    const scan = o.scan && y % 3 === 0 ? 0.88 : 1;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, v = curve[luma[i]];
      let r, g, b;
      if (mono) { const t = v / 255; r = g = b = 14 + t * 226; r += 4; b -= 2; }
      else { r = lut[v * 3]; g = lut[v * 3 + 1]; b = lut[v * 3 + 2]; }
      if (tint) { // keep ~35% of the original colour (desaturated)
        const l = luma[i];
        r = r * 0.65 + (l + (data[i * 3] - l) * 0.55) * 0.35; g = g * 0.65 + (l + (data[i * 3 + 1] - l) * 0.55) * 0.35; b = b * 0.65 + (l + (data[i * 3 + 2] - l) * 0.55) * 0.35;
      }
      const d = Math.hypot(x - cx, y - cy) / maxR, vf = 1 - vig * Math.max(0, d - 0.35) / 0.65 * Math.max(0, d - 0.35) / 0.65 * 1.6;
      const f = Math.max(0.15, vf) * scan, nz = (Math.random() - 0.5) * grain * 255;
      out[i * 3] = Math.max(0, Math.min(255, r * f + nz));
      out[i * 3 + 1] = Math.max(0, Math.min(255, g * f + nz));
      out[i * 3 + 2] = Math.max(0, Math.min(255, b * f + nz));
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 88 }).toFile(output);
  return output;
}

module.exports = { grade };

if (require.main === module) grade(process.argv[2], process.argv[3], { mode: process.argv[4] || 'duotone', pal: { dark: '0A0204', mid: '6B0D12', light: 'FFB4A8' }, scan: true }).then(p => console.log('graded', p));
