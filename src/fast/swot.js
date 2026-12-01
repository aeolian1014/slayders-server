'use strict';
// src/fast/swot.js — landscape SWOT: 4 quadrant calls in parallel, then one call for SO/WO/ST/WT + xulosa; own docx.

const { TextRun } = require('docx');
const D = require('./docx-common');
const { ask, orderBlock, langSpec, parseJson, salvageList, uz, field } = require('./llm');
const { getRefs } = require('./refs');

const Q = {
  S: { title: 'KUCHLI TOMONLAR (STRENGTHS)', sub: 'Ichki omillar', fill: '2E7D5B', tint: 'EAF5EF', what: 'internal STRENGTHS: real advantages, resources and achievements that already exist' },
  W: { title: 'KUCHSIZ TOMONLAR (WEAKNESSES)', sub: 'Ichki omillar', fill: 'B5532F', tint: 'FBEEE8', what: 'internal WEAKNESSES: real gaps, limitations and shortcomings that exist now' },
  O: { title: 'IMKONIYATLAR (OPPORTUNITIES)', sub: 'Tashqi omillar', fill: '2F6DA8', tint: 'EAF2FA', what: 'external OPPORTUNITIES: favourable trends, policies, markets and partnerships' },
  T: { title: 'XAVF-XATARLAR (THREATS)', sub: 'Tashqi omillar', fill: 'A8741A', tint: 'FBF4E2', what: 'external THREATS: risks, competition, regulatory and macro dangers' },
};
const STRAT = {
  SO: ['SO strategiyalari (Maxi-Maxi):', 'Kuchli tomonlardan foydalanib tashqi imkoniyatlarni maksimal darajada qo‘llash.'],
  WO: ['WO strategiyalari (Mini-Maxi):', 'Tashqi imkoniyatlar orqali ichki zaifliklarni bartaraf etish.'],
  ST: ['ST strategiyalari (Maxi-Mini):', 'Kuchli tomonlar yordamida tashqi tahdidlarni neytrallashtirish.'],
  WT: ['WT strategiyalari (Mini-Mini):', 'Zaif tomonlarni minimallashtirish va xavflardan himoyalanish.'],
};

const quadPrompt = (plan, attachText, k) => `You are an expert Uzbek strategic analyst. Write the ${Q[k].what} for a SWOT analysis of the topic below, as ONE strict JSON object. Output ONLY the JSON, compact.

${orderBlock(plan, attachText)}
${langSpec(plan)}

Exactly 4 points. Each point: "l" = a short bold label (2-6 words), "t" = the analysis of 1-2 sentences (about 30 words, specific, with a real fact where possible), "e" = a practical example of 1 sentence (real situation, organisation, programme or figure from Uzbekistan or the world; it will be shown after "Amaliy misol:", so do not repeat those words).${k === 'S' ? '\nAlso add "overview": 2-3 sentences explaining the scope of this SWOT analysis (what is analysed and from whose point of view).' : ''}
JSON SHAPE: {${k === 'S' ? '"overview":"...",' : ''}"${k}":[{"l":"label","t":"analysis","e":"example"}]}`;

function parseQuad(text, k) {
  const j = parseJson(text);
  const list = j && Array.isArray(j[k]) ? j[k] : salvageList(text, k);
  const pts = list.map(x => ({ l: uz(x && x.l).replace(/[:.]+$/, '').trim(), t: uz(x && x.t).trim(), e: uz(x && x.e).replace(/^Amaliy misol:?\s*/i, '').trim() })).filter(x => x.l && x.t);
  if (pts.length < 3) throw new Error('quadrant ' + k + ': too few points');
  return { value: { pts: pts.slice(0, 5), overview: j && j.overview ? uz(j.overview).trim() : '' }, complete: pts.length >= 4 };
}

const stratPrompt = (plan, attachText, labels) => `You are an expert Uzbek strategic analyst. Using the SWOT points below, write the strategic cross-matrix and the conclusion as ONE strict JSON object. Output ONLY the JSON, compact.

${orderBlock(plan, attachText)}
${langSpec(plan)}

SWOT POINTS (labels):
${Object.keys(Q).map(k => `${k}: ${labels[k].join('; ')}`).join('\n')}

Write: for each of SO, WO, ST, WT exactly 2 strategies: "l" = bold label (2-6 words), "t" = concrete action and expected result, 1-2 sentences (~30 words), naming which SWOT points it combines. Then "xulosa": a 70-90 word concluding paragraph, and "takliflar": a road map of 4 concrete implementation steps (each ~20 words, each starts with a verb in the 3rd person or a noun phrase, ordered in time).
JSON SHAPE: {"SO":[{"l":"","t":""}],"WO":[...],"ST":[...],"WT":[...],"xulosa":"...","takliflar":["..."]}`;

function parseStrat(text) {
  const j = parseJson(text);
  if (!j) throw new Error('strategies: not JSON');
  const v = { xulosa: uz(j.xulosa).trim(), takliflar: (j.takliflar || []).map(x => uz(x).trim()).filter(Boolean) };
  for (const k of Object.keys(STRAT)) {
    v[k] = (j[k] || []).map(x => ({ l: uz(x && x.l).replace(/[:.]+$/, '').trim(), t: uz(x && x.t).trim() })).filter(x => x.l && x.t);
    if (v[k].length < 1) throw new Error('strategies: ' + k + ' empty');
  }
  if (!v.xulosa) throw new Error('strategies: no xulosa');
  return { value: v, complete: v.takliflar.length >= 3 && Object.keys(STRAT).every(k => v[k].length >= 2) };
}

