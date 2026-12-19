// The 0-100 health score. Pure functions: product in, score and reasons out.
import { match, has, names } from './ingredients.js';
import * as draw from './rows.js';
import {
  WEIGHTS, NUTRITION, NUTRIENT_LINES, PORTION, SWEETENED_DRINK_SUGAR_SHARE, NON_SUGAR_SWEETENER, VALUE, CARB_QUALITY, PROCESSING, BANDS,
  POWDER_PREPARED_ML, POWDER_DEFAULT_SERVING_G, SCALE_HEADROOM, ADDED_SUGAR_ZERO, ADDITIVES, ADDITIVE_PENALTY, OPTIONAL_PENALTIES,
  UPF_MARKERS, MILD_INDUSTRIAL, REFINED_GRAIN, NOT_REFINED, REFINED_MAIN, CARBONATION, ADDED_SUGAR, JUICE, ADDED_SALT, ADDED_FAT, CULINARY, FORTIFICANT,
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

/**
 * Processing: a whole food starts with every point, a processed one with fewer, and each
 * industrial ingredient takes points off. The number of ingredients is not scored.
 */
function scoreProcessing(product, parsed) {
  const max = WEIGHTS.processing;
  const P = PROCESSING;
  const group = product.novaGroup;
  const groupNote = group ? `The food database files this under NOVA group ${group} (${NOVA_WORDS[group]}). That is shown for information and not scored.` : '';
  const legend = `A whole food starts at ${P.whole}. One with salt, sugar or oil added, or made mainly from a refined grain, starts at ${P.processed}. Each industrial ingredient takes off ${P.perIndustrial}, or ${P.perMild} when it is simply taken out of an ordinary food.`;

  if (!parsed.hasText) {
    // No ingredient list: fall back on the database's own grouping and its count of additives.
    if (!group) return { available: false, max, points: 0, details: ['No processing data for this product'] };
    const assumed = Math.max(2, (product.additivesTags || []).length);
    const points = group === 1 ? P.whole : group < 4 ? P.processed : Math.max(0, P.processed - P.perIndustrial * assumed);
    const text = 'There is no ingredient list here, so this is estimated from the food database\'s own grouping';
    return { available: true, max, points, details: [text, groupNote], rows: [draw.note(text), draw.note(groupNote)], legend, estimated: true, industrial: [], whole: group === 1 };
  }

  const industrial = upfMarkers(parsed);
  const mild = industrial.filter((n) => MILD_INDUSTRIAL.test(n));
  const whole = isWholeFood(product, parsed);
  const start = whole ? P.whole : P.processed;
  const cost = P.perIndustrial * (industrial.length - mild.length) + P.perMild * mild.length;
  const points = Math.max(0, start - cost);

  let why = 'Nothing is added and nothing is refined';
  if (!whole) {
    if (industrial.length) why = 'It contains industrial ingredients';
    else if (isFood(product) && refinedGrainMain(parsed)) why = 'Its main ingredient is a refined grain';
    else if (parsed.leaves.length === 1 && CULINARY.test(parsed.leaves[0].text)) why = 'It is a cooking ingredient';
    else why = 'Salt, sugar or oil is added';
  }
  const details = [`${whole ? 'Whole food' : 'Processed food'}: starts at ${start}. ${why}.`];
  const rows = [
    draw.steps({ id: 'start', label: 'Starting point', value: String(start), word: whole ? 'Whole food' : 'Processed food', labels: [`Whole ${P.whole}`, `Processed ${P.processed}`], tones: ['excellent', 'good'], active: whole ? 0 : 1 }),
    draw.note(`${why}.`),
  ];
  if (industrial.length) {
    details.push(`Industrial ingredients: ${industrial.join(', ')}`);
    const shown = industrial.slice(0, 12);
    for (const name of shown) {
      const isMild = MILD_INDUSTRIAL.test(name);
      rows.push(draw.item({ tone: isMild ? 'poor' : 'bad', text: name, tag: isMild ? 'Taken from an ordinary food' : 'Industrial ingredient', points: `−${isMild ? P.perMild : P.perIndustrial}` }));
    }
    if (industrial.length > shown.length) rows.push(draw.note(`and ${industrial.length - shown.length} more`));
    if (cost > start) rows.push(draw.note('Together they take off more than the starting points, so none are left'));
  } else {
    details.push('No industrial ingredients');
    rows.push(draw.item({ tone: 'excellent', text: 'No industrial ingredients' }));
  }
  const count = Math.max(1, countedIngredients(parsed).length);
  const countNote = `${count} ingredient${count === 1 ? '' : 's'} in all. How many there are is not scored, only what they are.`;
  details.push(countNote);
  rows.push(draw.note(countNote));
  if (groupNote) rows.push(draw.note(groupNote));
  return { available: true, max, points, details, rows, legend, estimated: false, industrial, whole, count };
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

/**
 * The "value" side of nutrition: what the food gives for its calories.
 * @returns {{share: number, rows: object[], details: string[]}|null} null when it cannot be worked out
 */
function nutritionValue(product, parsed) {
  const n = product.per100 || {};
  const kcal = caloriesOf(n, !isFood(product));
  const rows = [];
  const details = [];
  const say = (text) => { details.push(text); rows.push(draw.note(text)); };

  if (!isFood(product)) {
    if (kcal === null) return null;
    // A drink is measured against water, which gives nothing and needs to give nothing.
    if (kcal < VALUE.noCalories) {
      const sweetened = product.kind === 'drink' && has(parsed, NON_SUGAR_SWEETENER);
      say(sweetened ? 'No calories, but sweetened: a drink is measured against water, and this earns no value points' : 'No calories and not sweetened: as good as water, so it earns every value point');
      return { share: sweetened ? 0 : 1, rows, details };
    }
    const per = ((num(n.protein) ?? 0) / kcal) * 100;
    details.push(`Protein: ${round1(per)} g per 100 kcal`);
    rows.push(draw.scale({ id: 'proteinKcal', label: 'Protein per 100 kcal', value: per, unit: 'g', basis: '', marks: [VALUE.proteinFull / 2, VALUE.proteinFull], better: 'more', headroom: SCALE_HEADROOM }));
    say('For a drink with calories, value is the protein it gives for them');
    return { share: clamp(per / VALUE.proteinFull), rows, details };
  }
  if (!kcal) return null;

  const grain = carbRich(product, parsed, n);
  const W = grain ? VALUE.grain : VALUE;
  const serving = num(product.servingG);
  // Per calorie flatters watery foods, so a serving must also hold a worthwhile amount.
  const floor = (per100, line) => (serving ? clamp(((per100 * serving) / 100) / line) : 1);
  let got = 0;
  let of = 0;

  if (num(n.fiber) !== null) {
    let share;
    if (grain) {
      const per10 = (n.fiber / n.carbs) * 10;
      share = clamp((per10 - CARB_QUALITY.none) / (CARB_QUALITY.full - CARB_QUALITY.none));
      details.push(`Fiber: ${round1(per10)} g per 10 g of carbohydrate (${round1(n.fiber)} g fiber, ${round1(n.carbs)} g carbohydrate per 100 g)`);
      rows.push(draw.scale({ id: 'carbQuality', label: 'Fiber per 10 g carbs', value: per10, unit: 'g', basis: '', marks: [CARB_QUALITY.none, CARB_QUALITY.full], better: 'more', headroom: SCALE_HEADROOM }));
      rows.push(draw.note(`${round1(n.fiber)} g fiber for ${round1(n.carbs)} g carbohydrate per 100 g`));
    } else {
      const per = (n.fiber / kcal) * 100;
      share = clamp(per / VALUE.fiberFull);
      details.push(`Fiber: ${round1(per)} g per 100 kcal`);
      rows.push(draw.scale({ id: 'fiberKcal', label: 'Fiber per 100 kcal', value: per, unit: 'g', basis: '', marks: [VALUE.fiberFull / 2, VALUE.fiberFull], better: 'more', headroom: SCALE_HEADROOM }));
    }
    const enough = floor(n.fiber, VALUE.servingFiber);
    if (enough < share) {
      share = enough;
      say(`A serving holds only ${round1((n.fiber * serving) / 100)} g of fiber, so it earns ${round1(share * W.fiber)} of ${W.fiber} points`);
    }
    got += share * W.fiber;
    of += W.fiber;
  }
  if (num(n.protein) !== null) {
    const per = (n.protein / kcal) * 100;
    let share = clamp(per / VALUE.proteinFull);
    details.push(`Protein: ${round1(per)} g per 100 kcal`);
    rows.push(draw.scale({ id: 'proteinKcal', label: 'Protein per 100 kcal', value: per, unit: 'g', basis: '', marks: [VALUE.proteinFull / 2, VALUE.proteinFull], better: 'more', headroom: SCALE_HEADROOM }));
    const enough = floor(n.protein, VALUE.servingProtein);
    if (enough < share) {
      share = enough;
      say(`A serving holds only ${round1((n.protein * serving) / 100)} g of protein, so it earns ${round1(share * W.protein)} of ${W.protein} points`);
    }
    got += share * W.protein;
    of += W.protein;
  }
  // Oats, rice, pasta and nuts are dense as sold and fine to eat, so calories only count against
  // foods with something added.
  if (nothingAdded(parsed) || healthyFatExempt(product, parsed)) {
    got += W.density;
    say('Calories are not counted against plain foods, nuts, seeds and olive oil');
  } else {
    got += clamp((VALUE.densityHigh - kcal) / (VALUE.densityHigh - VALUE.densityLow)) * W.density;
    details.push(`Calories: ${Math.round(kcal)} per 100 g`);
    rows.push(draw.scale({ id: 'density', label: 'Calories per 100 g', value: kcal, unit: 'kcal', basis: '', marks: [VALUE.densityLow, VALUE.densityHigh], better: 'less', headroom: SCALE_HEADROOM }));
  }
  of += W.density;
  if (grain) say('This is a grain food, so its fiber is judged against its carbohydrate, and counts for more');
  if (num(n.carbs) !== null && !grain) say(`Total carbohydrate: ${round1(n.carbs)} g per 100 g, shown for information and not scored`);
  return { share: got / of, rows, details };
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
  const details = [];
  const rows = [];
  const note = (text) => { details.push(text); rows.push(draw.note(text)); };
  // Where a value sits between the "low" line (full points) and the "high" line (no points).
  const scale = (id, label, value, unit, line) => {
    details.push(`${label}: ${unit === 'mg' ? Math.round(value) : round1(value)} ${unit} ${basis.label}`);
    rows.push(draw.scale({ id, label, value, unit, basis: basis.label, marks: [line.low / div, line.high / div], headroom: SCALE_HEADROOM }));
  };
  // The amount in one serving, for foods eaten as a meal.
  const serving = num(product.servingG);
  const inServing = (key) => (food && serving > PORTION.over && num(product.per100?.[key]) !== null ? (product.per100[key] * serving) / 100 : null);
  let earned = 0;
  let availableMax = 0;
  let estimated = basis.estimated;
  if (!Object.values(v).some((x) => num(x) !== null)) {
    return { available: false, max, points: 0, details: ['No nutrition numbers for this product'] };
  }

  // Sugar: only counts when a sweetener or juice is in the ingredient list.
  let sugars = num(v.sugars);
  const added = num(v.addedSugars);
  // Drink labels often leave sugar out. It cannot exceed the total carbohydrate, so a near-zero total settles it.
  let sugarFromCarbs = false;
  const sugarCeiling = num(v.carbs) ?? (num(v.kcal) !== null ? v.kcal / 4 : null);
  if (sugars === null && added === null && product.kind === 'drink' && sugarCeiling !== null && sugarCeiling <= NUTRIENT_LINES.sugar.low / div) {
    sugars = sugarCeiling;
    sugarFromCarbs = true;
  }
  const hasJuice = parsed.hasText && has(parsed, JUICE);
  const hasSweetener = parsed.hasText && has(parsed, ADDED_SUGAR);
  const sugarLine = NUTRIENT_LINES.sugar;
  let countedSugar = null;
  let sugarLabel = 'Sugar';
  let sugarNote = '';
  let sugarAfter = '';
  if (hasJuice && sugars !== null) countedSugar = sugars;
  else if (added !== null && addedSugarContradicted(added, sugars, parsed, sugarLine.low / div)) {
    // The entry says no added sugar, yet a sweetener is a main ingredient and the food is sugary.
    countedSugar = sugars;
    sugarAfter = 'Added sugar is listed as 0, but a sweetener is a main ingredient, so all the sugar is counted';
  } else if (added !== null) {
    countedSugar = added;
    sugarLabel = 'Added sugar';
  } else if (parsed.hasText && !hasSweetener && !hasJuice) {
    countedSugar = 0;
    sugarNote = sugars ? `${round1(sugars)} g natural sugar, not counted` : 'No added sugar';
  } else if (sugars !== null) {
    countedSugar = sugars;
    if (!parsed.hasText) estimated = true;
  }
  if (countedSugar !== null) {
    let points = slide(countedSugar, sugarLine.low / div, sugarLine.high / div, worth(sugarLine));
    availableMax += worth(sugarLine);
    if (sugarFromCarbs) note(`Sugar: not listed, at most ${round1(sugars)} g ${basis.label} (${num(v.carbs) !== null ? 'the total carbohydrate' : 'from its calories'})`);
    else if (sugarNote) note(sugarNote);
    else scale('sugar', sugarLabel, countedSugar, 'g', sugarLine);
    if (sugarAfter) note(sugarAfter);
    // A drink that tastes sweet without sugar does not earn the points of an unsweetened one.
    const cap = worth(sugarLine) * SWEETENED_DRINK_SUGAR_SHARE;
    if (product.kind === 'drink' && parsed.hasText && has(parsed, NON_SUGAR_SWEETENER) && points > cap) {
      points = cap;
      note('Sweetened without sugar, so it earns half the sugar points at most');
    }
    earned += points;
  } else if (product.kind === 'drink' && parsed.hasText && has(parsed, NON_SUGAR_SWEETENER)) {
    // No sugar number at all, but it is sweetened without sugar: half the sugar points is the most it could earn.
    availableMax += worth(sugarLine);
    earned += worth(sugarLine) * SWEETENED_DRINK_SUGAR_SHARE;
    note('Sugar is not listed. It is sweetened without sugar, so it earns half the sugar points');
  }

  const sodium = num(v.sodiumMg);
  if (sodium !== null) {
    const line = NUTRIENT_LINES.sodium;
    availableMax += worth(line);
    scale('sodium', 'Sodium', sodium, 'mg', line);
    const meal = inServing('sodiumMg');
    if (meal > PORTION.sodiumMg) note(`A serving holds ${Math.round(meal)} mg of sodium. More than ${PORTION.sodiumMg} mg earns no sodium points.`);
    else earned += slide(sodium, line.low / div, line.high / div, worth(line));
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
    availableMax += worth(line);
    const meal = inServing('satFat');
    if (satFatFromTotal) {
      earned += worth(line);
      note(`Saturated fat: not listed, at most ${round1(satFat)} g ${basis.label} (the total fat)`);
    } else if (healthyFatExempt(product, parsed)) {
      earned += worth(line);
      note('Saturated fat not penalized: nuts, seeds and olive oil are exempt');
    } else {
      scale('satFat', 'Saturated fat', satFat, 'g', line);
      if (meal > PORTION.satFat) note(`A serving holds ${round1(meal)} g of saturated fat. More than ${PORTION.satFat} g earns no saturated fat points.`);
      else earned += slide(satFat, line.low / div, line.high / div, worth(line));
    }
  }

  const limitShare = availableMax ? earned / availableMax : null;
  if (limitShare !== null && availableMax < NUTRITION.limit) {
    estimated = true;
    note('Some of these numbers are missing');
  }
  const value = nutritionValue(product, parsed);
  // Without sugar, sodium or saturated fat there is nothing to hold the food to, and value alone would flatter it.
  if (limitShare === null) return { available: false, max, points: 0, details: ['No sugar, sodium or saturated fat numbers for this product'] };

  let points;
  const limitRows = rows.splice(0);
  if (value) {
    points = limitShare * NUTRITION.limit + value.share * NUTRITION.value;
    rows.push(draw.head('To limit', Math.round(limitShare * NUTRITION.limit), NUTRITION.limit), ...limitRows);
    rows.push(draw.head('What it gives', Math.round(value.share * NUTRITION.value), NUTRITION.value), ...value.rows);
    details.push(...value.details);
  } else {
    // No calories listed, so the value side cannot be worked out: the limit side stands for all of it.
    points = limitShare * max;
    estimated = true;
    rows.push(...limitRows, draw.note('Calories are not listed, so what the food gives for them could not be scored'));
  }
  const legend = `Nutrition is ${NUTRITION.limit} points for keeping sugar, sodium and saturated fat low, and ${NUTRITION.value} for what the food gives: fiber and protein for its calories, and not too many calories in each bite.`;
  return { available: true, max, points, details, rows, legend, estimated };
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
  const details = found.length
    ? found.map((a) => `${a.name} (${a.tier === 'A' ? 'documented risk' : 'moderate concern'})`)
    : ['No additives of concern'];
  const rows = found.length
    ? found.map((a) => draw.item({
      tone: a.tier === 'A' ? 'bad' : 'poor', text: a.name,
      tag: a.tier === 'A' ? 'Documented risk' : 'Moderate concern', points: `−${ADDITIVE_PENALTY[a.tier]}`,
    }))
    : [draw.item({ tone: 'excellent', text: 'No additives of concern' })];
  const legend = `Each additive with a documented risk takes off ${ADDITIVE_PENALTY.A} points, and each of moderate concern takes off ${ADDITIVE_PENALTY.B}.`;
  return { available: true, max, points: Math.max(0, max - penalty), details, rows, legend, found };
}

export function optionalPenalties(parsed, penaltySettings = {}) {
  if (!parsed.hasText) return [];
  return OPTIONAL_PENALTIES.filter((p) => penaltySettings[p.id]).flatMap((p) => {
    const hits = names(match(parsed, p.pattern));
    return hits.length ? [{ id: p.id, label: p.label, points: p.points, hits }] : [];
  });
}

/**
 * @returns {{score:number|null, band:object|null, estimated:boolean, parts:object,
 *   optional:object[], cap:object|null, reason?:string}}
 */
export function healthScore(product, parsed, settings = {}) {
  const parts = {
    processing: scoreProcessing(product, parsed),
    nutrition: scoreNutrition(product, parsed),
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
  return { score, band: bandFor(score), estimated, parts, optional, cap };
}
