// The 0-100 health score. Pure functions: product in, score and reasons out.
import { match, has, names } from './ingredients.js';
import * as draw from './rows.js';
import {
  WEIGHTS, NOVA_POINTS, novaFourPoints, NUTRIENT_LINES, FIBER, CARB_QUALITY, SIMPLICITY_STEPS, BANDS,
  POWDER_PREPARED_ML, POWDER_DEFAULT_SERVING_G, SCALE_HEADROOM, ADDED_SUGAR_ZERO, ADDITIVES, ADDITIVE_PENALTY, OPTIONAL_PENALTIES,
  UPF_MARKERS, CARBONATION, ADDED_SUGAR, JUICE, ADDED_SALT, ADDED_FAT, CULINARY, FORTIFICANT,
  HEALTHY_FAT_FIRST, UNHEALTHY_FAT, NUT_BUTTER_NAME,
} from './rules.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round1 = (v) => Math.round(v * 10) / 10;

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

const NOVA_WORDS = { 1: 'Unprocessed', 2: 'Cooking ingredient', 3: 'Processed', 4: 'Ultra-processed' };

function scoreProcessing(product, parsed) {
  const max = WEIGHTS.processing;
  const markers = parsed.hasText ? upfMarkers(parsed) : [];
  let nova = product.novaGroup;
  let estimated = false;
  const details = [];
  const rows = [];

  if (!nova) {
    if (!parsed.hasText) return { available: false, max, points: 0, details: ['No processing data for this product'] };
    estimated = true;
    const counted = countedIngredients(parsed);
    if (markers.length) nova = 4;
    else if (counted.length <= 1) nova = counted[0] && CULINARY.test(counted[0]) ? 2 : 1;
    else nova = has(parsed, ADDED_SALT) || has(parsed, ADDED_SUGAR) || has(parsed, ADDED_FAT) ? 3 : 1;
  }

  let points;
  if (nova === 4) {
    if (parsed.hasText) points = novaFourPoints(markers.length);
    else {
      points = novaFourPoints(Math.max(2, (product.additivesTags || []).length));
      estimated = true;
    }
    details.push('Ultra-processed (NOVA group 4)');
    if (markers.length) details.push(`Industrial ingredients: ${markers.slice(0, 6).join(', ')}${markers.length > 6 ? '…' : ''}`);
    if (parsed.hasText) {
      // Within group 4, fewer industrial ingredients earn a few points back.
      const counts = [1, 3, Infinity];
      rows.push(draw.steps({
        id: 'markers', label: 'Industrial ingredients', value: String(markers.length),
        word: `${points} of ${max} points`, labels: ['0 to 1', '2 to 3', '4 or more'],
        tones: ['poor', 'bad', 'bad'], active: counts.findIndex((c) => markers.length <= c),
      }));
      if (markers.length) rows.push(draw.note(`${markers.slice(0, 8).join(', ')}${markers.length > 8 ? '…' : ''}`));
    }
  } else {
    points = NOVA_POINTS[nova];
    details.push({
      1: 'Unprocessed or minimally processed (NOVA group 1)',
      2: 'Cooking ingredient (NOVA group 2)',
      3: 'Processed (NOVA group 3)',
    }[nova]);
  }
  rows.unshift(draw.steps({
    id: 'nova', label: 'NOVA group', value: String(nova), word: NOVA_WORDS[nova],
    labels: ['1', '2', '3', '4'], tones: ['excellent', 'good', 'poor', 'bad'], active: nova - 1,
  }));
  if (estimated) {
    details.push('Processing level estimated from the ingredient list');
    rows.push(draw.note('Processing level estimated from the ingredient list'));
  }
  const legend = `Group 1 earns ${NOVA_POINTS[1]} points, group 2 earns ${NOVA_POINTS[2]}, group 3 earns ${NOVA_POINTS[3]}, and group 4 earns ${novaFourPoints(99)} to ${novaFourPoints(0)}.`;
  return { available: true, max, points, details, rows, legend, estimated, nova, markers };
}

