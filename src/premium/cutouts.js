'use strict';
// src/premium/cutouts.js — "cutout" blocks are the deck's HERO images: the designer names a subject, the AI image
// tool paints it as a cinematic studio shot on the look's own ground colour with an accent rim light (the owner's
// red-lit robot / car slides). design-render.js feathers the edges so the picture melts into the slide.
// Falls back to a stock photo with the background removed when the image tool fails.

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const sharp = require('sharp');
const { runAgy, withImageSlot } = require('../ai');

const KIT = path.resolve(__dirname, '../../kit/premium-tools');
const run = (args, cwd, ms) => new Promise(r => execFile('node', args, { cwd, timeout: ms, windowsHide: true }, e => r(!e)));

// ground + light per look (matches the PREMIUM_THEMES colours in render-pptx.js)
const LIGHT = {
  'p-dossier': ['pure black', 'deep red rim light and a faint red haze'],
  'p-blueprint': ['pure black', 'cold cyan rim light and a faint blue haze'],
  'p-speed': ['pure charcoal black', 'hot red rim light, glossy reflections'],
  'p-iconnav': ['pure dark charcoal', 'cyan and soft green rim lights'],
  'p-editorial': ['pure black', 'warm orange and violet rim lights, soft haze'],
  'p-brand': ['pure white seamless studio', 'soft warm daylight, gentle shadow'],
};

async function solidity(file) {
  const { data, info } = await sharp(file).ensureAlpha().extractChannel(3).resize(200, 200, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { fill: n / (info.width * info.height), solid: x1 < 0 ? 0 : n / ((x1 - x0 + 1) * (y1 - y0 + 1)) };
}

async function paint(subject, look, file, jobDir, deadline) {
  const [bg, light] = LIGHT[look] || LIGHT['p-dossier'];
  const rel = path.relative(jobDir, file).replace(/\\/g, '/');
  const prompt = `Generate exactly one image with your image generation tool (or image-generator subagent). Do NOT draw it with code, SVG or canvas. Image: cinematic premium studio photograph of ${subject}, the whole subject in frame and centred with empty space around it, isolated on a ${bg} background, ${light}, high contrast, sharp detail, luxury editorial advertising look, 50mm, no text, no letters, no logos, no watermark. Wide 16:9. Save it as ${rel} in the current folder. Reply only with the file name.`;
  const left = Math.floor((deadline - Date.now()) / 1000);
  if (left < 50) return false;
  await withImageSlot(() => runAgy({ model: 'gemini-3.8-flash-high', prompt, cwd: jobDir, timeoutSec: Math.min(left - 5, 360), family: 'gemini', skipPerms: true }));
  return fs.existsSync(file) && fs.statSync(file).size > 100 * 1024;
}

async function stockCut(subject, i, dir, deadline) {
  const left = () => Math.max(5000, deadline - Date.now());
  await run([path.join(KIT, 'fetch-image.js'), subject, path.join(dir, `s${i}.jpg`), '--min', '900', '--n', '2'], dir, Math.min(40000, left()));
  const pairs = [1, 2].map(k => path.join(dir, `s${i}-${k}.jpg`)).filter(f => fs.existsSync(f)).map(f => [f, f.replace('.jpg', '-cut.png')]);
  if (!pairs.length) return null;
  await run([path.join(KIT, 'cutout.js'), ...pairs.flat()], dir, Math.min(90000, left()));
  for (const [, f] of pairs) {
    if (!fs.existsSync(f)) continue;
    const q = await solidity(f).catch(() => ({ fill: 0, solid: 0 }));
    if (q.fill >= 0.06 && q.solid >= 0.32) return f;
  }
  return null;
}

/** @returns {Promise<Object<string,string>>} key -> image path; sets block.key and block.painted */
async function prepareCutouts(designs, jobDir, deadline, look) {
  const blocks = [];
  for (const d of designs) if (d) for (const b of d.blocks) if (b.type === 'cutout') blocks.push(b);
  if (!blocks.length) return {};
  const dir = path.join(jobDir, 'cutouts');
  fs.mkdirSync(dir, { recursive: true });
  const subjects = [...new Set(blocks.map(b => b.subject.toLowerCase()))].slice(0, 3);
  const out = {}, painted = new Set();
  // the image tool takes one picture at a time (~60 s): paint them in order, stock cut-outs run alongside as backup
  const backups = subjects.map((q, i) => stockCut(q, i, dir, deadline).catch(() => null));
  for (let i = 0; i < subjects.length; i++) {
    const f = path.join(dir, `hero${i}.png`);
    if (await paint(subjects[i], look, f, jobDir, deadline).catch(() => false)) { out['cut' + i] = f; painted.add('cut' + i); }
  }
  for (let i = 0; i < subjects.length; i++) {
    if (!out['cut' + i]) { const f = await backups[i]; if (f) out['cut' + i] = f; }
    for (const b of blocks) if (b.subject.toLowerCase() === subjects[i]) { b.key = 'cut' + i; b.painted = painted.has('cut' + i); }
    console.log(`[hero] "${subjects[i]}": ${painted.has('cut' + i) ? 'painted' : out['cut' + i] ? 'stock cut-out' : 'none'}`);
  }
  return out;
}

module.exports = { prepareCutouts };
