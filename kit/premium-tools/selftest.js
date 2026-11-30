'use strict';
/**
 * selftest.js — integration self-test for kit/premium-tools.
 *
 * Tests:
 *  1. check.ps1: creates a 3-slide PPTX with
 *       slide 1 – one deliberate text OVERLAP between two text boxes
 *       slide 2 – one deliberate text OVERFLOW (text box too small for content)
 *       slide 3 – a clean slide with no problems
 *     Asserts check.ps1 reports ≥1 overlap error on slide 1,
 *                               ≥1 overflow error on slide 2,
 *                               0 errors on slide 3.
 *  2. fetch-image.js: fetches one photo for "Registan Samarkand" and one for "wheat field".
 *     Asserts files exist and are > 50 KB.
 *  3. icon.js: renders LuBrain with a color.
 *     Asserts output PNG exists and is a valid image.
 *
 * Exit 0 = all passed, 1 = at least one failure.
 */

const fs      = require('node:fs');
const path    = require('node:path');
const { execSync, spawnSync } = require('node:child_process');
const os      = require('node:os');

const ROOT = path.resolve(__dirname, '..', '..');
function req(m) {
  try { return require(m); } catch {
    return require(path.join(ROOT, 'node_modules', m));
  }
}
const pptx = req('pptxgenjs');

const TOOLS_DIR = __dirname;
const TMP_DIR   = path.join(os.tmpdir(), `premium-selftest-${Date.now()}`);
fs.mkdirSync(TMP_DIR, { recursive: true });

let passed = 0, failed = 0;

function ok(label) {
  console.log(`  ✓  ${label}`);
  passed++;
}

function fail(label, reason) {
  console.error(`  ✗  ${label}`);
  if (reason) console.error(`       ${reason}`);
  failed++;
}

function assert(cond, label, reason) {
  if (cond) ok(label); else fail(label, reason);
}

// ── 1. Build test PPTX ──────────────────────────────────────────────────────
console.log('\n[1] Building test PPTX with deliberate errors…');

const PPTX_PATH = path.join(TMP_DIR, 'selftest.pptx');

async function buildTestDeck() {
  const p = new pptx();
  p.layout = 'LAYOUT_WIDE';   // 13.333 x 7.5 in

  // ── Slide 1: OVERLAP — two text boxes with intersecting bounds ────────────
  const s1 = p.addSlide();
  // First text box
  s1.addText('Overlap text A — first box (large)', {
    x: 1, y: 1, w: 6, h: 1.5,
    fontSize: 24, color: '003366', fill: { color: 'DDEEFF' }, bold: true,
  });
  // Second text box intentionally placed so it intersects the first
  s1.addText('Overlap text B — second box overlapping A', {
    x: 3, y: 1.2, w: 6, h: 1.5,          // starts at x=3 while first ends at x=7: overlap region x=3..7
    fontSize: 24, color: '660000', fill: { color: 'FFDDDD' }, bold: true,
  });
  // Background label
  s1.addText('Slide 1 – Deliberate OVERLAP', {
    x: 0.5, y: 6.5, w: 12, h: 0.7, fontSize: 14, color: '888888',
  });

  // ── Slide 2: OVERFLOW — text box too small for the text inside ────────────
  const s2 = p.addSlide();
  // A very tiny box crammed with lots of text → overflow
  const longText = Array(40).fill('This text overflows the tiny box and should be caught by check.ps1.').join(' ');
  s2.addText(longText, {
    x: 2, y: 2, w: 2, h: 0.5,            // 2×0.5 inch box, text will not fit
    fontSize: 18, color: '000000', shrinkText: false,
  });
  // Normal content so the slide isn't flagged as empty
  s2.addText('Slide 2 – Deliberate OVERFLOW', {
    x: 0.5, y: 0.5, w: 12, h: 0.8, fontSize: 28, bold: true, color: '003366',
  });
  s2.addText('A very small text box (2×0.5 in) with too much text triggers overflow.', {
    x: 0.5, y: 5.5, w: 12, h: 0.7, fontSize: 14, color: '888888',
  });

  // ── Slide 3: CLEAN — no errors ─────────────────────────────────────────────
  const s3 = p.addSlide();
  s3.addText('Clean Slide — No Errors', {
    x: 0.5, y: 0.6, w: 12.33, h: 1.2, fontSize: 40, bold: true, color: '003366',
  });
  s3.addText('This slide has no overlap, no overflow, proper margins,\nand a reasonable amount of content.', {
    x: 0.5, y: 2.2, w: 12.33, h: 2.0, fontSize: 22, color: '333333',
  });
  s3.addText('Source: Self-test • Page 3', {
    x: 0.5, y: 7.0, w: 12.33, h: 0.35, fontSize: 10, color: '999999',
  });
  // Add a background rect to ensure covered area is high (avoid empty flag)
  s3.addShape(p.ShapeType.rect, {
    x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: 'F8F9FB' }, line: { color: 'F8F9FB' },
  });

  await p.writeFile({ fileName: PPTX_PATH });
  console.log(`  Built: ${PPTX_PATH}`);
}

