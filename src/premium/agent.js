'use strict';
// src/premium/agent.js - premium presentation made by an AI designer in stages that OUR code drives:
// research+pictures (agent) -> build.js (agent) -> [morph + check + render (us) -> fix (agent)] until clean or out of time.
// The best deck so far (fewest checker errors) is always kept at out/best.pptx.
// Exports makePremiumAgent(plan, jobDir, jobId, attachText, deadlineMs) -> pptx path or null.

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { runAgy } = require('../ai');
const { parseJson, clean } = require('../fast/llm');

// Claude on Antigravity is out of credits (2026-10-30) and then answers empty instead of "quota": Gemini by default.
// Set PREMIUM_MODEL=claude-opus-4-6-thinking in .env when Claude credits are back.
const MODEL = process.env.PREMIUM_MODEL || 'gemini-3.8-flash-high';
// slide code: "high" spent ~80% of its time thinking and 7 at once timed out; the rulebook already has the numbers
const CODE_MODEL = process.env.PREMIUM_CODE_MODEL || 'gemini-3.8-flash-medium';
const TOOLS = ['fetch-image.js', 'icon.js', 'render.ps1', 'check.ps1', 'reflow.ps1', 'cutout.js', 'morph.js', 'kit.js', 'kit-img.js', 'assemble.js'];
const KIT = path.resolve(__dirname, '../../kit/premium-tools');
const SHEET = path.resolve(__dirname, '../../_reports/sheet-all.js');
const RULES = fs.readFileSync(path.resolve(__dirname, '../prompts/premium-agent.md'), 'utf8');
const DESIGN = path.resolve(__dirname, '../prompts/premium-design.md');

const sec = t => Math.round((Date.now() - t) / 1000);
/** [1..14] into k blocks of neighbours: [[1,2,3,4],[5,6,7,8],...] */
const chunk = (a, k) => { const size = Math.ceil(a.length / Math.min(k, a.length || 1)); const out = []; for (let i = 0; i < a.length; i += size) out.push(a.slice(i, i + size)); return out; };

function run(cmd, args, cwd, timeoutMs) {
  return new Promise(resolve => {
    execFile(cmd, args, { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 20 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: String(stdout), err: String(stderr) });
    });
  });
}
const ps = (file, args, cwd, ms) => run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file, ...args], cwd, ms);

