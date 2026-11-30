// Generates the 7 mustaqil ta'lim files for one topic from a content JSON.
// Usage: node gen.js <topic.json> <outDir>
const fs = require("fs");
const path = require("path");
const { kit, icon, svgToData } = require("./lib");
const Lu = require("react-icons/lu");
const D = require("docx");

const [, , jsonPath, outDir] = process.argv;
const C = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
// Big parts may live in their own file: "referat": "topic1.referat.json"
for (const [k, v] of Object.entries(C)) if (typeof v === "string" && v.endsWith(".json")) C[k] = JSON.parse(fs.readFileSync(path.join(path.dirname(jsonPath), v), "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const N = C.n;
const FAN = "Korxona iqtisodiyoti";
const INST = "SAMARQAND IQTISODIYOT VA SERVIS INSTITUTI";

const PALETTES = {
  1: { head: "Georgia", acc: "0E9F6E", acc2: "E5A00D", dark: "0B1F17", light: "F3F7F5", ink: "0F241C", soft: "D9F2E7", soft2: "FDF0D5", mid: "12503A", glow: "#0E9F6E" },
  2: { head: "Segoe UI Black", acc: "5B5BD6", acc2: "F2685B", dark: "12122B", light: "F4F4FA", ink: "17173A", soft: "E3E3FA", soft2: "FFE4E1", mid: "2E2E73", glow: "#5B5BD6" },
  3: { head: "Cambria", acc: "0891B2", acc2: "E5A00D", dark: "07202B", light: "F2F7F9", ink: "0B2530", soft: "D6EFF6", soft2: "FDF0D5", mid: "0B4A5E", glow: "#0891B2" },
  4: { head: "Georgia", acc: "BE3455", acc2: "1E9E8F", dark: "2A0E17", light: "FAF4F5", ink: "2A1119", soft: "F8E1E7", soft2: "D9F2EE", mid: "6E1F33", glow: "#BE3455" },
  5: { head: "Segoe UI Black", acc: "E06F0B", acc2: "1D6FB8", dark: "101B2C", light: "F4F6F8", ink: "131E2E", soft: "FDE9D7", soft2: "DCEAF7", mid: "263A57", glow: "#E06F0B" },
};
const P = Object.assign({ body: "Segoe UI", muted: "6B7785", title: C.short, footer: `${FAN}  ·  Mustaqil ta’lim  ·  ${N}-mavzu` }, PALETTES[N]);
const sub = "3A4652", body2 = "4A5562";

function bgSvg(hero) {
  let dots = "";
  for (let y = 30; y < 1080; y += 60) for (let x = 30; x < 1920; x += 60) dots += `<circle cx="${x}" cy="${y}" r="1.6" fill="#ffffff" fill-opacity="0.06"/>`;
  let h = "";
  if (hero) for (let i = 0; i < 6; i++) { const s = 140 + i * 90; h += `<rect x="${1500 - s / 2}" y="${520 - s / 2}" width="${s}" height="${s}" rx="${s * 0.22}" fill="none" stroke="${P.glow}" stroke-opacity="${(0.7 - i * 0.1).toFixed(2)}" stroke-width="2.5" transform="rotate(${i * 7} 1500 520)"/>`; }
  return svgToData(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><defs>
  <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#${P.dark}"/><stop offset="1" stop-color="#${P.mid}"/></linearGradient>
  <radialGradient id="r" cx="0.78" cy="0.48" r="0.55"><stop offset="0" stop-color="${P.glow}" stop-opacity="0.4"/><stop offset="1" stop-color="${P.glow}" stop-opacity="0"/></radialGradient></defs>
  <rect width="1920" height="1080" fill="url(#g)"/><rect width="1920" height="1080" fill="url(#r)"/>${dots}${h}</svg>`);
}

const I = (n, c = "FFFFFF") => icon(Lu[n] || Lu.LuCircleDot, c);
const pad2 = (i) => String(i).padStart(2, "0");

// ---------------- PPTX ----------------
async function buildPptx() {
  P.bgTitle = await bgSvg(true);
  P.bgDark = await bgSvg(false);
  const h = kit(P);
  const { T, header, card, circle, pill } = h;
  let s = h.slide("COVER");
  T(s, INST, { x: 0.8, y: 0.7, w: 9, h: 0.3, fontSize: 12, bold: true, color: P.acc, charSpacing: 3 });
  T(s, `${FAN.toUpperCase()} FANIDAN MUSTAQIL TA’LIM`, { x: 0.8, y: 1.05, w: 9, h: 0.3, fontSize: 11, bold: true, color: "B9C4CF", charSpacing: 3 });
  T(s, C.short, { x: 0.8, y: 1.6, w: 8.2, h: 2.4, fontFace: P.head, fontSize: 40, bold: true, color: "FFFFFF", valign: "middle", fit: "shrink" });
  T(s, C.mavzu, { x: 0.8, y: 4.15, w: 7.6, h: 1.2, fontSize: 14, color: "C3CDD6" });
  [["BAJARDI", 0.8], ["GURUH", 3.4], ["QABUL QILDI", 6.0]].forEach(([l, x]) => {
    T(s, l, { x, y: 5.6, w: 2.4, h: 0.25, fontSize: 10, bold: true, color: P.acc2, charSpacing: 2 });
    T(s, "________________", { x, y: 5.9, w: 2.4, h: 0.35, fontSize: 14, color: "FFFFFF" });
  });
  T(s, "Samarqand — 2026", { x: 0.8, y: 6.75, w: 4, h: 0.3, fontSize: 11, color: "9AA8B5" });
  s.addImage({ data: await I(C.pptx.coverIcon || "LuFactory"), x: 10.42 - 0.75, y: 3.61 - 0.75, w: 1.5, h: 1.5 });

  // auto sources slide before the conclusion -> 15 slides total
  const slides = C.pptx.slides.slice();
  if (slides.length === 13) slides.splice(slides.length - 1, 0, { type: "sources" });
  for (const sl of slides) {
    const t = sl.type;
    if (t === "sources") {
      s = h.slide("LIGHT");
      header(s, "MANBALAR", "Foydalanilgan adabiyotlar");
      const refs = C.referat.adabiyotlar.slice(0, 8);
      card(s, 0.6, 1.85, 12.13, 4.8);
      refs.forEach((r, i) => {
        const y = 2.05 + i * 0.57;
        s.addShape("ellipse", { x: 0.9, y: y + 0.06, w: 0.36, h: 0.36, fill: { color: i % 2 ? P.acc2 : P.acc }, line: { type: "none" } });
        T(s, String(i + 1), { x: 0.9, y: y + 0.06, w: 0.36, h: 0.36, fontSize: 11, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
        T(s, r, { x: 1.45, y, w: 11.0, h: 0.5, fontSize: 12, color: sub, valign: "middle", fit: "shrink" });
      });
      continue;
    }
    s = h.slide(t === "conclusion" ? "DARK" : "LIGHT");
    if (t !== "conclusion") header(s, sl.kicker || "", sl.title || "");
    const top = sl.lead ? 2.55 : 1.85;
    if (sl.lead && t !== "reja") T(s, sl.lead, { x: 0.6, y: 1.65, w: 12.1, h: 0.75, fontSize: 15, color: sub, valign: "middle", fit: "shrink" });

    if (t === "reja") {
      sl.items.slice(0, 5).forEach(([a, b], i) => {
        const y = 1.85 + i * 0.96;
        T(s, pad2(i + 1), { x: 0.6, y, w: 0.9, h: 0.75, fontFace: P.head, fontSize: 30, bold: true, color: P.acc, valign: "middle" });
        T(s, a, { x: 1.6, y: y + 0.05, w: 6.2, h: 0.4, fontSize: 17, bold: true, fit: "shrink" });
        T(s, b, { x: 1.6, y: y + 0.44, w: 6.2, h: 0.3, fontSize: 12, color: P.muted, fit: "shrink" });
        if (i < 4) s.addShape("line", { x: 1.6, y: y + 0.88, w: 6.2, h: 0, line: { color: "D3DAE0", width: 0.75 } });
      });
      card(s, 8.4, 1.85, 4.33, 4.75, P.dark);
      circle(s, 8.85, 2.3, 0.9, P.acc, await I("LuTarget"));
      T(s, "MAQSAD", { x: 8.85, y: 3.5, w: 3.5, h: 0.3, fontSize: 11, bold: true, color: P.acc2, charSpacing: 3 });
      T(s, sl.goal, { x: 8.85, y: 3.9, w: 3.5, h: 2.45, fontFace: P.head, fontSize: 17, color: "FFFFFF", fit: "shrink" });
    } else if (t === "cards") {
      const n = sl.items.length, grid = n === 6, cols = grid ? 3 : n, rows = grid ? 2 : 1, gap = 0.28;
      const w = (12.13 - gap * (cols - 1)) / cols, hh = (6.65 - top - gap * (rows - 1)) / rows;
      for (let i = 0; i < n; i++) {
        const [a, b, ic] = sl.items[i], x = 0.6 + (i % cols) * (w + gap), y = top + Math.floor(i / cols) * (hh + gap), dark = sl.highlight === i;
        card(s, x, y, w, hh, dark ? P.dark : "FFFFFF");
        if (grid) { // icon left of the title, description below
          circle(s, x + 0.25, y + 0.25, 0.6, dark ? P.acc : P.soft, await I(ic, dark ? "FFFFFF" : P.acc));
          T(s, a, { x: x + 1.0, y: y + 0.25, w: w - 1.25, h: 0.6, fontSize: 15, bold: true, color: dark ? "FFFFFF" : P.ink, valign: "middle", fit: "shrink" });
          T(s, b, { x: x + 0.25, y: y + 0.95, w: w - 0.5, h: Math.max(0.4, hh - 1.1), fontSize: 12, color: dark ? "C3CDD6" : body2, fit: "shrink" });
          continue;
        }
        const d = 0.8;
        circle(s, x + 0.3, y + 0.3, d, dark ? P.acc : P.soft, await I(ic, dark ? "FFFFFF" : P.acc));
        T(s, pad2(i + 1), { x: x + w - 1.1, y: y + 0.25, w: 0.8, h: 0.6, fontFace: P.head, fontSize: 26, bold: true, color: dark ? P.acc : P.soft, align: "right" });
        const ty = y + 0.3 + d + 0.2;
        T(s, a, { x: x + 0.3, y: ty, w: w - 0.6, h: 0.65, fontSize: n >= 5 ? 15 : 17, bold: true, color: dark ? "FFFFFF" : P.ink, fit: "shrink" });
        T(s, b, { x: x + 0.3, y: ty + 0.7, w: w - 0.6, h: Math.max(0.4, y + hh - (ty + 0.7) - 0.2), fontSize: n >= 5 ? 12 : 13, color: dark ? "C3CDD6" : body2, fit: "shrink" });
      }
    } else if (t === "stats") {
      for (let i = 0; i < 3; i++) {
        const [n, l, src] = sl.items[i], x = 0.6 + i * 4.15, hh = 6.6 - top;
        card(s, x, top, 3.85, hh);
        circle(s, x + 0.35, top + 0.35, 0.75, P.soft, await I((sl.icons || [])[i] || "LuTrendingUp", P.acc));
        T(s, n, { x: x + 0.35, y: top + 1.3, w: 3.2, h: 0.95, fontFace: P.head, fontSize: 40, bold: true, color: i === 0 ? P.acc2 : P.acc, valign: "middle", fit: "shrink" });
        T(s, l, { x: x + 0.35, y: top + 2.3, w: 3.2, h: hh - 3.0, fontSize: 14, fit: "shrink" });
        T(s, src || "", { x: x + 0.35, y: top + hh - 0.6, w: 3.2, h: 0.35, fontSize: 11, color: P.muted });
      }
    } else if (t === "process") {
      const n = sl.items.length, step = 12.13 / n, w = step + 0.03;
      const shades = [P.dark, P.mid, P.acc, P.acc, P.acc2, P.acc2];
      sl.items.forEach(([a, b], i) => {
        const x = 0.6 + i * step;
        s.addShape(i === 0 ? "homePlate" : "chevron", { x, y: top, w: Math.min(w, 12.73 - x), h: 0.95, fill: { color: shades[Math.round(i * 5 / Math.max(1, n - 1))] }, line: { type: "none" } });
        T(s, `${i + 1}. ${a}`, { x: x + (i ? 0.55 : 0.2), y: top, w: step - 0.85, h: 0.95, fontSize: n > 5 ? 12 : 14, bold: true, color: "FFFFFF", valign: "middle", fit: "shrink" });
        T(s, b, { x: x + 0.1, y: top + 1.2, w: step - 0.25, h: sl.note ? 1.75 : 3.0, fontSize: 13, color: sub, fit: "shrink" });
      });
      if (sl.note) {
        card(s, 0.6, 5.15, 12.13, 1.45);
        circle(s, 0.95, 5.47, 0.8, P.soft2, await I("LuLightbulb", P.acc2));
        T(s, sl.noteTitle || "XULOSA", { x: 2.05, y: 5.3, w: 6, h: 0.3, fontSize: 11, bold: true, color: P.acc2, charSpacing: 3 });
        T(s, sl.note, { x: 2.05, y: 5.6, w: 10.4, h: 0.85, fontFace: P.head, fontSize: 15, fit: "shrink" });
      }
    } else if (t === "compare") {
      const sides = [[0.6, P.soft, sl.left, "LuCircleCheck", P.acc], [6.78, P.soft2, sl.right, "LuTriangleAlert", P.acc2]];
      for (const [x, fill, side, ic, c] of sides) {
        card(s, x, top, 5.95, 6.65 - top, fill, true);
        circle(s, x + 0.35, top + 0.3, 0.7, c, await I(side.icon || ic));
        T(s, side.title, { x: x + 1.25, y: top + 0.3, w: 4.4, h: 0.7, fontFace: P.head, fontSize: 21, bold: true, valign: "middle", fit: "shrink" });
        const rowH = (6.65 - top - 1.35) / side.items.length;
        side.items.forEach(([a, b], i) => {
          const y = top + 1.25 + i * rowH;
          T(s, a, { x: x + 0.4, y, w: 5.2, h: 0.36, fontSize: 14, bold: true, color: c, fit: "shrink" });
          T(s, b, { x: x + 0.4, y: y + 0.36, w: 5.2, h: rowH - 0.42, fontSize: 12, color: sub, fit: "shrink" });
        });
      }
      const cy = top + (6.65 - top) / 2 - 0.4;
      s.addShape("ellipse", { x: 6.27, y: cy, w: 0.8, h: 0.8, fill: { color: P.dark }, line: { color: "FFFFFF", width: 3 } });
      T(s, sl.mid || "VS", { x: 6.27, y: cy, w: 0.8, h: 0.8, fontSize: 13, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
    } else if (t === "table") {
      const rows = [sl.head.map((v) => ({ text: v, options: { bold: true, color: "FFFFFF", fill: { color: P.dark }, fontSize: 13 } })),
        ...sl.rows.map((r, ri) => r.map((v, ci) => ({ text: String(v), options: { fontSize: 12, bold: ci === 0, color: P.ink, fill: { color: ri % 2 ? "FFFFFF" : P.soft } } })))];
      const tableH = 6.25 - top - (sl.note ? 0.5 : 0);
      s.addTable(rows, { x: 0.6, y: top, w: 12.13, rowH: Math.min(0.6, tableH / rows.length), fontFace: P.body, valign: "middle", margin: [0.05, 0.12, 0.05, 0.12], border: { type: "solid", pt: 0.75, color: "D5DCE2" } });
      if (sl.note) T(s, sl.note, { x: 0.6, y: 6.3, w: 12.1, h: 0.4, fontSize: 11, italic: true, color: P.muted, fit: "shrink" });
    } else if (t === "chart") {
      card(s, 0.6, top, 8.15, 6.65 - top);
      const type = sl.chartType === "line" ? "line" : "bar";
      s.addChart(type, sl.series.map((x) => ({ name: x.name, labels: sl.labels, values: x.values })), {
        x: 0.8, y: top + 0.15, w: 7.75, h: 6.65 - top - 0.3, barDir: "col", barGapWidthPct: 60,
        chartColors: [P.acc, P.acc2, P.mid].slice(0, sl.series.length).concat(sl.series.length === 1 ? [P.acc] : []), lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 8,
        showValue: true, dataLabelPosition: type === "bar" ? "outEnd" : "t", dataLabelFontSize: 11, dataLabelColor: P.ink, dataLabelFontFace: P.body,
        showTitle: true, title: sl.chartTitle, titleFontSize: 13, titleColor: P.ink, titleFontFace: P.body,
        showLegend: sl.series.length > 1, legendPos: "b", legendFontSize: 11, legendFontFace: P.body, legendColor: body2,
        catAxisLabelColor: body2, catAxisLabelFontSize: 11, catAxisLabelFontFace: P.body,
        valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
      });
      card(s, 9.05, top, 3.68, 6.65 - top, P.dark);
      T(s, sl.calloutBig, { x: 9.4, y: top + 0.35, w: 3.1, h: 1.1, fontFace: P.head, fontSize: 44, bold: true, color: P.acc2, fit: "shrink" });
      T(s, sl.calloutLabel, { x: 9.4, y: top + 1.45, w: 3.1, h: 0.6, fontSize: 14, bold: true, color: "FFFFFF", fit: "shrink" });
      T(s, sl.calloutText, { x: 9.4, y: top + 2.15, w: 3.05, h: 6.65 - top - 3.2, fontSize: 13, color: "C3CDD6", fit: "shrink" });
      T(s, sl.source || "Shartli (namunaviy) ma’lumotlar asosida.", { x: 9.4, y: 5.85, w: 3.05, h: 0.6, fontSize: 10, italic: true, color: "8FA0AF", fit: "shrink" });
    } else if (t === "formula") {
      const n = sl.items.length, rows = Math.ceil(n / 2), hh = (6.65 - top - 0.25 * (rows - 1)) / rows;
      sl.items.forEach(([name, f, ex], i) => {
        const x = 0.6 + (i % 2) * 6.18, y = top + Math.floor(i / 2) * (hh + 0.25);
        card(s, x, y, 5.95, hh);
        T(s, name, { x: x + 0.35, y: y + 0.25, w: 5.25, h: 0.4, fontSize: 15, bold: true, fit: "shrink" });
        s.addShape("roundRect", { x: x + 0.35, y: y + 0.72, w: 5.25, h: 0.7, rectRadius: 0.08, fill: { color: P.soft }, line: { type: "none" } });
        T(s, f, { x: x + 0.5, y: y + 0.72, w: 5.0, h: 0.7, fontFace: "Cambria Math", fontSize: 17, color: P.ink, valign: "middle", align: "center", fit: "shrink" });
        T(s, ex, { x: x + 0.35, y: y + 1.55, w: 5.25, h: hh - 1.7, fontSize: 12, color: body2, fit: "shrink" });
      });
    } else if (t === "conclusion") {
      T(s, "XULOSA", { x: 0.8, y: 0.8, w: 6, h: 0.3, fontSize: 12, bold: true, color: P.acc, charSpacing: 4 });
      T(s, sl.quote, { x: 0.8, y: 1.25, w: 11.5, h: 1.9, fontFace: P.head, fontSize: 30, bold: true, italic: true, color: "FFFFFF", fit: "shrink" });
      sl.items.slice(0, 3).forEach(([a, b], i) => {
        const x = 0.8 + i * 3.95;
        T(s, pad2(i + 1), { x, y: 3.55, w: 1, h: 0.5, fontFace: P.head, fontSize: 26, bold: true, color: P.acc });
        T(s, a, { x, y: 4.1, w: 3.6, h: 0.45, fontSize: 16, bold: true, color: "FFFFFF", fit: "shrink" });
        T(s, b, { x, y: 4.55, w: 3.5, h: 1.0, fontSize: 13, color: "C3CDD6", fit: "shrink" });
      });
      T(s, "E’tiboringiz uchun rahmat!", { x: 0.8, y: 5.85, w: 8, h: 0.6, fontFace: P.head, fontSize: 26, bold: true, color: P.acc2 });
    } else throw new Error("unknown slide type " + t);
  }
  await h.pres.writeFile({ fileName: path.join(outDir, `${N} prezentatsiya.pptx`) });
}

// ---------------- DOCX helpers ----------------
const FONT = "Times New Roman";
const A4 = { width: 11906, height: 16838 };
function mk(sz) {
  const run = (text, o = {}) => new D.TextRun({ text, font: FONT, size: sz, ...o });
  const para = (children, o = {}) => new D.Paragraph({ spacing: { line: 360 }, ...o, children: Array.isArray(children) ? children : [children] });
  return { run, para };
}
function labeled(text, run) {
  // "Label: text" -> bold label
  const m = /^([^:]{2,60}):\s(.*)$/s.exec(text);
  return m ? [run(m[1] + ": ", { bold: true }), run(m[2])] : [run(text)];
}
const NUMBERING = {
  config: [
    { reference: "dash", levels: [{ level: 0, format: D.LevelFormat.BULLET, text: "–", alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 1069, hanging: 360 } } } }] },
    { reference: "dot", levels: [{ level: 0, format: D.LevelFormat.BULLET, text: "•", alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 284, hanging: 284 } } } }] },
    { reference: "num", levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: "%1.", alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 1069, hanging: 360 } } } }] },
  ],
};
function saveDoc(children, file, o = {}) {
  const sz = o.size || 28;
  const page = { size: o.landscape ? { width: A4.width, height: A4.height, orientation: D.PageOrientation.LANDSCAPE } : A4, margin: o.margin || { top: 1134, bottom: 1134, left: 1701, right: 850 } };
  const doc = new D.Document({
    creator: "Talaba", title: C.mavzu,
    styles: { default: { document: { run: { font: FONT, size: sz } } }, paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: sz, bold: true, color: "000000" }, paragraph: { outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: sz, bold: true, color: "000000" }, paragraph: { outlineLevel: 1 } }] },
    numbering: NUMBERING,
    sections: [{
      properties: { titlePage: !!o.titlePage, page },
      footers: o.pageNumbers ? {
        default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ children: [D.PageNumber.CURRENT], font: FONT, size: 24 })] })] }),
        first: new D.Footer({ children: [new D.Paragraph({ children: [] })] }),
      } : undefined,
      children,
    }],
  });
  return D.Packer.toBuffer(doc).then((b) => fs.writeFileSync(path.join(outDir, file), b));
}
function table(widths, rows, run, o = {}) {
  const border = { style: D.BorderStyle.SINGLE, size: 4, color: "000000" };
  return new D.Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: D.WidthType.DXA }, columnWidths: widths,
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: rows.map((r, ri) => new D.TableRow({
      tableHeader: ri === 0 && o.header,
      children: r.map((cellParas, ci) => new D.TableCell({
        width: { size: widths[ci], type: D.WidthType.DXA },
        columnSpan: cellParas.span,
        shading: cellParas.fill ? { type: D.ShadingType.CLEAR, color: "auto", fill: cellParas.fill } : undefined,
        margins: { top: 60, bottom: 60, left: 110, right: 110 },
        children: cellParas.paras,
      })),
    })),
  });
}
const cellOf = (paras, fill, span) => ({ paras, fill, span });

// ---------------- REFERAT ----------------
async function buildReferat() {
  const { run, para } = mk(28);
  const c = (t, o = {}, after = 0) => para(run(t, o), { alignment: D.AlignmentType.CENTER, spacing: { after, line: 360 } });
  const R = C.referat, out = [];
  let inst = 0;
  out.push(c("O‘ZBEKISTON RESPUBLIKASI", { bold: true }));
  out.push(c("OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI", { bold: true }, 240));
  out.push(c(INST, { bold: true }, 240));
  out.push(c("______________________________ kafedrasi", {}, 1500));
  out.push(c("REFERAT", { bold: true, size: 40 }, 300));
  out.push(c(`Fan: ${FAN}`, {}, 120));
  out.push(para([run("Mavzu: ", { bold: true }), run(`«${C.mavzu}»`, { bold: true })], { alignment: D.AlignmentType.CENTER, spacing: { after: 1500, line: 360 } }));
  for (const l of ["Bajardi:", "Guruh:", "Qabul qildi:"]) out.push(para([run(l + " ", { bold: true }), run("____________________")], { indent: { left: 4800 }, spacing: { after: 160 } }));
  out.push(para(run("Samarqand — 2026", { bold: true }), { alignment: D.AlignmentType.CENTER, spacing: { before: 1300 } }));
  out.push(para(new D.PageBreak()));
  out.push(c("MUNDARIJA", { bold: true }, 240));
  const toc = ["KIRISH"];
  R.boblar.forEach((b) => { toc.push(b.title); b.sections.forEach((s) => toc.push(" " + s.title)); });
  toc.push("XULOSA VA TAVSIYALAR", "FOYDALANILGAN ADABIYOTLAR RO‘YXATI");
  toc.forEach((t) => out.push(para(run(t.trim(), { bold: !t.startsWith(" ") }), { indent: { left: t.startsWith(" ") ? 709 : 0 }, spacing: { line: 360, after: 40 } })));
  const H1 = (t) => { out.push(para(new D.PageBreak())); out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, alignment: D.AlignmentType.CENTER, spacing: { after: 240, line: 360 }, children: [run(t, { bold: true })] })); };
  const H2 = (t) => out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, alignment: D.AlignmentType.CENTER, spacing: { before: 240, after: 120, line: 360 }, children: [run(t, { bold: true })] }));
  const blocks = (list) => list.forEach((b) => {
    const [t, a, x, y] = b;
    if (t === "p") out.push(para(labeledLead(a), { alignment: D.AlignmentType.JUSTIFIED, indent: { firstLine: 709 } }));
    else if (t === "f") out.push(para(run(a, { italics: true }), { alignment: D.AlignmentType.CENTER, spacing: { before: 60, after: 60, line: 360 } }));
    else if (t === "ul" || t === "ol") { const k = ++inst; a.forEach((it) => out.push(para(labeled(it, run), { alignment: D.AlignmentType.JUSTIFIED, numbering: { reference: t === "ul" ? "dash" : "num", level: 0, instance: k } }))); }
    else if (t === "table") {
      out.push(para(run(a, { italics: true, size: 24 }), { alignment: D.AlignmentType.RIGHT, spacing: { before: 120, after: 60 } }));
      const W = 9355, n = x.length, w = Array(n).fill(Math.floor(W / n)); w[n - 1] = W - w[0] * (n - 1);
      const p = (v, bold) => [new D.Paragraph({ children: [run(String(v), { size: 24, bold })] })];
      out.push(table(w, [x.map((v) => cellOf(p(v, true), "E7ECF0")), ...y.map((r) => r.map((v) => cellOf(p(v, false))))], run, { header: true }));
      out.push(para([], { spacing: { after: 120 } }));
    } else throw new Error("unknown referat block " + t);
  });
  // "Mavzuning dolzarbligi:" style lead-ins are bolded
  function labeledLead(text) { const m = /^([A-ZO‘G‘][^:.]{2,40}):\s(.*)$/s.exec(text); return m ? [run(m[1] + ": ", { bold: true }), run(m[2])] : [run(text)]; }
  H1("KIRISH"); blocks(R.kirish.map((p) => (Array.isArray(p) ? p : ["p", p])));
  R.boblar.forEach((b) => { H1(b.title.toUpperCase()); b.sections.forEach((s) => { H2(s.title); blocks(s.blocks); }); });
  H1("XULOSA VA TAVSIYALAR"); blocks(R.xulosa.map((p) => (Array.isArray(p) ? p : ["p", p])));
  H1("FOYDALANILGAN ADABIYOTLAR RO‘YXATI");
  const k = ++inst;
  R.adabiyotlar.forEach((r) => out.push(para(run(r), { alignment: D.AlignmentType.JUSTIFIED, numbering: { reference: "num", level: 0, instance: k } })));
  await saveDoc(out, `${N} referat.docx`, { titlePage: true, pageNumbers: true });
}

// ---------------- TEST ----------------
async function buildTest() {
  const { run } = mk(24);
  const P1 = (children, o = {}) => new D.Paragraph({ spacing: { line: 276, after: 0 }, ...o, children });
  const out = [
    P1([run(C.mavzuCaps || C.mavzu.toUpperCase(), { bold: true })], { alignment: D.AlignmentType.CENTER, spacing: { after: 120 } }),
    P1([run(C.test.subtitle, { italics: true })], { alignment: D.AlignmentType.CENTER, spacing: { after: 200 } }),
    P1([run("TEST:", { bold: true })], { spacing: { after: 120 } }),
  ];
  C.test.questions.forEach((q, i) => {
    out.push(P1([run(`${i + 1}. ${q.q}`, { bold: true })], { spacing: { before: 140, after: 40 }, keepNext: true }));
    q.a.forEach((opt, j) => out.push(P1([run(`${"ABCD"[j]})\t${opt}`)], { indent: { left: 567, hanging: 340 }, tabStops: [{ type: D.TabStopType.LEFT, position: 567 }], keepNext: j < 3 })));
  });
  out.push(new D.Paragraph({ children: [new D.PageBreak()] }));
  out.push(P1([run("JAVOBLAR KALITI", { bold: true })], { alignment: D.AlignmentType.CENTER, spacing: { after: 160 } }));
  const W = 9638, w = Array(5).fill(Math.floor(W / 5));
  const rows = [];
  for (let r = 0; r < 10; r++) rows.push([0, 1, 2, 3, 4].map((col) => { const i = col * 10 + r; return cellOf([new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [run(`${i + 1} — ${C.test.questions[i].correct}`)] })]); }));
  out.push(table(w, rows, run));
  await saveDoc(out, `${N} test.docx`, { size: 24, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } });
}

// ---------------- T-CHIZMA ----------------
async function buildTChizma() {
  const { run } = mk(24);
  const Tc = C.tchizma, W = 9638, w = [W / 2, W / 2];
  const P1 = (children, o = {}) => new D.Paragraph({ spacing: { line: 276, after: 60 }, ...o, children });
  const out = [
    P1([run(Tc.intro)], { alignment: D.AlignmentType.JUSTIFIED, spacing: { after: 200 } }),
    P1([run(Tc.title, { bold: true, size: 26 })], { alignment: D.AlignmentType.CENTER, spacing: { after: 160 } }),
  ];
  const rows = [[cellOf([P1([run(Tc.left, { bold: true })], { alignment: D.AlignmentType.CENTER })], "D9E2EA"), cellOf([P1([run(Tc.right, { bold: true })], { alignment: D.AlignmentType.CENTER })], "D9E2EA")]];
  let k = 0;
  Tc.groups.forEach((g) => {
    rows.push([cellOf([P1([run(g.left, { bold: true })])], "F0F3F6"), cellOf([P1([run(g.right, { bold: true })])], "F0F3F6")]);
    g.rows.forEach(([l, r]) => rows.push([cellOf([P1(labeled(l, run), { numbering: { reference: "dot", level: 0, instance: ++k } })]), cellOf([P1(labeled(r, run), { numbering: { reference: "dot", level: 0, instance: ++k } })])]));
  });
  out.push(table(w, rows, run, { header: true }));
  await saveDoc(out, `${N} T chizma.docx`, { size: 24, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } });
}

// ---------------- SWOT ----------------
async function buildSwot() {
  const { run } = mk(24);
  const S = C.swot, W = 16838 - 1300, w = [W / 2, W / 2];
  const P1 = (children, o = {}) => new D.Paragraph({ spacing: { line: 264, after: 60 }, ...o, children });
  const head = (t, fill) => cellOf([P1([run(t, { bold: true })], { alignment: D.AlignmentType.CENTER })], fill);
  let k = 0;
  const body = (key) => cellOf([
    ...S[key].map((t) => P1(labeled(t, run), { numbering: { reference: "dot", level: 0, instance: ++k } })),
    P1([run("Amaliy misol: ", { bold: true, italics: true }), run(S.examples[key], { italics: true })], { spacing: { before: 80, after: 40 } }),
  ]);
  const out = [
    P1([run(S.title, { bold: true, size: 28 })], { alignment: D.AlignmentType.CENTER, spacing: { after: 200 } }),
    table(w, [
      [head("1. STRENGTHS (Kuchli tomonlar — ichki omillar)", "D8EFE3"), head("2. WEAKNESSES (Zaif tomonlar — ichki omillar)", "FBE3E0")],
      [body("S"), body("W")],
      [head("3. OPPORTUNITIES (Imkoniyatlar — tashqi omillar)", "DDEBF8"), head("4. THREATS (Tahdidlar — tashqi omillar)", "FCEFD6")],
      [body("O"), body("T")],
    ], run),
    P1([run("SWOT TAHLILI ASOSIDA STRATEGIK YO‘NALISHLAR", { bold: true })], { alignment: D.AlignmentType.CENTER, spacing: { before: 300, after: 120 }, keepNext: true }),
    ...S.strategies.map(([a, b]) => P1([run(a + ": ", { bold: true }), run(b)], { alignment: D.AlignmentType.JUSTIFIED })),
  ];
  await saveDoc(out, `${N} SWOT.docx`, { size: 24, landscape: true, margin: { top: 850, bottom: 850, left: 650, right: 650 } });
}

// ---------------- ESSAYS ----------------
async function buildMini() {
  const { run } = mk(32);
  const out = [
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 240, line: 300 }, children: [run(C.miniEsse.title, { bold: true })] }),
    new D.Paragraph({ alignment: D.AlignmentType.JUSTIFIED, indent: { firstLine: 709 }, spacing: { line: 360 }, children: [run(C.miniEsse.text)] }),
  ];
  await saveDoc(out, `${N} mini esse.docx`, { size: 32, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } });
}
async function buildEsse() {
  const { run } = mk(24);
  const out = [new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 240, line: 300 }, children: [run(C.esse.title, { bold: true })] })];
  let n = 0;
  C.esse.sections.forEach((s) => {
    out.push(new D.Paragraph({ spacing: { before: 160, after: 80, line: 360 }, children: [run(s.title, { bold: true })] }));
    out.push(new D.Paragraph({ alignment: D.AlignmentType.JUSTIFIED, indent: { firstLine: 567 }, spacing: { line: 360 }, children: [run(s.sentences.map((t) => `${++n}. ${t}`).join(" "))] }));
  });
  await saveDoc(out, `${N} asoslangan esse.docx`, { size: 24, margin: { top: 1134, bottom: 1134, left: 1701, right: 850 } });
}

(async () => {
  const only = process.argv[4];
  const jobs = { pptx: buildPptx, referat: buildReferat, test: buildTest, tchizma: buildTChizma, swot: buildSwot, mini: buildMini, esse: buildEsse };
  for (const [k, f] of Object.entries(jobs)) if (!only || only === k) await f();
  console.log("ok", outDir);
})().catch((e) => { console.error(e); process.exit(1); });