async function build(plan, jobDir, attachText) {
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  const got = {};
  await Promise.all(Object.keys(Q).map(async k => {
    got[k] = await ask(quadPrompt(plan, attachText, k), { jobDir, tag: 'q' + k, timeoutSec: 70, hedgeS: 40, maxLaunch: 3, accept: t => parseQuad(t, k) });
  }));
  const tQ = sec();
  const labels = Object.fromEntries(Object.keys(Q).map(k => [k, got[k].pts.map(p => p.l)]));
  const st = await ask(stratPrompt(plan, attachText, labels), { jobDir, tag: 'strat', timeoutSec: 70, hedgeS: 40, maxLaunch: 3, accept: parseStrat });

  const topic = uz(field(plan.topic || plan.title, 200));
  const W = 16838 - D.cm(2) - D.cm(1.5), half = Math.floor(W / 2), widths = [half, W - half];
  const sz = 24;
  const head = (k) => D.C([
    D.P(`${Q[k].title} — ${Q[k].sub}`, { size: sz, bold: true, color: 'FFFFFF', align: 'c', keepNext: true }),
  ], { w: half, fill: Q[k].fill, margins: { top: 80, bottom: 80, left: 120, right: 120 }, valign: 'center' });
  const body = (k) => D.C(got[k].pts.map(p => D.P(null, {
    size: sz, align: 'l', after: 100, numbering: { reference: 'dot', level: 0 }, keepLines: true,
    children: [...D.runs(`**${p.l}:** ${p.t}`, { size: sz }), ...(p.e ? [new TextRun({ break: 1, font: D.FONT, size: sz }), ...D.runs('**Amaliy misol:** ' + p.e, { size: sz, italics: true })] : [])],
  })), { w: half, fill: Q[k].tint, margins: { top: 100, bottom: 60, left: 120, right: 120 } });
  const row = (a, b) => [D.R([head(a), head(b)], { header: false }), D.R([body(a), body(b)], { cantSplit: false })];
  const matrix = D.T([...row('S', 'W'), ...row('O', 'T')], widths, { border: { style: D.BorderStyle.SINGLE, size: 6, color: 'FFFFFF' } });

  const sHead = (k) => D.C([D.P(STRAT[k][0], { size: sz, bold: true, color: 'FFFFFF', keepNext: true }), D.P(STRAT[k][1], { size: 22, italics: true, color: 'E6EBF0', keepNext: true })], { w: half, fill: '3B4A5A', margins: { top: 80, bottom: 80, left: 120, right: 120 } });
  const sBody = (k) => D.C(st[k].map(s => D.P(null, { size: sz, align: 'l', after: 80, numbering: { reference: 'dot', level: 0 }, keepLines: true, children: D.runs(`**${s.l}:** ${s.t}`, { size: sz }) })), { w: half, fill: 'F2F4F7', margins: { top: 100, bottom: 60, left: 120, right: 120 } });
  const strat = D.T([D.R([sHead('SO'), sHead('WO')]), D.R([sBody('SO'), sBody('WO')], { cantSplit: false }), D.R([sHead('ST'), sHead('WT')]), D.R([sBody('ST'), sBody('WT')], { cantSplit: false })], widths, { border: { style: D.BorderStyle.SINGLE, size: 6, color: 'FFFFFF' } });

  const h = (t, o = {}) => D.P(t, { size: 26, bold: true, color: '1F2D3A', before: 280, after: 120, keepNext: true, ...o });
  const ch = [
    D.P(`SWOT TAHLILI: ${topic.toUpperCase()}`, { size: 30, bold: true, align: 'c', after: 120 }),
    D.P(got.S.overview || `Ushbu SWOT tahlili «${topic}» mavzusidagi ichki va tashqi omillarni tizimli baholash hamda strategik qarorlar uchun asos yaratishga qaratilgan.`, { size: sz, align: 'j', first: 567, after: 200 }),
    matrix,
    h('STRATEGIK KROSS-MATRITSA (SO, WO, ST, WT)', { before: 360 }),
    strat,
    h('XULOSA VA AMALGA OSHIRISH BO‘YICHA TAKLIFLAR'),
    D.P(st.xulosa, { size: sz, align: 'j', first: 567, after: 120 }),
    ...st.takliflar.map(t => D.P(t, { size: sz, align: 'j', after: 60, numbering: { reference: 'num', level: 0 } })),
  ];
  const refs = await getRefs(plan, jobDir, attachText, 5);
  ch.push(h('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { before: 280 }));
  refs.slice(0, 5).forEach((r, i) => ch.push(D.P(`${i + 1}. ${r}`, { size: sz, align: 'j', after: 40, left: 425, hanging: 425 })));
  const doc = D.makeDoc(ch, { size: 24, landscape: true, margins: { t: 1.5, b: 1.5, l: 2, r: 1.5 }, title: topic, numbering: [D.numCfg('dot', '•', 425, 283, D.LevelFormat.BULLET), D.numCfg('num', '%1.', 567, 360)] });
  console.log(`[fast] swot: quadrants ${tQ}s, total ${sec()}s`);
  return { buf: await D.toBuffer(doc), stats: { points: Object.keys(Q).map(k => got[k].pts.length).join('/') } };
}

module.exports = { build, parseQuad, parseStrat };
