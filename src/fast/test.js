'use strict';
// src/fast/test.js — multiple-choice test bank: 2-3 parallel calls of ~20 questions, own docx with the answer key grid.

const D = require('./docx-common');
const { ask, orderBlock, langSpec, parseJson, salvageList, uz, field } = require('./llm');
const { getRefs } = require('./refs');

const FOCUS = ['asosiy tushunchalar, atamalar va ta’riflar', 'qonunchilik, tarix, institutlar va xalqaro tajriba', 'statistika, ko‘rsatkichlar, formulalar va tahlil', 'amaliy misollar va vaziyatli masalalar', 'muammolar, omillar va istiqbollar', 'taqqoslash, tasniflash va sabab-oqibat'];
const LETTERS = ['A', 'B', 'C', 'D'];

function countFromSize(plan) {
  const m = /(\d+)/.exec(String(plan.size || ''));
  return Math.max(10, Math.min(100, m ? +m[1] : 50));
}

function prompt(plan, attachText, n, part, parts) {
  return `You are an expert Uzbek university examiner. Write ${n} multiple-choice test questions as ONE strict JSON object. Output ONLY the JSON, compact on as few lines as possible.

${orderBlock(plan, attachText)}
${langSpec(plan)}

This is part ${part} of ${parts} of a larger test (other parts are written by someone else at the same time, so stay in your lane). FOCUS OF THIS PART: ${FOCUS[(part - 1) % FOCUS.length]}.

RULES: exactly 4 options per question, exactly one correct answer, the three wrong options plausible and of similar length; difficulty mixed (about 40% easy, 40% medium, 20% hard); every question tests a different fact; the stem is a clear complete question or sentence to complete (max 25 words); every option is SHORT (3-12 words, no explanations inside options); NEVER use options like "Barchasi to‘g‘ri", "A va B", "Hech biri"; no letters inside options; no question refers to another question.

JSON SHAPE: {"q":[{"s":"question stem","o":["option","option","option","option"],"k":0}]}   where "k" is the 0-based index of the correct option. Put the correct option at varied positions.`;
}

function parseQ(text) {
  let list = null;
  const j = parseJson(text);
  if (j && Array.isArray(j.q)) list = j.q; else list = salvageList(text, 'q');
  return list.map(x => ({ s: uz(x && x.s).replace(/\s+/g, ' ').trim(), o: (Array.isArray(x && x.o) ? x.o : []).map(o => uz(o).replace(/^\s*[A-Da-d][).]\s+/, '').trim()), k: Number.isInteger(x && x.k) ? x.k : -1 }))
    .filter(x => x.s.length > 10 && x.o.length === 4 && x.o.every(Boolean) && x.k >= 0 && x.k < 4 && new Set(x.o.map(o => o.toLowerCase())).size === 4);
}

async function build(plan, jobDir, attachText) {
  const t0 = Date.now();
  const count = countFromSize(plan);
  const parts = Math.min(8, Math.max(2, Math.ceil(count / 13)));
  const per = Math.ceil(count / parts) + 2;
  const run = (n, part, tag) => ask(prompt(plan, attachText, n, part, parts), {
    jobDir, tag, timeoutSec: 80, hedgeS: 45, maxLaunch: 3,
    accept: t => { const q = parseQ(t); if (q.length < 3) throw new Error('too few questions'); return { value: q, complete: q.length >= n * 0.85 }; },
  });
  const got = await Promise.all(Array.from({ length: parts }, (_, i) => run(per, i + 1, 'q' + (i + 1)).catch(e => { console.warn('[fast] test part', i + 1, 'failed:', e.message); return []; })));
  const seen = new Set();
  let qs = [];
  const take = list => { for (const q of list) { const key = q.s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 70); if (!seen.has(key)) { seen.add(key); qs.push(q); } } };
  got.forEach(take);
  if (qs.length < count * 0.9) { // top-up once
    console.warn('[fast] test: only', qs.length, 'questions, asking for more');
    take(await run(count - qs.length + 4, parts + 1, 'qtop').catch(() => []));
  }
  if (qs.length < count * 0.8) throw new Error('test: too few questions (' + qs.length + ')');
  qs = qs.slice(0, count);

  // balanced correct-letter positions: move the correct option to a pre-shuffled target slot
  const targets = qs.map((_, i) => i % 4);
  for (let i = targets.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [targets[i], targets[j]] = [targets[j], targets[i]]; }
  qs.forEach((q, i) => { const o = q.o.slice(), c = o[q.k]; o.splice(q.k, 1); o.splice(targets[i], 0, c); q.o = o; q.k = targets[i]; });

  const topic = uz(field(plan.topic || plan.title, 200));
  const titleText = /test\s*savollar/i.test(topic) ? topic.toUpperCase() : `${topic.toUpperCase()} FANIDAN TEST SAVOLLARI`;
  const ch = [];
  ch.push(D.P(titleText, { size: 28, bold: true, align: 'c', after: 80, line: 276 }));
  ch.push(D.P('Har bir savol bo‘yicha bitta to‘g‘ri javob variantini belgilang', { size: 24, italics: true, align: 'c', after: 240, line: 276 }));
  qs.forEach((q, i) => {
    ch.push(D.P(`${i + 1}. ${q.s}`, { size: 24, bold: true, align: 'j', line: 276, before: i ? 100 : 0, keepNext: true, keepLines: true }));
    q.o.forEach((o, j) => ch.push(D.P(`${LETTERS[j]}) ${o}`, { size: 24, align: 'l', left: 567, line: 276, keepNext: j < 3, keepLines: true })));
  });
  ch.push(D.P('JAVOBLAR KALITI', { size: 28, bold: true, align: 'c', pageBreakBefore: true, after: 240, line: 276 }));
  const cols = 5, rows = Math.ceil(qs.length / cols), W = 11906 - D.cm(3) - D.cm(1.5), w0 = Math.floor(W / cols);
  const widths = Array.from({ length: cols }, (_, i) => (i === cols - 1 ? W - w0 * (cols - 1) : w0));
  const trs = Array.from({ length: rows }, (_, r) => D.R(widths.map((w, c) => {
    const i = r * cols + c, q = qs[i];
    return D.C(D.P(q ? `${i + 1} — ${LETTERS[q.k]}` : '', { size: 24, bold: false, align: 'c' }), { w, fill: r % 2 ? 'F3F6F9' : undefined, margins: { top: 90, bottom: 90, left: 80, right: 80 } });
  })));
  ch.push(D.T(trs, widths, { border: { style: D.BorderStyle.SINGLE, size: 4, color: '7F8C99' } }));

  const refs = await getRefs(plan, jobDir, attachText, 5);
  ch.push(D.P('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { size: 26, bold: true, align: 'l', line: 276, before: 320, after: 100, keepNext: true }));
  refs.slice(0, 5).forEach((r, i) => ch.push(D.P(`${i + 1}. ${r}`, { size: 24, align: 'j', line: 260, left: 425, hanging: 425, after: 50 })));

  const doc = D.makeDoc(ch, { size: 24, line: 276, title: topic });
  console.log(`[fast] test: ${qs.length} questions in ${Math.round((Date.now() - t0) / 1000)}s`);
  return { buf: await D.toBuffer(doc), stats: { questions: qs.length } };
}

module.exports = { build, parseQ, countFromSize };
