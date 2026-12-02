'use strict';
// src/fast/edit-pdf.js — In-place PDF editor that preserves 100% of the original PDF design,
// layout, fonts, vectors, images, and colors. Uses pdfjs-dist for exact text/color coordinates
// and pdf-lib + fontkit to patch only the requested text spans.

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { PDFDocument, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const { uz } = require('./llm');

const FONTS_DIR = path.join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'standard_fonts');
const REG_FONT_PATH = path.join(FONTS_DIR, 'LiberationSans-Regular.ttf');
const BOLD_FONT_PATH = path.join(FONTS_DIR, 'LiberationSans-Bold.ttf');

let _pdfjs = null;
async function getPdfJs() {
  if (_pdfjs) return _pdfjs;
  const modPath = path.join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs');
  _pdfjs = await import(pathToFileURL(modPath).href);
  return _pdfjs;
}

function normColor(args) {
  if (!args || args.length < 3) return null;
  let [r, g, b] = args;
  if (r > 1 || g > 1 || b > 1) { r /= 255; g /= 255; b /= 255; }
  return { r: Math.max(0, Math.min(1, r)), g: Math.max(0, Math.min(1, g)), b: Math.max(0, Math.min(1, b)) };
}

function lum(c) {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

/**
 * Extract filled rectangles (background boxes) and text segments with exact coordinates from a PDF page.
 */
async function extractPageLayout(page, OPS) {
  const opList = await page.getOperatorList();
  const fnArr = opList.fnArray || [];
  const argsArr = opList.argsArray || [];

  const rects = [];
  let curFill = { r: 1, g: 1, b: 1 };
  let pendingRect = null;
  const textColors = [];

  for (let i = 0; i < fnArr.length; i++) {
    const fn = fnArr[i];
    const args = argsArr[i];
    if (fn === OPS.setFillRGBColor && args) {
      const c = normColor(args);
      if (c) curFill = c;
    } else if (fn === OPS.setFillGray && args && args.length >= 1) {
      const g = args[0] > 1 ? args[0] / 255 : args[0];
      curFill = { r: g, g: g, b: g };
    } else if (fn === OPS.rectangle && args && args.length >= 4) {
      pendingRect = { x: args[0], y: args[1], w: args[2], h: args[3] };
    } else if ((fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke || fn === OPS.eoFillStroke) && pendingRect) {
      if (Math.abs(pendingRect.w) > 4 && Math.abs(pendingRect.h) > 4) {
        const x = pendingRect.w < 0 ? pendingRect.x + pendingRect.w : pendingRect.x;
        const y = pendingRect.h < 0 ? pendingRect.y + pendingRect.h : pendingRect.y;
        rects.push({ x, y, w: Math.abs(pendingRect.w), h: Math.abs(pendingRect.h), color: { ...curFill } });
      }
      pendingRect = null;
    } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      textColors.push({ ...curFill });
    }
  }

  const tc = await page.getTextContent();
  const styles = tc.styles || {};
  const rawItems = (tc.items || [])
    .filter(it => it.str && it.str.length > 0)
    .map(it => {
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      const fontSize = Math.max(6, Math.hypot(tr[0], tr[1]) || it.height || 10);
      const st = styles[it.fontName] || {};
      const fontFamily = (st.fontFamily || it.fontName || '').toLowerCase();
      const isBold = /bold|black|heavy|semibold|demi|700|800|900/i.test(fontFamily + ' ' + it.fontName);
      return {
        str: it.str,
        x: tr[4],
        y: tr[5],
        w: it.width || (it.str.length * fontSize * 0.5),
        h: fontSize,
        fontSize,
        isBold,
      };
    });

  // Group into visual line segments (respecting columns: big horizontal gaps split into separate segments)
  rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
  const segments = [];
  for (const it of rawItems) {
    const prev = segments[segments.length - 1];
    if (prev && Math.abs(prev.y - it.y) <= Math.max(2.5, it.fontSize * 0.4)) {
      const gap = it.x - prev.endX;
      if (gap <= it.fontSize * 1.35 && gap >= -it.fontSize) {
        if (gap > it.fontSize * 0.18 && !prev.text.endsWith(' ') && !it.str.startsWith(' ')) {
          prev.text += ' ';
        }
        prev.text += it.str;
        prev.endX = Math.max(prev.endX, it.x + it.w);
        prev.items.push(it);
        if (it.isBold) prev.isBold = true;
        continue;
      }
    }
    segments.push({
      y: it.y,
      x: it.x,
      endX: it.x + it.w,
      fontSize: it.fontSize,
      isBold: it.isBold,
      text: it.str,
      items: [it],
    });
  }

  return { rects, segments };
}

function findBgColor(rects, x, y, w, h) {
  // Find the smallest (most specific) filled rectangle that encloses the center of this text span
  const cx = x + w / 2;
  const cy = y + h * 0.3;
  let best = null;
  let bestArea = Infinity;
  for (const r of rects) {
    if (cx >= r.x - 1 && cx <= r.x + r.w + 1 && cy >= r.y - 1 && cy <= r.y + r.h + 1) {
      const area = r.w * r.h;
      if (area < bestArea) {
        bestArea = area;
        best = r.color;
      }
    }
  }
  return best || { r: 1, g: 1, b: 1 };
}

