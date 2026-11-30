'use strict';
// src/premium/index.js — premium presentation pipeline: thinking agent first, then template pipeline as fallback.

const fs = require('node:fs');
const path = require('node:path');
const pptxgen = require('pptxgenjs');
const { direct, review } = require('./direct');
const { grade } = require('./grade');
const { gradeMode, FONTS } = require('./layouts');
const { makePremiumPictures } = require('./pictures');
const { uz } = require('../fast/content');
const { makePremiumAgent } = require('./agent');

const HARD_S = 14 * 60;      // hard stop for the whole job
const PICTURE_S = 7 * 60;    // pictures get at most this long after the content is back
const AGENT_TIMEOUT_MS = 13 * 60 * 1000; // agent gets 13 min; if it times out we use its latest pptx or fall back
const { addMotion } = require('./motion');
const WORLDS = {
  dossier: () => require('./worlds/dossier'), swiss: () => require('./worlds/swiss'),
  aurora: () => require('./worlds/aurora'), blueprint: () => require('./worlds/blueprint'), atlas: () => require('./worlds/atlas'),
};

const safeName = t => String(t || 'Taqdimot').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'Taqdimot';

/** Grade every arrived picture to the world palette (parallel). @returns {Object<string,string>} id -> graded jpg */
async function gradeAll(raw, deck, world, pal, jobDir) {
  const dir = path.join(jobDir, 'graded');
  fs.mkdirSync(dir, { recursive: true });
  const out = {};
  await Promise.all(Object.keys(raw).map(async (id, i) => {
    try {
      out[id] = await grade(raw[id], path.join(dir, id + '.jpg'), {
        mode: gradeMode(i), pal: pal.grade, scan: !!world.scan, gain: pal.gain || 1, vignette: pal.vignette == null ? 0.55 : pal.vignette,
      });
    } catch (e) { console.warn('[premium] grade', id, e.message); }
  }));
  return out;
}

function deepUz(obj) {
  if (typeof obj === 'string') return uz(obj);
  if (Array.isArray(obj)) return obj.map(deepUz);
  if (obj && typeof obj === 'object') {
    const res = {};
    for (const [k, v] of Object.entries(obj)) res[k] = deepUz(v);
    return res;
  }
  return obj;
}

/** Deck object + graded pictures -> .pptx bytes. Every slide that throws is replaced by a plain statement slide. */
async function buildDeck(deck, pics, plan) {
  const world = WORLDS[deck.world]();
  const pal = world.palettes[deck.palette_variant] || world.palettes[0];
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: FONTS.cond.face, bodyFontFace: FONTS.light.face };
  const sanitizedPlan = Object.assign({}, plan, {
    title: uz(plan.title || ''),
    topic: uz(plan.topic || ''),
    subject: uz(plan.subject || ''),
    author: uz(plan.author || (plan.no_personal ? '' : 'Talaba')),
    group: uz(plan.group || ''),
    teacher: uz(plan.teacher || ''),
  });
  const sanitizedDeck = deepUz(deck);
  pres.title = sanitizedPlan.title || sanitizedPlan.topic || 'Taqdimot';
  pres.author = sanitizedPlan.author;
  const ctx = { pres, pal, deck: sanitizedDeck, pics, plan: sanitizedPlan, total: sanitizedDeck.slides.length, year: new Date().getFullYear(), art: {} };
  await world.prepare(ctx);
  for (let i = 0; i < sanitizedDeck.slides.length; i++) {
    const sp = sanitizedDeck.slides[i], n = i + 1, before = pres._slides.length;
    try { await world.renderSlide(ctx, sp, n); } catch (e) {
      console.warn(`[premium] slide ${n} (${sp.layout}) failed: ${e.message}`);
      pres._slides.length = before; // drop the half-built slide
      await world.renderSlide(ctx, { layout: 'statement', kicker: sp.kicker, title: sp.title || sp.quote || sp.statement || sp.title_a || '', body: '', notes: sp.notes, image: sp.image }, n);
    }
  }
  // premium only: slide transitions + build-in animations for slideshow mode (basic decks never get these)
  return addMotion(await pres.write({ outputType: 'nodebuffer' }), deck.world);
}

