'use strict';

const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');
const { isDummyText, analyzeSlide } = require('./template-utils');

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
 * Prunes the PPTX archive down to exact `wantCount` slides, selects the best matching slides,
 * fills them with the generated presentation content, and removes all excess slides.
 */
async function buildFromTemplate(templatePath, content, plan, outPath) {
  const buf = fs.readFileSync(templatePath);
  const zip = await JSZip.loadAsync(buf);

  const presXml = await zip.file('ppt/presentation.xml').async('text');
  const relsXml = await zip.file('ppt/_rels/presentation.xml.rels').async('text');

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

  const sldIdMatches = [...presXml.matchAll(/<p:sldId[^>]+id="(\d+)"[^>]+r:id="([^"]+)"\s*\/>/g)];
  const totalSlides = sldIdMatches.length;

  // 1. Analyze every slide in the template
  const slideInfos = [];
  for (let i = 0; i < totalSlides; i++) {
    const sld = sldIdMatches[i];
    const sp = rIdToSlide.get(sld[2]);
    const xml = await zip.file(sp).async('text');
    const info = analyzeSlide(xml, i);
    info.sld = sld;
    info.sp = sp;
    slideInfos.push(info);
  }

  // Slide count from plan
  let wantCount = 10;
  if (typeof plan.size === 'number' && plan.size > 0) wantCount = plan.size;
  else if (typeof plan.size === 'string') {
    const num = parseInt(plan.size.replace(/[^\d]/g, ''), 10);
    if (!isNaN(num) && num >= 5 && num <= 30) wantCount = num;
  }
  wantCount = Math.min(wantCount, totalSlides);

  // 2. Select the best slides:
  // - Cover
  const coverSlide = slideInfos[0];
  // - Agenda
  let agendaSlide = slideInfos.find(s => s.index > 0 && s.index < 4 && s.isAgenda);
  if (!agendaSlide) agendaSlide = slideInfos[1];

  // - Thank You (must be true thank you, never icons)
  let thankSlide = null;
  for (let i = totalSlides - 1; i >= 0; i--) {
    if (slideInfos[i].isThank && !slideInfos[i].isIcon) {
      thankSlide = slideInfos[i];
      break;
    }
  }
  if (!thankSlide) thankSlide = slideInfos[totalSlides - 1];

  // - Candidate middle slides
  const candidateMiddle = slideInfos.filter(s => 
    s.index > agendaSlide.index && 
    s.index < thankSlide.index && 
    !s.isIcon && 
    !s.isThank && 
    s.score > 0
  );

  const neededMiddle = Math.max(0, wantCount - 3);
  const pickedMiddle = [];
  if (candidateMiddle.length <= neededMiddle) {
    pickedMiddle.push(...candidateMiddle);
  } else {
    const step = candidateMiddle.length / neededMiddle;
    for (let k = 0; k < neededMiddle; k++) {
      const idx = Math.min(candidateMiddle.length - 1, Math.floor(k * step));
      pickedMiddle.push(candidateMiddle[idx]);
    }
  }

  const chosen = [coverSlide, agendaSlide, ...pickedMiddle, thankSlide];
  while (chosen.length > wantCount) chosen.splice(chosen.length - 2, 1);

  // 3. Prune unused slides
  const keptRIds = new Set(chosen.map(s => s.sld[2]));
  const keptSlidePaths = new Set(chosen.map(s => s.sp));
  const keptSldIdElements = chosen.map(s => `<p:sldId id="${s.sld[1]}" r:id="${s.sld[2]}"/>`);

  zip.file('ppt/presentation.xml', presXml.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${keptSldIdElements.join('')}</p:sldIdLst>`));

  let updatedRelsXml = relsXml;
  for (const [rId] of rIdToSlide.entries()) {
    if (!keptRIds.has(rId)) {
      updatedRelsXml = updatedRelsXml.replace(new RegExp(`<Relationship[^>]+Id="${rId}"[^>]*\\/>`, 'g'), '');
    }
  }
  zip.file('ppt/_rels/presentation.xml.rels', updatedRelsXml);

  const ctXml = await zip.file('[Content_Types].xml').async('text');
  let updatedCtXml = ctXml;

  zip.forEach((relPath) => {
    if (relPath.startsWith('ppt/slides/slide') && relPath.endsWith('.xml') && !relPath.includes('_rels')) {
      if (!keptSlidePaths.has(relPath)) {
        zip.remove(relPath);
        zip.remove(relPath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels');
        updatedCtXml = updatedCtXml.replace(new RegExp(`<Override[^>]+PartName="/${relPath}"[^>]*\\/>`, 'g'), '');
      }
    }
  });
  zip.file('[Content_Types].xml', updatedCtXml);

  // 4. Content Population
  const titleText = plan.title || plan.topic || "Taqdimot";
  const subtitleText = `Mavzu: ${plan.topic || plan.title || ''}\nTayyorladi: Talaba · Toshkent — 2026`;
  const rawOutline = plan.outline || [];
  const outlineItems = rawOutline.map(o => typeof o === 'string' ? o : (o.title || o.text || '')).filter(Boolean);
  if (!outlineItems.length) {
    outlineItems.push(
      "1. Kirish va asosiy tushunchalar",
      "2. Rivojlanish bosqichlari va tahlil",
      "3. Amaliyotga joriy etish yo'llari",
      "4. Samaradorlik ko'rsatkichlari",
      "5. Xulosa va amaliy tavsiyalar"
    );
  }

  const contentSlides = (content && Array.isArray(content.slides)) ? content.slides : [];

  for (let k = 0; k < chosen.length; k++) {
    const sInfo = chosen[k];
    const sFile = zip.file(sInfo.sp);
    if (!sFile) continue;

    let sXml = await sFile.async('text');

    // Strip watermarks ONLY inside <a:t>...</a:t> tags
    sXml = sXml.replace(/(<a:t[^>]*>)[^<]*free-powerpoint-templates-design\.com[^<]*(<\/a:t>)/gi, '$1$2');
    sXml = sXml.replace(/(<a:t[^>]*>)[^<]*www\.[^<]*(<\/a:t>)/gi, '$1$2');
    sXml = sXml.replace(/(<a:t[^>]*>)[^<]*Free\s*PPT\s*Templates[^<]*(<\/a:t>)/gi, '$1$2');

    if (k === 0) {
      // Cover slide: hide ALLPPT vector badge and watermark URL
      sXml = sXml.replace(/(<p:cNvPr[^>]*name="자유형: 도형 20"[\s\S]*?)<a:solidFill>[\s\S]*?<\/a:solidFill>/i, '$1<a:noFill/>');
      sXml = sXml.replace(/(<a:t[^>]*>)[^<]*free-powerpoint-templates-design\.com[^<]*(<\/a:t>)/gi, '$1$2');
      
      // Replace main title and subtitle with fitted font sizes
      sXml = sXml.replace(/(<a:t[^>]*>)(?:Free\s*|Corporate\s*|Business\s*|Strategy\s*|Leadership\s*|Title\s*|Presentation\s*|Modern\s*|Creative\s*)[^<]*(<\/a:t>)/i, `$1${titleText}$2`);
      sXml = sXml.replace(/(<a:t[^>]*>)(?:PPT Templates|Templates)[^<]*(<\/a:t>)/gi, '$1$2');
      sXml = sXml.replace(/(<a:t[^>]*>)[^<]*Insert the Subtitle[^<]*(<\/a:t>)/i, `$1${subtitleText}$2`);
      sXml = sXml.replace(/sz="5400"/g, 'sz="3400"');
    } else if (k === 1) {
      // Agenda slide: replace title
      sXml = sXml.replace(/(<a:t[^>]*>)(Agenda Style|Agenda|Contents|Table of Contents)(<\/a:t>)/i, `$1MUNDARIJA (REJA)$3`);
      
      // Replace SubTitle with concise 1-word section headers
      const sectionHeaders = ["KIRISH", "TAHLIL", "XULOSA"];
      let secIdx = 0;
      sXml = sXml.replace(/(<a:t[^>]*>)SubTitle(<\/a:t>)/gi, (m, p1, p2) => {
        if (secIdx < sectionHeaders.length) {
          return `${p1}${sectionHeaders[secIdx++]}${p2}`;
        }
        return `${p1}${p2}`;
      });

      // Replace items with outline points
      let itIdx = 0;
      sXml = sXml.replace(/(<a:t[^>]*>)([^<]*(?:Easy to change colors|Modern PowerPoint|Get a modern|Lorem ipsum)[^<]*)(<\/a:t>)/gi, (m, p1, p2, p3) => {
        if (itIdx < outlineItems.length) {
          return `${p1}${outlineItems[itIdx++]}${p3}`;
        }
        return `${p1}${p3}`;
      });
    } else if (k === chosen.length - 1) {
      // Thank you slide: set font size to 2600 so it fits in 1 clean line
      sXml = sXml.replace(/sz="6000"/g, 'sz="2600"');
      sXml = sXml.replace(/(<a:t[^>]*>)(THANK YOU|Thank You|Questions|The End)(<\/a:t>)/gi, `$1E'tiboringiz uchun rahmat!$3`);
      sXml = sXml.replace(/(<a:t[^>]*>)[^<]*Insert the Subtitle[^<]*(<\/a:t>)/gi, `$1Savollar va takliflar uchun rahmat · Toshkent — 2026$2`);
    } else {
      // Middle content slide
      const cSlide = contentSlides[k] || contentSlides[k - 1] || {};
      const slideTitle = cSlide.title || `${k}-qism: Asosiy tahlil`;

      // Scale title font size down to 2400 (24pt) so long titles never overflow into slide body
      sXml = sXml.replace(/(<a:pPr[^>]*>[\s\S]*?<a:rPr[^>]*sz=")(\d+)("[\s\S]*?<a:t[^>]*>[^<]*(?:Infographic|Timeline|Column|Portfolio|Style)[^<]*<\/a:t>)/gi, (m, p1, oldSz, p3) => {
        return `${p1}2400${p3}`;
      });

      // Replace slide title
      sXml = sXml.replace(/(<a:t[^>]*>)([^<]*(?:Infographic Style|Timeline Style|Our Team Style|Portfolio Presentation|Column\s*Style|Columns\s*Style|Simple Portfolio|AWESOME\s*POWERPOINT|Style|Simple Desktop)[^<]*)(<\/a:t>)/i, `$1${slideTitle}$3`);

      // Points to inject
      const points = [];
      if (Array.isArray(cSlide.bullets)) points.push(...cSlide.bullets);
      if (Array.isArray(cSlide.points)) points.push(...cSlide.points);
      if (cSlide.body) points.push(cSlide.body);

      if (!points.length) {
        points.push(
          `${slideTitle}: asosiy omillar va yo'nalishlar`,
          "Jarayonlarni optimallashtirish va samaradorlikni oshirish",
          "Kutilayotgan natijalar va iqtisodiy foyda"
        );
      }

      let ptIdx = 0;
      sXml = sXml.replace(/(<a:t[^>]*>)([^<]*(?:Get a modern PowerPoint|I hope and I believe|You can simply impress|Lorem ipsum|CU USU AGAM|EASY TO CHANGE)[^<]*)(<\/a:t>)/gi, (m, p1, p2, p3) => {
        if (ptIdx < points.length) {
          const pt = typeof points[ptIdx] === 'string' ? points[ptIdx] : (points[ptIdx].text || points[ptIdx].title || '');
          ptIdx++;
          return `${p1}${pt}${p3}`;
        }
        return `${p1}${p3}`;
      });

      let lblIdx = 0;
      sXml = sXml.replace(/(<a:t[^>]*>)(Contents Title|Contents_Here|Contents Here|Your Text\s*Here|Content\s*Here|Text Here)(<\/a:t>)/gi, (m, p1, p2, p3) => {
        if (lblIdx < points.length) {
          const pt = typeof points[lblIdx] === 'string' ? points[lblIdx] : (points[lblIdx].title || points[lblIdx].text || '');
          lblIdx++;
          const short = pt.split(/[:.—]/)[0].trim().slice(0, 35);
          return `${p1}${short}${p3}`;
        }
        return `${p1}${p3}`;
      });
    }

    // Universal sweep: remove any remaining dummy text anywhere in the slide
    sXml = sXml.replace(/<a:t[^>]*>([^<]+)<\/a:t>/g, (m, text) => {
      if (isDummyText(text)) {
        return m.replace(text, '');
      }
      return m;
    });

    zip.file(sInfo.sp, sXml);
  }

  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outPath, outBuf);
  console.log(`[template-engine] Built ${chosen.length}-slide presentation from ${path.basename(templatePath)} -> ${outPath} (${(outBuf.length / 1024 / 1024).toFixed(2)} MB)`);
  return outPath;
}

module.exports = {
  findTemplate,
  getManifest,
  buildFromTemplate,
  TEMPLATES_ROOT
};
