'use strict';
// node wiki.js "<topic>" [out.txt] -> plain-text extracts of the best matching Wikipedia articles (uz + their en/ru
// versions), so the research step has real, sourced facts without a slow agent web search. No API key needed.
const fs = require('node:fs');
const UA = 'SlaydersAI/1.0 (https://t.me/sldrsbot)';

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.json();
}

async function articles(lang, q, n) {
  const s = await get(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${n}&srsearch=${encodeURIComponent(q)}`);
  const titles = (s.query?.search || []).map(x => x.title);
  if (!titles.length) return [];
  const e = await get(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&format=json&titles=${encodeURIComponent(titles.join('|'))}`);
  return Object.values(e.query?.pages || {}).filter(p => p.extract).map(p => ({
    source: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
    title: p.title,
    text: p.extract.replace(/\n{2,}/g, '\n').slice(0, lang === 'en' ? 7000 : 5000),
  }));
}

(async () => {
  const topic = String(process.argv[2] || '').replace(/[^\p{L}\p{N}\s'‘’ʻ-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const out = process.argv[3];
  // keep only articles that share a word stem (first 5 letters) with the topic: Uzbek search returns noise
  const norm = s => s.toLowerCase().replace(/['‘’ʻ]/g, '');
  const stems = new Set(norm(topic).split(/\s+/).filter(w => w.length >= 5).map(w => w.slice(0, 5)));
  const hits = s => norm(s).split(/[^\p{L}]+/u).filter(w => stems.has(w.slice(0, 5))).length;
  const onTopic = a => hits(a.title) >= 1 || hits(a.text.slice(0, 800)) >= 3;

  const short = topic.split(/\s+/).slice(0, 3).join(' '); // long student titles: also try the first words
  const uz = (await Promise.all([articles('uz', topic, 3), articles('uz', short, 2)].map(p => p.catch(() => [])))).flat().filter(onTopic);
  const found = [...uz];
  // Uzbek titles rarely match English/Russian search: follow the language links of the Uzbek articles
  const top = [...new Set(uz.map(a => a.title))].slice(0, 2);
  if (top.length) {
    try {
      const ll = await get(`https://uz.wikipedia.org/w/api.php?action=query&prop=langlinks&lllimit=50&format=json&titles=${encodeURIComponent(top.join('|'))}`);
      const links = Object.values(ll.query?.pages || {}).flatMap(p => (p.langlinks || []).filter(l => l.lang === 'en' || l.lang === 'ru'));
      found.push(...(await Promise.all(links.slice(0, 3).map(l => articles(l.lang, `intitle:"${l['*']}"`, 1).catch(() => [])))).flat());
    } catch { /* uz only */ }
  }
  const seen = new Set(), parts = [];
  for (const a of found) { if (seen.has(a.source)) continue; seen.add(a.source); parts.push(`### ${a.title}\nSOURCE: ${a.source}\n${a.text}`); }
  const text = parts.join('\n\n').slice(0, 24000);
  if (out) fs.writeFileSync(out, text); else process.stdout.write(text);
  console.error(`wiki: ${parts.length} article(s), ${text.length} chars`);
})();
