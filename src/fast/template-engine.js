'use strict';

const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

const TEMPLATES_ROOT = path.join(__dirname, '..', '..', 'templates');
const MANIFEST_PATH = path.join(TEMPLATES_ROOT, 'manifest.json');

let _manifest = null;
function getManifest() {
  if (!_manifest && fs.existsSync(MANIFEST_PATH)) {
    try {
      _manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    } catch { _manifest = []; }
  }
  return _manifest || [];
}

function findTemplate(templateId) {
  const m = getManifest();
  return m.find(t => t.id === templateId) || null;
}

/**
 * Prunes the PPTX archive down to exact `keepCount` slides, selects the best matching slides,
 * fills them with the generated presentation content, and removes all excess slides.
 *
 * @param {string} templatePath absolute path to the master .pptx template
 * @param {object} content generated presentation content { slides: [...] }
 * @param {object} plan proposed plan with title, topic, size
 * @param {string} outPath destination file path
 */
async function buildFromTemplate(templatePath, content, plan, outPath) {
  const buf = fs.readFileSync(templatePath);
  const zip = await JSZip.loadAsync(buf);

  const presXml = await zip.file('ppt/presentation.xml').async('text');
  const relsXml = await zip.file('ppt/_rels/presentation.xml.rels').async('text');

  // Map rId -> slide file path (e.g. "ppt/slides/slide1.xml")
  const rIdToSlide = new Map();
  const relRegex = /<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"/g;
  let rm;
  while ((rm = relRegex.exec(relsXml)) !== null) {
    if (rm[2].includes('slides/slide')) {
      const slidePath = rm[2].startsWith('/')
        ? rm[2].slice(1)
        : (rm[2].startsWith('slides/') ? 'ppt/' + rm[2] : 'ppt/slides/' + rm[2].split('/').pop());
      rIdToSlide.set(rm[1], slidePath);
    }
  }

  // Find all sldId in presentation order
  const sldIdMatches = [...presXml.matchAll(/<p:sldId[^>]+id="(\d+)"[^>]+r:id="([^"]+)"\s*\/>/g)];
  const totalSlides = sldIdMatches.length;

  // Determine slide count: default 10, or parse from plan
  let wantCount = 10;
  if (typeof plan.size === 'number' && plan.size > 0) wantCount = plan.size;
  else if (typeof plan.size === 'string') {
    const num = parseInt(plan.size.replace(/[^\d]/g, ''), 10);
    if (!isNaN(num) && num >= 5 && num <= 40) wantCount = num;
  }
  wantCount = Math.min(wantCount, totalSlides);

  // Intelligently pick the best `wantCount` slides:
  // 1. Index 0: Title Cover
  // 2. Index 2 (or 1): Agenda / Contents
  // 3. Middle slides: diverse selection across the template
  // 4. Index totalSlides - 1: Conclusion / Thank you
  const chosenIndices = [];
  chosenIndices.push(0); // Cover

  if (wantCount > 1 && totalSlides > 2) {
    chosenIndices.push(2); // Agenda
  }

  const neededMiddle = wantCount - chosenIndices.length - (wantCount > 2 ? 1 : 0);
  if (neededMiddle > 0) {
    const available = [];
    for (let i = 3; i < totalSlides - 1; i++) available.push(i);
    const step = available.length / neededMiddle;
    for (let k = 0; k < neededMiddle; k++) {
      const idx = available[Math.min(available.length - 1, Math.floor(k * step))];
      if (!chosenIndices.includes(idx)) chosenIndices.push(idx);
    }
    // Fill if any slots remain
    for (let i = 3; i < totalSlides - 1 && chosenIndices.length < wantCount - 1; i++) {
      if (!chosenIndices.includes(i)) chosenIndices.push(i);
    }
  }

  if (wantCount > 2 && !chosenIndices.includes(totalSlides - 1)) {
    chosenIndices.push(totalSlides - 1);
  }

  chosenIndices.sort((a, b) => a - b);
  while (chosenIndices.length > wantCount) chosenIndices.pop();

  const keptRIds = new Set();
  const keptSlidePaths = new Set();
  const keptSldIdElements = [];

  for (const idx of chosenIndices) {
    const sld = sldIdMatches[idx];
    keptRIds.add(sld[2]);
    const sp = rIdToSlide.get(sld[2]);
    if (sp) keptSlidePaths.add(sp);
    keptSldIdElements.push(`<p:sldId id="${sld[1]}" r:id="${sld[2]}"/>`);
  }

  // 1. Update presentation.xml
  const newSldIdLst = `<p:sldIdLst>${keptSldIdElements.join('')}</p:sldIdLst>`;
  const updatedPresXml = presXml.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, newSldIdLst);
  zip.file('ppt/presentation.xml', updatedPresXml);

  // 2. Update presentation.xml.rels
  let updatedRelsXml = relsXml;
  for (const [rId] of rIdToSlide.entries()) {
    if (!keptRIds.has(rId)) {
      const regex = new RegExp(`<Relationship[^>]+Id="${rId}"[^>]*\\/>`, 'g');
      updatedRelsXml = updatedRelsXml.replace(regex, '');
    }
  }
  zip.file('ppt/_rels/presentation.xml.rels', updatedRelsXml);

  // 3. Update [Content_Types].xml and remove deleted slides from zip
  const ctXml = await zip.file('[Content_Types].xml').async('text');
  let updatedCtXml = ctXml;

  zip.forEach((relPath) => {
    if (relPath.startsWith('ppt/slides/slide') && relPath.endsWith('.xml') && !relPath.includes('_rels')) {
      if (!keptSlidePaths.has(relPath)) {
        zip.remove(relPath);
        const relsSubPath = relPath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
        zip.remove(relsSubPath);
        const partName = '/' + relPath;
        const ctRegex = new RegExp(`<Override[^>]+PartName="${partName}"[^>]*\\/>`, 'g');
        updatedCtXml = updatedCtXml.replace(ctRegex, '');
      }
    }
  });
  zip.file('[Content_Types].xml', updatedCtXml);

  // 4. Content population: inject generated topic into the kept slides
  const contentSlides = (content && Array.isArray(content.slides)) ? content.slides : [];
  const titleText = plan.title || plan.topic || 'Taqdimot';
  const subtitleText = `Mavzu: ${plan.topic || plan.title || ''}\nTayyorladi: Talaba · Toshkent — 2026`;

  for (let k = 0; k < chosenIndices.length; k++) {
    const sld = sldIdMatches[chosenIndices[k]];
    const sp = rIdToSlide.get(sld[2]);
    if (!sp) continue;

    const sFile = zip.file(sp);
    if (!sFile) continue;

    let sXml = await sFile.async('text');

    // Remove any website watermark
    sXml = sXml.replace(/https?:\/\/[a-zA-Z0-9.-]*free-powerpoint-templates-design\.com[^\s<"]*/gi, '');
    sXml = sXml.replace(/www\.free-powerpoint-templates-design\.com/gi, '');
    sXml = sXml.replace(/Free\s*PPT\s*Templates/gi, '');

    if (k === 0) {
      // Title Cover slide
      // Replace main title placeholders
      sXml = sXml.replace(/(<a:t[^>]*>)(.*?Insert the Subtitle.*?|.*?Presentation.*?)(<\/a:t>)/i, `$1${subtitleText}$3`);
      sXml = sXml.replace(/(<a:t[^>]*>)(.*?Corporate.*?|.*?Leadership.*?|.*?Business.*?|.*?Title.*?)(<\/a:t>)/i, `$1${titleText}$3`);
    } else if (k === 1) {
      // Agenda / Reja slide
      sXml = sXml.replace(/(<a:t[^>]*>)(AGENDA|Contents|Table of Contents)(<\/a:t>)/i, `$1MUNDARIJA (REJA)$3`);
      // If plan has outline or sections, inject them
      const outline = plan.outline || (contentSlides[1] && contentSlides[1].bullets) || [];
      if (Array.isArray(outline) && outline.length) {
        let oIdx = 0;
        sXml = sXml.replace(/(<a:t[^>]*>)(Get a modern PowerPoint.*?|I hope and I believe.*?)(<\/a:t>)/gi, (m, p1, p2, p3) => {
          if (oIdx < outline.length) {
            const item = typeof outline[oIdx] === 'string' ? outline[oIdx] : (outline[oIdx].title || outline[oIdx].text || '');
            oIdx++;
            return `${p1}${item}${p3}`;
          }
          return `${p1}${p3}`;
        });
      }
    } else if (k === chosenIndices.length - 1) {
      // Conclusion / Final slide
      sXml = sXml.replace(/(<a:t[^>]*>)(.*?Thank you.*?|.*?Questions.*?|.*?Conclusion.*?)(<\/a:t>)/gi, `$1E'tiboringiz uchun rahmat!$3`);
      sXml = sXml.replace(/(<a:t[^>]*>)(Get a modern PowerPoint.*?)(<\/a:t>)/gi, `$1Xulosa: ${titleText} bo'yicha asosiy tahlil yakunlandi.$3`);
    } else {
      // Regular content slide
      const cSlide = contentSlides[k] || contentSlides[k - 1];
      if (cSlide) {
        const slideTitle = cSlide.title || `${k}-qism: Tahlil va natijalar`;
        // Replace main title on slide
        sXml = sXml.replace(/(<a:t[^>]*>)(.*?Style.*?|.*?Timeline.*?|.*?Process.*?|.*?Analysis.*?|.*?Step.*?)(<\/a:t>)/i, `$1${slideTitle}$3`);

        // Replace bullet descriptions
        const bullets = cSlide.bullets || cSlide.points || [];
        if (bullets.length) {
          let bIdx = 0;
          sXml = sXml.replace(/(<a:t[^>]*>)(Get a modern PowerPoint.*?|VALUE|Lorem ipsum.*?)(<\/a:t>)/gi, (m, p1, p2, p3) => {
            if (bIdx < bullets.length) {
              const b = typeof bullets[bIdx] === 'string' ? bullets[bIdx] : (bullets[bIdx].text || bullets[bIdx].title || '');
              bIdx++;
              return `${p1}${b}${p3}`;
            }
            return `${p1}${p3}`;
          });
        }
      }
    }

    zip.file(sp, sXml);
  }

  // 5. Build and save output file
  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outPath, outBuf);
  console.log(`[template-engine] Built ${wantCount}-slide presentation from ${path.basename(templatePath)} -> ${outPath} (${(outBuf.length / 1024 / 1024).toFixed(2)} MB)`);
  return outPath;
}

module.exports = {
  findTemplate,
  getManifest,
  buildFromTemplate,
  TEMPLATES_ROOT
};
