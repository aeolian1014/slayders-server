'use strict';
// src/fast/paper.js — referat / mustaqil_ish: outline call, then all sections in parallel, own docx renderer with a real TOC field.

const fs = require('node:fs');
const path = require('node:path');
const { Paragraph, Bookmark, TextRun, ImageRun } = require('docx');
const JSZip = require('jszip');
const D = require('./docx-common');
const { ask, orderBlock, field, LANG, parseMarked, parseBlocks, blocksWords, words, parseJson, uz, normalizeUniversity } = require('./llm');

const PARALLEL = 4;            // 4 grouped section calls: avoids bursting past Gemini API RPM limits while staying fast
const TEXT_W = 11906 - D.cm(3) - D.cm(1.5);
const WORDS_PER_PAGE = 220;    // measured effective capacity of TNR 14 / 1.5 (Word page count of a real run)
const FIXED_PAGES = 5;         // title, contents, chapter-break gaps, references

function pagesFromSize(plan, def) {
  const s = String(plan.size || '');
  const r = /(\d+)\s*[-–—]\s*(\d+)/.exec(s);
  let n = r ? (+r[1] + +r[2]) / 2 : (/(\d+)/.exec(s) || [])[1] ? +(/(\d+)/.exec(s))[1] : def;
  if (/so['‘’ʻ]?z|word/i.test(s) && n > 200) n = n / WORDS_PER_PAGE + 4;
  return Math.max(10, Math.min(40, Math.round(n || def)));
}

/** contiguous split of weights into <= k groups minimising the heaviest group */
function partition(w, k) {
  const total = w.reduce((a, b) => a + b, 0);
  let lo = Math.max(...w), hi = total;
  const fits = cap => { let g = 1, s = 0; for (const x of w) { if (s + x > cap) { g++; s = x; } else s += x; } return g <= k; };
  while (lo < hi) { const mid = (lo + hi) >> 1; if (fits(mid)) hi = mid; else lo = mid + 1; }
  const groups = [[]]; let s = 0;
  w.forEach((x, i) => { if (s + x > lo) { groups.push([]); s = 0; } groups[groups.length - 1].push(i); s += x; });
  return groups;
}

function outlinePrompt(plan, attachText, kind) {
  return `You are an expert Uzbek university academic writer planning a ${kind === 'referat' ? 'referat' : 'mustaqil ish (independent study paper)'}. Output ONLY one strict JSON object, no markdown, no commentary, compact on one line.

${orderBlock(plan, attachText)}
${LANG}

If the student's details list required chapters or points, follow them. Otherwise use this logic: chapter 1 = theoretical and methodological foundations (concepts, foreign experience, methodology); chapter 2 = analysis (current state in Uzbekistan, key indicators, evaluation); chapter 3 = problems, practice and proposals.

JSON SHAPE:
{"city":"city of the institution (Toshkent if unknown)","title":"the paper's topic as a clean title, <= 110 chars","bob":[{"t":"chapter title, <= 90 chars, no numbering","p":["paragraph title <= 95 chars, no numbering","...","..."]}, ...exactly 3 chapters with exactly 3 paragraph titles each]}`;
}

function parseOutline(text) {
  const o = parseJson(text);
  if (!o || !Array.isArray(o.bob) || o.bob.length < 3) throw new Error('outline: bad structure');
  const bob = o.bob.slice(0, 3).map(b => ({ t: uz(b && b.t).trim(), p: (Array.isArray(b && b.p) ? b.p : []).slice(0, 3).map(x => uz(x).trim()) }));
  if (bob.some(b => !b.t || b.p.length < 3 || b.p.some(x => !x))) throw new Error('outline: incomplete chapters');
  return {
    city: uz(o.city || 'Toshkent').trim() || 'Toshkent', title: uz(o.title).trim(), bob,
  };
}

const outlineText = (ol) => `OUTLINE OF THE WHOLE PAPER (all sections must fit together, do not repeat each other):
Title of the paper: ${ol.title}
${ol.bob.map((b, i) => `Chapter ${i + 1}: ${b.t}\n${b.p.map((p, j) => `  ${i + 1}.${j + 1} ${p}`).join('\n')}`).join('\n')}`;

function sectionList(ol, W) {
  const par = Math.max(300, Math.min(1000, Math.round(W * 0.86 / 9)));
  const items = [{ id: 'K', title: 'KIRISH', w: Math.round(Math.max(300, W * 0.08)),
    how: 'Write the Introduction as 4-5 paragraphs, each starting with a bold run-in label in **double asterisks**: **Mavzuning dolzarbligi.** (relevance, problem, with real laws/decrees and figures) ; **Tadqiqotning maqsadi va vazifalari.** (the aim of the paper that follows from the chapter titles, then 4 objectives as a "- " list, one per chapter/section theme) ; **Tadqiqot ob’ekti va predmeti.** ; **Ishning nazariy va amaliy ahamiyati.** ; **Ishning tuzilishi.** (one sentence: kirish, uch bob, xulosa, adabiyotlar).' }];
  ol.bob.forEach((b, i) => b.p.forEach((p, j) => {
    const id = `${i + 1}.${j + 1}`;
    let how = `Write the section "${id}. ${p}" (part of chapter ${i + 1}: ${b.t}) as substantive paragraphs of 90-150 words each (about the stated length in total). Concrete: definitions, scholars (real names only), laws/decrees with numbers and dates, real figures with source and year, examples from Uzbekistan.`;
    if (id === '2.2') how += ' Include exactly ONE small data table: a line "JADVAL: <caption starting with 1-jadval.>" then the rows as lines "cell | cell | cell" (first line = header, 4-6 rows, 3-4 columns, only real, widely known figures, otherwise a qualitative comparison table), then continue with the analysis of the table.';
    if (id === '3.3') how += ' End with 4-6 concrete proposals as a "- " list, each with an expected result.';
    if (j === 2) how += ` The last paragraph of this section is a short bridge to the next part (do not call it xulosa).`;
    items.push({ id, title: `${id}. ${p}`, w: par, how });
  }));
  items.push({ id: 'X', title: 'XULOSA VA TAVSIYALAR', w: Math.round(Math.max(250, W * 0.06)),
    how: 'Write general conclusions of the whole paper as 3-4 paragraphs (not a copy of the introduction), then a line "Tavsiyalar:" and then 5-7 concrete, numbered recommendations as lines "1. ...", "2. ...".' });
  return items;
}

function groupPrompt(plan, ol, attachText, items, kind) {
  return `You are an expert Uzbek university academic writer. Write some sections of a ${kind === 'referat' ? 'referat' : 'mustaqil ish'} in academic Uzbek prose. Output PLAIN TEXT only.

${orderBlock(plan, attachText)}
${LANG}

${outlineText(ol)}

WRITE THESE SECTIONS, in this order. Before each section put its marker alone on a line, exactly like "### ${items[0].id}", then the text of that section. Do not repeat the section heading in the text.
${items.map(s => `### ${s.id}  (${s.title}) — about ${s.w} words. ${s.how}`).join('\n\n')}

FORMAT RULES: paragraphs separated by one blank line; no headings, no markdown (only the **bold** labels where stated), no emojis, no "Xulosa" inside other sections. Lists only as lines starting with "- " (or "1." where stated). Write the full requested length: every section is about its stated number of words. Output nothing but the markers and texts.`;
}

async function writeSections(plan, ol, attachText, items, jobDir, kind) {
  const groups = partition(items.map(s => s.w), PARALLEL);
  const byId = {};
  const accept = (ids, text) => {
    const got = parseMarked(text, ids), val = {};
    let complete = true;
    for (const id of ids) {
      const s = items.find(x => x.id === id);
      const bl = parseBlocks(got[id] || '');
      const wc = blocksWords(bl);
      if (wc >= 20) val[id] = bl;
      if (wc < s.w * 0.45) complete = false;
    }
    if (!Object.keys(val).length) throw new Error('no section parsed');
    return { value: val, complete };
  };
  await Promise.all(groups.map(async (g, gi) => {
    const its = g.map(i => items[i]), ids = its.map(s => s.id);
    let got = {};
    try { got = await ask(groupPrompt(plan, ol, attachText, its, kind), { jobDir, tag: 'sec' + gi, timeoutSec: 80, hedgeS: 45, maxLaunch: 3, accept: t => accept(ids, t) }); }
    catch (e) { console.warn('[fast] section group', gi, 'failed:', e.message); }
    Object.assign(byId, got);
  }));
  // never leave a section empty: re-ask the missing ones, one section per call, in parallel
  const missing = items.filter(s => !byId[s.id]);
  if (missing.length) {
    console.warn('[fast] re-asking sections:', missing.map(s => s.id).join(','));
    await Promise.all(missing.map(async s => {
      const got = await ask(groupPrompt(plan, ol, attachText, [s], kind), { jobDir, tag: 'redo' + s.id, timeoutSec: 70, hedgeS: 40, maxLaunch: 3, accept: t => accept([s.id], t) });
      Object.assign(byId, got);
    }));
  }
  return byId;
}

async function writeRefs(plan, ol, attachText, jobDir) {
  const prompt = `List 13 REAL bibliographic sources for an Uzbek university paper. Output ONLY the list, one source per line, no numbering, no commentary.

${orderBlock(plan, '')}
Paper title: ${ol ? ol.title : plan.topic}

Mix, in this order: 3-4 laws / Presidential decrees / resolutions of the Republic of Uzbekistan that really exist (with number, date, full name; e.g. PF-60 of 28.01.2022 on the Taraqqiyot strategiyasi 2022-2026, PF-6079 of 05.10.2020 on Raqamli O‘zbekiston-2030, when relevant); 3-4 textbooks or monographs by Uzbek scholars of this subject (real authors, publisher, city, year); 3-4 foreign monographs or articles (real, well known, with publisher/journal and year); 2 official portals (stat.uz, cbu.uz, lex.uz, data.egov.uz, World Bank, relevant ministry). Use only sources you are sure exist; never invent registration numbers, page numbers or URLs paths you are not sure of (omit them instead). Uzbek Latin script for Uzbek titles, original language for foreign ones. Use the GOST/APA-like format: Author. Title. — City: Publisher, Year. — pages.`;
  const accept = text => {
    const list = text.split('\n').map(l => uz(l.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').replace(/\*\*/g, '').trim())).filter(l => l.length > 25);
    if (list.length < 8) throw new Error('refs: too few');
    return { value: list.slice(0, 16), complete: list.length >= 11 };
  };
  return ask(prompt, { jobDir, tag: 'refs', timeoutSec: 60, hedgeS: 30, maxLaunch: 3, accept });
}

// ---------- layout estimate for the cached contents list ----------
// CPL/LPP/heading cost fitted to the page numbers Word produced for two real runs (exact match); Word recomputes them on update anyway.
const CPL = 70, LPP = 34, HEAD = 0.5;
function estimate(struct, tocLen) {
  let page = 1 + Math.max(1, Math.ceil(tocLen / 27)), cur = 0; // title page + contents pages; the first heading then moves to the next page
  const pages = {};
  const headLines = t => Math.ceil(t.length * 1.1 / (CPL * 0.9)) + HEAD;
  const add = l => { cur += l; while (cur > LPP) { page++; cur -= LPP; } };
  for (const sec of struct) {
    if (sec.h1) { page++; cur = 0; pages[sec.key] = page; add(headLines(sec.h1)); } else if (sec.h2) {
      if (cur + 3 > LPP) { page++; cur = 0; }
      pages[sec.key] = page; add(headLines(sec.h2));
    }
    for (const b of sec.blocks || []) {
      if (b.t === 'p') add(Math.ceil((b.text.length + 9) / CPL));
      else if (b.t === 'ul') b.items.forEach(i => add(Math.ceil((i.length + 12) / CPL)));
      else if (b.t === 'table') { add(1.5); b.rows.forEach(r => add(0.62 * Math.max(...r.map(c => Math.ceil(c.length * r.length * 1.05 / CPL))) + 0.2)); add(0.8); }
    }
  }
  return pages;
}

// ---------- docx ----------
const BODY = { size: 28, line: 360, align: 'j' };

function blockParas(bl, numInst) {
  const out = [];
  for (const b of bl) {
    if (b.t === 'p') out.push(D.P(b.text, { ...BODY, first: 709 }));
    else if (b.t === 'ul') {
      const inst = b.ordered ? ++numInst.n : 0;
      for (const it of b.items) out.push(D.P(it, { ...BODY, numbering: b.ordered ? { reference: 'num', level: 0, instance: inst } : { reference: 'dash', level: 0 } }));
    } else if (b.t === 'table') {
      if (b.caption) out.push(D.P(b.caption, { size: 24, italics: true, align: 'r', before: 120, after: 60, keepNext: true }));
      const n = b.rows[0].length, first = Math.round(TEXT_W * (n > 3 ? 0.3 : 0.38)), w0 = Math.floor((TEXT_W - first) / (n - 1)), widths = b.rows[0].map((_, i) => (i === 0 ? first : i === n - 1 ? TEXT_W - first - w0 * (n - 2) : w0));
      const cell = (t, i, head) => D.C(D.P(t, { size: 24, bold: head, align: head || i ? 'c' : 'l' }), { w: widths[i], fill: head ? 'E7ECF0' : undefined, valign: 'center' });
      out.push(D.T(b.rows.map((r, ri) => D.R(r.map((c, i) => cell(c, i, ri === 0)), { header: ri === 0 })), widths));
      out.push(D.P(null, { after: 120 }));
    }
  }
  return out;
}

async function injectToc(buf, entries) {
  const zip = await JSZip.loadAsync(buf);
  let xml = await zip.file('word/document.xml').async('string');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const run = t => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const paras = entries.map((e, i) => {
    const start = i === 0 ? `<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>` : '';
    return `<w:p><w:pPr><w:pStyle w:val="TOC${e.level}"/></w:pPr>${start}<w:hyperlink w:anchor="${e.anchor}" w:history="1">${run(e.text)}<w:r><w:tab/></w:r>${run(e.page)}</w:hyperlink></w:p>`;
  });
  paras.push('<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>');
  const re = /<w:p>(?:(?!<\/w:p>).)*@@TOC@@(?:(?!<\/w:p>).)*<\/w:p>/s;
  if (!re.test(xml)) throw new Error('toc placeholder not found');
  xml = xml.replace(re, () => paras.join(''));
  zip.file('word/document.xml', xml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function collectPaperImages(plan, jobDir) {
  const imgs = [];
  const inDir = path.join(jobDir, 'inputs');
  if (fs.existsSync(inDir)) {
    for (const f of fs.readdirSync(inDir)) {
      if (/\.(jpe?g|png|webp|bmp)$/i.test(f)) imgs.push(path.join(inDir, f));
    }
  }
  const wantsTopicImgs = /\b(?:rasm|rasmlar|surat|foto|image|ilova)\b/i.test(`${plan.details || ''} ${plan.style || ''} ${plan.topic || ''}`) || !!plan.add_images;
  if (wantsTopicImgs && imgs.length < 2) {
    try {
      const { writeImagePrompts, makePictures } = require('./pictures');
      const list = await writeImagePrompts(plan, jobDir);
      if (list && list.length) {
        const picMap = await makePictures(list.slice(0, 3), jobDir, Date.now() + 60000);
        Object.values(picMap || {}).forEach(p => { if (p && fs.existsSync(p) && imgs.length < 3) imgs.push(p); });
      }
    } catch (e) { console.warn('[fast] paper topic images failed:', e.message); }
  }
  const sharp = require('sharp');
  const prepared = [];
  for (const imgPath of imgs) {
    try {
      const buf = await sharp(imgPath).rotate().resize({ width: 900, withoutEnlargement: true }).png().toBuffer();
      const meta = await sharp(buf).metadata();
      const w = 420;
      const h = Math.max(120, Math.min(340, Math.round(w * (meta.height || 300) / (meta.width || 400))));
      prepared.push({ data: buf, width: w, height: h });
    } catch (e) { console.warn('[fast] paper image skip:', imgPath, e.message); }
  }
  return prepared;
}

async function build(plan, jobDir, attachText, kind) {
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  const isRef = kind === 'referat';
  const pages = pagesFromSize(plan, isRef ? 25 : 20);
  const W = Math.round((pages - FIXED_PAGES) * WORDS_PER_PAGE * 1.1); // models write ~15% less than asked

  const imgsP = collectPaperImages(plan, jobDir).catch(() => []);
  const refsP = writeRefs(plan, null, attachText, jobDir).catch(e => { console.warn('[fast] refs failed:', e.message); return null; });
  const ol = await ask(outlinePrompt(plan, attachText, kind), { jobDir, tag: 'outline', timeoutSec: 60, hedgeS: 30, maxLaunch: 3, accept: t => ({ value: parseOutline(t), complete: true }) });
  const tOutline = sec();
  const items = sectionList(ol, W);
  const byId = await writeSections(plan, ol, attachText, items, jobDir, kind);
  let refs = await refsP;
  if (!refs) refs = await writeRefs(plan, ol, attachText, jobDir);
  const paperImgs = await imgsP;
  const tSections = sec();

  // ---- struct (for headings, contents, estimate)
  const struct = [], toc = [];
  const add = (level, text, key, blocks) => { struct.push({ [level === 1 ? 'h1' : 'h2']: text, key, blocks }); toc.push({ level, text, key }); };
  add(1, 'KIRISH', 'K', byId.K);
  ol.bob.forEach((b, i) => {
    add(1, `${i + 1}-BOB. ${b.t.toUpperCase()}`, 'B' + i, []);
    b.p.forEach((p, j) => add(2, `${i + 1}.${j + 1}. ${p}`, `${i + 1}.${j + 1}`, byId[`${i + 1}.${j + 1}`]));
  });
  add(1, 'XULOSA VA TAVSIYALAR', 'X', byId.X);
  add(1, 'FOYDALANILGAN ADABIYOTLAR RO‘YXATI', 'R', refs.map(r => ({ t: 'p', text: r })));
  const pg = estimate(struct, toc.length);
  toc.forEach((e, i) => { e.anchor = '_Toc' + (100 + i); e.page = String(pg[e.key]); });

  // ---- document
  const year = new Date().getFullYear();
  const author = uz(field(plan.author, 80)), group = uz(field(plan.group, 60)), inst = uz(normalizeUniversity(field(plan.institution, 120)));
  const teacher = uz(field(plan.teacher, 80)), faculty = uz(field(plan.faculty, 100));
  const mavzu = uz(field(plan.topic || plan.title, 200)) || ol.title;
  const ch = [];
  const c = (t, o = {}) => D.P(t, { align: 'c', line: 360, ...o });
  ch.push(c('O‘ZBEKISTON RESPUBLIKASI', { bold: true, size: 28 }));
  ch.push(c('OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI', { bold: true, size: 28, after: 480 }));
  const skip = !!plan.no_personal; // student declined personal details: no blanks at all
  if (inst || !skip) ch.push(c(inst ? inst.toUpperCase() : '__________________________________________', { bold: true, size: 28, after: (inst && !faculty) ? 1800 : 120 }));
  if (!inst && !skip) ch.push(c('(oliy ta’lim muassasasi nomi)', { size: 20, italics: true, after: faculty ? 120 : 1800 }));
  if (faculty) ch.push(c(faculty.toUpperCase(), { bold: true, size: 26, after: 1800 }));
  if (!inst && skip && !faculty) ch.push(c('', { after: 1500 })); // keep the title page layout without the blank line
  ch.push(c(isRef ? 'REFERAT' : 'MUSTAQIL ISH', { bold: true, size: 120, after: 480 }));
  if (plan.subject) ch.push(c(`Fan: ${uz(field(plan.subject, 120))}`, { after: 120 }));
  ch.push(new Paragraph({ alignment: D.AL.c, spacing: { after: 1400, line: 360 }, children: [...D.runs('Mavzu: ', { size: 28, bold: true }), ...D.runs(`«${mavzu}»`, { size: 28, bold: true })] }));
  for (const [l, v] of [['Bajaruvchi:', author], ['Guruh:', group], ['Qabul qildi:', teacher]])
    if (v || !skip) ch.push(D.P(null, { left: 4800, after: 160, pre: D.runs(l + ' ', { size: 28, bold: true }), children: D.runs(v || '____________________', { size: 28 }) }));
  ch.push(c(`${ol.city} — ${year}`, { bold: true, before: 1200 }));

  ch.push(c(isRef ? 'MUNDARIJA' : 'REJA', { bold: true, pageBreakBefore: true, after: 240 }));
  ch.push(D.P('@@TOC@@', { size: 28 }));

  const numInst = { n: 0 };
  const bm = (e, n) => new Bookmark({ id: e.anchor, children: [new TextRun({ text: n, font: D.FONT, bold: true, size: 28 })] });
  const tocOf = key => toc.find(e => e.key === key);
  const h1 = (text, key) => new Paragraph({ style: 'Heading1', pageBreakBefore: true, children: [bm(tocOf(key), text)] });
  const h2 = (text, key) => new Paragraph({ style: 'Heading2', children: [bm(tocOf(key), text)] });
  const imgSlots = ['1.2', '2.1', '3.1', '1.3', '2.3', '3.2'];
  let imgIdx = 0;
  for (const s of struct) {
    if (s.h1) ch.push(h1(s.h1, s.key));
    else ch.push(h2(s.h2, s.key));
    if (s.key === 'R') refs.forEach(r => ch.push(D.P(r, { ...BODY, numbering: { reference: 'num', level: 0, instance: 999 } })));
    else {
      ch.push(...blockParas(s.blocks || [], numInst));
      if (imgIdx < paperImgs.length && imgSlots.includes(s.key)) {
        const im = paperImgs[imgIdx++];
        ch.push(new Paragraph({
          alignment: D.AL.c,
          spacing: { before: 160, after: 80 },
          keepNext: true,
          children: [new ImageRun({ data: im.data, transformation: { width: im.width, height: im.height }, type: 'png' })],
        }));
        ch.push(c(`${imgIdx}-rasm. ${s.h2.replace(/^\d+\.\d+\.\s*/, '')}`, { size: 24, italics: true, after: 180 }));
      }
    }
  }

  const hStyle = (id, name, level, o) => ({ id, name, basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: D.FONT, size: 28, bold: true, color: '000000' }, paragraph: { keepNext: true, keepLines: true, outlineLevel: level, ...o } });
  const tocStyle = (id, left) => ({ id, name: id.replace('TOC', 'toc '), basedOn: 'Normal', next: 'Normal', run: { font: D.FONT, size: 28 }, paragraph: { indent: { left, right: 567 }, spacing: { line: 300, after: 60 }, tabStops: [{ type: D.TabStopType.RIGHT, position: TEXT_W, leader: D.LeaderType.DOT }] } });
  const doc = D.makeDoc(ch, {
    size: 28, titlePage: true, title: mavzu,
    styles: [
      hStyle('Heading1', 'heading 1', 0, { alignment: D.AlignmentType.CENTER, spacing: { before: 0, after: 240, line: 360 } }),
      hStyle('Heading2', 'heading 2', 1, { alignment: D.AlignmentType.LEFT, spacing: { before: 240, after: 120, line: 360 } }),
      tocStyle('TOC1', 0), tocStyle('TOC2', 340),
    ],
    numbering: [D.numCfg('dash', '–', 1069, 360, D.LevelFormat.BULLET), D.numCfg('num', '%1.', 1069, 360)],
  });
  const buf = await injectToc(await D.toBuffer(doc), toc);
  const wordsTotal = Object.values(byId).reduce((n, bl) => n + blocksWords(bl), 0);
  console.log(`[fast] ${kind}: outline ${tOutline}s, sections done ${tSections}s, ~${wordsTotal} words, target ${pages} pages`);
  return { buf, stats: { pages, words: wordsTotal } };
}

module.exports = { build, pagesFromSize, partition };
