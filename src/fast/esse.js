'use strict';
// src/fast/esse.js — mini_esse (1 page, TNR 16) and asoslangan_esse (~1500 words, TNR 12, every sentence numbered by our code).

const D = require('./docx-common');
const { ask, orderBlock, LANG, parseMarked, parseBlocks, words, uz, field } = require('./llm');
const { getRefs } = require('./refs');

/** mini when the plan asks for about one page or less; asoslangan otherwise */
function isMini(plan) {
  if (/\bmini\b|mini-?esse/i.test(String(plan.size || '') + ' ' + String(plan.title || '') + ' ' + String(plan.style || ''))) return true;
  const sz = String(plan.size || '');
  const pg = /(\d+(?:[.,]\d+)?)\s*(?:bet|sahifa|varaq|page|list)/i.exec(sz);
  if (pg && parseFloat(pg[1].replace(',', '.')) <= 1.5) return true;
  if (/\b(bir|1)\s*(bet|sahifa|varaq)/i.test(sz) || /yarim\s*(bet|sahifa)/i.test(sz)) return true;
  const w = /(\d+)\s*(?:ta\s*)?so['‘’ʻ]?z/i.exec(sz);
  return !!(w && +w[1] <= 300);
}

// ---- sentence numbering ----
const ABBR = /^(?:[\p{Lu}]|mln|mlrd|trln|ming|yy|y|b|sh|k|v|t|r|kv|km|kg|no|st|prof|dots|akad|q|m|jum)\.$/iu;
function splitSentences(text) {
  const tokens = String(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const out = [];
  let cur = '';
  tokens.forEach((tk, i) => {
    cur = cur ? cur + ' ' + tk : tk;
    if (!/[.!?…]["»”’)]*$/.test(tk)) return;
    const bare = tk.replace(/["»”’)]*$/, '');
    const next = tokens[i + 1];
    if (next && (ABBR.test(bare) && !/[!?]$/.test(bare) || !/^[«“"(‘]?[\p{Lu}\d]/u.test(next))) return;
    out.push(cur); cur = '';
  });
  if (cur) out.push(cur);
  return out;
}

const TITLES = [
  { id: 'H0', t: 'Kirish: Mavzuning dolzarbligi va konseptual mohiyati', w: 200, brief: 'why the topic matters now (real laws/decrees, figures), the core concepts, the thesis of the essay' },
  { id: 'H1', t: 'I. Nazariy qarashlar va ilmiy tahlil', w: 330, brief: 'definitions, schools of thought, real scholars, mechanisms and models behind the topic' },
  { id: 'H2', t: 'II. Amaliy dalillar va empirik ko‘rsatkichlar', w: 360, brief: 'real facts, figures with sources and years, concrete examples from Uzbekistan and abroad' },
  { id: 'H3', t: 'III. Tizimli muammolar va tahliliy yondashuv', w: 330, brief: 'systemic problems, their causes and effects, critical analysis, ways to solve them' },
  { id: 'H4', t: 'Xulosa: Umumiy xulosa va tavsiyalar', w: 170, brief: 'summary of the argument and 3-4 concrete recommendations; no new facts' },
];

function numberedPrompt(plan, attachText, sec) {
  return `You are an expert Uzbek university essay writer. Write ONE section of an evidence-based essay (esse). Output PLAIN TEXT only: the section text, nothing else (no heading, no markdown).

${orderBlock(plan, attachText)}
${LANG}

THE WHOLE ESSAY HAS THESE SECTIONS (others are written at the same time by someone else, do not repeat them):
${TITLES.map(s => `- ${s.t}: ${s.brief}`).join('\n')}

YOUR SECTION: "${sec.t}" — about ${sec.w} words, in 2-3 paragraphs separated by a blank line.
SENTENCE RULES (every sentence will be numbered by a program): SHORT sentences of about 12-18 words; every sentence ends with a full stop (no "?", "!" or "..."); NO abbreviations with dots (write "million", "milliard", "so‘m", "yil", full words) and no initials with dots (write "Alisher Navoiy" not "A. Navoiy"); no lists, no bullets, no numbering, no quotations with several sentences inside; decimals use a comma (2,5).`;
}

function miniPrompt(plan, attachText) {
  return `You are an expert Uzbek university essay writer. Write a mini-esse (mini essay) as ONE single paragraph of 150-175 words (never more than 180). Output PLAIN TEXT only: the paragraph, nothing else (no title, no markdown, no line breaks).

${orderBlock(plan, attachText)}
${LANG}

Structure inside the single paragraph: the thesis about the topic, 2-3 arguments with one real fact or example from Uzbekistan, and the last sentence MUST begin exactly with "Xulosa qilib aytganda," followed by the final conclusion and the author's own view. Cohesive, logical, impactful.`;
}

async function buildMini(plan, jobDir, attachText) {
  const text = await ask(miniPrompt(plan, attachText), {
    jobDir, tag: 'mini', timeoutSec: 50, hedgeS: 28, maxLaunch: 3,
    accept: t => {
      const p = uz(t.replace(/\*\*|^#+\s*/gm, '').replace(/\s+/g, ' ').trim());
      const n = words(p);
      if (n < 40) throw new Error('mini: bad text (' + n + ' words)');
      return { value: p, complete: n >= 100 && n <= 200 && /Xulosa/i.test(p) };
    },
  });
  const topic = uz(field(plan.topic || plan.title, 200));
  const refs = await getRefs(plan, jobDir, attachText, 4);
  const ch = [
    D.P(`${topic.toUpperCase()} BO‘YICHA MINI-ESSE`, { size: 32, bold: true, align: 'c', line: 360, after: 240 }),
    D.P(text, { size: 32, align: 'j', line: 360, first: 709 }),
    D.P('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { size: 24, bold: true, align: 'l', line: 300, before: 360, after: 80, keepNext: true }),
    ...refs.slice(0, 4).map((r, i) => D.P(`${i + 1}. ${r}`, { size: 22, align: 'j', line: 260, left: 360, hanging: 360, after: 40 })),
  ];
  return { buf: await D.toBuffer(D.makeDoc(ch, { size: 32, line: 360, title: topic, footer: false })), stats: { words: words(text) } };
}

async function buildNumbered(plan, jobDir, attachText) {
  const got = await Promise.all(TITLES.map(sec => ask(numberedPrompt(plan, attachText, sec), {
    jobDir, tag: sec.id, timeoutSec: 70, hedgeS: 38, maxLaunch: 3,
    accept: t => {
      const bl = parseBlocks(t).map(b => b.t === 'p' ? b.text : b.t === 'ul' ? b.items.join('. ') : '').filter(Boolean);
      const n = bl.reduce((a, p) => a + words(p), 0);
      if (n < 20) throw new Error('too short (' + n + ')');
      return { value: bl.map(p => p.replace(/\*\*/g, '')), complete: n >= sec.w * 0.5 };
    },
  })));
  let no = 0;
  const topic = uz(field(plan.topic || plan.title, 200));
  const ch = [D.P(`${topic.toUpperCase()} BO‘YICHA ASOSLANGAN MINI-ESSE`, { size: 28, bold: true, align: 'c', line: 276, after: 200 })];
  TITLES.forEach((sec, i) => {
    ch.push(D.P(sec.t, { size: 24, bold: true, align: 'l', line: 276, before: 180, after: 80, keepNext: true }));
    for (const para of got[i]) {
      const runs = [];
      for (const s of splitSentences(para)) { no++; runs.push(...D.runs(`**${no}.** ${s} `, { size: 24 })); }
      ch.push(D.P(null, { align: 'j', line: 276, first: 567, after: 60, children: runs }));
    }
  });
  const refs = await getRefs(plan, jobDir, attachText, 5);
  ch.push(D.P('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { size: 26, bold: true, align: 'l', line: 276, before: 360, after: 100, keepNext: true }));
  refs.slice(0, 5).forEach((r, i) => ch.push(D.P(`${i + 1}. ${r}`, { size: 24, align: 'j', line: 260, left: 425, hanging: 425, after: 50 })));
  const total = got.flat().reduce((a, p) => a + words(p), 0);
  return { buf: await D.toBuffer(D.makeDoc(ch, { size: 24, line: 276, title: topic })), stats: { words: total, sentences: no } };
}

async function build(plan, jobDir, attachText) {
  const t0 = Date.now();
  const mini = plan.kind === 'mini_esse' || (plan.kind !== 'asoslangan_esse' && isMini(plan));
  const r = await (mini ? buildMini : buildNumbered)(plan, jobDir, attachText);
  console.log(`[fast] esse (${mini ? 'mini' : 'asoslangan'}) ${JSON.stringify(r.stats)} in ${Math.round((Date.now() - t0) / 1000)}s`);
  return r;
}

module.exports = { build, isMini, splitSentences };