const SIMPLICITY_WORDS = ['Very short', 'Short', 'Medium', 'Long', 'Very long'];

function scoreSimplicity(product, parsed) {
  const max = WEIGHTS.simplicity;
  let count;
  let estimated = false;
  if (parsed.hasText) count = countedIngredients(parsed).length;
  else if (num(product.ingredientsCount)) {
    count = product.ingredientsCount;
    estimated = true;
  } else return { available: false, max, points: 0, details: ['No ingredient list for this product'] };
  count = Math.max(1, count);
  const points = SIMPLICITY_STEPS.find((s) => count <= s.max).points;
  const skipped = names(parsed.leaves.filter((l) => !l.wrapper && FORTIFICANT.test(l.text))).length;
  const details = [`${count} ingredient${count === 1 ? '' : 's'}`];
  const active = SIMPLICITY_STEPS.findIndex((s) => count <= s.max);
  const rows = [draw.steps({
    id: 'count', label: 'Ingredients', value: String(count), word: SIMPLICITY_WORDS[active],
    labels: SIMPLICITY_STEPS.map((s, i) => (s.max === Infinity ? `${SIMPLICITY_STEPS[i - 1].max + 1}+` : `${i ? SIMPLICITY_STEPS[i - 1].max + 1 : 1}–${s.max}`)),
    tones: SIMPLICITY_STEPS.map((s) => draw.toneFor(s.points, max)), active,
  })];
  if (skipped > 0) {
    const text = `${skipped} added vitamin${skipped === 1 ? '' : 's'} or mineral${skipped === 1 ? '' : 's'} not counted`;
    details.push(text);
    rows.push(draw.note(text));
  }
  if (estimated) rows.push(draw.note('Counted by the database, because there is no ingredient list here'));
  const legend = `Points by number of ingredients: ${SIMPLICITY_STEPS.map((s) => s.points).join(', ')}.`;
  return { available: true, max, points, details, rows, legend, estimated, count };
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

function scoreNutrition(product, parsed) {
  const max = WEIGHTS.nutrition;
  const basis = scoringBasis(product);
  const v = basis.values;
  const div = basis.drink ? 2 : 1;
  const details = [];
  // The same facts as `details`, shaped for drawing: a scale per nutrient, or a plain note.
  const rows = [];
  const note = (text) => { details.push(text); rows.push(draw.note(text)); };
  // Where a value sits between the "low" line (full points) and the "high" line (no points).
  const scale = (id, label, value, unit, line) => {
    details.push(`${label}: ${unit === 'mg' ? Math.round(value) : round1(value)} ${unit} ${basis.label}`);
    rows.push(draw.scale({ id, label, value, unit, basis: basis.label, marks: [line.low / div, line.high / div], headroom: SCALE_HEADROOM }));
  };
  let earned = 0;
  let availableMax = 0;
  let estimated = basis.estimated;
  if (!Object.values(v).some((x) => num(x) !== null)) {
    return { available: false, max, points: 0, details: ['No nutrition numbers for this product'] };
  }

  // Sugar: only counts when a sweetener or juice is in the ingredient list.
  const sugars = num(v.sugars);
  const added = num(v.addedSugars);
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
    earned += slide(countedSugar, sugarLine.low / div, sugarLine.high / div, sugarLine.points);
    availableMax += sugarLine.points;
    if (sugarNote) note(sugarNote);
    else scale('sugar', sugarLabel, countedSugar, 'g', sugarLine);
    if (sugarAfter) note(sugarAfter);
  }

  const sodium = num(v.sodiumMg);
  if (sodium !== null) {
    const line = NUTRIENT_LINES.sodium;
    earned += slide(sodium, line.low / div, line.high / div, line.points);
    availableMax += line.points;
    scale('sodium', 'Sodium', sodium, 'mg', line);
  }

  // Drink labels often leave out saturated fat and fiber. Two fill-ins keep such drinks from being
  // scored on sugar and sodium alone: saturated fat cannot exceed total fat, so a near-zero total
  // settles it, and a drink that lists no fiber is taken to have none.
  const isDrink = product.kind === 'drink';
  let satFat = num(v.satFat);
  let satFatFromTotal = false;
  if (satFat === null && isDrink && num(v.fat) !== null && v.fat <= NUTRIENT_LINES.satFat.low / div) {
    satFat = v.fat;
    satFatFromTotal = true;
  }
  if (satFat !== null) {
    const line = NUTRIENT_LINES.satFat;
    availableMax += line.points;
    if (satFatFromTotal) {
      earned += line.points;
      note(`Saturated fat: not listed, at most ${round1(satFat)} g ${basis.label} (the total fat)`);
    } else if (healthyFatExempt(product, parsed)) {
      earned += line.points;
      note('Saturated fat not penalized: nuts, seeds and olive oil are exempt');
    } else {
      earned += slide(satFat, line.low / div, line.high / div, line.points);
      scale('satFat', 'Saturated fat', satFat, 'g', line);
    }
  }

  const fiber = num(v.fiber);
  const carbs = num(v.carbs);
  let judgedAgainstCarbs = false;
  if (fiber !== null && carbRich(product, parsed, v)) {
    judgedAgainstCarbs = true;
    const per10 = (fiber / carbs) * 10;
    const share = Math.max(0, Math.min(1, (per10 - CARB_QUALITY.none) / (CARB_QUALITY.full - CARB_QUALITY.none)));
    earned += share * FIBER.points;
    availableMax += FIBER.points;
    details.push(`Fiber: ${round1(per10)} g per 10 g of carbohydrate (${round1(fiber)} g fiber, ${round1(carbs)} g carbohydrate ${basis.label})`);
    rows.push(draw.scale({ id: 'carbQuality', label: 'Fiber per 10 g carbs', value: per10, unit: 'g', basis: '', marks: [CARB_QUALITY.none, CARB_QUALITY.full], better: 'more', headroom: SCALE_HEADROOM }));
    rows.push(draw.note(`${round1(fiber)} g fiber for ${round1(carbs)} g carbohydrate ${basis.label}`));
  } else if (fiber !== null) {
    earned += Math.min(1, fiber / FIBER.full) * FIBER.points;
    availableMax += FIBER.points;
    details.push(`Fiber: ${round1(fiber)} g ${basis.label}`);
    rows.push(draw.scale({ id: 'fiber', label: 'Fiber', value: fiber, unit: 'g', basis: basis.label, marks: [FIBER.some, FIBER.full], better: 'more', headroom: SCALE_HEADROOM }));
  } else if (isDrink) {
    availableMax += FIBER.points;
    note('Fiber: not listed, counted as none');
  }
  // Shown so the number is not hidden, but never scored: it says nothing about quality by itself.
  if (carbs !== null && !judgedAgainstCarbs) note(`Total carbohydrate: ${round1(carbs)} g ${basis.label}, shown for information and not scored`);

  if (availableMax === 0) return { available: false, max, points: 0, details: ['No nutrition numbers for this product'] };
  if (availableMax < max) {
    estimated = true;
    note('Some nutrition numbers are missing');
  }
  const legend = judgedAgainstCarbs
    ? 'Low earns full points and high earns none. For fiber it is the other way round. This is a grain food, so its fiber is judged against its carbohydrate: 1 g of fiber for every 10 g of carbohydrate, as in whole wheat, earns full points. The amount of carbohydrate itself is not scored.'
    : 'Low earns full points and high earns none. For fiber it is the other way round: more is better.';
  return { available: true, max, points: (earned / availableMax) * max, details, rows, legend, estimated };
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
    simplicity: scoreSimplicity(product, parsed),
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
  const estimated = product.source === 'label' || available.length < 4 || available.some((p) => p.estimated);
  return { score, band: bandFor(score), estimated, parts, optional, cap };
}
