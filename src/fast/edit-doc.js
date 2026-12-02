'use strict';
// src/fast/edit-doc.js — Targeted file modification & page expansion for DOCX, PDF, and PPTX.
// Never rebuilds from scratch: applies ONLY the user's requested edits (and optional page expansion for Word/PDF).

const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');
const D = require('./docx-common');
const { ask, parseJson, uz } = require('./llm');

const escXml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const decodeXml = s => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");

function getUploadedFiles(jobDir) {
  const inDir = path.join(jobDir, 'inputs');
  if (!fs.existsSync(inDir)) return { docs: [], images: [] };
  const files = fs.readdirSync(inDir).map(f => path.join(inDir, f));
  const docs = files.filter(f => /\.(docx|pdf|pptx)$/i.test(f));
  const images = files.filter(f => /\.(jpe?g|png|webp)$/i.test(f));
  return { docs, images };
}

function buildOpsPrompt(docPreview, mediaList, instructions, expandPages, isSlides) {
  return `You are a surgical document editor. The user wants ONLY specific modifications to an existing ${isSlides ? 'PowerPoint presentation' : 'document'}.
STRICT RULES:
1. NEVER rewrite, reformat, or invent changes that the user did NOT explicitly ask for.
2. ONLY modify the exact field(s) the user requested. For example, if the user asks to change a person's name, ONLY replace the person's name — DO NOT touch email addresses, websites, GitHub/social URLs, usernames, phone numbers, or other fields unless explicitly instructed.
3. Output ONLY ONE strict JSON object with the exact operations needed.
4. For text replacements, "match" MUST be an exact substring from the document preview below.
${isSlides ? '5. Do NOT expand slides; only apply text/image edits.' : expandPages > 0 ? `5. Also expand the document by ${expandPages} pages (~${expandPages * 220} words) in "expand_paragraphs" (an array of well-written academic Uzbek paragraphs matching the document topic, to be inserted before Conclusion/References).` : '5. Do NOT add extra paragraphs ("expand_paragraphs": []).'}

DOCUMENT PREVIEW (numbered paragraphs/slides):
${docPreview.slice(0, 12000)}

${mediaList.length ? `EMBEDDED IMAGES:\n${mediaList.map((m, i) => `IMG_${i + 1}: ${m}`).join('\n')}` : 'No embedded images.'}

USER EDIT INSTRUCTIONS:
${instructions}

JSON SHAPE:
{
  "ops": [
    {"op": "replace_text", "match": "exact text to find", "replacement": "new text"},
    {"op": "delete_text", "match": "exact text or paragraph snippet to remove"},
    {"op": "replace_image", "imageIndex": 1, "newImageIndex": 1},
    {"op": "delete_image", "imageIndex": 1}
  ],
  "expand_paragraphs": []
}`;
}

async function planOperations(docPreview, mediaList, instructions, expandPages, isSlides, jobDir) {
  const prompt = buildOpsPrompt(docPreview, mediaList, instructions, expandPages, isSlides);
  return ask(prompt, {
    jobDir,
    tag: 'editops',
    timeoutSec: 90,
    hedgeS: 45,
    maxLaunch: 3,
    accept: text => {
      const j = parseJson(text);
      if (!j || !Array.isArray(j.ops)) throw new Error('editops: invalid JSON');
      return { value: j, complete: true };
    },
  });
}

