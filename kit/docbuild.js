// Builds a "mustaqil ish" Word file (O‘zbekiston OTM standarti: TNR 14, 1.5 interval) from a content module.
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel, Footer, PageNumber,
  Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, LevelFormat, PageBreak,
} = require("docx");

const FONT = "Times New Roman";
const TEXT_W = 11906 - 1701 - 850; // A4 minus 3 cm left / 1.5 cm right margins

const run = (text, o = {}) => new TextRun({ text, font: FONT, size: 28, ...o });
const centered = (text, o = {}, after = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after, line: 360 }, children: [run(text, o)] });
const body = (text) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 709 }, spacing: { line: 360 }, children: [run(text)] });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });

function cell(text, w, head) {
  return new TableCell({
    width: { size: w, type: WidthType.DXA },
    shading: head ? { type: ShadingType.CLEAR, color: "auto", fill: "E7ECF0" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ alignment: head ? AlignmentType.CENTER : AlignmentType.LEFT, children: [run(text, { size: 24, bold: head })] })],
  });
}

function build(c, outFile) {
  const out = [];
  let listNo = 0;

  // Titul varaq
  out.push(centered("O‘ZBEKISTON RESPUBLIKASI", { bold: true }));
  out.push(centered("OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI", { bold: true }, 360));
  out.push(centered("______________________________________________"));
  out.push(centered("(oliy ta’lim muassasasi nomi)", { size: 20, italics: true }, 240));
  out.push(centered("____________________________ fakulteti", {}, 1600));
  out.push(centered("MUSTAQIL ISH", { bold: true, size: 40 }, 360));
  out.push(centered(`Fan: ${c.fan}`, {}, 120));
  out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1800, line: 360 }, children: [run("Mavzu: ", { bold: true }), run(`«${c.mavzu}»`, { bold: true })] }));
  for (const l of ["Bajardi:", "Guruh:", "Qabul qildi:"])
    out.push(new Paragraph({ indent: { left: 4800 }, spacing: { after: 160 }, children: [run(l + " ", { bold: true }), run("____________________")] }));
  out.push(new Paragraph({ spacing: { before: 1400 }, alignment: AlignmentType.CENTER, children: [run("Toshkent — 2026", { bold: true })] }));

  // Reja
  out.push(pageBreak());
  out.push(centered("REJA", { bold: true }, 240));
  for (const r of c.reja)
    out.push(new Paragraph({ indent: { left: r.startsWith(" ") ? 709 : 0 }, spacing: { line: 360, after: 60 }, children: [run(r.trim(), { bold: !r.startsWith(" ") })] }));

  for (const b of c.body) {
    const [t, a, x, y] = b;
    if (t === "h1") { out.push(pageBreak()); out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 240, line: 360 }, children: [run(a, { bold: true })] })); }
    else if (t === "h2") out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, alignment: AlignmentType.CENTER, spacing: { before: 240, after: 120, line: 360 }, children: [run(a, { bold: true })] }));
    else if (t === "p") out.push(body(a));
    else if (t === "ul" || t === "ol") {
      const inst = ++listNo;
      for (const item of a)
        out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360 }, numbering: { reference: t === "ul" ? "dash" : "num", level: 0, instance: inst }, children: [run(item)] }));
    } else if (t === "table") {
      out.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 120, after: 60 }, children: [run(a, { italics: true, size: 24 })] }));
      const widths = x.map((_, i) => (i === x.length - 1 ? TEXT_W - Math.floor(TEXT_W / x.length) * (x.length - 1) : Math.floor(TEXT_W / x.length)));
      const border = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
      out.push(new Table({
        width: { size: TEXT_W, type: WidthType.DXA }, columnWidths: widths,
        borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
        rows: [new TableRow({ tableHeader: true, children: x.map((h, i) => cell(h, widths[i], true)) }),
          ...y.map((r) => new TableRow({ children: r.map((v, i) => cell(v, widths[i], false)) }))],
      }));
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    } else throw new Error("unknown block " + t);
  }

  out.push(pageBreak());
  out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [run("FOYDALANILGAN ADABIYOTLAR", { bold: true })] }));
  const refInst = ++listNo;
  for (const r of c.refs)
    out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360 }, numbering: { reference: "num", level: 0, instance: refInst }, children: [run(r)] }));

  const doc = new Document({
    creator: "Talaba", title: c.mavzu,
    styles: {
      default: { document: { run: { font: FONT, size: 28 } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: "000000" }, paragraph: { outlineLevel: 0 } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: "000000" }, paragraph: { outlineLevel: 1 } },
      ],
    },
    numbering: {
      config: [
        { reference: "dash", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1069, hanging: 360 } } } }] },
        { reference: "num", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1069, hanging: 360 } } } }] },
      ],
    },
    sections: [{
      properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 850 } } },
      footers: {
        default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 24 })] })] }),
        first: new Footer({ children: [new Paragraph({ children: [] })] }),
      },
      children: out,
    }],
  });
  return Packer.toBuffer(doc).then((buf) => fs.writeFileSync(outFile, buf));
}

(async () => {
  await build(require("./paper1"), "Mustaqil_ish_SI_va_AT_ilmiy_tadqiqotlarda.docx");
  await build(require("./paper2"), "Mustaqil_ish_Kok_okean_strategiyasi.docx");
  console.log("done");
})();
