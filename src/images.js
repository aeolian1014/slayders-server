'use strict';
// src/images.js — real AI pictures for presentations, made before the file agent runs.
// The file agent was told to generate pictures itself, but it sometimes drew abstract SVG
// art in code instead; doing it here guarantees real pictures.

const fs = require('node:fs');
const path = require('node:path');
const { runAgy } = require('./ai');

const PROMPT_MODEL = 'gemini-3.8-flash-medium';
const IMAGE_MODEL = 'gemini-3.8-flash-high';
const PARALLEL = 3;
const MIN_BYTES = 150 * 1024; // real photos are 0.5-3 MB; code-drawn art is much smaller

function extractJsonArray(text) {
  const s = text.indexOf('['), e = text.lastIndexOf(']');
  if (s === -1 || e <= s) return null;
  try { return JSON.parse(text.slice(s, e + 1)); } catch { return null; }
}

async function planPictures(plan, count, cwd) {
  const prompt = [
    `Plan ${count} pictures for a university presentation. Topic: "${plan.topic || plan.title}". Subject: ${plan.subject || ''}. Style wish: ${plan.style || 'premium, modern'}.`,
    'Return ONLY a JSON array, no other text. Each item: {"use": "cover" | "full" | "split" | "closing", "about": "what the slide is about, in Uzbek, max 8 words", "prompt": "English image prompt"}.',
    'Exactly 1 cover (first), 1 closing (last), 2 full, the rest split.',
    'Prompts: cinematic, photo-realistic or premium 3D render, one consistent color grade for the whole set, 16:9, real people/places/objects/scenes that fit each point; use Uzbek context where natural (Uzbek students, Tashkent or Samarqand, Uzbek universities, factories, fields).',
    'Every prompt must end with: "no text, no letters, no logos, no watermark".',
  ].join('\n');
  const r = await runAgy({ model: PROMPT_MODEL, prompt, cwd, timeoutSec: 180, family: 'gemini' });
  const list = r.ok ? extractJsonArray(r.text) : null;
  return Array.isArray(list) ? list.filter(p => p && p.prompt).slice(0, count) : [];
}

async function makeOne(item, file, jobDir) {
  const prompt = `Generate exactly one image with your image generation tool (or image-generator subagent). Do NOT draw it with code, SVG or canvas. Image: ${item.prompt}. Wide 16:9. Save it as images/${file} in the current folder. Reply only with the file name.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    await runAgy({ model: IMAGE_MODEL, prompt, cwd: jobDir, timeoutSec: 300, family: 'gemini' });
    const p = path.join(jobDir, 'images', file);
    if (fs.existsSync(p) && fs.statSync(p).size >= MIN_BYTES) return true;
    try { fs.unlinkSync(p); } catch { /* not there */ }
  }
  return false;
}

/** @returns {Promise<{file:string, use:string, about:string}[]>} pictures saved in jobDir/images */
async function makePictures(plan, jobDir, count = 7) {
  fs.mkdirSync(path.join(jobDir, 'images'), { recursive: true });
  const items = await planPictures(plan, count, jobDir);
  const done = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      const file = String(i + 1).padStart(2, '0') + '.png';
      if (await makeOne(items[i], file, jobDir)) done.push({ file, use: items[i].use, about: items[i].about || '' });
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return done.sort((a, b) => a.file.localeCompare(b.file));
}

module.exports = { makePictures };
