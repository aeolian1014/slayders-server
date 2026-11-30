'use strict';
// src/fast/fit.js — text measuring: how many lines will this text take, and what font size fits a box.

const WF = { 'Segoe UI': 1.0, Georgia: 1.02, Calibri: 0.9, 'Trebuchet MS': 1.0, Cambria: 0.95, // width vs Segoe UI
  // premium fonts: estimated on the wide side, so text wraps a little early rather than late
  'Bahnschrift SemiBold Condensed': 0.8, 'Bahnschrift SemiBold': 1.0, Bahnschrift: 0.98, 'Sitka Banner': 0.98,
  'Cascadia Mono': 1.32, 'Segoe UI Light': 0.98, 'Segoe UI Semibold': 1.03, 'Segoe UI Black': 1.14 };
const LH = 1.2;       // we set exact line spacing = 1.2 x pt in every text box
const SAFETY = 0.95;  // wrap a bit earlier than the estimate, never later

const WFB = { Calibri: 0.84, Georgia: 1.13, Cambria: 1.05 }; // Calibri bold is barely wider than regular; serif bold runs wide
function charW(font, pt, bold) { return (bold ? 0.50 : 0.46) * ((bold && WFB[font]) || WF[font] || 1) * pt / 72; }

function wrapLines(text, w, pt, font, bold) {
  const max = Math.max(1, Math.floor((w * SAFETY) / charW(font, pt, bold)));
  const lines = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > max) { if (cur) { lines.push(cur); cur = ''; } lines.push(word.slice(0, max)); word = word.slice(max); }
      if (!cur) cur = word;
      else if (cur.length + 1 + word.length <= max) cur += ' ' + word;
      else { lines.push(cur); cur = word; }
    }
    lines.push(cur);
  }
  return lines;
}

const lineH = pt => pt * LH / 72;
function measure(text, w, pt, font, bold) {
  const lines = wrapLines(text, w, pt, font, bold);
  return { lines: lines.length, h: lines.length * lineH(pt) };
}

/** Largest font size in [minPt,maxPt] where text fits boxW x boxH; ellipsizes only at minPt. */
function fitText(text, boxW, boxH, maxPt, minPt, o = {}) {
  const font = o.font || 'Segoe UI', bold = !!o.bold;
  text = String(text == null ? '' : text).trim();
  for (let pt = maxPt; pt >= minPt; pt -= 1) {
    const m = measure(text, boxW, pt, font, bold);
    if (m.h <= boxH + 1e-6) return { pt, text, lines: m.lines, h: m.h };
  }
  const pt = minPt, words = text.split(/\s+/);
  while (words.length > 1) {
    words.pop();
    const t = words.join(' ').replace(/[,;:\-–.\s]+$/, '') + '…';
    const m = measure(t, boxW, pt, font, bold);
    if (m.h <= boxH + 1e-6) return { pt, text: t, lines: m.lines, h: m.h };
  }
  const m = measure(words[0] || '', boxW, pt, font, bold);
  return { pt, text: words[0] || '', lines: m.lines, h: Math.min(m.h, boxH) };
}

/** One-line label that never wraps: shrink, then ellipsize. */
function fitLine(text, boxW, maxPt, minPt, o = {}) { return fitText(text, boxW, lineH(minPt) + 1e-4, maxPt, minPt, o); }

/** Largest size in [minPt,maxPt] that keeps the text on ONE line (fitLine above always lands on minPt for big type). */
function fitOne(text, boxW, maxPt, minPt, o = {}) {
  for (let pt = maxPt; pt > minPt; pt -= 2) if (measure(text, boxW, pt, o.font || 'Segoe UI', !!o.bold).lines === 1) return { pt, text: String(text), h: lineH(pt) };
  return fitLine(text, boxW, minPt, minPt, o);
}

/** Width a one-line label needs (plus letter spacing in pt). */
function textW(text, pt, font, bold, spacingPt = 0) { return String(text).length * (charW(font, pt, bold) + spacingPt / 72); }

module.exports = { fitText, fitLine, fitOne, measure, wrapLines, textW, charW, lineH, LH };
