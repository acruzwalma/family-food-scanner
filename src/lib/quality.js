// Data checks: is this database entry believable? These never change a score.
// They tell the person when to trust the package over the app.
import { DATA_CHECKS, NUTRIENT_LINES } from './rules.js';
import { addedSugarContradicted } from './score.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round = (v) => Math.round(v * 10) / 10;
const hasNumbers = (product) => Object.values(product.per100 || {}).some((v) => num(v) !== null);

/** Problems with the numbers that can be worked out from the numbers themselves. */
function numberIssues(product, parsed) {
  const C = DATA_CHECKS;
  const n = product.per100 || {};
  const issues = [];
  const sugars = num(n.sugars), carbs = num(n.carbs), satFat = num(n.satFat), fat = num(n.fat);
  const protein = num(n.protein), fiber = num(n.fiber), kcal = num(n.kcal), sodiumMg = num(n.sodiumMg);
  const tol = C.gramTolerance;

  const grams = { sugar: sugars, carbohydrate: carbs, 'saturated fat': satFat, fat, protein, fiber };
  const impossible = Object.entries(grams).filter(([, v]) => v !== null && (v > 100 + tol || v < 0)).map(([k]) => k);
  if (impossible.length) {
    issues.push({ id: 'impossible', about: 'numbers', text: `Impossible amount of ${impossible.join(' and ')} (more than 100 g per 100 g)` });
  } else if (sodiumMg !== null && sodiumMg > C.sodiumMaxMg) {
    issues.push({ id: 'impossible', about: 'numbers', text: `Impossible amount of sodium (${Math.round(sodiumMg).toLocaleString('en-US')} mg per 100 g is more than pure salt holds)` });
  } else if (kcal !== null && kcal > C.kcalMax) {
    issues.push({ id: 'impossible', about: 'numbers', text: `Impossible calories (${Math.round(kcal).toLocaleString('en-US')} per 100 g is more than pure fat holds)` });
  } else if (fat !== null && carbs !== null && protein !== null && fat + carbs + protein > C.macroSumMax) {
    issues.push({ id: 'impossible', about: 'numbers', text: `Fat, carbohydrate and protein add up to ${Math.round(fat + carbs + protein)} g per 100 g` });
  }
  if (sugars !== null && carbs !== null && sugars > carbs + tol) {
    issues.push({ id: 'sugar-carbs', about: 'numbers', text: `Sugar (${round(sugars)} g) is higher than total carbohydrate (${round(carbs)} g)` });
  }
  const addedSugars = num(n.addedSugars);
  if (addedSugars !== null && sugars !== null && addedSugars > sugars + tol) {
    issues.push({ id: 'added-sugar', about: 'numbers', text: `Added sugar (${round(addedSugars)} g) is higher than total sugar (${round(sugars)} g)` });
  } else if (addedSugarContradicted(addedSugars, sugars, parsed, NUTRIENT_LINES.sugar.low / (product.kind === 'drink' ? 2 : 1))) {
    issues.push({ id: 'added-sugar', about: 'numbers', text: `Added sugar is listed as 0, but a sweetener is a main ingredient and total sugar is ${round(sugars)} g` });
  }
  if (satFat !== null && fat !== null && satFat > fat + tol) {
    issues.push({ id: 'satfat-fat', about: 'numbers', text: `Saturated fat (${round(satFat)} g) is higher than total fat (${round(fat)} g)` });
  }

  // Calories against 4/4/9 per gram. Only a large gap is reported.
  if (kcal !== null && fat !== null && carbs !== null && protein !== null && !issues.some((i) => i.id === 'impossible')) {
    const supplied = 4 * carbs + 4 * protein + 9 * fat;
    const alcohol = (product.categoriesTags || []).some((c) => C.alcohol.test(c)) || C.alcohol.test(product.name || '');
    if (!alcohol && kcal > supplied * C.kcalHighFactor + C.kcalSlack) {
      // The usual cause: per-serving amounts typed in as per-100 g amounts, next to a correct calorie number.
      const serving = num(product.servingG);
      const perServingFits = serving && serving < 100 && Math.abs((supplied * 100) / serving - kcal) <= kcal * C.servingFit;
      issues.push({
        id: 'calories', about: 'numbers',
        text: perServingFits
          ? 'Sugar, fat and the other amounts look like per-serving numbers entered as per-100 g numbers, so the nutrition part is probably too generous'
          : `Calories (${Math.round(kcal)} per 100 g) are higher than the fat, carbohydrate and protein can supply`,
      });
    } else {
      // Fiber and low-calorie sweeteners supply little, so they are left out of the lower limit.
      const lowCalorieSweetener = parsed.leaves.some((l) => C.lowCalorie.test(l.text));
      const floor = supplied - 4 * (fiber || 0);
      if (!lowCalorieSweetener && floor > C.kcalMinToCheck && kcal < floor * C.kcalLowFactor - C.kcalSlack) {
        issues.push({ id: 'calories', about: 'numbers', text: `Calories (${Math.round(kcal)} per 100 g) are far lower than the fat, carbohydrate and protein suggest` });
      }
    }
  }
  return issues;
}

