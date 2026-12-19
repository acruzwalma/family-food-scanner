// The 0-100 health score. Pure functions: product in, score and reasons out.
import { match, has, names } from './ingredients.js';
import * as draw from './rows.js';
import {
  WEIGHTS, NUTRITION, NUTRIENT_LINES, PORTION, SWEETENED_DRINK_SUGAR_SHARE, NON_SUGAR_SWEETENER, VALUE, CARB_QUALITY, PROCESSING, BANDS,
  POWDER_PREPARED_ML, POWDER_DEFAULT_SERVING_G, SCALE_HEADROOM, ADDED_SUGAR_ZERO, ADDITIVES, ADDITIVE_PENALTY, OPTIONAL_PENALTIES,
  REASONS, VERDICTS, UPF_MARKERS, MILD_INDUSTRIAL, REFINED_GRAIN, NOT_REFINED, REFINED_MAIN, CARBONATION, ADDED_SUGAR, JUICE, ADDED_SALT, ADDED_FAT, CULINARY, FORTIFICANT,
  HEALTHY_FAT_FIRST, UNHEALTHY_FAT, NUT_BUTTER_NAME,
} from './rules.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round1 = (v) => Math.round(v * 10) / 10;
const clamp = (v) => Math.max(0, Math.min(1, v));
const isFood = (product) => product.kind !== 'drink' && product.kind !== 'powder';

export function bandFor(score) {
  return BANDS.find((b) => score >= b.min);
}

/** Points on a sliding line: full at or below low, zero at or above high. */
export function slide(value, low, high, points) {
  if (value <= low) return points;
  if (value >= high) return 0;
  return points * ((high - value) / (high - low));
}

export function upfMarkers(parsed) {
  const isMarker = (l) => UPF_MARKERS.some((re) => re.test(l.text));
  // When a group name is itself a marker, its members are not counted again.
  const groups = new Set(parsed.leaves.filter((l) => l.wrapper && isMarker(l)).map((l) => l.text));
  const found = names(parsed.leaves.filter((l) => isMarker(l) && !groups.has(l.parent)));
  if (found.length) found.push(...names(parsed.leaves.filter((l) => !l.wrapper && CARBONATION.test(l.text))));
  return [...new Set(found)];
}

export function countedIngredients(parsed) {
  return names(parsed.leaves.filter((l) => !l.wrapper && !FORTIFICANT.test(l.text)));
}

const NOVA_WORDS = { 1: 'unprocessed', 2: 'cooking ingredient', 3: 'processed', 4: 'ultra-processed' };

/** Is a refined grain, such as white flour or white rice, one of the first ingredients? */
export function refinedGrainMain(parsed) {
  return parsed.leaves.some((l) => l.top < REFINED_MAIN && REFINED_GRAIN.test(l.text) && !NOT_REFINED.test(l.text));
}

/** No salt, sugar, oil or industrial ingredient, and not itself a cooking ingredient such as sugar or oil. */
export function nothingAdded(parsed) {
  if (!parsed.hasText || upfMarkers(parsed).length) return false;
  if (has(parsed, ADDED_SALT) || has(parsed, ADDED_SUGAR) || has(parsed, ADDED_FAT)) return false;
  return !(parsed.leaves.length === 1 && CULINARY.test(parsed.leaves[0].text));
}

/** Nothing added and nothing refined: the food as it grew, or simply cut, dried, cooked or cultured. */
export function isWholeFood(product, parsed) {
  return nothingAdded(parsed) && !(isFood(product) && refinedGrainMain(parsed));
}

/** One word for how processed a food is, from the points it kept. */
function processingVerdict(points, whole) {
  if (whole && points === PROCESSING.whole) return { tone: 'excellent', word: 'Whole food' };
  if (points >= VERDICTS.processing.light) return { tone: 'good', word: 'Lightly processed' };
  if (points >= VERDICTS.processing.processed) return { tone: 'poor', word: 'Processed' };
  return { tone: 'bad', word: 'Heavily processed' };
}

/**
 * Processing: a whole food starts with every point, a processed one with fewer, and each
 * industrial ingredient takes points off. The number of ingredients is not scored.
 */