// ── run check.ps1 and parse output ───────────────────────────────────────────
function runCheck(pptxPath) {
  const checkPs1 = path.join(TOOLS_DIR, 'check.ps1');
  const result = spawnSync('powershell', ['-File', checkPs1, '-Deck', pptxPath], {
    encoding: 'utf8', timeout: 120000,
  });
  let json = [];
  try {
    // PowerShell ConvertTo-Json outputs null when empty array
    const out = result.stdout.trim();
    if (out && out !== 'null') json = JSON.parse(out);
    if (!Array.isArray(json)) json = [json];
  } catch {}
  return { errors: json, exitCode: result.status, stderr: result.stderr };
}

// ── 2. fetch-image.js tests ──────────────────────────────────────────────────
async function testFetchImage(query, label) {
  const outJpg  = path.join(TMP_DIR, `fetch-${label}.jpg`);
  const fetchJs = path.join(TOOLS_DIR, 'fetch-image.js');
  console.log(`\n[fetch-image] "${query}"…`);
  const r = spawnSync('node', [fetchJs, query, outJpg, '--min', '1200'], {
    encoding: 'utf8', timeout: 60000,
  });
  if (r.stdout) console.log(' ', r.stdout.trim());
  if (r.stderr) console.error('  stderr:', r.stderr.trim().slice(0, 300));
  if (r.status !== 0) {
    fail(`fetch-image "${query}"`, `exit code ${r.status}`);
    return;
  }
  const exists = fs.existsSync(outJpg);
  const size   = exists ? fs.statSync(outJpg).size : 0;
  assert(exists && size > 50 * 1024, `fetch-image "${query}" → jpg ≥ 50 KB`, `got ${size} bytes at ${outJpg}`);
}

// ── 3. icon.js test ──────────────────────────────────────────────────────────
async function testIcon() {
  const outPng  = path.join(TMP_DIR, 'icon-brain.png');
  const iconJs  = path.join(TOOLS_DIR, 'icon.js');
  console.log('\n[icon.js] LuBrain #2563eb…');
  const r = spawnSync('node', [iconJs, 'LuBrain', '#2563eb', outPng, '256'], {
    encoding: 'utf8', timeout: 30000,
  });
  if (r.stdout) console.log(' ', r.stdout.trim());
  if (r.stderr) console.error('  stderr:', r.stderr.trim().slice(0, 300));
  const exists = fs.existsSync(outPng);
  const size   = exists ? fs.statSync(outPng).size : 0;
  // A valid 256×256 PNG must be > 1 KB
  assert(exists && size > 1024, `icon.js LuBrain → png ≥ 1 KB`, `got ${size} bytes`);

  // Verify it's a valid PNG (starts with PNG magic bytes)
  if (exists && size > 8) {
    const header = fs.readFileSync(outPng).slice(0, 8);
    const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert(header.equals(PNG_SIG), 'icon.js output is a valid PNG file', 'PNG header mismatch');
  }
}

// ── main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log('=== premium-tools selftest ===');
  console.log('TMP:', TMP_DIR);

  await buildTestDeck();

  // ── check.ps1 tests ──────────────────────────────────────────────────────
  console.log('\n[check.ps1] Running on test deck…');
  const { errors, exitCode, stderr } = runCheck(PPTX_PATH);
  if (stderr && stderr.trim()) console.error('  ps1 stderr:', stderr.trim().slice(0, 500));

  const s1errs = errors.filter(e => e.slide === 1);
  const s2errs = errors.filter(e => e.slide === 2);
  const s3errs = errors.filter(e => e.slide === 3);

  console.log(`  Slide 1 errors: ${s1errs.length}`, s1errs.map(e => e.type + ':' + (e.detail||'').slice(0,60)).join('; '));
  console.log(`  Slide 2 errors: ${s2errs.length}`, s2errs.map(e => e.type + ':' + (e.detail||'').slice(0,60)).join('; '));
  console.log(`  Slide 3 errors: ${s3errs.length}`, s3errs.map(e => e.type + ':' + (e.detail||'').slice(0,60)).join('; '));
  console.log(`  Total exit code: ${exitCode}`);

  assert(s1errs.some(e => e.type === 'overlap'),
    'check.ps1 detected overlap on slide 1',
    `slide 1 errors: ${JSON.stringify(s1errs)}`);

  assert(s2errs.some(e => e.type === 'overflow'),
    'check.ps1 detected overflow on slide 2',
    `slide 2 errors: ${JSON.stringify(s2errs)}`);

  assert(s3errs.length === 0,
    'check.ps1 reports 0 errors on clean slide 3',
    `slide 3 errors: ${JSON.stringify(s3errs)}`);

  assert(exitCode > 0,
    'check.ps1 exit code > 0 when errors found',
    `exit code was ${exitCode}`);

  // ── fetch-image tests ─────────────────────────────────────────────────────
  await testFetchImage('Registan Samarkand', 'registan');
  await testFetchImage('wheat field', 'wheat');

  // ── icon test ─────────────────────────────────────────────────────────────
  await testIcon();

  // ── summary ───────────────────────────────────────────────────────────────
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    console.error('SELFTEST FAILED');
    process.exit(1);
  } else {
    console.log('SELFTEST PASSED');
    process.exit(0);
  }
}

main().catch(e => {
  console.error('selftest crashed:', e);
  process.exit(1);
});
