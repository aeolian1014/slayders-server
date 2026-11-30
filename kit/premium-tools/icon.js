'use strict';
/**
 * icon.js — render a react-icons icon to a transparent PNG.
 *
 * Usage:
 *   node icon.js <ReactIconName> <#hexColor> <out.png> [size=256]
 *
 * Examples:
 *   node icon.js LuBrain #2563eb icon-brain.png 256
 *   node icon.js FaHeart #e11d48  heart.png      512
 *
 * The icon name must start with the 2-letter pack prefix (Lu, Fa, Bs, Hi, Md, Tb, Si, Ri, Pi, Io, Bi, Ci, etc.)
 * Exit 0 on success, 1 on failure.
 */

const fs   = require('node:fs');
const path = require('node:path');

// ── resolve modules relative to project root ──────────────────────────────────
const ROOT = path.resolve(__dirname, '..', '..');
function req(m) {
  try { return require(m); } catch {
    return require(path.join(ROOT, 'node_modules', m));
  }
}
const React    = req('react');
const ReactDOM = req('react-dom/server');
const sharp    = req('sharp');

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('Usage: node icon.js <ReactIconName> <#hexColor> <out.png> [size=256]');
  process.exit(1);
}
const iconName = args[0];
const color    = args[1];
const outPath  = args[2];
const size     = parseInt(args[3] || '256', 10) || 256;

// ── map icon name prefix → pack folder ───────────────────────────────────────
// react-icons packs live in node_modules/react-icons/<pack>/index.js
// Prefix is the first 2 (or 3) uppercase letters of the name.
const PACK_MAP = {
  Ai: 'ai', Bi: 'bi', Bs: 'bs', Cg: 'cg', Ci: 'ci',
  Di: 'di', Fa: 'fa6', Fi: 'fi', Gi: 'gi', Go: 'go',
  Gr: 'gr', Hi: 'hi', Im: 'im', Io: 'io5', Li: 'lia',
  Lu: 'lu', Md: 'md', Pi: 'pi', Ri: 'ri', Rx: 'rx',
  Si: 'si', Sl: 'sl', Tb: 'tb', Ti: 'ti', Vsc: 'vsc',
  Wi: 'wi', Tfi: 'tfi',
};

function resolvePack(name) {
  // Try 3-letter prefix first (Vsc, Tfi), then 2-letter
  const p3 = name.slice(0, 3);
  const p2 = name.slice(0, 2);
  return PACK_MAP[p3] || PACK_MAP[p2] || null;
}

async function main() {
  const pack = resolvePack(iconName);
  if (!pack) {
    console.error(`Cannot determine react-icons pack for: "${iconName}". Expected name like LuBrain, FaHeart, BsCheck.`);
    process.exit(1);
  }

  const packPath = path.join(ROOT, 'node_modules', 'react-icons', pack);
  if (!fs.existsSync(packPath)) {
    console.error(`react-icons pack folder not found: ${packPath}`);
    process.exit(1);
  }

  let pack_module;
  try {
    pack_module = require(packPath);
  } catch (e) {
    console.error(`Failed to load react-icons pack "${pack}": ${e.message}`);
    process.exit(1);
  }

  let IconComponent = pack_module[iconName];
  if (!IconComponent) {
    // designers guess names ("LuBarChart2", "LuGrid"): use the closest real icon by shared name words, never fail
    const words = iconName.slice(2).split(/(?=[A-Z0-9])/).map(w => w.toLowerCase()).filter(w => w.length > 1);
    const score = n => words.reduce((s, w) => s + (n.toLowerCase().includes(w) ? w.length : 0), 0) - n.length / 100;
    const best = Object.keys(pack_module).filter(n => typeof pack_module[n] === 'function').sort((a, b) => score(b) - score(a))[0];
    const pick = best && score(best) > 0 ? best : (pack_module.LuCircleDot ? 'LuCircleDot' : best);
    console.error(`Icon "${iconName}" not found in pack "${pack}", using ${pick}`);
    IconComponent = pack_module[pick];
  }

  // Render to SVG via React SSR
  const element = React.createElement(IconComponent, {
    size,
    color,
    stroke: color,
    fill: color,
    style: { color },
  });
  let svgHtml = ReactDOM.renderToStaticMarkup(element);

  // Make sure currentColor is replaced with the actual color
  svgHtml = svgHtml.replace(/currentColor/g, color);

  // Ensure xmlns is present exactly once (React SSR may omit it)
  let svgDoc = svgHtml;
  if (!svgDoc.includes('xmlns=')) {
    svgDoc = svgDoc.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  // Convert SVG → transparent PNG with sharp
  const buf = Buffer.from(svgDoc, 'utf8');
  await sharp(buf, { density: 300 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outPath);

  console.log(`saved ${outPath} (${size}x${size}) icon=${iconName} color=${color}`);
  process.exit(0);
}

main().catch(e => { console.error(e.message); process.exit(1); });
