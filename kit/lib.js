// Shared design kit for both decks: icons, backgrounds, layouts, slide helpers.
const pptxgen = require("pptxgenjs");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const sharp = require("sharp");

const W = 13.333, H = 7.5;

async function svgToData(svg) {
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

async function icon(Comp, color) {
  if (!Comp) throw new Error("missing icon component");
  const svg = renderToStaticMarkup(React.createElement(Comp, { size: 256 }))
    .replace(/currentColor/g, "#" + color);
  return svgToData(svg);
}

function kit(P) {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.theme = { headFontFace: P.head, bodyFontFace: P.body };
  pres.title = P.title;
  pres.author = "Talaba";

  const foot = (color) => [
    { text: { text: P.footer, options: { x: 0.6, y: 6.98, w: 8, h: 0.3, fontFace: P.body, fontSize: 10, color, charSpacing: 1 } } },
  ];
  pres.defineSlideMaster({
    title: "LIGHT", background: { color: P.light }, objects: foot(P.muted),
    slideNumber: { x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontFace: P.body, fontSize: 10, color: P.muted, align: "right" },
  });
  pres.defineSlideMaster({
    title: "DARK", background: { data: P.bgDark }, objects: foot("8FA6B4"),
    slideNumber: { x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontFace: P.body, fontSize: 10, color: "8FA6B4", align: "right" },
  });
  pres.defineSlideMaster({ title: "COVER", background: { data: P.bgTitle } });

  const shadow = () => ({ type: "outer", color: "0A1A2A", opacity: 0.1, blur: 14, offset: 3, angle: 90 });

  const h = {
    pres, W, H, shadow,
    T(s, text, o) {
      return s.addText(text, Object.assign({ isTextBox: true, margin: 0, fontFace: P.body, color: P.ink, fontSize: 14, valign: "top" }, o));
    },
    header(s, kicker, title, dark) {
      h.T(s, kicker, { x: 0.6, y: 0.42, w: 12, h: 0.3, fontSize: 11, bold: true, color: P.acc, charSpacing: 3 });
      h.T(s, title, { x: 0.6, y: 0.72, w: 12.1, h: 0.8, fontFace: P.head, fontSize: 32, bold: true, color: dark ? "FFFFFF" : P.ink, valign: "middle" });
    },
    card(s, x, y, w, hh, fill, noShadow) {
      s.addShape("roundRect", { x, y, w, h: hh, rectRadius: 0.12, fill: { color: fill || "FFFFFF" }, line: { type: "none" }, shadow: noShadow ? undefined : shadow() });
    },
    circle(s, x, y, d, fill, img, pad) {
      s.addShape("ellipse", { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" } });
      if (img) { const p = pad ?? d * 0.24; s.addImage({ data: img, x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p }); }
    },
    pill(s, text, x, y, w, fill, color) {
      s.addShape("roundRect", { x, y, w, h: 0.3, rectRadius: 0.15, fill: { color: fill }, line: { type: "none" } });
      h.T(s, text, { x, y, w, h: 0.3, fontSize: 10, bold: true, color, align: "center", valign: "middle" });
    },
    slide(master) { return pres.addSlide({ masterName: master }); },
  };
  return h;
}

module.exports = { kit, icon, svgToData, W, H };