function replaceTextInXmlParagraphs(xml, matchText, replacementText) {
  if (!matchText) return { xml, count: 0 };
  const target = matchText.trim();
  const repl = uz(replacementText || '');
  const escapedTarget = escXml(target);
  if (xml.includes(escapedTarget)) {
    return { xml: xml.split(escapedTarget).join(escXml(repl)), count: 1 };
  }
  const pTag = xml.includes('<w:p') ? 'w:p' : 'a:p';
  const tTag = xml.includes('<w:t') ? 'w:t' : 'a:t';
  const pRe = new RegExp(`<${pTag}\\b[^>]*>[\\s\\S]*?<\\/${pTag}>`, 'g');
  let count = 0;
  const normTarget = target.replace(/\s+/g, ' ').toLowerCase();
  const out = xml.replace(pRe, pXml => {
    const plain = [...pXml.matchAll(new RegExp(`<${tTag}[^>]*>([\\s\\S]*?)<\\/${tTag}>`, 'g'))]
      .map(m => decodeXml(m[1])).join('');
    let newPlain = null;
    if (plain.includes(target)) {
      newPlain = plain.split(target).join(repl);
    } else {
      const idx = plain.toLowerCase().indexOf(target.toLowerCase());
      if (idx !== -1) {
        newPlain = plain.slice(0, idx) + repl + plain.slice(idx + target.length);
      } else if (plain.replace(/\s+/g, ' ').trim().toLowerCase().includes(normTarget)) {
        newPlain = plain.replace(/\s+/g, ' ').trim().replace(new RegExp(normTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), repl);
      }
    }
    if (newPlain === null) return pXml;
    count++;
    let first = true;
    return pXml.replace(new RegExp(`(<${tTag}[^>]*>)([\\s\\S]*?)(<\\/${tTag}>)`, 'g'), (m, a, b, c) => {
      if (first) { first = false; return `${a}${escXml(newPlain)}${c}`; }
      return `${a}${c}`;
    });
  });
  return { xml: out, count };
}

function deleteParagraphMatching(xml, matchText) {
  if (!matchText) return xml;
  const target = matchText.trim();
  const pTag = xml.includes('<w:p') ? 'w:p' : 'a:p';
  const tTag = xml.includes('<w:t') ? 'w:t' : 'a:t';
  const pRe = new RegExp(`<${pTag}\\b[^>]*>[\\s\\S]*?<\\/${pTag}>`, 'g');
  return xml.replace(pRe, pXml => {
    const plain = [...pXml.matchAll(new RegExp(`<${tTag}[^>]*>([\\s\\S]*?)<\\/${tTag}>`, 'g'))]
      .map(m => decodeXml(m[1])).join('');
    return plain.includes(target) ? '' : pXml;
  });
}

