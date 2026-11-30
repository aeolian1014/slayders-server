// Deck 1 — Tadqiqot usullari: SI va AT O‘zbekistonda ilmiy tadqiqotlarda (mavzu 5)
const { kit, icon, svgToData } = require("./lib");
const Lu = require("react-icons/lu");

const P = {
  title: "Sun’iy intellekt va AT ilmiy tadqiqotlarda",
  footer: "Tadqiqot usullari va ko‘nikmalari  ·  Mustaqil ish",
  head: "Georgia", body: "Segoe UI",
  ink: "0F2230", light: "F2F6F7", dark: "0B1B26", muted: "6B7C88",
  acc: "12A397", acc2: "E0A33A", soft: "DDF1EE", soft2: "FBEFD9",
};

function star(cx, cy, s, attrs) {
  return `<g transform="translate(${cx},${cy})" ${attrs}><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}"/><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" transform="rotate(45)"/></g>`;
}
function bg(withHero) {
  let tiles = "";
  for (let y = 0; y <= 1080 + 120; y += 120) for (let x = 0; x <= 1920 + 120; x += 120)
    tiles += star(x + ((y / 120) % 2) * 60, y, 46, `fill="none" stroke="#12A397" stroke-opacity="0.07" stroke-width="1.5"`);
  let hero = "";
  if (withHero) {
    for (const [s, o] of [[620, 0.55], [500, 0.35], [380, 0.25], [260, 0.18]])
      hero += star(1500, 540, s, `fill="none" stroke="#12A397" stroke-opacity="${o}" stroke-width="3"`);
    hero += star(1500, 540, 170, `fill="#12A397" fill-opacity="0.18" stroke="#E0A33A" stroke-opacity="0.8" stroke-width="2.5"`);
  }
  return svgToData(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#08151F"/><stop offset="1" stop-color="#0F3240"/></linearGradient>
  <radialGradient id="r" cx="0.78" cy="0.5" r="0.55"><stop offset="0" stop-color="#12A397" stop-opacity="0.35"/><stop offset="1" stop-color="#12A397" stop-opacity="0"/></radialGradient></defs>
  <rect width="1920" height="1080" fill="url(#g)"/><rect width="1920" height="1080" fill="url(#r)"/>${tiles}${hero}</svg>`);
}

(async () => {
  P.bgTitle = await bg(true);
  P.bgDark = await bg(false);
  const h = kit(P);
  const { T, header, card, circle, pill } = h;
  const I = async (n, c = "FFFFFF") => icon(Lu[n], c);

  // 1 — Cover
  let s = h.slide("COVER");
  T(s, "TADQIQOT USULLARI VA KO‘NIKMALARI  ·  MUSTAQIL ISH", { x: 0.8, y: 0.95, w: 8, h: 0.3, fontSize: 12, bold: true, color: P.acc, charSpacing: 4 });
  T(s, "Sun’iy intellekt va AT:\nilmiy tadqiqotlarning\nyangi bosqichi", { x: 0.8, y: 1.45, w: 7.8, h: 2.6, fontFace: P.head, fontSize: 46, bold: true, color: "FFFFFF", lineSpacingMultiple: 0.95 });
  T(s, "Axborot texnologiyalari va sun’iy intellekt vositalaridan O‘zbekistonda ilmiy tadqiqotlarni tashkil etishda foydalanish", { x: 0.8, y: 4.3, w: 7.2, h: 0.9, fontSize: 16, color: "B8CCD4" });
  [["BAJARDI", 0.8], ["GURUH", 3.4], ["ILMIY RAHBAR", 6.0]].forEach(([l, x]) => {
    T(s, l, { x, y: 5.6, w: 2.4, h: 0.25, fontSize: 10, bold: true, color: P.acc2, charSpacing: 2 });
    T(s, "________________", { x, y: 5.9, w: 2.4, h: 0.35, fontSize: 14, color: "FFFFFF" });
  });
  T(s, "Toshkent — 2026", { x: 0.8, y: 6.75, w: 4, h: 0.3, fontSize: 11, color: "8FA6B4" });
  s.addImage({ data: await I("LuBrainCircuit"), x: 10.42 - 0.75, y: 3.75 - 0.75, w: 1.5, h: 1.5 });

  // 2 — Reja
  s = h.slide("LIGHT");
  header(s, "REJA", "Taqdimot rejasi");
  const plan = [
    ["Mavzuning dolzarbligi", "Nega SI hozir ilm-fan uchun muhim"],
    ["Normativ-huquqiy asos", "O‘zbekistonda raqamlashtirish va SI siyosati"],
    ["Tadqiqot jarayonida AT va SI", "Muammodan nashrgacha — har bosqich vositalari"],
    ["Vositalar va amaliy misol", "Ma’lumot manbalari, tahlil, inflyatsiya prognozi"],
    ["Xavflar, etika va takliflar", "Akademik halollik va yo‘l xaritasi"],
  ];
  plan.forEach(([t, d], i) => {
    const y = 1.85 + i * 0.96;
    T(s, String(i + 1).padStart(2, "0"), { x: 0.6, y, w: 0.9, h: 0.75, fontFace: P.head, fontSize: 30, bold: true, color: P.acc, valign: "middle" });
    T(s, t, { x: 1.6, y: y + 0.05, w: 6.2, h: 0.4, fontSize: 18, bold: true });
    T(s, d, { x: 1.6, y: y + 0.42, w: 6.2, h: 0.3, fontSize: 13, color: P.muted });
    if (i < 4) s.addShape("line", { x: 1.6, y: y + 0.88, w: 6.2, h: 0, line: { color: "D3DDE1", width: 0.75 } });
  });
  card(s, 8.4, 1.85, 4.33, 4.75, P.dark);
  circle(s, 8.85, 2.3, 0.9, P.acc, await I("LuTarget"));
  T(s, "TADQIQOT MAQSADI", { x: 8.85, y: 3.5, w: 3.5, h: 0.3, fontSize: 11, bold: true, color: P.acc2, charSpacing: 3 });
  T(s, "SI va AT vositalarini O‘zbekistondagi ilmiy tadqiqot jarayonining har bir bosqichiga tizimli joriy etish yo‘llarini ko‘rsatish.", { x: 8.85, y: 3.9, w: 3.5, h: 2.4, fontFace: P.head, fontSize: 18, color: "FFFFFF" });

  // 3 — Dolzarblik
  s = h.slide("LIGHT");
  header(s, "01 — DOLZARBLIK", "Nega aynan hozir?");
  T(s, "O‘zbekistonda sun’iy intellekt va raqamli texnologiyalar davlat siyosatining ustuvor yo‘nalishiga aylandi. Bu ilmiy tadqiqotlarni tashkil etish usullarini ham tubdan o‘zgartirmoqda.", { x: 0.6, y: 1.7, w: 11.5, h: 0.8, fontSize: 16, color: "34495A" });
  const stats = [
    ["$1,5 mlrd", "2030-yilga borib SI asosidagi xizmatlar hajmi bo‘yicha davlat maqsadi", "PQ-358, 14.10.2024", "LuTrendingUp"],
    ["2030", "“Raqamli O‘zbekiston — 2030” strategiyasining ufqi", "PF-6079, 05.10.2020", "LuCalendarRange"],
    ["1 mln", "“Bir million dasturchi” loyihasi — raqamli kadrlar bazasi", "2019-yildan", "LuUsers"],
  ];
  for (let i = 0; i < 3; i++) {
    const [n, l, src, ic] = stats[i], x = 0.6 + i * 4.15;
    card(s, x, 2.85, 3.85, 3.6);
    circle(s, x + 0.35, 3.2, 0.75, P.soft, await I(ic, P.acc));
    T(s, n, { x: x + 0.35, y: 4.1, w: 3.2, h: 0.9, fontFace: P.head, fontSize: 42, bold: true, color: i === 0 ? P.acc2 : P.acc, valign: "middle" });
    T(s, l, { x: x + 0.35, y: 5.05, w: 3.2, h: 0.85, fontSize: 14 });
    T(s, src, { x: x + 0.35, y: 5.95, w: 3.2, h: 0.3, fontSize: 11, color: P.muted });
  }

  // 4 — Timeline
  s = h.slide("LIGHT");
  header(s, "02 — NORMATIV-HUQUQIY ASOS", "Davlat siyosati: qadam-baqadam");
  const tl = [
    ["2019", "“Bir million dasturchi” loyihasi ishga tushirildi"],
    ["2020", "PF-6079: “Raqamli O‘zbekiston — 2030” strategiyasi"],
    ["2020", "PF-6097: Ilm-fanni 2030-yilgacha rivojlantirish konsepsiyasi"],
    ["2021", "PQ-4996: SI texnologiyalarini jadal joriy etish chora-tadbirlari"],
    ["2024", "PQ-358: SI texnologiyalarini 2030-yilgacha rivojlantirish strategiyasi"],
  ];
  s.addShape("line", { x: 0.9, y: 3.15, w: 11.5, h: 0, line: { color: "B9C9CF", width: 2 } });
  tl.forEach(([yr, d], i) => {
    const cx = 1.6 + i * 2.53, last = i === 4;
    T(s, yr, { x: cx - 1.1, y: 2.0, w: 2.2, h: 0.6, fontFace: P.head, fontSize: 28, bold: true, color: last ? P.acc2 : P.ink, align: "center" });
    s.addShape("ellipse", { x: cx - 0.22, y: 2.93, w: 0.44, h: 0.44, fill: { color: last ? P.acc2 : P.acc }, line: { color: "FFFFFF", width: 3 } });
    card(s, cx - 1.12, 3.75, 2.24, 1.85, last ? P.soft2 : "FFFFFF");
    T(s, d, { x: cx - 0.95, y: 3.92, w: 1.9, h: 1.55, fontSize: 15, valign: "top" });
  });
  card(s, 0.6, 6.0, 12.13, 0.68, P.soft, true);
  T(s, [{ text: "Natija: ", options: { bold: true, color: P.acc } }, { text: "ilmiy tadqiqotda raqamli vositalardan foydalanish — endi tanlov emas, balki talab." }], { x: 0.9, y: 6.0, w: 11.6, h: 0.68, fontSize: 15, valign: "middle" });

  // 5 — Research cycle
  s = h.slide("LIGHT");
  header(s, "03 — TADQIQOT JARAYONI", "Har bir bosqichda raqamli yordamchi");
  const cyc = [
    ["Muammo", "Dolzarb muammoni aniqlash va tadqiqot savolini qo‘yish", "ChatGPT · Claude · Gemini", "LuLightbulb"],
    ["Adabiyot", "Manbalarni topish, saralash va sintez qilish", "Scopus · Google Scholar · Elicit", "LuLibrary"],
    ["Gipoteza", "Bog‘liqliklarni ko‘rish va gipoteza shakllantirish", "Connected Papers · Miro", "LuGitBranch"],
    ["Ma’lumot", "Statistika va so‘rovnoma ma’lumotlarini yig‘ish", "stat.uz · Google Forms", "LuDatabase"],
    ["Tahlil", "Statistik va ekonometrik modellash", "Python · SPSS · Stata", "LuChartLine"],
    ["Nashr", "Matnni tahrirlash, iqtiboslar va taqdimot", "Zotero · LaTeX · Grammarly", "LuFileText"],
  ];
  s.addShape("line", { x: 1.2, y: 2.62, w: 10.9, h: 0, line: { color: "B9C9CF", width: 1.5, dashType: "dash" } });
  for (let i = 0; i < 6; i++) {
    const [t, d, tools, ic] = cyc[i], x = 0.6 + i * 2.05;
    card(s, x, 3.25, 1.88, 3.3);
    circle(s, x + 0.49, 2.07, 0.9, i % 2 ? P.dark : P.acc, await I(ic));
    T(s, String(i + 1).padStart(2, "0"), { x: x + 0.2, y: 3.4, w: 1.5, h: 0.3, fontSize: 11, bold: true, color: P.acc, charSpacing: 2 });
    T(s, t, { x: x + 0.2, y: 3.7, w: 1.55, h: 0.4, fontSize: 17, bold: true });
    T(s, d, { x: x + 0.2, y: 4.15, w: 1.55, h: 1.35, fontSize: 14, color: "4A5B68" });
    T(s, tools, { x: x + 0.2, y: 5.55, w: 1.55, h: 0.85, fontSize: 11, bold: true, color: P.acc, valign: "bottom" });
  }

  // 6 — Literature
  s = h.slide("LIGHT");
  header(s, "04 — ADABIYOTLAR TAHLILI", "Minglab maqolalardan — aniq xulosagacha");
  const fun = [["Qidiruv", "2 000+ maqola", 4.7, "0E7F76"], ["Saralash", "≈120 maqola", 3.75, P.acc], ["Chuqur tahlil", "25–30 maqola", 2.8, "4FC2B6"]];
  fun.forEach(([a, b, w, c], i) => {
    const y = 2.0 + i * 1.2, x = 0.6 + (4.7 - w) / 2;
    s.addShape("roundRect", { x, y, w, h: 1.0, rectRadius: 0.12, fill: { color: c }, line: { type: "none" } });
    T(s, [{ text: a + "\n", options: { fontSize: 12, color: "DDF6F3" } }, { text: b, options: { fontSize: 18, bold: true, color: "FFFFFF" } }], { x, y, w, h: 1.0, align: "center", valign: "middle" });
  });
  T(s, "Namunaviy voronka: tizimli adabiyotlar sharhi (PRISMA yondashuvi)", { x: 0.6, y: 5.75, w: 4.7, h: 0.6, fontSize: 11, color: P.muted, align: "center", italic: true });
  const lit = [
    ["Scopus / Web of Science", "Indekslangan nufuzli jurnallar va iqtiboslar tahlili", "LuGlobe"],
    ["Google Scholar", "Bepul, keng qamrovli qidiruv va iqtiboslar soni", "LuSearch"],
    ["Elicit / Semantic Scholar", "SI yordamida maqolalardan asosiy topilmalarni ajratish", "LuSparkles"],
    ["Zotero", "Manbalarni tartiblash va avtomatik iqtibos (APA, GOST)", "LuBookMarked"],
  ];
  for (let i = 0; i < 4; i++) {
    const [t, d, ic] = lit[i], x = 5.75 + (i % 2) * 3.55, y = 1.95 + Math.floor(i / 2) * 2.4;
    card(s, x, y, 3.35, 2.2);
    circle(s, x + 0.3, y + 0.3, 0.65, P.soft, await I(ic, P.acc));
    T(s, t, { x: x + 0.3, y: y + 1.05, w: 2.85, h: 0.4, fontSize: 15, bold: true });
    T(s, d, { x: x + 0.3, y: y + 1.45, w: 2.85, h: 0.65, fontSize: 12, color: "4A5B68" });
  }

  // 7 — Data sources
  s = h.slide("LIGHT");
  header(s, "05 — MA’LUMOTLAR", "O‘zbekiston ma’lumotlari: qayerdan olinadi");
  const src = [
    ["Statistika agentligi", "stat.uz", "YaIM, inflyatsiya, aholi va bandlik bo‘yicha rasmiy ko‘rsatkichlar", "LuChartBar"],
    ["Ochiq ma’lumotlar portali", "data.egov.uz", "Vazirlik va idoralarning ochiq ma’lumot to‘plamlari", "LuFolderOpen"],
    ["Markaziy bank", "cbu.uz", "Valyuta kursi, foiz stavkalari, pul-kredit statistikasi", "LuLandmark"],
    ["Xalqaro bazalar", "data.worldbank.org", "Mamlakatlararo taqqoslash uchun uzoq vaqt qatorlari", "LuGlobe"],
  ];
  for (let i = 0; i < 4; i++) {
    const [t, url, d, ic] = src[i], y = 1.85 + i * 1.18;
    card(s, 0.6, y, 7.9, 1.0);
    circle(s, 0.82, y + 0.18, 0.64, i % 2 ? P.dark : P.acc, await I(ic));
    T(s, t, { x: 1.7, y: y + 0.14, w: 3.6, h: 0.38, fontSize: 16, bold: true });
    T(s, d, { x: 1.7, y: y + 0.52, w: 6.6, h: 0.38, fontSize: 12, color: "4A5B68" });
    pill(s, url, 5.75, y + 0.16, 2.5, P.soft, "0E7F76");
  }
  card(s, 8.85, 1.85, 3.88, 4.55, P.dark);
  circle(s, 9.25, 2.25, 0.8, P.acc2, await I("LuInfo"));
  T(s, "MASLAHAT", { x: 9.25, y: 3.3, w: 3.1, h: 0.3, fontSize: 11, bold: true, color: P.acc2, charSpacing: 3 });
  T(s, "Ma’lumotni yuklab olishda manba, sana va o‘lchov birligini qayd eting — bu tadqiqotning takrorlanuvchanligini ta’minlaydi.", { x: 9.25, y: 3.7, w: 3.15, h: 2.5, fontFace: P.head, fontSize: 17, color: "FFFFFF" });

  // 8 — Tools grid
  s = h.slide("LIGHT");
  header(s, "06 — TAHLIL VOSITALARI", "Raqamlardan xulosaga: tahlil arsenali");
  const tools = [
    ["Python", "Bepul", "pandas, statsmodels, scikit-learn: tozalash, regressiya, mashinaviy o‘rganish", "LuCode"],
    ["R", "Bepul", "Ekonometrika va vizualizatsiya uchun kuchli paketlar (ggplot2, plm)", "LuSigma"],
    ["SPSS", "Litsenziya", "So‘rovnoma ma’lumotlari va ijtimoiy tadqiqotlar uchun qulay interfeys", "LuTable"],
    ["Stata / EViews", "Litsenziya", "Vaqt qatorlari va panel ma’lumotlar ekonometrikasi", "LuActivity"],
    ["Excel va Power BI", "Office", "Tezkor hisob-kitob va interaktiv dashbordlar", "LuLayoutDashboard"],
    ["SI yordamchilari", "Bepul / pullik", "Kod yozish, xatoni topish va natijalarni izohlashda yordam", "LuBot"],
  ];
  for (let i = 0; i < 6; i++) {
    const [t, tag, d, ic] = tools[i], x = 0.6 + (i % 3) * 4.15, y = 1.9 + Math.floor(i / 3) * 2.42;
    card(s, x, y, 3.85, 2.2, i === 5 ? P.dark : "FFFFFF");
    circle(s, x + 0.3, y + 0.3, 0.7, i === 5 ? P.acc : P.soft, await I(ic, i === 5 ? "FFFFFF" : P.acc));
    pill(s, tag, x + 3.85 - 0.3 - 1.35, y + 0.5, 1.35, i === 5 ? "1E3A48" : (tag === "Bepul" ? P.soft : P.soft2), i === 5 ? P.acc2 : (tag === "Bepul" ? "0E7F76" : "9A6A12"));
    T(s, t, { x: x + 0.3, y: y + 1.1, w: 3.3, h: 0.4, fontSize: 17, bold: true, color: i === 5 ? "FFFFFF" : P.ink });
    T(s, d, { x: x + 0.3, y: y + 1.5, w: 3.3, h: 0.62, fontSize: 12, color: i === 5 ? "B8CCD4" : "4A5B68" });
  }

  // 9 — Chart
  s = h.slide("LIGHT");
  header(s, "07 — SAMARADORLIK", "SI qancha vaqt tejaydi?");
  card(s, 0.6, 1.8, 8.15, 4.85);
  s.addChart("bar", [
    { name: "An’anaviy usul", labels: ["Adabiyot tahlili", "Ma’lumot tozalash", "Statistik tahlil", "Matn tahriri"], values: [40, 24, 20, 16] },
    { name: "SI yordamida", labels: ["Adabiyot tahlili", "Ma’lumot tozalash", "Statistik tahlil", "Matn tahriri"], values: [16, 10, 12, 6] },
  ], {
    x: 0.8, y: 1.95, w: 7.75, h: 4.55, barDir: "col", barGapWidthPct: 60,
    chartColors: ["B7C6CD", P.acc], showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 11, dataLabelColor: P.ink, dataLabelFontFace: P.body,
    showTitle: true, title: "Tadqiqot bosqichlari bo‘yicha sarflangan vaqt, soat", titleFontSize: 13, titleColor: P.ink, titleFontFace: P.body,
    showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: P.body, legendColor: "4A5B68",
    catAxisLabelColor: "4A5B68", catAxisLabelFontSize: 11, catAxisLabelFontFace: P.body,
    valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: false,
  });
  card(s, 9.05, 1.8, 3.68, 4.85, P.dark);
  T(s, "≈56%", { x: 9.4, y: 2.15, w: 3.1, h: 1.1, fontFace: P.head, fontSize: 60, bold: true, color: P.acc2 });
  T(s, "kamroq vaqt sarflanadi", { x: 9.4, y: 3.25, w: 3.1, h: 0.4, fontSize: 15, bold: true, color: "FFFFFF" });
  T(s, "100 soat o‘rniga 44 soat. Eng katta tejash — adabiyotlar tahlili va ma’lumotlarni tozalash bosqichlarida.", { x: 9.4, y: 3.85, w: 3.05, h: 1.6, fontSize: 13, color: "B8CCD4" });
  T(s, "Illyustrativ baho: kurs ishi hajmidagi tadqiqot uchun namunaviy hisob.", { x: 9.4, y: 5.65, w: 3.05, h: 0.75, fontSize: 10, italic: true, color: "8FA6B4" });

  // 10 — Case study pipeline
  s = h.slide("LIGHT");
  header(s, "08 — AMALIY MISOL", "Inflyatsiyani prognozlash: tadqiqot dizayni");
  const pipe = [
    ["Ma’lumot", "Statistika agentligi va Markaziy bankdan oylik INI qatori (2015–2025)"],
    ["Tozalash", "Python pandas: bo‘shliqlar, mavsumiylik, log-o‘zgartirish"],
    ["Modellar", "ARIMA (klassik) va gradient boosting / LSTM (SI)"],
    ["Baholash", "RMSE va MAPE mezonlari; test davri — oxirgi 12 oy"],
    ["Xulosa", "Aniqroq model asosida pul-kredit siyosati uchun tavsiyalar"],
  ];
  pipe.forEach(([t, d], i) => {
    const x = 0.6 + i * 2.42;
    s.addShape(i === 0 ? "homePlate" : "chevron", { x, y: 1.95, w: 2.45, h: 0.95, fill: { color: [P.dark, "12505A", "0E7F76", P.acc, P.acc2][i] }, line: { type: "none" } });
    T(s, `${i + 1}. ${t}`, { x: x + (i ? 0.6 : 0.25), y: 1.95, w: 1.6, h: 0.95, fontSize: 15, bold: true, color: "FFFFFF", valign: "middle" });
    T(s, d, { x: x + 0.1, y: 3.15, w: 2.2, h: 1.3, fontSize: 14, color: "34495A" });
  });
  card(s, 0.6, 4.65, 12.13, 1.5);
  circle(s, 0.95, 5.0, 0.8, P.soft2, await I("LuFlaskConical", P.acc2));
  T(s, "GIPOTEZA", { x: 2.05, y: 4.88, w: 3, h: 0.3, fontSize: 11, bold: true, color: P.acc2, charSpacing: 3 });
  T(s, "SI modellari nochiziqli bog‘liqliklarni hisobga olgani uchun qisqa muddatli inflyatsiya prognozida ARIMA modelidan aniqroq natija berishi mumkin.", { x: 2.05, y: 5.2, w: 10.4, h: 0.8, fontFace: P.head, fontSize: 16 });
  T(s, "INI — iste’mol narxlari indeksi", { x: 0.6, y: 6.3, w: 6, h: 0.3, fontSize: 10, color: P.muted });

  // 11 — Opportunities vs risks
  s = h.slide("LIGHT");
  header(s, "09 — BALANS", "Imkoniyatlar va xavflar");
  const op = [["Tezlik", "Oylar o‘rniga haftalar: adabiyot va ma’lumot bilan ishlash tezlashadi"], ["Katta ma’lumotlar", "Millionlab yozuvlarni qayta ishlash imkoni"], ["Til to‘sig‘i yo‘qoladi", "Xorijiy manbalarni tezkor tarjima va sharhlash"], ["Teng imkoniyat", "Kichik jamoalar ham murakkab tahlil qila oladi"]];
  const rk = [["“Gallyutsinatsiya”", "SI mavjud bo‘lmagan manba va raqamlarni “to‘qib” chiqarishi mumkin"], ["Plagiat va mualliflik", "Matn kimga tegishli ekani noaniq bo‘lib qoladi"], ["Maxfiylik", "Ma’lumotlar uchinchi tomon serverlariga uzatiladi"], ["Tanqidiy fikr susayishi", "Tayyor javobga haddan tashqari tayanish"]];
  for (const [x, fill, list, ttl, ic, c] of [[0.6, P.soft, op, "Imkoniyatlar", "LuTrendingUp", P.acc], [6.78, P.soft2, rk, "Xavflar", "LuTriangleAlert", P.acc2]]) {
    card(s, x, 1.85, 5.95, 4.8, fill, true);
    circle(s, x + 0.35, 2.15, 0.7, c, await I(ic));
    T(s, ttl, { x: x + 1.25, y: 2.15, w: 4, h: 0.7, fontFace: P.head, fontSize: 24, bold: true, valign: "middle" });
    list.forEach(([a, b], i) => {
      T(s, a, { x: x + 0.4, y: 3.1 + i * 0.86, w: 5.2, h: 0.35, fontSize: 15, bold: true, color: c === P.acc ? "0E7F76" : "9A6A12" });
      T(s, b, { x: x + 0.4, y: 3.43 + i * 0.86, w: 5.2, h: 0.4, fontSize: 12, color: "34495A" });
    });
  }
  s.addShape("ellipse", { x: 6.27, y: 3.85, w: 0.8, h: 0.8, fill: { color: P.dark }, line: { color: "FFFFFF", width: 3 } });
  T(s, "VS", { x: 6.27, y: 3.85, w: 0.8, h: 0.8, fontSize: 14, bold: true, color: "FFFFFF", align: "center", valign: "middle" });

  // 12 — Ethics
  s = h.slide("LIGHT");
  header(s, "10 — AKADEMIK HALOLLIK", "SI bilan ishlashning 5 qoidasi");
  card(s, 0.6, 1.85, 4.2, 4.8, P.dark);
  circle(s, 1.0, 2.25, 1.0, P.acc, await I("LuShieldCheck"));
  T(s, "SI — vosita.\nMuallif va javobgar — tadqiqotchi.", { x: 1.0, y: 3.6, w: 3.5, h: 1.8, fontFace: P.head, fontSize: 24, bold: true, color: "FFFFFF" });
  T(s, "Har qanday xulosa uchun mas’uliyat insonda qoladi.", { x: 1.0, y: 5.55, w: 3.4, h: 0.7, fontSize: 13, color: "B8CCD4" });
  const rules = [
    "SI ishlatilganini metodologiya bo‘limida ochiq ko‘rsating",
    "Har bir iqtibos va raqamni asl manbadan tekshiring",
    "Shaxsiy va maxfiy ma’lumotni ochiq SI xizmatlariga yuklamang",
    "Xulosa va talqinni o‘zingiz yozing — SI faqat yordamchi",
    "Ishni antiplagiat tizimidan o‘tkazing",
  ];
  rules.forEach((r, i) => {
    const y = 1.85 + i * 0.98;
    card(s, 5.15, y, 7.58, 0.82);
    s.addShape("ellipse", { x: 5.35, y: y + 0.16, w: 0.5, h: 0.5, fill: { color: i % 2 ? P.acc2 : P.acc }, line: { type: "none" } });
    T(s, String(i + 1), { x: 5.35, y: y + 0.16, w: 0.5, h: 0.5, fontSize: 15, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
    T(s, r, { x: 6.1, y, w: 6.4, h: 0.82, fontSize: 15, valign: "middle" });
  });

  // 13 — Barriers
  s = h.slide("LIGHT");
  header(s, "11 — MUAMMOLAR", "O‘zbekistondagi asosiy to‘siqlar");
  const bar = [
    ["Infratuzilma", "Hisoblash quvvati (GPU) va litsenziyali dasturlarga kirish cheklangan", "LuServer"],
    ["Til resurslari", "O‘zbek tilidagi ilmiy korpus va SI modellari hali yetarli emas", "LuLanguages"],
    ["Malaka", "Tadqiqotchilarning raqamli va statistik savodxonligi turlicha", "LuGraduationCap"],
    ["Ma’lumotlar", "Mikro darajadagi ochiq ma’lumotlar kam, ayrim qatorlar uzilgan", "LuDatabaseZap"],
  ];
  for (let i = 0; i < 4; i++) {
    const [t, d, ic] = bar[i], x = 0.6 + i * 3.1;
    card(s, x, 1.85, 2.85, 4.8);
    T(s, String(i + 1).padStart(2, "0"), { x: x + 0.3, y: 2.0, w: 2.3, h: 1.0, fontFace: P.head, fontSize: 54, bold: true, color: "E3ECEE" });
    circle(s, x + 0.3, 3.05, 0.8, i % 2 ? P.dark : P.acc, await I(ic));
    T(s, t, { x: x + 0.3, y: 4.1, w: 2.3, h: 0.45, fontSize: 18, bold: true });
    T(s, d, { x: x + 0.3, y: 4.6, w: 2.3, h: 1.3, fontSize: 14, color: "4A5B68" });
    pill(s, i < 2 ? "Ta’sir: yuqori" : "Ta’sir: o‘rta", x + 0.3, 6.0, 1.75, i < 2 ? P.soft2 : P.soft, i < 2 ? "9A6A12" : "0E7F76");
  }

  // 14 — Roadmap staircase
  s = h.slide("LIGHT");
  header(s, "12 — TAKLIFLAR", "Yo‘l xaritasi: 4 qadam");
  const road = [
    ["“SI va tadqiqot” kursi", "Magistratura va doktoranturada majburiy modul"],
    ["Hisoblash markazlari", "Universitetlararo GPU klaster va dasturiy litsenziyalar"],
    ["O‘zbek ilmiy korpusi", "Dissertatsiya va maqolalarning ochiq raqamli bazasi"],
    ["Akademik SI siyosati", "Har bir OTMda SI dan foydalanishning aniq qoidalari"],
  ];
  road.forEach(([t, d], i) => {
    const x = 0.6 + i * 3.1, hh = 1.0 + i * 0.6, top = 6.6 - hh;
    s.addShape("roundRect", { x, y: top, w: 2.9, h: hh, rectRadius: 0.1, fill: { color: ["7FD3CA", "3FBBAE", P.acc, "0E6F68"][i] }, line: { type: "none" } });
    T(s, String(i + 1).padStart(2, "0"), { x: x + 0.25, y: top + hh - 0.85, w: 2, h: 0.7, fontFace: P.head, fontSize: 34, bold: true, color: "FFFFFF", valign: "bottom" });
    T(s, t, { x, y: top - 1.3, w: 2.9, h: 0.45, fontSize: 16, bold: true });
    T(s, d, { x, y: top - 0.85, w: 2.8, h: 0.75, fontSize: 12, color: "4A5B68" });
  });

  // 15 — Conclusion
  s = h.slide("DARK");
  T(s, "XULOSA", { x: 0.8, y: 0.8, w: 6, h: 0.3, fontSize: 12, bold: true, color: P.acc, charSpacing: 4 });
  T(s, "Sun’iy intellekt tadqiqotchining o‘rnini bosmaydi — u tadqiqotchining imkoniyatlarini kengaytiradi.", { x: 0.8, y: 1.25, w: 11.5, h: 1.8, fontFace: P.head, fontSize: 34, bold: true, italic: true, color: "FFFFFF" });
  const tk = [
    ["Huquqiy asos tayyor", "Davlat strategiyalari SI ni ilm-fanda qo‘llashni qo‘llab-quvvatlaydi"],
    ["Vaqt ikki baravar tejaladi", "To‘g‘ri tanlangan vositalar tadqiqot siklini sezilarli qisqartiradi"],
    ["Halollik — majburiy shart", "Tekshirish, ochiqlik va tanqidiy fikr SI natijasini ilmiy qiladi"],
  ];
  tk.forEach(([a, b], i) => {
    const x = 0.8 + i * 3.95;
    T(s, String(i + 1).padStart(2, "0"), { x, y: 3.55, w: 1, h: 0.5, fontFace: P.head, fontSize: 26, bold: true, color: P.acc });
    T(s, a, { x, y: 4.1, w: 3.6, h: 0.4, fontSize: 17, bold: true, color: "FFFFFF" });
    T(s, b, { x, y: 4.5, w: 3.5, h: 0.9, fontSize: 13, color: "B8CCD4" });
  });
  T(s, "E’tiboringiz uchun rahmat!", { x: 0.8, y: 5.85, w: 8, h: 0.6, fontFace: P.head, fontSize: 26, bold: true, color: P.acc2 });

  await h.pres.writeFile({ fileName: "SI_va_AT_ilmiy_tadqiqotlarda.pptx" });
  console.log("done");
})();

