'use strict';
// src/premium/direct.js — ONE art-director + writer call (gemini-3.8-flash-high): world, palette, 12-16 slides, picture prompts, speaker notes.

const fs = require('node:fs');
const path = require('node:path');
const { runAgy } = require('../ai');
const { clean, orderBlock, LANG, salvageList, parseJson, uz } = require('../fast/llm');
const { clamp, ICONS, sizeToCount } = require('../fast/content');

const MODEL = 'gemini-3.8-flash-high';
const NOTOOLS = '\n\nReply directly in this message. Do not use any tools, commands or files.';
const LAYOUTS = ['cover', 'agenda', 'hero_number', 'statement', 'chart', 'image_split', 'cards', 'timeline', 'compare', 'quote', 'stats_grid', 'closing'];
// worlds that are not built yet map onto the two that are: [world, palette variant]
const WORLD_MAP = { dossier: ['dossier', null], swiss: ['swiss', null], aurora: ['aurora', null], blueprint: ['blueprint', null], atlas: ['atlas', null], heritage: ['atlas', null], editorial: ['swiss', 1], organic: ['swiss', 2] };

/** Same hedged call as ask() in src/fast/llm.js, but with a model choice (ask() is fixed to flash-medium). */
function askModel(prompt, { jobDir, tag, accept, timeoutSec, hedgeS, maxLaunch = 2 }) {
  return new Promise((resolve, reject) => {
    let launched = 0, active = 0, done = false, best = null, timer = null;
    const errs = [];
    const finish = (ok, v) => { if (done) return; done = true; clearTimeout(timer); ok ? resolve(v) : reject(v); };
    const launch = () => {
      if (done || launched >= maxLaunch) return false;
      const id = launched++; active++;
      runAgy({ model: MODEL, prompt: prompt + NOTOOLS, cwd: jobDir, timeoutSec, family: 'gemini' })
        .then(r => {
          try { fs.writeFileSync(path.join(jobDir, `raw-${tag}-${id}.txt`), r.text); } catch { /* debug only */ }
          if (!r.ok) throw new Error(String(r.text).slice(0, 160));
          const res = accept(clean(r.text));
          if (res.complete) finish(true, res.value); else { best = best || res.value; throw new Error(tag + ': incomplete answer'); }
        })
        .catch(e => { errs.push(e.message); })
        .finally(() => {
          active--;
          if (done || active > 0) return;
          if (!launch()) { if (best) finish(true, best); else finish(false, new Error(`${tag}: ${errs.join(' | ')}`)); }
        });
      return true;
    };
    const arm = () => { timer = setTimeout(() => { if (!done && launch()) arm(); }, hedgeS * 1000); };
    arm();
    launch();
  });
}

