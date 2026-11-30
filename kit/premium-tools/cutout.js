'use strict';
// node cutout.js <in.jpg|png> <out.png> [<in2> <out2> ...]
// Removes the background (AI model, runs offline on this PC) -> transparent PNG cropped to the subject.
// Use for a car, plane, building, product, animal, statue: the subject then sits on the slide with no box.
// Several pairs in one call are much faster (the model loads once).
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { removeBackground } = require('@imgly/background-removal-node');

const args = process.argv.slice(2);
if (args.length < 2 || args.length % 2) { console.error('usage: node cutout.js <in.jpg> <out.png> [<in2> <out2> ...]'); process.exit(1); }
// the model files ship inside the package; without publicPath it looks next to the cwd
const publicPath = require('node:url').pathToFileURL(path.dirname(require.resolve('@imgly/background-removal-node')) + path.sep).href;

async function one(inp, out) {
  // the model works on <= 1600 px; feed it a PNG so every input format is accepted
  const src = await sharp(inp).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  const blob = await removeBackground(new Blob([src], { type: 'image/png' }), { publicPath, model: 'small', output: { format: 'image/png' } });
  const trimmed = await sharp(Buffer.from(await blob.arrayBuffer())).trim().png().toBuffer({ resolveWithObject: true }); // crop the empty border
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, trimmed.data);
  const stats = await sharp(trimmed.data).extractChannel('alpha').stats();
  const kept = Math.round(stats.channels[0].mean / 2.55); // % of the box that is subject
  console.log(`saved ${out} (${trimmed.info.width}x${trimmed.info.height}), subject covers ${kept}% of its box${kept < 15 ? ' - WARNING: little left, check it' : ''}`);
}

(async () => {
  let failed = 0;
  for (let i = 0; i < args.length; i += 2) {
    try { await one(args[i], args[i + 1]); } catch (e) { failed++; console.error(`cutout failed for ${args[i]}: ${e.message}`); }
  }
  process.exit(failed === args.length / 2 ? 1 : 0);
})();
