'use strict';
// src/fast/crossword.js — AI writes words + clues, OUR code builds the grid (greedy placement with intersections) and the docx.

const D = require('./docx-common');
const { ask, orderBlock, langSpec, parseJson, salvageList, uz, field } = require('./llm');
const { getRefs } = require('./refs');

const N = 15, MIN_PLACED = 10, CELL = 540;
const FOCUS = ['asosiy tushunchalar va atamalar', 'tashkilotlar, qonunlar, shaxslar va amaliy jihatlar'];

/** Uzbek Latin word -> A-Z only: o‘ -> O, g‘ -> G, apostrophes removed. */
const norm = s => String(s || '').normalize('NFC').replace(/[oOgG]['‘’ʻʼ`´]/g, m => m[0]).replace(/['‘’ʻʼ`´]/g, '').toUpperCase();

function prompt(plan, attachText, n, part) {
  return `You are an expert Uzbek university teacher writing crossword material. Give ${n} terms with clues as ONE strict JSON object. Output ONLY the JSON, compact.

${orderBlock(plan, attachText)}
${langSpec(plan)}

FOCUS OF THIS PART (the other part is written by someone else at the same time): ${FOCUS[(part - 1) % FOCUS.length]}.

RULES: each term is ONE word (no spaces, no hyphens, no digits), 4 to 12 letters, a real academic term strongly tied to the topic; terms differ from each other, mix long and short, and use varied letters (vowels A, I, E, O, U in many of them so they can cross). "a" = the answer in CAPITAL letters of the plain Latin alphabet A-Z only (write o‘ as O, g‘ as G, no apostrophes), "t" = the same term spelled properly in Uzbek (with o‘ g‘), "c" = a short clue for the puzzle (<= 90 characters, must not contain the answer or its stem), "d" = a one-sentence dictionary definition (<= 180 characters).

JSON SHAPE: {"w":[{"a":"BANK","t":"bank","c":"clue","d":"definition"}]}`;
}

function parseWords(text) {
  const j = parseJson(text);
  const list = j && Array.isArray(j.w) ? j.w : salvageList(text, 'w');
  const out = [];
  for (const x of list) {
    const a = norm(x && x.a), t = uz(x && x.t || '').trim();
    if (!/^[A-Z]{4,13}$/.test(a) || !x.c) continue;
    out.push({ a, t: norm(t) === a ? t : a.charAt(0) + a.slice(1).toLowerCase(), c: uz(x.c).trim(), d: uz(x.d || x.c).trim() });
  }
  return out;
}

// ---------------- placement ----------------
function tryLayout(words, rnd) {
  const g = Array.from({ length: N }, () => Array(N).fill(''));
  const across = Array.from({ length: N }, () => Array(N).fill(false)), down = Array.from({ length: N }, () => Array(N).fill(false));
  const placed = [];
  let minR = N, maxR = -1, minC = N, maxC = -1;
  const at = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? null : g[r][c]);
  const check = (w, r, c, dir) => { // dir 0 across, 1 down; returns number of crossings or -1
    const dr = dir, dc = 1 - dir, L = w.length;
    if (r + dr * (L - 1) >= N || c + dc * (L - 1) >= N) return -1;
    if (at(r - dr, c - dc)) return -1;
    if (at(r + dr * L, c + dc * L)) return -1;
    let cross = 0;
    for (let i = 0; i < L; i++) {
      const rr = r + dr * i, cc = c + dc * i, cur = g[rr][cc];
      if (cur) {
        if (cur !== w[i]) return -1;
        if ((dir === 0 ? across : down)[rr][cc]) return -1;
        cross++;
      } else if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return -1; // would touch a parallel word
    }
    return cross;
  };
  const put = (w, r, c, dir) => {
    for (let i = 0; i < w.length; i++) {
      const rr = r + dir * i, cc = c + (1 - dir) * i;
      g[rr][cc] = w[i]; (dir === 0 ? across : down)[rr][cc] = true;
      minR = Math.min(minR, rr); maxR = Math.max(maxR, rr); minC = Math.min(minC, cc); maxC = Math.max(maxC, cc);
    }
  };
  const area = (r, c, L, dir) => (Math.max(maxR, r + dir * (L - 1)) - Math.min(minR, r) + 1) * (Math.max(maxC, c + (1 - dir) * (L - 1)) - Math.min(minC, c) + 1);

  const queue = words.slice();
  const first = queue.shift(), d0 = rnd() < 0.5 ? 0 : 1;
  const r0 = d0 === 0 ? 7 : Math.max(0, 7 - Math.floor(first.a.length / 2)), c0 = d0 === 0 ? Math.max(0, 7 - Math.floor(first.a.length / 2)) : 7;
  put(first.a, r0, c0, d0); placed.push({ ...first, row: r0, col: c0, dir: d0, cross: 0 });
  let rest = queue;
  for (let pass = 0; pass < 3 && rest.length; pass++) {
    const left = [];
    for (const w of rest) {
      let best = null, bestS = -1e9, ties = 0;
      for (let dir = 0; dir < 2; dir++) {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const x = check(w.a, r, c, dir);
          if (x < 1) continue;
          const s = x * 10 - area(r, c, w.a.length, dir) / 6 + rnd() * 2.5;
          if (s > bestS) { bestS = s; best = [r, c, dir, x]; }
        }
      }
      if (best) { put(w.a, best[0], best[1], best[2]); placed.push({ ...w, row: best[0], col: best[1], dir: best[2], cross: best[3] }); } else left.push(w);
    }
    rest = left;
  }
  return { placed, area: (maxR - minR + 1) * (maxC - minC + 1), cross: placed.reduce((n, p) => n + p.cross, 0), minR, minC, maxR, maxC };
}

function layout(words, ms = 2500) {
  const t0 = Date.now();
  let best = null;
  for (let trial = 0; Date.now() - t0 < ms && trial < 600; trial++) {
    const rnd = Math.random;
    const order = words.slice().sort((a, b) => (b.a.length + (trial ? rnd() * 5 : 0)) - (a.a.length + (trial ? rnd() * 5 : 0)));
    const r = tryLayout(order, rnd);
    const better = !best || r.placed.length > best.placed.length || (r.placed.length === best.placed.length && (r.cross > best.cross || (r.cross === best.cross && r.area < best.area)));
    if (better) best = r;
  }
  if (!best) return null;
  // crop to the used box and number the starts (reading order)
  const H = best.maxR - best.minR + 1, Wd = best.maxC - best.minC + 1;
  const cells = Array.from({ length: H }, () => Array(Wd).fill(''));
  const ws = best.placed.map(p => ({ ...p, row: p.row - best.minR, col: p.col - best.minC }));
  for (const p of ws) for (let i = 0; i < p.a.length; i++) cells[p.row + (p.dir ? i : 0)][p.col + (p.dir ? 0 : i)] = p.a[i];
  const starts = [...new Set(ws.map(p => p.row * 100 + p.col))].sort((a, b) => a - b);
  ws.forEach(p => { p.num = starts.indexOf(p.row * 100 + p.col) + 1; });
  return { cells, words: ws, H, W: Wd, nums: Object.fromEntries(starts.map((s, i) => [s, i + 1])) };
}

// ---------------- docx ----------------
function gridTable(L, filled) {
  const widths = Array(L.W).fill(CELL);
  const dark = { style: D.BorderStyle.SINGLE, size: 8, color: '000000' };
  const rows = L.cells.map((row, r) => D.R(row.map((ch, c) => {
    const num = L.nums[r * 100 + c];
    if (!ch) return D.C(D.P('', { size: 16, line: 200, lineRule: 'exact' }), { w: CELL, fill: 'D5DAE0', borders: D.box(D.none), margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    return D.C([
      D.P(num ? String(num) : '', { size: 14, bold: true, line: 170, lineRule: 'exact', left: 20 }),
      D.P(filled ? ch : '', { size: 28, bold: true, align: 'c', line: 300, lineRule: 'exact' }),
    ], { w: CELL, borders: D.box(dark), margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  }), { h: CELL, exact: true }));
  return D.T(rows, widths, { align: 'c', fixed: true, noBorders: true });
}

async function build(plan, jobDir, attachText) {
  const t0 = Date.now();
  const run = (n, part, tag) => ask(prompt(plan, attachText, n, part), {
    jobDir, tag, timeoutSec: 70, hedgeS: 40, maxLaunch: 3,
    accept: t => { const w = parseWords(t); if (w.length < 4) throw new Error('too few words'); return { value: w, complete: w.length >= n * 0.8 }; },
  });
  const parts = await Promise.all([1, 2].map(i => run(10, i, 'cw' + i).catch(e => { console.warn('[fast] crossword part', i, 'failed:', e.message); return []; })));
  const seen = new Set(), words = [];
  const near = a => words.some(w => w.a === a || (Math.abs(w.a.length - a.length) <= 1 && (w.a.startsWith(a) || a.startsWith(w.a)) && Math.min(w.a.length, a.length) >= 5) || (w.a.length === a.length && [...a].filter((ch, i) => ch !== w.a[i]).length <= 1)); // FINTEK / FINTEX
  for (const w of parts.flat()) if (!near(w.a)) { seen.add(w.a); words.push(w); }
  let L = words.length >= 5 ? layout(words) : null;
  if (!L || L.words.length < MIN_PLACED) { // one more batch of words, then place again
    console.warn('[fast] crossword: placed', L ? L.words.length : 0, 'words, asking for more');
    for (const w of await run(12, 3, 'cw3').catch(() => [])) if (!near(w.a)) { seen.add(w.a); words.push(w); }
    L = layout(words);
  }
  if (!L || L.words.length < MIN_PLACED) throw new Error('crossword: only ' + (L ? L.words.length : 0) + ' words fit');

  const topic = uz(field(plan.topic || plan.title, 200));
  const titleText = /krossvord/i.test(topic) ? topic.toUpperCase() : `${topic.toUpperCase()} FANIDAN KROSSVORD`;
  const W = 11906 - D.cm(3) - D.cm(1.5);
  const hd = (t, o = {}) => D.P(t, { size: 28, bold: true, align: 'c', after: 120, ...o });
  const ch = [];
  ch.push(hd(titleText));
  ch.push(D.P('Krossvord katakchalarini berilgan ta’riflar asosida to‘ldiring.', { size: 24, italics: true, align: 'c', after: 200 }));
  ch.push(gridTable(L, false));
  const dirs = [[0, 'Eniga (gorizontal):'], [1, 'Bo‘yiga (vertikal):']];
  ch.push(D.P('SAVOLLAR VA TA’RIFLAR', { size: 26, bold: true, before: 280, after: 80, keepNext: true }));
  for (const [dir, title] of dirs) {
    ch.push(D.P(title, { size: 24, bold: true, before: 100, after: 40, keepNext: true }));
    L.words.filter(w => w.dir === dir).sort((a, b) => a.num - b.num).forEach(w =>
      ch.push(D.P(`${w.num}. ${w.c.replace(/[.\s]+$/, '')}. (${w.a.length} harf)`, { size: 24, align: 'j', left: 425, hanging: 425, after: 30 })));
  }
  ch.push(hd('KROSSVORD JAVOBLARI VA IZOHLAR', { pageBreakBefore: true, after: 200 }));
  ch.push(gridTable(L, true));
  ch.push(D.P('', { after: 160 }));
  const widths = [620, 1500, 2100, W - 620 - 1500 - 2100];
  const head = (t, i) => D.C(D.P(t, { size: 24, bold: true, align: 'c' }), { w: widths[i], fill: 'DCE3EA' });
  const sorted = L.words.slice().sort((a, b) => a.num - b.num || a.dir - b.dir);
  ch.push(D.T([
    D.R(['№', 'Yo‘nalish', 'Javob', 'Izoh'].map(head), { header: true }),
    ...sorted.map(w => D.R([
      D.C(D.P(String(w.num), { size: 22, align: 'c' }), { w: widths[0] }),
      D.C(D.P(w.dir ? 'Bo‘yiga' : 'Eniga', { size: 22, align: 'c' }), { w: widths[1] }),
      D.C(D.P(w.t.toUpperCase(), { size: 22, bold: true }), { w: widths[2] }),
      D.C(D.P(w.d, { size: 22, align: 'j' }), { w: widths[3] }),
    ])),
  ], widths));
  const refs = await getRefs(plan, jobDir, attachText, 4);
  ch.push(D.P('FOYDALANILGAN ADABIYOTLAR RO‘YXATI', { size: 24, bold: true, align: 'l', before: 280, after: 80, keepNext: true }));
  refs.slice(0, 4).forEach((r, i) => ch.push(D.P(`${i + 1}. ${r}`, { size: 22, align: 'j', left: 425, hanging: 425, after: 40 })));
  const doc = D.makeDoc(ch, { size: 24, title: topic });
  console.log(`[fast] krossvord: ${L.words.length}/${words.length} words placed in a ${L.W}x${L.H} grid, ${Math.round((Date.now() - t0) / 1000)}s`);
  return { buf: await D.toBuffer(doc), stats: { placed: L.words.length, offered: words.length, grid: `${L.W}x${L.H}` } };
}

module.exports = { build, layout, norm, parseWords };