function buildPrompt(plan, count, attachText) {
  const year = new Date().getFullYear();
  return `You are the art director AND the writer of a premium university presentation (cinematic, one strong art direction, giant numbers, colour-graded photos). Output ONE strict JSON object, nothing else. Compact JSON on few lines, no indentation.

${orderBlock(plan, attachText)}
${LANG}

STEP 1 - choose the ART-DIRECTION WORLD by topic (field "world"): dossier = dark charcoal + signal colour, "classified file" look (AI, cyber, crime, risks, war/conflict, technology threats, security); swiss = clean light data look with native charts (economics, finance, statistics, management, marketing, business, demography); aurora = IT, AI, software, physics, space, future tech, startups (dark night sky, frosted glass, glowing light); blueprint = engineering, architecture, construction, systems, mathematics, chemistry, lab sciences (technical drawing sheet, grid, dimension lines); atlas = history, geography, regions, travel, tourism, culture, literature, languages, law, philosophy, pedagogy, religion studies (old survey map: parchment, compass, Roman numerals); organic = biology, medicine, ecology, agriculture. Also "motif_word": ONE Uzbek word, UPPERCASE, max 8 letters, that names the topic's core (e.g. XAVF, INFLYATSIYA is too long -> NARX, TA'LIM -> BILIM); it becomes giant outline lettering. "code": short header tag max 10 chars UPPERCASE like "SI-XAVF" or "IQT-2026". "palette_variant": 0, 1 or 2 (dossier/swiss: 0 = classic signal colour, 1 = warm, 2 = cool/green; aurora: 0 violet-cyan, 1 rose-amber, 2 emerald; blueprint: 0 cobalt blue, 1 graphite and lime, 2 monochrome paper; atlas: 0 parchment, 1 sea chart, 2 night atlas).

STEP 2 - "images": 6 to 8 pictures: {"id":"img1","kind":"real" ONLY (and only for pictures used by hero_number or image_split slides, NEVER for cover, statement, quote or closing pictures, which must be "concept") for a named, recognisable place, monument, building or landmark (e.g. Registan Samarkand, Tashkent TV Tower, Amir Temur square) or an iconic object a stock photo certainly shows (e.g. wheat field, container port), otherwise ALWAYS "concept" (people, ideas, technology, abstract scenes -> concept),"query":"2-4 English words for a stock-photo search","prompt":"English image prompt 25-45 words, cinematic photo-realistic, dramatic light, strong simple composition, subject clearly separated from a darker background, no close-up faces, ends with: no text, no letters, no logos, no watermark"}.

STEP 3 - exactly ${count} slides in "slides" (JSON key order of the whole object: world, motif_word, code, palette_variant, images, slides). Slide 1 = cover, slide 2 = agenda, last = closing. Neighbouring slides NEVER share a layout. Use hero_number at least twice, chart at least once (twice for economic topics), and every other layout at least once when ${count} >= 14. EVERY content slide carries ONE idea; titles short and punchy (<= 40 chars); body text <= 35 words. At least 4 hero numbers in total (hero_number slides plus stats_grid values) must be REAL figures with source and year (laws, decrees, stat.uz, cbu.uz, World Bank, IMF, UN, WEF, OECD, peer-reviewed studies). Never invent a statistic: if unsure of the exact number choose another real fact. Every slide has "notes": 2-3 sentences of speaker notes in Uzbek (what to say aloud, <= 380 chars).
QUALITY RULES (the deck is judged on these):
- The cover title is the student's own title; do not rename the topic. Every slide must say something specific about THIS topic: no filler headings such as "X raqamlarda" or "Muhim ma'lumotlar".
- Every number must be a real, checkable figure with its year and source; if you are not sure of a figure, use a qualitative statement instead. Never invent statistics, laws, dates or names. A growth/percent figure must follow from the numbers on the same slide (compute it).
- hero_number slides: "number" is ONE real figure, "label" says exactly what it measures (who/what/when), "statement" says what it means. At most 2 hero_number slides in the deck.
- Each slide has ONE idea. Short, concrete sentences; no repeated sentences between slides; Uzbek must be natural and grammatical.
- Image prompts: natural documentary photographs of the real subject (no 3D/CGI/neon look), each picture different (different scene, angle and subject).
Slide shapes (HARD length limits in characters; "image" is an id from "images" or omitted; each picture id may be used by at most 2 slides):
- cover: {"layout":"cover","kicker":<=24 e.g. "KIRISH","title_a":<=22 first part of the title,"title_b":<=16 last 1-2 words (accent colour),"subtitle":<=100 one memorable line,"image":"img1","notes":""}
- agenda: {"layout":"agenda","title":"Reja","lead":<=110,"items":[{"t":<=38,"d":<=58}] 4 to 6,"notes":""}
- hero_number: ALL value fields (number, number2.value, stats value, chart highlight.value) are ONLY a number with an optional short unit like "34,7%", "1,4 mln", "$25 mlrd", "+170", "210" (max 8 characters) - NEVER a decree code ("PQ-4996"), a year ("2020-yil"), a word or a phrase ("210 dan", "150 ta"): put decree codes, years and words in the label. {"layout":"hero_number","kicker":<=26,"number":<=8 chars ONLY a number with optional short unit like "34,7%" or "$25 mln" or "+170" (max 8 chars),"label":<=85 what the number means,"statement":<=115 one sharp sentence,"source":<=60 "Manba, year","image":"imgN","number2":{"value":<=8,"label":<=36} (optional second number),"notes":""}
- statement: {"layout":"statement","kicker":<=26,"title":<=60 big claim,"punch":<=16 (optional, e.g. "3 SONIYA"),"punch_label":<=64 (optional),"body":<=140,"word":<=8 giant background word (UPPERCASE),"image":"imgN","notes":""}
- chart: {"layout":"chart","kicker":<=26,"title":<=50,"chart_type":"bar"|"line"|"doughnut","series_name":<=24,"labels":[3 to 7 labels <=12 chars],"values":[same count, REAL numbers in the same unit],"unit":<=18,"highlight":{"value":<=8,"label":<=40},"takeaway":<=115,"source":<=60 "Manba, year","notes":""}   (doughnut: parts of a whole, 3-5 values; line: a trend over years)
- image_split: {"layout":"image_split","kicker":<=26,"title":<=46,"points":[{"t":<=26,"d":<=88}] 2 or 3,"image":"imgN","notes":""}
- cards: {"layout":"cards","kicker":<=26,"title":<=46,"cards":[{"icon":ICON,"t":<=24,"d":<=95}] 2 to 4,"notes":""}   ICON one of: ${ICONS.join(', ')}
- timeline: {"layout":"timeline","kicker":<=26,"title":<=46,"steps":[{"label":<=10 e.g. "1991" or "2020-yil","t":<=26,"d":<=78}] 3 to 6,"notes":""}
- compare: {"layout":"compare","kicker":<=26,"title":<=46,"left":{"head":<=22,"points":[<=68 each] 3},"right":{"head":<=22,"points":[<=68 each] 3},"notes":""}
- quote: {"layout":"quote","kicker":<=26,"quote":<=145 (a real sentence from a law/decree with number and date as source, or the deck's own key thesis with source "Xulosa"; NEVER invent a quote of a real person),"source":<=64,"image":"imgN" (optional),"notes":""}
- stats_grid: {"layout":"stats_grid","kicker":<=26,"title":<=46,"stats":[{"value":<=8 chars ONLY a number with short unit like "2,5 mlrd" or "87%", never decree codes or words,"label":<=46,"source":<=40 "Manba, year"}] 3 or 4,"notes":""}
- closing: {"layout":"closing","kicker":<=20,"statement":<=105 the key takeaway as one italic sentence,"big_word":<=10 UPPERCASE e.g. "RAHMAT","line":<=36 e.g. "Savollar uchun ochiqman","image":"imgN","notes":""}
Write the whole thing in Uzbek Latin (image prompts and queries in English). Year is ${year}. Output the JSON now.`;
}