function scoreProcessing(product, parsed) {
  const max = WEIGHTS.processing;
  const P = PROCESSING;
  const group = product.novaGroup || null;

  if (!parsed.hasText) {
    // No ingredient list: fall back on the database's own grouping and its count of additives.
    if (!group) return { available: false, max, points: 0, details: ['No processing data for this product'] };
    const assumed = Math.max(2, (product.additivesTags || []).length);
    const points = group === 1 ? P.whole : group < 4 ? P.processed : Math.max(0, P.processed - P.perIndustrial * assumed);
    const text = `There is no ingredient list here, so this is estimated from the food database, which files it as ${NOVA_WORDS[group]}`;
    return { available: true, max, points, details: [text], rows: [draw.note(text)], estimated: true, industrial: [], whole: group === 1, group, verdict: processingVerdict(points, group === 1), start: points, why: '' };
  }

  const industrial = upfMarkers(parsed);
  const mild = industrial.filter((n) => MILD_INDUSTRIAL.test(n));
  const whole = isWholeFood(product, parsed);
  const start = whole ? P.whole : P.processed;
  const cost = P.perIndustrial * (industrial.length - mild.length) + P.perMild * mild.length;
  const points = Math.max(0, start - cost);

  let why = 'nothing is added and nothing is refined';
  if (!whole) {
    if (has(parsed, ADDED_SALT) || has(parsed, ADDED_SUGAR) || has(parsed, ADDED_FAT)) why = 'salt, sugar or oil is added';
    else if (isFood(product) && refinedGrainMain(parsed)) why = 'its main ingredient is a refined grain';
    else if (parsed.leaves.length === 1 && CULINARY.test(parsed.leaves[0].text)) why = 'it is a cooking ingredient';
    else why = 'it contains industrial ingredients';
  }
  const shown = industrial.slice(0, 12);
  const lines = [
    { text: `Starts as a ${whole ? 'whole' : 'processed'} ${isFood(product) ? 'food' : 'drink'}`, sub: why, amount: String(start) },
    ...shown.map((name) => (MILD_INDUSTRIAL.test(name)
      ? { text: name, sub: 'taken out of an ordinary food', amount: `−${P.perMild}` }
      // Plain sparkling water is not marked down; carbonation counts only beside other industrial ingredients.
      : { text: name, sub: CARBONATION.test(name) ? 'carbonation, in a drink with other industrial ingredients' : 'industrial ingredient', amount: `−${P.perIndustrial}` })),
  ];
  if (industrial.length > shown.length) lines.push({ text: `and ${industrial.length - shown.length} more`, sub: '', amount: '' });
  const rows = [draw.ledger({ id: 'processing', lines, total: { text: 'Left', amount: `${points} of ${max}` } })];
  const count = Math.max(1, countedIngredients(parsed).length);
  const details = [
    `${whole ? 'Whole food' : 'Processed food'}: starts at ${start}, because ${why}`,
    industrial.length ? `Industrial ingredients: ${industrial.join(', ')}` : 'No industrial ingredients',
  ];
  return { available: true, max, points, details, rows, estimated: false, industrial, mild, whole, count, group, verdict: processingVerdict(points, whole), start, why };
}

export function healthyFatExempt(product, parsed) {
  if (!parsed.hasText) return false;
  const counted = countedIngredients(parsed);
  if (counted.length > 5) return false;
  const first = parsed.leaves[0]?.text || '';
  if (!HEALTHY_FAT_FIRST.test(first)) return false;
  return !parsed.leaves.some((l) => UNHEALTHY_FAT.test(l.text) && !NUT_BUTTER_NAME.test(l.text));
}

/** Nutrient values on the basis the score uses: per 100 g, per 100 ml, or per 100 ml as mixed. */
export function scoringBasis(product) {
  const per100 = product.per100 || {};
  const perServing = product.perServing || {};
  if (product.kind !== 'powder') {
    return { values: per100, drink: product.kind === 'drink', label: product.kind === 'drink' ? 'per 100 ml' : 'per 100 g', estimated: false };
  }
  let serving = perServing;
  let estimated = false;
  const hasServing = Object.values(perServing).some((v) => num(v) !== null);
  if (!hasServing) {
    const grams = num(product.servingG) || POWDER_DEFAULT_SERVING_G;
    estimated = !num(product.servingG);
    serving = Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, num(v) === null ? null : (v * grams) / 100]));
  }
  const factor = 100 / POWDER_PREPARED_ML;
  const values = Object.fromEntries(Object.entries(serving).map(([k, v]) => [k, num(v) === null ? null : v * factor]));
  return { values, drink: true, label: 'per 100 ml as mixed', estimated };
}

/**
 * A database entry that lists no added sugar, although a sweetener is one of the first three
 * ingredients and the total sugar is above the "low" line. A sweetener far down the list can
 * honestly round to 0 g, so only a main ingredient counts as a contradiction.
 */