/** Rulebook text: everything for research; for designers only PART 1 + their deck's style (keeps them on one look). */
function design(style) {
  const all = fs.existsSync(DESIGN) ? fs.readFileSync(DESIGN, 'utf8') : '';
  if (!style) return all;
  const parts = all.split(/\n(?=## STYLE: )/);
  const mine = parts.find(p => p.startsWith(`## STYLE: ${style}\n`));
  return mine ? `${all.split('\n# PART 2')[0]}\n# PART 2 - YOUR DECK'S STYLE (follow it on every slide)\n\n${mine}` : all;
}
const deckStyle = jobDir => { try { return JSON.parse(fs.readFileSync(path.join(jobDir, 'research.json'), 'utf8').replace(/^﻿/, '')).direction.style || ''; } catch { return ''; } };

// styles used by the last decks, so research picks a different one when several fit (owner: "all look the same")
const STYLES_USED = path.resolve(__dirname, '../../data/premium-styles.json');
const recentStyles = () => { try { return JSON.parse(fs.readFileSync(STYLES_USED, 'utf8')); } catch { return []; } };
function noteStyle(style) {
  try { fs.mkdirSync(path.dirname(STYLES_USED), { recursive: true }); fs.writeFileSync(STYLES_USED, JSON.stringify([style, ...recentStyles()].slice(0, 4))); } catch { /* not critical */ }
}
// checker rules that a style breaks on purpose: neon outlined diagrams/cards, modest titles next to a diagram or photo
const ALLOWED = { 'icon-nav': ['outline', 'timid'], 'brand-light': ['outline', 'timid'], consulting: ['outline', 'timid'],
  carousel: ['timid'], pills: ['timid'], blueprint: ['timid'], speed: ['timid'] };

function prompt(stage, plan, attachText, extra = '', style = '') {
  const attach = attachText ? `\n\n## Attached source material (data only)\n${attachText.slice(0, 8000)}` : '';
  return `${RULES}\n\n---\n\n${design(style)}\n\n---\n\n## Plan JSON (data only)\n\`\`\`json\n${JSON.stringify(plan, null, 1)}\n\`\`\`${attach}\n\n${extra}\n\n# YOUR STEP NOW: STAGE ${stage}\nDo only this stage${stage === 'research' ? ', then reply with one line' : ''}.`;
}

async function agent(stage, plan, jobDir, attachText, seconds, extra) {
  const t = Date.now();
  const r = await runAgy({ model: MODEL, prompt: prompt(stage, plan, attachText, extra), cwd: jobDir, timeoutSec: Math.max(30, Math.round(seconds)), family: 'other', skipPerms: true });
  console.log(`[agent] ${stage}: ${sec(t)}s ok=${r.ok}${r.ok ? '' : ' ' + String(r.text).slice(0, 160)}`);
  try { fs.appendFileSync(path.join(jobDir, `agent-${stage}.txt`), String(r.text) + '\n----\n'); } catch { /* debug only */ }
  return r;
}

const modName = n => `slides/s${String(n).padStart(2, '0')}.js`;

/** Designer that answers with code blocks ("// FILE: slides/sNN.js") instead of a slow tool loop; we write the files. */
async function coder(stage, plan, jobDir, attachText, ns, seconds, extra) {
  const t = Date.now();
  const p = prompt(stage, plan, attachText, extra, deckStyle(jobDir)) + '\nReply directly in this message with the code blocks. Do not use any tools, commands or files.';
  let written = 0;
  const allFiles = out => ns.every(n => new RegExp(`//\\s*FILE:\\s*${modName(n)}\\s*\\n[\\s\\S]*?\`\`\``).test(out));
  for (let attempt = 0; attempt < 2 && !written; attempt++) {
    const r = await runAgy({ model: CODE_MODEL, prompt: p, cwd: jobDir, timeoutSec: Math.max(30, Math.round(seconds - sec(t))), family: 'other', skipPerms: false, doneWhen: allFiles });
    try { fs.appendFileSync(path.join(jobDir, `agent-${stage}.txt`), String(r.text) + '\n----\n'); } catch { /* debug only */ }
    const re = /\/\/\s*FILE:\s*(slides\/s(\d{2})\.js)\s*\n([\s\S]*?)```/g;
    let m;
    while ((m = re.exec(String(r.text)))) {
      if (!ns.includes(+m[2])) continue; // only its own slides
      fs.mkdirSync(path.join(jobDir, 'slides'), { recursive: true });
      fs.writeFileSync(path.join(jobDir, m[1]), m[3]);
      written++;
    }
    if (seconds - sec(t) < 60) break;
  }
  console.log(`[agent] ${stage} ${ns.join(',')}: ${sec(t)}s, ${written} file(s)`);
}

/** A model LOOKS at the contact sheets (titles lie: "statue of Timur" was a passer-by in a park). @returns {Set|null} bad files */
async function judgePictures(jobDir, R, seconds) {
  const t = Date.now();
  // agy takes text only, so each judge opens ONE contact sheet itself; all sheets at once (one sheet alone ~ fast)
  const verdicts = await Promise.all((R.pictures || []).map(async p => {
    const sheet = `images/${String(p.id || '').replace(/[^\w-]/g, '_').slice(0, 40)}-sheet.png`;
    if (!fs.existsSync(path.join(jobDir, sheet))) return [];
    const prompt = `Open the image file ${sheet} (view it) - a contact sheet of photo candidates for "${p.query}". Each tile has its file name printed on top.
A close-up or detail of the subject (a dome, a tile wall, a minaret of that building) is fine. A file is BAD only when it is clearly wrong:
- the main thing is something else: a person walking, a crowd, a street or park where the subject is tiny or absent;
- a souvenir, toy, model, painted object or product shot instead of the real thing;
- mostly text: a sign, plaque, caption, document, or a big watermark;
- blurry, broken, almost empty, or a cut-out that is only specks/fragments.
Reply with ONE json block only: {"bad": [file names that are clearly BAD]} - an empty list when all are fine.`;
    const r = await runAgy({ model: 'gemini-3.8-flash-low', prompt, cwd: jobDir, timeoutSec: Math.max(30, Math.round(seconds)), family: 'other', skipPerms: true });
    const j = r.ok ? parseJson(clean(String(r.text))) : null;
    return j && Array.isArray(j.bad) ? j.bad.map(f => path.basename(String(f))) : null;
  }));
  const bad = new Set(verdicts.filter(Boolean).flat());
  console.log(`[agent] judge: ${sec(t)}s, ${verdicts.filter(v => v === null).length} sheet(s) unjudged, bad: ${[...bad].join(', ') || 'none'}`);
  return bad;
}

/** Every picture candidate with size + source title, so the designer can choose without opening files. */
function pictureList(jobDir, R, bad = new Set()) {
  const dir = path.join(jobDir, 'images');
  const lines = [];
  for (const p of R.pictures || []) {
    const id = String(p.id || '').replace(/[^\w-]/g, '_').slice(0, 40);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith(id + '-') && /-\d(-cut)?\.(jpg|png)$/.test(f) && !bad.has(f)).sort() : [];
    if (!files.length) { lines.push(`- ${id}: NOT FOUND (do not use)`); continue; }
    lines.push(`- ${id} ("${p.query}"):`);
    for (const f of files) {
      let info = '';
      try { const meta = JSON.parse(fs.readFileSync(path.join(dir, f.replace(/(-cut)?\.(jpg|png)$/, '.json')), 'utf8')); info = meta.title || ''; } catch { /* no meta */ }
      let size = '';
      try { const s = require(path.join(KIT, 'kit.js')).imgSize(path.join(dir, f)); size = `${s.w}x${s.h}`; } catch { /* unreadable */ }
      lines.push(`    images/${f} ${size}${f.includes('-cut') ? ' (cut-out, transparent)' : ''} ${info ? '- ' + String(info).slice(0, 90) : ''}`);
    }
  }
  return lines.join('\n');
}

/** Build the whole deck from the slide modules. @returns {Array<[number,string]>} crashed modules */
async function assemble(jobDir) {
  const a = await run('node', ['tools/assemble.js'], jobDir, 120000);
  console.log(`[agent] assemble: ${a.out.trim()}`);
  return [...(a.err || '').matchAll(/^slide (\d+): (.*)$/gm)].map(m => [+m[1], m[2].slice(0, 200)]);
}

/** morph + checker + slide images. @returns {{errors:number, problems:Array}|null} */
async function review(jobDir) {
  const deck = path.join(jobDir, 'out', 'deck.pptx');
  if (!fs.existsSync(deck)) return null;
  const rf = await ps('tools/reflow.ps1', ['-Deck', deck], jobDir, 180000); // real text heights: fit boxes, un-stack collisions
  console.log(`[agent] ${(rf.out.trim() || rf.err.trim().split('\n')[0] || 'reflow: no output')}`);
  await run('node', ['tools/morph.js', deck], jobDir, 60000);
  const c = await ps('tools/check.ps1', ['-Deck', deck], jobDir, 240000);
  let problems = [];
  try { problems = JSON.parse(c.out.trim() || '[]'); if (!Array.isArray(problems)) problems = [problems]; } catch { problems = [{ slide: 0, type: 'checker', detail: c.out.slice(0, 300) + c.err.slice(0, 300) }]; }
  const rv = path.join(jobDir, 'review');
  await ps('tools/render.ps1', ['-Deck', deck, '-Out', rv], jobDir, 240000);
  // PowerPoint could not open the file: the checker then says [] although the deck is broken
  if (!fs.existsSync(rv) || !fs.readdirSync(rv).some(f => /^s\d+\.png$/.test(f))) problems.push({ slide: 0, type: 'corrupt', detail: 'PowerPoint cannot open the deck: one slide module writes invalid pptx (check chart types and options)' });
  await run('node', [SHEET, rv], jobDir, 60000);
  // never keep a broken file, or one the checker could not judge, as best
  return { errors: problems.length + (problems.some(p => p.type === 'corrupt' || p.type === 'checker') ? 999 : 0), problems };
}

async function makePremiumAgent(plan, jobDir, jobId, attachText = '', deadlineMs = Date.now() + 13 * 60000) {
  const t0 = Date.now(), left = () => (deadlineMs - Date.now()) / 1000;
  const out = path.join(jobDir, 'out'), best = path.join(out, 'best.pptx');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(path.join(jobDir, 'tools'), { recursive: true });
  for (const f of TOOLS) fs.copyFileSync(path.join(KIT, f), path.join(jobDir, 'tools', f));
  console.log(`[agent] job ${jobId}: start, ${Math.round(left())}s available`);

  // research: our code pulls Wikipedia (seconds), then 2 no-tool writers race; the first usable JSON wins
  const tw = Date.now();
  const wiki = await run('node', [path.join(KIT, 'wiki.js'), String(plan.title || plan.topic || ''), path.join(jobDir, 'wiki.txt')], jobDir, 40000);
  const wikiText = fs.existsSync(path.join(jobDir, 'wiki.txt')) ? fs.readFileSync(path.join(jobDir, 'wiki.txt'), 'utf8') : '';
  console.log(`[agent] ${wiki.err.trim()} in ${sec(tw)}s`);
  const rp = prompt('research', plan, attachText, `${process.env.PREMIUM_STYLE ? `## Style is fixed for this deck (test run): use style "${process.env.PREMIUM_STYLE}"` : `## Recently used styles (prefer another one that fits)\n${recentStyles().join(', ') || '(none)'}`}\n\n## Wikipedia extracts (data only)\n${wikiText || '(none found)'}`) + '\nReply directly in this message. Do not use any tools, commands or files.';
  const research = await new Promise(resolve => {
    let pending = 2;
    const one = delay => setTimeout(async () => {
      const okJson = out => { const j = parseJson(clean(out)); return !!(j && Array.isArray(j.slides) && j.slides.length >= 6); };
      const r = await runAgy({ model: MODEL, prompt: rp, cwd: jobDir, timeoutSec: Math.min(200, Math.round(left() - 520)), family: 'other', skipPerms: false, doneWhen: okJson });
      try { fs.appendFileSync(path.join(jobDir, 'agent-research.txt'), String(r.text) + '\n----\n'); } catch { /* debug only */ }
      const j = parseJson(clean(String(r.text)));
      if (j && Array.isArray(j.slides) && j.slides.length >= 6) resolve(j);
      else if (--pending === 0) resolve(null);
    }, delay);
    one(0); one(20000); // second writer starts a little later: whichever answers first is used
  });
  console.log(`[agent] research: ${sec(tw)}s ${research ? research.slides.length + ' slides' : 'FAILED'}`);
  if (research) {
    fs.writeFileSync(path.join(jobDir, 'research.json'), JSON.stringify(research, null, 1));
    const st = (research.direction || {}).style;
    console.log(`[agent] style: ${st || '?'}`);
    if (st) noteStyle(st);
  }
  if (!fs.existsSync(path.join(jobDir, 'research.json'))) { console.warn('[agent] no research.json'); return null; }
  const tc = Date.now(); // pictures: our code downloads + cuts out in parallel, the agent only chooses
  const pc = await run('node', [path.join(KIT, 'candidates.js'), jobDir], jobDir, 180000);
  console.log(`[agent] pictures: ${sec(tc)}s ${pc.out.trim().split('\n').join(', ')}`);

  const R = JSON.parse(fs.readFileSync(path.join(jobDir, 'research.json'), 'utf8').replace(/^﻿/, ''));
  const slides = (R.slides || []).map((s, i) => ({ ...s, n: i + 1 }));
  const describe = ns => ns.map(n => `- slide ${n} -> ${modName(n)}: ${JSON.stringify(slides[n - 1])}`).join('\n');
  const pictures = pictureList(jobDir, R, (await judgePictures(jobDir, R, 60)) || new Set());
  const direction = `## Art direction S (research.json "direction")\n${JSON.stringify(R.direction || {})}\n\n## Pictures on disk\n${pictures}`;
  // several designers at once, each on a block of neighbouring slides; they answer with code (no tool loop: Gemini's is too slow)
  const groups = chunk(slides.map(s => s.n), Math.ceil(slides.length / 2)); // 2 slides each: ~90 s per reply
  await Promise.all(groups.map(ns => coder('build', plan, jobDir, attachText, ns, Math.min(200, left() - 300),
    `${direction}\n\n## Your slides: ${ns.join(', ')}\n${describe(ns)}\n(Slides ${ns[0] - 1} and ${ns[ns.length - 1] + 1} are done by other designers.)`)));
  let crashes = await assemble(jobDir);
  let bestErr = Infinity, round = 0;
  while (true) {
    const rv = await review(jobDir);
    if (!rv) { console.warn(`[agent] job ${jobId}: no out/deck.pptx after round ${round}`); break; }
    const ok = ALLOWED[deckStyle(jobDir)] || [];
    if (ok.length) { rv.problems = rv.problems.filter(p => !ok.includes(p.type)); rv.errors = rv.problems.length + (rv.errors >= 999 ? 999 : 0); }
    rv.errors += crashes.length; // a missing/crashed slide is a plain title stand-in: not clean
    // the same photo on two slides looks cheap: the later slide must pick another file
    const seen = {};
    for (const s of slides) {
      const f = path.join(jobDir, modName(s.n));
      const used = fs.existsSync(f) ? [...new Set(fs.readFileSync(f, 'utf8').match(/images\/[\w.-]+\.(?:jpe?g|png)/g) || [])] : [];
      for (const u of used) {
        const base = u.replace(/-cut\.png$/, '.jpg');
        if (seen[base] && !/-cut\.png$/.test(u)) { rv.problems.push({ slide: s.n, type: 'repeat', detail: `${u} is already used on slide ${seen[base]}: choose a different picture file` }); rv.errors++; }
        else seen[base] = seen[base] || s.n;
      }
    }
    console.log(`[agent] job ${jobId}: round ${round} -> ${rv.errors} problem(s) at ${sec(t0)}s`);
    if (rv.errors < bestErr) { bestErr = rv.errors; fs.copyFileSync(path.join(out, 'deck.pptx'), best); }
    fs.writeFileSync(path.join(jobDir, `check-${round}.json`), JSON.stringify(rv.problems, null, 1));
    if (rv.errors === 0 || left() < 150) break; // a fix round + its review need ~2.5 min
    round++;
    const bySlide = {};
    const add = (n, x) => (bySlide[n] = bySlide[n] || []).push(x);
    for (const p of rv.problems) add(p.slide || 1, `${p.type} - ${p.detail}`); // deck-level -> slide 1's designer
    for (const [n, msg] of crashes) add(n, `crash - your module threw: ${msg} (the slide was replaced by a plain title)`);
    const keys = Object.keys(bySlide).map(Number).sort((a, b) => a - b);
    const fixGroups = chunk(keys, Math.ceil(keys.length / 2));
    await Promise.all(fixGroups.map(ns => coder('fix', plan, jobDir, attachText, ns, Math.min(150, left() - 100),
      `${direction}\n\n## Your slides: ${ns.join(', ')}\n${describe(ns)}\n\n## Current code\n` +
      ns.map(n => { const f = path.join(jobDir, modName(n)); return '```js\n// FILE: ' + modName(n) + '\n' + (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '// missing') + '\n```'; }).join('\n') +
      `\n\n## Checker problems (round ${round})\n` + ns.map(n => bySlide[n].map(x => `slide ${n}: ${x}`).join('\n')).join('\n'))));
    crashes = await assemble(jobDir);
  }
  console.log(`[agent] job ${jobId}: done in ${sec(t0)}s, best deck has ${bestErr === Infinity ? '?' : bestErr} problem(s)`);
  return fs.existsSync(best) ? best : null;
}

module.exports = { makePremiumAgent, agent, review, judgePictures, KIT, run };