// a hero value is a number with at most a short unit ("34,7%", "1,4 mln", "$25 mlrd", "+170"): never a decree code, a year or a phrase ("PQ-4996", "210 dan")
const BAD_CODE = /^(P[FQ]|VMQ|O['‘`ʼ]?RQ|Qaror|Farmon|Qonun)[\s\-_№#]/i;
const BAD_UNIT = /(^|\s)(dan|ga|da|ni|ning|son|sonli|qaror|farmon|qonun|yil|yilda|yillik|ta)(\s|$)/i;
function okValue(v, maxLen = 8) {
  v = String(v || '').trim();
  if (!v || v.length > maxLen) return false;
  if (!/\d/.test(v)) return false; // must contain a digit
  if (BAD_CODE.test(v)) return false; // no decree codes like "PQ-4996"
  if (BAD_UNIT.test(v)) return false; // no words or decree words
  return /^[+\-–−~≈$€£]?\s?\d[\d\s.,]*\s?[%A-Za-z‘’'.]{0,5}\+?$/.test(v);
}
const arr = (v, max) => (Array.isArray(v) ? v : []).slice(0, max);
const num = v => (typeof v === 'number' ? v : parseFloat(String(v).replace(/\s/g, '').replace(',', '.')));

/** "Koinot qismi" -> ["Koinot", "qismi"]: the last one or two words get the accent colour. */
function splitTitle(t) {
  const w = String(t || '').trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return [w.join(' '), ''];
  const k = w.length >= 5 ? 2 : 1;
  return [w.slice(0, -k).join(' '), w.slice(-k).join(' ')];
}

/** The number next to a chart must follow from the chart: keep the model's figure only when it matches the data, else compute it. */
function fixHighlight(hl, labels, values, unit) {
  const n = values.length, first = values[0], last = values[n - 1];
  if (n < 2 || !Number.isFinite(first) || !Number.isFinite(last)) return hl;
  const chg = first ? ((last - first) / Math.abs(first)) * 100 : null;
  const fmt = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (hl) {
    const v = parseFloat(String(hl.value).replace(/\s/g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
    const isPct = /%/.test(hl.value);
    const inData = values.some(x => Math.abs(x - v) <= Math.max(0.01 * Math.abs(x), 0.05));
    const isChg = chg != null && isPct && Math.abs(Math.abs(chg) - v) <= Math.max(3, 0.03 * Math.abs(chg));
    if (inData || isChg || /%/.test(String(unit)) && isPct) return hl; // consistent with the data
  }
  if (chg != null && Math.abs(chg) >= 10 && !/%/.test(String(unit))) {
    return { value: (chg > 0 ? '+' : '−') + fmt(Math.abs(chg)) + '%', label: clamp(`${labels[0]} → ${labels[n - 1]}`, 40) };
  }
  return { value: clamp(String(last).replace('.', ','), 8), label: clamp(String(labels[n - 1]), 40) };
}

/** Recursively run uz() on every string in an object or array. */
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

/** Validate and clamp (same idea as normalize() in src/fast/content.js). Throws when the deck is unusable. */
function normalize(raw, plan) {
  if (!raw || !Array.isArray(raw.slides) || raw.slides.length < 8) throw new Error('direct: too few slides');
  let world = String(raw.world || '').toLowerCase();
  if (!WORLD_MAP[world]) { const t = `${plan.subject} ${plan.topic}`; world = /econom|iqtisod|moliya|statist|menej|marketing/i.test(t) ? 'swiss' : /informat|dastur|intellekt|texnolog|kompyuter|fizika|kosmos|robot/i.test(t) ? 'aurora' : /muhandis|qurilish|arxitektur|kimyo|matematik|tizim|energet/i.test(t) ? 'blueprint' : /tarix|geograf|madaniy|adabiyot|til|huquq|falsaf|pedagog|turizm|din/i.test(t) ? 'atlas' : 'dossier'; }
  const [eff, forced] = WORLD_MAP[world];
  const pv = forced != null ? forced : Math.max(0, Math.min(2, parseInt(raw.palette_variant, 10) || 0));
  const images = arr(raw.images, 8).filter(i => i && i.prompt && String(i.prompt).length > 20)
    .map((i, k) => ({ id: String(i.id || 'img' + (k + 1)), kind: i.kind === 'real' ? 'real' : 'concept', query: String(i.query || '').slice(0, 60), prompt: String(i.prompt).slice(0, 600) }));
  const ids = new Set(images.map(i => i.id));
  const img = v => (ids.has(v) ? v : null);
  const out = [];
  for (const s of raw.slides) {
    if (!s || !LAYOUTS.includes(s.layout)) continue;
    const base = { layout: s.layout, kicker: clamp(s.kicker, 26).toUpperCase(), notes: clamp(s.notes, 380) };
    let o = null;
    switch (s.layout) {
      case 'cover': {
        const [ta, tb] = splitTitle(plan.title || plan.topic || `${s.title_a || ''} ${s.title_b || ''}`);
        o = { title_a: clamp(ta, 40), title_b: clamp(tb, 24), subtitle: clamp(s.subtitle, 100), image: img(s.image) };
        break;
      }
      case 'agenda': {
        const items = arr(s.items, 6).map(i => ({ t: clamp(i && i.t, 38), d: clamp(i && i.d, 58) })).filter(i => i.t);
        if (items.length >= 3) o = { title: clamp(s.title || 'Reja', 24), lead: clamp(s.lead, 110), items };
        break;
      }
      case 'hero_number': {
        const n2 = s.number2 && okValue(s.number2.value, 8) ? { value: clamp(s.number2.value, 8), label: clamp(s.number2.label, 36) } : null;
        const validNum = okValue(s.number, 8);
        if (!validNum && s.statement) { // not a real number: the sentence becomes a statement slide
          base.layout = 'statement';
          o = { title: clamp(s.statement, 100), punch: '', punch_label: '', body: clamp(s.label, 140), word: '', image: img(s.image) };
        } else if (validNum && s.statement) {
          o = { number: clamp(s.number, 8), label: clamp(s.label, 85), statement: clamp(s.statement, 115), source: clamp(s.source, 60), image: img(s.image), number2: n2 };
        }
        break;
      }
      case 'statement': if (s.title) o = { title: clamp(s.title, 100), punch: clamp(s.punch, 16), punch_label: clamp(s.punch_label, 64), body: clamp(s.body, 140), word: clamp(s.word, 8).toUpperCase(), image: img(s.image) }; break;
      case 'chart': {
        const labels = arr(s.labels, 7).map(l => clamp(l, 12)), values = arr(s.values, 7).map(num);
        const type = ['bar', 'line', 'doughnut'].includes(s.chart_type) ? s.chart_type : 'bar';
        if (labels.length >= 3 && labels.length === values.length && values.every(v => Number.isFinite(v)) && !(type === 'doughnut' && values.some(v => v < 0))) {
          o = { title: clamp(s.title, 50), chart_type: type, series_name: clamp(s.series_name || s.unit, 24), labels, values, unit: clamp(s.unit, 18),
            highlight: fixHighlight(s.highlight && okValue(s.highlight.value, 8) ? { value: clamp(s.highlight.value, 8), label: clamp(s.highlight.label, 40) } : null, labels, values, s.unit), takeaway: clamp(s.takeaway, 115), source: clamp(s.source, 60) };
        }
        break;
      }
      case 'image_split': {
        const points = arr(s.points, 3).map(p => ({ t: clamp(p && p.t, 26), d: clamp(p && p.d, 88) })).filter(p => p.t);
        if (points.length >= 2) o = { title: clamp(s.title, 46), points, image: img(s.image) };
        break;
      }
      case 'cards': {
        const cards = arr(s.cards, 4).map(c => ({ icon: ICONS.includes(c && c.icon) ? c.icon : 'LuLightbulb', t: clamp(c && c.t, 24), d: clamp(c && c.d, 95) })).filter(c => c.t);
        if (cards.length >= 2) o = { title: clamp(s.title, 46), cards };
        break;
      }
      case 'timeline': {
        const steps = arr(s.steps, 6).map(p => ({ label: clamp(p && p.label, 10), t: clamp(p && p.t, 26), d: clamp(p && p.d, 78) })).filter(p => p.t);
        if (steps.length >= 3) o = { title: clamp(s.title, 46), steps };
        break;
      }
      case 'compare': {
        const side = x => ({ head: clamp(x && x.head, 22), points: arr(x && x.points, 4).map(p => clamp(p, 68)).filter(Boolean) });
        const l = side(s.left), r = side(s.right);
        if (l.points.length >= 2 && r.points.length >= 2) o = { title: clamp(s.title, 46), left: l, right: r };
        break;
      }
      case 'quote': if (s.quote) o = { quote: clamp(s.quote, 145), source: clamp(s.source, 64), image: img(s.image) }; break;
      case 'stats_grid': {
        const stats = arr(s.stats, 4).map(x => ({ value: clamp(x && x.value, 8), label: clamp(x && x.label, 46), source: clamp(x && x.source, 40) })).filter(x => okValue(x.value, 8));
        if (stats.length >= 3) {
          o = { title: clamp(s.title, 46), stats };
        } else if (stats.length >= 1) {
          base.layout = 'hero_number';
          o = { number: stats[0].value, label: stats[0].label, statement: clamp(s.title, 115), source: stats[0].source, image: null, number2: stats[1] ? { value: stats[1].value, label: stats[1].label } : null };
        }
        break;
      }
      case 'closing': o = { statement: clamp(s.statement, 105), big_word: clamp(s.big_word || 'RAHMAT', 10).toUpperCase(), line: clamp(s.line || 'Savollar uchun ochiqman', 36), image: img(s.image) }; break;
    }
    if (o) out.push(Object.assign(base, o));
  }
  if (!out.length || out[0].layout !== 'cover') out.unshift({ layout: 'cover', kicker: 'KIRISH', notes: '', title_a: clamp(plan.topic || plan.title, 40), title_b: '', subtitle: '', image: images[0] ? images[0].id : null });
  if (out[out.length - 1].layout !== 'closing') out.push({ layout: 'closing', kicker: 'XULOSA', notes: '', statement: '', big_word: 'RAHMAT', line: 'Savollar uchun ochiqman', image: null });
  if (out.length < 8) throw new Error('direct: too few valid slides');
  // neighbours never share a layout: only drop a slide when it is a pure repeat of a non-frame layout
  const cleaned = out.filter((s, i) => !(i > 0 && s.layout === out[i - 1].layout && s.layout !== 'closing'));
  const words = uz(clamp(raw.motif_word || '', 8)).toUpperCase().replace(/[^\p{L}‘’' -]/gu, '') || 'TAQDIMOT';
  const code = String(raw.code || words).toUpperCase().replace(/[^A-Z0-9\- ]/g, '').slice(0, 10).trim() || 'DOSSIER';
  return { world: eff, world_requested: world, palette_variant: pv, motif_word: words, code, images, slides: deepUz(cleaned) };
}

/** Truncated answer: header fields + the complete slide objects that did arrive. */
function salvage(text) {
  const t = String(text || '');
  const slides = salvageList(t, 'slides');
  if (slides.length < 10) return null;
  const grab = k => { const m = new RegExp('"' + k + '"\\s*:\\s*"([^"]*)"').exec(t); return m ? m[1] : ''; };
  return { world: grab('world'), motif_word: grab('motif_word'), code: grab('code'), palette_variant: (/"palette_variant"\s*:\s*(\d)/.exec(t) || [])[1], images: salvageList(t, 'images'), slides };
}

/** @returns {Promise<object>} normalized art-direction + content */
async function direct(plan, jobDir, attachText = '') {
  const count = Math.max(12, Math.min(16, sizeToCount(plan.size)));
  const prompt = buildPrompt(plan, count, attachText);
  const accept = text => {
    const raw = parseJson(text);
    if (raw && Array.isArray(raw.slides)) { const v = normalize(raw, plan); return { value: v, complete: v.slides.length >= 10 }; }
    const part = salvage(text);
    if (part) return { value: normalize(part, plan), complete: false };
    throw new Error('direct: not JSON');
  };
  const d = await askModel(prompt, { jobDir, tag: 'direct', accept, timeoutSec: 240, hedgeS: 150 });
  fs.writeFileSync(path.join(jobDir, 'direct.json'), JSON.stringify(d, null, 1));
  return d;
}

/** A second model pass: fact check, consistent numbers, natural Uzbek. Returns the original deck when anything is off. */
async function review(d, plan, jobDir) {
  const prompt = `You are the fact-checker and Uzbek language editor of a university presentation. Below is the deck as JSON. Improve it and return the SAME JSON structure ({"slides":[...]}) and nothing else.
Fix: (1) wrong, doubtful or invented facts, numbers, laws, dates or sources: replace them with accurate, well-known facts or with a safe qualitative statement; (2) numbers that do not agree with each other on a slide or with its chart (growth %, totals, years); (3) awkward, ungrammatical or unnatural Uzbek (Latin script, o‘ g‘ with the proper mark); (4) generic filler text: make it specific to the topic "${plan.topic || plan.title}"; (5) repeated sentences across slides; (6) speaker notes must match their slide.
Return EXACTLY the same number of slides. Do NOT change: the order of slides, the "layout" values, the "image" ids, the field names, the cover title, or the character limits of any field. Keep every hero value as ONLY a number with a short unit.
DECK:
${JSON.stringify({ slides: d.slides })}`;
  const accept = text => {
    const raw = parseJson(text);
    if (!raw || !Array.isArray(raw.slides)) throw new Error('review: not JSON');
    const v = normalize({ world: d.world_requested, palette_variant: d.palette_variant, motif_word: d.motif_word, code: d.code, images: d.images, slides: raw.slides }, plan);
    if (v.slides.length !== d.slides.length) throw new Error('review: slide count changed');
    return { value: v, complete: true };
  };
  const v = await askModel(prompt, { jobDir, tag: 'review', accept, timeoutSec: 200, hedgeS: 120, maxLaunch: 2 });
  return Object.assign({}, d, { slides: v.slides });
}

module.exports = { direct, review, normalize, salvage, LAYOUTS, uz };