async function editDocx(srcPath, userImages, instructions, expandPages, outDocxPath, jobDir) {
  const zip = await JSZip.loadAsync(fs.readFileSync(srcPath));
  let docXml = await zip.file('word/document.xml').async('string');

  const paras = [...docXml.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)]
    .map((m, i) => {
      const txt = [...m[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map(t => decodeXml(t[1])).join('').trim();
      return txt ? `[P${i}] ${txt}` : '';
    }).filter(Boolean);

  const mediaFiles = Object.keys(zip.files).filter(f => /^word\/media\//i.test(f)).sort();
  const planOps = await planOperations(paras.join('\n'), mediaFiles, instructions, expandPages, false, jobDir);
  let applied = 0;

  for (const op of (planOps.ops || [])) {
    if (op.op === 'replace_text') {
      const r = replaceTextInXmlParagraphs(docXml, op.match, op.replacement);
      docXml = r.xml;
      applied += r.count;
    } else if (op.op === 'delete_text') {
      docXml = deleteParagraphMatching(docXml, op.match);
    } else if (op.op === 'replace_image' && mediaFiles.length && userImages.length) {
      const targetMedia = mediaFiles[(op.imageIndex || 1) - 1] || mediaFiles[0];
      const newImg = userImages[(op.newImageIndex || 1) - 1] || userImages[0];
      if (targetMedia && newImg && fs.existsSync(newImg)) {
        zip.file(targetMedia, fs.readFileSync(newImg));
      }
    } else if (op.op === 'delete_image' && mediaFiles.length) {
      const targetMedia = mediaFiles[(op.imageIndex || 1) - 1];
      if (targetMedia) {
        const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
        if (relsXml) {
          const base = path.basename(targetMedia);
          const relM = new RegExp(`Id="(rId\\d+)"[^>]*Target="[^"]*${base.replace(/\./g, '\\.')}"`, 'i').exec(relsXml);
          if (relM) {
            const rId = relM[1];
            docXml = docXml.replace(new RegExp(`<w:drawing>[\\s\\S]*?${rId}[\\s\\S]*?</w:drawing>`, 'g'), '');
          }
        }
      }
    }
  }

  // Optional page expansion (500 so'm / page): insert academic paragraphs before Xulosa or </w:body>
  const expParas = Array.isArray(planOps.expand_paragraphs) ? planOps.expand_paragraphs.filter(Boolean) : [];
  if (expandPages > 0 && expParas.length) {
    const expXml = expParas.map(p =>
      `<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="709"/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${escXml(uz(p))}</w:t></w:r></w:p>`
    ).join('');

    const xulosaIdx = docXml.search(/<w:p\b[^>]*>(?:(?!<\/w:p>).)*(?:XULOSA|FOYDALANILGAN ADABIYOTLAR)/i);
    if (xulosaIdx !== -1) {
      docXml = docXml.slice(0, xulosaIdx) + expXml + docXml.slice(xulosaIdx);
    } else {
      docXml = docXml.replace('</w:body>', expXml + '</w:body>');
    }
  }

  zip.file('word/document.xml', docXml);
  console.log(`[edit] docx ops=${(planOps.ops || []).length} applied=${applied} instructions=${JSON.stringify(instructions.slice(0, 120))}`);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outDocxPath, outBuf);
  return outDocxPath;
}

async function editPptx(srcPath, userImages, instructions, outPptxPath, jobDir) {
  const zip = await JSZip.loadAsync(fs.readFileSync(srcPath));
  const slideNames = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));

  const preview = [];
  for (const sName of slideNames) {
    const sXml = await zip.file(sName).async('string');
    const paras = [...sXml.matchAll(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g)]
      .map(pm => [...pm[0].matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map(t => decodeXml(t[1])).join('').trim())
      .filter(Boolean);
    preview.push(`[${path.basename(sName)}] ${paras.join(' | ')}`);
  }
  const mediaFiles = Object.keys(zip.files).filter(f => /^ppt\/media\//i.test(f)).sort();
  const planOps = await planOperations(preview.join('\n'), mediaFiles, instructions, 0, true, jobDir);
  let applied = 0;

  for (const op of (planOps.ops || [])) {
    if (op.op === 'replace_text' || op.op === 'delete_text') {
      for (const sName of slideNames) {
        let sXml = await zip.file(sName).async('string');
        if (op.op === 'replace_text') {
          const r = replaceTextInXmlParagraphs(sXml, op.match, op.replacement);
          sXml = r.xml;
          applied += r.count;
        } else {
          const before = sXml;
          sXml = deleteParagraphMatching(sXml, op.match);
          if (sXml !== before) applied++;
        }
        zip.file(sName, sXml);
      }
    } else if (op.op === 'replace_image' && mediaFiles.length && userImages.length) {
      const targetMedia = mediaFiles[(op.imageIndex || 1) - 1] || mediaFiles[0];
      const newImg = userImages[(op.newImageIndex || 1) - 1] || userImages[0];
      if (targetMedia && newImg && fs.existsSync(newImg)) {
        zip.file(targetMedia, fs.readFileSync(newImg));
      }
    } else if (op.op === 'delete_image' && mediaFiles.length) {
      const targetMedia = mediaFiles[(op.imageIndex || 1) - 1];
      if (targetMedia) {
        const base = path.basename(targetMedia);
        for (const sName of slideNames) {
          const relName = sName.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
          const relXml = await zip.file(relName)?.async('string');
          if (!relXml || !relXml.includes(base)) continue;
          const relM = new RegExp(`Id="(rId\\d+)"[^>]*Target="[^"]*${base.replace(/\./g, '\\.')}"`, 'i').exec(relXml);
          if (relM) {
            let sXml = await zip.file(sName).async('string');
            sXml = sXml.replace(new RegExp(`<p:pic>[\\s\\S]*?${relM[1]}[\\s\\S]*?</p:pic>`, 'g'), '');
            zip.file(sName, sXml);
          }
        }
      }
    }
  }

  console.log(`[edit] pptx ops=${(planOps.ops || []).length} applied=${applied} instructions=${JSON.stringify(instructions.slice(0, 120))}`);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outPptxPath, outBuf);
  return outPptxPath;
}