/** Scan a directory for the newest *.pptx, return its path or null. */
function findLatestPptx(dir) {
  let best = null, bestMtime = 0;
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.pptx')) continue;
      const full = path.join(dir, f);
      const mtime = fs.statSync(full).mtimeMs;
      if (mtime > bestMtime) { bestMtime = mtime; best = full; }
    }
  } catch { /* dir may not exist */ }
  return best;
}

// Owner 2026-10-31: premium uses the SAME engine as basic decks (AI writes content, our code measures and places
// everything, so nothing overlaps) with the premium looks learned from the owner's decks. The agent/world pipelines
// below are kept only as a fallback if the fast engine throws.
const PREMIUM_LOOKS = [ // subject words -> premium look; the first matching look not used recently wins
  ['p-blueprint', /fizika|muhandis|texnika|mexanik|kosmos|astronom|qurilish|arxitekt|energet|matemat|aviats|samolyot/],
  ['p-dossier', /informat|intellekt|texnolog|kiber|raqamli|dastur|huquq|qonun|jinoyat|xavf|harbiy|xavfsizlik/],
  ['p-speed', /avto|mashina|transport|sport|brend|moda|poyga|superkar/],
  ['p-iconnav', /menejment|boshqaruv|kadr|xodim|strategiya|jarayon|tizim|biznes|iqtisod|moliya|bank|marketing/],
  ['p-brand', /kompaniya|mahsulot|oziq|savdo|turizm|tibbiy|salomat|biolog|kimyo|farmats|kasallik/],
  ['p-editorial', /psixolog|san.at|dizayn|jamiyat|adabiyot|ta.lim|pedagog|tarix|madaniy|tabiat|ekolog|geograf|falsaf/],
];
const RECENT_LOOKS = path.join(__dirname, '..', '..', 'data', 'recent-premium-looks.json');
function pickPremiumLook(plan) {
  const { PREMIUM_STYLES } = require('../fast/render-pptx');
  if (process.env.PREMIUM_STYLE && PREMIUM_STYLES.includes(process.env.PREMIUM_STYLE)) return process.env.PREMIUM_STYLE;
  const text = [plan.subject, plan.topic, plan.title].filter(Boolean).join(' ').toLowerCase().replace(/[’'`‘ʻ]/g, '');
  let recent = []; try { recent = JSON.parse(fs.readFileSync(RECENT_LOOKS, 'utf8')); } catch { /* first run */ }
  const fits = PREMIUM_LOOKS.filter(([, re]) => re.test(text)).map(([st]) => st);
  const pool = fits.length ? fits : PREMIUM_STYLES;
  const look = pool.find(st => !recent.slice(0, 2).includes(st)) || pool.find(st => !recent.includes(st)) || pool[0];
  try { fs.writeFileSync(RECENT_LOOKS, JSON.stringify([look, ...recent.filter(s => s !== look)].slice(0, 4))); } catch { /* not critical */ }
  return look;
}

/** @returns {Promise<string>} absolute path of the .pptx */
async function makePremiumPresentation(plan, jobDir, jobId, attachText = '') {
  const t0 = Date.now(), sec = t => Math.round((Date.now() - t) / 1000);
  try {
    // content (AI) + pictures in parallel, then the AI designs every slide, then our engine draws the designs
    const { writeContent } = require('../fast/content');
    const { makePictures, writeImagePrompts } = require('../fast/pictures');
    const { renderDeck } = require('../fast/render-pptx');
    const { designDeck } = require('./designer');
    const hint = pickPremiumLook(plan);
    // premium: every picture AI-painted in the look's own cinematic style (stock photos looked random: signs, labs)
    const ART = {
      'p-dossier': 'dark cinematic photograph, near-black shadows, deep red accent light, red haze, high contrast',
      'p-blueprint': 'dark cinematic photograph, near-black shadows, cold cyan accent light, high contrast, technical mood',
      'p-speed': 'dark cinematic photograph, charcoal tones, hot red accent light, glossy reflections, dramatic',
      'p-iconnav': 'dark cinematic photograph, charcoal tones, soft cyan accent light, calm and modern',
      'p-editorial': 'cinematic editorial photograph, rich deep shadows, warm orange and violet light, film grain',
      'p-brand': 'bright premium advertising photograph, clean daylight, white and warm tones, crisp',
    };
    const listP = writeImagePrompts(plan, jobDir).catch(() => []).then(list => (list || []).slice(0, 4).map(i => ({
      ...i, kind: 'paint',
      prompt: i.prompt.replace(/natural documentary photograph[^.]*|ordinary daylight|candid|true-to-life colours/gi, '').replace(/,\s*,/g, ',') +
        `. Look: ${ART[hint] || ART['p-dossier']}, premium editorial advertising quality, shallow depth of field, no text, no letters, no logos, no watermark`,
    })));
    const picsP = listP.then(list => (list.length ? makePictures(list, jobDir, t0 + 600 * 1000) : {})).catch(() => ({}));
    const content = await writeContent(plan, jobDir, attachText);
    fs.writeFileSync(path.join(jobDir, 'content.json'), JSON.stringify(content, null, 1));
    const tc = sec(t0);
    const { look, designs } = await designDeck(plan, content, (await listP) || [], hint, jobDir);
    fs.writeFileSync(path.join(jobDir, 'design.json'), JSON.stringify({ look, designs }, null, 1));
    const td = sec(t0);
    const cutsP = require('./cutouts').prepareCutouts(designs, jobDir, t0 + 840 * 1000, look).catch(e => { console.warn('[cutout]', e.message); return {}; });
    const pictures = Object.assign({}, (await picsP) || {}, await cutsP);
    fs.writeFileSync(path.join(jobDir, 'design.json'), JSON.stringify({ look, designs }, null, 1)); // with the cut-out keys
    const buf = await renderDeck(content, Object.assign({}, plan, { _style: look }), pictures, jobId, designs);
    fs.mkdirSync(path.join(jobDir, 'out'), { recursive: true });
    const finalPath = path.join(jobDir, 'out', safeName(plan.title || plan.topic) + '_premium.pptx');
    fs.writeFileSync(finalPath, buf);
    console.log(`[premium] job ${jobId}: content ${tc}s, design ${td - tc}s, pictures ${Object.keys(pictures).length}, total ${sec(t0)}s, look=${look} → ${finalPath}`);
    return finalPath;
  } catch (e) {
    // never the old agent (owner rejected its layouts): the same engine with the premium look, no AI design
    console.warn(`[premium] job ${jobId}: designed deck failed (${e.message}), plain premium look instead`);
    const file = await require('../fast').makeFastPresentation(Object.assign({}, plan, { _style: pickPremiumLook(plan) }), jobDir, jobId, attachText);
    const finalPath = path.join(path.dirname(file), safeName(plan.title || plan.topic) + '_premium.pptx');
    fs.renameSync(file, finalPath);
    return finalPath;
  }
  const out = path.join(jobDir, 'out');
  fs.mkdirSync(out, { recursive: true });
  const hardStop = t0 + HARD_S * 1000;

  // ── Phase 0: Try the thinking agent first ──────────────────────────────────
  console.log(`[premium] job ${jobId}: phase=agent starting`);
  let agentPptx = null;
  try {
    agentPptx = await Promise.race([
      makePremiumAgent(plan, jobDir, jobId, attachText, t0 + AGENT_TIMEOUT_MS),
      // the agent stops itself at the deadline; this is only a safety net for a hung step
      new Promise((_, rej) => setTimeout(() => rej(new Error('agent timeout')), AGENT_TIMEOUT_MS + 90 * 1000)),
    ]);
  } catch (e) {
    console.warn(`[premium] job ${jobId}: agent phase ended: ${e.message}`);
    // If the agent timed out, use the best checked deck, else whatever it wrote.
    const best = path.join(out, 'best.pptx');
    agentPptx = fs.existsSync(best) ? best : findLatestPptx(out);
  }

  if (agentPptx && fs.existsSync(agentPptx) && fs.statSync(agentPptx).size > 5000) {
    // Agent produced a deck — rename it to the canonical name and return.
    const finalName = safeName(plan.title || plan.topic) + '_premium.pptx';
    const finalPath = path.join(out, finalName);
    if (agentPptx !== finalPath) fs.renameSync(agentPptx, finalPath);
    console.log(`[premium] job ${jobId}: agent succeeded in ${sec(t0)}s → ${finalPath}`);
    return finalPath;
  }

  // Check whether enough time remains for the old pipeline (need > 8 min).
  const usedMs = Date.now() - t0;
  if (usedMs > 8 * 60 * 1000) {
    // Too late for the old pipeline; return whatever the agent wrote (even if small) or throw.
    if (agentPptx && fs.existsSync(agentPptx)) {
      const finalName = safeName(plan.title || plan.topic) + '_premium.pptx';
      const finalPath = path.join(out, finalName);
      if (agentPptx !== finalPath) fs.renameSync(agentPptx, finalPath);
      console.warn(`[premium] job ${jobId}: agent timed out but returned a partial deck → ${finalPath}`);
      return finalPath;
    }
    throw new Error(`[premium] job ${jobId}: agent produced nothing and time is up (${sec(t0)}s)`);
  }

  // ── Phase 1 (fallback): old template pipeline ──────────────────────────────
  console.log(`[premium] job ${jobId}: agent produced nothing after ${sec(t0)}s — falling back to template pipeline`);

  let d = await direct(plan, jobDir, attachText);
  const tDirect = sec(t0);
  console.log(`[premium] job ${jobId}: direct ${tDirect}s world=${d.world}${d.world_requested !== d.world ? '(' + d.world_requested + ')' : ''} v${d.palette_variant} slides=${d.slides.length} images=${d.images.length}`);

  const tp = Date.now();
  const deadline = Math.min(tp + PICTURE_S * 1000, hardStop - 150 * 1000);
  const usage = {}; // image id -> layouts using it (stock photos are never allowed under full-bleed text)
  for (const sl of d.slides) if (sl.image) (usage[sl.image] = usage[sl.image] || new Set()).add(sl.layout);
  // the fact-check / Uzbek edit runs while the pictures are generated; it keeps image ids and layouts, so both can proceed together
  const editP = Promise.race([review(d, plan, jobDir), new Promise((_, rej) => setTimeout(() => rej(new Error('review timeout')), Math.max(1000, hardStop - Date.now() - 120 * 1000)))])
    .catch(e => { console.warn('[premium] review skipped:', e.message); return null; });
  const raw = await makePremiumPictures(d.images, usage, jobDir, deadline);
  const edited = await editP;
  if (edited) { d = edited; fs.writeFileSync(path.join(jobDir, 'direct-reviewed.json'), JSON.stringify(d, null, 1)); }
  const tPics = sec(tp);

  const tg = Date.now();
  const world = WORLDS[d.world](), pal = world.palettes[d.palette_variant] || world.palettes[0];
  const pics = await gradeAll(raw, d, world, pal, jobDir);
  const tGrade = sec(tg);

  const tr = Date.now();
  const buf = await buildDeck(d, pics, plan);
  const file = path.join(out, safeName(plan.title || plan.topic) + '_premium.pptx');
  fs.writeFileSync(file, buf);
  console.log(`[premium] job ${jobId}: direct ${tDirect}s, pictures ${tPics}s (${Object.keys(raw).length}/${d.images.length}), grade ${tGrade}s, render ${sec(tr)}s, total ${sec(t0)}s`);
  return file;
}

module.exports = { makePremiumPresentation, buildDeck, gradeAll };
