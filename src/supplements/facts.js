// Reads a Supplement Facts panel: turns its rows into daily amounts of each vitamin and mineral,
// in one unit each, and finds blends whose amounts are hidden. Pure functions, no network.
//
// A product looks like this, whether it came from the NIH database or from a label photo:
//   { name, about, audience, perDay, facts: [row], other, seals }
//   row: { name, group, amount, unit, forms: [text], note, parts: [row] }
// `amount` is for one serving and is null when the label gives none. `perDay` is servings a day
// at the highest directed use. `audience` is adult, pregnancy, child4 (4 to 8), child1 (1 to 3)
// or infant.
import {
  IU, FOLIC_ACID_PER_DFE, BETA_CAROTENE_PER_RAE, CAFFEINE, PROBIOTIC, BLEND_WORD, RULED_AGAINST, WARNED, HARMFUL_STIMULANTS,
} from './rules.js';

const MCG = { mcg: 1, 'µg': 1, 'μg': 1, ug: 1, mg: 1000, g: 1e6, 'gram(s)': 1e6, grams: 1e6, gram: 1e6 };

/** An amount in micrograms, or null when the unit is not a weight. "mcg DFE" and "mg NE" count as their weight. */
export function toMcg(amount, unit) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return null;
  const u = String(unit || '').toLowerCase().replace(/\s*(dfe|rae|ne|alpha-tocopherol)\b.*/, '').trim();
  return u in MCG ? Number(amount) * MCG[u] : null;
}
const toMg = (amount, unit) => {
  const mcg = toMcg(amount, unit);
  return mcg === null ? null : mcg / 1000;
};
const isIu = (unit) => /^iu\b/i.test(String(unit || '').trim());

const WHICH = [
  ['vitaminA', /^vitamin a\b|^retin|^beta[- ]?carotene/i],
  ['vitaminD', /^vitamin d\d?\b|calciferol/i],
  ['vitaminE', /^vitamin e\b|tocopher/i],
  ['vitaminB6', /^vitamin b-?6\b|pyridox/i],
  ['vitaminK', /^vitamin k\d?\b|menaquinone|phytonadione|phylloquinone/i],
  ['vitaminC', /^vitamin c\b|^ascorb/i],
  ['folate', /^folate|^folic acid|methylfolate|folinic/i],
  ['niacin', /^niacin|^vitamin b-?3\b|^nicotin/i],
  ['biotin', /^biotin/i],
  ['selenium', /^selenium/i],
  ['zinc', /^zinc/i],
  ['copper', /^copper/i],
  ['iodine', /^iodine|^kelp/i],
  ['manganese', /^manganese/i],
  ['calcium', /^calcium/i],
  ['magnesium', /^magnesium/i],
  ['iron', /^iron\b|^ferrous|^ferric|^ferrochel/i],
  ['melatonin', /^melatonin/i],
  ['lutein', /^lutein/i],
  ['zeaxanthin', /^zeaxanthin/i],
];
/** Which nutrient a row is, going by the database's group name when there is one. */
export function nutrientOf(row) {
  for (const text of [row.group, row.name]) {
    if (!text) continue;
    const hit = WHICH.find(([, pattern]) => pattern.test(String(text).trim()));
    if (hit) return hit[0];
  }
  return null;
}

const wordsOf = (row) => [row.name, ...(row.forms || []), row.note || ''].join(' | ');
/** Every row and every row nested inside one. */
export function everyRow(rows, out = []) {
  for (const row of rows || []) {
    out.push(row);
    everyRow(row.parts, out);
  }
  return out;
}
const hasAmount = (row) => row.amount !== null && row.amount !== undefined;
/** The ingredients under a row that have no amount of their own and none beneath them. */
function unstated(row, out = []) {
  for (const part of row.parts || []) {
    if (hasAmount(part)) continue;
    if ((part.parts || []).length) unstated(part, out);
    else out.push(part);
  }
  return out;
}

/** Vitamin A in micrograms, and how much of it is preformed (retinol) as against beta-carotene. */
function vitaminA(row) {
  const mcg = isIu(row.unit) ? row.amount * IU.vitaminA : toMcg(row.amount, row.unit);
  if (mcg === null) return null;
  const words = wordsOf(row);
  const share = /(\d+(?:\.\d+)?)\s*%\s*(?:as\s*)?beta[- ]?carotene/i.exec(words);
  const carotene = /caroten/i.test(words);
  const retinol = /retin|fish liver|cod liver/i.test(words);
  let betaShare = 0;
  let formKnown = true;
  if (share) betaShare = Math.min(1, Number(share[1]) / 100);
  else if (carotene && !retinol) betaShare = 1;
  else if (!carotene && !retinol) formKnown = false;
  return { mcg, preformed: mcg * (1 - betaShare), betaCaroteneMg: (mcg * betaShare * BETA_CAROTENE_PER_RAE) / 1000, betaShare, formKnown };
}

/** Vitamin E in milligrams and in IU. Synthetic (dl-) vitamin E is weaker per IU than natural (d-). */
function vitaminE(row) {
  const synthetic = /\bdl[- ]|all[- ]rac/i.test(wordsOf(row));
  const perIu = synthetic ? IU.vitaminESynthetic : IU.vitaminENatural;
  if (isIu(row.unit)) return { mg: row.amount * perIu, iu: row.amount };
  const mg = toMg(row.amount, row.unit);
  return mg === null ? null : { mg, iu: mg / perIu };
}

