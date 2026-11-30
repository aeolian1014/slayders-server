'use strict';
// src/fast/docx-common.js — shared building blocks for the fast Word documents (docx npm package).

const {
  Document, Packer, Paragraph, TextRun, AlignmentType, Footer, PageNumber, Table, TableRow, TableCell, WidthType,
  ShadingType, BorderStyle, VerticalAlign, TableLayoutType, PageOrientation, TabStopType, LeaderType, HeightRule, LevelFormat,
} = require('docx');

const FONT = 'Times New Roman';
const cm = v => Math.round(v * 567);
const A4 = { w: 11906, h: 16838 };
const AL = { l: AlignmentType.LEFT, c: AlignmentType.CENTER, r: AlignmentType.RIGHT, j: AlignmentType.JUSTIFIED };

/** Text with inline **bold** -> TextRuns. */
function runs(text, o = {}) {
  const parts = String(text == null ? '' : text).split('**');
  const out = [];
  parts.forEach((t, i) => { if (t) out.push(new TextRun({ text: t, font: FONT, ...o, bold: o.bold || i % 2 === 1 })); });
  return out.length ? out : [new TextRun({ text: '', font: FONT, ...o })];
}

/**
 * Paragraph. o: size (half-points), bold, italics, color, align (l|c|r|j), first (twips), left, hanging, line (240 = single),
 * before, after, keepNext, keepLines, pageBreakBefore, style, numbering, children (extra runs), borders, shade.
 */
function P(text, o = {}) {
  const { size, bold, italics, color, caps } = o;
  return new Paragraph({
    style: o.style,
    heading: o.heading,
    alignment: AL[o.align || 'l'],
    keepNext: o.keepNext, keepLines: o.keepLines, pageBreakBefore: o.pageBreakBefore,
    numbering: o.numbering, border: o.border, shading: o.shade ? { type: ShadingType.CLEAR, color: 'auto', fill: o.shade } : undefined,
    indent: (o.first != null || o.left != null || o.hanging != null) ? { firstLine: o.first, left: o.left, hanging: o.hanging, right: o.right } : undefined,
    spacing: { line: o.line, lineRule: o.lineRule, before: o.before || 0, after: o.after || 0 },
    tabStops: o.tabStops,
    children: [...(o.pre || []), ...(text === null ? [] : runs(text, { size, bold, italics, color, allCaps: caps })), ...(o.children || [])],
  });
}

const line = { color: '000000', style: BorderStyle.SINGLE, size: 4 };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const box = (b = line) => ({ top: b, bottom: b, left: b, right: b });
const NONE4 = box(none);

/** Table cell. children: Paragraph[]; o: w, fill, borders, span, valign, margins, vMerge */
function C(children, o = {}) {
  return new TableCell({
    width: { size: o.w, type: WidthType.DXA },
    columnSpan: o.span,
    verticalAlign: o.valign ? VerticalAlign[o.valign.toUpperCase()] : undefined,
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    borders: o.borders,
    margins: o.margins || { top: 60, bottom: 60, left: 100, right: 100 },
    children: Array.isArray(children) ? children : [children],
  });
}

function T(rows, widths, o = {}) {
  const b = o.border || line;
  return new Table({
    width: { size: widths.reduce((a, c) => a + c, 0), type: WidthType.DXA },
    columnWidths: widths,
    alignment: o.align ? AL[o.align] : undefined,
    layout: o.fixed ? TableLayoutType.FIXED : undefined,
    borders: o.noBorders ? undefined : { top: b, bottom: b, left: b, right: b, insideHorizontal: o.inner || b, insideVertical: o.innerV || o.inner || b },
    rows,
  });
}

const R = (cells, o = {}) => new TableRow({
  children: cells, tableHeader: o.header, cantSplit: o.cantSplit !== false,
  height: o.h ? { value: o.h, rule: o.exact ? HeightRule.EXACT : HeightRule.ATLEAST } : undefined,
});

/**
 * Build the Document. o: size (half-points), line (spacing), landscape, margins {t,b,l,r} (cm), titlePage (no number on page 1),
 * footer (default true), styles (extra paragraphStyles), numbering (config), title.
 */
function makeDoc(children, o = {}) {
  const m = o.margins || { t: 2, b: 2, l: 3, r: 1.5 };
  const pageNum = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 24 })] })] });
  return new Document({
    creator: 'Slayders AI', title: o.title || 'Hujjat',
    styles: {
      default: {
        document: { run: { font: FONT, size: o.size || 28, language: { value: 'uz-Latn-UZ' } }, paragraph: { spacing: { line: o.line || 240 } } },
      },
      paragraphStyles: o.styles || [],
    },
    numbering: o.numbering ? { config: o.numbering } : undefined,
    sections: [{
      properties: {
        titlePage: !!o.titlePage,
        page: {
          size: { width: A4.w, height: A4.h, orientation: o.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: { top: cm(m.t), bottom: cm(m.b), left: cm(m.l), right: cm(m.r) },
        },
      },
      footers: o.footer === false ? undefined : (o.titlePage ? { default: pageNum, first: new Footer({ children: [new Paragraph({ children: [] })] }) } : { default: pageNum }),
      children,
    }],
  });
}

const toBuffer = doc => Packer.toBuffer(doc);

const numCfg = (ref, text, left = 709, hanging = 360, format = LevelFormat.DECIMAL) => ({
  reference: ref, levels: [{ level: 0, format, text, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left, hanging } } } }],
});

module.exports = { FONT, cm, A4, AL, runs, P, C, T, R, line, none, box, NONE4, makeDoc, toBuffer, numCfg, TabStopType, LeaderType, LevelFormat, AlignmentType, BorderStyle };
