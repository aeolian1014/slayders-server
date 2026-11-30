// Deck 2 — Biznes strategiya: Blue Ocean Strategy (mavzu 24)
const { kit, icon, svgToData } = require("./lib");
const Lu = require("react-icons/lu");

const P = {
  title: "Ko‘k okean strategiyasi",
  footer: "Biznes strategiya  ·  Mustaqil ish",
  head: "Segoe UI Black", body: "Segoe UI",
  ink: "0A2540", light: "F1F6FA", dark: "04182B", muted: "5F7489",
  acc: "1199C4", acc2: "F2554A", soft: "DCEFF7", soft2: "FDE4E1",
};

function bg(withHero) {
  let waves = "";
  for (let k = 0; k < 9; k++) {
    const y0 = 760 + k * 40, a = 26 + k * 4, ph = k * 0.7;
    let d = `M0 ${y0}`;
    for (let x = 0; x <= 1920; x += 20) d += ` L${x} ${(y0 + a * Math.sin(x / 210 + ph)).toFixed(1)}`;
    waves += `<path d="${d}" fill="none" stroke="#3CC8EE" stroke-opacity="${0.05 + k * 0.018}" stroke-width="2"/>`;
  }
  let hero = "";
  if (withHero) for (let r = 60; r <= 460; r += 50)
    hero += `<circle cx="1490" cy="470" r="${r}" fill="none" stroke="#3CC8EE" stroke-opacity="${(0.65 - r / 900).toFixed(2)}" stroke-width="${r === 60 ? 3 : 2}"/>`;
  return svgToData(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#03111F"/><stop offset="1" stop-color="#063A5E"/></linearGradient>
  <radialGradient id="r" cx="0.78" cy="0.44" r="0.5"><stop offset="0" stop-color="#1199C4" stop-opacity="0.45"/><stop offset="1" stop-color="#1199C4" stop-opacity="0"/></radialGradient></defs>
  <rect width="1920" height="1080" fill="url(#g)"/><rect width="1920" height="1080" fill="url(#r)"/>${hero}${waves}</svg>`);
}

(async () => {
  P.bgTitle = await bg(true);
  P.bgDark = await bg(false);
  const h = kit(P);
  const { T, header, card, circle, pill } = h;
  const I = async (n, c = "FFFFFF") => icon(Lu[n], c);
  const sub = "34495A", body2 = "4A5B68";

  // 1 — Cover
  let s = h.slide("COVER");
  T(s, "BIZNES STRATEGIYA  ·  MUSTAQIL ISH", { x: 0.8, y: 0.95, w: 8, h: 0.3, fontSize: 12, bold: true, color: "3CC8EE", charSpacing: 4 });
  T(s, "Ko‘k okean\nstrategiyasi", { x: 0.8, y: 1.45, w: 8, h: 2.3, fontFace: P.head, fontSize: 60, color: "FFFFFF", lineSpacingMultiple: 0.9 });
  T(s, "Blue Ocean Strategy va yangi bozor makonini yaratish imkoniyatlari", { x: 0.8, y: 3.95, w: 7, h: 0.9, fontSize: 18, color: "B9D3E3" });
  [["BAJARDI", 0.8], ["GURUH", 3.4], ["ILMIY RAHBAR", 6.0]].forEach(([l, x]) => {
    T(s, l, { x, y: 5.35, w: 2.4, h: 0.25, fontSize: 10, bold: true, color: P.acc2, charSpacing: 2 });
    T(s, "________________", { x, y: 5.65, w: 2.4, h: 0.35, fontSize: 14, color: "FFFFFF" });
  });
  T(s, "Toshkent — 2026", { x: 0.8, y: 6.75, w: 4, h: 0.3, fontSize: 11, color: "8FB0C6" });
  s.addImage({ data: await I("LuCompass"), x: 10.35 - 0.55, y: 3.26 - 0.55, w: 1.1, h: 1.1 });

  // 2 — Reja
  s = h.slide("LIGHT");
  header(s, "REJA", "Taqdimot rejasi");
  const plan = [
    ["Qizil va ko‘k okean", "Ikki xil raqobat mantiqi"],
    ["Nazariya va dalillar", "Kim & Mauborgne tadqiqoti, raqamlar"],
    ["Asosiy vositalar", "Qiymat innovatsiyasi, strategiya kanvasi, ERRC, olti yo‘l"],
    ["Jahon va O‘zbekiston tajribasi", "Cirque du Soleil’dan Uzum’gacha"],
    ["Amalga oshirish va xavflar", "To‘g‘ri ketma-ketlik va himoya"],
  ];
  for (let i = 0; i < 5; i++) {
    const x = 0.6 + i * 2.47, top = i === 2;
    card(s, x, 1.85, 2.3, 4.8, top ? P.dark : "FFFFFF");
    T(s, String(i + 1).padStart(2, "0"), { x: x + 0.3, y: 2.1, w: 1.8, h: 1.0, fontFace: P.head, fontSize: 48, color: top ? "3CC8EE" : P.soft });
    circle(s, x + 0.3, 3.2, 0.75, top ? P.acc : P.soft, await I(["LuWaves", "LuBookOpen", "LuWrench", "LuGlobe", "LuRocket"][i], top ? "FFFFFF" : P.acc));
    T(s, plan[i][0], { x: x + 0.3, y: 4.3, w: 1.8, h: 0.9, fontSize: 17, bold: true, color: top ? "FFFFFF" : P.ink, valign: "bottom" });
    T(s, plan[i][1], { x: x + 0.3, y: 5.3, w: 1.8, h: 1.1, fontSize: 12, color: top ? "B9D3E3" : body2 });
  }

  // 3 — Red vs blue
  s = h.slide("LIGHT");
  header(s, "01 — IKKI OKEAN", "Raqobatlashish yoki yangisini yaratish");
  pill(s, "QIZIL OKEAN", 0.6, 1.8, 2.2, P.acc2, "FFFFFF");
  pill(s, "KO‘K OKEAN", 7.03, 1.8, 2.2, P.acc, "FFFFFF");
  const rb = [
    ["Mavjud bozor makonida raqobatlashish", "Raqobatsiz bozor makonini yaratish"],
    ["Raqobatchini yengish", "Raqobatni ahamiyatsiz qilish"],
    ["Mavjud talab uchun kurashish", "Yangi talabni yaratish va egallash"],
    ["Qiymat va xarajat o‘rtasida tanlov", "Qiymat–xarajat tanlovini buzish"],
    ["Farqlash YOKI past xarajat", "Farqlash VA past xarajat — birga"],
  ];
  const arrow = await I("LuArrowRight");
  rb.forEach(([a, b], i) => {
    const y = 2.35 + i * 0.86;
    card(s, 0.6, y, 5.7, 0.72, P.soft2, true);
    card(s, 7.03, y, 5.7, 0.72, P.soft, true);
    T(s, a, { x: 0.9, y, w: 5.2, h: 0.72, fontSize: 15, color: "7A2A23", valign: "middle" });
    T(s, b, { x: 7.33, y, w: 5.2, h: 0.72, fontSize: 15, bold: true, color: "0B4F6C", valign: "middle" });
    circle(s, 6.42, y + 0.11, 0.5, P.dark, arrow, 0.12);
  });

  // 4 — Origin
  s = h.slide("LIGHT");
  header(s, "02 — KELIB CHIQISHI", "INSEAD tadqiqotidan tug‘ilgan nazariya");
  card(s, 0.6, 1.85, 4.9, 4.8, P.dark);
  circle(s, 1.0, 2.25, 1.0, P.acc, await I("LuBookOpen"));
  T(s, "W. Chan Kim\nva Renée Mauborgne", { x: 1.0, y: 3.55, w: 4.2, h: 1.1, fontFace: P.head, fontSize: 22, color: "FFFFFF" });
  T(s, "INSEAD biznes maktabi professorlari. “Blue Ocean Strategy” kitobi 2005-yilda Harvard Business Review Press nashriyotida chop etilgan.", { x: 1.0, y: 4.8, w: 4.1, h: 1.5, fontSize: 13, color: "B9D3E3" });
  const st = [["2005", "kitob nashr etilgan yil", "LuCalendar"], ["150", "tahlil qilingan strategik harakat", "LuTarget"], ["30+", "o‘rganilgan sanoat tarmog‘i", "LuFactory"], ["100+", "yillik davrni qamrab olgan", "LuHourglass"]];
  for (let i = 0; i < 4; i++) {
    const [n, l, ic] = st[i], x = 5.85 + (i % 2) * 3.5, y = 1.85 + Math.floor(i / 2) * 2.45;
    card(s, x, y, 3.3, 2.2);
    circle(s, x + 2.5, y + 0.3, 0.5, P.soft, await I(ic, P.acc), 0.12);
    T(s, n, { x: x + 0.3, y: y + 0.35, w: 2.5, h: 1.0, fontFace: P.head, fontSize: 44, color: i === 1 ? P.acc2 : P.acc, valign: "middle" });
    T(s, l, { x: x + 0.3, y: y + 1.4, w: 2.7, h: 0.6, fontSize: 14, color: sub });
  }

  // 5 — Chart: launches vs profit
  s = h.slide("LIGHT");
  header(s, "03 — DALILLAR", "Kam loyiha — katta foyda");
  card(s, 0.6, 1.8, 8.15, 4.85);
  s.addChart("bar", [
    { name: "Qizil okean (mavjud bozorni kengaytirish)", labels: ["Yangi loyihalar ulushi", "Daromad ulushi", "Foyda ulushi"], values: [86, 62, 39] },
    { name: "Ko‘k okean (yangi bozor yaratish)", labels: ["Yangi loyihalar ulushi", "Daromad ulushi", "Foyda ulushi"], values: [14, 38, 61] },
  ], {
    x: 0.8, y: 1.95, w: 7.75, h: 4.55, barDir: "col", barGapWidthPct: 55,
    chartColors: [P.acc2, P.acc], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0"%"', dataLabelFontSize: 12, dataLabelColor: P.ink, dataLabelFontFace: P.body, dataLabelFontBold: true,
    showTitle: true, title: "108 ta kompaniyaning biznes loyihalari, %", titleFontSize: 13, titleColor: P.ink, titleFontFace: P.body,
    showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: P.body, legendColor: body2,
    catAxisLabelColor: body2, catAxisLabelFontSize: 12, catAxisLabelFontFace: P.body,
    valAxisHidden: true, valAxisMaxVal: 100, valGridLine: { style: "none" }, catGridLine: { style: "none" },
  });
  card(s, 9.05, 1.8, 3.68, 4.85, P.dark);
  T(s, "14% → 61%", { x: 9.4, y: 2.15, w: 3.2, h: 1.0, fontFace: P.head, fontSize: 36, color: "3CC8EE", valign: "middle" });
  T(s, "loyihalar ulushi → foyda ulushi", { x: 9.4, y: 3.2, w: 3.1, h: 0.4, fontSize: 14, bold: true, color: "FFFFFF" });
  T(s, "Ko‘k okean loyihalari ishga tushirishlarning atigi 14 foizini tashkil etgan, ammo umumiy foydaning 61 foizini bergan.", { x: 9.4, y: 3.8, w: 3.05, h: 1.7, fontSize: 13, color: "B9D3E3" });
  T(s, "Manba: Kim & Mauborgne, “Blue Ocean Strategy”, 2005.", { x: 9.4, y: 5.85, w: 3.05, h: 0.6, fontSize: 10, italic: true, color: "8FB0C6" });

  // 6 — Value innovation (Venn)
  s = h.slide("LIGHT");
  header(s, "04 — QIYMAT INNOVATSIYASI", "Ko‘k okeanning poydevori");
  s.addShape("ellipse", { x: 0.7, y: 2.1, w: 3.9, h: 3.9, fill: { color: P.acc2, transparency: 72 }, line: { color: P.acc2, width: 2 } });
  s.addShape("ellipse", { x: 3.0, y: 2.1, w: 3.9, h: 3.9, fill: { color: P.acc, transparency: 68 }, line: { color: P.acc, width: 2 } });
  circle(s, 1.55, 3.0, 0.7, P.acc2, await I("LuTrendingDown"));
  T(s, "Xarajatlar\npasayadi", { x: 1.05, y: 3.85, w: 1.7, h: 0.8, fontSize: 15, bold: true, color: "7A2A23", align: "center" });
  circle(s, 5.35, 3.0, 0.7, P.acc, await I("LuTrendingUp"));
  T(s, "Xaridor qiymati\noshadi", { x: 4.85, y: 3.85, w: 1.75, h: 0.8, fontSize: 15, bold: true, color: "0B4F6C", align: "center" });
  T(s, "QIYMAT\nINNOVATSIYASI", { x: 3.05, y: 3.65, w: 1.5, h: 0.8, fontSize: 12, bold: true, color: P.ink, align: "center", valign: "middle", charSpacing: 1 });
  T(s, "Xaridor uchun qiymatni keskin oshirish va bir vaqtning o‘zida xarajatlarni kamaytirish. Bunga sanoat odatda raqobatlashadigan omillarni qayta ko‘rib chiqish orqali erishiladi.", { x: 7.5, y: 1.95, w: 5.2, h: 1.9, fontSize: 16, color: sub });
  const vi = [["Texnologiya ≠ qiymat", "Innovatsiya xaridor uchun foyda bermasa, ko‘k okean yaratmaydi", "LuCpu"], ["Tizimli yondashuv", "Foydalilik, narx va xarajat bir butun sifatida uyg‘unlashadi", "LuCombine"]];
  for (let i = 0; i < 2; i++) {
    const y = 4.05 + i * 1.3;
    card(s, 7.5, y, 5.23, 1.12);
    circle(s, 7.75, y + 0.23, 0.66, P.soft, await I(vi[i][2], P.acc));
    T(s, vi[i][0], { x: 8.65, y: y + 0.17, w: 3.9, h: 0.38, fontSize: 15, bold: true });
    T(s, vi[i][1], { x: 8.65, y: y + 0.53, w: 3.9, h: 0.5, fontSize: 12, color: body2 });
  }

  // 7 — Strategy canvas
  s = h.slide("LIGHT");
  header(s, "05 — STRATEGIYA KANVASI", "Cirque du Soleil: sirkni qayta kashf etish");
  const fac = ["Narx", "Yulduz artistlar", "Hayvonlar shousi", "Bir nechta sahna", "Hazil va kulgu", "Xavf va hayajon", "Mavzu va hikoya", "Nafis muhit", "Badiiy musiqa va raqs"];
  card(s, 0.6, 1.8, 12.13, 4.85);
  s.addChart("line", [
    { name: "An’anaviy sirk", labels: fac, values: [2, 4.5, 4.5, 4.5, 4, 4, 0.5, 0.5, 0.8] },
    { name: "Cirque du Soleil", labels: fac, values: [4.2, 0.5, 0, 0.5, 2.5, 2.2, 4.6, 4.8, 4.8] },
  ], {
    x: 0.8, y: 1.95, w: 11.75, h: 4.55, chartColors: [P.acc2, P.acc], lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 10,
    showLegend: true, legendPos: "t", legendFontSize: 12, legendFontFace: P.body, legendColor: body2,
    catAxisLabelColor: body2, catAxisLabelFontSize: 11, catAxisLabelFontFace: P.body,
    valAxisMinVal: 0, valAxisMaxVal: 5, valAxisMajorUnit: 1, valAxisLabelColor: "8A9AA8", valAxisLabelFontSize: 10, valAxisLabelFontFace: P.body,
    valAxisTitle: "Taklif darajasi", showValAxisTitle: true, valAxisTitleFontSize: 11, valAxisTitleColor: body2, valAxisTitleFontFace: P.body,
    valGridLine: { color: "E3EAF0", size: 0.75 }, catGridLine: { style: "none" },
  });
  T(s, "Sifatiy baho (0–5), Kim & Mauborgne tahlili asosida. Egri chiziqlarning keskin farqi — ko‘k okeanning belgisi.", { x: 0.6, y: 6.72, w: 9, h: 0.25, fontSize: 10, italic: true, color: P.muted });

  // 8 — ERRC grid
  s = h.slide("LIGHT");
  header(s, "06 — ERRC TO‘RI", "To‘rt harakat: bozorni qayta chizish");
  const errc = [
    ["Yo‘q qilish", "Sanoat odatiy deb biladigan qaysi omillardan voz kechish kerak?", "Yulduz artistlar, hayvonlar shousi, bir nechta sahna", "LuX", P.acc2, P.soft2],
    ["Oshirish", "Qaysi omillarni sanoat standartidan ancha yuqoriga ko‘tarish kerak?", "Yagona, noyob tomosha maydoni", "LuPlus", P.acc, P.soft],
    ["Kamaytirish", "Qaysi omillarni sanoat standartidan ancha pastga tushirish kerak?", "Hazil-kulgu, xavf va hayajon", "LuMinus", P.acc2, P.soft2],
    ["Yaratish", "Sanoat hech qachon taklif qilmagan qaysi omillarni yaratish kerak?", "Mavzu va hikoya, nafis muhit, badiiy musiqa va raqs", "LuSparkles", P.acc, P.soft],
  ];
  for (let i = 0; i < 4; i++) {
    const [t, q, ex, ic, c, f] = errc[i], x = 0.6 + (i % 2) * 6.18, y = 1.85 + Math.floor(i / 2) * 2.45;
    card(s, x, y, 5.95, 2.25, f, true);
    circle(s, x + 0.3, y + 0.3, 0.7, c, await I(ic));
    T(s, t, { x: x + 1.2, y: y + 0.3, w: 4.4, h: 0.4, fontSize: 19, bold: true, color: c === P.acc ? "0B4F6C" : "7A2A23" });
    T(s, q, { x: x + 1.2, y: y + 0.72, w: 4.5, h: 0.6, fontSize: 12, color: body2 });
    T(s, [{ text: "Cirque du Soleil: ", options: { bold: true } }, { text: ex }], { x: x + 1.2, y: y + 1.4, w: 4.5, h: 0.7, fontSize: 13, color: P.ink });
  }
  s.addShape("ellipse", { x: 6.17, y: 3.55, w: 1.0, h: 1.0, fill: { color: P.dark }, line: { color: "FFFFFF", width: 3 } });
  T(s, "ERRC", { x: 6.17, y: 3.55, w: 1.0, h: 1.0, fontSize: 12, bold: true, color: "FFFFFF", align: "center", valign: "middle" });

  // 9 — Six paths
  s = h.slide("LIGHT");
  header(s, "07 — OLTI YO‘L", "Yangi bozor makonini qayerdan izlash kerak");
  const six = [
    ["Muqobil sanoatlar", "Mijoz shu ehtiyoj uchun yana nimani tanlaydi?", "LuShuffle"],
    ["Strategik guruhlar", "Nega mijozlar arzonroq yoki qimmatroq guruhga o‘tadi?", "LuLayers"],
    ["Xaridorlar zanjiri", "Kim sotib oladi, kim foydalanadi, kim ta’sir qiladi?", "LuUsers"],
    ["To‘ldiruvchi mahsulotlar", "Mahsulotdan oldin, paytida va keyin nima bo‘ladi?", "LuPuzzle"],
    ["Funksional ↔ emotsional", "Mahsulotga hissiyot qo‘shish yoki undan voz kechish", "LuHeart"],
    ["Vaqt trendlari", "Qaysi qaytmas trend sanoatni o‘zgartiradi?", "LuClock"],
  ];
  for (let i = 0; i < 6; i++) {
    const [t, q, ic] = six[i], x = 0.6 + (i % 3) * 4.15, y = 1.85 + Math.floor(i / 3) * 2.45;
    card(s, x, y, 3.85, 2.2);
    circle(s, x + 0.3, y + 0.3, 0.75, i % 2 ? P.dark : P.acc, await I(ic));
    T(s, String(i + 1).padStart(2, "0"), { x: x + 2.65, y: y + 0.2, w: 0.95, h: 0.8, fontFace: P.head, fontSize: 34, color: P.soft, align: "right" });
    T(s, t, { x: x + 0.3, y: y + 1.15, w: 3.3, h: 0.4, fontSize: 16, bold: true });
    T(s, q, { x: x + 0.3, y: y + 1.55, w: 3.3, h: 0.55, fontSize: 12, color: body2 });
  }

  // 10 — Noncustomers
  s = h.slide("LIGHT");
  header(s, "08 — NOXARIDORLAR", "Talab bozordan tashqarida yashaydi");
  const cx = 3.35, cy = 4.25;
  [[4.8, "BFE6F3"], [3.6, "7FCDE7"], [2.4, "3CB3DA"]].forEach(([d, c]) => s.addShape("ellipse", { x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: { color: c }, line: { color: "FFFFFF", width: 2.5 } }));
  s.addShape("ellipse", { x: cx - 0.65, y: cy - 0.65, w: 1.3, h: 1.3, fill: { color: P.dark }, line: { color: "FFFFFF", width: 2.5 } });
  T(s, "Bozor", { x: cx - 0.65, y: cy - 0.65, w: 1.3, h: 1.3, fontSize: 13, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  [[1.8, "1"], [2.4, "2"], [3.0, "3"]].forEach(([r, n], i) => {
    const y = cy - r + 0.02 + (i === 0 ? 0.55 : i === 1 ? 0.1 : -0.35);
    T(s, n, { x: cx - 0.2, y: cy - (0.95 + i * 0.6) - 0.2, w: 0.4, h: 0.4, fontSize: 16, bold: true, color: i === 0 ? "FFFFFF" : "0B4F6C", align: "center", valign: "middle" });
  });
  const tiers = [
    ["1-daraja: “bo‘lajak” noxaridorlar", "Bozor chekkasida turgan, yaxshiroq taklif chiqishi bilan ketishga tayyor mijozlar"],
    ["2-daraja: “rad etuvchi” noxaridorlar", "Sanoat taklifini ongli ravishda tanlamaydigan yoki imkoni yo‘q guruhlar"],
    ["3-daraja: “o‘rganilmagan” noxaridorlar", "Sanoat hech qachon potensial mijoz deb qaramagan, eng uzoq guruhlar"],
  ];
  tiers.forEach(([t, d], i) => {
    const y = 1.95 + i * 1.5;
    card(s, 6.6, y, 6.13, 1.3);
    s.addShape("ellipse", { x: 6.85, y: y + 0.38, w: 0.55, h: 0.55, fill: { color: ["3CB3DA", "7FCDE7", "BFE6F3"][i] }, line: { type: "none" } });
    T(s, String(i + 1), { x: 6.85, y: y + 0.38, w: 0.55, h: 0.55, fontSize: 15, bold: true, color: i === 0 ? "FFFFFF" : "0B4F6C", align: "center", valign: "middle" });
    T(s, t, { x: 7.65, y: y + 0.18, w: 4.9, h: 0.4, fontSize: 15, bold: true });
    T(s, d, { x: 7.65, y: y + 0.58, w: 4.9, h: 0.6, fontSize: 12, color: body2 });
  });

  // 11 — Global cases
  s = h.slide("LIGHT");
  header(s, "09 — JAHON TAJRIBASI", "Ko‘k okeanni ochgan kompaniyalar");
  const cases = [
    ["1984", "Cirque du Soleil", "Sirk va teatrni birlashtirib, kattalar uchun yangi tomosha bozorini yaratdi", "LuTent"],
    ["2001", "[yellow tail]", "Vinoni oddiy va qiziqarli ichimlikka aylantirib, vino ichmaganlarni jalb qildi", "LuWine"],
    ["2003", "Apple iTunes", "Qonuniy, arzon, qo‘shiqma-qo‘shiq raqamli musiqa bozorini ochdi", "LuMusic"],
    ["2006", "Nintendo Wii", "Grafika poygasidan voz kechib, harakatli o‘yin bilan oilalarni jalb qildi", "LuGamepad2"],
  ];
  for (let i = 0; i < 4; i++) {
    const [yr, t, d, ic] = cases[i], x = 0.6 + i * 3.1;
    card(s, x, 1.85, 2.85, 4.8, i === 0 ? P.dark : "FFFFFF");
    circle(s, x + 0.3, 2.2, 0.8, i === 0 ? P.acc : P.soft, await I(ic, i === 0 ? "FFFFFF" : P.acc));
    T(s, yr, { x: x + 0.3, y: 3.25, w: 2.3, h: 0.8, fontFace: P.head, fontSize: 36, color: i === 0 ? "3CC8EE" : P.acc });
    T(s, t, { x: x + 0.3, y: 4.1, w: 2.3, h: 0.45, fontSize: 18, bold: true, color: i === 0 ? "FFFFFF" : P.ink });
    T(s, d, { x: x + 0.3, y: 4.6, w: 2.3, h: 1.3, fontSize: 13, color: i === 0 ? "B9D3E3" : body2 });
    pill(s, ["Hayvonsiz sirk", "Oddiy tanlov", "0,99 $ / qo‘shiq", "Harakat sensori"][i], x + 0.3, 6.05, 2.25, i === 0 ? "123A55" : P.soft, i === 0 ? "3CC8EE" : "0B4F6C");
  }

  // 12 — Uzbekistan
  s = h.slide("LIGHT");
  header(s, "10 — O‘ZBEKISTON TAJRIBASI", "O‘zbekistonda ko‘k okean belgilari");
  const uz = [
    ["Uzum Nasiya", "Kredit tarixi bo‘lmagan mijozlar uchun onlayn muddatli to‘lov: bank xizmatidan chetda qolgan noxaridorlar bozorga kirdi", "LuShoppingBag"],
    ["Payme va Click", "To‘lovlarni navbat va kassadan smartfonga ko‘chirib, kundalik to‘lovlar bozorini qayta yaratdi", "LuSmartphone"],
    ["Agro- va ekoturizm", "Zomin, Nurota, Boysundagi mehmon uylari: qimmat mehmonxona o‘rniga noyob madaniy tajriba", "LuMountain"],
    ["IT Park eksporti", "Imtiyozli rejim asosida xorijiy mijozlarga IT xizmatlar — yangi eksport tarmog‘i", "LuLaptop"],
  ];
  for (let i = 0; i < 4; i++) {
    const [t, d, ic] = uz[i], x = 0.6 + (i % 2) * 6.18, y = 1.85 + Math.floor(i / 2) * 2.2;
    card(s, x, y, 5.95, 1.95);
    circle(s, x + 0.35, y + 0.35, 0.85, i % 3 ? P.dark : P.acc, await I(ic));
    T(s, t, { x: x + 1.5, y: y + 0.32, w: 4.2, h: 0.42, fontSize: 18, bold: true });
    T(s, d, { x: x + 1.5, y: y + 0.78, w: 4.2, h: 1.05, fontSize: 13, color: body2 });
  }
  T(s, "Misollar ko‘k okean elementlarini ko‘rsatadi; har bir kompaniya bo‘yicha to‘liq strategik tahlil alohida tadqiqot talab etadi.", { x: 0.6, y: 6.3, w: 12, h: 0.3, fontSize: 10, italic: true, color: P.muted });

  // 13 — Strategic sequence
  s = h.slide("LIGHT");
  header(s, "11 — AMALGA OSHIRISH", "To‘g‘ri strategik ketma-ketlik");
  const seq = [
    ["Xaridor foydasi", "Taklif xaridorga haqiqatan katta foyda beradimi?", "LuSmile"],
    ["Narx", "Narx ommaviy xaridor uchun qulaymi?", "LuTag"],
    ["Xarajat", "Shu narxda foyda bilan ishlab chiqara olamizmi?", "LuCalculator"],
    ["Joriy etish", "Xodim, hamkor va jamiyat to‘siqlari hal qilinganmi?", "LuRocket"],
  ];
  s.addShape("line", { x: 1.6, y: 2.55, w: 9.6, h: 0, line: { color: "B7CBD8", width: 2 } });
  for (let i = 0; i < 4; i++) {
    const [t, q, ic] = seq[i], x = 0.6 + i * 3.1;
    circle(s, x + 0.95, 2.0, 1.1, ["7FCDE7", "3CB3DA", P.acc, "0B4F6C"][i], await I(ic));
    card(s, x, 3.4, 2.85, 2.6);
    T(s, `${i + 1}-bosqich`, { x: x + 0.3, y: 3.6, w: 2.3, h: 0.3, fontSize: 11, bold: true, color: P.acc, charSpacing: 2 });
    T(s, t, { x: x + 0.3, y: 3.92, w: 2.3, h: 0.45, fontSize: 18, bold: true });
    T(s, q, { x: x + 0.3, y: 4.42, w: 2.3, h: 0.9, fontSize: 13, color: body2 });
    pill(s, i < 3 ? "Ha → keyingi bosqich" : "Ha → ko‘k okean", x + 0.3, 5.45, 2.25, P.soft, "0B4F6C");
  }
  T(s, [{ text: "Javob “yo‘q” bo‘lsa: ", options: { bold: true, color: P.acc2 } }, { text: "g‘oya qayta ko‘rib chiqiladi — bosqichlarni o‘tkazib yuborish mumkin emas." }], { x: 0.6, y: 6.3, w: 12, h: 0.35, fontSize: 13, color: sub });

  // 14 — Risks & defence
  s = h.slide("LIGHT");
  header(s, "12 — XAVFLAR", "Cheklovlar va himoya mexanizmlari");
  pill(s, "XAVF", 0.6, 1.8, 1.6, P.acc2, "FFFFFF");
  pill(s, "HIMOYA", 7.03, 1.8, 1.6, P.acc, "FFFFFF");
  const rk = [
    ["Taqlid qilish oson", "Raqobatchilar g‘oyani tez nusxalaydi", "Brend, tarmoq effekti va tezkor o‘sish"],
    ["Okean “qizaradi”", "Vaqt o‘tib yangi bozorda ham raqobat kuchayadi", "Doimiy qiymat innovatsiyasi"],
    ["Talab noto‘g‘ri baholanadi", "Noxaridorlar kutilganidek qiziqmasligi mumkin", "Pilot loyiha va MVP orqali sinash"],
    ["Katta investitsiya", "Yangi bozor yaratish vaqt va kapital talab qiladi", "Bosqichma-bosqich masshtablash"],
  ];
  const shield = await I("LuShieldCheck", P.acc);
  rk.forEach(([a, b, c], i) => {
    const y = 2.35 + i * 1.08;
    card(s, 0.6, y, 5.7, 0.92);
    T(s, a, { x: 0.9, y: y + 0.12, w: 5.2, h: 0.36, fontSize: 15, bold: true, color: "7A2A23" });
    T(s, b, { x: 0.9, y: y + 0.48, w: 5.2, h: 0.36, fontSize: 12, color: body2 });
    circle(s, 6.42, y + 0.21, 0.5, P.dark, arrow, 0.12);
    card(s, 7.03, y, 5.7, 0.92, P.soft, true);
    s.addImage({ data: shield, x: 7.28, y: y + 0.26, w: 0.4, h: 0.4 });
    T(s, c, { x: 7.9, y, w: 4.6, h: 0.92, fontSize: 15, bold: true, color: "0B4F6C", valign: "middle" });
  });

  // 15 — Conclusion
  s = h.slide("DARK");
  T(s, "XULOSA", { x: 0.8, y: 0.8, w: 6, h: 0.3, fontSize: 12, bold: true, color: "3CC8EE", charSpacing: 4 });
  T(s, "“Raqobatni yengishning yagona yo‘li — uni yengishga urinishni to‘xtatish.”", { x: 0.8, y: 1.25, w: 11.3, h: 1.6, fontFace: P.head, fontSize: 36, color: "FFFFFF" });
  T(s, "— W. Chan Kim va Renée Mauborgne", { x: 0.8, y: 2.95, w: 8, h: 0.35, fontSize: 14, color: "8FB0C6" });
  const tk = [
    ["Yangi talab yarating", "O‘sish manbai — raqobatchilar emas, noxaridorlar"],
    ["Qiymat + past xarajat", "ERRC va kanva bu tanlovni buzish vositasi"],
    ["O‘zbekistonda imkoniyat bor", "Fintech, turizm va IT eksportda ko‘k okean belgilari"],
  ];
  tk.forEach(([a, b], i) => {
    const x = 0.8 + i * 3.95;
    T(s, String(i + 1).padStart(2, "0"), { x, y: 3.75, w: 1, h: 0.5, fontFace: P.head, fontSize: 24, color: "3CC8EE" });
    T(s, a, { x, y: 4.3, w: 3.6, h: 0.4, fontSize: 17, bold: true, color: "FFFFFF" });
    T(s, b, { x, y: 4.7, w: 3.5, h: 0.8, fontSize: 13, color: "B9D3E3" });
  });
  T(s, "E’tiboringiz uchun rahmat!", { x: 0.8, y: 5.95, w: 8, h: 0.6, fontFace: P.head, fontSize: 26, color: P.acc2 });

  await h.pres.writeFile({ fileName: "Kok_okean_strategiyasi.pptx" });
  console.log("done");
})();
