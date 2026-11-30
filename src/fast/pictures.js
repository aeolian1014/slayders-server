'use strict';
// src/fast/pictures.js — generate the deck pictures in parallel, with a hard deadline.

const fs = require('node:fs');
const path = require('node:path');
const { runAgy, withImageSlot } = require('../ai');
const { stockPhoto } = require('./stock');

const IMAGE_MODEL = 'gemini-3.8-flash-high';
const MIN_BYTES = 150 * 1024; // code-drawn art is much smaller than a real picture

async function makeOne(item, jobDir, deadline, maxSec = 150) {
  const file = item.id + '.png';
  const p = path.join(jobDir, 'images', file);
  const prompt = `Generate exactly one image with your image generation tool (or image-generator subagent). Do NOT draw it with code, SVG or canvas. Image: ${item.prompt}. Wide 16:9. Save it as images/${file} in the current folder. Reply only with the file name.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = Math.floor((deadline - Date.now()) / 1000);
    if (left < 40) break;
    // agy stops itself at --print-timeout (= the deadline); runAgy's kill is only the safety net
    const r = await withImageSlot(() => runAgy({ model: IMAGE_MODEL, prompt, cwd: jobDir, timeoutSec: Math.min(left - 3, maxSec), family: 'gemini', skipPerms: true }));
    if (fs.existsSync(p) && fs.statSync(p).size >= MIN_BYTES) return p;
    console.warn(`[fast] picture ${item.id} attempt ${attempt + 1} failed: ${String(r.text).replace(/s+/g, ' ').slice(-220)}`);
    try { fs.unlinkSync(p); } catch { /* not there */ }
  }
  return null;
}

/** @returns {Promise<Object<string,string>>} map id -> absolute png path (only the ones ready at the deadline) */
async function makePictures(images, jobDir, deadline) {
  fs.mkdirSync(path.join(jobDir, 'images'), { recursive: true });
  const map = {};
  const used = new Set();
  const one = async i => {
    const stock = () => i.query ? stockPhoto(i.query, path.join(jobDir, 'images', i.id + '.jpg'), used, deadline) : null;
    // real places/things: stock photo (seconds), AI as backup; ideas: AI only, since a
    // keyword-matched stock photo of an idea is usually wrong and worse than no picture
    const f = i.kind === 'real'
      ? (await stock()) || (await makeOne(i, jobDir, deadline))
      : i.kind === 'paint' // premium: painted in the look (the tool is slow: up to 6 min), a stock photo fetched alongside as backup
        ? await (async () => { const sP = stock().catch(() => null); return (await makeOne(i, jobDir, deadline, 360)) || (await sP); })()
        : await makeOne(i, jobDir, deadline);
    if (f) map[i.id] = f;
  };
  const all = Promise.all(images.map(i => one(i).catch(() => {})));
  // runAgy can overrun (quota switch = a second full run), so never wait past the deadline
  let timer;
  await Promise.race([all, new Promise(r => { timer = setTimeout(r, Math.max(0, deadline - Date.now())); })]);
  clearTimeout(timer);
  return Object.assign({}, map);
}

/** 4 picture prompts from the plan alone, so pictures can start at second 0 while the content is still being written. */
async function writeImagePrompts(plan, jobDir) {
  const prompt = [
    `University presentation. Topic: "${plan.topic || plan.title}". Subject: ${plan.subject || ''}.`,
    'For each of 6 pictures give {"kind": "real" if it shows a real place, monument, historical object, landscape or a common real-world scene a stock photo would show well, else "concept", "query": "2-4 English words for a stock photo search (e.g. Registan Samarkand, wheat field harvest, hospital surgeons)", "prompt": "English image prompt"}.',
    'LOOK of every prompt: natural documentary photograph, ordinary daylight or normal indoor light, 35mm lens, candid not posed, true-to-life colours, real textures (paper, wood, soil, metal, fabric), slight imperfections, normal framing. Never: 3D render, CGI, neon, glow, holographic, futuristic or cyber look, glossy plastic skin, symmetrical stock-photo poses, teal-and-orange grade, dramatic lens flare, oversaturated colours. People look ordinary (mixed ages, everyday clothes), shown from the side or back or at medium distance, no close-up faces. Real scenes that fit the topic (Uzbek context where natural: Tashkent, Samarkand, Uzbek students, markets, factories, fields, universities, museums). Each prompt 25-45 words.',
    '1 = wide establishing photo for the cover; 2 = people doing the real activity of the topic, medium shot; 3 = a real object or detail that stands for the key idea (hands, documents, tools, a plant, a device), close but not on a face; 4 = calm hopeful wide scene for the closing slide; 5 = an everyday real-life situation connected to the topic; 6 = a place or workspace connected to the topic (lab, classroom, field, office, library).',
    'Every prompt must end with: "natural photograph, no text, no letters, no logos, no watermark".',
    'Return ONLY a JSON array of exactly 6 such objects.',
  ].join(String.fromCharCode(10));
  try {
    const r = await runAgy({ model: 'gemini-3.8-flash-medium', prompt, cwd: jobDir, timeoutSec: 60, family: 'gemini' });
    const t = String(r.text), s = t.indexOf('['), e = t.lastIndexOf(']');
    const list = JSON.parse(t.slice(s, e + 1));
    if (Array.isArray(list) && list.length >= 6 && list.every(x => x && typeof x.prompt === 'string' && x.prompt.length > 20)) return list.slice(0, 6).map((x, i) => ({ id: 'img' + (i + 1), prompt: x.prompt, query: String(x.query || '').slice(0, 60), kind: x.kind === 'real' && i !== 3 ? 'real' : 'concept' })); // the closing picture (4) is always AI: stock photos there showed street signs and unrelated scenes
  } catch (err) { console.warn('[fast] image prompts failed, using templates:', err.message); }
  const topic = plan.topic || plan.title, tail = ', natural documentary photograph, ordinary daylight, 35mm, candid, true-to-life colours, no 3D render, no neon, no close-up faces, no text, no letters, no logos, no watermark';
  return [`Wide establishing photo related to "${topic}" in Uzbekistan, morning light`, `Ordinary people doing the real activity of "${topic}", medium shot, Uzbek context`, `A real object or detail that stands for the key idea of "${topic}", soft window light`, `Calm hopeful wide scene in Uzbekistan related to "${topic}", evening daylight`, `Everyday real-life situation connected to "${topic}", candid`, `A real workspace or place connected to "${topic}", natural light`].map((x, i) => ({ id: 'img' + (i + 1), prompt: x + tail, query: String(topic).split(/\s+/).slice(0, 3).join(' '), kind: 'concept' }));
}

module.exports = { makePictures, writeImagePrompts };
