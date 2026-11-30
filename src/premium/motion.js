'use strict';
// src/premium/motion.js — premium decks only: slide transitions + build-in animations that play in slideshow mode.
// pptxgenjs cannot write these, so the finished .pptx is opened as a zip and every slide XML gets <p:transition> and <p:timing>.
// Basic decks never go through here.

const JSZip = require('jszip');

const EMU = 914400;

// one transition per world, so the three worlds also *feel* different when presented
const TRANSITIONS = {
  aurora: i => (i % 5 === 4 ? '<p:push dir="u"/>' : '<p:fade/>'),
  blueprint: i => (i % 2 ? '<p:wipe dir="r"/>' : '<p:wipe dir="l"/>'),
  atlas: i => (i % 4 === 3 ? '<p:fade/>' : '<p:push dir="l"/>'),
  dossier: () => '<p:fade/>',
  swiss: () => '<p:push dir="l"/>',
};
const SPEED = { aurora: 'slow', blueprint: 'med', atlas: 'med', dossier: 'med', swiss: 'med' };

/** Elements of a slide that get an entrance effect, in drawing order (capped so a slide builds in about two seconds). */
function targets(xml) {
  const out = [];
  const re = /<p:(sp|pic|graphicFrame|cxnSp)>[\s\S]*?<\/p:\1>/g;
  let m;
  while ((m = re.exec(xml))) {
    const el = m[0], kind = m[1];
    const id = (/<p:cNvPr id="(\d+)"/.exec(el) || [])[1];
    if (!id) continue;
    const ext = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(el);
    const w = ext ? +ext[1] / EMU : 0, h = ext ? +ext[2] / EMU : 0, area = w * h;
    const hasText = /<a:t>[^<]+<\/a:t>/.test(el);
    if (kind === 'pic') { if (w > 12 && h > 6.8) continue; out.push({ id, fx: 'fade' }); } // full-slide pictures are the ground: no effect
    else if (kind === 'graphicFrame') out.push({ id, fx: 'wipe' });
    else if (kind === 'sp' && (hasText || area >= 0.8)) out.push({ id, fx: hasText && area < 0.8 ? 'fade' : 'wipeUp' });
  }
  return out.slice(0, 18);
}

const FX = {
  fade: { preset: 10, sub: 0, filter: 'fade', dur: 600 },
  wipe: { preset: 22, sub: 8, filter: 'wipe(left)', dur: 900 },
  wipeUp: { preset: 22, sub: 1, filter: 'wipe(up)', dur: 700 },
};

function effect(t, idx, ids) {
  const f = FX[t.fx], delay = idx === 0 ? 0 : Math.min(idx * 110, 2200);
  const a = ids.next(), b = ids.next(), c = ids.next();
  return `<p:par><p:cTn id="${a}" presetID="${f.preset}" presetClass="entr" presetSubtype="${f.sub}" fill="hold" nodeType="${idx === 0 ? 'afterEffect' : 'withEffect'}"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>`
    + `<p:set><p:cBhvr><p:cTn id="${b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${t.id}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`
    + `<p:animEffect transition="in" filter="${f.filter}"><p:cBhvr><p:cTn id="${c}" dur="${f.dur}"/><p:tgtEl><p:spTgt spid="${t.id}"/></p:tgtEl></p:cBhvr></p:animEffect>`
    + '</p:childTnLst></p:cTn></p:par>';
}

function timing(list) {
  if (!list.length) return '';
  let n = 5;
  const ids = { next: () => n++ };
  const inner = list.map((t, i) => effect(t, i, ids)).join('');
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
    + '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
    + '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
    + `<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`
    + '</p:childTnLst></p:cTn></p:par>'
    + '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    + '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
}

/**
 * @param {Buffer} buf  finished .pptx
 * @param {string} world  aurora | blueprint | atlas | dossier | swiss
 * @returns {Promise<Buffer>} the same deck with transitions and animations (unchanged when anything goes wrong)
 */
async function addMotion(buf, world) {
  try {
    const zip = await JSZip.loadAsync(buf);
    const names = Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1], 10) - parseInt(b.match(/(\d+)\.xml/)[1], 10));
    const pick = TRANSITIONS[world] || TRANSITIONS.aurora, spd = SPEED[world] || 'med';
    for (let i = 0; i < names.length; i++) {
      let xml = await zip.file(names[i]).async('string');
      if (xml.includes('<p:timing') || xml.includes('<p:transition')) continue;
      const add = `<p:transition spd="${spd}">${pick(i)}</p:transition>` + timing(targets(xml));
      xml = xml.replace(/(<\/p:clrMapOvr>)/, `$1${add}`);
      zip.file(names[i], xml);
    }
    return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (e) {
    console.warn('[premium] motion failed, keeping a static deck:', e.message);
    return buf;
  }
}

module.exports = { addMotion, targets, timing };
