'use strict';
// src/fast/docx2pdf.js — Pure-JS DOCX-to-PDF renderer using jszip + pdfkit (cross-platform fallback when Word/LibreOffice is unavailable).

const fs = require('node:fs');
const JSZip = require('jszip');
const PDFDocument = require('pdfkit');

const PAGE_W = 595.28; // A4 width in pt
const PAGE_H = 841.89; // A4 height in pt
const ML = 70;         // ~2.5 cm left margin
const MR = 42.5;       // ~1.5 cm right margin
const MT = 56.7;       // ~2.0 cm top margin
const MB = 56.7;       // ~2.0 cm bottom margin
const CW = PAGE_W - ML - MR;

const decodeXml = s => String(s || '')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'");

/** Normalize Unicode characters into safe WinAnsi characters for Type1 Times-Roman. */
const safeWinAnsi = s => String(s || '')
  .replace(/[\u02BB\u2018]/g, '\u2018')
  .replace(/[\u02BC\u2019\u00B4`]/g, '\u2019')
  .replace(/\u2116/g, 'No')
  .replace(/\u2212/g, '-')
  .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, ' ');

function extractAttr(tag, name) {
  const m = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(tag || '');
  return m ? m[1] : null;
}

function parseRuns(pXml) {
  const runs = [];
  // Remove bookmark tags cleanly while preserving hyperlinks and runs
  const cleaned = pXml.replace(/<w:bookmarkStart[^>]*\/>|<w:bookmarkEnd[^>]*\/>/g, '');
  const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;
  let m;
  while ((m = runRe.exec(cleaned)) !== null) {
    const rBody = m[1];
    const rPr = (/<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(rBody) || [])[1] || '';
    const bold = /<w:b(?:\s+w:val="(?:true|1)")?\s*\/>|<w:b\/>/.test(rPr) && !/<w:b\s+w:val="(?:false|0)"\s*\/>/.test(rPr);
    const italic = /<w:i(?:\s+w:val="(?:true|1)")?\s*\/>|<w:i\/>/.test(rPr) && !/<w:i\s+w:val="(?:false|0)"\s*\/>/.test(rPr);
    const szMatch = /<w:sz\s+w:val="(\d+)"/i.exec(rPr);
    const pt = szMatch ? parseInt(szMatch[1], 10) / 2 : null;
    const hasBreak = /<w:br\s+w:type="page"/i.test(rBody);
    const hasTab = /<w:tab\s*\/>/.test(rBody);

    let text = '';
    const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let tm;
    while ((tm = tRe.exec(rBody)) !== null) text += decodeXml(tm[1]);
    if (hasTab && !text) text = '    ';
    if (text || hasBreak) {
      runs.push({ text: safeWinAnsi(text), bold, italic, pt, hasBreak });
    }
  }
  return runs;
}

function parseParagraph(pXml) {
  const pPr = (/<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(pXml) || [])[1] || '';
  const style = extractAttr((/<w:pStyle\b[^>]*>/i.exec(pPr) || [])[0], 'w:val') || '';
  const jc = extractAttr((/<w:jc\b[^>]*>/i.exec(pPr) || [])[0], 'w:val') || '';
  const pageBreakBefore = /<w:pageBreakBefore(?:\s+w:val="(?:true|1)")?\s*\/>|<w:pageBreakBefore\/>/i.test(pPr);
  const isToc = /^TOC/i.test(style);
  const isH1 = style === 'Heading1';
  const isH2 = style === 'Heading2';

  const spTag = (/<w:spacing\b[^>]*>/i.exec(pPr) || [])[0] || '';
  const beforeTw = parseInt(extractAttr(spTag, 'w:before') || '0', 10);
  const afterTw = parseInt(extractAttr(spTag, 'w:after') || '0', 10);
  const indTag = (/<w:ind\b[^>]*>/i.exec(pPr) || [])[0] || '';
  const leftTw = parseInt(extractAttr(indTag, 'w:left') || '0', 10);
  const firstTw = parseInt(extractAttr(indTag, 'w:firstLine') || '0', 10);

  const hasNum = /<w:numPr>/i.test(pPr);
  const runs = parseRuns(pXml);
  const embedIds = [...pXml.matchAll(/<a:blip\b[^>]*r:embed="(rId\d+)"/gi)].map(m => m[1]);

  // Skip TOC instruction field noise if any
  if (/<w:instrText/i.test(pXml) && !runs.some(r => r.text.trim())) {
    return null;
  }

  let align = 'left';
  if (jc === 'center' || isH1) align = 'center';
  else if (jc === 'both') align = 'justify';
  else if (jc === 'right') align = 'right';

  return {
    type: 'p',
    runs,
    embedIds,
    align,
    pageBreakBefore,
    isToc,
    isH1,
    isH2,
    beforePt: Math.min(80, beforeTw / 20),
    afterPt: Math.min(80, afterTw / 20),
    leftPt: Math.min(260, leftTw / 20),
    firstPt: Math.min(40, firstTw / 20),
    hasNum,
  };
}

function parseTable(tblXml) {
  const cols = [...tblXml.matchAll(/<w:gridCol\s+w:w="(\d+)"/gi)].map(m => parseInt(m[1], 10) / 20);
  const rows = [];
  const trRe = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
  let trM;
  while ((trM = trRe.exec(tblXml)) !== null) {
    const cells = [];
    const tcRe = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
    let tcM;
    while ((tcM = tcRe.exec(trM[1])) !== null) {
      const tcBody = tcM[1];
      const shd = (/<w:shd\b[^>]*>/i.exec(tcBody) || [])[0] || '';
      const fill = extractAttr(shd, 'w:fill');
      const paras = [];
      const pRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
      let pM;
      while ((pM = pRe.exec(tcBody)) !== null) {
        const p = parseParagraph(pM[0]);
        if (p) paras.push(p);
      }
      cells.push({ fill: fill && fill !== 'auto' ? fill : null, paras });
    }
    if (cells.length) rows.push(cells);
  }
  return { type: 'table', cols, rows };
}

function parseBodyBlocks(docXml) {
  const bodyM = /<w:body>([\s\S]*)<\/w:body>/.exec(docXml);
  const body = bodyM ? bodyM[1] : docXml;
  const blocks = [];
  let pos = 0;
  while (pos < body.length) {
    const nextP = body.indexOf('<w:p', pos);
    const nextT = body.indexOf('<w:tbl', pos);
    if (nextP === -1 && nextT === -1) break;
    if (nextT !== -1 && (nextP === -1 || nextT < nextP)) {
      const endT = body.indexOf('</w:tbl>', nextT);
      if (endT === -1) break;
      blocks.push(parseTable(body.slice(nextT, endT + 8)));
      pos = endT + 8;
    } else {
      // Match <w:p> or <w:p ...>
      const ch = body[nextP + 4];
      if (ch !== '>' && ch !== ' ' && ch !== '/') { pos = nextP + 4; continue; }
      const endP = body.indexOf('</w:p>', nextP);
      const selfP = body.indexOf('/>', nextP);
      const openEnd = body.indexOf('>', nextP);
      if (selfP !== -1 && selfP === openEnd - 1) {
        pos = selfP + 2;
        continue;
      }
      if (endP === -1) break;
      const p = parseParagraph(body.slice(nextP, endP + 6));
      if (p) blocks.push(p);
      pos = endP + 6;
    }
  }
  return blocks;
}

const fontFor = (bold, italic) => {
  if (bold && italic) return 'Times-BoldItalic';
  if (bold) return 'Times-Bold';
  if (italic) return 'Times-Italic';
  return 'Times-Roman';
};

async function convertDocxToPdfPureJs(docxPath, pdfPath) {
  const zip = await JSZip.loadAsync(fs.readFileSync(docxPath));
  const docXml = await zip.file('word/document.xml').async('string');
  const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string') || '';
  const relImages = {};
  for (const m of relsXml.matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/gi)) {
    const target = m[2].startsWith('/') ? m[2].slice(1) : 'word/' + m[2].replace(/^\.\//, '');
    const file = zip.file(target);
    if (file && /\.(png|jpe?g)$/i.test(target)) {
      relImages[m[1]] = await file.async('nodebuffer');
    }
  }
  const blocks = parseBodyBlocks(docXml);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: MT, bottom: MB, left: ML, right: MR } });
    const stream = fs.createWriteStream(pdfPath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.pipe(stream);

    let firstPage = true;
    const ensurePageBreak = () => {
      if (!firstPage && doc.y > MT + 5) doc.addPage();
      firstPage = false;
    };

    for (const blk of blocks) {
      if (blk.type === 'p') {
        if (blk.pageBreakBefore || blk.runs.some(r => r.hasBreak)) {
          ensurePageBreak();
        }
        firstPage = false;

        const textStr = blk.runs.map(r => r.text).join('');
        if (blk.embedIds && blk.embedIds.length) {
          for (const rid of blk.embedIds) {
            const imgBuf = relImages[rid];
            if (!imgBuf) continue;
            if (doc.y + 220 > PAGE_H - MB) doc.addPage();
            try {
              doc.image(imgBuf, ML + (CW - 320) / 2, doc.y + 6, { fit: [320, 220], align: 'center' });
              doc.y += 228;
            } catch { /* ignore unsupported image */ }
          }
          if (!textStr.trim()) continue;
        }
        if (!textStr.trim()) {
          doc.moveDown(Math.max(0.4, blk.afterPt / 18));
          continue;
        }

        if (blk.beforePt > 0 && doc.y > MT + 10) {
          doc.y += Math.min(blk.beforePt, 45);
        }

        // Handle TOC line nicely (left title + right page number)
        if (blk.isToc) {
          const tabSplit = textStr.split(/\s{4,}/);
          const leftTxt = (tabSplit[0] || textStr).trim();
          const pgTxt = (tabSplit[1] || '').trim();
          const x = ML + (blk.leftPt || 0);
          const y0 = doc.y;
          doc.font('Times-Roman').fontSize(13).fillColor('#000000')
            .text(leftTxt, x, y0, { width: CW - (blk.leftPt || 0) - 35 });
          if (pgTxt) {
            doc.font('Times-Roman').fontSize(13).text(pgTxt, PAGE_W - MR - 30, y0, { width: 30, align: 'right' });
          }
          doc.y = Math.max(doc.y, y0 + 18);
          continue;
        }

        const basePt = (blk.runs.find(r => r.pt)?.pt) || (blk.isH1 || blk.isH2 ? 14 : 13);
        const x = ML + (blk.leftPt || 0);
        const w = Math.max(80, CW - (blk.leftPt || 0));

        if (blk.yCheck && doc.y > PAGE_H - MB - 40) doc.addPage();

        // Render runs with pdfkit continued:true so mixed bold/normal text flows cleanly
        const validRuns = blk.runs.filter(r => r.text.length > 0);
        if (blk.hasNum && validRuns.length) {
          validRuns[0] = { ...validRuns[0], text: '• ' + validRuns[0].text };
        }
        if (blk.firstPt > 0 && validRuns.length && blk.align === 'justify') {
          // Slight visual indent on first line via spaces when justified
          validRuns[0] = { ...validRuns[0], text: '    ' + validRuns[0].text };
        }

        validRuns.forEach((r, idx) => {
          const isLast = idx === validRuns.length - 1;
          const pt = r.pt || basePt;
          doc.font(fontFor(r.bold || blk.isH1 || blk.isH2, r.italic)).fontSize(pt).fillColor('#000000');
          if (idx === 0) {
            doc.text(r.text, x, doc.y, {
              width: w,
              align: blk.align,
              lineGap: pt >= 40 ? 2 : 4,
              continued: !isLast,
            });
          } else {
            doc.text(r.text, {
              width: w,
              align: blk.align,
              lineGap: pt >= 40 ? 2 : 4,
              continued: !isLast,
            });
          }
        });

        const spaceAfter = blk.afterPt > 0 ? Math.min(blk.afterPt * 0.55, 42) : 4;
        doc.y += spaceAfter;
      } else if (blk.type === 'table' && blk.rows.length) {
        firstPage = false;
        const nCols = Math.max(...blk.rows.map(r => r.length));
        const rawTotal = blk.cols.length === nCols ? blk.cols.reduce((a, b) => a + b, 0) : 0;
        const colWidths = rawTotal > 0
          ? blk.cols.map(c => (c / rawTotal) * CW)
          : Array(nCols).fill(CW / nCols);

        for (const row of blk.rows) {
          // Measure row height
          let rowH = 22;
          row.forEach((cell, ci) => {
            const cw = colWidths[ci] || (CW / nCols);
            const cellText = cell.paras.map(p => p.runs.map(r => r.text).join('')).join('\n') || ' ';
            const pt = cell.paras[0]?.runs[0]?.pt || 11;
            doc.font(fontFor(cell.paras[0]?.runs[0]?.bold, false)).fontSize(pt);
            const h = doc.heightOfString(cellText, { width: Math.max(20, cw - 8) }) + 10;
            if (h > rowH) rowH = h;
          });

          if (doc.y + rowH > PAGE_H - MB) {
            doc.addPage();
          }

          const y0 = doc.y;
          let cx = ML;
          for (let ci = 0; ci < nCols; ci++) {
            const cw = colWidths[ci] || (CW / nCols);
            const cell = row[ci] || { fill: null, paras: [] };
            if (cell.fill && /^[0-9A-Fa-f]{6}$/.test(cell.fill)) {
              doc.save().rect(cx, y0, cw, rowH).fill('#' + cell.fill).restore();
            }
            doc.save().rect(cx, y0, cw, rowH).lineWidth(0.5).stroke('#9AA5B1').restore();

            let ty = y0 + 5;
            for (const p of cell.paras) {
              const pTxt = p.runs.map(r => r.text).join('') || '';
              if (!pTxt.trim()) continue;
              const pt = p.runs[0]?.pt || 11;
              const isBold = !!p.runs[0]?.bold;
              doc.font(fontFor(isBold, !!p.runs[0]?.italic)).fontSize(pt).fillColor('#000000')
                .text(pTxt, cx + 4, ty, { width: Math.max(16, cw - 8), align: p.align || 'left' });
              ty = doc.y + 2;
            }
            cx += cw;
          }
          doc.y = y0 + rowH;
        }
        doc.y += 10;
      }
    }

    doc.end();
  });

  return pdfPath;
}

module.exports = { convertDocxToPdfPureJs };
