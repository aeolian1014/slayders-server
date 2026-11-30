'use strict';
// src/fast/render-pptx.js — our own design engine: content JSON + pictures -> premium .pptx (pptxgenjs).
// Every text block is measured (fit.js) and laid out top-down, so nothing overflows or overlaps.

const fs = require('node:fs');
const crypto = require('node:crypto');
const pptxgen = require('pptxgenjs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sharp = require('sharp');
const Lu = require('react-icons/lu');
const { fitText, fitLine, fitOne, measure, textW, lineH } = require('./fit');
const { uz } = require('./content');

const W = 13.333, H = 7.5, M = 0.7, CW = W - 2 * M;
const FOOT_Y = 7.0, BOTTOM = 6.72;

// ---------- themes: 3 dark-led, 3 light-led, tasteful pairs --------------------------------------------------
const THEMES = [
  { name: 'midnight-teal', head: 'Georgia', body: 'Segoe UI', d1: '08151F', d2: '0F3240', light: 'F2F6F7', cardD: '12303E', ink: '0F2230', muted: '5F7280', accD: '2CC4B5', accL: '0E8F85', acc2: 'E0A33A', soft: 'DDF1EE' },
  { name: 'ink-amber', head: 'Cambria', body: 'Calibri', d1: '111318', d2: '1F232C', light: 'FAF7F0', cardD: '262B36', ink: '1A1D24', muted: '6B6A66', accD: 'F5B027', accL: 'B76E00', acc2: 'F5B027', soft: 'FBEBCB' },
  { name: 'ivory-burgundy', head: 'Georgia', body: 'Calibri', d1: '2E0A12', d2: '4A1220', light: 'FDFBF7', cardD: '5A1B2A', ink: '2A1A1D', muted: '7A6A6C', accD: 'E3B65B', accL: '8B1E2D', acc2: 'C9A24B', soft: 'F4E1E3' },
  { name: 'slate-emerald', head: 'Trebuchet MS', body: 'Segoe UI', d1: '151F2E', d2: '22344B', light: 'F1F5F9', cardD: '2B3E58', ink: '1B2736', muted: '5E6C7E', accD: '34D399', accL: '047857', acc2: 'F59E0B', soft: 'D7F3E7' },
  { name: 'graphite-violet', head: 'Trebuchet MS', body: 'Calibri', d1: '17161D', d2: '2A2740', light: 'F6F4FB', cardD: '35314F', ink: '1E1B2B', muted: '6A6680', accD: 'A78BFA', accL: '6D4AE0', acc2: 'FF8A5B', soft: 'E7E0FA' },
  { name: 'navy-coral', head: 'Cambria', body: 'Segoe UI', d1: '0B1A38', d2: '16315F', light: 'F7F9FC', cardD: '1E3C70', ink: '12213F', muted: '5B6B86', accD: 'FF7A66', accL: 'D8432E', acc2: 'FFC857', soft: 'FDE3DE' },
  { name: 'forest-sand', head: 'Georgia', body: 'Calibri', d1: '0D2418', d2: '1B3D2B', light: 'F6F3EA', cardD: '234A35', ink: '16251C', muted: '6A7266', accD: '9BD08A', accL: '3F7D3A', acc2: 'D9A441', soft: 'E3EFD9' },
  { name: 'terracotta-cream', head: 'Cambria', body: 'Segoe UI', d1: '2B1710', d2: '4A2A1C', light: 'FBF5EE', cardD: '5A3524', ink: '2A1A12', muted: '7C6A5E', accD: 'F0A07A', accL: 'B5502A', acc2: 'E3B65B', soft: 'F7DFD1' },
  { name: 'ocean-sky', head: 'Trebuchet MS', body: 'Calibri', d1: '07213A', d2: '0E3F66', light: 'F0F7FB', cardD: '14507F', ink: '0C2438', muted: '587286', accD: '4DC3F0', accL: '0B79B0', acc2: 'FFB84D', soft: 'D6EDF8' },
  { name: 'plum-rose', head: 'Georgia', body: 'Segoe UI', d1: '2A1030', d2: '45204D', light: 'FBF4F8', cardD: '56285F', ink: '2C1431', muted: '7A6A80', accD: 'F59BC2', accL: 'B0306F', acc2: 'F2C14E', soft: 'F6DDEA' },
  { name: 'olive-gold', head: 'Cambria', body: 'Calibri', d1: '1D2410', d2: '33401C', light: 'F8F7EC', cardD: '3F4F24', ink: '1E2512', muted: '6E7160', accD: 'D7C157', accL: '8A7A12', acc2: 'C77B3B', soft: 'EFEBC3' },
  { name: 'graphite-red', head: 'Trebuchet MS', body: 'Segoe UI', d1: '15171A', d2: '2B2F36', light: 'F4F4F5', cardD: '363B44', ink: '1B1D21', muted: '66696F', accD: 'FF6B5E', accL: 'C7362B', acc2: 'F2C94C', soft: 'FBDAD6' },
];

THEMES.forEach(t => { t.st = 'klassik'; });

// ---------- two more designs for basic decks: EDITORIAL (paper, serif, hairlines) and BOLD (flat colour blocks, thick outlines) ----
const EDITORIAL_THEMES = [
  { name: 'paper-ink', head: 'Georgia', body: 'Calibri', d1: '1C1B19', d2: '2A2926', light: 'F7F3EA', cardD: '2A2926', ink: '1C1B19', muted: '6F6A60', accD: 'E2A45A', accL: 'A8481F', acc2: '2F5D62', soft: 'EDE5D3' },
  { name: 'bone-forest', head: 'Cambria', body: 'Calibri', d1: '14211B', d2: '1E3027', light: 'F5F4EE', cardD: '1E3027', ink: '14211B', muted: '65705F', accD: 'B7D3A0', accL: '2F6B45', acc2: 'B8873B', soft: 'E4EBDC' },
  { name: 'cream-navy', head: 'Georgia', body: 'Segoe UI', d1: '10182B', d2: '1A2540', light: 'F8F5EE', cardD: '1A2540', ink: '10182B', muted: '5E6578', accD: 'E8B84F', accL: '1F3A7A', acc2: 'B5472B', soft: 'E3E6F1' },
  { name: 'linen-plum', head: 'Cambria', body: 'Calibri', d1: '241322', d2: '33203A', light: 'F8F2F0', cardD: '33203A', ink: '241322', muted: '75656F', accD: 'E5A3B8', accL: '7A2E5B', acc2: '3F7B6B', soft: 'F0DDE5' },
];
const BOLD_THEMES = [
  { name: 'sun-navy', head: 'Trebuchet MS', body: 'Segoe UI', d1: '0F1B3D', d2: '1B2B5E', light: 'FFF6D6', cardD: '1B2B5E', ink: '0F1B3D', muted: '4C5575', accD: 'FFD23F', accL: 'E8590C', acc2: '2EC4B6', soft: 'FFE8A3' },
  { name: 'pink-ink', head: 'Trebuchet MS', body: 'Segoe UI', d1: '1A1423', d2: '2B2140', light: 'FFE9F1', cardD: '2B2140', ink: '1A1423', muted: '6B5A78', accD: 'FF5C9D', accL: 'D61F69', acc2: 'FFD23F', soft: 'FFC8DC' },
  { name: 'mint-black', head: 'Trebuchet MS', body: 'Segoe UI', d1: '0E1514', d2: '16302C', light: 'DFF7EE', cardD: '16302C', ink: '0E1514', muted: '4F6A63', accD: '3DF2B5', accL: '0A9F6E', acc2: 'FF8A3D', soft: 'B8F0DC' },
  { name: 'cobalt-lime', head: 'Trebuchet MS', body: 'Segoe UI', d1: '0B1C8F', d2: '152AB3', light: 'E8ECFF', cardD: '152AB3', ink: '0B1C8F', muted: '4A56A8', accD: 'C6F432', accL: '2D3EE0', acc2: 'FF6B6B', soft: 'CFD6FF' },
];
EDITORIAL_THEMES.forEach(t => { t.st = 'editorial'; });
BOLD_THEMES.forEach(t => { t.st = 'bold'; });

// ---------- PREMIUM looks, learned from the owner's premium decks. Same measured layouts as basic decks (no overlaps);
// they change only grounds, type, labels, cards, badges, covers and number slides. paper = card fill on "light" slides;
// the all-dark looks make their "light" slides dark too (light/ink/paper are dark-on-dark values).
const P = (st, o) => Object.assign({ st, headBold: false, label: 'Segoe UI', serif: 'Sitka Banner', paper: 'FFFFFF' }, o);
const PREMIUM_THEMES = [
  // "Sun'iy intellekt xavflari": black dossier, one signal colour, condensed titles, mono file-code labels
  P('p-dossier', { name: 'dossier-red', head: 'Bahnschrift SemiBold Condensed', body: 'Segoe UI', label: 'Cascadia Mono', d1: '0A0A0B', d2: '151517', light: '0E0E10', paper: '17171A', cardD: '17171A', ink: 'F2F2F2', muted: '8A8F98', accD: 'E5262B', accL: 'E5262B', acc2: 'D6D6D6', soft: '2A1314' }),
  P('p-dossier', { name: 'dossier-cyan', head: 'Bahnschrift SemiBold Condensed', body: 'Segoe UI', label: 'Cascadia Mono', d1: '08090B', d2: '12161A', light: '0C0E11', paper: '151A1F', cardD: '151A1F', ink: 'EEF6F8', muted: '86939B', accD: '22D3EE', accL: '22D3EE', acc2: 'D6D6D6', soft: '0E2A30' }),
  // "Rang psixologiyasi": dark + warm paper slides, big condensed titles, Sitka italic lines, colour glows
  P('p-editorial', { name: 'rang-coral', head: 'Bahnschrift SemiBold Condensed', body: 'Segoe UI', d1: '121214', d2: '1C1C20', light: 'F2EFE9', paper: 'E8E2D6', cardD: '1F1F24', ink: '141414', muted: '6B665E', accD: 'FF6A3D', accL: 'D9431C', acc2: '3B6BFF', soft: 'E6DDCD', glow: ['FF5A36', '3B6BFF', 'F5B700'] }),
  P('p-editorial', { name: 'rang-green', head: 'Bahnschrift SemiBold Condensed', body: 'Segoe UI', d1: '111412', d2: '1A1F1B', light: 'F1EFE7', paper: 'E4E3D6', cardD: '1D231F', ink: '131614', muted: '626A63', accD: '4ADE80', accL: '1E8E4E', acc2: 'F5B700', soft: 'DDE6D6', glow: ['22C55E', 'F5B700', '0EA5E9'] }),
  // "Lamborghini": charcoal, red diagonal stripes, light elegant titles, condensed numbers
  P('p-speed', { name: 'speed-red', head: 'Segoe UI Light', body: 'Segoe UI', label: 'Bahnschrift', num: 'Bahnschrift SemiBold Condensed', d1: '1C1C1E', d2: '2A2A2D', light: '222225', paper: '2F2F33', cardD: '2F2F33', ink: 'F4F4F4', muted: 'A3A3A8', accD: 'E10600', accL: 'E10600', acc2: 'FFC400', soft: '3A1A1A' }),
  P('p-speed', { name: 'speed-yellow', head: 'Segoe UI Light', body: 'Segoe UI', label: 'Bahnschrift', num: 'Bahnschrift SemiBold Condensed', d1: '1A1A1C', d2: '28282B', light: '202023', paper: '2D2D31', cardD: '2D2D31', ink: 'F4F4F4', muted: 'A3A3A8', accD: 'FFC400', accL: 'FFC400', acc2: 'E10600', soft: '3A3216' }),
  // "Mehnatga bo'lgan rag'bat": charcoal, top icon bar with the current section lit, neon-outlined cards
  P('p-iconnav', { name: 'iconnav-neon', head: 'Segoe UI Semibold', body: 'Segoe UI', label: 'Segoe UI Semibold', d1: '2A2A2D', d2: '323236', light: '2A2A2D', paper: '222225', cardD: '222225', ink: 'F4F4F5', muted: 'A1A1AA', accD: '22D3EE', accL: '22D3EE', acc2: 'FACC15', soft: '1C3A40', neon: ['22D3EE', '4ADE80', 'FACC15', 'FB923C', 'F87171', '60A5FA'] }),
  // "Nescafe": light pages, brand palette from the subject, heavy titles, colour-headed cards
  P('p-brand', { name: 'brand-coffee', head: 'Segoe UI Black', body: 'Segoe UI', label: 'Segoe UI Semibold', d1: '3B1A0C', d2: '5A2A14', light: 'FFFFFF', paper: 'FFFFFF', cardD: '4A2412', ink: '2A160C', muted: '7A6458', accD: 'F2B33D', accL: 'C2571E', acc2: '8B3A1E', soft: 'FBEBD9', band: ['8B3A1E', 'C2571E', 'E58A2E', 'F2B33D'] }),
  P('p-brand', { name: 'brand-ocean', head: 'Segoe UI Black', body: 'Segoe UI', label: 'Segoe UI Semibold', d1: '0B2A4A', d2: '113A64', light: 'FFFFFF', paper: 'FFFFFF', cardD: '123D66', ink: '0E2236', muted: '5B6B7D', accD: '5FC4E0', accL: '0F6FC6', acc2: '14A3A3', soft: 'E3F1FB', band: ['0B3D6E', '0F6FC6', '14A3A3', '5FC4E0'] }),
  // "Fighter Jet": black technical grid, cyan lines, mono spec labels
  P('p-blueprint', { name: 'blueprint-cyan', head: 'Bahnschrift SemiBold', body: 'Segoe UI', label: 'Cascadia Mono', d1: '0C0F13', d2: '111821', light: '0E1217', paper: '111821', cardD: '111821', ink: 'EAF2F8', muted: '8FA3B5', accD: '38BDF8', accL: '38BDF8', acc2: 'FBBF24', soft: '0F2838' }),
];
const PREMIUM_STYLES = [...new Set(PREMIUM_THEMES.map(t => t.st))];
const isP = T => String(T.st).startsWith('p-');
const lbl = T => T.label || T.body;

const THEME_SETS = { klassik: THEMES, editorial: EDITORIAL_THEMES, bold: BOLD_THEMES };
for (const st of PREMIUM_STYLES) THEME_SETS[st] = PREMIUM_THEMES.filter(t => t.st === st);

// subject words -> themes that suit the mood; the choice inside the list is random-ish but never repeats the last few decks
const MOODS = [
  [/biolog|tabiat|ekolog|agro|qishloq|bot[ao]nik|geograf|zoolog/, ['forest-sand', 'olive-gold', 'slate-emerald']],
  [/tarix|madaniy|san.at|adabiyot|til |lingv|filolog|din|falsaf/, ['ivory-burgundy', 'terracotta-cream', 'plum-rose']],
  [/iqtisod|moliya|bank|biznes|menejment|marketing|buxgalter|savdo/, ['navy-coral', 'ocean-sky', 'ink-amber']],
  [/informat|dastur|intellekt|texnolog|kompyuter|robot|kiber|raqamli/, ['graphite-violet', 'midnight-teal', 'graphite-red']],
  [/tibbiy|salomat|psixolog|pedagog|ta.lim|tarbiya|sport/, ['midnight-teal', 'plum-rose', 'slate-emerald']],
  [/huquq|siyosat|qonun|davlat|boshqaruv/, ['ink-amber', 'graphite-red', 'navy-coral']],
  [/fizika|kimyo|matematik|muhandis|energetik|qurilish|arxitektur/, ['ocean-sky', 'slate-emerald', 'graphite-violet']],
];
const RECENT_FILE = require('node:path').join(__dirname, '..', '..', 'data', 'recent-themes.json');
function recentThemes() { try { return JSON.parse(fs.readFileSync(RECENT_FILE, 'utf8')); } catch { return []; } }
function rememberTheme(name) { try { fs.writeFileSync(RECENT_FILE, JSON.stringify([name, ...recentThemes()].slice(0, 4))); } catch { /* not critical */ } }

function pickTheme(seed, hint = '', style = 'klassik') {
  const h = crypto.createHash('md5').update(String(seed)).digest();
  const text = String(hint).toLowerCase().replace(/[’'`‘ʻ]/g, '');
  const set = THEME_SETS[style] || THEMES;
  const mood = style === 'klassik' ? MOODS.find(([re]) => re.test(text)) : null;
  const recent = recentThemes();
  let pool = (mood ? set.filter(t => mood[1].includes(t.name)) : set).filter(t => !recent.includes(t.name));
  if (!pool.length) pool = set.filter(t => !recent.slice(0, 2).includes(t.name)); // all recent: just avoid the last two
  if (!pool.length) pool = set;
  const t = pool[h[0] % pool.length];
  rememberTheme(t.name);
  return t;
}

// ---- which design a deck gets: the student's words first, otherwise the design used least recently ----
const STYLE_FILE = require('node:path').join(__dirname, '..', '..', 'data', 'recent-styles.json');
const STYLE_WORDS = [
  ['editorial', /editorial|jurnal|gazeta|kitob|minimal|sodda|oddiy|tinch|akademik|rasmiy|klassik/],
  ['bold', /bold|yorqin|jasur|rang-?barang|kontrast|pop|neon|yosh|energiya|dadil|qalin/],
  ['klassik', /standart|hozirgi|premium|zamonaviy|biznes|infografika|gradient/],
];
function pickStyle(plan, jobId) {
  const text = String((plan && plan.style) || '').toLowerCase().replace(/[’'`‘ʻ]/g, '');
  let pick = (STYLE_WORDS.find(([, re]) => re.test(text)) || [])[0];
  let recent = [];
  try { recent = JSON.parse(fs.readFileSync(STYLE_FILE, 'utf8')); } catch { /* first run */ }
  if (!pick) {
    const order = ['klassik', 'editorial', 'bold'];
    const never = order.filter(s => !recent.includes(s));
    pick = never.length ? never[crypto.createHash('md5').update(String(jobId)).digest()[0] % never.length] : recent[recent.length - 1]; // least recent = last in the list
  }
  try { fs.writeFileSync(STYLE_FILE, JSON.stringify([pick, ...recent.filter(s => s !== pick)].slice(0, 3))); } catch { /* not critical */ }
  return pick;
}

// ---------- colour + asset helpers --------------------------------------------------------------------------
const hex = c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const png = b => 'image/png;base64,' + b.toString('base64');
const jpg = b => 'image/jpeg;base64,' + b.toString('base64');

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

const bgCache = new Map();
async function background(T, dark, variant) {
  const key = `${T.name}${dark}${variant}`;
  if (bgCache.has(key)) return bgCache.get(key);
  if (isP(T)) {
    const out = png(await sharp(Buffer.from(premiumGround(T, dark, variant))).png({ compressionLevel: 9 }).toBuffer());
    bgCache.set(key, out);
    return out;
  }
  if (T.st !== 'klassik') { // flat grounds: editorial = paper / ink, bold = solid colour with a heavy top bar
    const bar = T.st === 'bold' ? `<rect width="1600" height="26" fill="#${dark ? T.accD : T.accL}"/>` : `<rect x="86" y="0" width="2" height="900" fill="#${dark ? T.accD : T.accL}" fill-opacity="0.0"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#${dark ? T.d1 : T.light}"/>${bar}</svg>`;
    const out = png(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());
    bgCache.set(key, out);
    return out;
  }
  const corners = [[0.92, 0.1], [0.08, 0.92], [0.92, 0.92], [0.1, 0.1]];
  const [cx, cy] = corners[variant % 4];
  const acc = dark ? T.accD : T.accL;
  const rings = [0.35, 0.55, 0.78].map((r, i) => `<circle cx="${cx * 1600}" cy="${cy * 900}" r="${r * 900}" fill="none" stroke="#${acc}" stroke-opacity="${dark ? 0.10 - i * 0.025 : 0.12 - i * 0.03}" stroke-width="2"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#${dark ? T.d1 : T.light}"/><stop offset="1" stop-color="#${dark ? T.d2 : mix(T.light, T.accL, 0.05)}"/></linearGradient>
    <radialGradient id="r" cx="${cx}" cy="${cy}" r="0.6"><stop offset="0" stop-color="#${acc}" stop-opacity="${dark ? 0.26 : 0.13}"/><stop offset="1" stop-color="#${acc}" stop-opacity="0"/></radialGradient></defs>
    <rect width="1600" height="900" fill="url(#g)"/><rect width="1600" height="900" fill="url(#r)"/>${rings}</svg>`;
  const out = png(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());
  bgCache.set(key, out);
  return out;
}

/** SVG ground (1600x900) for the premium looks. Decoration stays at the edges / very faint, never under text. */
function premiumGround(T, dark, variant) {
  const base = dark ? T.d1 : T.light;
  const glowAt = (cx, cy, r, c, o) => `<radialGradient id="g${cx}${cy}" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0" stop-color="#${c}" stop-opacity="${o}"/><stop offset="1" stop-color="#${c}" stop-opacity="0"/></radialGradient>`;
  let defs = '', body = `<rect width="1600" height="900" fill="#${base}"/>`;
  const corner = [[1.0, 0.0], [0.0, 1.0], [1.0, 1.0], [0.0, 0.0]][variant % 4];
  if (T.st === 'p-dossier') {
    defs = glowAt(corner[0], corner[1], 0.75, T.accD, 0.16);
    body += `<rect width="1600" height="900" fill="url(#g${corner[0]}${corner[1]})"/>`;
    for (let x = 40; x < 1600; x += 40) for (let y = 40; y < 900; y += 40) body += `<circle cx="${x}" cy="${y}" r="1" fill="#FFFFFF" fill-opacity="0.045"/>`;
  } else if (T.st === 'p-editorial' && dark) {
    const spots = [[0.92, 0.12], [0.08, 0.95], [0.75, 0.98]];
    spots.forEach(([x, y], i) => { const k = (variant + i) % spots.length; defs += glowAt(spots[k][0], spots[k][1], 0.55, T.glow[i % T.glow.length], 0.32); });
    spots.forEach((_, i) => { const k = (variant + i) % spots.length; body += `<rect width="1600" height="900" fill="url(#g${spots[k][0]}${spots[k][1]})"/>`; });
  } else if (T.st === 'p-speed') {
    defs = `<linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#${T.d2}"/><stop offset="1" stop-color="#${T.d1}"/></linearGradient>`;
    body = `<rect width="1600" height="900" fill="url(#lg)"/>`;
    // the owner's Lamborghini stripes: two thin diagonals in the top-right corner, one wide dark band behind them
    body += `<polygon points="1430,0 1600,0 1600,120 1350,0" fill="#000000" fill-opacity="0.25"/>`;
    body += `<polygon points="1500,0 1530,0 1420,140 1390,140" fill="#${T.accD}"/><polygon points="1555,0 1570,0 1460,140 1445,140" fill="#${T.accD}" fill-opacity="0.6"/>`;
    body += `<polygon points="0,900 0,830 60,900" fill="#${T.accD}" fill-opacity="0.85"/>`;
  } else if (T.st === 'p-iconnav') {
    defs = glowAt(0.5, 0.0, 0.9, 'FFFFFF', 0.05);
    body += `<rect width="1600" height="900" fill="url(#g0.50)"/>`;
  } else if (T.st === 'p-brand') {
    if (dark) { defs = glowAt(corner[0], corner[1], 0.9, T.accD, 0.18); body += `<rect width="1600" height="900" fill="url(#g${corner[0]}${corner[1]})"/>`; }
    else body += `<rect x="0" y="880" width="1600" height="20" fill="#${T.band[variant % T.band.length]}"/>`;
  } else if (T.st === 'p-blueprint') {
    for (let x = 0; x <= 1600; x += 60) body += `<line x1="${x}" y1="0" x2="${x}" y2="900" stroke="#FFFFFF" stroke-opacity="${x % 240 ? 0.035 : 0.07}"/>`;
    for (let y = 0; y <= 900; y += 60) body += `<line x1="0" y1="${y}" x2="1600" y2="${y}" stroke="#FFFFFF" stroke-opacity="${y % 240 ? 0.035 : 0.07}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs>${defs}</defs>${body}</svg>`;
}

/** Crop a picture to exactly w x h px and bake a dark overlay into it (portable, no transparency needed). */
// premium photo grade per look (the owner's decks: red-lit dossier photos, contrasty car shots, cyan blueprint)
const GRADES = {
  'p-dossier': { sat: 0.25, con: 1.3, tint: 'accD', k: 0.42, vig: 0.65 },
  'p-blueprint': { sat: 0.15, con: 1.2, tint: 'accD', k: 0.32, vig: 0.6 },
  'p-speed': { sat: 0.75, con: 1.3, vig: 0.55 },
  'p-iconnav': { sat: 0.55, con: 1.15, vig: 0.45 },
  'p-editorial': { sat: 0.9, con: 1.12, tint: 'accD', k: 0.12, vig: 0.35 },
  'p-brand': { sat: 1.08, con: 1.06, vig: 0 },
};
/** Resize + premium grade (desaturate, contrast, colour cast, vignette). Basic looks: plain resize. */
async function graded(file, wpx, hpx, T, position = 'attention') {
  const g = GRADES[T.st];
  let img = sharp(file).resize(wpx, hpx, { fit: 'cover', position });
  if (!g) return img;
  img = img.modulate({ saturation: g.sat }).linear(g.con, -(128 * g.con - 128));
  const layers = [];
  if (g.tint) layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${wpx}" height="${hpx}"><rect width="${wpx}" height="${hpx}" fill="#${T[g.tint]}" fill-opacity="${g.k}"/></svg>`), blend: 'overlay' });
  if (g.vig) layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${wpx}" height="${hpx}"><defs><radialGradient id="v" cx="0.5" cy="0.5" r="0.75"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${g.vig}"/></radialGradient></defs><rect width="${wpx}" height="${hpx}" fill="url(#v)"/></svg>`) });
  return layers.length ? sharp(await img.png().toBuffer()).composite(layers) : img;
}

async function bakePicture(file, wpx, hpx, mode, T) {
  if (mode === 'none') return jpg(await (await graded(file, wpx, hpx, T)).jpeg({ quality: 86 }).toBuffer());
  const c = hex(T.d1).join(',');
  const stops = {
    cover: `<linearGradient id="o" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgb(${c})" stop-opacity="0.94"/><stop offset="0.5" stop-color="rgb(${c})" stop-opacity="0.72"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0.22"/></linearGradient>`,
    full: `<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${c})" stop-opacity="0.62"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0.82"/></linearGradient>`,
    plain: `<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${c})" stop-opacity="0"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0.28"/></linearGradient>`,
  }[mode];
  const ov = `<svg xmlns="http://www.w3.org/2000/svg" width="${wpx}" height="${hpx}"><defs>${stops}</defs><rect width="${wpx}" height="${hpx}" fill="url(#o)"/></svg>`;
  const base = await (await graded(file, wpx, hpx, T, 'centre')).png().toBuffer();
  const buf = await sharp(base).composite([{ input: Buffer.from(ov) }]).jpeg({ quality: 84 }).toBuffer();
  return jpg(buf);
}

// ---------- drawing primitives ------------------------------------------------------------------------------
const shadow = () => ({ type: 'outer', color: '0A1A2A', opacity: 0.11, blur: 14, offset: 3, angle: 90 });

function makeCtx(content, rawPlan, pictures, jobId) {
  const plan = Object.assign({}, rawPlan);
  for (const k of ['title', 'topic', 'subject', 'institution', 'faculty', 'author', 'group', 'teacher']) if (plan[k]) plan[k] = uz(plan[k]);
  const T = pickTheme(jobId, [plan.subject, plan.topic, plan.title, content && content.theme_hint].filter(Boolean).join(' '), (rawPlan && rawPlan._style) || pickStyle(plan, jobId));
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: T.head, bodyFontFace: T.body };
  pres.title = plan.title || plan.topic || 'Taqdimot';
  pres.author = plan.author || 'Talaba';
  const slides = (content && content.slides) || [];
  // premium icon bar: one icon per slide between the cover and the closing (a card's own icon when it has one)
  const NAV = { agenda: 'LuListOrdered', stats: 'LuChartColumn', chart: 'LuChartLine', steps: 'LuFootprints', compare: 'LuScale', table: 'LuTable', quote_image: 'LuQuote', split_image: 'LuLayers', cards: 'LuLightbulb' };
  const nav = slides.slice(1, -1).map(d => (d.cards && d.cards[0] && Lu[d.cards[0].icon] ? d.cards[0].icon : NAV[d.layout] || 'LuFlag'));
  cardNo = 0;
  return { T, pres, plan, pictures, content, n: 0, dark: false, side: 0, variant: 0, total: slides.length, nav };
}

/** Text box with exact line spacing (1.2 x pt) so measured heights are real. */
function text(s, t, o) {
  const pt = o.pt;
  s.addText(t, Object.assign({ isTextBox: true, margin: 0, valign: 'top', wrap: true, fit: 'none', lineSpacing: Math.round(pt * 1.2 * 10) / 10 }, o, { fontSize: pt }));
}

/** Fit + draw in one go; returns bottom y. */
function fitBlock(s, t, x, y, w, maxH, maxPt, minPt, o) {
  const f = fitText(t, w, maxH, maxPt, minPt, o);
  text(s, f.text, Object.assign({ x, y, w, h: f.h + 0.02, pt: f.pt }, o));
  return y + f.h;
}

function pill(s, t, x, y, fill, color, font, pt = 10.5, st = 'klassik') {
  const spacing = 2;
  const h = 0.34;
  if (st === 'editorial' || String(st).startsWith('p-')) { // plain letter-spaced caps, no capsule (premium: label font)
    const w = textW(t, pt, font, true, spacing) + 0.6; // wide box: letter-spaced caps run wider than the estimate
    text(s, t, { x, y, w, h, pt, bold: true, color, fontFace: font, align: 'left', valign: 'middle', charSpacing: spacing });
    return { w, h };
  }
  const w = textW(t, pt, font, true, spacing) + 0.42;
  s.addShape(st === 'bold' ? 'rect' : 'roundRect', st === 'bold' ? { x, y, w, h, fill: { color: fill }, line: { type: 'none' } } : { x, y, w, h, rectRadius: h / 2, fill: { color: fill }, line: { type: 'none' } });
  text(s, t, { x, y, w, h, pt, bold: true, color, fontFace: font, align: 'center', valign: 'middle', charSpacing: spacing });
  return { w, h };
}

async function premiumChrome(ctx, s, dark, opts) {
  const { T, plan } = ctx;
  const muted = dark ? mix(T.d1, 'FFFFFF', 0.5) : T.muted, acc = dark ? T.accD : T.accL, L = lbl(T);
  const page = `${String(ctx.n).padStart(2, '0')} / ${String(ctx.total).padStart(2, '0')}`;
  if (!opts.noFooter) {
    s.addShape('line', { x: M, y: FOOT_Y - 0.12, w: CW, h: 0, line: { color: dark ? mix(T.d1, 'FFFFFF', 0.12) : mix(T.light, T.ink, 0.12), width: 0.75 } });
    const foot = fitLine(`${plan.subject || ''} // ${plan.topic || plan.title || ''}`.replace(/^ \/\/ /, '').toUpperCase(), 9.5, 9, 7.5, { font: L });
    text(s, foot.text, { x: M, y: FOOT_Y, w: 9.5, h: 0.26, pt: foot.pt, color: muted, fontFace: L, charSpacing: 1 });
  }
  text(s, page, { x: W - M - 1.6, y: FOOT_Y, w: 1.6, h: 0.26, pt: 10, color: acc, fontFace: L, align: 'right', charSpacing: 1 });
  if (T.st === 'p-dossier') {
    const code = fitLine(`FAYL ${String(ctx.n).padStart(2, '0')}  //  ${String(plan.subject || plan.topic || '').toUpperCase()}`, 8, 9, 7.5, { font: L });
    text(s, code.text, { x: M, y: 0.24, w: 8, h: 0.24, pt: code.pt, color: muted, fontFace: L });
    text(s, '●  REC', { x: W - M - 1.5, y: 0.24, w: 1.5, h: 0.24, pt: 9, color: acc, fontFace: L, align: 'right' });
  } else if (T.st === 'p-iconnav' && ctx.nav.length) {
    // icon bar: one icon per section, the current one lit (the owner's "Mehnatga" deck)
    s.addShape('rect', { x: 0, y: 0, w: W, h: 0.95, fill: { color: mix(T.d1, '000000', 0.3) }, line: { type: 'none' } });
    s.addShape('line', { x: 0, y: 0.95, w: W, h: 0, line: { color: mix(T.d1, 'FFFFFF', 0.12), width: 0.75 } });
    const k = Math.min(ctx.nav.length, 13), b = 0.55, gap = 0.16, x0 = (W - (k * b + (k - 1) * gap)) / 2;
    const cur = Math.max(0, Math.min(k - 1, ctx.n - 2));
    for (let i = 0; i < k; i++) {
      const on = i === cur, x = x0 + i * (b + gap);
      s.addShape('roundRect', { x, y: 0.2, w: b, h: b, rectRadius: 0.1, fill: { color: on ? T.accD : T.d2 }, line: { color: on ? 'FFFFFF' : mix(T.d2, 'FFFFFF', 0.1), width: on ? 1.25 : 0.75 } });
      s.addImage({ data: await icon(ctx.nav[i], on ? T.d1 : mix(T.d2, 'FFFFFF', 0.6)), x: x + 0.13, y: 0.33, w: b - 0.26, h: b - 0.26 });
    }
  } else if (T.st === 'p-blueprint') {
    text(s, `SPEC-${String(ctx.n).padStart(2, '0')}`, { x: W - M - 1.6, y: 0.24, w: 1.6, h: 0.24, pt: 9, color: muted, fontFace: L, align: 'right' });
  }
}

function chrome(ctx, s, dark, opts = {}) {
  const { T, plan } = ctx;
  if (isP(T)) return premiumChrome(ctx, s, dark, opts);
  const muted = dark ? mix(T.d2, 'FFFFFF', 0.55) : T.muted;
  if (!opts.noFooter) {
    s.addShape('line', { x: M, y: FOOT_Y - 0.12, w: CW, h: 0, line: { color: dark ? mix(T.d2, 'FFFFFF', 0.14) : mix(T.light, T.ink, 0.12), width: 0.75 } });
    const foot = fitLine(`${plan.subject || ''} · ${plan.topic || plan.title || ''}`.replace(/^ · /, ''), 9.5, 10, 8, { font: T.body });
    text(s, foot.text, { x: M, y: FOOT_Y, w: 9.5, h: 0.26, pt: foot.pt, color: muted, fontFace: T.body, charSpacing: 0.5 });
  }
  text(s, String(ctx.n).padStart(2, '0'), { x: W - M - 1, y: FOOT_Y - 0.02, w: 1, h: 0.28, pt: 12, bold: true, color: dark ? T.accD : T.accL, fontFace: T.head, align: 'right' });
}

async function newSlide(ctx, dark, variant) {
  const s = ctx.pres.addSlide();
  ctx.n += 1;
  s.background = { data: await background(ctx.T, dark, variant == null ? ctx.n : variant) };
  return s;
}

/** kicker pill + title; returns y where content may start. */
function header(ctx, s, dark, kicker, title, x = M, w = CW, y0 = 0.5) {
  const { T } = ctx;
  let y = y0;
  if (T.st === 'bold') y0 = Math.max(y0, 0.62); // clear the colour bar on top
  y = y0;
  const pillFill = T.st === 'bold' ? (dark ? T.accD : T.ink) : (dark ? mix(T.d2, T.accD, 0.22) : T.soft);
  const pillText = T.st === 'bold' ? (dark ? T.d1 : 'FFFFFF') : (dark ? T.accD : T.accL);
  if (isP(T)) y0 = Math.max(y0, T.st === 'p-iconnav' ? 1.2 : 0.62); // clear the icon bar / file-code line
  y = y0;
  if (kicker) { pill(s, kicker.toUpperCase(), x, y, pillFill, isP(T) ? (dark ? T.accD : T.accL) : pillText, isP(T) ? lbl(T) : T.body, isP(T) ? 10 : 10.5, T.st); y += 0.34 + (isP(T) ? 0.08 : 0.2); }
  // one line if a slightly smaller size gets it there (looks calmer than a 2-line title)
  const tBold = T.st !== 'editorial' && T.headBold !== false; // the serif title is set light in the editorial design
  // premium: titles much bigger (the owner's decks: 44-72 pt condensed); condensed fonts fit more per line
  const [maxT, oneT, minT, roomT] = isP(T) ? (/Condensed/.test(T.head) ? [54, 44, 30, 1.6] : [44, 36, 26, 1.5]) : [34, 29, 24, 1.3];
  let pt1 = 0;
  for (let pt = maxT; pt >= oneT; pt--) if (measure(title, w, pt, T.head, tBold).lines === 1) { pt1 = pt; break; }
  y = fitBlock(s, title, x, y, w, roomT, pt1 || maxT, pt1 || minT, { bold: tBold, fontFace: T.head, font: T.head, color: dark ? 'FFFFFF' : T.ink });
  if (isP(T)) {
    if (T.st === 'p-speed' || T.st === 'p-brand') s.addShape('rect', { x, y: y + 0.14, w: 0.7, h: 0.06, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    else if (T.st === 'p-blueprint') s.addShape('line', { x, y: y + 0.17, w, h: 0, line: { color: T.accD, width: 0.75, transparency: 60 } });
    return y + 0.4;
  }
  if (T.st === 'editorial') {
    s.addShape('line', { x, y: y + 0.17, w, h: 0, line: { color: dark ? mix(T.d1, 'FFFFFF', 0.3) : mix(T.light, T.ink, 0.35), width: 0.75 } });
    s.addShape('rect', { x, y: y + 0.14, w: 0.9, h: 0.06, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
  } else if (T.st === 'bold') {
    s.addShape('rect', { x, y: y + 0.12, w: 1.3, h: 0.13, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
  } else {
    s.addShape('rect', { x, y: y + 0.14, w: 0.7, h: 0.06, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
  }
  return y + 0.45;
}

const cardFill = (T, dark) => (dark ? T.cardD : (T.paper || 'FFFFFF'));
let cardNo = 0; // cycles the neon / band colours card by card
function card(s, T, dark, x, y, w, h) {
  if (isP(T)) {
    const fill = { color: cardFill(T, dark) }, none = { type: 'none' }, acc = dark ? T.accD : T.accL;
    const i = cardNo++;
    if (T.st === 'p-dossier') { // flat dark panel with a signal-colour top rule
      s.addShape('rect', { x, y, w, h, fill, line: none });
      s.addShape('rect', { x, y, w, h: 0.04, fill: { color: acc }, line: none });
    } else if (T.st === 'p-editorial') { // flat tint block, no outline
      s.addShape('rect', { x, y, w, h, fill: { color: dark ? T.cardD : T.paper }, line: none });
    } else if (T.st === 'p-speed') { // dark panel, red bar on the left
      s.addShape('rect', { x, y, w, h, fill, line: none });
      s.addShape('rect', { x, y, w: 0.06, h, fill: { color: acc }, line: none });
    } else if (T.st === 'p-iconnav') { // neon outline, colour changes card by card
      s.addShape('roundRect', { x, y, w, h, rectRadius: 0.12, fill, line: { color: T.neon[i % T.neon.length], width: 1.75 } });
    } else if (T.st === 'p-brand') { // white card with a colour head band
      s.addShape('rect', { x, y, w, h, fill: { color: dark ? T.cardD : 'FFFFFF' }, line: dark ? none : { color: mix('FFFFFF', T.ink, 0.08), width: 0.75 }, shadow: dark ? undefined : shadow() });
      s.addShape('rect', { x, y, w, h: 0.12, fill: { color: T.band[i % T.band.length] }, line: none });
    } else { // blueprint: thin cyan frame with corner ticks
      s.addShape('rect', { x, y, w, h, fill, line: { color: acc, width: 0.75, transparency: 55 } });
      for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
        s.addShape('line', { x: cx - (cx > x ? 0.18 : 0), y: cy, w: 0.18, h: 0, line: { color: acc, width: 1.5 } });
        s.addShape('line', { x: cx, y: cy - (cy > y ? 0.18 : 0), w: 0, h: 0.18, line: { color: acc, width: 1.5 } });
      }
    }
    return;
  }
  if (T.st === 'editorial') { // no box fill: a hairline frame with an ink rule on top, like a printed page
    s.addShape('rect', { x, y, w, h, fill: { type: 'none' }, line: { color: dark ? mix(T.d1, 'FFFFFF', 0.3) : mix(T.light, T.ink, 0.3), width: 0.75 } });
    s.addShape('rect', { x, y, w, h: 0.06, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    return;
  }
  if (T.st === 'bold') { // thick outline + hard offset block, no blur
    const edge = dark ? 'FFFFFF' : T.ink;
    s.addShape('rect', { x: x + 0.1, y: y + 0.1, w, h, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    s.addShape('rect', { x, y, w, h, fill: { color: cardFill(T, dark) }, line: { color: edge, width: 2.25 } });
    return;
  }
  s.addShape('roundRect', { x, y, w, h, rectRadius: 0.14, fill: { color: cardFill(T, dark) }, line: dark ? { color: mix(T.cardD, 'FFFFFF', 0.12), width: 0.75 } : { type: 'none' }, shadow: dark ? undefined : shadow() });
}
/** Round badge, square for the bold design. */
const badgeShape = T => (T.st === 'bold' ? 'rect' : 'ellipse');
async function iconBadge(s, T, dark, name, x, y, d) {
  if (isP(T)) {
    const acc = dark ? T.accD : T.accL;
    if (T.st === 'p-iconnav') { // rounded square, neon icon, like the owner's icon bar
      const c = T.neon[(cardNo + 5) % T.neon.length];
      s.addShape('roundRect', { x, y, w: d, h: d, rectRadius: 0.12, fill: { color: T.d1 }, line: { color: c, width: 1.25 } });
      s.addImage({ data: await icon(name, c), x: x + d * 0.22, y: y + d * 0.22, w: d * 0.56, h: d * 0.56 });
    } else if (T.st === 'p-brand') {
      s.addShape('ellipse', { x, y, w: d, h: d, fill: { color: dark ? T.accD : T.soft }, line: { type: 'none' } });
      s.addImage({ data: await icon(name, dark ? T.d1 : T.accL), x: x + d * 0.25, y: y + d * 0.25, w: d * 0.5, h: d * 0.5 });
    } else if (T.st === 'p-speed') {
      s.addShape('rect', { x, y, w: d, h: d, fill: { color: acc }, line: { type: 'none' } });
      s.addImage({ data: await icon(name, T.d1), x: x + d * 0.24, y: y + d * 0.24, w: d * 0.52, h: d * 0.52 });
    } else { // dossier / editorial / blueprint: bare icon in the accent colour
      s.addImage({ data: await icon(name, acc), x: x + d * 0.1, y: y + d * 0.1, w: d * 0.65, h: d * 0.65 });
    }
    return;
  }
  if (T.st === 'editorial') { // just the icon, in a thin ring
    s.addShape('ellipse', { x, y, w: d, h: d, fill: { type: 'none' }, line: { color: dark ? T.accD : T.accL, width: 1.25 } });
    const p = d * 0.27;
    s.addImage({ data: await icon(name, dark ? T.accD : T.accL), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
    return;
  }
  s.addShape(badgeShape(T), { x, y, w: d, h: d, fill: { color: dark ? T.accD : (T.st === 'bold' ? T.accL : T.soft) }, line: T.st === 'bold' ? { color: dark ? 'FFFFFF' : T.ink, width: 2 } : { type: 'none' } });
  const p = d * 0.25;
  s.addImage({ data: await icon(name, T.st === 'bold' ? (dark ? T.d1 : 'FFFFFF') : (dark ? T.d1 : T.accL)), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p });
}

// ---------- layouts ------------------------------------------------------------------------------------------
const CITIES = ['Samarqand', 'Buxoro', 'Andijon', 'Namangan', 'Farg‘ona', 'Qarshi', 'Nukus', 'Urganch', 'Navoiy', 'Jizzax', 'Guliston', 'Termiz', 'Xiva'];
function cityOf(inst) {
  const t = String(inst || '').replace(/[’'`‘]/g, '').toLowerCase();
  for (const c of CITIES) if (t.includes(c.replace(/[’'`‘]/g, '').toLowerCase()) ) return c;
  return 'Toshkent';
}

async function cover(ctx, d) {
  const { T, plan } = ctx;
  const s = await newSlide(ctx, true, 3);
  const img = ctx.pictures[d.image];
  if (img) s.addImage({ data: await bakePicture(img, 1920, 1080, 'cover', T), x: 0, y: 0, w: W, h: H });
  else {
    for (const [r, o] of [[5.2, 0.5], [4, 0.35], [2.8, 0.22]]) s.addShape('ellipse', { x: 10.2 - r / 2, y: 3.6 - r / 2, w: r, h: r, fill: { type: 'none' }, line: { color: T.accD, width: 1.5, transparency: Math.round((1 - o) * 100) } });
  }
  const X = 0.9, TW = 7.7;
  const light = 'FFFFFF', soft = mix(T.d1, 'FFFFFF', 0.78);
  let y = 0.7;
  y = fitBlock(s, 'O‘ZBEKISTON RESPUBLIKASI OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI', X, y, TW, 0.6, 11, 9, { bold: true, color: T.accD, font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.12;
  if (plan.institution) y = fitBlock(s, String(plan.institution).toUpperCase(), X, y, TW, 0.7, 15, 11, { bold: true, color: light, font: T.body, fontFace: T.body }) + 0.12;
  if (plan.faculty) y = fitBlock(s, String(plan.faculty).toUpperCase(), X, y, TW, 0.6, 12, 10, { bold: true, color: soft, font: T.body, fontFace: T.body }) + 0.12;
  s.addShape('rect', { x: X, y, w: 0.9, h: 0.06, fill: { color: T.accD }, line: { type: 'none' } });
  y += 0.4;
  if (plan.subject) y = fitBlock(s, `«${String(plan.subject).toUpperCase()}» FANIDAN MUSTAQIL TA’LIM TAQDIMOTI`, X, y, TW, 0.6, 13, 10, { bold: true, color: soft, font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.3;
  const pl = pill(s, 'MAVZU', X, y, mix(T.d2, T.accD, 0.3), T.accD, T.body, 10);
  y += pl.h + 0.2;
  const subtitle = d.subtitle ? fitText(d.subtitle, TW, 0.9, 17, 13, { font: T.body }) : null;
  const titleMax = 5.55 - y - (subtitle ? subtitle.h + 0.25 : 0);
  y = fitBlock(s, plan.topic || plan.title || d.title, X, y, TW, Math.max(1.2, titleMax), 46, 26, { bold: true, color: light, fontFace: T.head, font: T.head }) + 0.22;
  if (subtitle) text(s, subtitle.text, { x: X, y, w: TW, h: subtitle.h + 0.02, pt: subtitle.pt, color: soft, fontFace: T.body });
  // author block, pinned to the bottom
  const info = [['BAJARDI', plan.author || ''], ['GURUH', plan.group || ''], ['QABUL QILDI', plan.teacher || (plan.no_personal ? '' : '____________')]].filter(r => r[1]);
  const colW = 2.45;
  info.forEach(([l, v], i) => {
    const x = X + i * (colW + 0.15);
    text(s, l, { x, y: 5.95, w: colW, h: 0.22, pt: 9.5, bold: true, color: T.accD, fontFace: T.body, charSpacing: 2 });
    const f = fitText(v, colW, 0.5, 15, 11, { bold: true, font: T.body });
    text(s, f.text, { x, y: 6.2, w: colW, h: f.h + 0.02, pt: f.pt, bold: true, color: light, fontFace: T.body });
  });
  text(s, `${cityOf(plan.institution)} — ${new Date().getFullYear()}`, { x: X, y: 6.92, w: 4, h: 0.28, pt: 12, color: soft, fontFace: T.body });
}

async function agenda(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = false;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, 'Taqdimot rejasi', d.title || 'Reja');
  const n = d.items.length, rows = Math.ceil(n / 2), gap = rows <= 3 ? 0.28 : 0.18, cw = (CW - 0.4) / 2;
  const ch = Math.min(rows <= 2 ? 1.9 : rows === 3 ? 1.5 : 1.15, (BOTTOM - y - gap * (rows - 1)) / rows);
  y += Math.max(0, (BOTTOM - y - (ch * rows + gap * (rows - 1))) * 0.35);
  for (let i = 0; i < n; i++) {
    const col = i < rows ? 0 : 1, row = col === 0 ? i : i - rows;
    const x = M + col * (cw + 0.4), cy = y + row * (ch + gap), it = d.items[i];
    card(s, T, dark, x, cy, cw, ch);
    s.addShape('rect', { x, y: cy + (rows <= 3 ? 0.18 : 0.12), w: 0.07, h: ch - (rows <= 3 ? 0.36 : 0.24), fill: { color: T.accL }, line: { type: 'none' } });
    text(s, String(i + 1).padStart(2, '0'), { x: x + 0.3, y: cy, w: 0.95, h: ch, pt: rows <= 3 ? 30 : 22, bold: true, color: T.accL, fontFace: T.head, valign: 'middle' });
    const tw = cw - 1.5;
    const tt = fitText(it.t, tw, ch * 0.5, rows <= 3 ? 19 : 16, 13, { bold: true, font: T.body });
    const dd = it.d ? fitText(it.d, tw, ch - 0.16 - tt.h - 0.06, rows <= 3 ? 15 : 13, 11, { font: T.body }) : { h: 0 };
    const top = cy + (ch - tt.h - (it.d ? dd.h + 0.06 : 0)) / 2;
    text(s, tt.text, { x: x + 1.3, y: top, w: tw, h: tt.h + 0.02, pt: tt.pt, bold: true, color: T.ink, fontFace: T.body });
    if (it.d) text(s, dd.text, { x: x + 1.3, y: top + tt.h + 0.06, w: tw, h: dd.h + 0.02, pt: dd.pt, color: T.muted, fontFace: T.body });
  }
  await chrome(ctx, s, dark);
}

const FALLBACK_ICONS = ['LuLightbulb', 'LuTarget', 'LuRocket', 'LuBookOpen'];

async function cards(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, d.kicker, d.title);
  if (d.lead) { y = fitBlock(s, d.lead, M, y - 0.1, CW, 0.8, 17, 14, { color: dark ? mix(T.d2, 'FFFFFF', 0.8) : T.muted, fontFace: T.body, font: T.body }) + 0.3; }
  const n = d.cards.length, gap = 0.3, pad = 0.35, cw = (CW - gap * (n - 1)) / n, tw = cw - 2 * pad;
  const avail = BOTTOM - y, badge = 0.9;
  // uniform font sizes across cards
  const fixed = pad + badge + 0.3 + 0.15 + pad;
  const tFit = d.cards.map(c => fitText(c.t, tw, 1.0, 21, 15, { bold: true, font: T.body }));
  const tPt = Math.min(...tFit.map(f => f.pt));
  const tH = Math.max(...d.cards.map(c => measure(c.t, tw, tPt, T.body, true).h));
  const dPt = Math.min(...d.cards.map(c => fitText(c.d, tw, avail - fixed - tH, 19, 13, { font: T.body }).pt));
  const dH = Math.max(...d.cards.map(c => fitText(c.d, tw, avail - fixed - tH, dPt, dPt, { font: T.body }).h));
  const chh = Math.min(avail, fixed + tH + dH + 0.1);
  const top = y + Math.max(0, (avail - chh) * 0.35);
  for (let i = 0; i < n; i++) {
    const c = d.cards[i], x = M + i * (cw + gap);
    card(s, T, dark, x, top, cw, chh);
    await iconBadge(s, T, dark, c.icon, x + pad, top + pad, badge);
    const ty = top + pad + badge + 0.3;
    text(s, fitText(c.t, tw, tH, tPt, tPt, { bold: true, font: T.body }).text, { x: x + pad, y: ty, w: tw, h: tH + 0.02, pt: tPt, bold: true, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
    const dd = fitText(c.d, tw, avail - fixed - tH, dPt, dPt, { font: T.body });
    text(s, dd.text, { x: x + pad, y: ty + tH + 0.15, w: tw, h: dd.h + 0.02, pt: dPt, color: dark ? mix(T.d2, 'FFFFFF', 0.82) : mix(T.ink, 'FFFFFF', 0.25), fontFace: T.body });
  }
  await chrome(ctx, s, dark);
}

async function splitImage(ctx, d) {
  const { T } = ctx;
  const img = ctx.pictures[d.image];
  if (!img) return cards(ctx, { layout: 'cards', kicker: d.kicker, title: d.title, lead: '', cards: d.points.slice(0, 4).map((p, i) => ({ icon: FALLBACK_ICONS[i % 4], t: p.t, d: p.d })) });
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  const left = ctx.side++ % 2 === 0; // picture side alternates
  const px = left ? 0 : W / 2, tx = left ? W / 2 + 0.7 : M, tw = W / 2 - 0.7 - 0.6;
  if (T.st === 'klassik' || isP(T)) { // premium: half-bleed photo too
    s.addImage({ data: await bakePicture(img, 1000, 1125, 'plain', T), x: px, y: 0, w: W / 2, h: H });
    s.addShape('rect', { x: left ? W / 2 : W / 2 - 0.08, y: 0, w: 0.08, h: H, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
  } else { // editorial / bold: the picture is a framed print inside the page, not a half-bleed
    const fx = left ? 0.75 : W / 2 + 0.35, fy = T.st === 'bold' ? 0.95 : 0.8, fw = W / 2 - 1.1, fh = H - fy - 0.95;
    if (T.st === 'bold') s.addShape('rect', { x: fx + 0.14, y: fy + 0.14, w: fw, h: fh, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    s.addImage({ data: await bakePicture(img, 1000, Math.round(1000 * fh / fw), 'none', T), x: fx, y: fy, w: fw, h: fh });
    s.addShape('rect', { x: fx, y: fy, w: fw, h: fh, fill: { type: 'none' }, line: { color: T.st === 'bold' ? (dark ? 'FFFFFF' : T.ink) : (dark ? 'FFFFFF' : T.ink), width: T.st === 'bold' ? 3 : 0.75 } });
  }
  let y = header(ctx, s, dark, d.kicker, d.title, tx, tw, 0.6);
  const n = d.points.length, avail = BOTTOM - y, gap = 0.2;
  const per = (avail - gap * (n - 1)) / n;
  const tPt = Math.min(...d.points.map(p => fitText(p.t, tw - 0.8, per * 0.45, 18, 14, { bold: true, font: T.body }).pt));
  for (let i = 0; i < n; i++) {
    const p = d.points[i], tt = fitText(p.t, tw - 0.8, per * 0.5, tPt, tPt, { bold: true, font: T.body });
    const dd = fitText(p.d, tw - 0.8, per - tt.h - 0.1, 15, 12, { font: T.body });
    const used = tt.h + 0.08 + dd.h, cy = y + i * (per + gap) + Math.max(0, (per - used) / 2);
    s.addShape(badgeShape(T), { x: tx, y: cy, w: 0.5, h: 0.5, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    text(s, String(i + 1), { x: tx, y: cy, w: 0.5, h: 0.5, pt: 16, bold: true, color: dark ? T.d1 : 'FFFFFF', fontFace: T.head, align: 'center', valign: 'middle' });
    text(s, tt.text, { x: tx + 0.8, y: cy, w: tw - 0.8, h: tt.h + 0.02, pt: tt.pt, bold: true, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
    text(s, dd.text, { x: tx + 0.8, y: cy + tt.h + 0.08, w: tw - 0.8, h: dd.h + 0.02, pt: dd.pt, color: dark ? mix(T.d2, 'FFFFFF', 0.8) : T.muted, fontFace: T.body });
  }
  // footer/number only on the text half
  const { plan } = ctx;
  s.addShape('line', { x: tx, y: FOOT_Y - 0.12, w: tw, h: 0, line: { color: dark ? mix(T.d2, 'FFFFFF', 0.14) : mix(T.light, T.ink, 0.12), width: 0.75 } });
  const foot = fitLine(`${plan.subject || ''} · ${plan.topic || plan.title || ''}`.replace(/^ · /, ''), tw - 0.8, 10, 8, { font: T.body });
  text(s, foot.text, { x: tx, y: FOOT_Y, w: tw - 0.8, h: 0.26, pt: foot.pt, color: dark ? mix(T.d2, 'FFFFFF', 0.55) : T.muted, fontFace: T.body });
  text(s, String(ctx.n).padStart(2, '0'), { x: tx + tw - 0.8, y: FOOT_Y - 0.02, w: 0.8, h: 0.28, pt: 12, bold: true, color: dark ? T.accD : T.accL, fontFace: T.head, align: 'right' });
}

async function stats(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, d.kicker, d.title);
  const n = d.stats.length, gap = 0.3, pad = 0.35, cw = (CW - gap * (n - 1)) / n, tw = cw - 2 * pad;
  const noteH = d.note ? 0.95 : 0;
  const avail = BOTTOM - y - (d.note ? noteH + 0.3 : 0);
  const vPt = Math.min(...d.stats.map(x => fitLine(x.value, tw, 54, 28, { bold: true, font: T.head }).pt));
  const lPt = Math.min(...d.stats.map(x => fitText(x.label, tw, 1.1, 17, 13, { bold: true, font: T.body }).pt));
  const lH = Math.max(...d.stats.map(x => fitText(x.label, tw, 1.1, lPt, lPt, { bold: true, font: T.body }).h));
  const vH = lineH(vPt) + 0.1;
  const chh = Math.min(avail, pad + vH + 0.3 + lH + 0.25 + 0.3 + pad);
  const top = y + Math.max(0, (avail - chh) * 0.3);
  for (let i = 0; i < n; i++) {
    const st = d.stats[i], x = M + i * (cw + gap);
    card(s, T, dark, x, top, cw, chh);
    s.addShape('rect', { x: x + pad, y: top + 0.22, w: 0.5, h: 0.06, fill: { color: i % 2 ? T.acc2 : (dark ? T.accD : T.accL) }, line: { type: 'none' } });
    text(s, st.value, { x: x + pad, y: top + pad + 0.1, w: tw, h: vH, pt: vPt, bold: true, color: i % 2 ? (dark ? T.acc2 : mix(T.acc2, T.ink, 0.25)) : (dark ? T.accD : T.accL), fontFace: T.head, valign: 'middle' });
    const ly = top + pad + 0.1 + vH + 0.25;
    text(s, fitText(st.label, tw, lH, lPt, lPt, { bold: true, font: T.body }).text, { x: x + pad, y: ly, w: tw, h: lH + 0.02, pt: lPt, bold: true, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
    if (st.source) text(s, fitLine(st.source, tw, 12, 10, { font: T.body }).text, { x: x + pad, y: top + chh - pad - 0.25, w: tw, h: 0.26, pt: 11, color: dark ? mix(T.d2, 'FFFFFF', 0.6) : T.muted, fontFace: T.body });
  }
  if (d.note) {
    const ny = BOTTOM - noteH;
    s.addShape('roundRect', { x: M, y: ny, w: CW, h: noteH, rectRadius: 0.12, fill: { color: dark ? mix(T.d2, T.accD, 0.18) : T.soft }, line: { type: 'none' } });
    s.addShape('rect', { x: M, y: ny + 0.15, w: 0.08, h: noteH - 0.3, fill: { color: dark ? T.accD : T.accL }, line: { type: 'none' } });
    const f = fitText(d.note, CW - 0.9, noteH - 0.3, 17, 13, { font: T.body });
    text(s, f.text, { x: M + 0.4, y: ny, w: CW - 0.9, h: noteH, pt: f.pt, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body, valign: 'middle' });
  }
  await chrome(ctx, s, dark);
}

async function quoteImage(ctx, d) {
  const { T } = ctx;
  const s = await newSlide(ctx, true, 1);
  const img = ctx.pictures[d.image];
  if (img) s.addImage({ data: await bakePicture(img, 1920, 1080, 'full', T), x: 0, y: 0, w: W, h: H });
  const X = 1.3, QW = W - 2 * X;
  if (d.kicker) pill(s, d.kicker.toUpperCase(), X, 0.8, mix(T.d1, T.accD, 0.3), T.accD, T.body);
  const QF = isP(T) ? T.serif : T.head; // premium quotes in the owner's Sitka Banner italic
  text(s, '“', { x: X - 0.1, y: 1.35, w: 1.4, h: 1.5, pt: 110, bold: true, color: T.accD, fontFace: QF });
  const f = fitText(d.quote, QW, 3.0, isP(T) ? 40 : 36, 22, { font: QF, bold: false });
  const qy = 2.75;
  text(s, f.text, { x: X, y: qy, w: QW, h: f.h + 0.02, pt: f.pt, color: 'FFFFFF', fontFace: QF, italic: true });
  let y = qy + f.h + 0.4;
  s.addShape('rect', { x: X, y: y + 0.12, w: 0.6, h: 0.05, fill: { color: T.accD }, line: { type: 'none' } });
  if (d.source) text(s, fitLine(d.source, QW - 0.9, 17, 12, { bold: true, font: T.body }).text, { x: X + 0.85, y, w: QW - 0.9, h: 0.32, pt: 16, bold: true, color: mix(T.d1, 'FFFFFF', 0.85), fontFace: T.body });
  ctx.dark = true; // next content slide goes light
  await chrome(ctx, s, true);
}

async function steps(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, d.kicker, d.title);
  const n = d.steps.length, gap = 0.25, cw = (CW - gap * (n - 1)) / n, pad = 0.25, tw = cw - 2 * pad;
  const avail = BOTTOM - y, badge = 0.7;
  const lineY = y + badge / 2;
  s.addShape('line', { x: M + badge / 2, y: lineY, w: CW - badge, h: 0, line: { color: dark ? mix(T.d2, T.accD, 0.4) : mix(T.light, T.accL, 0.4), width: 2.5 } });
  const cardTop = y + badge + 0.3, cardH = BOTTOM - cardTop - 0.1;
  const tPt = Math.min(...d.steps.map(p => fitText(p.t, tw, 1.1, 19, 14, { bold: true, font: T.body }).pt));
  const tH = Math.max(...d.steps.map(p => measure(p.t, tw, tPt, T.body, true).h));
  const dPt = Math.min(...d.steps.map(p => fitText(p.d, tw, cardH - pad * 2 - tH - 0.15, 18, 12.5, { font: T.body }).pt));
  const dH = Math.max(...d.steps.map(p => fitText(p.d, tw, cardH - pad * 2 - tH - 0.15, dPt, dPt, { font: T.body }).h));
  const chh = Math.min(cardH, pad * 2 + tH + 0.15 + dH + 0.1);
  for (let i = 0; i < n; i++) {
    const p = d.steps[i], x = M + i * (cw + gap);
    s.addShape(badgeShape(T), { x: x + 0.02, y, w: badge, h: badge, fill: { color: dark ? T.accD : T.accL }, line: { color: dark ? T.d1 : T.light, width: 4 } });
    text(s, String(i + 1), { x: x + 0.02, y, w: badge, h: badge, pt: 22, bold: true, color: dark ? T.d1 : 'FFFFFF', fontFace: T.head, align: 'center', valign: 'middle' });
    card(s, T, dark, x, cardTop, cw, chh);
    text(s, fitText(p.t, tw, tH, tPt, tPt, { bold: true, font: T.body }).text, { x: x + pad, y: cardTop + pad, w: tw, h: tH + 0.02, pt: tPt, bold: true, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
    const dd = fitText(p.d, tw, dH, dPt, dPt, { font: T.body });
    text(s, dd.text, { x: x + pad, y: cardTop + pad + tH + 0.15, w: tw, h: dd.h + 0.02, pt: dPt, color: dark ? mix(T.d2, 'FFFFFF', 0.82) : mix(T.ink, 'FFFFFF', 0.25), fontFace: T.body });
  }
  await chrome(ctx, s, dark);
}

async function compare(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, d.kicker, d.title);
  const gap = 0.5, cw = (CW - gap) / 2, pad = 0.35, hh = 0.85, tw = cw - 2 * pad - 0.5;
  const avail = BOTTOM - y;
  const all = [...d.left.points, ...d.right.points];
  const maxN = Math.max(d.left.points.length, d.right.points.length);
  const per = (avail - hh - pad * 2) / maxN;
  const pPt = Math.min(...all.map(p => fitText(p, tw, per - 0.05, 20, 13, { font: T.body }).pt));
  const pH = all.map(p => fitText(p, tw, per - 0.05, pPt, pPt, { font: T.body }).h);
  const rowH = Math.min(Math.max(...pH) + 0.22, per); // never taller than the room, or the last row spills out of its card
  const chh = Math.min(avail, hh + pad * 2 + rowH * maxN - 0.1);
  y += Math.max(0, (avail - chh) * 0.3);
  const sides = [d.left, d.right];
  for (let c = 0; c < 2; c++) {
    const x = M + c * (cw + gap), side = sides[c], col = c === 0 ? (dark ? T.accD : T.accL) : T.acc2 === T.accD ? T.accL : (dark ? T.acc2 : mix(T.acc2, T.ink, 0.3));
    card(s, T, dark, x, y, cw, chh);
    const hfill = { color: c === 0 ? (dark ? T.accD : T.accL) : (dark ? T.acc2 : mix(T.acc2, T.ink, 0.28)) };
    s.addShape('roundRect', { x, y, w: cw, h: hh, rectRadius: 0.14, fill: hfill, line: { type: 'none' } });
    s.addShape('rect', { x, y: y + hh / 2, w: cw, h: hh / 2, fill: hfill, line: { type: 'none' } });
    const hf = fitLine(side.head, cw - 2 * pad, 22, 15, { bold: true, font: T.head });
    text(s, hf.text, { x: x + pad, y, w: cw - 2 * pad, h: hh, pt: hf.pt, bold: true, color: c === 0 ? (dark ? T.d1 : 'FFFFFF') : (dark ? T.d1 : 'FFFFFF'), fontFace: T.head, valign: 'middle' });
    for (let i = 0; i < side.points.length; i++) {
      const py = y + hh + pad + i * rowH;
      s.addShape(badgeShape(T), { x: x + pad, y: py + 0.06, w: 0.3, h: 0.3, fill: { color: col }, line: { type: 'none' } });
      s.addImage({ data: await icon('LuCheck', dark ? T.d1 : 'FFFFFF'), x: x + pad + 0.06, y: py + 0.12, w: 0.18, h: 0.18 });
      const f = fitText(side.points[i], tw, per - 0.05, pPt, pPt, { font: T.body });
      text(s, f.text, { x: x + pad + 0.5, y: py + 0.05, w: tw, h: f.h + 0.02, pt: f.pt, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
    }
  }
  // VS badge
  const vx = M + cw + gap / 2 - 0.35;
  s.addShape(badgeShape(T), { x: vx, y: y + hh / 2 - 0.35, w: 0.7, h: 0.7, fill: { color: dark ? T.d1 : T.ink }, line: { color: dark ? T.d1 : T.light, width: 3 } });
  text(s, 'VS', { x: vx, y: y + hh / 2 - 0.35, w: 0.7, h: 0.7, pt: 13, bold: true, color: 'FFFFFF', fontFace: T.head, align: 'center', valign: 'middle' });
  await chrome(ctx, s, dark);
}

async function table(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  let y = header(ctx, s, dark, d.kicker, d.title);
  const nc = d.columns.length, pad = 0.14;
  const wts = d.columns.map((c, i) => Math.max(10, c.length, ...d.rows.map(r => r[i].length)));
  const tot = wts.reduce((a, b) => a + b, 0);
  let colW = wts.map(v => Math.max(1.9, (v / tot) * CW));
  const sc = CW / colW.reduce((a, b) => a + b, 0);
  colW = colW.map(v => v * sc);
  const avail = BOTTOM - y;
  let pt = 17, rowHs;
  for (; pt >= 11; pt -= 0.5) {
    const hdr = Math.max(...d.columns.map((c, i) => measure(c, colW[i] - 2 * pad, pt, T.body, true).h)) + 0.34;
    const body = d.rows.map(r => Math.max(...r.map((c, i) => measure(c, colW[i] - 2 * pad, pt, T.body, false).h)) + 0.3);
    rowHs = [hdr, ...body.map(h => Math.max(h, 0.62))];
    if (rowHs.reduce((a, b) => a + b, 0) <= avail) break;
  }
  const sum = rowHs.reduce((a, b) => a + b, 0);
  if (sum < avail * 0.8) { const k = Math.min(1.35, (avail * 0.8) / sum); rowHs = rowHs.map(h => h * k); }
  const hFill = dark ? T.accD : T.accL, hText = dark ? T.d1 : 'FFFFFF';
  const total = rowHs.reduce((p, q) => p + q, 0);
  card(s, T, dark, M, y, CW, total);
  // header row: rounded top corners = rounded rect + square lower half
  s.addShape('roundRect', { x: M, y, w: CW, h: rowHs[0], rectRadius: 0.14, fill: { color: hFill }, line: { type: 'none' } });
  s.addShape('rect', { x: M, y: y + rowHs[0] / 2, w: CW, h: rowHs[0] / 2, fill: { color: hFill }, line: { type: 'none' } });
  let cy = y;
  for (let r = 0; r <= d.rows.length; r++) {
    const cells = r === 0 ? d.columns : d.rows[r - 1], rh = rowHs[r];
    if (r > 0) {
      const odd = r % 2 === 0;
      s.addShape('rect', { x: M, y: cy, w: CW, h: rh, fill: { color: dark ? (odd ? T.cardD : mix(T.cardD, T.d1, 0.35)) : (odd ? mix(cardFill(T, false), T.ink, 0.045) : cardFill(T, false)) }, line: { type: 'none' } });
      if (r === d.rows.length) s.addShape('rect', { x: M, y: cy + rh - 0.1, w: CW, h: 0.1, fill: { color: dark ? (odd ? T.cardD : mix(T.cardD, T.d1, 0.35)) : (odd ? mix(cardFill(T, false), T.ink, 0.045) : cardFill(T, false)) }, line: { type: 'none' } });
    }
    let cx = M;
    cells.forEach((c, i) => {
      const f = fitText(c, colW[i] - 2 * pad, rh - 0.1, pt, pt, { bold: r === 0 || i === 0, font: T.body });
      text(s, f.text, { x: cx + pad, y: cy, w: colW[i] - 2 * pad, h: rh, pt: f.pt, bold: r === 0 || i === 0, color: r === 0 ? hText : (dark ? 'FFFFFF' : T.ink), fontFace: T.body, valign: 'middle' });
      cx += colW[i];
    });
    cy += rh;
  }
  await chrome(ctx, s, dark);
}

/** Native, editable PowerPoint chart (bar / line / area) in a card, with one clear takeaway beside it. */
async function chart(ctx, d) {
  const { T } = ctx;
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  const y = header(ctx, s, dark, d.kicker, d.title);
  const avail = BOTTOM - y, gap = 0.35, chartW = CW * 0.64, sideW = CW - chartW - gap;
  const accent = dark ? T.accD : T.accL;
  const muted = dark ? mix(T.d2, 'FFFFFF', 0.7) : T.muted;
  card(s, T, dark, M, y, chartW, avail);
  const type = { bar: ctx.pres.charts.BAR, line: ctx.pres.charts.LINE, area: ctx.pres.charts.AREA }[d.type] || ctx.pres.charts.BAR;
  const unit = d.unit ? ` ${d.unit}` : '';
  const common = {
    x: M + 0.25, y: y + 0.3, w: chartW - 0.5, h: avail - 0.6,
    chartColors: [accent], showLegend: false, showTitle: false,
    catAxisLabelColor: muted, valAxisLabelColor: muted, catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, catAxisLabelFontFace: T.body, valAxisLabelFontFace: T.body,
    valGridLine: { color: dark ? mix(T.cardD, 'FFFFFF', 0.12) : mix(cardFill(T, false), T.ink, 0.1), size: 0.75 }, catGridLine: { style: 'none' },
    showValue: true, dataLabelColor: dark ? 'FFFFFF' : T.ink, dataLabelFontSize: 12, dataLabelFontFace: T.body, dataLabelFormatCode: '#,##0.##' + (d.unit === '%' ? '"%"' : ''),
  };
  const opts = d.type === 'bar' || !['line', 'area'].includes(d.type)
    ? Object.assign(common, { barDir: 'col', barGapWidthPct: 55 })
    : d.type === 'line' ? Object.assign(common, { lineSize: 3, lineDataSymbolSize: 9, dataLabelPosition: 't' }) : Object.assign(common, { chartColorsOpacity: 55 });
  s.addChart(type, [{ name: d.series || 'Qiymat', labels: d.labels, values: d.values }], opts);
  // takeaway column
  const sx = M + chartW + gap;
  s.addShape('rect', { x: sx, y: y + 0.1, w: 0.07, h: 0.9, fill: { color: accent }, line: { type: 'none' } });
  const big = fitLine(`${d.values[d.values.length - 1]}${unit}`.replace('.', ','), sideW - 0.3, 44, 24, { bold: true, font: T.head });
  text(s, big.text, { x: sx + 0.3, y: y + 0.05, w: sideW - 0.3, h: 0.7, pt: big.pt, bold: true, color: accent, fontFace: T.head, valign: 'middle' });
  const lab = fitText(`${d.labels[d.labels.length - 1]}${d.series ? ' · ' + d.series : ''}`, sideW - 0.3, 0.5, 14, 11, { font: T.body });
  text(s, lab.text, { x: sx + 0.3, y: y + 0.75, w: sideW - 0.3, h: lab.h + 0.02, pt: lab.pt, color: muted, fontFace: T.body });
  let ty = y + 1.45;
  if (d.insight) {
    const f = fitText(d.insight, sideW, BOTTOM - ty - (d.source ? 0.6 : 0.1), 20, 14, { font: T.body });
    text(s, f.text, { x: sx, y: ty, w: sideW, h: f.h + 0.02, pt: f.pt, color: dark ? 'FFFFFF' : T.ink, fontFace: T.body });
  }
  if (d.source) text(s, fitText('Manba: ' + d.source, sideW, 0.5, 11, 9, { font: T.body }).text, { x: sx, y: BOTTOM - 0.45, w: sideW, h: 0.45, pt: 10.5, italic: true, color: muted, fontFace: T.body, valign: 'bottom' });
  await chrome(ctx, s, dark);
}

async function closing(ctx, d) {
  const { T } = ctx;
  const s = await newSlide(ctx, true, 2);
  const img = ctx.pictures[d.image];
  if (img) s.addImage({ data: await bakePicture(img, 1920, 1080, 'full', T), x: 0, y: 0, w: W, h: H });
  const X = 1.0, TW = W - 2 * X;
  const tb = T.headBold !== false; // premium heads are already heavy (condensed / light by design)
  const f = fitText(d.title, TW, 2.4, isP(T) ? 72 : 54, 32, { bold: tb, font: T.head });
  const SF = isP(T) ? T.serif : T.body;
  const sub = d.subtitle ? fitText(d.subtitle, TW - 1, 1.1, isP(T) ? 24 : 20, 14, { font: SF }) : { h: 0 };
  const total = f.h + 0.5 + (d.subtitle ? sub.h + 0.1 : 0);
  let y = (H - total) / 2 - 0.1;
  text(s, f.text, { x: X, y, w: TW, h: f.h + 0.02, pt: f.pt, bold: tb, color: 'FFFFFF', fontFace: T.head, align: 'center' });
  y += f.h + 0.3;
  s.addShape('rect', { x: W / 2 - 0.5, y, w: 1, h: 0.06, fill: { color: T.accD }, line: { type: 'none' } });
  y += 0.3;
  if (d.subtitle) text(s, sub.text, { x: X + 0.5, y, w: TW - 1, h: sub.h + 0.02, pt: sub.pt, italic: isP(T), color: mix(T.d1, 'FFFFFF', 0.85), fontFace: SF, align: 'center' });
  const { plan } = ctx;
  const foot = fitLine(`${plan.subject || ''} · ${plan.topic || plan.title || ''}`.replace(/^ · /, ''), 9.5, 10, 8, { font: T.body });
  text(s, foot.text, { x: (W - 9.5) / 2, y: FOOT_Y, w: 9.5, h: 0.26, pt: foot.pt, color: mix(T.d1, 'FFFFFF', 0.6), fontFace: T.body, align: 'center' });
}

// ---------- editorial + bold: own cover / quote / closing ---------------------------------------------------------
const MINISTRY = 'O‘ZBEKISTON RESPUBLIKASI OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI';

function authorBlock(ctx, s, X, y, colW, labelColor, valueColor) {
  const { T, plan } = ctx;
  const info = [['BAJARDI', plan.author || ''], ['GURUH', plan.group || ''], ['QABUL QILDI', plan.teacher || (plan.no_personal ? '' : '____________')]].filter(r => r[1]);
  info.forEach(([l, v], i) => {
    const x = X + i * (colW + 0.15);
    text(s, l, { x, y, w: colW, h: 0.22, pt: 9.5, bold: true, color: labelColor, fontFace: T.body, charSpacing: 2 });
    const f = fitText(v, colW, 0.5, 15, 11, { bold: true, font: T.body });
    text(s, f.text, { x, y: y + 0.25, w: colW, h: f.h + 0.02, pt: f.pt, bold: true, color: valueColor, fontFace: T.body });
  });
}

async function framedPicture(ctx, s, img, x, y, w, h, dark, thick) {
  const { T } = ctx;
  if (thick) s.addShape('rect', { x: x + 0.16, y: y + 0.16, w, h, fill: { color: dark ? T.d1 : T.accL }, line: { type: 'none' } });
  s.addImage({ data: await bakePicture(img, 1000, Math.round(1000 * h / w), 'none', T), x, y, w, h });
  s.addShape('rect', { x, y, w, h, fill: { type: 'none' }, line: { color: dark ? T.d1 : T.ink, width: thick ? 3 : 0.75 } });
}

async function coverEditorial(ctx, d) {
  const { T, plan } = ctx;
  const s = await newSlide(ctx, false, 0);
  const img = ctx.pictures[d.image];
  const X = 0.9, TW = img ? 6.9 : 10.6;
  if (img) {
    s.addImage({ data: await bakePicture(img, 900, 1350, 'none', T), x: W - 4.5, y: 0, w: 4.5, h: H });
    s.addShape('rect', { x: W - 4.5 - 0.07, y: 0, w: 0.07, h: H, fill: { color: T.accL }, line: { type: 'none' } });
  }
  let y = 0.75;
  y = fitBlock(s, MINISTRY, X, y, TW, 0.5, 10, 8, { bold: true, color: T.accL, font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.1;
  if (plan.institution) y = fitBlock(s, String(plan.institution).toUpperCase(), X, y, TW, 0.7, 14, 11, { bold: true, color: T.ink, font: T.body, fontFace: T.body }) + 0.12;
  if (plan.faculty) y = fitBlock(s, String(plan.faculty).toUpperCase(), X, y, TW, 0.6, 11, 9, { bold: true, color: T.muted, font: T.body, fontFace: T.body }) + 0.12;
  s.addShape('line', { x: X, y, w: TW, h: 0, line: { color: T.ink, width: 1.25 } });
  y += 0.3;
  if (plan.subject) y = fitBlock(s, `«${String(plan.subject).toUpperCase()}» FANIDAN MUSTAQIL TA’LIM TAQDIMOTI`, X, y, TW, 0.6, 11, 9, { bold: true, color: T.muted, font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.5;
  const subtitle = d.subtitle ? fitText(d.subtitle, TW, 0.9, 18, 13, { font: T.body }) : null;
  const titleMax = 5.5 - y - (subtitle ? subtitle.h + 0.3 : 0);
  y = fitBlock(s, plan.topic || plan.title || d.title, X, y, TW, Math.max(1.2, titleMax), 50, 28, { bold: false, color: T.ink, fontFace: T.head, font: T.head }) + 0.25;
  s.addShape('rect', { x: X, y, w: 0.9, h: 0.06, fill: { color: T.accL }, line: { type: 'none' } });
  y += 0.3;
  if (subtitle) text(s, subtitle.text, { x: X, y, w: TW, h: subtitle.h + 0.02, pt: subtitle.pt, italic: true, color: T.muted, fontFace: T.body });
  s.addShape('line', { x: X, y: 5.85, w: TW, h: 0, line: { color: mix(T.light, T.ink, 0.35), width: 0.75 } });
  authorBlock(ctx, s, X, 6.0, (TW - 0.3) / 3, T.accL, T.ink);
  text(s, `${cityOf(plan.institution)} — ${new Date().getFullYear()}`, { x: X, y: 6.92, w: 4, h: 0.28, pt: 12, color: T.muted, fontFace: T.body });
}

async function coverBold(ctx, d) {
  const { T, plan } = ctx;
  const s = await newSlide(ctx, true, 0);
  const img = ctx.pictures[d.image];
  const X = 0.9, TW = img ? 7.2 : 10.2;
  if (img) await framedPicture(ctx, s, img, W - 4.75, 1.15, 3.9, 4.6, true, true);
  else {
    s.addShape('ellipse', { x: W - 4.6, y: 1.5, w: 3.6, h: 3.6, fill: { color: T.accD }, line: { type: 'none' } });
    s.addShape('ellipse', { x: W - 4.0, y: 2.1, w: 2.4, h: 2.4, fill: { type: 'none' }, line: { color: T.d1, width: 4 } });
  }
  let y = 0.75;
  y = fitBlock(s, MINISTRY, X, y, TW, 0.5, 10, 8, { bold: true, color: T.accD, font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.1;
  if (plan.institution) y = fitBlock(s, String(plan.institution).toUpperCase(), X, y, TW, 0.7, 14, 11, { bold: true, color: 'FFFFFF', font: T.body, fontFace: T.body }) + 0.15;
  if (plan.faculty) y = fitBlock(s, String(plan.faculty).toUpperCase(), X, y, TW, 0.6, 11, 9, { bold: true, color: mix(T.d1, 'FFFFFF', 0.85), font: T.body, fontFace: T.body }) + 0.15;
  if (plan.subject) y = fitBlock(s, `«${String(plan.subject).toUpperCase()}» FANIDAN MUSTAQIL TA’LIM TAQDIMOTI`, X, y, TW, 0.6, 11, 9, { bold: true, color: mix(T.d1, 'FFFFFF', 0.75), font: T.body, fontFace: T.body, charSpacing: 1 }) + 0.3;
  const pl = pill(s, 'MAVZU', X, y, T.accD, T.d1, T.body, 11, 'bold');
  y += pl.h + 0.25;
  const subtitle = d.subtitle ? fitText(d.subtitle, TW, 0.9, 17, 13, { font: T.body }) : null;
  const titleMax = 5.45 - y - (subtitle ? subtitle.h + 0.3 : 0);
  y = fitBlock(s, plan.topic || plan.title || d.title, X, y, TW, Math.max(1.2, titleMax), 50, 26, { bold: true, color: 'FFFFFF', fontFace: T.head, font: T.head }) + 0.15;
  s.addShape('rect', { x: X, y, w: 1.6, h: 0.14, fill: { color: T.accD }, line: { type: 'none' } });
  y += 0.4;
  if (subtitle) text(s, subtitle.text, { x: X, y, w: TW, h: subtitle.h + 0.02, pt: subtitle.pt, color: mix(T.d1, 'FFFFFF', 0.82), fontFace: T.body });
  authorBlock(ctx, s, X, 6.0, 2.45, T.accD, 'FFFFFF');
  text(s, `${cityOf(plan.institution)} — ${new Date().getFullYear()}`, { x: W - 4.75, y: 6.92, w: 3.9, h: 0.28, pt: 12, color: mix(T.d1, 'FFFFFF', 0.75), fontFace: T.body, align: 'right' });
}

/** A slide on one flat colour (the bold design's accent-coloured quote / closing slides). */
function colorSlide(ctx, color) {
  const s = ctx.pres.addSlide();
  ctx.n += 1;
  s.background = { color };
  return s;
}

async function quoteStyled(ctx, d) {
  const { T } = ctx;
  const bold = T.st === 'bold';
  const s = bold ? colorSlide(ctx, T.accD) : await newSlide(ctx, false, 1);
  const ink = bold ? T.d1 : T.ink, tag = bold ? T.d1 : T.accL;
  const img = ctx.pictures[d.image];
  const X = 0.9, QW = img ? 6.9 : W - 2 * X;
  if (d.kicker) pill(s, d.kicker.toUpperCase(), X, bold ? 0.8 : 0.7, bold ? T.d1 : T.accL, bold ? T.accD : T.accL, T.body, 10.5, bold ? 'bold' : 'editorial');
  text(s, '“', { x: X - 0.05, y: 1.1, w: 1.4, h: 1.5, pt: 110, bold: true, color: tag, fontFace: T.head });
  const f = fitText(d.quote, QW, 3.1, 34, 21, { font: T.head, bold });
  const qy = 2.55;
  text(s, f.text, { x: X, y: qy, w: QW, h: f.h + 0.02, pt: f.pt, color: ink, fontFace: T.head, bold, italic: !bold });
  const y = qy + f.h + 0.4;
  s.addShape('rect', { x: X, y: y + 0.12, w: 0.7, h: bold ? 0.12 : 0.05, fill: { color: tag }, line: { type: 'none' } });
  if (d.source) text(s, fitLine(d.source, QW - 1, 17, 12, { bold: true, font: T.body }).text, { x: X + 0.95, y, w: QW - 1, h: 0.32, pt: 16, bold: true, color: ink, fontFace: T.body });
  if (img) await framedPicture(ctx, s, img, W - 4.75, 0.9, 3.9, 5.3, bold, bold);
  ctx.dark = true; // next content slide goes light
  await chrome(ctx, s, bold);
}

async function closingStyled(ctx, d) {
  const { T, plan } = ctx;
  const bold = T.st === 'bold';
  const s = bold ? colorSlide(ctx, T.accD) : await newSlide(ctx, false, 0);
  const img = ctx.pictures[d.image];
  const ink = bold ? T.d1 : T.ink;
  if (bold) {
    const X = 0.9, TW = img ? 7.4 : W - 2 * X;
    const f = fitText(d.title, TW, 2.6, 56, 32, { bold: true, font: T.head });
    const sub = d.subtitle ? fitText(d.subtitle, TW, 1.4, 20, 14, { font: T.body }) : { h: 0 };
    let y = (H - (f.h + 0.55 + (d.subtitle ? sub.h : 0))) / 2;
    text(s, f.text, { x: X, y, w: TW, h: f.h + 0.02, pt: f.pt, bold: true, color: ink, fontFace: T.head });
    y += f.h + 0.25;
    s.addShape('rect', { x: X, y, w: 1.6, h: 0.14, fill: { color: ink }, line: { type: 'none' } });
    y += 0.4;
    if (d.subtitle) text(s, sub.text, { x: X, y, w: TW, h: sub.h + 0.02, pt: sub.pt, color: ink, fontFace: T.body });
    if (img) await framedPicture(ctx, s, img, W - 4.75, 1.3, 3.9, 4.6, true, true);
  } else {
    const bandH = img ? 2.9 : 0;
    if (img) {
      s.addImage({ data: await bakePicture(img, 1920, Math.round(1920 * bandH / W), 'none', T), x: 0, y: 0, w: W, h: bandH });
      s.addShape('rect', { x: 0, y: bandH, w: W, h: 0.07, fill: { color: T.accL }, line: { type: 'none' } });
    }
    const X = 1.2, TW = W - 2 * X, top = bandH + 0.5, room = FOOT_Y - 0.4 - top;
    const f = fitText(d.title, TW, Math.min(2.2, room - 0.9), 50, 30, { bold: false, font: T.head });
    const sub = d.subtitle ? fitText(d.subtitle, TW - 1, 1.0, 19, 13, { font: T.body }) : { h: 0 };
    const total = f.h + 0.4 + (d.subtitle ? sub.h : 0);
    let y = top + Math.max(0, (room - total) / 2);
    text(s, f.text, { x: X, y, w: TW, h: f.h + 0.02, pt: f.pt, color: ink, fontFace: T.head, align: 'center' });
    y += f.h + 0.25;
    s.addShape('line', { x: W / 2 - 0.9, y, w: 1.8, h: 0, line: { color: T.accL, width: 2 } });
    y += 0.25;
    if (d.subtitle) text(s, sub.text, { x: X + 0.5, y, w: TW - 1, h: sub.h + 0.02, pt: sub.pt, italic: true, color: T.muted, fontFace: T.body, align: 'center' });
  }
  const foot = fitLine(`${plan.subject || ''} · ${plan.topic || plan.title || ''}`.replace(/^ · /, ''), 9.5, 10, 8, { font: T.body });
  text(s, foot.text, { x: (W - 9.5) / 2, y: FOOT_Y, w: 9.5, h: 0.26, pt: foot.pt, color: bold ? T.d1 : T.muted, fontFace: T.body, align: 'center' });
}

// ---------- premium: own cover + giant-number slide; everything else is the shared measured layouts ----------------
async function coverPremium(ctx, d) {
  const { T, plan } = ctx;
  const light = T.st === 'p-brand';
  const s = await newSlide(ctx, !light, 0);
  const img = ctx.pictures[d.image];
  const L = lbl(T), none = { type: 'none' };
  const acc = light ? T.accL : T.accD, ink = light ? T.ink : 'FFFFFF', soft = light ? T.muted : mix(T.d1, 'FFFFFF', 0.72);
  let X = 0.9, TW = 7.6;
  if (img && light) { // brand: photo on the left half, colour edge, text on the white right half
    s.addImage({ data: await bakePicture(img, 1100, 1480, 'none', T), x: 0, y: 0, w: 5.6, h: H });
    s.addShape('rect', { x: 5.6, y: 0, w: 0.1, h: H, fill: { color: T.accL }, line: none });
    X = 6.3; TW = W - X - 0.7;
  } else if (img) s.addImage({ data: await bakePicture(img, 1920, 1080, 'cover', T), x: 0, y: 0, w: W, h: H });
  if (!light && T.st !== 'p-iconnav') { // giant faint outline word behind the title (the owner's "XAVF" / "TEMUR" cover)
    const word = (String(plan.topic || plan.title || '').split(/\s+/).map(w => w.replace(/[^\p{L}‘’'-]/gu, '')).sort((a, b) => b.length - a.length)[0] || '').toUpperCase();
    if (word.length >= 3) {
      const BF = 'Bahnschrift SemiBold Condensed', f = fitOne(word, W - 1.0, 230, 90, { font: 'Segoe UI', bold: true }); // caps run wide: measure as bold Segoe
      text(s, f.text, { x: 0.5, y: 0.45, w: W - 1.0, h: lineH(f.pt), pt: f.pt, color: T.d1, transparency: 100, wrap: false, fontFace: BF, outline: { size: 1.25, color: mix(T.d1, 'FFFFFF', 0.18) } });
    }
  }
  let y = 0.75;
  y = fitBlock(s, MINISTRY, X, y, TW, 0.5, 9.5, 8, { color: acc, font: L, fontFace: L, charSpacing: 1 }) + 0.1;
  if (plan.institution) y = fitBlock(s, String(plan.institution).toUpperCase(), X, y, TW, 0.7, 13, 10, { bold: true, color: ink, font: T.body, fontFace: T.body }) + 0.3;
  if (plan.subject) y = fitBlock(s, `«${String(plan.subject).toUpperCase()}» FANIDAN TAQDIMOT`, X, y, TW, 0.5, 10, 8, { color: soft, font: L, fontFace: L, charSpacing: 2 }) + 0.25;
  const subtitle = d.subtitle ? fitText(d.subtitle, TW, 1.0, 22, 15, { font: T.serif }) : null;
  const titleMax = 5.6 - y - (subtitle ? subtitle.h + 0.3 : 0);
  const title = String(plan.topic || plan.title || d.title);
  const caps = T.st === 'p-dossier';
  y = fitBlock(s, caps ? title.toUpperCase() : title, X, y, TW, Math.max(1.2, titleMax), /Condensed/.test(T.head) ? 72 : 56, 30, { bold: T.headBold !== false, color: ink, fontFace: T.head, font: T.head }) + 0.2;
  s.addShape('rect', { x: X, y, w: 1.0, h: 0.06, fill: { color: acc }, line: none });
  y += 0.3;
  if (subtitle) text(s, subtitle.text, { x: X, y, w: TW, h: subtitle.h + 0.02, pt: subtitle.pt, italic: true, color: light ? T.muted : soft, fontFace: T.serif });
  authorBlock(ctx, s, X, 6.0, Math.min(2.45, (TW - 0.3) / 3), acc, ink);
  text(s, `${cityOf(plan.institution)} — ${new Date().getFullYear()}`, { x: X, y: 6.92, w: 4, h: 0.28, pt: 11, color: soft, fontFace: L });
}

/** Giant numbers on the ground, no cards (the owner's "$25 000 000" / "34,7%" slides). */
async function statsPremium(ctx, d) {
  const { T } = ctx;
  if (T.st === 'p-iconnav' || T.st === 'p-brand') return stats(ctx, d); // these looks keep their cards
  const dark = ctx.dark = !ctx.dark;
  const s = await newSlide(ctx, dark);
  const y = header(ctx, s, dark, d.kicker, d.title);
  const n = d.stats.length, gap = 0.45, cw = (CW - gap * (n - 1)) / n;
  const noteH = d.note ? 0.95 : 0;
  const avail = BOTTOM - y - (d.note ? noteH + 0.25 : 0);
  const NF = T.num || T.head, NB = T.headBold !== false && !T.num;
  const hasSrc = d.stats.some(x => x.source);
  const lPt = Math.min(...d.stats.map(x => fitText(x.label, cw, 1.0, 17, 12, { bold: true, font: T.body }).pt));
  const lH = Math.max(...d.stats.map(x => fitText(x.label, cw, 1.0, lPt, lPt, { bold: true, font: T.body }).h));
  const room = avail - 0.35 - 0.2 - lH - (hasSrc ? 0.35 : 0); // height left for the number itself
  const vMax = Math.max(36, Math.min(n <= 2 ? 120 : n === 3 ? 96 : 76, Math.floor(room * 72 / 1.2)));
  const vPt = Math.min(...d.stats.map(x => fitOne(x.value, cw * 0.75, vMax, 30, { bold: NB, font: NF }).pt)); // heavy digits run wide
  const vH = lineH(vPt);
  const blockH = 0.35 + vH + 0.2 + lH + (hasSrc ? 0.35 : 0);
  const top = y + Math.max(0, (avail - blockH) * 0.35);
  const acc = dark ? T.accD : T.accL, ink = dark ? 'FFFFFF' : T.ink, muted = dark ? mix(T.d1, 'FFFFFF', 0.55) : T.muted;
  for (let i = 0; i < n; i++) {
    const st = d.stats[i], x = M + i * (cw + gap);
    s.addShape('line', { x, y: top, w: cw, h: 0, line: { color: dark ? mix(T.d1, 'FFFFFF', 0.2) : mix(T.light, T.ink, 0.2), width: 0.75 } });
    s.addShape('rect', { x, y: top - 0.02, w: 0.6, h: 0.05, fill: { color: acc }, line: { type: 'none' } });
    text(s, String(st.value), { x, y: top + 0.35, w: cw, h: vH, pt: vPt, bold: NB, color: i === 0 ? acc : ink, fontFace: NF, wrap: false });
    const ly = top + 0.35 + vH + 0.2;
    text(s, fitText(st.label, cw, lH, lPt, lPt, { bold: true, font: T.body }).text, { x, y: ly, w: cw, h: lH + 0.02, pt: lPt, bold: true, color: ink, fontFace: T.body });
    if (st.source) text(s, fitLine(String(st.source).toUpperCase(), cw, 9, 7.5, { font: lbl(T) }).text, { x, y: ly + lH + 0.12, w: cw, h: 0.24, pt: 9, color: muted, fontFace: lbl(T) });
  }
  if (d.note) { // the key sentence in the serif italic voice
    const f = fitText(d.note, CW, noteH, 24, 14, { font: T.serif });
    text(s, f.text, { x: M, y: BOTTOM - noteH, w: CW, h: noteH, pt: f.pt, italic: true, color: ink, fontFace: T.serif, valign: 'bottom' });
  }
  await chrome(ctx, s, dark);
}

const STYLE_OVERRIDES = {
  editorial: { cover: coverEditorial, quote_image: quoteStyled, closing: closingStyled },
  bold: { cover: coverBold, quote_image: quoteStyled, closing: closingStyled },
};
for (const st of PREMIUM_STYLES) STYLE_OVERRIDES[st] = { cover: coverPremium, stats: statsPremium };

const LAYOUT_FN = { cover, agenda, cards, split_image: splitImage, stats, quote_image: quoteImage, steps, compare, table, chart, closing };

/**
 * @param designs optional premium designs: designs[i] = the AI's grid design for slide i (see design-render.js);
 *   a slide without a valid design is drawn with its normal layout.
 * @returns {Promise<Buffer>} the .pptx bytes
 */
async function renderDeck(content, plan, pictures, jobId, designs = null) {
  const ctx = makeCtx(content, plan, pictures || {}, jobId);
  const fns = Object.assign({}, LAYOUT_FN, STYLE_OVERRIDES[ctx.T.st] || {});
  const { renderDesigned } = designs ? require('./design-render') : {};
  for (let i = 0; i < content.slides.length; i++) {
    const d = content.slides[i];
    if (designs && designs[i]) {
      const before = ctx.pres._slides.length, n0 = ctx.n;
      try { await renderDesigned(ctx, designs[i], d); continue; } catch (e) {
        console.warn(`[design] slide ${i + 1}: ${e.message} -> normal layout`);
        ctx.pres._slides.length = before; ctx.n = n0; // drop the half-drawn slide
      }
    }
    if (d.layout === 'quote_image' && !ctx.pictures[d.image]) { // no picture: quote on the theme background
      await fns.quote_image(ctx, d);
      continue;
    }
    await fns[d.layout](ctx, d);
  }
  return ctx.pres.write({ outputType: 'nodebuffer' });
}

// drawing kit for the premium design renderer (design-render.js), so designed slides share every measured primitive
const kit = { text, fitBlock, card, iconBadge, icon, bakePicture, newSlide, colorSlide, chrome, mix, lbl, isP, cardFill, shadow, authorBlock, cityOf, MINISTRY, W, H, M, CW, FOOT_Y, BOTTOM };

module.exports = { renderDeck, THEMES, pickTheme, PREMIUM_STYLES, PREMIUM_THEMES, kit };