export function addedSugarContradicted(added, sugars, parsed, lowLine) {
  if (added === null || sugars === null || !parsed.hasText) return false;
  if (added > ADDED_SUGAR_ZERO || sugars <= lowLine) return false;
  return parsed.leaves.some((l) => l.top < 3 && !l.wrapper && ADDED_SUGAR.test(l.text));
}

/**
 * A grain food that gets most of its calories from carbohydrate: bread, cereal, crackers, pasta.
 * For these, fiber is judged against the carbohydrate. Drinks, fruit, beans and sweets are not included.
 */
export function carbRich(product, parsed, values) {
  if (product.kind !== 'food') return false;
  const carbs = num(values.carbs);
  if (!carbs) return false;
  let kcal = num(values.kcal);
  if (!kcal && num(values.fat) !== null && num(values.protein) !== null) kcal = 4 * carbs + 4 * values.protein + 9 * values.fat;
  if (!kcal || (4 * carbs) / kcal < CARB_QUALITY.energyShare) return false;
  if (parsed.hasText) {
    return parsed.leaves.some((l) => l.top < CARB_QUALITY.mainIngredients && CARB_QUALITY.grain.test(l.text) && !CARB_QUALITY.notGrain.test(l.text));
  }
  return (product.categoriesTags || []).some((t) => CARB_QUALITY.grainCategory.test(t.replace(/-/g, ' ')));
}

/**
 * Calories per 100 g or ml as listed, or worked out from fat, carbohydrate and protein.
 * A drink label that lists only some of them still shows it is not calorie-free, so for a drink
 * the parts that are listed are added up.
 */
function caloriesOf(n, drink = false) {
  if (num(n.kcal) !== null && (n.kcal > 0 || drink)) return n.kcal;
  if ([n.fat, n.carbs, n.protein].every((x) => num(x) !== null)) return 9 * n.fat + 4 * n.carbs + 4 * n.protein;
  if (!drink) return null;
  const carbs = num(n.carbs) ?? num(n.sugars);
  if (carbs === null && num(n.fat) === null && num(n.protein) === null) return null;
  return 9 * (num(n.fat) ?? 0) + 4 * (carbs ?? 0) + 4 * (num(n.protein) ?? 0);
}

/** How to write an amount: one decimal for grams, none for milligrams and calories. */
const grams = (v) => `${round1(v)} g`;

/** What a row says when it is one of the main reasons for a score: a loss, or a gain. */
function phrase(share, { high, some, low }) {
  const g = draw.grade(share);
  return g.word === 'Poor' ? { lose: high } : g.word === 'Fair' ? { lose: some } : { gain: low };
}

/**
 * The same for sugar, sodium and saturated fat, where the words must match where the amount
 * falls: "high" only at or past the high line, never for an amount in the middle band.
 */
function limitPhrase(row, name, lowText = `Low in ${name}`) {
  if (row.kind !== 'scale' || row.level === 'low') return { gain: lowText };
  if (row.level === 'high') return { lose: `High in ${name}` };
  return { lose: row.points / row.worth < 0.5 ? `Fairly high in ${name}` : `Some ${name}` };
}

/**
 * The "value" side of nutrition: what the food gives for its calories.
 * @returns {{share: number, entries: object[], notes: string[]}|null} null when it cannot be worked out
 */
