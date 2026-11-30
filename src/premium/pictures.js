'use strict';
// src/premium/pictures.js — premium pictures: stock only for named real places/objects that are NOT under full-bleed text,
// AI images for everything else; gives up at once when the image quota is exhausted (no 6 minutes of waiting for nothing).

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { runAgy, quotaExhaustedRecently, withImageSlot } = require('../ai');

const IMAGE_MODEL = 'gemini-3.8-flash-high';
const MIN_BYTES = 150 * 1024; // code-drawn art is much smaller than a real picture
const UA = 'SlaydersAI/1.0 (https://t.me/sldrsbot)';
const API = 'https://commons.wikimedia.org/w/api.php';
// pictures with readable text are not allowed: judged by the Wikimedia title + description
const BAD = /\b(signs?|signage|books?|documents?|newspapers?|posters?|banners?|facult\w*|courts?|dockets?|typewriters?|texts?|letters?|pages?|labels?|manuscripts?|inscriptions?|plaques?|maps?|menus?|certificates?|diplomas?|flyers?|brochures?|screenshots?|logos?|library|libraries|archives?|notice|scripts?|headlines?|cover)\b/i;
// Reject Wikimedia files whose file name contains any of these forbidden words
const BAD_FILE_WORD = /sign|book|document|newspaper|poster|banner|faculty|court|docket|typewriter|text|letter|page|label|plaque|map/i;
const FULL_BLEED = new Set(['cover', 'statement', 'quote', 'closing']); // text sits on top of these: never a stock photo
const QUOTA = /quota|resource_exhausted/i;
const NOTHING_S = 150; // one picture takes ~110-140 s; if none has arrived by now the image service is stalled: stop waiting

async function wikiSearch(query, ms) {
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20`
    + `&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const pages = Object.values((await res.json()).query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.map(p => ({ title: p.title || '', ...(p.imageinfo?.[0] || {}) })).filter(i => i.url);
}

/** Stock photo of a named place/object, never one whose title or description hints at readable text. */
async function stock(query, outPath, used, deadline) {
  const words = String(query).trim().split(/\s+/).slice(0, 5);
  for (const q of [words.join(' '), words.slice(0, 2).join(' ')].filter((x, i, a) => x && a.indexOf(x) === i)) {
    if (Date.now() > deadline - 3000) return null;
    let list;
    try { list = await wikiSearch(q, Math.min(8000, deadline - Date.now())); } catch { continue; }
    const keys = q.toLowerCase().split(/[\s-]+/).filter(w => w.length > 3);
    const meta = i => `${i.title} ${i.extmetadata?.ImageDescription?.value || ''} ${i.extmetadata?.ObjectName?.value || ''} ${i.extmetadata?.Categories?.value || ''}`.replace(/<[^>]*>/g, ' ');
    const fileName = i => decodeURIComponent((i.url || '').split('/').pop() || '').toLowerCase();
    const named = i => { const n = fileName(i); return keys.some(k => n.includes(k)); };
    const picks = list.filter(i => {
      if (!/jpeg|png/.test(i.mime) || i.width < 1400 || i.width < i.height * 1.2 || used.has(i.url)) return false;
      const fn = fileName(i);
      if (BAD_FILE_WORD.test(fn) || BAD_FILE_WORD.test(i.title || '')) return false;
      if (BAD.test(meta(i)) || BAD.test(fn.replace(/[_\W]+/g, ' '))) return false;
      return named(i);
    });
    for (const i of picks.slice(0, 3)) {
      if (Date.now() > deadline - 2000) return null;
      try {
        const res = await fetch(i.thumburl || i.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(Math.min(10000, deadline - Date.now())) });
        if (!res.ok) continue;
        await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(1600, 900, { fit: 'cover', position: 'attention' }).jpeg({ quality: 86 }).toFile(outPath);
        used.add(i.url);
        return outPath;
      } catch { /* try the next one */ }
    }
  }
  return null;
}

