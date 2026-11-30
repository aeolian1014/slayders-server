'use strict';
// node morph.js <deck.pptx> [--slides 2-6,9] [--dur 1600]
// Adds a PowerPoint Morph transition (fade fallback for old PowerPoint) to the chosen slides, in place.
// Default: every slide except slide 1. Morph moves shapes that share a name "!!something" on neighbouring slides,
// so in build.js give matching shapes the same objectName, e.g. { objectName: '!!photo' }.
const fs = require('node:fs');
const JSZip = require('jszip');

const args = process.argv.slice(2);
const file = args[0];
if (!file) { console.error('usage: node morph.js <deck.pptx> [--slides 2-6,9] [--dur 1600]'); process.exit(1); }
const opt = k => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : null; };
const dur = parseInt(opt('--dur') || '1600', 10);

function parseSlides(spec, total) {
  if (!spec) return new Set(Array.from({ length: total - 1 }, (_, i) => i + 2));
  const s = new Set();
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-').map(Number);
    for (let n = a; n <= (b || a); n++) if (n >= 1 && n <= total) s.add(n);
  }
  return s;
}

const MORPH = `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="${dur}"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`;

(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  const want = parseSlides(opt('--slides'), names.length);
  let done = 0;
  for (const n of names) {
    const num = +/slide(\d+)\.xml$/.exec(n)[1];
    if (!want.has(num)) continue;
    let xml = await zip.file(n).async('string');
    // drop any transition already there (plain or wrapped), then insert morph right after clrMapOvr (schema order)
    xml = xml.replace(/<mc:AlternateContent[^>]*>(?:(?!<\/mc:AlternateContent>)[\s\S])*?<p:transition[\s\S]*?<\/mc:AlternateContent>/g, '')
      .replace(/<p:transition[\s\S]*?<\/p:transition>|<p:transition[^>]*\/>/g, '');
    if (/<\/p:clrMapOvr>/.test(xml)) xml = xml.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + MORPH);
    else xml = xml.replace(/(<p:timing|<p:extLst|<\/p:sld>)/, MORPH + '$1');
    zip.file(n, xml);
    done++;
  }
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(`morph added to ${done} slide(s)`);
})().catch(e => { console.error(e.message); process.exit(1); });