function nutritionValue(product, parsed) {
  // Per calorie, so per 100 g and per serving say the same thing: use whichever lists the calories.
  const listed = (set) => set && (num(set.kcal) !== null || num(set.protein) !== null);
  const n = listed(product.per100) || isFood(product) ? product.per100 || {} : listed(product.perServing) ? product.perServing : product.per100 || {};
  const kcal = caloriesOf(n, !isFood(product));
  const entries = [];
  const notes = [];
  const total = NUTRITION.value;

  if (!isFood(product)) {
    if (kcal === null) return null;
    // A drink is measured against water, which gives nothing and needs to give nothing.
    if (kcal < VALUE.noCalories) {
      const sweetened = product.kind === 'drink' && has(parsed, NON_SUGAR_SWEETENER);
      entries.push(sweetened
        ? { row: draw.line({ id: 'water', label: 'Against water', text: 'No calories, but sweetened: nothing gained over water', points: 0, worth: total }), lose: 'Sweetened, with nothing to offer over water' }
        : { row: draw.line({ id: 'water', label: 'Against water', text: 'No calories and not sweetened: as good as water', points: total, worth: total }), gain: 'As good as water' });
      return { share: sweetened ? 0 : 1, entries, notes };
    }
    const per = ((num(n.protein) ?? 0) / kcal) * 100;
    const share = clamp(per / VALUE.proteinFull);
    entries.push({
      row: draw.scale({ id: 'proteinKcal', label: 'Protein for its calories', value: per, unit: 'g', basis: '', marks: [VALUE.proteinFull / 2, VALUE.proteinFull], better: 'more', headroom: SCALE_HEADROOM, points: share * total, worth: total, amount: `${grams(per)} per 100 kcal` }),
      ...phrase(share, { high: 'Calories with little to offer', some: 'Some protein for its calories', low: 'Plenty of protein for its calories' }),
    });
    return { share, entries, notes };
  }
  if (!kcal) return null;

  const grain = carbRich(product, parsed, n);
  const W = grain ? VALUE.grain : VALUE;
  const serving = num(product.servingG);
  // Per calorie flatters watery foods, so a serving must also hold a worthwhile amount.
  const floor = (per100, line) => (serving ? clamp(((per100 * serving) / 100) / line) : 1);

  if (num(n.fiber) !== null) {
    const per = grain ? (n.fiber / n.carbs) * 10 : (n.fiber / kcal) * 100;
    let share = grain ? clamp((per - CARB_QUALITY.none) / (CARB_QUALITY.full - CARB_QUALITY.none)) : clamp(per / VALUE.fiberFull);
    let why = '';
    const enough = floor(n.fiber, VALUE.servingFiber);
    if (enough < share) { share = enough; why = `only ${grams((n.fiber * serving) / 100)} in a serving`; }
    entries.push({
      row: draw.scale({
        id: grain ? 'carbQuality' : 'fiberKcal', label: grain ? 'Fiber for its carbohydrate' : 'Fiber for its calories', value: per, unit: 'g', basis: '',
        marks: grain ? [CARB_QUALITY.none, CARB_QUALITY.full] : [VALUE.fiberFull / 2, VALUE.fiberFull], better: 'more', headroom: SCALE_HEADROOM,
        points: share * W.fiber, worth: W.fiber, amount: `${grams(per)} per ${grain ? '10 g' : '100 kcal'}`, why,
      }),
      ...phrase(share, { high: 'Very little fiber', some: 'Not much fiber', low: grain ? 'Plenty of fiber for its carbohydrate' : 'Plenty of fiber' }),
    });
  }
  if (num(n.protein) !== null) {
    const per = (n.protein / kcal) * 100;
    let share = clamp(per / VALUE.proteinFull);
    let why = '';
    const enough = floor(n.protein, VALUE.servingProtein);
    if (enough < share) { share = enough; why = `only ${grams((n.protein * serving) / 100)} in a serving`; }
    entries.push({
      row: draw.scale({ id: 'proteinKcal', label: 'Protein for its calories', value: per, unit: 'g', basis: '', marks: [VALUE.proteinFull / 2, VALUE.proteinFull], better: 'more', headroom: SCALE_HEADROOM, points: share * W.protein, worth: W.protein, amount: `${grams(per)} per 100 kcal`, why }),
      ...phrase(share, { high: 'Little protein for its calories', some: '', low: 'Plenty of protein for its calories' }),
    });
  }
  // Oats, rice, pasta and nuts are dense as sold and fine to eat, so calories only count against
  // foods with something added.
  if (nothingAdded(parsed) || healthyFatExempt(product, parsed)) {
    entries.push({ row: draw.line({ id: 'density', label: 'Calories', text: 'Not counted against plain foods, nuts and seeds', points: W.density, worth: W.density }) });
  } else {
    const share = clamp((VALUE.densityHigh - kcal) / (VALUE.densityHigh - VALUE.densityLow));
    entries.push({
      row: draw.scale({ id: 'density', label: 'Calories', value: kcal, unit: '', basis: '', marks: [VALUE.densityLow, VALUE.densityHigh], better: 'less', headroom: SCALE_HEADROOM, points: share * W.density, worth: W.density, amount: `${Math.round(kcal)} per 100 g` }),
      ...phrase(share, { high: 'Many calories in each bite', some: '', low: '' }),
    });
  }
  // Shown so the number is not hidden, but never scored: it says nothing about quality by itself.
  if (num(n.carbs) !== null && !grain) notes.push(`Total carbohydrate: ${grams(n.carbs)} per 100 g. Shown for information, not scored.`);
  const of = entries.reduce((s, e) => s + e.row.worth, 0);
  return { share: entries.reduce((s, e) => s + e.row.points, 0) / of, entries, notes };
}

/** Writes a row as one line of text, for screen readers, tests and anywhere without the drawing. */
function rowText(row) {
  if (row.kind === 'scale') return `${row.label}: ${row.amount}${row.basis ? ` ${row.basis}` : ''} (${row.where})`;
  if (row.kind === 'line') return `${row.label}: ${row.text}`;
  return row.text || '';
}

