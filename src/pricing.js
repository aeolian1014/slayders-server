'use strict';
// src/pricing.js — fixed prices (so'm) by kind and size. A price is known before the student presses start.
// Sizes stay inside what each engine makes well: slides 8-20 (premium 12-16), papers 10-40 pages, tests 10-100 questions.
// Levels follow the market (@slayd_smart_bot: slides 7-13k, mustaqil ish 8-14k, referat 8-16k, test 5-11k, krossvord 5k, esse 3-10k).

const LADDERS = {
  prezentatsiya: {
    ordinary: { unit: 'slayd', sizes: { 10: 5000, 15: 7000, 20: 9000 } },
    premium: { unit: 'slayd', sizes: { 12: 15000, 16: 19000 } },
  },
  referat: { ordinary: { unit: 'bet', sizes: { 15: 8000, 20: 11000, 25: 14000, 30: 17000 } } },
  mustaqil_ish: { ordinary: { unit: 'bet', sizes: { 15: 8000, 25: 11000, 40: 14000 } } },
  test: { ordinary: { unit: 'ta savol', sizes: { 20: 5000, 30: 7000, 50: 9000, 100: 11000 } } },
  esse: { ordinary: { unit: 'bet', sizes: { 1: 3000, 3: 6000 } } },
  krossvord: { ordinary: { unit: '', sizes: { 1: 5000 } } },
  swot: { ordinary: { unit: '', sizes: { 1: 4000 } } },
  t_chizma: { ordinary: { unit: '', sizes: { 1: 3000 } } },
};
const ALIAS = { boshqa: 'mustaqil_ish', mini_esse: 'esse', asoslangan_esse: 'esse' }; // kinds that are sold like another one

const kindKey = kind => ALIAS[kind] || kind;
const sizeNumber = text => {
  const r = /(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)/.exec(String(text || '')); // "25-30 bet" -> the middle
  if (r) return (parseFloat(r[1].replace(',', '.')) + parseFloat(r[2].replace(',', '.'))) / 2;
  const m = /(\d+(?:[.,]\d+)?)/.exec(String(text || ''));
  return m ? parseFloat(m[1].replace(',', '.')) : 0;
};

/** @returns {{unit:string, sizes:Object<number,number>}|null} the price ladder for a kind (and tier), or null when it is not sold by size */
const ladderFor = (kind, tier = 'ordinary') => ((LADDERS[kindKey(kind)] || {})[tier]) || null;

/** The allowed size closest to what the plan says; the middle one when it says nothing. Ties go to the smaller size. */
function nearestSize(kind, tier, planSize) {
  const l = ladderFor(kind, tier);
  if (!l) return 0;
  const sizes = Object.keys(l.sizes).map(Number).sort((a, b) => a - b);
  const want = sizeNumber(planSize) || sizes[Math.floor(sizes.length / 2)];
  return sizes.reduce((best, s) => (Math.abs(s - want) < Math.abs(best - want) ? s : best), sizes[0]);
}

/** @returns {number} so'm for this kind, tier and size; 0 when that size is not sold */
const priceFor = (kind, tier, size) => { const l = ladderFor(kind, tier); return (l && l.sizes[size]) || 0; };

/** The "size" line the engines read back from the plan. */
function sizeText(kind, tier, size) {
  const l = ladderFor(kind, tier);
  if (kindKey(kind) === 'esse') return size <= 1 ? '1 bet (mini-esse)' : `${size} bet`;
  return l && l.unit ? `${size} ${l.unit}` : '';
}

/** Pricing for file edit & expand service:
 *  - Modifications: <= 3 small edits = 1 000 so'm, > 3 small edits = 2 000 so'm
 *  - Expand (Word/PDF only): 500 so'm per added page */
function editPrice(editCount = 0, expandPages = 0) {
  const mods = Math.max(0, parseInt(editCount, 10) || 0);
  const exp = Math.max(0, parseInt(expandPages, 10) || 0);
  const modCost = mods > 0 ? (mods > 3 ? 2000 : 1000) : 0;
  const expCost = exp * 500;
  return modCost + expCost || 1000;
}

module.exports = { LADDERS, ladderFor, nearestSize, priceFor, sizeText, sizeNumber, editPrice };