async function editPdfAsDocx(srcPath, instructions, expandPages, outDocxPath, jobDir) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: fs.readFileSync(srcPath) });
  let rawText = '';
  try { rawText = (await parser.getText()).text; } finally { await parser.destroy(); }

  const paras = rawText.split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const preview = paras.map((p, i) => `[P${i}] ${p}`).join('\n');
  const planOps = await planOperations(preview, [], instructions, expandPages, false, jobDir);

  let editedParas = [...paras];
  for (const op of (planOps.ops || [])) {
    if (op.op === 'replace_text' && op.match) {
      editedParas = editedParas.map(p => p.includes(op.match) ? p.replace(op.match, uz(op.replacement || '')) : p);
    } else if (op.op === 'delete_text' && op.match) {
      editedParas = editedParas.filter(p => !p.includes(op.match));
    }
  }

  const expParas = Array.isArray(planOps.expand_paragraphs) ? planOps.expand_paragraphs.filter(Boolean) : [];
  if (expandPages > 0 && expParas.length) {
    const idx = editedParas.findIndex(p => /XULOSA|FOYDALANILGAN ADABIYOTLAR/i.test(p));
    if (idx !== -1) editedParas.splice(idx, 0, ...expParas.map(uz));
    else editedParas.push(...expParas.map(uz));
  }

  const ch = editedParas.map((p, i) => D.P(p, { size: 26, align: i === 0 ? 'c' : 'j', bold: i === 0, line: 360, after: 120 }));
  const buf = await D.toBuffer(D.makeDoc(ch, { size: 26, title: 'Tahrirlangan hujjat' }));
  fs.writeFileSync(outDocxPath, buf);
  return outDocxPath;
}

async function build(plan, jobDir, jobId) {
  const outDir = path.join(jobDir, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const { docs, images } = getUploadedFiles(jobDir);
  if (!docs.length) throw new Error('Tahrirlash uchun hujjat (.docx, .pdf yoki .pptx) biriktirilmagan.');

  const srcFile = docs[0];
  const ext = path.extname(srcFile).toLowerCase();
  const baseName = path.basename(srcFile, ext).replace(/_tahrir$/, '') + '_tahrir';
  const instructions = plan.details || plan.edit_instructions || plan.topic || '';
  const expandPages = ext === '.pptx' ? 0 : Math.max(0, parseInt(plan.expand_pages || 0, 10) || 0);

  if (ext === '.pptx') {
    const outPptx = path.join(outDir, baseName + '.pptx');
    await editPptx(srcFile, images, instructions, outPptx, jobDir);
    return outPptx;
  }

  if (ext === '.pdf') {
    const { editPdfInPlace } = require('./edit-pdf');
    const outPdf = path.join(outDir, baseName + '.pdf');
    await editPdfInPlace(srcFile, instructions, expandPages, outPdf, jobDir, planOperations);
    return outPdf;
  }

  const outDocx = path.join(outDir, baseName + '.docx');
  await editDocx(srcFile, images, instructions, expandPages, outDocx, jobDir);

  const { convertDocxToPdf } = require('./index');
  const pdfFile = await convertDocxToPdf(outDocx);
  return pdfFile || outDocx;
}

module.exports = { build, editDocx, editPptx, replaceTextInXmlParagraphs };