/**
 * Turns exact row points into whole numbers that add up to the heading above them, scaled when a
 * side stands in for more points than its rows are worth (a number missing, or no calories listed).
 */
function settle(entries, headPoints, headMax) {
  const worth = entries.reduce((s, e) => s + e.row.worth, 0);
  const factor = worth ? headMax / worth : 1;
  const shown = draw.wholeNumbers(entries.map((e) => e.row.points * factor), headPoints);
  const worths = draw.wholeNumbers(entries.map((e) => e.row.worth * factor), headMax);
  entries.forEach((e, i) => { e.exact = e.row.points * factor; e.exactWorth = e.row.worth * factor; e.row.points = shown[i]; e.row.worth = worths[i]; });
}

/**
 * Nutrition has two sides. "Limit" is sugar, sodium and saturated fat: low earns the points.
 * "Value" is what the food gives for its calories: fiber, protein, and not too many calories a bite.
 */
function scoreNutrition(product, parsed) {
  const max = WEIGHTS.nutrition;
  const basis = scoringBasis(product);
  const v = basis.values;
  const div = basis.drink ? 2 : 1;
  const food = isFood(product);
  const worth = (line) => (food ? line.points : line.drinkPoints);
  const limit = [];
  const notes = [];
  // The amount in one serving, for foods eaten as a meal.
  const serving = num(product.servingG);
  const inServing = (key) => (food && serving > PORTION.over && num(product.per100?.[key]) !== null ? (product.per100[key] * serving) / 100 : null);
  const marks = (line) => [line.low / div, line.high / div];
  let estimated = basis.estimated;
  if (!Object.values(v).some((x) => num(x) !== null)) {
    return { available: false, max, points: 0, details: ['No nutrition numbers for this product'] };
  }

  // Sugar: only counts when a sweetener or juice is in the ingredient list.
  let sugars = num(v.sugars);
  const added = num(v.addedSugars);
  const sugarLine = NUTRIENT_LINES.sugar;
  // Drink labels often leave sugar out. It cannot exceed the total carbohydrate, so a near-zero total settles it.
  let sugarBound = '';
  const sugarCeiling = num(v.carbs) ?? (num(v.kcal) !== null ? v.kcal / 4 : null);
  if (sugars === null && added === null && product.kind === 'drink' && sugarCeiling !== null && sugarCeiling <= sugarLine.low / div) {
    sugars = sugarCeiling;
    sugarBound = num(v.carbs) !== null ? 'carbohydrate' : 'calories';
  }
  const hasJuice = parsed.hasText && has(parsed, JUICE);
  const hasSweetener = parsed.hasText && has(parsed, ADDED_SUGAR);
  const sweetenedWithoutSugar = product.kind === 'drink' && parsed.hasText && has(parsed, NON_SUGAR_SWEETENER);
  let countedSugar = null;
  let sugarLabel = 'Sugar';
  let natural = false;
  let contradicted = false;
  if (hasJuice && sugars !== null) countedSugar = sugars;
  else if (added !== null && addedSugarContradicted(added, sugars, parsed, sugarLine.low / div)) {
    // The entry says no added sugar, yet a sweetener is a main ingredient and the food is sugary.
    countedSugar = sugars;
    contradicted = true;
  } else if (added !== null) {
    countedSugar = added;
    sugarLabel = 'Added sugar';
  } else if (parsed.hasText && !hasSweetener && !hasJuice) {
    countedSugar = 0;
    natural = true;
  } else if (sugars !== null) {
    countedSugar = sugars;
    if (!parsed.hasText) estimated = true;
  }
  const sugarWorth = worth(sugarLine);
  const sugarCap = sugarWorth * SWEETENED_DRINK_SUGAR_SHARE;
  if (countedSugar !== null) {
    let points = slide(countedSugar, sugarLine.low / div, sugarLine.high / div, sugarWorth);
    // A drink that tastes sweet without sugar does not earn the points of an unsweetened one.
    const capped = sweetenedWithoutSugar && points > sugarCap;
    if (capped) points = sugarCap;
    const tail = capped ? '. Sweetened without sugar, so half the points at most' : '';
    let row;
    if (sugarBound) row = draw.line({ id: 'sugar', label: 'Sugar', text: `Not listed. At most ${grams(sugars)}, going by its ${sugarBound}${tail}`, points, worth: sugarWorth });
    else if (natural) row = draw.line({ id: 'sugar', label: 'Sugar', text: `${sugars ? `None added: its ${grams(sugars)} is natural and not counted` : 'None added'}${tail}`, points, worth: sugarWorth });
    else {
      const why = contradicted ? 'listed as 0 g added, but a sweetener is a main ingredient, so all the sugar counts' : capped ? 'sweetened without sugar, so half the points at most' : '';
      row = draw.scale({ id: 'sugar', label: sugarLabel, value: countedSugar, unit: 'g', basis: basis.label, marks: marks(sugarLine), headroom: SCALE_HEADROOM, points, worth: sugarWorth, amount: grams(countedSugar), why });
    }
    limit.push({ row, ...(capped ? { lose: 'Sweetened without sugar' } : limitPhrase(row, sugarLabel.toLowerCase(), countedSugar <= ADDED_SUGAR_ZERO ? 'No added sugar' : `Low in ${sugarLabel.toLowerCase()}`)) });
  } else if (sweetenedWithoutSugar) {
    // No sugar number at all, but it is sweetened without sugar: half the sugar points is the most it could earn.
    limit.push({ row: draw.line({ id: 'sugar', label: 'Sugar', text: 'Not listed. Sweetened without sugar, so half the points', points: sugarCap, worth: sugarWorth }), lose: 'Sweetened without sugar' });
  }

  const sodium = num(v.sodiumMg);
  if (sodium !== null) {
    const line = NUTRIENT_LINES.sodium;
    const meal = inServing('sodiumMg');
    const over = meal > PORTION.sodiumMg;
    const points = over ? 0 : slide(sodium, line.low / div, line.high / div, worth(line));
    const row = draw.scale({ id: 'sodium', label: 'Sodium', value: sodium, unit: 'mg', basis: basis.label, marks: marks(line), headroom: SCALE_HEADROOM, points, worth: worth(line), amount: `${Math.round(sodium)} mg`, why: over ? `${Math.round(meal)} mg in a serving, over the ${PORTION.sodiumMg} mg line: no points` : '' });
    limit.push({ row, ...(over ? { lose: 'A serving is high in sodium' } : limitPhrase(row, 'sodium')) });
  }

  // Drink labels often leave out saturated fat. It cannot exceed total fat, so a near-zero total settles it.
  let satFat = num(v.satFat);
  let satFatFromTotal = false;
  if (satFat === null && product.kind === 'drink' && num(v.fat) !== null && v.fat <= NUTRIENT_LINES.satFat.low / div) {
    satFat = v.fat;
    satFatFromTotal = true;
  }
  if (satFat !== null) {
    const line = NUTRIENT_LINES.satFat;
    const full = worth(line);
    const meal = inServing('satFat');
    if (satFatFromTotal) {
      limit.push({ row: draw.line({ id: 'satFat', label: 'Saturated fat', text: `Not listed. At most ${grams(satFat)}, going by its total fat`, points: full, worth: full }), gain: 'Low in saturated fat' });
    } else if (healthyFatExempt(product, parsed)) {
      limit.push({ row: draw.line({ id: 'satFat', label: 'Saturated fat', text: 'Not counted: nuts, seeds and olive oil are exempt', points: full, worth: full }) });
    } else {
      const over = meal > PORTION.satFat;
      const points = over ? 0 : slide(satFat, line.low / div, line.high / div, full);
      const row = draw.scale({ id: 'satFat', label: 'Saturated fat', value: satFat, unit: 'g', basis: basis.label, marks: marks(line), headroom: SCALE_HEADROOM, points, worth: full, amount: grams(satFat), why: over ? `${grams(meal)} in a serving, over the ${PORTION.satFat} g line: no points` : '' });
      limit.push({ row, ...(over ? { lose: 'A serving is high in saturated fat' } : limitPhrase(row, 'saturated fat')) });
    }
  }

  const available = limit.reduce((s, e) => s + e.row.worth, 0);
  // Without sugar, sodium or saturated fat there is nothing to hold the food to, and value alone would flatter it.
  if (!available) return { available: false, max, points: 0, details: ['No sugar, sodium or saturated fat numbers for this product'] };
  const limitShare = limit.reduce((s, e) => s + e.row.points, 0) / available;
  if (available < NUTRITION.limit) {
    estimated = true;
    notes.push('Some of these numbers are missing, so the ones listed stand in for them.');
  }
  const value = nutritionValue(product, parsed);
  let points;
  const rows = [];
  if (value) {
    points = limitShare * NUTRITION.limit + value.share * NUTRITION.value;
    const [limitShown, valueShown] = draw.wholeNumbers([limitShare * NUTRITION.limit, value.share * NUTRITION.value], Math.round(points));
    settle(limit, limitShown, NUTRITION.limit);
    settle(value.entries, valueShown, NUTRITION.value);
    rows.push(draw.head('To limit', limitShown, NUTRITION.limit, basis.label), ...limit.map((e) => e.row));
    rows.push(draw.head('What it gives', valueShown, NUTRITION.value), ...value.entries.map((e) => e.row));
    notes.push(...value.notes);
  } else {
    // No calories listed, so the value side cannot be worked out: the limit side stands for all of it.
    points = limitShare * max;
    estimated = true;
    settle(limit, Math.round(points), max);
    rows.push(draw.head('To limit', Math.round(points), max, basis.label), ...limit.map((e) => e.row));
    notes.push('Calories are not listed, so what the food gives for them could not be scored.');
  }
  rows.push(...notes.map(draw.note));
  const entries = [...limit, ...(value ? value.entries : [])];
  const share = points / max;
  const verdict = share >= VERDICTS.nutrition.good ? { tone: 'excellent', word: 'Good' } : share >= VERDICTS.nutrition.mixed ? { tone: 'poor', word: 'Mixed' } : { tone: 'bad', word: 'Poor' };
  return { available: true, max, points, details: [...entries.map((e) => rowText(e.row)), ...notes], rows, estimated, entries, verdict };
}

