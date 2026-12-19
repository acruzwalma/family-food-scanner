// Reads the numbers out of the text of a US Nutrition Facts panel, as a photo reader returns it.
// Nothing here is trusted blindly: every number is shown to the person to check, and the ones
// that could not be confirmed by a cross-check are marked. A misread digit matters more than a
// misread word.

import { DAILY_VALUES, OLD_DAILY_VALUES, PANEL_CHECKS } from './rules.js';

// Letters a reader commonly returns in place of a digit: O for 0, l or I for 1.
const DIGIT = '[0-9OoQIl|]';
// "17g", "0 g", "Og", "<1g", "760mg", "2.5 g". The unit may be missing or misread. A number
// followed by "%" is the Daily Value, not the amount.
const AMOUNT = new RegExp(`^[\\s:.·•*\\-–—]*(less than|<)?\\s*(${DIGIT}{1,4}(?:[.,][0-9]{1,2})?)\\s*(mcg|mg|mq|rng|g|q)?(?![0-9A-Za-z]|\\s*%)`, 'i');
const PERCENT = new RegExp(`^\\s*(${DIGIT}{1,3})\\s*%`);

const FIELDS = [
  { key: 'fat', labels: [/total\s+fat/gi], unit: 'g' },
  { key: 'satFat', labels: [/sat(?:urated|\.)?\s+fat/gi], unit: 'g' },
  { key: 'sodiumMg', labels: [/sodium/gi], unit: 'mg' },
  { key: 'carbs', labels: [/total\s+carb(?:ohydrates?|s)?\.?/gi], unit: 'g' },
  { key: 'fiber', labels: [/(?:dietary\s+)?fib(?:er|re)/gi], unit: 'g' },
  // Newer panels say "Total Sugars"; older ones say "Sugars" at the start of a line.
  { key: 'sugars', labels: [/total\s+sugars?/gi, /(?:^|\n)[^\S\n]*sugars?/gi], unit: 'g' },
  { key: 'protein', labels: [/protein/gi], unit: 'g' },
];
const NAMES = { fat: 'total fat', carbs: 'total carbohydrate', sugars: 'total sugars' };
// A part cannot be bigger than its whole.
const PARTS = [['satFat', 'fat'], ['sugars', 'carbs'], ['fiber', 'carbs'], ['addedSugars', 'sugars']];