/** AI picture (image-generator subagent). Sets ctl.quota and stops everything when the quota is exhausted. */
async function generate(item, jobDir, deadline, ctl) {
  const file = item.id + '.png', p = path.join(jobDir, 'images', file);
  const prompt = `Generate exactly one image with your image generation tool (or image-generator subagent). Do NOT draw it with code, SVG or canvas. Image: ${item.prompt}. Wide 16:9. Save it as images/${file} in the current folder. Reply only with the file name.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = Math.floor((deadline - Date.now()) / 1000);
    if (ctl.noAI) break;
    if (left < 40 || ctl.quota || quotaExhaustedRecently(10)) {
      if (!ctl.quota && quotaExhaustedRecently(10)) {
        ctl.quota = 'recent quota exhaustion';
        if (ctl.stop) ctl.stop();
      }
      break;
    }
    let r;
    try {
      r = await withImageSlot(() => runAgy({ model: IMAGE_MODEL, prompt, cwd: jobDir, timeoutSec: Math.min(Math.floor((deadline - Date.now()) / 1000) - 3, 110), family: 'gemini', skipPerms: true }));
    } catch (err) {
      if (QUOTA.test(err.message)) {
        ctl.quota = err.message;
        console.warn(`[premium] image quota exhausted, giving up on pictures: ${err.message}`);
        if (ctl.stop) ctl.stop();
        break;
      }
      r = { ok: false, text: err.message };
    }
    try { fs.writeFileSync(path.join(jobDir, `raw-image-${item.id}-${attempt}.txt`), r.text); } catch { /* debug only */ }
    if (fs.existsSync(p) && fs.statSync(p).size >= MIN_BYTES) { ctl.ai++; return p; }
    const tail = String(r.text).replace(/\s+/g, ' ').slice(-200);
    if (QUOTA.test(r.text)) { ctl.quota = tail; console.warn(`[premium] image quota exhausted, giving up on pictures: ${tail}`); if (ctl.stop) ctl.stop(); break; }
    console.warn(`[premium] picture ${item.id} attempt ${attempt + 1} failed: ${tail}`);
    try { fs.unlinkSync(p); } catch { /* not there */ }
  }
  return null;
}

/**
 * @param {Array<{id,kind,query,prompt}>} images
 * @param {Object<string,Set<string>>} usage image id -> layouts that use it
 * @returns {Promise<Object<string,string>>} id -> picture path (only the ones ready at the deadline / before a quota stop)
 */
async function makePremiumPictures(images, usage, jobDir, deadline) {
  fs.mkdirSync(path.join(jobDir, 'images'), { recursive: true });
  const map = {}, used = new Set(), ctl = { quota: '', stop: null, ai: 0 };
  const aborted = new Promise(r => { ctl.stop = r; });
  const one = async i => {
    const layouts = [...(usage[i.id] || [])];
    if (!layouts.length) return; // not used by any slide
    const stockOk = i.kind === 'real' && i.query && !layouts.some(l => FULL_BLEED.has(l));
    const stockTo = path.join(jobDir, 'images', i.id + '.jpg');
    const stockP = i.query ? stock(i.query, stockTo, used, deadline).catch(() => null) : Promise.resolve(null); // search starts now, in parallel
    const f = (stockOk && await stockP) || await generate(i, jobDir, deadline, ctl) || (layouts.includes('statement') ? null : await stockP);
    if (f) map[i.id] = f;
  };
  const PRIO = { cover: 0, image_split: 1, hero_number: 2, closing: 3, quote: 4, statement: 5 };
  const rank = i => Math.min(...[...(usage[i.id] || [])].map(l => (l in PRIO ? PRIO[l] : 9)), 9);
  const all = Promise.all([...images].sort((a, b) => rank(a) - rank(b)).map(i => one(i).catch(() => {})));
  let timer;
  const watch = setTimeout(() => { // stalled image service: nothing arrived at all
    if (!ctl.ai) { ctl.noAI = true; console.warn('[premium] no AI picture after ' + NOTHING_S + ' s: the rest come from stock photos'); }
  }, NOTHING_S * 1000);
  await Promise.race([all, aborted, new Promise(r => { timer = setTimeout(r, Math.max(0, deadline - Date.now()) + 60 * 1000); })]);
  clearTimeout(timer); clearTimeout(watch);
  return Object.assign({ }, map);
}

module.exports = { makePremiumPictures, FULL_BLEED, BAD };