export function findAdditives(product, parsed) {
  const tags = new Set((product.additivesTags || []).map((t) => t.toLowerCase()));
  return ADDITIVES.filter(
    (a) => a.e.some((e) => tags.has(e)) || parsed.leaves.some((l) => a.pattern.test(l.text)),
  );
}

function scoreAdditives(product, parsed) {
  const max = WEIGHTS.additives;
  const hasTags = Array.isArray(product.additivesTags) && product.additivesTags.length > 0;
  if (!parsed.hasText && !hasTags) return { available: false, max, points: 0, details: ['No ingredient list for this product'], found: [] };
  const found = findAdditives(product, parsed);
  const penalty = found.reduce((sum, a) => sum + ADDITIVE_PENALTY[a.tier], 0);
  const points = Math.max(0, max - penalty);
  const kind = (a) => (a.tier === 'A' ? 'documented risk' : 'moderate concern');
  const details = found.length ? found.map((a) => `${a.name} (${kind(a)})`) : ['No additives of concern'];
  const rows = found.length
    ? [draw.ledger({
      id: 'additives',
      lines: [{ text: 'Starts with every point', sub: '', amount: String(max) }, ...found.map((a) => ({ text: a.name, sub: kind(a), amount: `−${ADDITIVE_PENALTY[a.tier]}` }))],
      total: { text: 'Left', amount: `${points} of ${max}` },
    })]
    : [draw.item({ tone: 'excellent', text: 'No additives of concern' })];
  const verdict = !found.length ? { tone: 'excellent', word: 'None of concern' }
    : found.some((a) => a.tier === 'A') ? { tone: 'bad', word: found.length === 1 ? 'One with a documented risk' : 'Includes a documented risk' }
      : { tone: 'poor', word: 'Moderate concern' };
  return { available: true, max, points, details, rows, found, verdict };
}