/** Problems with the ingredient list that can be seen in the list itself. */
function listIssues(product, parsed) {
  if (!parsed.hasText) return [];
  const C = DATA_CHECKS;
  const text = product.ingredientsText || '';
  const issues = [];

  if (C.panelText.test(text)) {
    issues.push({ id: 'panel-text', about: 'ingredients', text: 'The ingredient list contains nutrition-panel text, so it was probably misread from a photo' });
  }

  const letters = text.replace(/[^\p{L}]/gu, '');
  const foreignScript = letters.length > 0 && letters.replace(/\p{Script=Latin}/gu, '').length / letters.length > C.foreignScriptShare;
  const foreignWords = new Set((text.toLowerCase().match(C.foreignWords) || [])).size;
  const taggedForeign = product.quality?.ingredientsLang && product.quality.ingredientsLang !== 'en';
  if (foreignScript || foreignWords >= C.foreignWordsMin || taggedForeign) {
    issues.push({ id: 'language', about: 'ingredients', text: 'The ingredient list is partly or wholly in another language, so ingredients can be missed or counted twice' });
  }

  // A list that stops early. The entry's own numbers and name say more went into the product.
  const everything = `${parsed.leaves.map((l) => l.text).join(' ')} ${parsed.containsStatement || ''}`.toLowerCase();
  const sodium = num(product.per100?.sodiumMg);
  const sodiumLimit = C.sodiumNeedsSourceMg / (product.kind === 'drink' ? 2 : 1);
  if (product.kind !== 'powder' && sodium !== null && sodium >= sodiumLimit && !C.sodiumSource.test(everything)) {
    issues.push({ id: 'list-cut-off', about: 'ingredients', text: `The ingredient list looks cut off: the product has ${Math.round(sodium)} mg sodium per 100 ${product.kind === 'drink' ? 'ml' : 'g'}, but the list has no salt or anything else that contains it` });
  } else {
    const name = product.name || '';
    const missing = C.namedIngredientSkip.test(name) ? [] : C.namedIngredients.filter((n) => n.word.test(name) && !n.evidence.test(everything));
    if (missing.length) {
      issues.push({ id: 'list-cut-off', about: 'ingredients', text: `The ingredient list looks cut off or wrong: the name says ${missing.map((m) => m.label).join(' and ')}, but the list does not mention it` });
    }
  }

  const counts = new Map();
  for (const l of parsed.leaves.filter((x) => !x.parent)) {
    const key = l.text.toLowerCase().replace(/[^a-z ]/g, '').trim();
    if (key && !C.repeatIgnore.test(key)) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const repeated = [...counts.entries()].filter(([, c]) => c > 1).map(([k]) => k);
  if (repeated.length >= C.repeatMin && repeated.length >= counts.size * C.repeatShare) {
    issues.push({ id: 'repeat', about: 'ingredients', text: `The ingredient list repeats itself (${repeated.slice(0, 3).join(', ')}…). It may combine several flavors or be entered twice` });
  }
  return issues;
}

/** What the database says about its own entry. */
function databaseIssues(product, parsed) {
  const q = product.quality;
  if (!q) return [];
  const issues = [];
  const states = q.states || [];
  if (parsed.hasText && states.includes('ingredients-to-be-completed')) {
    issues.push({ id: 'ingredients-incomplete', about: 'ingredients', text: 'The database marks the ingredient list as incomplete' });
  }
  if (hasNumbers(product)) {
    if (states.includes('nutrition-facts-to-be-completed')) {
      issues.push({ id: 'nutrition-incomplete', about: 'numbers', text: 'The database marks the nutrition facts as incomplete' });
    }
    if ((q.errors || []).some((tag) => DATA_CHECKS.impossibleTag.test(tag))) {
      issues.push({ id: 'impossible', about: 'numbers', text: 'The database flags an impossible nutrition number' });
    }
  }
  return issues;
}

/**
 * @returns {{level:'ok'|'check', issues:{id:string, about:'numbers'|'ingredients', text:string}[],
 *   editedAt:number|null, stale:boolean, ingredientsInDoubt:boolean}}
 */
export function dataQuality(product, parsed, now = Date.now()) {
  const seen = new Set();
  const issues = [...numberIssues(product, parsed), ...listIssues(product, parsed), ...databaseIssues(product, parsed)]
    .filter((i) => !seen.has(i.id) && seen.add(i.id));
  const editedAt = num(product.quality?.editedAt);
  const stale = editedAt !== null && now - editedAt > DATA_CHECKS.staleYears * 365.25 * 24 * 3600 * 1000;
  return {
    level: issues.length ? 'check' : 'ok',
    issues,
    editedAt,
    stale,
    // Whether the ingredient list itself is in doubt, which matters for allergy checks.
    ingredientsInDoubt: issues.some((i) => i.about === 'ingredients'),
  };
}
