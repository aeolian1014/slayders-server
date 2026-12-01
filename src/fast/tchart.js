'use strict';
// src/fast/tchart.js — T-chart: 2 parallel calls (two sections each), own 2-column docx table grouped by sections I-IV.

const D = require('./docx-common');
const { ask, orderBlock, langSpec, parseJson, salvageList, uz, field } = require('./llm');
const { getRefs } = require('./refs');

const PARTS = [
  [['I', 'material-technical base, infrastructure and resources'], ['II', 'human capital, personnel, education and skills']],
  [['III', 'finance, investment and market/economic mechanisms'], ['IV', 'management, legal framework and digitalisation']],
];

const prompt = (plan, attachText, part) => `You are an expert Uzbek analyst preparing a T-chart (T-chizma): problems/analysis on the left, proposals/solutions on the right. Write two sections of it as ONE strict JSON object. Output ONLY the JSON, compact.

${orderBlock(plan, attachText)}
${langSpec(plan)}

Write exactly these two sections (adapt each theme to the topic; the other sections are written by someone else at the same time):
${PARTS[part].map(([n, t]) => `- "${n}. <short section title in Uzbek, 3-7 words>" — theme: ${t}`).join('\n')}

Each section has exactly 3 rows. A row pairs one problem with its solution: "pl" = short bold label of the current situation/problem (2-6 words), "p" = analysis of it in 1-2 sentences (~30 words; specific, with a real fact where possible, and its negative effect); "sl" = short bold label of the solution mechanism (2-6 words), "s" = the concrete practical measure and expected result in 1-2 sentences (~30 words). The solution must answer the problem in the same row.
JSON SHAPE: {"s":[{"h":"${PARTS[part][0][0]}. Section title","r":[{"pl":"","p":"","sl":"","s":""}]}]}`;

function parse(text, part) {
  const j = parseJson(text);
  const list = Array.isArray(j) ? j : (j && Array.isArray(j.s) ? j.s : salvageList(text, 's'));
  const secs = list.map(x => ({
    h: uz(x && x.h).replace(/\s+/g, ' ').trim(),
    r: (x && Array.isArray(x.r) ? x.r : []).map(r => ({ pl: uz(r && r.pl).replace(/[:.]+$/, '').trim(), p: uz(r && r.p).trim(), sl: uz(r && r.sl).replace(/[:.]+$/, '').trim(), s: uz(r && r.s).trim() }))
      .filter(r => r.pl && r.p && r.sl && r.s),
  })).filter(x => x.h && x.r.length >= 1);
  if (!secs.length) throw new Error('t-chart: no sections');
  // keep the Roman numeral the part was asked to use
  secs.forEach((s, i) => { const n = PARTS[part][i] && PARTS[part][i][0]; if (n) s.h = n + '. ' + s.h.replace(/^[IVX]+[.)]\s*/, ''); });
  return { value: secs, complete: secs.length >= 2 && secs.every(s => s.r.length >= 2) };
}

async function build(plan, jobDir, attachText) {
  const t0 = Date.now();
  const parts = await Promise.all(PARTS.map((_, i) => ask(prompt(plan, attachText, i), { jobDir, tag: 't' + i, timeoutSec: 80, hedgeS: 45, maxLaunch: 3, accept: t => parse(t, i) })));
  const secs = parts.flat();

  const topic = uz(field(plan.topic || plan.title, 200));
  const W = 11906 - D.cm(2.5) - D.cm(1.5), half = Math.floor(W / 2), widths = [half, W - half];
  const gray = { style: D.BorderStyle.SINGLE, size: 4, color: '9AA5B1' };
  const hc = (t, w) => D.C(D.P(t, { size: 24, bold: true, color: 'FFFFFF', align: 'c' }), { w, fill: '2F4858', valign: 'center', margins: { top: 90, bottom: 90, left: 100, right: 100 } });
  const cell = (label, text, w, fill) => D.C(D.P(null, { size: 24, align: 'l', numbering: { reference: 'dot', level: 0 }, children: D.runs(`**${label}:** ${text}`, { size: 24 }) }), { w, fill, margins: { top: 80, bottom: 80, left: 100, right: 100 } });
  const rows = [D.R([hc('Mavjud holat va muammolar (Tahlil)', widths[0]), hc('Takliflar va innovatsion yechimlar', widths[1])], { header: true })];
  secs.forEach(s => {
    rows.push(D.R([D.C(D.P(s.h, { size: 24, bold: true, color: '1F2D3A', keepNext: true }), { w: W, span: 2, fill: 'D9E4EC', margins: { top: 80, bottom: 80, left: 100, right: 100 } })]));
    s.r.forEach((r, i) => rows.push(D.R([cell(r.pl, r.p, widths[0], i % 2 ? 'F7F9FB' : undefined), cell(r.sl, r.s, widths[1], i % 2 ? 'F7F9FB' : undefined)])));
  });
  const refs = await getRefs(plan, jobDir, attachText, 5);
  const ch = [
    D.P(`T-CHIZMA TAHLILI: ${topic.toUpperCase()}`, { size: 28, bold: true, align: 'c', after: 160, line: 276 }),
    D.P('Ushbu T-chizma mavjud holat va tizimli muammolarni har tomonlama tahlil qilib, ularni bartaraf etishga qaratilgan amaliy takliflar va yechimlarni taqqoslaydi.', { size: 24, align: 'j', first: 567, after: 200, line: 276 }),
    D.T(rows, widths, { border: gray, fixed: true }),
    D.P('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { size: 26, bold: true, align: 'l', line: 276, before: 320, after: 100, keepNext: true }),
    ...refs.slice(0, 5).map((r, i) => D.P(`${i + 1}. ${r}`, { size: 24, align: 'j', line: 260, left: 425, hanging: 425, after: 50 })),
  ];
  const doc = D.makeDoc(ch, { size: 24, line: 276, margins: { t: 2, b: 2, l: 2.5, r: 1.5 }, title: topic, numbering: [D.numCfg('dot', '•', 284, 284, D.LevelFormat.BULLET)] });
  console.log(`[fast] t_chizma: ${secs.length} sections, ${secs.reduce((n, s) => n + s.r.length, 0)} rows, ${Math.round((Date.now() - t0) / 1000)}s`);
  return { buf: await D.toBuffer(doc), stats: { sections: secs.length, rows: secs.reduce((n, s) => n + s.r.length, 0) } };
}

module.exports = { build, parse };