export function optionalPenalties(parsed, penaltySettings = {}) {
  if (!parsed.hasText) return [];
  return OPTIONAL_PENALTIES.filter((p) => penaltySettings[p.id]).flatMap((p) => {
    const hits = names(match(parsed, p.pattern));
    return hits.length ? [{ id: p.id, label: p.label, points: p.points, hits }] : [];
  });
}

/**
 * Picks the few reasons worth showing from everything that cost or earned points, biggest first.
 * A product in the Good band or above leads with what earned it the most points and follows with
 * the one or two things that cost it most; a lower-scoring one is the reverse.
 * A loss comes with its number; a gain reads cleaner without.
 * @param {{weight: number, text: string, detail: string}[]} minus weight is the points lost
 * @param {{weight: number, text: string, detail: string}[]} plus weight is the points earned
 */
export function chooseReasons(minus, plus, score) {
  const byWeight = (a, b) => b.weight - a.weight;
  const good = score >= REASONS.good;
  const losses = [...minus].sort(byWeight).slice(0, good ? REASONS.other : REASONS.lead);
  const gains = [...plus].sort(byWeight).slice(0, good ? REASONS.lead : REASONS.other);
  const mark = (sign) => (r) => ({ sign, text: r.text, detail: sign === '-' ? r.detail : '' });
  return good ? [...gains.map(mark('+')), ...losses.map(mark('-'))] : [...losses.map(mark('-')), ...gains.map(mark('+'))];
}