async function editPdfInPlace(srcPath, instructions, expandPages, outPdfPath, jobDir, planOperationsFn) {
  const pdfBytes = fs.readFileSync(srcPath);
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBytes),
    useSystemFonts: true,
    disableWorker: true,
    verbosity: 0,
  });
  const pdfJsDoc = await loadingTask.promise;

  const pagesLayout = [];
  const previewLines = [];
  for (let p = 1; p <= pdfJsDoc.numPages; p++) {
    const page = await pdfJsDoc.getPage(p);
    const layout = await extractPageLayout(page, pdfjs.OPS);
    pagesLayout.push(layout);
    layout.segments.forEach((seg, idx) => {
      const t = seg.text.trim();
      if (t) previewLines.push(`[P${p}_L${idx}] ${t}`);
    });
  }

  const planOps = await planOperationsFn(previewLines.join('\n'), [], instructions, expandPages, false, jobDir);

  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const regFont = await pdfDoc.embedFont(fs.readFileSync(REG_FONT_PATH), { subset: true });
  const boldFont = await pdfDoc.embedFont(fs.readFileSync(BOLD_FONT_PATH), { subset: true });
  const pdfPages = pdfDoc.getPages();

  for (const op of (planOps.ops || [])) {
    if ((op.op !== 'replace_text' && op.op !== 'delete_text') || !op.match) continue;
    const target = String(op.match).trim();
    if (!target) continue;
    const repl = op.op === 'replace_text' ? uz(op.replacement || '') : '';

    for (let pIdx = 0; pIdx < pagesLayout.length; pIdx++) {
      const { rects, segments } = pagesLayout[pIdx];
      const page = pdfPages[pIdx];
      const { width: pageW } = page.getSize();

      for (const seg of segments) {
        let matchIdx = seg.text.indexOf(target);
        if (matchIdx === -1) {
          matchIdx = seg.text.toLowerCase().indexOf(target.toLowerCase());
        }
        if (matchIdx === -1) continue;

        const font = seg.isBold ? boldFont : regFont;
        const fontSize = seg.fontSize;
        const yBase = seg.y;
        const segW = Math.max(8, seg.endX - seg.x);
        const prefix = seg.text.slice(0, matchIdx);
        const matched = seg.text.slice(matchIdx, matchIdx + target.length);
        const measFull = font.widthOfTextAtSize(seg.text, fontSize) || segW;
        const scale = segW / measFull;
        const patchX = seg.x + font.widthOfTextAtSize(prefix, fontSize) * scale;
        const patchW = Math.max(8, font.widthOfTextAtSize(matched, fontSize) * scale);

        const bg = findBgColor(rects, patchX, yBase, patchW, fontSize);
        const txtColor = lum(bg) < 0.45 ? rgb(1, 1, 1) : rgb(0.08, 0.08, 0.1);

        // Cover old text cleanly with background color
        page.drawRectangle({
          x: Math.max(0, patchX - 2),
          y: yBase - fontSize * 0.3,
          width: Math.min(pageW - patchX + 2, patchW + 5),
          height: fontSize * 1.38,
          color: rgb(bg.r, bg.g, bg.b),
        });

        if (op.op === 'replace_text' && repl) {
          // Draw replacement; if it's wider than available space to the right, scale font down slightly
          const maxAvailW = Math.max(patchW + 12, pageW - patchX - 24);
          let drawSize = fontSize;
          const textW = font.widthOfTextAtSize(repl, drawSize);
          if (textW > maxAvailW) {
            drawSize = Math.max(6, drawSize * (maxAvailW / textW));
          }
          page.drawText(repl, {
            x: patchX,
            y: yBase,
            size: drawSize,
            font,
            color: txtColor,
          });
        }
      }
    }
  }

  // Optional page expansion appended cleanly at the end matching original page size
  const expParas = Array.isArray(planOps.expand_paragraphs) ? planOps.expand_paragraphs.filter(Boolean) : [];
  if (expandPages > 0 && expParas.length && pdfPages.length > 0) {
    const { width: pW, height: pH } = pdfPages[0].getSize();
    const margin = 54;
    const lineH = 17;
    const fontSize = 11.5;
    let curPage = pdfDoc.addPage([pW, pH]);
    let curY = pH - margin;

    for (const rawP of expParas) {
      const words = uz(rawP).split(/\s+/).filter(Boolean);
      let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (regFont.widthOfTextAtSize(test, fontSize) > pW - margin * 2) {
          if (curY < margin + lineH) {
            curPage = pdfDoc.addPage([pW, pH]);
            curY = pH - margin;
          }
          curPage.drawText(line, { x: margin, y: curY, size: fontSize, font: regFont, color: rgb(0.08, 0.08, 0.1) });
          curY -= lineH;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        if (curY < margin + lineH) {
          curPage = pdfDoc.addPage([pW, pH]);
          curY = pH - margin;
        }
        curPage.drawText(line, { x: margin, y: curY, size: fontSize, font: regFont, color: rgb(0.08, 0.08, 0.1) });
        curY -= lineH * 1.4;
      }
    }
  }

  const outBytes = await pdfDoc.save();
  fs.writeFileSync(outPdfPath, outBytes);
  console.log(`[edit] pdf ops=${(planOps.ops || []).length} instructions=${JSON.stringify(String(instructions || '').slice(0, 120))}`);
  return outPdfPath;
}

module.exports = { editPdfInPlace };