/** Folic acid in micrograms. A label gives folate as "mcg DFE" with the folic acid beside or under it. */
function folicAcid(row) {
  const dfe = /dfe/i.test(String(row.unit || ''));
  const total = toMcg(row.amount, row.unit);
  const fromTotal = total === null ? null : dfe ? total * FOLIC_ACID_PER_DFE : total;
  const part = (row.parts || []).find((p) => /folic acid|methylfolate|mthf|folinic/i.test(p.name || '') && hasAmount(p));
  if (!part) return { mcg: fromTotal, doubt: false };
  const own = toMcg(part.amount, part.unit);
  // A part far larger than the whole it sits under is a slip of the pen (milligrams for micrograms).
  if (own !== null && fromTotal !== null && own > fromTotal * 3) return { mcg: fromTotal, doubt: true };
  return { mcg: own ?? fromTotal, doubt: false };
}

function niacinForm(row) {
  const words = wordsOf(row);
  if (/niacinamide|nicotinamide/i.test(words)) return 'nicotinamide';
  if (/inositol/i.test(words)) return 'inositol';
  return 'nicotinicAcid';
}

/**
 * The daily amounts in a product, one figure per nutrient, with what the scoring needs to know
 * about each: { vitaminA: { amount, unit, ... }, ... }.
 */
export function dailyAmounts(product) {
  const perDay = Number(product.perDay) > 0 ? Number(product.perDay) : 1;
  const out = {};
  const doubts = [];
  for (const row of product.facts || []) {
    const which = nutrientOf(row);
    if (!which || !hasAmount(row)) continue;
    if (which === 'vitaminA') {
      const a = vitaminA(row);
      if (a) out.vitaminA = { amount: a.preformed * perDay, unit: 'mcg', all: a.mcg * perDay, betaCaroteneMg: a.betaCaroteneMg * perDay, betaShare: a.betaShare, formKnown: a.formKnown };
    } else if (which === 'vitaminD') {
      const mcg = isIu(row.unit) ? row.amount * IU.vitaminD : toMcg(row.amount, row.unit);
      if (mcg !== null) out.vitaminD = { amount: mcg * perDay, unit: 'mcg' };
    } else if (which === 'vitaminE') {
      const e = vitaminE(row);
      if (e) out.vitaminE = { amount: e.mg * perDay, unit: 'mg', iu: e.iu * perDay };
    } else if (which === 'folate') {
      const f = folicAcid(row);
      if (f.doubt) doubts.push('folic acid');
      if (f.mcg !== null) out.folicAcid = { amount: f.mcg * perDay, unit: 'mcg' };
    } else if (which === 'niacin') {
      const mg = toMg(row.amount, row.unit);
      if (mg !== null) out[niacinForm(row)] = { amount: mg * perDay, unit: 'mg', slowRelease: false };
    } else if (['selenium', 'iodine', 'biotin', 'vitaminK'].includes(which)) {
      const mcg = toMcg(row.amount, row.unit);
      if (mcg !== null) out[which] = { amount: mcg * perDay, unit: 'mcg', words: wordsOf(row) };
    } else {
      const mg = toMg(row.amount, row.unit);
      if (mg !== null) out[which] = { amount: mg * perDay, unit: 'mg', words: [wordsOf(row), ...(row.parts || []).map(wordsOf)].join(' | ') };
    }
  }
  return { amounts: out, perDay, doubts };
}

/** Milligrams a day of something found by name anywhere in the panel, counting each branch once. */
export function namedAmount(product, pattern) {
  const perDay = Number(product.perDay) > 0 ? Number(product.perDay) : 1;
  let mg = 0;
  let stated_ = false;
  let hidden = false;
  const walk = (rows) => {
    for (const row of rows || []) {
      if (pattern.test(wordsOf(row))) {
        const own = hasAmount(row) && pattern.test(row.name || '') ? toMg(row.amount, row.unit) : null;
        if (own !== null) { mg += own; stated_ = true; continue; }
        const before = mg;
        walk(row.parts);
        if (mg === before) hidden = true;
        continue;
      }
      walk(row.parts);
    }
  };
  walk(product.facts);
  return { mg: mg * perDay, stated: stated_, hidden: hidden && !stated_ };
}

/**
 * The blends in a panel whose ingredients have no amounts. A blend counts as "main" when it is
 * most of the product, and as hiding something flagged when a stimulant or a flagged ingredient
 * sits in it with no amount. A list of probiotic strains with one total count is not a blend.
 */
export function hiddenBlends(product) {
  const flagged = [...RULED_AGAINST, ...WARNED, ...HARMFUL_STIMULANTS].map((r) => r.pattern);
  const total = (product.facts || []).reduce((sum, row) => sum + (toMg(row.amount, row.unit) || 0), 0);
  const blends = [];
  for (const row of product.facts || []) {
    let hidden = unstated(row);
    if (!hidden.length && BLEND_WORD.test(row.name || '') && (row.forms || []).length >= 2 && !(row.parts || []).length) {
      hidden = row.forms.map((name) => ({ name }));
    }
    if (hidden.length < 2) continue;
    if (hidden.every((part) => PROBIOTIC.test(part.name || ''))) continue;
    const mg = toMg(row.amount, row.unit);
    const hidesCaffeine = hidden.some((part) => CAFFEINE.test(wordsOf(part)));
    const hidesFlagged = hidden.some((part) => flagged.some((pattern) => pattern.test(wordsOf(part))));
    blends.push({
      name: row.name,
      count: hidden.length,
      main: mg === null || total === 0 || mg / total >= 0.5,
      hidesFlagged: hidesCaffeine || hidesFlagged,
    });
  }
  return blends;
}

export { wordsOf };