/**
 * The main reasons for a score, in plain words: the biggest losses, then the biggest gains.
 * Each is a thing the reader could check on the package.
 * @returns {{sign: '-'|'+', text: string, detail: string}[]}
 */
export function reasonsFor(parts, optional = [], cap = null, score = 0) {
  const minus = [];
  const plus = [];
  const P = parts.processing;
  if (P.available) {
    const n = (P.industrial || []).length;
    if (n) minus.push({ weight: P.start - P.points, text: `${n} industrial ingredient${n === 1 ? '' : 's'}`, detail: `${P.industrial.slice(0, 4).join(', ')}${n > 4 ? ` and ${n - 4} more` : ''}` });
    // A gain weighs what it earned, so the list shows what really carries the score.
    else if (P.whole) plus.push({ weight: P.points, text: 'A whole food', detail: 'nothing added, nothing refined' });
    else if (!P.estimated) plus.push({ weight: P.points, text: 'No industrial ingredients', detail: '' });
  }
  for (const e of parts.nutrition.entries || []) {
    const lost = e.exactWorth - e.exact;
    // The amount behind a loss, where one number says it. A drink's protein per calorie does not.
    const detail = e.row.kind === 'scale' && !(e.row.id === 'proteinKcal' && e.row.worth === NUTRITION.value) ? `${e.row.amount}${e.row.basis ? ` ${e.row.basis}` : ''}` : '';
    if (e.lose && lost >= REASONS.minLoss) {
      // A drink sweetened without sugar loses on both sides for the same reason: say it once.
      const sweet = /^Sweetened/.test(e.lose);
      // With no calories it also earns nothing against water; with calories it only loses sugar points.
      const sweetDetail = /over water/.test(e.lose) ? 'against water, it has nothing to offer' : 'so it earns half the sugar points at most';
      const said = sweet && minus.find((m) => /^Sweetened/.test(m.text));
      if (said) { said.weight += lost; if (/over water/.test(e.lose)) said.detail = sweetDetail; }
      else minus.push({ weight: lost, text: sweet ? 'Sweetened without sugar' : e.lose, detail: sweet ? sweetDetail : detail });
    }
    if (e.gain && e.exactWorth >= REASONS.minWorth && e.exact / e.exactWorth >= VERDICTS.row.good) plus.push({ weight: e.exact, text: e.gain, detail: e.row.kind === 'scale' ? detail : '' });
  }
  const A = parts.additives;
  if (A.available) {
    for (const a of A.found || []) minus.push({ weight: ADDITIVE_PENALTY[a.tier], text: `Contains ${/^[A-Z][a-z]/.test(a.name) ? a.name[0].toLowerCase() + a.name.slice(1) : a.name}`, detail: a.tier === 'A' ? 'an additive with a documented risk' : 'an additive of moderate concern' });
    if (!(A.found || []).length) plus.push({ weight: A.points, text: 'No additives of concern', detail: '' });
  }
  for (const o of optional) minus.push({ weight: o.points, text: o.label, detail: 'a penalty you switched on' });
  if (cap) minus.unshift({ weight: 100, text: cap.reason, detail: '' });

  return chooseReasons(minus, plus, score);
}

/**
 * @returns {{score:number|null, band:object|null, estimated:boolean, parts:object,
 *   optional:object[], cap:object|null, reason?:string}}
 */
export function healthScore(product, parsed, settings = {}) {
  const parts = {
    // In the order they are shown: nutrition carries the most points.
    nutrition: scoreNutrition(product, parsed),
    processing: scoreProcessing(product, parsed),
    additives: scoreAdditives(product, parsed),
  };
  for (const part of Object.values(parts)) part.points = Math.round(part.points);

  if (!parts.processing.available) {
    return { score: null, band: null, estimated: false, parts, optional: [], cap: null, reason: 'Not enough data to score this product' };
  }
  const available = Object.values(parts).filter((p) => p.available);
  const earned = available.reduce((s, p) => s + p.points, 0);
  const possible = available.reduce((s, p) => s + p.max, 0);
  let score = (earned / possible) * 100;

  const optional = optionalPenalties(parsed, settings.penalties);
  score -= optional.reduce((s, p) => s + p.points, 0);

  let cap = null;
  const capped = (parts.additives.found || []).find((a) => a.cap);
  if (capped && score > capped.cap) {
    score = capped.cap;
    cap = { limit: capped.cap, reason: `${capped.name} limits the score to ${capped.cap}` };
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const estimated = product.source === 'label' || available.length < 3 || available.some((p) => p.estimated);
  return { score, band: bandFor(score), estimated, parts, optional, cap, reasons: reasonsFor(parts, optional, cap, score) };
}
