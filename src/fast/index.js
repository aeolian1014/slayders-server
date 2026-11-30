'use strict';
// src/fast/index.js — fast presentation pipeline: content (1 call) -> pictures (parallel) -> own renderer.

const fs = require('node:fs');
const path = require('node:path');
const { writeContent } = require('./content');
const { makePictures, writeImagePrompts } = require('./pictures');
const { renderDeck } = require('./render-pptx');

const PICTURE_DEADLINE_S = 130; // stop waiting for pictures this long after the job started

const safeName = t => String(t || 'Taqdimot').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'Taqdimot';

/** @returns {Promise<string>} absolute path of the .pptx */
async function makeFastPresentation(plan, jobDir, jobId, attachText = '') {
  const t0 = Date.now(), sec = t => Math.round((Date.now() - t) / 1000);
  const out = path.join(jobDir, 'out');
  fs.mkdirSync(out, { recursive: true });

  const deadline = t0 + PICTURE_DEADLINE_S * 1000;
  // pictures start at second 0 (own tiny prompt call) while the content is being written
  const picsP = writeImagePrompts(plan, jobDir).then(list => (list ? makePictures(list, jobDir, deadline) : null)).catch(() => null);
  const content = await writeContent(plan, jobDir, attachText);
  const tContent = sec(t0);
  fs.writeFileSync(path.join(jobDir, 'content.json'), JSON.stringify(content, null, 1));

  const tp = Date.now();
  let pictures = await picsP;
  
  pictures = pictures || {};
  const tPics = sec(tp);

  const tr = Date.now();
  // PPTX templates disabled for now per user request (preserved in repo for future work)
  const USE_PPTX_TEMPLATES = false;
  const tmplEngine = require('./template-engine');
  const tmplKey = USE_PPTX_TEMPLATES ? (plan.templateId || plan.template) : null;
  const tmplInfo = (tmplKey && tmplKey !== 'ai_auto' && tmplKey !== 'auto') ? tmplEngine.findTemplate(tmplKey) : null;

  if (tmplInfo) {
    const tmplFile = path.join(tmplEngine.TEMPLATES_ROOT, '..', tmplInfo.relPptxPath);
    if (fs.existsSync(tmplFile)) {
      const file = path.join(out, safeName(plan.title || plan.topic) + '.pptx');
      await tmplEngine.buildFromTemplate(tmplFile, content, plan, file);
      console.log(`[fast] job ${jobId}: built using template ${tmplInfo.fileName} in ${sec(t0)}s`);
      return file;
    }
  }

  const buf = await renderDeck(content, plan, pictures, jobId);
  const file = path.join(out, safeName(plan.title || plan.topic) + '.pptx');
  fs.writeFileSync(file, buf);
  console.log(`[fast] job ${jobId}: content ${tContent}s, pictures +${tPics}s after content (${Object.keys(pictures).length}/6), render ${sec(tr)}s, total ${sec(t0)}s`);
  return file;
}


const DOC_BUILDERS = {
  referat: () => require('./paper'), mustaqil_ish: () => require('./paper'), boshqa: () => require('./paper'),
  test: () => require('./test'), krossvord: () => require('./crossword'), esse: () => require('./esse'),
  swot: () => require('./swot'), t_chizma: () => require('./tchart'),
  mini_esse: () => require('./esse'), asoslangan_esse: () => require('./esse'),
};
const FAST_DOC_KINDS = Object.keys(DOC_BUILDERS);

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);
const PDF_PS1 = path.join(__dirname, '..', '..', 'kit', 'docx2pdf.ps1');

async function convertDocxToPdf(docxPath) {
  const pdfPath = docxPath.replace(/\.docx$/i, '.pdf');
  try {
    await execFileAsync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PDF_PS1, '-InputPath', docxPath, '-OutputPath', pdfPath], { timeout: 40000 });
    if (fs.existsSync(pdfPath) && fs.statSync(pdfPath).size > 1000) {
      return pdfPath;
    }
  } catch (err) {
    console.error('[fast] docx to pdf conversion failed:', err.message);
  }
  return null;
}

/** Word documents (all non-presentation kinds). Converted automatically to PDF. @returns {Promise<string>} */
async function makeFastDocument(plan, jobDir, jobId, attachText = '') {
  const t0 = Date.now();
  const kind = plan.kind === 'boshqa' ? 'mustaqil_ish' : plan.kind;
  const mod = DOC_BUILDERS[plan.kind];
  if (!mod) throw new Error('no fast builder for ' + plan.kind);
  const out = path.join(jobDir, 'out');
  fs.mkdirSync(out, { recursive: true });
  const { buf, stats } = await mod().build(plan, jobDir, attachText, kind);
  const docxFile = path.join(out, safeName(plan.title || plan.topic) + '.docx');
  fs.writeFileSync(docxFile, buf);
  const pdfFile = await convertDocxToPdf(docxFile);
  const finalFile = pdfFile || docxFile;
  console.log(`[fast] job ${jobId}: ${kind} done in ${Math.round((Date.now() - t0) / 1000)}s ${pdfFile ? '(PDF ready)' : '(DOCX)'}`);
  return finalFile;
}

module.exports = { makeFastPresentation, makeFastDocument, convertDocxToPdf, FAST_DOC_KINDS };