const toNumber = (raw) => parseFloat(raw.replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1').replace(',', '.'));

function readAmount(tail) {
  const a = tail.match(AMOUNT);
  if (!a) return null;
  const p = tail.slice(a[0].length).match(PERCENT);
  return { raw: a[2], lessThan: Boolean(a[1]), unit: (a[3] || '').toLowerCase(), percent: p ? toNumber(p[1]) : null };
}

/**
 * The first amount written straight after a label. Words after it, as in "sodium nitrite", do not
 * count. On a narrow panel the amount can wrap onto the next line, leaving only the % beside the label.
 */
function amountAfter(text, label) {
  for (const m of text.matchAll(label)) {
    const [tail, next = ''] = text.slice(m.index + m[0].length, m.index + m[0].length + 44).split('\n');
    const found = readAmount(tail.slice(0, 28));
    if (found) return found;
    const wrapped = readAmount(next);
    const beside = tail.match(PERCENT);
    const alone = /^\s*[0-9OoIl.,]+\s*(mg|g)?\s*$/i.test(next);
    if (wrapped && (wrapped.unit || alone) && (beside || !tail.trim())) return { ...wrapped, percent: beside ? toNumber(beside[1]) : wrapped.percent };
  }
  return null;
}

/** Does an amount agree with the % Daily Value printed beside it, allowing for rounding on both? */
function agrees(value, percent, key) {
  const step = key === 'sodiumMg' ? 10 : 1;
  return [DAILY_VALUES[key], OLD_DAILY_VALUES[key]].some((dv) => dv && Math.abs(value - (percent * dv) / 100) <= dv * 0.005 + step / 2 + 0.11);
}

/**
 * The values one reading could stand for, likeliest first. The letter "g" is very often read as
 * the digit 9: "17g" arrives as "179", and sometimes as "179g" with the g read twice. A label
 * never prints a unit-less amount, nor grams to two decimals, so in those cases the 9 is the unit.
 */
function candidates(found, field) {
  const asRead = toNumber(found.raw);
  if (!Number.isFinite(asRead)) return [];
  if (found.lessThan) return [asRead / 2];
  const hasUnit = Boolean(found.unit) && found.unit !== 'mcg';
  const [whole, decimals = ''] = found.raw.split(/[.,]/);
  const endsInNine = /9$/.test(found.raw) && (whole.length > 1 || decimals.length > 1);
  if (field.unit !== 'g' || !endsInNine) return [asRead];
  const without = toNumber(found.raw.slice(0, -1));
  return !hasUnit || decimals.length > 1 ? [without, asRead] : [asRead, without];
}

function readServing(text) {
  // "Serving size 2/3 cup (55g)", also when the words wrap: "Serving 2/3 cup / size (55g)".
  // "(55g)" is often read as "(559)".
  const amount = '(?:([0-9]{1,4}(?:[.,][0-9])?)\\s*(g|ml)\\b|\\(([0-9]{1,3})9\\))';
  const m = text.match(new RegExp(`serving(?!s)[\\s\\S]{0,25}?size[\\s\\S]{0,40}?${amount}`, 'i'))
    || text.match(new RegExp(`serving(?!s)[^\\n]{0,30}?${amount}`, 'i'));
  if (!m) return null;
  return m[1] ? { value: toNumber(m[1]), unit: m[2].toLowerCase() } : { value: toNumber(m[3]), unit: 'g' };
}

function readCalories(text) {
  // "Calories 350", not "2,000 calories a day" and not "Calories from Fat 80".
  for (const m of text.matchAll(new RegExp(`calories\\s{0,3}(${DIGIT}{1,4})(?![0-9A-Za-z%])`, 'gi'))) {
    const value = toNumber(m[1]);
    if (Number.isFinite(value) && value <= PANEL_CHECKS.kcalMaxPerServing) return value;
  }
  return null;
}

function readAddedSugars(text) {
  // "Includes 3g Added Sugars 6%": the amount comes before the words, which may wrap anywhere.
  const before = text.match(/incl(?:udes|\.)?([^\n]{0,14}?)\s*added([^\n]{0,8}?)\s*sugars?([^\n]{0,10})/i);
  if (before) {
    const found = readAmount(before[1]);
    if (found) {
      const beside = [before[2], before[3]].map((t) => t.match(PERCENT)).find(Boolean);
      return { ...found, percent: found.percent ?? (beside ? toNumber(beside[1]) : null) };
    }
  }
  return amountAfter(text, /added\s+sugars?/gi);
}

/** Calories should come close to 9 per gram of fat and 4 per gram of carbohydrate and protein. Fiber counts for less. */
function caloriesAddUp(v) {
  if ([v.kcal, v.fat, v.carbs, v.protein].some((x) => x === null)) return null;
  const supplied = 9 * v.fat + 4 * v.carbs + 4 * v.protein;
  const slack = Math.max(PANEL_CHECKS.kcalSlack, supplied * PANEL_CHECKS.kcalShare);
  return v.kcal <= supplied + slack && v.kcal >= supplied - slack - 4 * (v.fiber || 0);
}

/** Everything about a set of values that cannot be true of a real label. */
function problems(v) {
  const found = [];
  for (const [part, whole] of PARTS) {
    if (v[part] !== null && v[whole] !== null && v[part] > v[whole] + PANEL_CHECKS.partSlack) found.push({ key: part, kind: 'order', text: `it is higher than the ${NAMES[whole]}` });
  }
  // A serving cannot hold more fat, carbohydrate and protein than it weighs.
  if (v.servingG !== null) {
    const macros = (v.fat || 0) + (v.carbs || 0) + (v.protein || 0);
    if (macros > v.servingG * 1.05 + 1) found.push({ key: 'servingG', kind: 'weight', text: 'fat, carbohydrate and protein add up to more than the serving weighs' });
  }
  if (caloriesAddUp(v) === false) {
    const supplied = Math.round((9 * v.fat + 4 * v.carbs + 4 * v.protein) / 10) * 10;
    found.push({ key: 'kcal', kind: 'calories', text: `the fat, carbohydrate and protein come to about ${supplied} calories, so one of the four numbers may be wrong` });
  }
  return found;
}

/** One reading of the panel: the numbers, and which of them could not be confirmed. */
function analyse(text) {
  const source = String(text || '');
  const values = { servingG: null, kcal: null, fat: null, satFat: null, sodiumMg: null, carbs: null, fiber: null, sugars: null, addedSugars: null, protein: null };
  const doubts = {};
  const mark = (key, doubt) => { if (doubt && !doubts[key]) doubts[key] = doubt; };

  const serving = readServing(source);
  if (serving) values.servingG = serving.value;
  values.kcal = readCalories(source);

  // What each amount could be. The % Daily Value beside it settles most; the rest are settled together below.
  const open = [];
  const consider = (field, found) => {
    const options = found ? candidates(found, field) : [];
    if (!options.length) return;
    if (found.percent !== null && DAILY_VALUES[field.key]) {
      // "3.5g" can lose its point and arrive as "35g": a tenth of the reading is tried last.
      const fit = [...options, ...options.filter((c) => c >= 10).map((c) => c / 10)].find((c) => agrees(c, found.percent, field.key));
      values[field.key] = fit ?? options[0];
      if (fit === undefined) mark(field.key, { kind: 'percent', text: `it does not match the ${found.percent}% Daily Value read beside it` });
      return;
    }
    values[field.key] = options[0];
    if (options.length > 1) open.push({ key: field.key, options });
    else if (!found.unit && !found.lessThan) mark(field.key, { kind: 'unit', text: 'the unit after it was not read clearly' });
  };
  for (const field of FIELDS) {
    let found = null;
    for (const label of field.labels) { found = amountAfter(source, label); if (found) break; }
    consider(field, found);
  }
  consider({ key: 'addedSugars', unit: 'g' }, readAddedSugars(source));

  // Try every reading of the amounts still open and keep the one a real label could carry.
  let best = { ...values };
  let fewest = problems(best).length;
  for (let pick = 1; pick < 2 ** open.length; pick++) {
    const trial = { ...values };
    open.forEach((o, i) => { trial[o.key] = o.options[(pick >> i) & 1]; });
    const n = problems(trial).length;
    if (n < fewest) { best = trial; fewest = n; }
  }
  Object.assign(values, best);
  // An open amount is confirmed when its other reading would break something. Fat, carbohydrate
  // and protein are also confirmed when the calories add up.
  const addsUp = caloriesAddUp(values) === true;
  for (const o of open) {
    const other = o.options.find((c) => c !== values[o.key]);
    const confirmed = problems({ ...values, [o.key]: other }).length > fewest || (addsUp && ['fat', 'carbs', 'protein'].includes(o.key));
    if (!confirmed) mark(o.key, { kind: 'unit', text: 'the unit after it was not read clearly' });
  }
  if (addsUp) for (const key of ['fat', 'carbs', 'protein']) if (doubts[key]?.kind === 'unit') delete doubts[key];
  for (const p of problems(values)) mark(p.key, p);

  return { values, doubts, unit: serving ? serving.unit : null };
}

const NUMBERS = (values) => Object.entries(values).filter(([k, v]) => k !== 'servingG' && v !== null).map(([k]) => k);
// Doubts that depend on several numbers at once, and so are worked out again after two readings are merged.
const TOGETHER = ['order', 'weight', 'calories'];

/**
 * Two readings of the same photo, one of them from a sharpened copy. Where they agree, the number
 * stands. Where only one found a number, it is used. Where they differ, the reading that was not
 * itself in doubt wins, and if that does not settle it the number is marked.
 */
function merge(a, b) {
  // A reading that found only a few numbers was a poor one: none of them may overrule the other reading.
  for (const r of [a, b]) {
    const read = NUMBERS(r.values);
    if (read.length < PANEL_CHECKS.fewNumbers) for (const key of read) if (!r.doubts[key]) r.doubts[key] = { kind: 'few', text: 'the photo was hard to read' };
  }
  const rank = (r) => NUMBERS(r.values).length - Object.keys(r.doubts).length;
  const [main, other] = rank(b) > rank(a) ? [b, a] : [a, b];
  const values = {};
  const doubts = {};
  for (const key of Object.keys(main.values)) {
    const x = main.values[key];
    const y = other.values[key];
    const dx = main.doubts[key];
    const dy = other.doubts[key];
    if (x === null || y === null) {
      values[key] = x ?? y;
      if (x === null ? dy : dx) doubts[key] = x === null ? dy : dx;
    } else if (x === y) {
      values[key] = x;
      if (dx && dy && dx.kind !== 'few') doubts[key] = dx;
    } else if (Boolean(dx) !== Boolean(dy)) {
      values[key] = dx ? y : x;
    } else {
      values[key] = x;
      doubts[key] = { kind: 'differ', text: `two readings of the photo gave ${x} and ${y}` };
    }
  }
  for (const key of Object.keys(doubts)) if (TOGETHER.includes(doubts[key].kind)) delete doubts[key];
  for (const p of problems(values)) if (!doubts[p.key]) doubts[p.key] = p;
  return { values, doubts, unit: main.unit || other.unit };
}

/**
 * @param {string} text what the photo reader returned, or text the person pasted
 * @param {string} [second] a second reading of the same photo, if one was made
 * @returns {{values: Record<string, number|null>, servingUnit: 'g'|'ml'|null, doubts: Record<string, string>, count: number, hardToRead: boolean}}
 *   `values` are per serving. `doubts` names the numbers to look at twice, and why. `count` is how
 *   many nutrition numbers were read; with only a few, the photo was hard to read and all are doubted.
 */
export function extractNutrition(text, second = '') {
  const one = analyse(text);
  const { values, doubts, unit } = String(second || '').trim() ? merge(one, analyse(second)) : one;
  const read = NUMBERS(values);
  const hardToRead = read.length > 0 && read.length < PANEL_CHECKS.fewNumbers;
  if (hardToRead) for (const key of read) if (!doubts[key]) doubts[key] = { kind: 'few', text: 'the photo was hard to read' };
  return {
    values, servingUnit: unit, count: read.length, hardToRead,
    doubts: Object.fromEntries(Object.entries(doubts).map(([k, d]) => [k, d.text])),
  };
}

/** Is there a Nutrition Facts panel in this text at all? */
export const hasPanel = (text) => extractNutrition(text).count >= PANEL_CHECKS.minNumbers;

/** Did one reading find the whole panel with nothing left in doubt, so that no second look is needed? */
export function isSettled(text) {
  const r = extractNutrition(text);
  return r.values.servingG !== null && r.count >= PANEL_CHECKS.fullPanel && Object.keys(r.doubts).length === 0;
}
