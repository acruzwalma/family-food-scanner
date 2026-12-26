import { describe, it, expect } from 'vitest';
import * as fx from './fixtures.js';
import { analyze } from '../src/lib/analyze.js';
import { DEFAULT_SETTINGS } from '../src/lib/storage.js';
import { codeKey, sameCode, findByCode } from '../src/lib/barcode.js';
import { mergeReadings } from '../src/lib/label-merge.js';
import { timedFetch } from '../src/lib/net.js';
import { mendWords, nearest, assessReading, withMarkers, listLines, settleList, UNREADABLE, isKnown } from '../src/lib/label-words.js';
import { flattenGrey } from '../src/lib/picture.js';
import { keptSize } from '../src/lib/photos.js';
import { parseIngredients } from '../src/lib/ingredients.js';
import { slide, countedIngredients } from '../src/lib/score.js';
import { normalizeUsda } from '../src/lib/usda.js';
import { detectKind, searchCategory, searchProducts } from '../src/lib/off.js';
import { CATEGORIES, belongsIn, similarTo } from '../src/lib/categories.js';
import { rankRows, productKey, looseKey } from '../src/lib/ranking.js';
import { photoSizes } from '../src/lib/images.js';
import { extractIngredients, findHeading, appendCopied } from '../src/lib/label-text.js';
import { exportCorrections, exportFileName, correctionsText, readCorrectionsFile, mergeCorrections, cleanCorrection } from '../src/lib/corrections.js';
import { readFileSync } from 'node:fs';
import { combine } from '../src/lib/sources.js';
import { jifNatural, jifCreamy } from './usda-fixtures.js';

const none = { allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] } };
const health = (p, settings = none) => analyze(p, settings).health;

describe('ingredient parsing', () => {
  it('splits a nested list and keeps group names searchable', () => {
    const parsed = parseIngredients('Enriched flour (wheat flour, niacin, reduced iron), sugar, salt.');
    expect(parsed.leaves.map((l) => l.text)).toEqual(['enriched flour', 'wheat flour', 'niacin', 'reduced iron', 'sugar', 'salt']);
    expect(parsed.leaves[0].wrapper).toBe(true);
    expect(countedIngredients(parsed)).toEqual(['wheat flour', 'sugar', 'salt']);
  });
  it('treats "contains 2% or less of" as more ingredients, not an allergen statement', () => {
    const parsed = parseIngredients('Peanuts, sugar, contains 2% or less of: salt, molasses. Contains: peanuts. May contain tree nuts.');
    expect(countedIngredients(parsed)).toEqual(['peanuts', 'sugar', 'salt', 'molasses']);
    expect(parsed.containsStatement).toContain('peanuts');
    expect(parsed.mayContainStatement).toContain('tree nuts');
  });
  it('survives an unclosed bracket', () => {
    const parsed = parseIngredients('Flour (wheat, niacin, sugar, salt');
    expect(parsed.leaves.length).toBe(4);
  });
  it('handles empty text', () => {
    expect(parseIngredients('').hasText).toBe(false);
    expect(parseIngredients(null).hasText).toBe(false);
  });
});

describe('a statement that runs on from the list with no full stop', () => {
  // A wrapper as it is printed, and as it comes out when copied off a photo: the full stops go first.
  const list = 'TAPIOCA BLEND (TAPIOCA SYRUP AND CASSAVA ROOT FLOUR), PROTEIN BLEND (BROWN RICE PROTEIN, ORGANIC PEA PROTEIN), ALMONDS, ORGANIC CANE SUGAR, PALM OIL*, COCOA POWDER, NATURAL FLAVORS, SEA SALT, ORGANIC COCONUT, SUNFLOWER LECITHIN';
  const factory = 'MANUFACTURED IN A FACILITY THAT ALSO PROCESSES PEANUTS, MILK, SOY, EGG, WHEAT, SESAME AND OTHER TREE NUTS';
  const printed = `${list}. *SUSTAINABLY SOURCED PALM OIL. CONTAINS: TREE NUTS (ALMONDS). ${factory}.`;
  const copied = `${list}\n*SUSTAINABLY SOURCED PALM OIL\nCONTAINS: TREE NUTS (ALMONDS)\n${factory}`;
  const names = (t) => parseIngredients(t).leaves.filter((l) => !l.wrapper).map((l) => l.text);

  it('reads the same list with or without its full stops', () => {
    expect(names(copied)).toEqual(names(printed));
    expect(names(copied)).toHaveLength(11);
    expect(names(copied)[0]).toMatch(/^tapioca blend/);
    expect(names(copied).at(-1)).toBe('sunflower lecithin');
  });
  it('keeps the two statements apart from the list and from each other', () => {
    const p = parseIngredients(copied);
    expect(p.containsStatement).toBe('contains: tree nuts (almonds)');
    expect(p.mayContainStatement).toMatch(/^manufactured in a facility.*other tree nuts$/);
  });
  it('scores it, where before the whole list read as a "may contain" notice', () => {
    const product = { code: 'x', name: 'Bar', ingredientsText: copied, per100: {}, perServing: {}, categoriesTags: [], additivesTags: [], allergensTags: [], tracesTags: [], labelsTags: [], source: 'label' };
    const a = analyze(product, { ...DEFAULT_SETTINGS, allergies: { ...DEFAULT_SETTINGS.allergies, treeNut: 'strict', peanut: 'strict' } });
    expect(a.health.score).not.toBeNull();
    expect(a.allergens.find((x) => x.id === 'treeNut').status).toBe('contains');
    expect(a.allergens.find((x) => x.id === 'peanut').status).toBe('traces');
  });
  it('a footnote is not an ingredient', () => {
    expect(names(printed)).not.toContain('sustainably sourced palm oil');
    expect(names('Oats*, sugar*, salt. *Organic')).toEqual(['oats', 'sugar', 'salt']);
    // A mark after a comma only flags that ingredient.
    expect(names('oats, *almonds, salt')).toEqual(['oats', 'almonds', 'salt']);
  });
  it('"may contain" after a comma ends the list', () => {
    const p = parseIngredients('wheat flour, sugar, salt, may contain traces of nuts');
    expect(p.leaves.map((l) => l.text)).toEqual(['wheat flour', 'sugar', 'salt']);
    expect(p.mayContainStatement).toBe('may contain traces of nuts');
  });
  it('"contains" with no colon is a statement only before an allergen', () => {
    expect(parseIngredients('Oats, sugar, salt contains wheat ingredients may contain soy')).toMatchObject({ containsStatement: 'contains wheat ingredients', mayContainStatement: 'may contain soy' });
    expect(names('Enriched flour, salt, contains two percent or less of: enzymes, yeast')).toContain('yeast');
    expect(names('Milk, cream, contains live and active cultures, s.thermophilus')).toContain('s.thermophilus');
  });
  it('leaves a statement inside brackets, or one that is whole already, alone', () => {
    expect(names('Sugar, natural flavor (contains milk), salt')).toEqual(['sugar', 'natural flavor (contains milk)', 'salt']);
    expect(parseIngredients('Allergen information: contains wheat, soy').containsStatement).toBe('allergen information: contains wheat, soy');
    expect(parseIngredients('CAUTION: may contain pit fragments').leaves).toEqual([]);
    expect(parseIngredients('Made in a facility that also contains peanuts').containsStatement).toBe('');
  });
});

describe('health score', () => {
  it('slides between the low and high lines', () => {
    expect(slide(5, 5, 22.5, 12)).toBe(12);
    expect(slide(22.5, 5, 22.5, 12)).toBe(0);
    expect(slide(13.75, 5, 22.5, 12)).toBeCloseTo(6);
  });
  it('gives plain oats a near-perfect score', () => {
    const h = health(fx.oats);
    expect(h.score).toBeGreaterThanOrEqual(95);
    expect(h.band.id).toBe('excellent');
    expect(h.estimated).toBe(false);
  });
  it('separates natural from conventional peanut butter', () => {
    expect(health(fx.naturalPB).score).toBe(88);
    expect(health(fx.conventionalPB).score).toBe(53);
    expect(health(fx.naturalPB).band.id).toBe('excellent');
  });
  it('exempts nuts from the saturated fat penalty but not when hydrogenated oil is added', () => {
    expect(health(fx.naturalPB).parts.nutrition.details.join(' ')).toMatch(/Saturated fat: Not counted: nuts, seeds and olive oil are exempt/);
    expect(health(fx.conventionalPB).parts.nutrition.details.join(' ')).not.toMatch(/Not counted/);
  });
  it('does not count natural sugar when no sweetener is listed', () => {
    expect(health(fx.naturalPB).parts.nutrition.details[0]).toMatch(/^Sugar: None added: its [\d.]+ g is natural and not counted$/);
  });
  it('keeps diet soda out of the Good band', () => {
    const h = health(fx.dietSoda);
    expect(h.parts.processing.points).toBe(0);
    expect(h.band.id).toBe('poor');
  });
  it('does not treat plain sparkling water as ultra-processed', () => {
    const h = health({ ...fx.dietSoda, novaGroup: null, ingredientsText: 'Carbonated water.' });
    expect(h.parts.processing.whole).toBe(true);
    expect(h.parts.processing.points).toBe(40);
  });
  it('does not count added vitamins as ingredients', () => {
    const h = health(fx.frostedCereal);
    expect(h.parts.processing.count).toBe(5);
  });
  it('penalizes nitrites and BHT by tier', () => {
    expect(health(fx.bacon).parts.additives.points).toBe(7);
    expect(health(fx.frostedCereal).parts.additives.points).toBe(12);
  });
  it('caps anything with partially hydrogenated oil at 30', () => {
    const h = health({ ...fx.oats, ingredientsText: 'Oats, partially hydrogenated soybean oil.', novaGroup: 3 });
    expect(h.score).toBe(30);
    expect(h.cap).not.toBeNull();
  });
  it('applies optional penalties only when switched on', () => {
    const off = health(fx.dietSoda).score;
    const on = health(fx.dietSoda, { ...none, penalties: { sweeteners: true, naturalFlavors: true } });
    expect(on.score).toBe(off - 7);
    expect(on.optional.map((o) => o.id)).toEqual(['sweeteners', 'naturalFlavors']);
  });
  it('does not count stevia as an artificial sweetener', () => {
    const on = health(fx.peaOnly, { ...none, penalties: { sweeteners: true } });
    expect(on.optional).toEqual([]);
  });
  it('scores powders as mixed, not per 100 g of dry powder', () => {
    const h = health(fx.wheyIsolate);
    expect(h.parts.nutrition.details.join(' ')).toMatch(/as mixed/);
  });
  it('refuses to score a product with no data', () => {
    const h = health(fx.noData);
    expect(h.score).toBeNull();
  });
  it('marks a score as estimated when nutrition numbers are missing', () => {
    const h = health({ ...fx.naturalPB, per100: {} });
    expect(h.score).not.toBeNull();
    expect(h.estimated).toBe(true);
    expect(h.parts.nutrition.available).toBe(false);
  });
});

describe('allergens', () => {
  const strict = { ...none, allergies: { gluten: 'strict', peanut: 'strict' } };
  const relaxed = { ...none, allergies: { gluten: 'relaxed', peanut: 'relaxed' } };
  const find = (p, s, id) => analyze(p, s).allergens.find((a) => a.id === id);

  it('checks nothing when allergies are off', () => {
    expect(analyze(fx.crackers, none).allergens).toEqual([]);
  });
  it('flags wheat flour, including plain enriched flour', () => {
    expect(find(fx.crackers, strict, 'gluten').status).toBe('contains');
    const plain = { ...fx.crackers, ingredientsText: 'Enriched flour, water, yeast, salt.' };
    expect(find(plain, strict, 'gluten').status).toBe('contains');
  });
  it('does not flag rice flour, buckwheat or maltodextrin as gluten', () => {
    const p = { ...fx.oats, ingredientsText: 'Rice flour, buckwheat, maltodextrin, salt.' };
    expect(find(p, strict, 'gluten').status).toBe('none');
  });
  it('flags malt as gluten', () => {
    expect(find(fx.frostedCereal, strict, 'gluten').status).toBe('contains');
  });
  it('treats "may contain peanuts" as a warning in strict mode and a note in relaxed mode', () => {
    expect(find(fx.crackers, strict, 'peanut')).toMatchObject({ status: 'traces', severity: 'warn' });
    expect(find(fx.crackers, relaxed, 'peanut')).toMatchObject({ status: 'traces', severity: 'note' });
  });
  it('always treats a listed allergen as danger', () => {
    expect(find(fx.naturalPB, relaxed, 'peanut').severity).toBe('danger');
  });
  it('warns about oats unless they are labeled gluten-free', () => {
    expect(find(fx.oats, strict, 'gluten').status).toBe('traces');
    expect(find({ ...fx.oats, labelsTags: ['no-gluten'] }, strict, 'gluten').status).toBe('none');
    expect(find({ ...fx.oats, ingredientsText: 'Gluten free oats.' }, strict, 'gluten').status).toBe('none');
  });
  it('uses the database allergen tags when there is no ingredient text', () => {
    const p = { ...fx.noData, allergensTags: ['peanuts'], tracesTags: ['gluten'] };
    expect(find(p, strict, 'peanut').status).toBe('contains');
    expect(find(p, strict, 'gluten').status).toBe('traces');
  });
  it('says unknown, never safe, when there is no data', () => {
    const a = find(fx.noData, strict, 'gluten');
    expect(a).toMatchObject({ status: 'unknown', severity: 'warn' });
    expect(a.message).toMatch(/check the label/);
  });
  it('is not fooled by "peanut-free" wording', () => {
    const p = { ...fx.oats, ingredientsText: 'Oats, sugar. Made in a peanut-free facility.' };
    expect(find(p, strict, 'peanut').status).toBe('none');
  });
});

describe('gut comfort', () => {
  const on = (triggers = []) => ({ ...none, gut: { enabled: true, triggers } });
  it('is off unless the add-on is enabled', () => {
    expect(analyze(fx.granolaBar, none).gut).toBeNull();
  });
  it('rates a bar with several FODMAP triggers as High', () => {
    const g = analyze(fx.granolaBar, on()).gut;
    expect(g.level).toBe('high');
    expect(g.found.map((f) => f.id)).toEqual(expect.arrayContaining(['polyols', 'fibers', 'fructose', 'fructans', 'lactose']));
  });
  it('rates plain oats as Low', () => {
    expect(analyze(fx.oats, on()).gut.level).toBe('low');
  });
  it('does not mistake soybean oil for a legume', () => {
    expect(analyze(fx.conventionalPB, on()).gut.level).toBe('low');
  });
  it('highlights only the triggers the person selected', () => {
    const g = analyze(fx.dietSoda, on(['caffeine', 'carbonation'])).gut;
    expect(g.highlighted.map((f) => f.id)).toEqual(['caffeine', 'carbonation']);
    expect(analyze(fx.dietSoda, on()).gut.highlighted).toEqual([]);
  });
  it('does not flag whey protein isolate for lactose', () => {
    expect(analyze(fx.wheyIsolate, on()).gut.level).toBe('low');
    expect(analyze(fx.flavoredWhey, on()).gut.found.map((f) => f.id)).toContain('lactose');
  });
  it('reports Unknown without an ingredient list', () => {
    expect(analyze(fx.noData, on()).gut.level).toBe('unknown');
  });
});

describe('protein rating', () => {
  const rate = (p, settings = none, override) => analyze(p, settings, override);
  it('appears only on protein products', () => {
    expect(rate(fx.oats).protein).toBeNull();
    expect(rate(fx.wheyIsolate).protein).not.toBeNull();
    expect(rate(fx.rtdShake).isProtein).toBe(true);
  });
  it('can be switched on or off by hand', () => {
    expect(rate(fx.oats, none, true).isProtein).toBe(true);
    expect(rate(fx.wheyIsolate, none, false).protein).toBeNull();
  });
  it('detects a protein product without a category tag', () => {
    const p = { ...fx.wheyIsolate, categoriesTags: [] };
    expect(rate(p).isProtein).toBe(true);
  });
  it('recognizes a protein powder by its name alone', () => {
    const hemp = { ...fx.oats, name: 'Hemp Protein Powder', ingredientsText: 'Organic hemp protein powder.' };
    expect(rate(hemp).isProtein).toBe(true);
  });
  it('rates protein bars and snacks, by name or category, but not ordinary bars', () => {
    expect(rate({ ...fx.granolaBar, name: 'Protein Chewy Bar' }).isProtein).toBe(true);
    expect(rate({ ...fx.granolaBar, name: 'Protein Chips' }).isProtein).toBe(true);
    expect(rate({ ...fx.granolaBar, name: 'Nut Bar', categoriesTags: ['en:protein-bars'] }).isProtein).toBe(true);
    expect(rate(fx.granolaBar).isProtein).toBe(false);
    expect(rate({ ...fx.granolaBar, name: 'Protein Chewy Bar' }, none, false).isProtein).toBe(false);
  });
  it('gives no protein rating when the protein amount is unknown', () => {
    const r = rate({ ...fx.granolaBar, name: 'Protein Bar', per100: {}, perServing: {} }).protein;
    expect(r.score).toBeNull();
    expect(r.reason).toMatch(/nutrition facts/);
  });
  it('holds a protein bar to the same dose and density lines as a powder', () => {
    const bar = {
      ...fx.granolaBar, name: 'Protein Bar', servingG: 60,
      ingredientsText: 'Milk protein isolate, almonds, soluble corn fiber, erythritol, natural flavors, sea salt, sucralose.',
      per100: { sugars: 2, sodiumMg: 400, satFat: 4, fiber: 20, protein: 35, kcal: 320, fat: 12 },
    };
    const r = rate(bar).protein;
    expect(r.parts.quality.points).toBe(35);
    expect(r.parts.dose.points).toBe(20); // 21 g per bar
    expect(r.parts.density.points).toBeLessThan(8); // 44% of calories
    expect(r.facts.proteinPerServing).toBeCloseTo(21);
  });
  it('ranks whey above a plant blend above a single plant protein', () => {
    const whey = rate(fx.flavoredWhey).protein.score;
    const blend = rate(fx.peaRice).protein.score;
    const pea = rate(fx.peaOnly).protein.score;
    expect(whey).toBeGreaterThan(blend);
    expect(blend).toBeGreaterThan(pea);
    expect(rate(fx.peaRice).protein.parts.quality.tier).toBe(2);
    expect(rate(fx.peaOnly).protein.parts.quality.tier).toBe(3);
  });
  it('caps collagen at 40', () => {
    const p = rate(fx.collagen).protein;
    expect(p.score).toBe(40);
    expect(p.cap).not.toBeNull();
    expect(p.facts.leucineMg).toBeNull();
  });
  it('estimates leucine from the protein source', () => {
    expect(rate(fx.wheyIsolate).protein.facts.leucineMg).toBe(2750); // 25 g x 11.0%
  });
  it('deducts quality points for free amino acids', () => {
    const padded = { ...fx.wheyIsolate, ingredientsText: 'Whey protein isolate, glycine, taurine.' };
    expect(rate(padded).protein.parts.quality.points).toBe(30);
  });
  it('rewards a clean formula', () => {
    expect(rate(fx.wheyIsolate).protein.parts.clean.points).toBeGreaterThan(rate(fx.rtdShake).protein.parts.clean.points);
  });
  it('gives low density points to a mass gainer', () => {
    const gainer = { ...fx.flavoredWhey, ingredientsText: 'Maltodextrin, whey protein concentrate, sugar, natural flavors.', perServing: { protein: 50, kcal: 1250, sugars: 20, sodiumMg: 400, satFat: 3, fiber: 2 } };
    const p = rate(gainer).protein;
    expect(p.parts.density.points).toBe(0);
    expect(p.parts.sugar.points).toBe(0);
  });
});

describe('real-world label text', () => {
  it('splits "made from X and Y" into two ingredients', () => {
    const parsed = parseIngredients('MADE FROM ROASTED PEANUTS AND SUGAR, CONTAINS 2% OR LESS OF: MOLASSES, FULLY HYDROGENATED VEGETABLE OILS (RAPESEED AND SOYBEAN), MONO AND DIGLYCERIDES, SALT.');
    expect(countedIngredients(parsed)).toEqual([
      'roasted peanuts', 'sugar', 'molasses', 'fully hydrogenated vegetable oils (rapeseed and soybean)', 'mono and diglycerides', 'salt',
    ]);
  });
});

describe('data checks', () => {
  const check = (p) => analyze(p, { allergies: {}, penalties: {}, gut: {} }).quality;
  const base = { ...fx.granolaBar, per100: { sugars: 25, sodiumMg: 250, satFat: 4, fiber: 12, protein: 8, kcal: 420, fat: 15, carbs: 60 } };
  const ids = (p) => check(p).issues.map((i) => i.id);

  it('passes an ordinary entry', () => {
    expect(check(base).level).toBe('ok');
    expect(check(fx.oats).level).toBe('ok');
  });
  it('flags sugar above carbohydrate and saturated fat above fat', () => {
    expect(ids({ ...base, per100: { ...base.per100, sugars: 70 } })).toContain('sugar-carbs');
    expect(ids({ ...base, per100: { ...base.per100, satFat: 20 } })).toContain('satfat-fat');
  });
  it('flags impossible amounts', () => {
    expect(ids({ ...base, per100: { ...base.per100, protein: 250 } })).toContain('impossible');
    expect(ids({ ...base, per100: { ...base.per100, fat: 50, carbs: 60 } })).toContain('impossible');
  });
  it('flags calories that cannot match the other numbers, but allows for fiber and sugar alcohols', () => {
    expect(ids({ ...base, per100: { ...base.per100, kcal: 900 } })).toContain('calories');
    expect(ids({ ...base, ingredientsText: 'Oats, honey, almonds.', per100: { ...base.per100, kcal: 40 } })).toContain('calories');
    // A high-fiber, sugar-alcohol bar: 4/4/9 gives 415 kcal, the label says 320.
    expect(ids({ ...base, per100: { sugars: 2, satFat: 4, fiber: 25, protein: 35, kcal: 320, fat: 15, carbs: 35 } })).not.toContain('calories');
    // Water and diet soda have nothing to compare.
    expect(check(fx.dietSoda || fx.oats).level).toBe('ok');
  });
  it('flags an ingredient list that repeats itself', () => {
    const twice = { ...base, ingredientsText: 'Dates, Egg Whites, Cashews, Almonds, Chocolate, Cocoa, Natural Flavors, Sea Salt, Dates, Egg Whites, Almonds, Cashews, Blueberries, Natural Flavors.' };
    expect(ids(twice)).toContain('repeat');
    expect(check(twice).ingredientsInDoubt).toBe(true);
    // Sugar and salt turning up twice is normal.
    expect(ids({ ...base, ingredientsText: 'Oats, sugar, salt, chocolate (sugar, cocoa), caramel (sugar, salt), almonds.' })).not.toContain('repeat');
  });
  it('names per-serving numbers entered as per-100 g numbers', () => {
    // A real entry: one 28 g slice of bread typed in as "per 100 g", next to a correct 250 kcal.
    const bread = { ...base, servingG: 28, per100: { sugars: 2, sodiumMg: 95, satFat: 0, fiber: 2, protein: 3, kcal: 250, fat: 1.5, carbs: 14 } };
    expect(check(bread).issues.find((i) => i.id === 'calories').text).toMatch(/per-serving/);
  });
  it('leaves alcohol and low-calorie sweeteners out of the calorie check', () => {
    const beer = { ...base, name: 'Lager', categoriesTags: ['alcoholic-beverages', 'beers'], ingredientsText: 'Water, barley malt, hops.', per100: { sugars: 0, protein: 0.4, kcal: 43, fat: 0, carbs: 3.5 } };
    expect(ids(beer)).not.toContain('calories');
    const sweetener = { ...base, ingredientsText: 'Erythritol, monk fruit extract.', per100: { sugars: 0, protein: 0, kcal: 0, fat: 0, carbs: 100 } };
    expect(ids(sweetener)).not.toContain('calories');
  });
  it('flags an ingredient list misread from a photo or in another language', () => {
    expect(ids({ ...base, ingredientsText: '% DV* Amount/Serving Total Fat 16g 20% Total Carb 8g Sat Fat 3.5g Fiber 3g' })).toContain('panel-text');
    expect(ids({ ...base, ingredientsText: 'Avoine complète, blé complet, sucre, raisins secs, huile végétale, lait écrémé en poudre.' })).toContain('language');
    expect(ids({ ...base, ingredientsText: 'Oats, sugar, salt. Ingredientes: avena integral, azúcar, sal.' })).toContain('language');
    expect(ids({ ...base, ingredientsText: 'Πρωτεΐνη 30% (πρωτεΐνη ΣΙΤΟΥ), σοκολάτα.' })).toContain('language');
  });
  it('uses what the database says about its own entry', () => {
    const q = { states: ['ingredients-to-be-completed'], errors: ['nutrition-packaging-as-sold-100g-value-over-105-sugars'], ingredientsLang: 'fr', editedAt: Date.UTC(2020, 0, 1) };
    const r = check({ ...base, quality: q });
    expect(r.issues.map((i) => i.id)).toEqual(expect.arrayContaining(['ingredients-incomplete', 'language', 'impossible']));
    expect(r.stale).toBe(true);
    // Tags about things the scores do not use are ignored.
    const fine = check({ ...base, quality: { states: ['ingredients-completed'], errors: ['nutrition-packaging-as-sold-100g-value-over-105-calcium', 'nutrition-packaging-as-sold-100g-salt-does-not-match-sodium'], ingredientsLang: 'en', editedAt: Date.now() } });
    expect(fine.level).toBe('ok');
    expect(fine.stale).toBe(false);
  });
  it('never withholds or changes a score: a flagged product is scored from the numbers it has', async () => {
    const { healthScore } = await import('../src/lib/score.js');
    const bad = { ...base, per100: { ...base.per100, sugars: 70 } };
    const settings = { allergies: {}, penalties: {}, gut: {} };
    const result = analyze(bad, settings);
    expect(result.quality.level).toBe('check');
    expect(result.health.score).toBe(healthScore(bad, parseIngredients(bad.ingredientsText), settings).score);
  });
});

describe('second source (USDA)', () => {
  const settings = { allergies: { gluten: 'strict', peanut: 'strict' }, penalties: {}, gut: {} };
  const usda = () => normalizeUsda(jifNatural, '0051500255650');
  // The real Open Food Facts entry for the same jar: its ingredient field holds nutrition-panel text.
  const offGarbled = () => ({
    ...fx.oats, code: '0051500255650', name: 'Peanut Butter Spread', brand: 'Jif', novaGroup: 4, allergensTags: ['peanuts'],
    ingredientsText: '% DV* Amount/Serving Amount/Serving % DV Total Fat 16g 20% Total Carb 8g 3% Sat Fat 3.5g Fiber 3g',
    per100: { sugars: 12.1, sodiumMg: 242, satFat: 10.6, fiber: 9.1, protein: 21.2, kcal: 576, fat: 48.5, carbs: 24.2 },
    quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Date.UTC(2026, 6, 1) },
  });

  it('reads a USDA record', () => {
    const p = usda();
    expect(p.source).toBe('usda');
    expect(p.name).toBe('Jif 16 Ounce Natural Creamy Peanut Butter Each');
    expect(p.ingredientsText).toMatch(/^Peanuts, Sugar, Palm Oil/);
    expect(p.per100).toMatchObject({ sugars: 12.1, sodiumMg: 242, satFat: 10.6, fiber: 9.1, protein: 21.2, kcal: 576, addedSugars: 6.1 });
    expect(p.servingG).toBe(33);
    expect(p.perServing.protein).toBeCloseTo(7, 0);
    expect(p.quantity).toBe('16 oz');
    expect(analyze(p, settings).health.score).not.toBeNull();
    expect(analyze(p, settings).allergens.find((a) => a.id === 'peanut').status).toBe('contains');
  });
  it('uses the entry that passes the data checks', () => {
    const p = combine(offGarbled(), usda());
    expect(p.sources).toMatchObject({ used: 'usda', other: 'off', reason: 'the other entry failed the data checks' });
    expect(p.ingredientsText).toMatch(/^Peanuts/);
    expect(p.name).toBe('Peanut Butter Spread');
    expect(p.novaGroup).toBeNull(); // not taken from the garbled entry
    expect(analyze(p, settings).quality.level).toBe('ok');
  });
  it('uses the manufacturer record when both are sound, and reports a changed recipe', () => {
    const old = { ...fx.oats, code: '0051500255162', name: 'Creamy Peanut Butter', novaGroup: 4,
      ingredientsText: 'Roasted peanuts, sugar, molasses, fully hydrogenated vegetable oils (rapeseed and soybean), mono and diglycerides, salt.',
      per100: { sugars: 9.4, sodiumMg: 150, satFat: 10.6, fiber: 2, protein: 21.2, kcal: 590, fat: 50, carbs: 24 },
      quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Date.UTC(2024, 0, 1) } };
    const p = combine(old, normalizeUsda(jifCreamy, '0051500255162'));
    expect(p.sources.used).toBe('usda');
    expect(p.sources.reason).toMatch(/manufacturer/);
    // Even when the other entry was edited later.
    expect(combine({ ...old, quality: { ...old.quality, editedAt: Date.now() } }, normalizeUsda(jifCreamy, '0051500255162')).sources.used).toBe('usda');
    // An old manufacturer record gives way to a newer entry.
    const agedRecord = normalizeUsda({ ...jifCreamy, modifiedDate: '2020-11-09' }, '0051500255162');
    const newer = combine({ ...old, quality: { ...old.quality, editedAt: Date.now() } }, agedRecord);
    expect(newer.sources).toMatchObject({ used: 'off', reason: "the manufacturer's record is more than 3 years old" });
    expect(p.sources.differences.map((d) => d.what)).toEqual(expect.arrayContaining(['Sodium', 'Fiber']));
    expect(p.novaGroup).toBeNull(); // the lists differ, so processing is worked out from the list in use
  });
  it('reports a disagreement when one list has an ingredient that moves the score', () => {
    // The real case: Open Food Facts still lists an emulsifier that the manufacturer's record does not.
    const creamy = normalizeUsda(jifCreamy, '0051500255162');
    const off = { ...creamy, source: 'off', novaGroup: 4,
      ingredientsText: 'Made from roasted peanuts and sugar, contains 2% or less of: molasses, fully hydrogenated vegetable oils (rapeseed and soybean), mono and diglycerides, salt.',
      quality: { ...creamy.quality, editedAt: Date.UTC(2027, 0, 1) } };
    const p = combine(off, creamy);
    expect(p.sources.used).toBe('usda');
    expect(p.ingredientsText).not.toMatch(/diglycerides/);
    const texts = p.sources.differences.map((d) => d.text).join(' | ');
    expect(texts).toMatch(/Health score: about \d+ from USDA FoodData Central, about \d+ from Open Food Facts/);
    expect(texts).toMatch(/Listed only in Open Food Facts: mono and diglycerides/);
    // The score shown is the one the card quotes for the list in use.
    expect(p.novaGroup).toBeNull();
    expect(texts).toContain(`about ${analyze(p, { allergies: {}, penalties: {}, gut: {} }).health.score} from USDA`);
    // The peanut warning does not depend on which list is used.
    expect(analyze(p, settings).allergens.find((a) => a.id === 'peanut').status).toBe('contains');
  });
  it('reports no difference when the two agree', () => {
    const same = { ...usda(), source: 'off', image: 'x.jpg', novaGroup: 3, quality: { ...usda().quality, editedAt: Date.UTC(2027, 0, 1) } };
    const p = combine(same, usda());
    expect(p.sources.used).toBe('usda');
    expect(p.image).toBe('x.jpg'); // the photo still comes from Open Food Facts
    expect(p.novaGroup).toBe(3); // and so does its processing group, since the lists match
    expect(p.sources.differences).toEqual([]);
  });
  it('fills gaps from the other source', () => {
    const noNumbers = { ...offGarbled(), ingredientsText: 'Peanuts, sugar, palm oil, salt, molasses.', per100: {}, perServing: {}, servingG: null,
      quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Date.UTC(2027, 0, 1) } };
    const p = combine(noNumbers, usda());
    expect(p.sources.used).toBe('usda'); // it has nutrition facts
    const offOnlyNumbers = { ...offGarbled(), ingredientsText: '' };
    expect(combine(offOnlyNumbers, { ...usda(), per100: {}, perServing: {} }).per100.sugars).toBe(12.1);
  });
  it('flags an allergen when either source lists it', () => {
    const off = { ...fx.oats, code: '1', name: 'Granola', ingredientsText: 'Oats, honey, almonds.',
      quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Date.UTC(2027, 0, 1) } };
    const other = { ...usda(), ingredientsText: 'Oats, honey, almonds, peanuts.', per100: fx.oats.per100, quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Date.UTC(2020, 0, 1) } };
    const p = combine(off, other);
    expect(p.sources.used).toBe('off');
    const peanut = analyze(p, settings).allergens.find((a) => a.id === 'peanut');
    expect(peanut.status).toBe('contains');
    expect(peanut.why).toMatch(/USDA/);
  });
  it('says which source an allergen declaration came from', () => {
    // The real case: a volunteer declared gluten on a peanut butter; the manufacturer's list has none.
    const p = combine({ ...offGarbled(), allergensTags: ['gluten', 'peanuts'] }, usda());
    const found = analyze(p, settings).allergens;
    expect(found.find((a) => a.id === 'gluten')).toMatchObject({ status: 'contains', why: 'Declared in the database entry, but not named in its ingredient list (from Open Food Facts only)' });
    expect(found.find((a) => a.id === 'peanut').why).toBe('Listed: peanuts');
  });
  it('works with one source only', () => {
    expect(combine(null, usda()).sources).toMatchObject({ used: 'usda', other: null });
    expect(combine(fx.oats, null).sources).toMatchObject({ used: 'off', other: null });
    expect(combine(null, null)).toBeNull();
  });
});

describe('food or drink', () => {
  const kind = (categories, name = '', serving = '', quantity = '') => detectKind(categories, name, serving, quantity);
  it('does not treat a food as a drink because of an umbrella category', () => {
    // The database files peanut butter, bread and cereal under "plant-based foods and beverages".
    expect(kind(['plant-based-foods-and-beverages', 'plant-based-foods', 'spreads', 'peanut-butters'], 'Creamy Peanut Butter')).toBe('food');
    expect(kind(['plant-based-foods-and-beverages', 'cereals-and-potatoes', 'breads'], 'Whole Wheat Bread')).toBe('food');
  });
  it('still recognizes drinks', () => {
    expect(kind(['beverages', 'carbonated-drinks', 'sodas'], 'Cola')).toBe('drink');
    expect(kind(['plant-based-foods-and-beverages', 'beverages', 'plant-based-beverages', 'oat-milks'], 'Oat Drink')).toBe('drink');
    expect(kind([], 'Sparkling Water', '1 can (355 ml)', '12 fl oz')).toBe('drink');
  });
  it('scores liquid milk as a drink, whatever umbrella group it carries', () => {
    // Every carton of milk is filed under "milks, liquid and powder".
    expect(kind(['dairies', 'milks-liquid-and-powder', 'milks', 'whole-milks'], 'Whole Milk')).toBe('drink');
    expect(kind(['dairies', 'milks-liquid-and-powder', 'milks'], '2% Reduced Fat Milk')).toBe('drink');
    expect(kind(['beverages', 'milks-liquid-and-powder', 'dairy-drinks', 'milks', 'flavoured-milks'], 'Chocolate Ultra-filtered Milk')).toBe('drink');
    expect(kind(['milks-liquid-and-powder', 'milks', 'dietary-supplements', 'protein-shakes'], 'Core Power Protein Shake')).toBe('drink');
  });
  it('keeps condensed, evaporated, powdered and infant milks out of the drinks', () => {
    expect(kind(['milks-liquid-and-powder', 'milks', 'condensed-milks'], 'Sweetened Condensed Milk')).toBe('food');
    expect(kind(['milks-liquid-and-powder', 'milks'], 'Sweetened Condensed Milk')).toBe('food');
    expect(kind(['milks-liquid-and-powder', 'milks', 'evaporated-milks'], 'Evaporated Milk', '2 Tbsp (30 ml)', '12 fl oz')).toBe('food');
    expect(kind(['milks-liquid-and-powder', 'milks', 'powdered-milks'], 'Nonfat Milk')).toBe('food');
    expect(kind(['baby-foods', 'milks-liquid-and-powder', 'milks', 'baby-milks', 'infant-formulas'], 'First Infant Milk')).toBe('food');
  });
  it('still treats real powders as powders', () => {
    expect(kind(['dietary-supplements', 'protein-powders'], 'Whey Protein Isolate')).toBe('powder');
    expect(kind(['beverages', 'dehydrated-beverages'], 'Lemonade Drink Mix')).toBe('powder');
  });
  it('does not treat foods sold by volume as drinks', () => {
    expect(kind(['desserts', 'frozen-desserts', 'ice-creams'], 'Vanilla Ice Cream', '2/3 cup (130 ml)', '1.5 l')).toBe('food');
    expect(kind(['plant-based-foods', 'fats', 'vegetable-oils', 'olive-oils'], 'Olive Oil', '1 Tbsp (15 ml)', '500 ml')).toBe('food');
  });
});

describe('search categories', () => {
  it('lists each category once, as a food or a drink', () => {
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    expect(new Set(CATEGORIES.map((c) => c.tag)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) {
      expect(c.tag).toMatch(/^[a-z0-9-]+$/);
      expect(['food', 'drink']).toContain(c.group);
      expect(c.label.length).toBeGreaterThan(2);
    }
  });
  it('asks the database for the category\'s products that are scanned mainly in the US', async () => {
    const asked = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => { asked.push(new URL(url)); return { ok: true, status: 200, json: async () => ({ hits: [{ code: '1', product_name: 'Corn Flakes', categories: ['en:breakfast-cereals'] }, { code: '', product_name: 'No barcode' }] }) }; };
    try {
      const found = await searchCategory('breakfast-cereals', 100, undefined, 2026);
      expect(asked[0].searchParams.get('q')).toBe('categories:"en:breakfast-cereals" popularity_tags:("top-country-us-scans-2026" OR "top-country-us-scans-2025" OR "top-country-us-scans-2024")');
      expect(asked[0].searchParams.get('page_size')).toBe('100');
      expect(asked[0].searchParams.get('sort_by')).toBe('-unique_scans_n');
      expect(found.map((p) => p.name)).toEqual(['Corn Flakes']);
      await searchProducts('peanut "butter"');
      expect(asked[1].searchParams.get('q')).toBe('peanut butter countries:"en:united-states"');
      expect(asked[1].searchParams.get('page_size')).toBe('50');
    } finally { globalThis.fetch = original; }
  });
  it('narrows a category to one store: its own brands, or recorded as sold there', async () => {
    const { searchCategoryAt } = await import('../src/lib/off.js');
    const { STORES } = await import('../src/lib/categories.js');
    const asked = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => { asked.push(new URL(url)); return { ok: true, status: 200, json: async () => ({ hits: [{ code: '1', product_name: 'Toasted Oats', brands: ['xx:great-value'] }] }) }; };
    try {
      const found = await searchCategoryAt('breakfast-cereals', STORES.find((s) => s.id === 'walmart'), 150);
      expect(asked[0].searchParams.get('q')).toBe('categories:"en:breakfast-cereals" countries:"en:united-states" (brands:("xx:great-value") OR stores:("walmart"))');
      expect(asked[0].searchParams.get('page_size')).toBe('150');
      expect(asked[0].searchParams.get('sort_by')).toBe('-unique_scans_n');
      expect(found.map((p) => p.name)).toEqual(['Toasted Oats']);
      await searchCategoryAt('breads', STORES.find((s) => s.id === 'whole-foods'), 150);
      expect(asked[1].searchParams.get('q')).toBe('categories:"en:breads" countries:"en:united-states" (brands:("xx:365-whole-foods-market" OR "xx:365-everyday-value" OR "xx:365") OR stores:("whole-foods" OR "whole-foods-market"))');
      // Nothing typed into a name can change what the question asks.
      await searchCategoryAt('breads") OR x:("', { brands: ['a") OR b:("'], names: ['c d'] }, 10);
      expect(asked[2].searchParams.get('q')).toBe('categories:"en:breadsx" countries:"en:united-states" (brands:("xx:ab") OR stores:("cd"))');
    } finally { globalThis.fetch = original; }
  });
  it('every store has a name, at least one own brand and one spelling of the store', async () => {
    const { STORES } = await import('../src/lib/categories.js');
    expect(new Set(STORES.map((s) => s.id)).size).toBe(STORES.length);
    for (const s of STORES) {
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.brands.length).toBeGreaterThan(0);
      expect(s.names.length).toBeGreaterThan(0);
      for (const t of [...s.brands, ...s.names]) expect(t).toMatch(/^[a-z0-9-]+$/);
    }
  });
  it('keeps the database\'s own label photos, the small ones first', async () => {
    const { normalize } = await import('../src/lib/off.js');
    const both = normalize({ code: '1', product_name: 'Chips', image_ingredients_small_url: 'https://images.openfoodfacts.org/x/ingredients_en.5.200.jpg', image_ingredients_url: 'https://images.openfoodfacts.org/x/ingredients_en.5.400.jpg', image_nutrition_url: 'https://images.openfoodfacts.org/x/nutrition_en.8.400.jpg' });
    expect(both.labelPhotos).toEqual({ ingredients: 'https://images.openfoodfacts.org/x/ingredients_en.5.200.jpg', panel: 'https://images.openfoodfacts.org/x/nutrition_en.8.400.jpg' });
    expect(normalize({ code: '2', product_name: 'Oats' }).labelPhotos).toEqual({ ingredients: '', panel: '' });
  });
});

describe('ranking search results', () => {
  const row = (name, score, estimated, protein) => ({ name, health: { score, estimated }, isProtein: Boolean(protein), protein: protein || null });
  it('ranks complete data best first and keeps estimates apart', () => {
    const rows = [row('a', 60, false), row('b', 100, true), row('c', 80, false), row('d', null, false), row('e', 70, true)];
    const g = rankRows(rows, 'health');
    expect(g.ranked.map((r) => r.name)).toEqual(['c', 'a']);
    expect(g.estimated.map((r) => r.name)).toEqual(['b', 'e']);
    expect(g.unscored.map((r) => r.name)).toEqual(['d']);
  });
  it('ranks by protein rating when asked, leaving other products unranked', () => {
    const rows = [row('bar', 40, false, { score: 70, estimated: false }), row('oats', 100, false), row('whey', 50, false, { score: 95, estimated: false }), row('mystery', 45, false, { score: 99, estimated: true }), row('nofacts', 45, false, { score: null })];
    const g = rankRows(rows, 'protein');
    expect(g.ranked.map((r) => r.name)).toEqual(['whey', 'bar']);
    expect(g.estimated.map((r) => r.name)).toEqual(['mystery']);
    expect(g.unscored.map((r) => r.name)).toEqual(['oats', 'nofacts']);
  });
});

describe('drinks with numbers left off the label', () => {
  const soda = (per100) => ({ ...fx.dietSoda, name: 'Cola', ingredientsText: 'Carbonated water, sugar, caramel color, phosphoric acid, natural flavors, caffeine.', per100 });
  it('fills in saturated fat for a drink, so the score is no longer an estimate', () => {
    const listed = health(soda({ sugars: 10.6, sodiumMg: 4, satFat: 0, fat: 0 }));
    const leftOff = health(soda({ sugars: 10.6, sodiumMg: 4, fat: 0 }));
    expect(leftOff.parts.nutrition.estimated).toBe(false);
    expect(leftOff.score).toBe(listed.score);
    expect(leftOff.parts.nutrition.details.join(' ')).toMatch(/Saturated fat: Not listed\. At most 0 g, going by its total fat/);
    // Fiber is not expected of a drink and is not scored for one.
    expect(leftOff.parts.nutrition.details.join(' ')).not.toMatch(/Fiber/);
  });
  it('does not guess saturated fat when total fat is missing or not near zero', () => {
    expect(health(soda({ sugars: 10.6, sodiumMg: 4 })).parts.nutrition.estimated).toBe(true);
    expect(health(soda({ sugars: 5, sodiumMg: 40, fat: 3.5 })).parts.nutrition.estimated).toBe(true);
  });
  it('leaves foods and powders alone', () => {
    const food = health({ ...fx.granolaBar, per100: { sugars: 25, sodiumMg: 250, fat: 0 } });
    expect(food.parts.nutrition.estimated).toBe(true);
    expect(food.parts.nutrition.details.join(' ')).not.toMatch(/Not listed/);
    const powder = health({ ...fx.wheyIsolate, perServing: { sugars: 1, sodiumMg: 50, fat: 0, protein: 25, kcal: 110 }, per100: {} });
    expect(powder.parts.nutrition.details.join(' ')).not.toMatch(/Not listed\./);
    // A powder that lists its numbers per serving only is still scored for what it gives.
    expect(powder.parts.nutrition.rows.find((r) => r.id === 'proteinKcal')).toMatchObject({ amount: '22.7 g per 100 kcal', points: 15 });
  });
});

describe('nutrient scales', () => {
  const rowsOf = (p) => health(p).parts.nutrition.rows;
  const scalesOf = (p) => rowsOf(p).filter((r) => r.kind === 'scale');
  const cereal = { ...fx.granolaBar, servingG: 39, ingredientsText: 'Whole grain oats, corn starch, sugar, salt.', per100: { sugars: 2.6, sodiumMg: 487, satFat: 1.3, fiber: 10.3, protein: 12.8, kcal: 359, fat: 6.4, carbs: 74 } };
  it('places each nutrient between its low and high lines', () => {
    const rows = scalesOf(cereal);
    expect(rows.map((r) => r.id)).toEqual(['sugar', 'sodium', 'satFat', 'carbQuality', 'proteinKcal', 'density']);
    expect(rows.find((r) => r.id === 'sugar')).toMatchObject({ kind: 'scale', value: 2.6, unit: 'g', marks: [5, 22.5], level: 'low', better: 'less', basis: 'per 100 g' });
    expect(rows.find((r) => r.id === 'sodium')).toMatchObject({ marks: [120, 600], level: 'medium', unit: 'mg' });
    expect(rows.find((r) => r.id === 'satFat')).toMatchObject({ marks: [1.5, 5], level: 'low' });
    expect(rows.find((r) => r.id === 'carbQuality')).toMatchObject({ marks: [0.5, 1], level: 'high', better: 'more' });
    expect(rows.find((r) => r.id === 'proteinKcal')).toMatchObject({ marks: [2.5, 5], level: 'medium', better: 'more', unit: 'g' });
    expect(rows.find((r) => r.id === 'density')).toMatchObject({ marks: [150, 450], level: 'medium', better: 'less', value: 359, amount: '359 per 100 g' });
    for (const r of rows) expect(r.max).toBeGreaterThan(r.marks[1]);
    // The two sides of nutrition each get a heading with their points.
    expect(rowsOf(cereal).filter((r) => r.kind === 'head').map((r) => [r.text, r.max, r.basis])).toEqual([['To limit', 30, 'per 100 g'], ['What it gives', 15, '']]);
    // Every row shows what it earned, and the rows add up to the heading above them.
    const all = rowsOf(cereal);
    const sum = (from, to) => all.slice(from + 1, to).reduce((t, r) => t + r.points, 0);
    const heads = all.map((r, i) => (r.kind === 'head' ? i : -1)).filter((i) => i >= 0);
    expect(sum(heads[0], heads[1])).toBe(all[heads[0]].points);
    expect(sum(heads[1], all.length)).toBe(all[heads[1]].points);
    expect(all[heads[0]].points + all[heads[1]].points).toBe(health(cereal).parts.nutrition.points);
  });
  it('marks a value at or past the high line as high', () => {
    const rows = scalesOf({ ...cereal, per100: { ...cereal.per100, sugars: 22.5, sodiumMg: 900, satFat: 5.1, fiber: 1 } });
    expect(rows.slice(0, 4).map((r) => r.level)).toEqual(['high', 'high', 'high', 'low']);
  });
  it('uses the halved lines for drinks', () => {
    const rows = rowsOf({ ...fx.dietSoda, ingredientsText: 'Carbonated water, sugar, natural flavors.', per100: { sugars: 10.6, sodiumMg: 4, satFat: 0, fiber: 0 } });
    expect(rows.find((r) => r.id === 'sugar')).toMatchObject({ marks: [2.5, 11.25], level: 'medium', basis: 'per 100 ml' });
    expect(rows.find((r) => r.id === 'sodium').marks).toEqual([60, 300]);
  });
  it('writes a plain note where there is nothing to place on a scale', () => {
    const milk = rowsOf({ ...fx.oats, name: 'Whole Milk', kind: 'drink', ingredientsText: 'Milk, vitamin D3.', per100: { sugars: 4.8, sodiumMg: 44, fat: 3.3, satFat: 1.9 } });
    expect(milk.find((r) => r.id === 'sugar')).toMatchObject({ kind: 'line', label: 'Sugar', text: 'None added: its 4.8 g is natural and not counted', points: 20, worth: 20, tone: 'excellent' });
    expect(milk.some((r) => /Fiber/.test(r.text || r.label || ''))).toBe(false);
    const nuts = rowsOf(fx.peanutButter || { ...fx.oats, name: 'Peanut Butter', ingredientsText: 'Peanuts.', per100: { sugars: 6, sodiumMg: 5, satFat: 10, fiber: 6 } });
    expect(nuts.find((r) => r.id === 'satFat')).toMatchObject({ kind: 'line', text: 'Not counted: nuts, seeds and olive oil are exempt' });
  });
  it('keeps the written details in step with the scales', () => {
    const part = health(cereal).parts.nutrition;
    expect(part.details).toEqual([
      'Sugar: 2.6 g per 100 g (at or under the 5 g line)', 'Sodium: 487 mg per 100 g (between 120 and 600 mg)', 'Saturated fat: 1.3 g per 100 g (at or under the 1.5 g line)',
      'Fiber for its carbohydrate: 1.4 g per 10 g (at or above the 1 g line)', 'Protein for its calories: 3.6 g per 100 kcal (full marks at 5 g)', 'Calories: 359 per 100 g (between 150 and 450)',
    ]);
  });
});

describe('added sugar that contradicts the ingredient list', () => {
  const cola = (per100, text = 'Water, fructose-glucose syrup, carbon dioxide, caramel color, phosphoric acid, natural flavorings, caffeine.') =>
    ({ ...fx.dietSoda, name: 'Cola', ingredientsText: text, per100: { sodiumMg: 0, satFat: 0, fiber: 0, fat: 0, ...per100 } });
  it('counts all the sugar when the entry says none is added but a sweetener is a main ingredient', () => {
    // A real entry for a full-sugar cola: 10.6 g sugar, "added sugars 0".
    const wrong = analyze(cola({ sugars: 10.6, addedSugars: 0 }), none);
    const right = analyze(cola({ sugars: 10.6, addedSugars: 10.6 }), none);
    expect(wrong.health.score).toBe(right.health.score);
    const rows = wrong.health.parts.nutrition.rows;
    expect(rows.find((r) => r.id === 'sugar')).toMatchObject({ label: 'Sugar', value: 10.6, level: 'medium' });
    expect(rows.find((r) => r.id === 'sugar').where).toMatch(/listed as 0 g added, but a sweetener is a main ingredient/);
    expect(wrong.quality.issues.map((i) => i.id)).toContain('added-sugar');
    expect(right.quality.level).toBe('ok');
  });
  it('still trusts 0 g added sugar when the sweetener is a minor ingredient or the food is not sugary', () => {
    const bread = { ...fx.granolaBar, name: 'Bread', ingredientsText: 'Whole wheat flour, water, yeast, wheat gluten, salt, sugar, vinegar.', per100: { sugars: 6, addedSugars: 0, sodiumMg: 400, satFat: 0.5, fiber: 7 } };
    const sugarRow = (p) => health(p).parts.nutrition.rows.find((r) => r.id === 'sugar');
    expect(sugarRow(bread)).toMatchObject({ label: 'Added sugar', value: 0, level: 'low' });
    const lowSugar = cola({ sugars: 1, addedSugars: 0 });
    expect(sugarRow(lowSugar)).toMatchObject({ label: 'Added sugar', value: 0 });
    expect(analyze(lowSugar, none).quality.issues.map((i) => i.id)).not.toContain('added-sugar');
  });
  it('flags added sugar above total sugar', () => {
    expect(analyze(cola({ sugars: 11.3, addedSugars: 12.5 }), none).quality.issues.map((i) => i.id)).toContain('added-sugar');
  });
});

describe('scales for processing, simplicity and additives', () => {
  const partsOf = (p) => health(p).parts;
  it('shows processing as a sum: where it starts, what comes off, what is left', () => {
    const oats = partsOf(fx.oats).processing;
    expect(oats.rows).toEqual([{ kind: 'ledger', id: 'processing', lines: [{ text: 'Starts as a whole food', sub: 'nothing is added and nothing is refined', amount: '40' }], total: { text: 'Left', amount: '40 of 40' } }]);
    expect(oats.verdict).toEqual({ tone: 'excellent', word: 'Whole food' });
    const salted = partsOf({ ...fx.oats, ingredientsText: 'Oats, salt.' }).processing;
    expect(salted.rows[0].lines[0]).toEqual({ text: 'Starts as a processed food', sub: 'salt, sugar or oil is added', amount: '32' });
    expect(salted.points).toBe(32);
    expect(salted.verdict.word).toBe('Lightly processed');
  });

  it('lists each industrial ingredient with what it costs', () => {
    const p = { ...fx.granolaBar, novaGroup: 4, ingredientsText: 'Corn, vegetable oil, maltodextrin, natural flavors, monosodium glutamate, red 40, wheat gluten, salt.' };
    const part = partsOf(p).processing;
    expect(part.industrial).toEqual(['maltodextrin', 'natural flavors', 'monosodium glutamate', 'red 40', 'wheat gluten']);
    const lines = part.rows[0].lines;
    expect(lines.find((l) => l.text === 'red 40')).toEqual({ text: 'red 40', sub: 'industrial ingredient', amount: '−8' });
    expect(lines.find((l) => l.text === 'wheat gluten')).toEqual({ text: 'wheat gluten', sub: 'taken out of an ordinary food', amount: '−4' });
    // 32 to start, less four at 8 and one at 4: nothing is left.
    expect(part.points).toBe(0);
    expect(part.rows[0].total).toEqual({ text: 'Left', amount: '0 of 40' });
    expect(part.verdict).toEqual({ tone: 'bad', word: 'Heavily processed' });
  });

  it('gives each level of processing its own word', () => {
    const word = (list) => partsOf({ ...fx.oats, ingredientsText: list }).processing.verdict.word;
    expect(word('Oats.')).toBe('Whole food');
    expect(word('Oats, salt, soy lecithin.')).toBe('Lightly processed');
    expect(word('Oats, salt, soy lecithin, natural flavor.')).toBe('Processed');
    expect(word('Oats, salt, soy lecithin, natural flavor, guar gum.')).toBe('Heavily processed');
  });

  it('does not score how many ingredients there are, only what they are', () => {
    const long = partsOf({ ...fx.oats, ingredientsText: 'Tomatoes, onions, carrots, celery, lentils, garlic, basil, oregano, thyme, parsley, black pepper, bay leaf.' });
    expect(long.simplicity).toBeUndefined();
    expect(long.processing.points).toBe(40);
    expect(long.processing.count).toBe(12);
  });

  it('explains the rules once, on the About page, not on every product', () => {
    const p = { ...fx.granolaBar, ingredientsText: 'Oats, sugar, natural flavors, red 40.', per100: { sugars: 25, sodiumMg: 250, satFat: 4, fiber: 6, protein: 8, kcal: 420, fat: 15, carbs: 60 } };
    const parts = partsOf(p);
    for (const part of Object.values(parts)) expect(part.legend).toBeUndefined();
    const texts = Object.values(parts).flatMap((part) => part.rows.filter((r) => r.kind === 'note').map((r) => r.text));
    expect(texts.join(' ')).not.toMatch(/NOVA|How many there are|A whole food starts at|Each additive with/);
  });

  it('lists each flagged additive with how serious it is', () => {
    const none = partsOf(fx.oats).additives.rows;
    expect(none).toEqual([{ kind: 'item', tone: 'excellent', text: 'No additives of concern', tag: '', points: '' }]);
    expect(partsOf(fx.oats).additives.verdict).toEqual({ tone: 'excellent', word: 'None of concern' });
    const p = { ...fx.granolaBar, ingredientsText: 'Sugar, corn syrup, red 40, titanium dioxide, BHT.' };
    const part = partsOf(p).additives;
    const lines = part.rows[0].lines;
    expect(part.rows[0].kind).toBe('ledger');
    expect(lines[0]).toEqual({ text: 'Starts with every point', sub: '', amount: '15' });
    expect(lines.find((l) => /titanium/i.test(l.text))).toMatchObject({ sub: 'documented risk', amount: '−8' });
    expect(lines.find((l) => /red 40/i.test(l.text))).toMatchObject({ sub: 'moderate concern', amount: '−3' });
    expect(part.rows[0].total.amount).toBe(`${part.points} of 15`);
    expect(part.verdict.tone).toBe('bad');
  });
  it('gives every available part something to draw', () => {
    for (const p of [fx.oats, fx.granolaBar, fx.dietSoda, fx.wheyIsolate, fx.rtdShake]) {
      const r = analyze(p, none);
      for (const part of Object.values(r.health.parts)) if (part.available) expect(part.rows.length).toBeGreaterThan(0);
      if (r.protein && r.protein.score !== null) for (const part of Object.values(r.protein.parts)) if (part.available) expect(part.rows.length).toBeGreaterThan(0);
    }
  });
});

describe('scales for the protein rating', () => {
  const parts = analyze(fx.wheyIsolate, none).protein.parts;
  it('shows the protein tier, dose, density and added sugar', () => {
    expect(parts.quality.rows[0]).toMatchObject({ kind: 'steps', id: 'tier', active: 0, word: 'Tier 1' });
    expect(parts.dose.rows[0]).toMatchObject({ kind: 'scale', id: 'dose', unit: 'g', basis: 'per serving', better: 'more', marks: [10, 20], level: 'high' });
    expect(parts.density.rows[0]).toMatchObject({ id: 'density', unit: '%', marks: [30, 70], better: 'more' });
    expect(parts.sugar.rows[0]).toMatchObject({ id: 'sugar', marks: [1, 10], better: 'less' });
    expect(parts.clean.rows[0]).toMatchObject({ kind: 'steps', id: 'extras', labels: ['0', '1–2', '3–4', '5–6', '7+'] });
    expect(parts.additives.rows[0].kind).toBe('item');
  });
});

describe('product photo sizes', () => {
  it('finds the medium and full versions of a database photo', () => {
    const small = 'https://images.openfoodfacts.org/images/products/005/150/025/5162/front_en.197.200.jpg';
    expect(photoSizes(small)).toEqual({
      medium: 'https://images.openfoodfacts.org/images/products/005/150/025/5162/front_en.197.400.jpg',
      full: 'https://images.openfoodfacts.org/images/products/005/150/025/5162/front_en.197.full.jpg',
    });
    expect(photoSizes(small.replace('.200.', '.400.')).full).toMatch(/\.full\.jpg$/);
  });
  it('leaves other addresses alone', () => {
    expect(photoSizes('https://example.org/a.png')).toEqual({ medium: 'https://example.org/a.png', full: 'https://example.org/a.png' });
    expect(photoSizes('')).toEqual({ medium: '', full: '' });
  });
});

describe('products filed under the wrong category', () => {
  const cat = (id) => CATEGORIES.find((c) => c.id === id);
  const p = (name, tags, brand = '') => ({ name, brand, categoriesTags: tags });
  it('leaves a pizza sauce out of the pizza list', () => {
    // The real entry: a jar of sauce named "Pizza", filed under both sauces and pizzas.
    const sauce = p('Pizza', ['condiments', 'meals', 'sauces', 'pizzas', 'pizza-sauces', 'pizzas-with-meat'], "Rao's Homemade");
    expect(belongsIn(cat('pizza'), sauce)).toBe(false);
    expect(belongsIn(cat('pizza'), p('Five Cheese Pizza', ['meals', 'pizzas', 'cheese-pizzas']))).toBe(true);
    // Real pizzas often carry a stray "cheeses" or "breads" group. They stay.
    expect(belongsIn(cat('pizza'), p('Sicilian Recipe', ['dairies', 'cheeses', 'frozen-foods', 'meals', 'pizzas', 'frozen-pizzas']))).toBe(true);
    expect(belongsIn(cat('pizza'), p('Italian Five Cheese Pizza', ['frozen-foods', 'meals', 'breads', 'pizzas']))).toBe(true);
  });
  it('ignores umbrella groups, so foods are not taken for drinks', () => {
    expect(belongsIn(cat('cereal'), p('Rolled Oats', ['plant-based-foods-and-beverages', 'plant-based-foods', 'breakfasts', 'breakfast-cereals']))).toBe(true);
    expect(belongsIn(cat('chips'), p('Classic Potato Chips', ['plant-based-foods-and-beverages', 'snacks', 'salty-snacks', 'chips-and-fries', 'cheeses'], "Lay's"))).toBe(true);
  });
  it('handles the other misfilings found in the real lists', () => {
    expect(belongsIn(cat('protein-bars'), p('100% Whey Protein', ['dietary-supplements', 'protein-bars', 'protein-powders']))).toBe(false);
    // The real entry carries no powder group at all, only its name gives it away.
    expect(belongsIn(cat('protein-bars'), p('100% Whey Protein', ['snacks', 'dietary-supplements', 'bodybuilding-supplements', 'protein-bars'], 'Optimum Nutrition'))).toBe(false);
    expect(belongsIn(cat('protein-bars'), p('Whey Protein Bar Cookies and Cream', ['protein-bars'], 'Kirkland Signature'))).toBe(true);
    expect(belongsIn(cat('frozen'), p('APPLES + BLUEBERRIES MINI FRUIT BAR', ['frozen-foods'], "That's it."))).toBe(false);
    expect(belongsIn(cat('bread'), p('Zephyrhills', ['beverages', 'waters', 'breads']))).toBe(false);
    expect(belongsIn(cat('cheese'), p('Classic Potato Chips', ['snacks', 'chips-and-fries', 'cheeses'], "Lay's"))).toBe(false);
    expect(belongsIn(cat('juice'), p('APPLE SAUCE APPLE', ['beverages', 'fruit-juices'], "Mott's"))).toBe(false);
    expect(belongsIn(cat('pasta-sauce'), p('Steel Cut Oats Quick', ['condiments', 'cereal-grains', 'sauces', 'pasta-sauces']))).toBe(false);
    expect(belongsIn(cat('snack-bars'), p('Organic Toasted Coconut Granola', ['snacks', 'cereal-bars']))).toBe(false);
    expect(belongsIn(cat('snack-bars'), p('Crunchy Granola Bars Oats n Honey', ['snacks', 'cereal-bars']))).toBe(true);
    expect(belongsIn(cat('cookies'), p('Hint Of Salt', ['snacks', 'biscuits'], 'Triscuit'))).toBe(false);
    expect(belongsIn(cat('cookies'), p('Fig Bar Blueberry', ['snacks', 'sweet-snacks', 'biscuits', 'bars']))).toBe(true);
    expect(belongsIn(cat('cookies'), p('Honey Maid Graham Crackers', ['snacks', 'biscuits'], 'Honey Maid'))).toBe(true);
    expect(belongsIn(cat('cookies'), p('Ritz Crackers the original', ['snacks', 'biscuits'], 'Ritz'))).toBe(false);
    expect(belongsIn(cat('coffee-drinks'), p('Espresso Ground Coffee Dark Roast', ['beverages', 'coffee-drinks']))).toBe(false);
  });
  it('keeps sparkling water out of soda but not out of its own list, and keeps milk to dairy milk', () => {
    const spindrift = p('Island Punch Sparkling Water', ['beverages', 'carbonated-drinks', 'waters', 'carbonated-waters', 'sodas'], 'Spindrift');
    expect(belongsIn(cat('soda'), spindrift)).toBe(false);
    expect(belongsIn(cat('sparkling-water'), spindrift)).toBe(true);
    expect(belongsIn(cat('soda'), p('Fresca Sparkling Soda Water Grapefruit', ['beverages', 'waters', 'sodas', 'diet-sodas']))).toBe(true);
    expect(belongsIn(cat('soda'), p('Monster Energy', ['beverages', 'sodas', 'energy-drinks']))).toBe(false);
    expect(belongsIn(cat('milk'), p('Almondmilk', ['milks'], 'Silk'))).toBe(false);
    expect(belongsIn(cat('milk'), p('Core Power', ['milks', 'protein-shakes']))).toBe(false);
    expect(belongsIn(cat('milk'), p('Whole Milk', ['dairies', 'milks', 'whole-milks']))).toBe(true);
    expect(belongsIn(cat('plant-milk'), p('Almondmilk', ['plant-based-milk-alternatives', 'milks'], 'Blue Diamond'))).toBe(true);
    expect(belongsIn(cat('plant-milk'), p('Oatmilk Creamer', ['plant-based-milk-alternatives'], 'Planet Oat'))).toBe(false);
  });
  it('only names kinds that exist', () => {
    for (const c of CATEGORIES) expect(() => belongsIn(c, p('x', ['y']))).not.toThrow();
  });
});

describe('category settings', () => {
  it('fetches more than it ranks, to allow for misfiled products being left out', async () => {
    const m = await import('../src/lib/categories.js');
    expect(m.CATEGORY_GROUPS.map((g) => g.id)).toEqual(['food', 'drink']);
    expect(m.CATEGORY_FETCH).toBeGreaterThan(m.CATEGORY_POOL);
  });
});

describe('ingredient lists that are cut off', () => {
  const settings = { allergies: { gluten: 'strict', peanut: 'off' }, penalties: {}, gut: {} };
  // The real entry: a stuffed pepperoni pizza whose list stops after the first ingredient.
  const cutOff = {
    ...fx.oats, code: '0072180501356', name: 'Stuffed Pepperoni Pizza', brand: 'Red Baron', novaGroup: 3, kind: 'food', servingG: 129,
    ingredientsText: 'ENRICHED FLOUR (WHEAT FLOUR, NIACIN, REDUCED IRON, ASCORBIC ACID)',
    per100: { sugars: 3.9, sodiumMg: 589, satFat: 7, fiber: 1.6, protein: 11.6, kcal: 271, fat: 13.2, carbs: 27.1 },
    quality: { states: ['ingredients-completed'], errors: [], ingredientsLang: 'en', editedAt: Date.now() },
  };
  const realList = 'Enriched flour (wheat flour, niacin, reduced iron, ascorbic acid [dough conditioner], thiamine mononitrate, riboflavin, enzyme, folic acid), water, low moisture part skim mozzarella cheese (part skim milk, cheese cultures, salt, enzymes), restricted melt cheese (part skim mozzarella cheese [milk, cheese cultures, salt, enzymes], modified food starch, methylcellulose), pepperoni (pork, salt, water, dextrose, spices, lactic acid starter culture, sodium ascorbate, oleoresin of paprika, flavoring, citric acid, garlic powder, sodium nitrite), tomato paste, palm oil, contains 2% or less of: yeast, vegetable oil (canola and/or olive oil), sugar, salt, spice, maltodextrin, dried garlic, fermented wheat flour, hydrolyzed soy and corn protein, paprika, dried onion, modified food starch, natural flavor, beta carotene (color). Contains: wheat, milk and soy.';

  it('flags a product with real sodium and nothing in the list that could supply it', () => {
    const r = analyze(cutOff, settings);
    const issue = r.quality.issues.find((i) => i.id === 'list-cut-off');
    expect(issue.text).toMatch(/looks cut off: the product has 589 mg sodium/);
    expect(r.quality.ingredientsInDoubt).toBe(true);
  });
  it('passes the same product once its real ingredient list is in, and scores it far lower', () => {
    const before = analyze(cutOff, settings);
    const after = analyze({ ...cutOff, ingredientsText: realList, novaGroup: null }, settings);
    expect(after.quality.issues.map((i) => i.id)).not.toContain('list-cut-off');
    expect(after.health.score).toBeLessThan(before.health.score - 25);
    expect(after.health.parts.additives.found.some((a) => /nitrite/i.test(a.name) && a.tier === 'A')).toBe(true);
    expect(after.health.parts.processing.points).toBe(0);
    expect(after.health.parts.processing.industrial.length).toBeGreaterThan(4);
  });
  it('flags a meat named on the front that the list never mentions', () => {
    const bacon = { ...cutOff, name: 'Hickory Smoked Premium Bacon', ingredientsText: 'Water, salt, sugar, sodium phosphate, sodium erythorbate, sodium nitrite.' };
    expect(analyze(bacon, settings).quality.issues.find((i) => i.id === 'list-cut-off').text).toMatch(/the name says bacon/);
  });
  it('does not flag turkey bacon, meatless sausage, flavors, or foods low in sodium', () => {
    const ids = (p) => analyze(p, settings).quality.issues.map((i) => i.id);
    expect(ids({ ...cutOff, name: 'Turkey Bacon', ingredientsText: 'Turkey, water, sugar, salt, canola oil, natural flavor.' })).not.toContain('list-cut-off');
    expect(ids({ ...cutOff, name: 'Veggie Sausage Links', ingredientsText: 'Water, wheat gluten, corn oil, egg whites, salt.' })).not.toContain('list-cut-off');
    expect(ids({ ...cutOff, name: 'Chicken Flavor Ramen', ingredientsText: 'Wheat flour, palm oil, salt, sugar.' })).not.toContain('list-cut-off');
    expect(ids({ ...fx.oats, name: 'Rolled Oats', ingredientsText: 'Whole grain rolled oats.' })).not.toContain('list-cut-off');
    expect(ids({ ...cutOff, name: 'Cottage Cheese', ingredientsText: 'Cultured skim milk, cream, salt.' })).not.toContain('list-cut-off');
  });
  it('keeps a doubtful entry out of the ranked list', () => {
    const sound = analyze({ ...cutOff, code: '2', name: 'Cheese Pizza', ingredientsText: realList, novaGroup: 4 }, settings);
    const doubtful = analyze(cutOff, settings);
    expect(doubtful.health.score).toBeGreaterThan(sound.health.score);
    const g = rankRows([doubtful, sound], 'health');
    expect(g.ranked).toEqual([sound]);
    expect(g.estimated).toEqual([doubtful]);
  });
});

describe('reading the ingredient list out of a label photo', () => {
  it('keeps the whole list when the Nutrition Facts panel sits beside it', () => {
    // Text read from a real shop screenshot: every other line starts with a piece of the panel.
    const raw = readFileSync(new URL('./label-screenshot.txt', import.meta.url), 'utf8');
    const list = extractIngredients(raw);
    expect(list.startsWith('ENRICHED FLOUR (WHEAT FLOUR, NIACIN, REDUCED IRON, ASCORBIC ACID [DOUGH CONDITIONER], THIAMINE MONONITRATE')).toBe(true);
    expect(list.endsWith('CONTAINS: WHEAT, MILK AND SOY.')).toBe(true);
    for (const word of ['PEPPERONI', 'SODIUM NITRITE', 'PALM OIL', 'MALTODEXTRIN', 'HYDROLYZED SOY AND CORN PROTEIN', 'NATURAL FLAVOR, BETA CAROTENE']) expect(list).toContain(word);
    for (const junk of ['Nutrition Facts', 'Calories', 'Daily Value', 'Total Fat', 'Amount per serving', 'BIOENGINEERED', '$8.59', 'tact:']) expect(list).not.toContain(junk);
    // Read this way, the list is no longer cut off, and the nitrite is found.
    const r = analyze({ ...fx.oats, name: 'Stuffed Pepperoni Pizza', novaGroup: null, ingredientsText: list, per100: { sodiumMg: 589, sugars: 3.9, satFat: 7, fiber: 1.6 } }, { allergies: { gluten: 'strict' }, penalties: {}, gut: {} });
    expect(r.quality.issues.map((i) => i.id)).not.toContain('list-cut-off');
    expect(r.health.parts.additives.found.some((a) => /nitrite/i.test(a.name))).toBe(true);
    expect(r.allergens.find((a) => a.id === 'gluten').status).toBe('contains');
  });
  it('still handles a plain label', () => {
    expect(extractIngredients('Organic Peanut Butter\nINGREDIENTS: Dry roasted\npeanuts, sea salt.\nDistributed by Example Foods\nNet Wt 16 oz')).toBe('Dry roasted peanuts, sea salt.');
    expect(extractIngredients('Ingredients: Oats, honey, almonds.\nContains: tree nuts. May contain peanuts.\nNutrition Facts Serving size 1 bar (40g)')).toBe('Oats, honey, almonds. Contains: tree nuts. May contain peanuts.');
    expect(extractIngredients('whole grain oats, sugar, salt')).toBe('whole grain oats, sugar, salt');
  });
  it('does not strip real ingredients that share a word with the panel', () => {
    const list = extractIngredients('INGREDIENTS: WATER, SODIUM NITRITE, CALCIUM CARBONATE, IRON, PEA PROTEIN, VITAMIN D3, TOTAL 2% OR LESS OF SALT.');
    expect(list).toBe('WATER, SODIUM NITRITE, CALCIUM CARBONATE, IRON, PEA PROTEIN, VITAMIN D3, TOTAL 2% OR LESS OF SALT.');
  });
});

describe('allergen statements at the end of a label', () => {
  it('keeps "may contain" and facility statements that follow "Contains:"', () => {
    const raw = 'INGREDIENTS: ROASTED PEANUTS, SUGAR, SALT.\nCONTAINS: PEANUTS. MAY CONTAIN WHEAT.\nMade in a facility that also processes tree nuts.\nDistributed by Example Foods, Springfield.';
    expect(extractIngredients(raw)).toBe('ROASTED PEANUTS, SUGAR, SALT. CONTAINS: PEANUTS. MAY CONTAIN WHEAT. Made in a facility that also processes tree nuts.');
  });
  it('keeps a lone "may contain" statement and stops before what follows', () => {
    expect(extractIngredients('Ingredients: Oats, honey. May contain peanuts and wheat. Best by date on lid. Net Wt 12 oz')).toBe('Oats, honey. May contain peanuts and wheat.');
    expect(extractIngredients('Ingredients: Oats, honey. Contains: tree nuts')).toBe('Oats, honey. Contains: tree nuts');
  });
});

describe('preparing a label photo for reading', () => {
  it('reduces huge photos, enlarges small parts, and leaves the rest alone', async () => {
    const { scaleFor, LONGEST_SIDE } = await import('../src/lib/ocr.js');
    expect(scaleFor(4032, 3024)).toBeCloseTo(LONGEST_SIDE.max / 4032);
    expect(scaleFor(1179, 2556)).toBe(1);
    expect(scaleFor(719, 414)).toBeCloseTo(LONGEST_SIDE.min / 719);
    expect(scaleFor(200, 100)).toBe(LONGEST_SIDE.maxEnlarge);
  });
});

describe('sharing corrections', () => {
  const pizza = {
    code: '0072180501356', name: 'Stuffed Pepperoni Pizza', brand: 'Red Baron', image: 'https://images.openfoodfacts.org/images/products/007/218/050/1356/front_en.3.200.jpg',
    quantity: '22.75 oz', ingredientsText: 'Enriched flour, water, mozzarella cheese, pepperoni (pork, salt, sodium nitrite). Contains: wheat, milk.',
    allergensTags: ['gluten'], tracesTags: [], labelsTags: [], categoriesTags: ['meals', 'pizzas'],
    per100: { sugars: 3.9, sodiumMg: 589, satFat: 7, fiber: 1.6 }, perServing: { sugars: 5, sodiumMg: 760, satFat: 9, fiber: 2 },
    servingG: 129, kind: 'food', isProtein: false, source: 'label', corrects: 'off', savedAt: 1000,
  };
  const bar = { code: '123456789012', name: 'Oat Bar', ingredientsText: 'Oats, honey.', kind: 'food', source: 'label', corrects: null, savedAt: 500 };

  it('exports product details only, and reads the same file back', () => {
    const file = exportCorrections({ [pizza.code]: pizza, [bar.code]: bar }, Date.UTC(2026, 11, 18));
    expect(file).toMatchObject({ app: 'family-food-scanner', kind: 'corrections', format: 1, exportedAt: '2026-12-18T00:00:00.000Z' });
    expect(file.corrections.map((c) => c.name)).toEqual(['Oat Bar', 'Stuffed Pepperoni Pizza']);
    expect(JSON.stringify(file)).not.toMatch(/allergies|history|settings|theme/);
    const back = readCorrectionsFile(JSON.stringify(file));
    expect(back).toMatchObject({ ok: true, skipped: 0 });
    expect(back.corrections.find((c) => c.code === pizza.code)).toMatchObject({ name: pizza.name, brand: 'Red Baron', servingG: 129, corrects: 'off', source: 'label', image: pizza.image });
    // A shared correction scores the same on the other phone.
    const there = back.corrections.find((c) => c.code === pizza.code);
    expect(analyze(there, none).health.score).toBe(analyze(pizza, none).health.score);
    expect(exportFileName(Date.UTC(2026, 11, 18))).toBe('food-scanner-corrections-2026-12-18.json');
  });
  it('writes them as plain text for a message', () => {
    const text = correctionsText({ [pizza.code]: pizza, [bar.code]: bar });
    expect(text).toContain('Red Baron Stuffed Pepperoni Pizza (barcode 0072180501356)\nCorrects the database entry.\nIngredients: Enriched flour');
    expect(text).toContain('Per serving: serving 129 g, sugars 5 g, sodium 760 mg, saturated fat 9 g, fiber 2 g');
    expect(text).toContain('Oat Bar (barcode 123456789012)\nNot in the database.');
  });
  it('refuses files that are not corrections, and drops entries it cannot trust', () => {
    expect(readCorrectionsFile('not json')).toMatchObject({ ok: false });
    expect(readCorrectionsFile(JSON.stringify({ app: 'other', corrections: [] }))).toMatchObject({ ok: false });
    expect(readCorrectionsFile(JSON.stringify({ app: 'family-food-scanner', kind: 'corrections', format: 99, corrections: [] })).error).toMatch(/newer version/);
    const odd = { app: 'family-food-scanner', kind: 'corrections', format: 1, corrections: [
      { ...pizza, image: 'https://example.org/track.gif', extra: '<script>', per100: { sugars: 'lots', sodiumMg: -5 }, allergensTags: ['gluten', { bad: 1 }] },
      { code: 'abc', name: 'No barcode', ingredientsText: 'x' }, { code: '123456789012', name: 'No ingredients' }, 'nonsense',
    ] };
    const read = readCorrectionsFile(JSON.stringify(odd));
    expect(read).toMatchObject({ ok: true, skipped: 3 });
    expect(read.corrections[0]).toMatchObject({ image: '', allergensTags: ['gluten'] });
    expect(read.corrections[0].per100).toMatchObject({ sugars: null, sodiumMg: null });
    expect(read.corrections[0].extra).toBeUndefined();
  });
  it('merges by keeping the newer of two versions, and the phone\'s own on a tie', () => {
    const mine = { [pizza.code]: pizza };
    const newer = { ...cleanCorrection(pizza), name: 'Newer', savedAt: 2000 };
    const older = { ...cleanCorrection(pizza), name: 'Older', savedAt: 10 };
    const same = { ...cleanCorrection(pizza), name: 'Same age', savedAt: 1000 };
    expect(mergeCorrections(mine, [newer, cleanCorrection(bar)])).toMatchObject({ added: 1, updated: 1, kept: 0 });
    expect(mergeCorrections(mine, [newer]).custom[pizza.code].name).toBe('Newer');
    expect(mergeCorrections(mine, [older])).toMatchObject({ added: 0, updated: 0, kept: 1 });
    expect(mergeCorrections(mine, [same]).custom[pizza.code].name).toBe('Stuffed Pepperoni Pizza');
    expect(mine[pizza.code].name).toBe('Stuffed Pepperoni Pizza');
  });
});

describe('carbohydrate quality for grain foods', () => {
  const grain = (over) => ({ ...fx.granolaBar, name: 'Bread', brand: '', categoriesTags: ['breads'], kind: 'food', novaGroup: 3, additivesTags: [], ...over });
  const white = grain({ ingredientsText: 'Enriched wheat flour, water, sugar, yeast, salt.', per100: { sugars: 5, sodiumMg: 490, satFat: 0.7, fiber: 2.7, protein: 9, kcal: 265, fat: 3.2, carbs: 49 } });
  const whole = grain({ ingredientsText: 'Whole wheat flour, water, sugar, yeast, salt.', per100: { sugars: 5, sodiumMg: 490, satFat: 0.7, fiber: 6, protein: 12, kcal: 250, fat: 3.5, carbs: 43 } });
  const row = (p, id) => (health(p).parts.nutrition.rows || []).find((r) => r.id === id);

  it('judges the fiber of a grain food against its carbohydrate', () => {
    expect(row(white, 'carbQuality').value).toBeCloseTo(0.55, 2);
    expect(row(white, 'carbQuality').level).toBe('medium');
    expect(row(white, 'fiber')).toBeUndefined();
    expect(row(whole, 'carbQuality').level).toBe('high');
    expect(health(whole).parts.nutrition.points).toBeGreaterThan(health(white).parts.nutrition.points);
  });

  it('gives a refined grain food no fiber points at half the whole-wheat ratio or less', () => {
    const pretzels = (fiber) => grain({ name: 'Pretzels', ingredientsText: 'Enriched wheat flour, salt, malt, yeast.', per100: { sugars: 2, sodiumMg: 400, satFat: 0.5, fiber, protein: 10, kcal: 380, fat: 3, carbs: 80 } });
    expect(health(pretzels(3)).parts.nutrition.points).toBe(health(pretzels(0)).parts.nutrition.points);
    expect(row(pretzels(3), 'carbQuality').level).toBe('low');
  });

  it('never scores the amount of carbohydrate itself', () => {
    const lentils = (carbs) => grain({ name: 'Lentils', categoriesTags: ['legumes'], novaGroup: 1, ingredientsText: 'Lentils.', per100: { sugars: 2, sodiumMg: 6, satFat: 0.2, fiber: 11, protein: 25, kcal: 350, fat: 1, carbs } });
    expect(health(lentils(60)).score).toBe(health(lentils(20)).score);
    expect(row(lentils(60), 'carbQuality')).toBeUndefined();
    expect(row(lentils(60), 'fiberKcal')).toBeDefined();
    expect(health(lentils(60)).parts.nutrition.details.join(' ')).toMatch(/Total carbohydrate: 60 g per 100 g\. Shown for information, not scored\./);
  });

  it('leaves fruit, sweets, drinks and mixed dishes on the plain fiber line', () => {
    const raisins = grain({ name: 'Raisins', ingredientsText: 'Raisins.', per100: { sugars: 65, fiber: 3.7, protein: 3, kcal: 300, fat: 0.5, carbs: 79 } });
    const gummies = grain({ name: 'Fruit snacks', ingredientsText: 'Corn syrup, sugar, modified corn starch, apple puree.', per100: { sugars: 50, fiber: 0, protein: 4, kcal: 350, fat: 0, carbs: 82 } });
    const yogurt = grain({ name: 'Vanilla yogurt', ingredientsText: 'Cultured nonfat milk, cane sugar, corn starch.', per100: { sugars: 9, fiber: 0.5, protein: 8, kcal: 80, fat: 0, carbs: 11 } });
    const pizza = grain({ name: 'Pizza', ingredientsText: 'Enriched wheat flour, water, mozzarella cheese, tomato paste.', per100: { sugars: 4, fiber: 1.5, protein: 11.5, kcal: 270, fat: 13, carbs: 27 } });
    const oatDrink = grain({ name: 'Oat drink', kind: 'drink', ingredientsText: 'Water, oats, salt.', per100: { sugars: 3, fiber: 0.8, protein: 1, kcal: 45, fat: 1.5, carbs: 7 } });
    for (const p of [raisins, gummies, yogurt, pizza, oatDrink]) expect(row(p, 'carbQuality'), p.name).toBeUndefined();
  });

  it('counts gluten-free oats as a grain, and falls back on the category without an ingredient list', () => {
    const oats = grain({ name: 'Oats', ingredientsText: 'Sprouted organic gluten-free oats.', per100: { sugars: 1, fiber: 11.5, protein: 13, kcal: 380, fat: 7, carbs: 65 } });
    expect(row(oats, 'carbQuality').level).toBe('high');
    const noList = grain({ ingredientsText: '', categoriesTags: ['breakfast-cereals'], per100: white.per100 });
    expect(row(noList, 'carbQuality')).toBeDefined();
    expect(row(grain({ ingredientsText: '', categoriesTags: ['dried-fruits'], per100: white.per100 }), 'carbQuality')).toBeUndefined();
  });

  it('needs the calories, or the fat and protein to work them out', () => {
    const { kcal, ...rest } = white.per100;
    expect(row(grain({ ingredientsText: white.ingredientsText, per100: rest }), 'carbQuality')).toBeDefined();
    const { fat, ...bare } = rest;
    expect(row(grain({ ingredientsText: white.ingredientsText, per100: bare }), 'carbQuality')).toBeUndefined();
  });
});

describe('reading a Nutrition Facts panel', () => {
  const read = async (text) => (await import('../src/lib/panel-text.js')).extractNutrition(text);
  const panel = `Nutrition Facts\n4 servings per container\nServing size 1/4 pizza (130g)\nAmount per serving\nCalories 350\n% Daily Value*\nTotal Fat 17g 22%\nSaturated Fat 9g 43%\nTrans Fat 0g\nCholesterol 40mg 13%\nSodium 760mg 33%\nTotal Carbohydrate 35g 13%\nDietary Fiber 2g 7%\nTotal Sugars 5g\nIncludes 1g Added Sugars 2%\nProtein 15g\nVitamin D 0mcg 0%\nCalcium 280mg 20%\n* The % Daily Value tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.`;

  it('reads every number of a cleanly read panel, with nothing to doubt', async () => {
    const r = await read(panel);
    expect(r.values).toEqual({ servingG: 130, kcal: 350, fat: 17, satFat: 9, sodiumMg: 760, carbs: 35, fiber: 2, sugars: 5, addedSugars: 1, protein: 15 });
    expect(r.servingUnit).toBe('g');
    expect(r.count).toBe(9);
    expect(r.doubts).toEqual({});
  });

  it('untangles a "g" read as 9, and letters read for digits, using the % Daily Value', async () => {
    const r = await read('Serving size 2/3 cup (55g)\nCalories 230\nTotal Fat 89 10%\nSaturated Fat lg 5%\nTrans Fat Og\nSodium 160mg 7%\nTotal Carbohydrate 379 13%\nDietary Fiber 4g 14%\nTotal Sugars 12g\nIncludes 10g Added Sugars 20%\nProtein 39');
    expect(r.values).toMatchObject({ fat: 8, satFat: 1, carbs: 37, protein: 3, sodiumMg: 160 });
    // Protein has no % beside it, but the calories add up with 3 g and not with 39 g.
    expect(r.doubts).toEqual({});
  });

  it('marks a number it could not confirm, and says why', async () => {
    const r = await read('Serving size 1 bar (40g)\nCalories 190\nTotal Fat 7g 9%\nSodium 150mg 7%\nTotal Carbohydrate 23g 8%\nDietary Fiber 2g 1%\nTotal Sugars 59\nProtein 10g');
    expect(r.values.fiber).toBe(2);
    expect(r.doubts.fiber).toMatch(/1% Daily Value/);
    // "59" can only be 5 g: 59 g of sugar would be more than the 23 g of carbohydrate.
    expect(r.values.sugars).toBe(5);
    expect(Object.keys(r.doubts)).toEqual(['fiber']);
    // With nothing to settle it, the likelier reading is used and marked.
    const alone = await read('Serving size 1 bar (60g)\nTotal Sugars 129');
    expect(alone.values.sugars).toBe(12);
    expect(alone.doubts.sugars).toMatch(/hard to read|unit/);
  });

  it('settles a "g" that was read twice, as in "169g", against the serving weight and the calories', async () => {
    const peanut = await read('Serving size 2 Thsp (329)\nCalories 190\nTotal Fat 169g\nSaturated Fat 3g\nSodium 140mg\nTotal Carbohydrate 7g\nDietary Fiber 2g\nTotal Sugars 3g\nIncludes 2g Added Sugars\nProtein 7g');
    expect(peanut.values).toEqual({ servingG: 32, kcal: 190, fat: 16, satFat: 3, sodiumMg: 140, carbs: 7, fiber: 2, sugars: 3, addedSugars: 2, protein: 7 });
    expect(peanut.doubts).toEqual({});
    const chili = await read('Serving size 1 cup (2459)\nCalories 290\nTotal Fat 9g 12%\nSaturated Fat 3.59 18%\nSodium 990mg 43%\nTotal Carbohydrate 31g 11%\nDietary Fiber 9g\nTotal Sugars 69g\nIncludes Og Added Sugars\nProtein 199g');
    expect(chili.values).toEqual({ servingG: 245, kcal: 290, fat: 9, satFat: 3.5, sodiumMg: 990, carbs: 31, fiber: 9, sugars: 6, addedSugars: 0, protein: 19 });
    expect(chili.doubts).toEqual({});
  });

  it('marks calories misread by one digit, and everything when only a few numbers were read', async () => {
    const pizza = await read(panel.replace('Calories 350', 'Calories 390'));
    expect(pizza.doubts.kcal).toMatch(/come to about 350/);
    const blurry = await read('Nutrition\nFacts\nSatur ate § at 3 5g 18%\netary Fiber 9g Iw\nProtein 15g');
    expect(blurry.hardToRead).toBe(true);
    expect(Object.keys(blurry.doubts).sort()).toEqual(['fiber', 'protein']);
    expect((await read(panel)).hardToRead).toBe(false);
  });

  it('reads a serving size whose words wrapped onto two lines', async () => {
    expect((await read('Serving 2/3 cup\nsize (559)\nAmount per serving\ncalories230\nTotal Fat 8g 10%')).values).toMatchObject({ servingG: 55, kcal: 230, fat: 8 });
    expect((await read('Amount per serving\nCalories 230\nTotal Fat 8g 10%')).values.servingG).toBe(null);
    const wrapped = await read('Total Sugars 12g\nIncludes 10g 20%\nAdded Sugars\nProtein 3g');
    expect(wrapped.values.addedSugars).toBe(10);
    // As read from a blurry photo after sharpening: the point of "3.5g" lost, amounts wrapped, the g read as 9.
    const blurry = await read('Serving 1cup\nsize (2459)\nCalories290\nSaturated Fat 359 18%\nSodium 990mg 43%\nTotal Carbohydrate 11%\n319\nDwetary Fiber 9g 32%\nTotal Sugars 69\nIncludes Og Added 0%\nSugars 00000\nProtein 199');
    expect(blurry.values).toMatchObject({ servingG: 245, kcal: 290, satFat: 3.5, sodiumMg: 990, carbs: 31, fiber: 9, sugars: 6, addedSugars: 0 });
    expect(blurry.doubts.satFat).toBeUndefined();
    expect(blurry.doubts.sugars).toBeUndefined();
  });

  it('marks a part that is bigger than its whole, and calories that do not add up', async () => {
    const r = await read('Serving size 30g\nCalories 400\nTotal Fat 2g\nSaturated Fat 8g\nTotal Carbohydrate 20g\nTotal Sugars 25g\nProtein 3g');
    expect(r.doubts.satFat).toMatch(/higher than the total fat/);
    expect(r.doubts.sugars).toMatch(/higher than the total carbohydrate/);
    expect(r.doubts.kcal).toMatch(/come to about/);
  });

  it('reads a drink in millilitres, an older label, and "less than" amounts', async () => {
    const soda = await read('Serving size 1 can (355 mL)\nCalories 140\nTotal Fat 0g 0%\nSodium 45mg 2%\nTotal Carbohydrate 39g 14%\nTotal Sugars 39g\nIncludes 39g Added Sugars 78%\nProtein 0g');
    expect(soda.servingUnit).toBe('ml');
    expect(soda.values).toMatchObject({ servingG: 355, sugars: 39, addedSugars: 39, satFat: null, fiber: null });
    const old = await read('Serving Size 1 cup (228g)\nCalories 250 Calories from Fat 110\nTotal Fat 12g 18%\nSaturated Fat 3g 15%\nSodium 470mg 20%\nTotal Carbohydrate 31g 10%\nDietary Fiber 0g 0%\nSugars 5g\nProtein 5g\n* Percent Daily Values are based on a 2,000 calorie diet.');
    expect(old.values).toMatchObject({ kcal: 250, fat: 12, carbs: 31, sugars: 5, addedSugars: null });
    expect(old.doubts).toEqual({});
    expect((await read('Calories 10\nTotal Fat 0g\nDietary Fiber <1g\nProtein less than 1g')).values).toMatchObject({ fiber: 0.5, protein: 0.5 });
  });

  it('finds no numbers in an ingredient list that happens to use the same words', async () => {
    const { extractNutrition, hasPanel } = await import('../src/lib/panel-text.js');
    const list = 'INGREDIENTS: WHEY PROTEIN ISOLATE, SODIUM NITRITE, DIETARY FIBER (OAT), TOTAL FAT FREE MILK, SUGARS.';
    expect(extractNutrition(list).count).toBe(0);
    expect(hasPanel(list)).toBe(false);
    expect(hasPanel(panel)).toBe(true);
  });

  it('reads the numbers out of a real screenshot where the panel and the ingredients ran together', async () => {
    const r = await read(readFileSync(new URL('./label-screenshot.txt', import.meta.url), 'utf8'));
    expect(r.values).toMatchObject({ kcal: 350, fat: 17, satFat: 9, sodiumMg: 760, carbs: 35, fiber: 2, sugars: 5, addedSugars: 1, protein: 15 });
  });
});

describe('reading a narrow Nutrition Facts panel', () => {
  it('takes an amount that wrapped onto the next line, not the % left beside the label', async () => {
    const { extractNutrition } = await import('../src/lib/panel-text.js');
    const r = extractNutrition('Serving\nsize 1 cup\n(245g)\nCalories 290\nTotal Fat 9g 12%\nSaturated Fat 3.5g 18%\nSodium 990mg 43%\nTotal Carbohydrate 11%\n31g\nDietary Fiber 9g 32%\nTotal Sugars 6g\nIncludes 0g Added\nSugars 0%\nProtein 19g');
    expect(r.values).toEqual({ servingG: 245, kcal: 290, fat: 9, satFat: 3.5, sodiumMg: 990, carbs: 31, fiber: 9, sugars: 6, addedSugars: 0, protein: 19 });
    expect(r.doubts).toEqual({});
  });
});

describe('two readings of one Nutrition Facts photo', () => {
  const lines = (o) => `Serving size 1 cup (${o.serving ?? '245g'})\nCalories ${o.kcal ?? 290}\nTotal Fat ${o.fat ?? '9g 12%'}\nSaturated Fat 3.5g 18%\nSodium ${o.sodium ?? '990mg 43%'}\nTotal Carbohydrate 31g 11%\nDietary Fiber 9g 32%\nTotal Sugars 6g\nIncludes 0g Added Sugars 0%\nProtein ${o.protein ?? '19g'}`;
  const both = async (a, b) => (await import('../src/lib/panel-text.js')).extractNutrition(a, b);

  it('lets a confirmed number from one reading replace a doubted one from the other', async () => {
    const r = await both(lines({ kcal: 390 }), lines({}));
    expect(r.values.kcal).toBe(290);
    expect(r.doubts).toEqual({});
  });

  it('fills a gap in one reading from the other', async () => {
    const r = await both(lines({}).replace(/Sodium[^\n]*\n/, 'Sodvwum P90mg a%\n'), lines({}).replace(/Total Fat[^\n]*\n/, 'TowlFatdy 1am\n'));
    expect(r.values).toMatchObject({ fat: 9, sodiumMg: 990 });
    expect(r.count).toBe(9);
  });

  it('marks a number the two readings disagree on when nothing settles it', async () => {
    const r = await both(lines({ sodium: '990mg' }), lines({ sodium: '390mg' }));
    expect(r.doubts.sodiumMg).toMatch(/two readings of the photo gave 990 and 390|two readings of the photo gave 390 and 990/);
  });

  it('does not let a poor reading overrule a fuller one', async () => {
    const r = await both('Nutrition\nFacts\netary Fiber 9g Iw\nProtein 15g', lines({ fat: 'x', protein: '199' }));
    expect(r.values.protein).toBe(19);
    expect(r.doubts.protein).toMatch(/two readings/);
  });

  it('asks for a second look only when the first reading left something open', async () => {
    const { isSettled } = await import('../src/lib/panel-text.js');
    expect(isSettled(lines({}))).toBe(true);
    expect(isSettled(lines({ kcal: 390 }))).toBe(false);
    expect(isSettled(lines({}).replace(/Protein[^\n]*/, ''))).toBe(false);
    expect(isSettled(lines({}).replace(/Serving size[^\n]*\n/, ''))).toBe(false);
  });
});

describe('sharpening a picture before a second reading', () => {
  it('makes an edge steeper and leaves flat areas alone', async () => {
    const { sharpenGrey } = await import('../src/lib/ocr.js');
    const w = 20, h = 6;
    const grey = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grey[y * w + x] = x < 8 ? 60 : x < 12 ? 60 + (x - 7) * 30 : 180;
    const before = Array.from(grey.slice(0, w));
    sharpenGrey(grey, w, h, 2, 2);
    expect(grey[0]).toBeCloseTo(60, 0);
    expect(grey[19]).toBeCloseTo(180, 0);
    expect(grey[7]).toBeLessThan(before[7]);
    expect(grey[12]).toBeGreaterThan(before[12]);
  });
});

describe('the three parts of the health score', () => {
  const food = (over) => ({ ...fx.oats, name: 'Food', brand: '', categoriesTags: [], kind: 'food', novaGroup: null, additivesTags: [], servingG: 40, ...over });
  const part = (p, name) => health(p).parts[name];
  const beans = food({ name: 'Black beans', servingG: 130, ingredientsText: 'Black beans, water, salt.', per100: { sugars: 0.5, sodiumMg: 110, satFat: 0.1, fiber: 4.9, protein: 6.6, kcal: 107, fat: 0.4, carbs: 19 } });

  it('weighs nutrition 45, processing 40 and additives 15, and nothing else', () => {
    const h = health(beans);
    // Listed in the order they are shown: nutrition, which carries the most points, comes first.
    expect(Object.keys(h.parts)).toEqual(['nutrition', 'processing', 'additives']);
    expect([h.parts.nutrition.max, h.parts.processing.max, h.parts.additives.max]).toEqual([45, 40, 15]);
    expect(h.score).toBe(h.parts.nutrition.points + h.parts.processing.points + h.parts.additives.points);
  });

  it('calls a score Excellent from 80', async () => {
    const { bandFor } = await import('../src/lib/score.js');
    expect([bandFor(80).id, bandFor(79).id, bandFor(50).id, bandFor(49).id, bandFor(24).id]).toEqual(['excellent', 'good', 'good', 'poor', 'bad']);
  });

  describe('processing', () => {
    it('starts a whole food at 40 and one with salt, sugar or oil at 32', () => {
      expect(part(food({ ingredientsText: 'Lentils.' }), 'processing').points).toBe(40);
      expect(part(food({ ingredientsText: 'Milk, cultures.' }), 'processing').points).toBe(40);
      expect(part(beans, 'processing').points).toBe(32);
      expect(part(food({ ingredientsText: 'Potatoes, sunflower oil.' }), 'processing').points).toBe(32);
    });

    it('counts a cooking ingredient, and a food made mainly from a refined grain, as processed', () => {
      expect(part(food({ ingredientsText: 'Cane sugar.' }), 'processing')).toMatchObject({ points: 32, whole: false });
      const white = part(food({ ingredientsText: 'Semolina (wheat), durum wheat flour.' }), 'processing');
      expect(white).toMatchObject({ points: 32, whole: false });
      expect(white.rows[0].lines[0].sub).toBe('its main ingredient is a refined grain');
      expect(part(food({ ingredientsText: 'Jasmine rice.' }), 'processing').points).toBe(32);
      for (const list of ['Whole grain durum wheat flour.', 'Brown rice.', 'Whole grain oats.', 'Sprouted wheat, water.']) expect(part(food({ ingredientsText: list }), 'processing').points, list).toBe(40);
      // A drink is not a grain food: rice in a rice drink does not make it refined.
      expect(part(food({ kind: 'drink', ingredientsText: 'Water, rice.' }), 'processing').points).toBe(40);
    });

    it('takes 8 points for an industrial ingredient and 4 for one taken out of an ordinary food', () => {
      const bread = (extra) => part(food({ ingredientsText: `Whole wheat flour, water, yeast, salt${extra}.` }), 'processing').points;
      expect(bread('')).toBe(32);
      expect(bread(', soy lecithin')).toBe(24);
      expect(bread(', wheat gluten')).toBe(28);
      expect(bread(', wheat gluten, oat fiber')).toBe(24);
      expect(bread(', natural flavor, soy lecithin, monoglycerides, datem')).toBe(0);
      expect(bread(', natural flavor, soy lecithin, monoglycerides, datem, guar gum')).toBe(0);
    });

    it('knows the wider list: milk parts, added fibers, gelling agents, phosphates and glazes', () => {
      const found = (list) => part(food({ ingredientsText: list }), 'processing').industrial;
      expect(found('Oats, whey, lactose, inulin, pectin, gelatin, dipotassium phosphate, confectioner\'s glaze.')).toEqual(['whey', 'lactose', 'inulin', 'pectin', 'gelatin', 'dipotassium phosphate', 'confectioner\'s glaze']);
      // Ordinary things that share a word with them.
      expect(found('Gluten-free oats, milk, calcium carbonate, monocalcium phosphate, baking soda, enzymes, vinegar, caramel.')).toEqual([]);
    });

    it('falls back on the database grouping when there is no ingredient list', () => {
      const p = part(food({ ingredientsText: '', novaGroup: 4, additivesTags: ['en:e330'] }), 'processing');
      expect(p).toMatchObject({ points: 16, estimated: true });
      expect(part(food({ ingredientsText: '', novaGroup: 1 }), 'processing').points).toBe(40);
      expect(part(food({ ingredientsText: '', novaGroup: null }), 'processing').available).toBe(false);
    });
  });

  describe('nutrition: what to limit', () => {
    it('gives nothing for sodium or saturated fat when a serving over 100 g passes the per-serving line', () => {
      const soup = (servingG) => food({ name: 'Soup', servingG, ingredientsText: 'Water, chicken, noodles, salt.', per100: { sugars: 0.5, sodiumMg: 360, satFat: 0.4, fiber: 0.4, protein: 2.5, kcal: 40, fat: 1, carbs: 5 } });
      const cup = part(soup(100), 'nutrition');
      const can = part(soup(300), 'nutrition');
      expect(can.points).toBeLessThan(cup.points);
      expect(can.details.join(' ')).toMatch(/Sodium: 360 mg per 100 g \(1080 mg in a serving, over the 720 mg line: no points\)/);
      expect(can.rows.find((r) => r.id === 'sodium').points).toBe(0);
      expect(cup.details.join(' ')).not.toMatch(/in a serving, over/);
      const lasagna = part(food({ servingG: 250, ingredientsText: 'Pasta, beef, cheese, tomatoes.', per100: { sugars: 3, sodiumMg: 200, satFat: 3, fiber: 1, protein: 8, kcal: 150, fat: 7, carbs: 13 } }), 'nutrition');
      expect(lasagna.details.join(' ')).toMatch(/7\.5 g in a serving, over the 6 g line: no points/);
    });

    it('lets sugar carry most of the points in a drink, and does not score fiber there', () => {
      const drink = (sugars) => food({ kind: 'drink', servingG: 240, ingredientsText: 'Water, sugar.', per100: { sugars, sodiumMg: 5, satFat: 0, protein: 0, kcal: sugars * 4, fat: 0, carbs: sugars } });
      const limit = (p) => part(p, 'nutrition').rows.find((r) => r.kind === 'head' && r.text === 'To limit').points;
      expect(limit(drink(2))).toBe(30);
      expect(limit(drink(12))).toBe(10);
    });

    it('gives a drink sweetened without sugar half the sugar points at most', () => {
      const cola = (list, per100) => food({ kind: 'drink', servingG: 355, ingredientsText: list, per100: { sodiumMg: 10, satFat: 0, protein: 0, fat: 0, ...per100 } });
      const limit = (p) => part(p, 'nutrition').rows.find((r) => r.kind === 'head' && r.text === 'To limit').points;
      const diet = cola('Carbonated water, caramel color, aspartame, natural flavors.', { sugars: 0, kcal: 0, carbs: 0 });
      expect(limit(diet)).toBe(20);
      expect(part(diet, 'nutrition').details.join(' ')).toMatch(/Sweetened without sugar, so half the points at most/);
      expect(part(diet, 'nutrition').rows.find((r) => r.id === 'sugar')).toMatchObject({ points: 10, worth: 20 });
      // The same drink with the sugar line left off the label, or no numbers but calories.
      expect(limit(cola('Carbonated water, caramel color, aspartame, natural flavors.', { kcal: 0, carbs: 0 }))).toBe(20);
      expect(limit(cola('Carbonated water, caramel color, aspartame, natural flavors.', { kcal: 0 }))).toBe(20);
      // Sugar and a sweetener together: the real sugar still counts in full.
      expect(limit(cola('Carbonated water, sugar, sucralose, natural flavors.', { sugars: 11, kcal: 44, carbs: 11 }))).toBeLessThanOrEqual(12);
      // Plain sparkling water is not affected, and caramel color is not a sweetener.
      expect(limit(cola('Carbonated water.', { sugars: 0, kcal: 0, carbs: 0 }))).toBe(30);
      expect(limit(cola('Carbonated water, caramel color.', { sugars: 0, kcal: 0, carbs: 0 }))).toBe(30);
    });

    it('does not score nutrition at all without sugar, sodium or saturated fat numbers', () => {
      const p = part(food({ ingredientsText: 'Whole grain oats, sugar.', per100: { fiber: 9, protein: 12, kcal: 380, fat: 6, carbs: 70 } }), 'nutrition');
      expect(p.available).toBe(false);
    });
  });

  describe('nutrition: what the food gives', () => {
    const value = (p) => part(p, 'nutrition').rows.find((r) => r.kind === 'head' && r.text === 'What it gives').points;

    it('gives beans every value point and cookies almost none', () => {
      expect(value(beans)).toBe(15);
      const cookies = food({ servingG: 34, ingredientsText: 'Unbleached enriched flour, sugar, palm oil, cocoa.', per100: { sugars: 41, sodiumMg: 380, satFat: 6, fiber: 2.9, protein: 2.9, kcal: 471, fat: 20, carbs: 73 } });
      expect(value(cookies)).toBeLessThanOrEqual(1);
    });

    it('asks a serving to hold a worthwhile amount, so watery foods are not flattered', () => {
      const broth = (servingG) => food({ servingG, ingredientsText: 'Water, chicken, carrots, salt.', per100: { sugars: 0.3, sodiumMg: 150, satFat: 0.1, fiber: 0.4, protein: 1.2, kcal: 20, fat: 0.4, carbs: 2 } });
      const small = part(broth(120), 'nutrition');
      expect(small.details.join(' ')).toMatch(/Fiber for its calories: 2 g per 100 kcal \(only 0\.5 g in a serving\)/);
      expect(small.details.join(' ')).toMatch(/Protein for its calories: 6 g per 100 kcal \(only 1\.4 g in a serving\)/);
      expect(value(broth(120))).toBeLessThan(value(broth(600)));
      // With no serving size there is nothing to check against.
      expect(part(broth(null), 'nutrition').details.join(' ')).not.toMatch(/in a serving/);
    });

    it('counts calories per 100 g against foods with something added, and exempts plain foods and nuts', () => {
      const density = (p) => part(p, 'nutrition').rows.find((r) => r.id === 'density');
      const chips = food({ servingG: 28, ingredientsText: 'Potatoes, vegetable oil, salt.', per100: { sugars: 0.5, sodiumMg: 530, satFat: 5, fiber: 3.5, protein: 7, kcal: 536, fat: 35, carbs: 53 } });
      expect(density(chips)).toMatchObject({ kind: 'scale', value: 536, level: 'high', better: 'less', points: 0 });
      const rice = food({ servingG: 45, ingredientsText: 'Jasmine rice.', per100: { sugars: 0, sodiumMg: 0, satFat: 0, fiber: 0.6, protein: 7, kcal: 360, fat: 0.6, carbs: 80 } });
      // Rice is a grain food, where calories are worth 2 of the 15 value points.
      expect(density(rice)).toMatchObject({ kind: 'line', text: 'Not counted against plain foods, nuts and seeds', points: 2, worth: 2 });
      const almonds = food({ servingG: 28, ingredientsText: 'Almonds, sea salt.', per100: { sugars: 4, sodiumMg: 300, satFat: 3.8, fiber: 12, protein: 21, kcal: 600, fat: 52, carbs: 21 } });
      expect(density(almonds).kind).toBe('line');
    });

    it('weighs fiber more for a grain food, judged against its carbohydrate', () => {
      const bread = (fiber, list) => food({ servingG: 45, ingredientsText: list, per100: { sugars: 4, sodiumMg: 400, satFat: 0.5, fiber, protein: 9, kcal: 250, fat: 3, carbs: 46 } });
      const white = bread(2.2, 'Enriched wheat flour, water, yeast, salt.');
      const whole = bread(7, 'Whole wheat flour, water, yeast, salt.');
      expect(value(whole) - value(white)).toBeGreaterThanOrEqual(9);
      expect(part(whole, 'nutrition').rows.find((r) => r.id === 'carbQuality')).toMatchObject({ label: 'Fiber for its carbohydrate', points: 10, worth: 10 });
    });

    it('measures a drink against water', () => {
      const drink = (list, per100) => food({ kind: 'drink', servingG: 355, ingredientsText: list, per100: { sodiumMg: 5, satFat: 0, fat: 0, ...per100 } });
      expect(value(drink('Carbonated water, natural lime flavor.', { sugars: 0, kcal: 0, carbs: 0, protein: 0 }))).toBe(15);
      expect(value(drink('Carbonated water, aspartame.', { sugars: 0, kcal: 0, carbs: 0, protein: 0 }))).toBe(0);
      expect(value(drink('Carbonated water, sugar.', { sugars: 10.6, kcal: 42, carbs: 10.6, protein: 0 }))).toBe(0);
      expect(value(drink('Milk.', { sugars: 4.8, kcal: 61, carbs: 4.8, protein: 3.3, fat: 3.3, satFat: 1.9 }))).toBe(15);
      // Calories left off a sugary drink's entry do not make it calorie-free.
      expect(value(drink('Carbonated water, sugar.', { sugars: 10.6 }))).toBe(0);
    });

    it('falls back on the limit side alone when the calories cannot be known', () => {
      const p = part(food({ ingredientsText: 'Oats, sugar.', per100: { sugars: 10, sodiumMg: 100, satFat: 1 } }), 'nutrition');
      expect(p).toMatchObject({ available: true, estimated: true });
      // The limit side then stands for all 45 points, and its rows are scaled to match.
      expect(p.rows.filter((r) => r.kind === 'head').map((r) => [r.text, r.max])).toEqual([['To limit', 45]]);
      expect(p.rows.filter((r) => r.id).reduce((t, r) => t + r.worth, 0)).toBe(45);
      expect(p.rows.at(-1).text).toMatch(/Calories are not listed/);
    });
  });
});

describe('search lists with an allergy switched on', () => {
  const settingsFor = (allergies) => ({ allergies, penalties: {}, gut: { enabled: false, triggers: [] } });
  const peanutButter = { ...fx.naturalPB };
  const oats = { ...fx.oats };
  const mayContain = { ...fx.oats, code: 'x1', name: 'Granola', ingredientsText: 'Oats, honey. May contain peanuts.' };
  const noData = { ...fx.noData };

  it('leaves out what contains the allergen, and in strict mode what may contain it or has no data', async () => {
    const { splitByAllergy } = await import('../src/lib/ranking.js');
    const names = (rows) => rows.map((r) => r.product.name);
    const relaxed = splitByAllergy([peanutButter, oats, mayContain, noData].map((p) => analyze(p, settingsFor({ peanut: 'relaxed' }))));
    expect(names(relaxed.leftOut)).toEqual([peanutButter.name]);
    expect(names(relaxed.kept)).toEqual([oats.name, mayContain.name, noData.name]);
    const strict = splitByAllergy([peanutButter, oats, mayContain, noData].map((p) => analyze(p, settingsFor({ peanut: 'strict' }))));
    expect(names(strict.leftOut)).toEqual([peanutButter.name, mayContain.name, noData.name]);
    expect(names(strict.kept)).toEqual([oats.name]);
  });

  it('leaves nothing out when no allergy is switched on', async () => {
    const { splitByAllergy } = await import('../src/lib/ranking.js');
    const rows = [peanutButter, oats].map((p) => analyze(p, settingsFor({ peanut: 'off', gluten: 'off' })));
    expect(splitByAllergy(rows).leftOut).toEqual([]);
  });
});

describe('the reasons shown above the score', () => {
  const food = (over) => ({ ...fx.oats, name: 'Food', brand: '', categoriesTags: [], kind: 'food', novaGroup: null, additivesTags: [], servingG: 40, ...over });
  const reasons = (p, settings = none) => health(p, settings).reasons;
  const bar = food({ servingG: 68, ingredientsText: 'Organic brown rice syrup, organic rolled oats, soy protein isolate, organic cane sugar, organic oat fiber, natural flavors, soy lecithin, salt.', per100: { sugars: 30, addedSugars: 58.9, sodiumMg: 191, satFat: 2.9, fiber: 7.4, protein: 14.7, kcal: 368, fat: 8.8, carbs: 63.2 } });

  it('leads with the biggest losses, each with its number, then what is in the food\'s favor', () => {
    const r = reasons(bar);
    expect(r.map((x) => x.sign)).toEqual(['-', '-', '+', '+']);
    expect(r[0]).toEqual({ sign: '-', text: '4 industrial ingredients', detail: 'soy protein isolate, organic oat fiber, natural flavors, soy lecithin' });
    expect(r[1]).toEqual({ sign: '-', text: 'High in added sugar', detail: '58.9 g per 100 g' });
    // The gains are the two that earned the most points. 191 mg of sodium sits in the middle band and is not mentioned either way.
    expect(r.filter((x) => x.sign === '+').map((x) => x.text)).toEqual(['No additives of concern', 'Plenty of fiber for its carbohydrate']);
    expect(r.filter((x) => x.sign === '+').every((x) => x.detail === '')).toBe(true);
  });

  it('lists up to three faults and two gains for a low score, and invents nothing', () => {
    const junk = food({ ingredientsText: 'Sugar, enriched flour, palm oil, corn syrup, red 40, titanium dioxide, natural flavor, soy lecithin, salt.', per100: { sugars: 45, sodiumMg: 60, satFat: 9, fiber: 0.5, protein: 3, kcal: 480, fat: 22, carbs: 68 } });
    const r = reasons(junk);
    expect(health(junk).score).toBeLessThan(50);
    expect(r.map((x) => x.sign)).toEqual(['-', '-', '-', '+']);
    expect(r.at(-1)).toMatchObject({ sign: '+', text: 'Low in sodium' });
    // With nothing in its favor, nothing is invented.
    const worse = reasons({ ...junk, per100: { ...junk.per100, sodiumMg: 700 } });
    expect(worse.every((x) => x.sign === '-')).toBe(true);
  });

  it('says "high" only at or past the high line, and leads with the good on a food that scores well', () => {
    const pizza = food({ servingG: 123, ingredientsText: 'Wheat flour, tomatoes, mozzarella cheese, olive oil, sea salt, basil.', per100: { sugars: 3.3, sodiumMg: 439, satFat: 3.3, fiber: 1.6, protein: 8.1, kcal: 228, fat: 9.8, carbs: 25 } });
    const r = reasons(pizza);
    expect(health(pizza).score).toBeGreaterThanOrEqual(65);
    expect(r[0].sign).toBe('+');
    expect(r.filter((x) => x.sign === '-').length).toBeLessThanOrEqual(2);
    expect(r.find((x) => /sodium/.test(x.text))).toEqual({ sign: '-', text: 'Fairly high in sodium', detail: '439 mg per 100 g' });
    const salty = reasons({ ...pizza, servingG: 80, per100: { ...pizza.per100, sodiumMg: 650 } });
    expect(salty.find((x) => /sodium/.test(x.text)).text).toBe('High in sodium');
    // In a serving over 100 g that passes the per-serving line, it says so.
    expect(reasons({ ...pizza, per100: { ...pizza.per100, sodiumMg: 650 } }).find((x) => /sodium/.test(x.text)).text).toBe('A serving is high in sodium');
  });

  it('explains a Good score by what earned it, then the one or two things against it', () => {
    // A bar like the one that prompted this: decent numbers, two protein isolates, some saturated fat and sugar.
    const bar = food({ servingG: 65, ingredientsText: 'Organic brown rice syrup, organic almond butter, organic sprouted brown rice protein, organic pea protein, organic coconut, organic chocolate chips (organic cane sugar, organic cocoa), organic almonds.', per100: { sugars: 16.9, addedSugars: 9.2, sodiumMg: 54, satFat: 3.8, fiber: 4.6, protein: 16.9, kcal: 415, fat: 16.9, carbs: 49 } });
    const h = health(bar);
    expect(h.band.id).toBe('good');
    const r = h.reasons;
    const signs = r.map((x) => x.sign).join('');
    expect(signs).toMatch(/^\+{2,3}-{1,2}$/);
    // What earned the most points comes first, and it is more than one thing.
    expect(r.filter((x) => x.sign === '+').map((x) => x.text)).toEqual(expect.arrayContaining(['No additives of concern', 'Low in sodium']));
    expect(r.find((x) => x.sign === '-')).toMatchObject({ text: '2 industrial ingredients' });
    // The same food pushed into the Poor band leads with its faults instead.
    const worse = health({ ...bar, ingredientsText: `${bar.ingredientsText.slice(0, -1)}, natural flavors, soy lecithin, sucralose.` });
    expect(worse.score).toBeLessThan(50);
    expect(worse.reasons.map((x) => x.sign).join('')).toMatch(/^-{2,3}\+{1,2}$/);
  });

  it('says a whole food is one, and gives a plain good food only gains', () => {
    const r = reasons(food({ servingG: 130, ingredientsText: 'Lentils.', per100: { sugars: 1, sodiumMg: 5, satFat: 0.1, fiber: 8, protein: 9, kcal: 116, fat: 0.4, carbs: 20 } }));
    expect(r.every((x) => x.sign === '+')).toBe(true);
    expect(r[0]).toMatchObject({ text: 'A whole food' });
  });

  it('says once that a drink is sweetened without sugar, and names a flagged additive and a personal penalty', () => {
    const diet = food({ kind: 'drink', servingG: 355, ingredientsText: 'Carbonated water, caramel color, aspartame, natural flavors.', per100: { sugars: 0, sodiumMg: 10, satFat: 0, protein: 0, kcal: 0, fat: 0, carbs: 0 } });
    const texts = reasons(diet).map((x) => x.text);
    expect(texts.filter((t) => /^Sweetened/.test(t))).toEqual(['Sweetened without sugar']);
    expect(reasons(diet).find((x) => x.text === 'Sweetened without sugar').detail).toBe('against water, it has nothing to offer');
    // A sweetened drink that does give something, such as a protein shake, is not said to offer nothing.
    const shake = food({ kind: 'drink', servingG: 325, ingredientsText: 'Water, milk protein concentrate, sucralose, natural flavors.', per100: { sugars: 0.3, sodiumMg: 90, satFat: 0.2, protein: 9.2, kcal: 49, fat: 0.9, carbs: 1.5 } });
    expect(reasons(shake).find((x) => x.text === 'Sweetened without sugar').detail).toBe('so it earns half the sugar points at most');
    const hotdog = food({ ingredientsText: 'Beef, water, salt, sodium nitrite.', per100: { sugars: 0, sodiumMg: 950, satFat: 11, fiber: 0, protein: 12, kcal: 316, fat: 28, carbs: 3 } });
    expect(reasons(hotdog).map((x) => x.text)).toContain('Contains nitrites / nitrates');
    const oily = food({ ingredientsText: 'Potatoes, sunflower oil, salt.', per100: { sugars: 0.5, sodiumMg: 300, satFat: 1, fiber: 4, protein: 6, kcal: 500, fat: 30, carbs: 50 } });
    const mine = reasons(oily, { ...none, penalties: { seedOils: true } });
    expect(mine.find((x) => x.detail === 'a penalty you switched on')).toMatchObject({ sign: '-', text: 'Seed oils' });
  });
});

describe('whole numbers that add up', () => {
  it('rounds a list so that it sums to the rounded total', async () => {
    const { wholeNumbers } = await import('../src/lib/rows.js');
    expect(wholeNumbers([0, 8.5, 3.6])).toEqual([0, 8, 4]);
    expect(wholeNumbers([12.4, 12.4])).toEqual([13, 12]);
    expect(wholeNumbers([1.2, 1.2, 1.2], 4)).toEqual([2, 1, 1]);
    expect(wholeNumbers([14, 10, 6])).toEqual([14, 10, 6]);
  });
});

describe('topping up a category for an allergy', () => {
  it('asks the database for the same category without products that declare the allergen', async () => {
    const { searchCategoryWithout } = await import('../src/lib/off.js');
    const asked = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => { asked.push(new URL(url)); return { ok: true, status: 200, json: async () => ({ hits: [{ code: '9', product_name: 'Rice Bread', categories: ['en:breads'] }] }) }; };
    try {
      const found = await searchCategoryWithout('breads', ['en:gluten'], false, 150, undefined, 2026);
      expect(asked[0].searchParams.get('q')).toBe('categories:"en:breads" popularity_tags:("top-country-us-scans-2026" OR "top-country-us-scans-2025" OR "top-country-us-scans-2024") -allergens:("en:gluten")');
      expect(asked[0].searchParams.get('page_size')).toBe('150');
      expect(found.map((p) => p.name)).toEqual(['Rice Bread']);
      // Strict mode also leaves out products that say they may contain it.
      await searchCategoryWithout('cereal-bars', ['en:gluten', 'en:peanuts'], true, 150, undefined, 2026);
      expect(asked[1].searchParams.get('q')).toMatch(/ -allergens:\("en:gluten" OR "en:peanuts"\) -traces:\("en:gluten" OR "en:peanuts"\)$/);
      // Nothing is asked when there is no tag to leave out, and odd input cannot reach the query.
      expect(await searchCategoryWithout('breads', [], false, 150)).toEqual([]);
      expect(await searchCategoryWithout('breads', ['en:gluten") OR x:("'], false, 150)).toEqual([]);
      expect(asked.length).toBe(2);
    } finally { globalThis.fetch = original; }
  });

  it('knows how the database tags each allergen the app can watch for', async () => {
    const { ALLERGENS } = await import('../src/lib/rules.js');
    for (const rule of Object.values(ALLERGENS)) expect(rule.searchTags.every((t) => /^en:[a-z-]+$/.test(t)) && rule.searchTags.length > 0).toBe(true);
  });
});

describe('the reasons shown above the protein rating', () => {
  const rate = (p) => analyze(p, none).protein;
  const texts = (p) => rate(p).reasons.map((r) => `${r.sign} ${r.text}`);

  it('leads a strong product with what is good about it, each with its number', () => {
    const r = rate(fx.wheyIsolate);
    expect(r.score).toBeGreaterThanOrEqual(65);
    expect(r.reasons[0]).toEqual({ sign: '+', text: 'Main protein: whey', detail: '' });
    expect(r.reasons.map((x) => x.sign).join('')).toMatch(/^\+{2,3}-{0,2}$/);
    expect(texts(fx.wheyIsolate).join(' | ')).toMatch(/\+ \d+ g of protein in a serving/);
    expect(texts(fx.wheyIsolate).join(' | ')).toMatch(/\+ \d+% of its calories come from protein/);
    expect(r.reasons.filter((x) => x.sign === '+').every((x) => x.detail === '')).toBe(true);
  });

  it('says why collagen is held down, and names a single plant protein', () => {
    expect(texts(fx.collagen)[0]).toMatch(/^- Collagen as the main protein limits the rating to \d+$/);
    expect(rate(fx.collagen).reasons[0].detail).toBe('collagen is not a complete protein');
    // Said once, not twice.
    expect(texts(fx.collagen).filter((t) => /ollagen/.test(t)).length).toBe(1);
    expect(texts(fx.peaOnly)).toContain('- A single plant protein');
    expect(rate(fx.peaOnly).reasons.find((x) => x.text === 'A single plant protein').detail).toMatch(/pea/);
  });

  it('names the extras, a small dose and added sugar', () => {
    const bar = { ...fx.wheyIsolate, name: 'Protein bar', servingG: 50, ingredientsText: 'Whey protein isolate, sugar, palm oil, natural flavors, soy lecithin, sucralose, guar gum.', perServing: { protein: 8, kcal: 220, sugars: 14, addedSugars: 12, sodiumMg: 150, satFat: 4, fat: 9, carbs: 26 }, per100: {} };
    const t = texts(bar);
    expect(t).toContain('- Only 8 g of protein in a serving');
    expect(t.join(' | ')).toMatch(/- Only \d+% of its calories come from protein|- 12 g of added sugar in a serving|- \d+ extras in the formula/);
    expect(rate(bar).reasons.length).toBeLessThanOrEqual(5);
    const extras = rate({ ...bar, perServing: { ...bar.perServing, protein: 25, kcal: 130, addedSugars: 0, sugars: 0 } }).reasons.find((x) => /extras? in the formula/.test(x.text));
    expect(extras.detail.split(', ').length).toBeGreaterThanOrEqual(3);
  });
});

describe('"See healthier options": where to look for products like this one', () => {
  const p = (name, categoriesTags) => ({ name, brand: '', categoriesTags });

  it('sends a cereal to the cereal list, whatever its narrowest database category is called', () => {
    const cheerios = p('Cheerios', ['plant-based-foods-and-beverages', 'plant-based-foods', 'breakfasts', 'cereals-and-potatoes', 'cereals-and-their-products', 'breakfast-cereals', 'extruded-cereals']);
    expect(similarTo(cheerios)).toEqual({ kind: 'category', value: 'cereal' });
  });

  it('picks the narrowest of the app categories a product is filed under', () => {
    expect(similarTo(p('Five Cheese Pizza', ['frozen-foods', 'meals', 'pizzas-pies-and-quiches', 'pizzas', 'frozen-pizzas']))).toEqual({ kind: 'category', value: 'pizza' });
    expect(similarTo(p('Chocolate Chip Protein Bar', ['snacks', 'sweet-snacks', 'bars', 'cereal-bars', 'protein-bars']))).toEqual({ kind: 'category', value: 'protein-bars' });
  });

  it('does not send a product to a category it was filed under by mistake', () => {
    const sauce = p('Pizza Sauce', ['condiments', 'sauces', 'pizzas', 'tomato-sauces', 'pizza-sauces']);
    expect(similarTo(sauce)).toEqual({ kind: 'tags', value: 'pizza-sauces,tomato-sauces,sauces' });
  });

  it('falls back to the narrowest database categories, leaving out the wide groupings', () => {
    const rice = p('Jasmine Rice', ['plant-based-foods-and-beverages', 'plant-based-foods', 'cereals-and-potatoes', 'seeds', 'cereals-and-their-products', 'cereal-grains', 'rices', 'aromatic-rices', 'jasmine-rices']);
    expect(similarTo(rice)).toEqual({ kind: 'tags', value: 'jasmine-rices,aromatic-rices,rices' });
    expect(similarTo(p('Trail Mix', ['snacks', 'salty-snacks']))).toBeNull();
  });

  it('has nowhere to look for a product with no categories, or with untranslated ones only', () => {
    expect(similarTo(p('Mystery', []))).toBeNull();
    expect(similarTo(p('Mystery', ['fr:céréales']))).toBeNull();
    expect(similarTo({ name: 'From a label photo' })).toBeNull();
  });
});

describe('tree nut allergy', () => {
  const strict = { ...none, allergies: { treeNut: 'strict' } };
  const relaxed = { ...none, allergies: { treeNut: 'relaxed' } };
  const both = { ...none, allergies: { peanut: 'strict', treeNut: 'strict' } };
  const nut = (text, extra = {}, s = strict) => analyze({ ...fx.oats, name: 'Test food', labelsTags: [], ingredientsText: text, ...extra }, s).allergens.find((a) => a.id === 'treeNut');

  it('is off until someone switches it on', () => {
    expect(DEFAULT_SETTINGS.allergies.treeNut).toBe('off');
    expect(analyze(fx.oats, { ...none, allergies: { ...DEFAULT_SETTINGS.allergies } }).allergens).toEqual([]);
  });

  it('flags each tree nut on the US list, whatever form it takes', () => {
    for (const text of [
      'Oats, honey, almonds.', 'Almond butter, sea salt.', 'Water, almondmilk (filtered water, almonds), cane sugar.', 'Dates, cashews.',
      'Sugar, palm oil, hazelnuts, cocoa.', 'Flour, sugar, walnuts.', 'Pecans, corn syrup.', 'Milk, pistachios.', 'Macadamia nuts, salt.',
      'Brazil nuts.', 'Basil, olive oil, pine nuts.', 'Basil, olive oil, pinenuts.', 'Sugar, marzipan (almond, sugar).', 'Cocoa, gianduja.',
      'Mixed nuts (almonds, cashews), salt.', 'Chocolate, nut butter, salt.', 'Raisins, nuts.', 'Sugar, filberts.',
    ]) expect(nut(text), text).toMatchObject({ status: 'contains', severity: 'danger' });
    expect(nut('Oats, honey, almonds.').why).toBe('Listed: almonds');
    expect(nut('Dates, cashews.', {}, relaxed).severity).toBe('danger');
  });

  it('does not count coconut, or foods that only sound like nuts', () => {
    for (const text of [
      'Coconut milk, water, guar gum.', 'Organic coconut, cane sugar.', 'Flour, butter, nutmeg.', 'Butternut squash, water, salt.',
      'Water chestnuts, water.', 'Sugar, cocoa butter, shea butter.', 'Corn, sunflower oil, salt.', 'Chestnuts.', 'Carbonated water, kola nut extract.',
      'Roasted peanuts, salt.', 'Peanut butter (peanuts, salt), sugar.', 'Roasted soy nut butter, salt.', 'Corn nuts, salt.', 'Tiger nuts.', 'Sunflower seeds, pumpkin seeds.', 'Doughnuts (wheat flour, sugar).',
    ]) expect(nut(text), text).toMatchObject({ status: 'none', severity: 'quiet' });
  });

  it('reads the allergen statements at the end of a label', () => {
    expect(nut('Oats, sugar. Contains: tree nuts.').status).toBe('contains');
    expect(nut('Oats, sugar. Contains: milk, tree nuts (almonds).').status).toBe('contains');
    expect(nut('Oats, sugar. May contain tree nuts.')).toMatchObject({ status: 'traces', severity: 'warn' });
    expect(nut('Oats, sugar. May contain tree nuts.', {}, relaxed)).toMatchObject({ status: 'traces', severity: 'note' });
    // On its own in a statement, "nuts" means tree nuts.
    expect(nut('Oats, sugar. May contain nuts.').status).toBe('traces');
    expect(nut('Oats, sugar. May contain peanuts and tree nuts.').status).toBe('traces');
    expect(nut('Oats, sugar. Made in a facility that also processes tree nuts.').status).toBe('traces');
    // Peanuts are not tree nuts.
    expect(nut('Oats, sugar. May contain peanuts.').status).toBe('none');
    expect(nut('Oats, sugar. Contains: peanuts, soy.').status).toBe('none');
  });

  it('keeps peanut and tree nut warnings apart', () => {
    const found = (text) => Object.fromEntries(analyze({ ...fx.oats, labelsTags: [], ingredientsText: text }, both).allergens.map((a) => [a.id, a.status]));
    expect(found('Roasted peanuts, salt.')).toEqual({ peanut: 'contains', treeNut: 'none' });
    expect(found('Almonds, salt.')).toEqual({ peanut: 'none', treeNut: 'contains' });
    expect(found('Peanuts, almonds, salt. May contain other tree nuts.')).toEqual({ peanut: 'contains', treeNut: 'contains' });
    expect(found('Almonds, salt. May contain peanuts.')).toEqual({ peanut: 'traces', treeNut: 'contains' });
  });

  it('does not take an older "tree nuts (coconut)" declaration for a tree nut', () => {
    expect(nut('Coconut milk, sugar. Contains: tree nuts (coconut).').status).toBe('none');
    expect(nut('Coconut milk, sugar. Contains: milk, tree nuts (coconut), soy.').status).toBe('none');
    expect(nut('Coconut, almonds. Contains: tree nuts (coconut, almonds).').status).toBe('contains');
    expect(nut('Coconut, sugar. Contains: tree nuts (coconut). May contain tree nuts.').status).toBe('traces');
  });

  it('is not fooled by "nut-free" wording', () => {
    expect(nut('Oats, sugar. Made in a tree nut-free facility.').status).toBe('none');
    expect(nut('Oats, sugar. Made in a nut-free facility.').status).toBe('none');
    expect(nut('Sunflower seed butter, sugar. Peanut-free and tree nut free.').status).toBe('none');
  });

  it('uses the database tags, which file every tree nut under "nuts"', () => {
    expect(nut('', { ...fx.noData, allergensTags: ['nuts'] })).toMatchObject({ status: 'contains', why: 'Declared in the database entry' });
    expect(nut('Peanuts, sugar, salt.', { allergensTags: ['nuts'] }).why).toBe('Declared in the database entry, but not named in its ingredient list');
    expect(nut('Oats, sugar. Contains: tree nuts.').why).toBe('Declared on the label');
    expect(nut('', { ...fx.noData, tracesTags: ['nuts'] }).status).toBe('traces');
    expect(nut('', { ...fx.noData, allergensTags: ['Tree Nuts'] }).status).toBe('contains');
    // The peanut tag is not a tree nut tag.
    expect(nut('Oats, sugar.', { allergensTags: ['peanuts'] }).status).toBe('none');
    expect(nut('Oats, sugar.', { allergensTags: ['coconut'] }).status).toBe('none');
  });

  it('still warns when the database says nuts and the ingredients name only coconut, and says why', () => {
    const a = nut('Coconut milk, water.', { allergensTags: ['nuts'] });
    expect(a).toMatchObject({ status: 'contains', severity: 'danger' });
    expect(a.why).toMatch(/coconut, which is not counted here/);
  });

  it('says unknown, never safe, when there is no data', () => {
    const a = nut('', fx.noData);
    expect(a).toMatchObject({ status: 'unknown', severity: 'warn', message: 'Tree nut data missing, check the label' });
    expect(nut('Oats, sugar.').message).toBe('No tree nuts listed');
    expect(nut('Almonds.').message).toBe('Contains tree nuts');
  });
});

describe('repeats of one product in a list', () => {
  const entry = (code, name, brand, score, extra = {}) => ({ product: { code, name, brand }, health: { score, estimated: false }, isProtein: false, protein: null, allergenSeverity: null, ...extra });
  const names = (list) => list.map((r) => `${r.product.code}${r.alike ? `+${r.alike}` : ''}`);

  it('shows three box sizes of one cereal as one line, the most-scanned entry', () => {
    const rows = [entry('oats', 'Quick Oats', 'Quaker', 91), entry('c1', 'Cheerios', 'General Mills', 82), entry('c2', 'Cheerios', 'General Mills', 82), entry('k', 'Berry Fruitful', 'Kashi', 82), entry('c3', 'Cheerios', 'General Mills', 82)];
    const g = rankRows(rows, 'health');
    expect(names(g.ranked)).toEqual(['oats', 'c1+2', 'k']);
    expect(g.folded).toBe(2);
    // The rows handed in are left as they were.
    expect(rows[1].alike).toBeUndefined();
  });

  it('sees through capitals, pack sizes and the brand repeated in the name', () => {
    const key = (name, brand) => productKey({ name, brand });
    expect(key('CHEERIOS', 'general mills')).toBe(key('Cheerios', 'General Mills'));
    expect(key('Cheerios Family Size', 'General Mills')).toBe(key('Cheerios', 'General Mills'));
    expect(key('Kashi Whole Wheat Biscuits, Autumn Wheat', 'Kashi')).toBe(key('Whole Wheat Biscuits Autumn Wheat', 'kashi'));
    expect(key('Kettle Cooked Potato Chips 14 oz', 'Cape Cod')).toBe(key('Kettle Cooked Potato Chips', 'Cape Cod'));
    expect(key('Cheerios', 'General Mills')).not.toBe(key('Honey Nut Cheerios', 'General Mills'));
    expect(key('Lime', 'LaCroix')).not.toBe(key('Key Lime', 'LaCroix'));
    expect(key('Cheerios', '')).toBe('');
  });

  it('folds entries a point or two apart, and keeps apart those that differ by more', () => {
    const g = rankRows([entry('a', 'Cinnamon Toast Crunch', 'General Mills', 28), entry('b', 'Cinnamon Toast Crunch', 'General Mills', 29), entry('c', 'Simply Granola', 'Quaker', 98), entry('d', 'Simply Granola', 'Quaker', 51)], 'health');
    expect(names(g.ranked)).toEqual(['c', 'd', 'a+1']);
  });

  it('never folds different brands, different names, or products with no brand', () => {
    const g = rankRows([entry('a', 'Cottage Cheese', 'Daisy', 80), entry('b', 'Cottage Cheese', "Breakstone's", 80), entry('c', 'Cottage Cheese', '', 80), entry('d', 'Cottage Cheese', '', 80), entry('e', 'Lime', 'LaCroix', 80), entry('f', 'Lemon', 'LaCroix', 80)], 'health');
    expect(g.ranked).toHaveLength(6);
    expect(g.folded).toBe(0);
  });

  it('does not fold a sound entry with a doubtful one, or across an allergy warning', () => {
    const g = rankRows([entry('a', 'Cheerios', 'General Mills', 82), entry('b', 'Cheerios', 'General Mills', 82, { health: { score: 82, estimated: true } }), entry('c', 'Cheerios', 'General Mills', 82, { allergenSeverity: 'note' })], 'health');
    expect(names(g.ranked)).toEqual(['a', 'c']);
    expect(names(g.estimated)).toEqual(['b']);
  });

  it('folds repeats among products with no score as well', () => {
    const g = rankRows([entry('a', 'Mystery Bar', 'Acme', null), entry('b', 'Mystery Bar', 'Acme', null)], 'health');
    expect(names(g.unscored)).toEqual(['a+1']);
  });

  it('in a list ranked by protein rating, needs both numbers to agree', () => {
    const bar = (code, health, protein) => entry(code, 'Protein Bar', 'Acme', health, { isProtein: true, protein: { score: protein, estimated: false } });
    const g = rankRows([bar('a', 50, 70), bar('b', 51, 71), bar('c', 50, 40), bar('d', 20, 70)], 'protein');
    expect(names(g.ranked)).toEqual(['a+1', 'd', 'c']);
  });
});

describe('near-matching names for one product', () => {
  const entry = (code, name, brand, score, ingredientsText, extra = {}) => ({ product: { code, name, brand, ingredientsText }, health: { score, estimated: false }, isProtein: false, protein: null, allergenSeverity: null, ...extra });
  const names = (list) => list.map((r) => `${r.product.code}${r.alike ? `+${r.alike}` : ''}`);
  const wheat = 'Whole grain wheat flour, malted barley flour, salt, dried yeast.';

  it('folds names that differ only in filler words, word order or plurals', () => {
    const g = rankRows([
      entry('g1', 'grape-nuts cereal', 'Post', 82, wheat), entry('g2', 'Grapenuts', 'Post', 82, wheat),
      entry('s1', 'Soda Lemon-lime', 'Sprite', 34, 'Carbonated water, high fructose corn syrup, citric acid, natural flavors.'), entry('s2', 'Sprite Lemon-Lime', 'Sprite', 35, 'Carbonated water, high fructose corn syrup, citric acid, natural flavors, sodium citrate.'),
      entry('y1', 'Greek Yogurt Plain Traditional', 'The Greek Gods', 75, 'Milk, cream, pectin, live cultures.'), entry('y2', 'Plain Traditional Greek Yogurt', 'The Greek Gods', 75, 'Pasteurized milk, cream, pectin, live cultures.'),
      entry('a1', '100% Juice Apple', "Mott's", 65, 'Water, apple juice concentrate, ascorbic acid.'), entry('a2', 'Apple Juice', "Mott's", 65, 'Water, apple juice concentrate, ascorbic acid (vitamin C).'),
    ], 'health');
    expect(names(g.ranked)).toEqual(['g1+1', 'y1+1', 'a1+1', 's1+1']);
    expect(g.folded).toBe(4);
  });

  it('keeps flavors, shapes and varieties apart, however alike their ingredients', () => {
    const oats = 'Whole grain rolled oats.';
    const g = rankRows([
      entry('a', 'Old Fashioned Oats', 'Quaker', 99, oats), entry('b', 'Quick 1-Minute Oats', 'Quaker', 99, oats),
      entry('c', 'Lime', 'LaCroix', 80, 'Carbonated water, natural flavor.'), entry('d', 'Key Lime', 'LaCroix', 80, 'Carbonated water, natural flavor.'),
      entry('e', 'Medium Cheddar', 'Tillamook', 58, 'Milk, salt, enzymes.'), entry('f', 'Sharp Cheddar', 'Tillamook', 58, 'Milk, salt, enzymes.'),
      entry('g', 'Almondmilk', 'Califia', 54, 'Almondmilk (water, almonds), calcium carbonate.'), entry('h', 'Unsweetened Vanilla Almondmilk', 'Califia', 53, 'Almondmilk (water, almonds), calcium carbonate.'),
      entry('i', 'Marshmallows', 'Great Value', 33, 'Corn syrup, sugar.'), entry('j', 'Mini Marshmallows', 'Great Value', 33, 'Corn syrup, sugar.'),
      entry('k', 'Pepsi', 'Pepsi', 25, 'Carbonated water, sugar.'), entry('l', 'Wild Cherry', 'Pepsi', 25, 'Carbonated water, sugar.'),
    ], 'health');
    expect(g.ranked).toHaveLength(12);
    expect(g.folded).toBe(0);
  });

  it('needs the ingredient lists to bear a looser match out', () => {
    // "Apple Juice" and "Apple Sauce"-like pairs: the same words once the filler is gone, different foods.
    const g = rankRows([
      entry('a', 'Tortilla Chips', 'Mission', 70, 'Corn, vegetable oil, salt.'), entry('b', 'Tortilla Bread', 'Mission', 70, 'Enriched wheat flour, water, shortening, sugar, baking powder.'),
      // No ingredient list to compare: left alone.
      entry('c', 'grape-nuts cereal', 'Post', 82, ''), entry('d', 'Grapenuts', 'Post', 82, wheat),
    ], 'health');
    expect(g.ranked).toHaveLength(4);
    // The exact name still folds without one.
    expect(rankRows([entry('c', 'Grapenuts', 'Post', 82, ''), entry('d', 'Grapenuts', 'Post', 82, wheat)], 'health').folded).toBe(1);
  });

  it('still needs the same brand and scores within two points', () => {
    const g = rankRows([entry('a', 'grape-nuts cereal', 'Post', 82, wheat), entry('b', 'Grapenuts', 'Post', 70, wheat), entry('c', 'Grapenuts', 'Store Brand', 82, wheat)], 'health');
    expect(g.ranked).toHaveLength(3);
  });

  it('has no loose name for a product whose name is all filler, or that has no brand', () => {
    expect(looseKey({ name: 'Original', brand: 'Pringles' })).toBe('');
    expect(looseKey({ name: 'Grapenuts', brand: '' })).toBe('');
    expect(looseKey({ name: 'Grape-Nuts Cereal', brand: 'Post' })).toBe(looseKey({ name: 'Grapenuts', brand: 'post' }));
    expect(looseKey({ name: '2% Cottage Cheese', brand: 'Daisy' })).not.toBe(looseKey({ name: '4% Cottage Cheese', brand: 'Daisy' }));
  });
});

describe('mending misread words in a label photo', () => {
  it('puts a misread word right when a real ingredient word is close', () => {
    expect(nearest('MALTODEXTRlN')).toBe('maltodextrin');
    expect(nearest('rnaltodextrin')).toBe('maltodextrin');
    expect(nearest('R1BOFLAVIN')).toBe('riboflavin');
    expect(nearest('HYDROWYZED')).toBe('hydrolyzed');
    expect(nearest('FPROTEIN')).toBe('protein');
    expect(nearest('UIL')).toBe('oil');
    const r = mendWords('SUGAR, MALTODEXTRlN, SOYBEANOIL, MALTO DEXTRIN, Riboflavln.');
    expect(r.text).toBe('SUGAR, MALTODEXTRIN, SOYBEAN OIL, MALTODEXTRIN, Riboflavin.');
    expect(r.changes.map((c) => `${c.from}>${c.to}`)).toEqual(['MALTO DEXTRIN>MALTODEXTRIN', 'MALTODEXTRlN>MALTODEXTRIN', 'SOYBEANOIL>SOYBEAN OIL', 'Riboflavln>Riboflavin']);
  });

  it('leaves real words alone, including ones that are no ingredient', () => {
    const text = "Cow's milk, browned butter, unpeeled tomatoes, patties, signature breakfast blend, vitamin B12, FD&C Red 40, 2% or less of: salt.";
    const r = mendWords(text);
    expect(r.text).toBe(text);
    expect(r.changes).toEqual([]);
    expect(isKnown('maltodextrin') && isKnown('breakfast') && !isKnown('xqzwv')).toBe(true);
  });

  it('does not guess: a word with nothing close is left and pointed out', () => {
    const r = mendWords('PEANUTS, UoaaTen, XQZWV, SALT.');
    expect(r.text).toBe('PEANUTS, UoaaTen, XQZWV, SALT.');
    expect(r.doubts).toEqual(['UoaaTen', 'XQZWV']);
    // A short word is only changed by one look-alike letter into a very common word.
    expect(nearest('tir')).toBe('');
    expect(nearest('BER')).toBe('');
  });

  it('takes out stray letters and keeps the punctuation', () => {
    const r = mendWords('SALT, qz SUGAR (CANE), x WATER.');
    expect(r.text).toBe('SALT, SUGAR (CANE), x WATER.'.replace(' x', ''));
    expect(r.removed).toEqual(['qz', 'x']);
  });
});

describe('a part of a label photo that could not be read', () => {
  const line = (text, confidence) => ({ text, confidence });
  const good = [line('PROTEIN ISOLATE (MILK), PALM KERNEL OIL, WATER, WHEY PROTEIN CONCENTRATE', 88), line('VEGETABLE OIL (PALM KERNEL OIL, SOYBEAN OIL), SKIM MILK, SALT, LECITHIN', 90)];

  it('is marked for the person to fill in, not passed on as nonsense and not dropped', () => {
    const a = assessReading([line('oe Coats or JULUDLL LURN TIGER, PERNUT EE Pr ET TST ATE', 31), ...good]);
    expect(a.gaps).toBe(1);
    expect(a.good).toBe(false);
    expect(withMarkers(a.text)).toMatch(/^\[\?\] PROTEIN ISOLATE/);
    expect(withMarkers(a.text)).not.toMatch(/JULUDLL/);
  });

  it('counts a clean reading as good and leaves it whole', () => {
    const a = assessReading(good);
    expect(a).toMatchObject({ gaps: 0, good: true });
    expect(a.text).toBe(good.map((l) => l.text).join('\n'));
  });

  it('prefers the reading with more real words and fewer gaps', () => {
    const nonsense = assessReading([line('PRU Yr SUL AIA', 11), line('POATE i IN iN', 35), line('JURA LUN TAIND', 20)]);
    const partly = assessReading([line('oe Coats or JULUDLL LURN TIGER PERNUT', 30), ...good]);
    expect(assessReading(good).score).toBeGreaterThan(partly.score);
    expect(partly.score).toBeGreaterThan(nonsense.score);
  });

  it('ignores specks, and a ragged line cut off by the bottom of the box', () => {
    const a = assessReading([line('; |', 20), ...good, line('Niinntinne ar ecnmmants', 26)]);
    expect(a.gaps).toBe(0);
    expect(a.text).toBe(good.map((l) => l.text).join('\n'));
  });

  it('survives the word check with its marker intact', () => {
    const r = mendWords(`${UNREADABLE} PROTEIN ISOLATE, HYDROWYZED WHEY`);
    expect(r.text).toBe(`${UNREADABLE} PROTEIN ISOLATE, HYDROLYZED WHEY`);
  });

  it('keeps the marker through the step that picks the list out of the text', () => {
    const a = assessReading([line('oe Coats or JULUDLL LURN TIGER, PERNUT EE Pr ET TST ATE', 31), ...good, line('CONTAINS: PEANUTS, MILK, SOY.', 92)]);
    expect(withMarkers(extractIngredients(a.text))).toBe(`${UNREADABLE} PROTEIN ISOLATE (MILK), PALM KERNEL OIL, WATER, WHEY PROTEIN CONCENTRATE VEGETABLE OIL (PALM KERNEL OIL, SOYBEAN OIL), SKIM MILK, SALT, LECITHIN CONTAINS: PEANUTS, MILK, SOY.`);
  });

  it('drops marks read out of the edges of a wrapper', () => {
    expect(extractIngredients('= SUGAR, SALT, > WATER. = CONTAINS: MILK.')).toBe('SUGAR, SALT, WATER. CONTAINS: MILK.');
  });
});

describe('cleaning a label photo up for the reader', () => {
  // A strip of "print" on a background lit unevenly from left to right.
  const picture = (paper, ink) => {
    const w = 120, h = 60; const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const light = 0.5 + 0.5 * (x / w);
      const isInk = y % 12 >= 3 && y % 12 <= 7 && x % 10 < 5;
      g[y * w + x] = (isInk ? ink : paper) * light;
    }
    return { g, w, h, at: (x, y) => g[y * w + x] };
  };

  it('evens out the light: paper comes out white and print black, in shade and in the light', () => {
    const p = picture(220, 60);
    const r = flattenGrey(p.g, p.w, p.h);
    expect(r.pale).toBe(false);
    for (const x of [12, 62, 112]) { expect(p.at(x, 17)).toBeLessThan(90); expect(p.at(x + 5, 22)).toBeGreaterThan(200); }
  });

  it('turns pale print on a dark wrapper into dark print on white', () => {
    const p = picture(50, 230);
    const r = flattenGrey(p.g, p.w, p.h);
    expect(r.pale).toBe(true);
    expect(p.at(62, 17)).toBeLessThan(90);
    expect(p.at(67, 22)).toBeGreaterThan(200);
  });
});

describe('photos kept with a product', () => {
  it('are brought down to a size that still shows the small print, and never enlarged', () => {
    expect(keptSize(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(keptSize(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(keptSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe('words the reader was unsure of', () => {
  const w = (text, confidence) => ({ text, confidence });
  const line = (words, confidence = 80, cut = false) => ({ text: words.map((x) => x.text).join(' '), confidence, cut, words });
  // As read from a real wrapper that curves away at both ends of each line.
  const curved = [
    line([w('SET', 33), w('JIC', 35), w('ROLLED', 71), w('OATS,', 94), w('ORGANIC', 94), w('BROWN', 83), w('RICE', 83), w('SYRUP,', 74), w('ORGANIC', 94), w('ROASTED', 76), w('ST', 50)]),
    line([w('aI', 24), w('MACADAMIA', 73), w('NUTS,', 90), w('CHICORY', 96), w('ROOT', 62), w('FIBER,', 95), w('SOYBEAN', 78), w('OIL', 0), w('ADK', 0)]),
    line([w('ATE', 36), w('50', 36), w('VAR,', 3), w('NATURAL', 87), w('FLAVOR,', 87), w('ORGANIC', 93), w('CANE', 94), w('SUGAR.', 90)]),
  ];

  it('become a gap each, and a run of them one gap, even across the end of a line', () => {
    const a = assessReading(curved);
    expect(withMarkers(a.text)).toBe('[?] ROLLED OATS, ORGANIC BROWN RICE SYRUP, ORGANIC ROASTED [?] MACADAMIA NUTS, CHICORY ROOT FIBER, SOYBEAN [?] NATURAL FLAVOR, ORGANIC CANE SUGAR.');
    expect(a.gaps).toBe(3);
    expect(a.good).toBe(false);
  });

  it('leave a confident reading untouched', () => {
    const sure = [line([w('SUGAR,', 92), w('SALT,', 90), w('NATURAL', 95), w('FLAVOR,', 91), w('CITRIC', 88), w('ACID,', 93), w('WATER,', 90), w('CORN', 96), w('STARCH.', 94)])];
    expect(assessReading(sure)).toMatchObject({ gaps: 0, good: true, text: 'SUGAR, SALT, NATURAL FLAVOR, CITRIC ACID, WATER, CORN STARCH.' });
  });

  it('a line that is all nonsense is marked even when the box was drawn through it', () => {
    const through = line([w('SEEL', 0), w('Ls', 14), w('AURA', 53), w('CAV', 77), w('DINE', 39), w('ADICDC', 0)], 22);
    const a = assessReading([through, ...curved]);
    // It joins the gap that starts the next line, so it costs the person nothing.
    expect(a.gaps).toBe(3);
    expect(withMarkers(a.text).startsWith('[?] ROLLED OATS')).toBe(true);
  });

  it('keep a long ingredient word the reader was unsure of, and not a short one', () => {
    const a = assessReading([line([w('SOYBEAN', 80), w('OIL),', 85), w('ISOMALTO-OLIGOSACCHARIDES,', 41), w('SKIM', 90), w('MILK,', 92), w('SALT,', 90), w('ATE', 36), w('VAR,', 3), w('LECITHIN', 90)])]);
    // "ATE" is a real word, but a short one beside something unreadable: it goes into the gap.
    expect(withMarkers(a.text)).toBe('SOYBEAN OIL), ISOMALTO-OLIGOSACCHARIDES, SKIM MILK, SALT, [?] LECITHIN');
    // By itself, between words that were read, it is left: there is nothing to say it is wrong.
    const b = assessReading([line([w('SKIM', 90), w('MILK,', 92), w('ATE', 36), w('LECITHIN', 90), w('SUGAR,', 90)])]);
    expect(withMarkers(b.text)).toBe('SKIM MILK, ATE LECITHIN SUGAR,');
    // On a line the reader was sure of as a whole, nothing is taken out.
    const c = assessReading([line([w('SALT,', 96), w('ENZYMES],', 20), w('MODIFIED', 97), w('FOOD', 96), w('STARCH],', 18), w('PEPPERONI', 97)], 93)]);
    expect(c).toMatchObject({ gaps: 0, text: 'SALT, ENZYMES], MODIFIED FOOD STARCH], PEPPERONI' });
  });
});

describe('finding the ingredient list in a reading of a whole photo', () => {
  const l = (text) => ({ text, confidence: 85 });
  const panel = [l('Nutrition Facts Total Fat 7g 10% Total Carb 42g 15%'), l('Sat Fat 1.5g 7% Fiber 5g 18%'), l('Vit D 0% Calcium 4% Iron 10% Potas 4%')];
  const list = [l('ROLLED OATS, ORGANIC BROWN RICE SYRUP, SOY RICE CRISPS (SOY PROTEIN ISOLATE, RICE FLOUR,'), l('MACADAMIA NUTS, CHICORY ROOT FIBER, ORGANIC SOY FLOUR, ORGANIC INVERT CANE SYRUP,'), l('NATURAL FLAVOR, ORGANIC MOLASSES, SOY LECITHIN, ORGANIC CANE SUGAR.')];
  const after = [l('CONTAINS: SOY. MAY CONTAIN: MILK, PEANUT.'), l('DISTRIBUTED BY EXAMPLE FOODS, SPRINGFIELD, USA'), l('CERTIFIED ORGANIC NON-GMO')];

  it('keeps the lines that are full of ingredient words and commas, and the allergen lines after them', () => {
    const kept = listLines([...panel, ...list, ...after]).map((x) => x.text);
    expect(kept).toEqual([...list.map((x) => x.text), after[0].text]);
    // A line just above that could not be read may be the start of the list.
    const smudge = { text: 'oe Coats or JULUDLL LURN TIGER', confidence: 20 };
    expect(listLines([...panel, smudge, ...list])[0]).toBe(smudge);
  });
  it('changes nothing when the heading was read, or when nothing looks like a list', () => {
    const withHeading = [...panel, l('INGREDIENTS: ROLLED OATS, SUGAR, SALT.'), ...after];
    expect(listLines(withHeading)).toEqual(withHeading);
    expect(listLines(panel)).toEqual(panel);
  });
});

describe('an allergen line the reader broke up with a full stop', () => {
  it('is kept whole', () => {
    expect(extractIngredients('Ingredients: Oats, sugar. Contains: soy. May contain: milk. Peanut, sesame, other tree nuts, wheat. Distributed by Example Foods, Springfield, USA.'))
      .toBe('Oats, sugar. Contains: soy. May contain: milk. Peanut, sesame, other tree nuts, wheat.');
  });
  it('still stops at what is plainly not part of it', () => {
    expect(extractIngredients('Ingredients: Oats, honey. May contain peanuts and wheat. Best by date on lid. Net Wt 12 oz')).toBe('Oats, honey. May contain peanuts and wheat.');
    expect(extractIngredients('Ingredients: Oats. May contain milk. Keep in a cool, dry place for 30 days.')).toBe('Oats. May contain milk.');
  });
});

describe('finding the word "Ingredients" and taking the paragraph after it', () => {
  const scanned = 'Nutrition Facts\nServing size 1 bar\nCalories 260\n\nINGREDIENTS: ORGANIC ROLLED OATS, ORGANIC BROWN RICE SYRUP,\nMACADAMIA NUTS, SALT.\n\nCONTAINS: SOY, MACADAMIA NUT. MAY CONTAIN: MILK.\n\nDISTRIBUTED BY EXAMPLE FOODS, EAST HANOVER, NJ\nCERTIFIED ORGANIC, NON-GMO';

  it('keeps the list and the allergen lines after it, and nothing else', () => {
    expect(extractIngredients(scanned)).toBe('ORGANIC ROLLED OATS, ORGANIC BROWN RICE SYRUP, MACADAMIA NUTS, SALT. CONTAINS: SOY, MACADAMIA NUT. MAY CONTAIN: MILK.');
  });

  it('stops at the end of the paragraph when what follows is something else', () => {
    expect(extractIngredients('Ingredients: Oats, honey, sea salt.\n\nStore in a cool, dry place\n\nMay contain peanuts')).toBe('Oats, honey, sea salt.');
    expect(extractIngredients('INGREDIENTS:\n\nOats, honey, sea salt.\n\nQuestions? Call us')).toBe('Oats, honey, sea salt.');
  });

  it('knows the heading without its colon, in the singular, and a letter or two out', () => {
    for (const head of ['INGREDIENTS:', 'Ingredients', 'INGREDIENT:', 'Other ingredients:', 'INGREDIENIS:', 'NGREDIENTS:', 'lNGREDlENTS:']) {
      expect(extractIngredients(`Net wt 12 oz ${head} Oats, honey, sea salt. Contains: milk.`), head).toBe('Oats, honey, sea salt. Contains: milk.');
    }
  });

  it('is not taken in by the word used in passing', () => {
    expect(findHeading('Oats, honey, salt. Contains a bioengineered food ingredient.')).toBeNull();
    expect(findHeading('Made with simple ingredients you can trust')).toBeNull();
    // The real heading wins over an earlier passing mention.
    expect(extractIngredients('Made with real ingredients. INGREDIENTS: Oats, honey, sea salt.')).toBe('Oats, honey, sea salt.');
    // A word that merely resembles it needs the colon.
    expect(findHeading('Ingenuities Oats, honey, salt')).toBeNull();
  });
});

describe('a gap in the middle of a list', () => {
  it('is not its end unless the list has come to a full stop', () => {
    expect(extractIngredients('Ingredients: Oats, honey,\n\nsea salt, enriched flour (wheat flour,\n\nniacin), sugar.\n\nBest by the date on the lid')).toBe('Oats, honey, sea salt, enriched flour (wheat flour, niacin), sugar.');
    expect(extractIngredients('INGREDIENTS: WHEAT FLOUR, HYDROLYZED SOY AND CORN\n\n4% PROTEIN, PAPRIKA, DRIED ONION.\n\nKEEP FROZEN')).toBe('WHEAT FLOUR, HYDROLYZED SOY AND CORN 4% PROTEIN, PAPRIKA, DRIED ONION.');
  });
});

describe('one barcode written more than one way', () => {
  it('is the same product with or without the zeros in front', () => {
    expect(sameCode('034000123456', '0034000123456')).toBe(true);
    expect(sameCode('00034000123456', '034000123456')).toBe(true);
    expect(sameCode('034000123456', '034000123457')).toBe(false);
    expect(sameCode('', '')).toBe(false);
    expect(codeKey(' 0 34000-123456 ')).toBe('34000123456');
  });
  it('finds a correction kept under the other way of writing it', () => {
    const custom = { '0034000123456': { code: '0034000123456', name: 'My corrected bar' }, '4006381333931': { code: '4006381333931', name: 'Other' } };
    expect(findByCode(custom, '034000123456').name).toBe('My corrected bar');
    expect(findByCode(custom, '0034000123456').name).toBe('My corrected bar');
    expect(findByCode(custom, '4006381333931').name).toBe('Other');
    expect(findByCode(custom, '034000999999')).toBeUndefined();
    expect(findByCode(custom, '')).toBeUndefined();
  });
});

describe('a reading the app is fairly sure of', () => {
  const w = (text, confidence) => ({ text, confidence });
  const line = (words, confidence = 80) => ({ text: words.map((x) => x.text).join(' '), confidence, words });
  const sureWords = 'ENRICHED FLOUR, WATER, SUGAR, SALT, YEAST, SOYBEAN OIL, WHEAT GLUTEN, VINEGAR, CORN STARCH, CITRIC ACID, NATURAL FLAVOR, MOLASSES, HONEY, OATS, BARLEY MALT, RICE FLOUR, CANE SYRUP, SEA SALT, SUNFLOWER OIL, PALM OIL, COCOA BUTTER, SKIM MILK, WHEY, SOY LECITHIN'.split(' ').map((t) => w(t, 92));

  it('is left unmarked: a long list with one doubtful word keeps the word as read', () => {
    const lines = [line([...sureWords.slice(0, 24), w('ENZYMESl],', 20), ...sureWords.slice(24)])];
    const a = assessReading(lines);
    expect(a.gaps).toBe(1);
    const settled = settleList(withMarkers(a.text), withMarkers(a.plain));
    expect(settled.sure).toBe(true);
    expect(settled.text).not.toContain(UNREADABLE);
    expect(settled.text).toContain('ENZYMESl],');
  });

  it('is not claimed for a short list, or one with several places in doubt', () => {
    const short = assessReading([line([w('SUGAR,', 90), w('JIC', 20), w('SALT,', 90), w('WATER.', 90)])]);
    expect(settleList(withMarkers(short.text), withMarkers(short.plain))).toMatchObject({ sure: false, text: 'SUGAR, [?] SALT, WATER.' });
    const many = assessReading([line([w('aI', 20), ...sureWords.slice(0, 10), w('ADK', 0), ...sureWords.slice(10, 20), w('VAR', 3), ...sureWords.slice(20, 30), w('JIC', 30), ...sureWords.slice(30)])]);
    const settled = settleList(withMarkers(many.text), withMarkers(many.plain));
    expect(settled.sure).toBe(false);
    expect(settled.text.split(UNREADABLE).length - 1).toBe(4);
  });

  it('never drops the mark for a whole line that could not be read', () => {
    const lost = { text: 'oe Coats or JULUDLL LURN TIGER, PERNUT EE Pr ET TST ATE', confidence: 20, words: [] };
    const a = assessReading([lost, line(sureWords)]);
    const settled = settleList(withMarkers(a.text), withMarkers(a.plain));
    expect(settled.text.startsWith(UNREADABLE)).toBe(true);
  });

  it('leaves out a lost line of the Nutrition Facts without marking it', () => {
    const panel = { text: 'ahout 4 servings per contalner Calorles 35O', confidence: 30, words: [] };
    expect(assessReading([line(sureWords.slice(0, 12)), panel, line(sureWords.slice(12))]).gaps).toBe(0);
  });
});

describe('combining the copied text with the app\'s own reading', () => {
  const app = '[?] ROLLED OATS, ORGANIC BROWN RICE SYRUP SOY RICE CRISPS (SOY PROTEIN ISOLATE, RICE FLOUR, BARLEY MALT EXTRACT). ORGANIC. ROASTED [?] MACADAMIA NUTS, CHICORY ROOT FIBER, ORGANIC SOY FLOUR, ORGANIC HIGH OLEIC SUNFLOWER AND/OR [?] NATURAL FLAVOR, ORGANIC MOLASSES, SOY LECITHIN, ORGANIC CANE SUGAR. [?] MACADAMIA [?] MAY CONTAIN: MILK. PEANUT, SESAME, OTHER TREE NUTS, WHEAT.';
  const whole = 'ORGANIC ROLLED OATS, ORGANIC BROWN RICE SYRUP, SOY RICE CRISPS (SOY PROTEIN ISOLATE, RICE FLOUR, BARLEY MALT EXTRACT), ORGANIC ROASTED SOYBEANS, ORGANIC TAPIOCA SYRUP, MACADAMIA NUTS, CHICORY ROOT FIBER, ORGANIC SOY FLOUR, ORGANIC HIGH OLEIC SUNFLOWER AND/OR SOYBEAN OIL, COCOA BUTTER, SALT, NATURAL FLAVOR, ORGANIC MOLASSES, SOY LECITHIN, ORGANIC CANE SUGAR. CONTAINS: SOY, MACADAMIA NUT. MAY CONTAIN: MILK, PEANUT, SESAME, OTHER TREE NUTS, WHEAT.';

  it('uses the copied text where the app could not read, and where the two disagree', () => {
    const m = mergeReadings(whole, app, { pastedFromStart: true });
    expect(m.text).toBe(whole);
    expect(m.text).not.toContain('[?]');
    expect(m.added).toEqual([]);
    // "SYRUP," against "SYRUP" and the like are the same word; a stray "ORGANIC." is a difference.
    expect(m.agreed).toBeGreaterThan(40);
  });

  it('adds the "Contains" line the selection stopped short of, and says so', () => {
    const stoppedEarly = whole.slice(0, whole.indexOf(' CONTAINS:'));
    const m = mergeReadings(stoppedEarly, 'ROLLED OATS, ORGANIC CANE SUGAR. MAY CONTAIN: MILK, PEANUT, SESAME, OTHER TREE NUTS, WHEAT.');
    expect(m.text.endsWith('ORGANIC CANE SUGAR. MAY CONTAIN: MILK, PEANUT, SESAME, OTHER TREE NUTS, WHEAT.')).toBe(true);
    expect(m.added).toEqual(['MAY CONTAIN: MILK, PEANUT, SESAME, OTHER TREE NUTS, WHEAT.']);
  });

  it('adds the start the selection missed, unless the copied text began at the heading', () => {
    const lateStart = 'SUGAR, PALM KERNEL OIL, SALT.';
    const appRead = 'PEANUTS, MILK PROTEIN ISOLATE, SUGAR, PALM KERNEL OIL, SALT.';
    expect(mergeReadings(lateStart, appRead).text).toBe('PEANUTS, MILK PROTEIN ISOLATE, SUGAR, PALM KERNEL OIL, SALT.');
    expect(mergeReadings(lateStart, appRead, { pastedFromStart: true }).text).toBe(lateStart);
    // A start the app itself could not read is not added.
    expect(mergeReadings(lateStart, '[?] ISOLATE, SUGAR, PALM KERNEL OIL, SALT.').text).toBe(lateStart);
  });

  it('adds what the app read beyond the copied text, keeping a mark for what neither of them read', () => {
    const m = mergeReadings('PEANUTS, SUGAR, SALT.', 'PEANUTS, SUGAR, SALT. [?] CONTAINS: PEANUTS, MILK, SOY.');
    // The gap right after the copied text is what the copied text already covered.
    expect(m.text).toBe('PEANUTS, SUGAR, SALT. CONTAINS: PEANUTS, MILK, SOY.');
    const inner = mergeReadings('OATS, CANE SUGAR.', 'OATS, CANE SUGAR. [?] MACADAMIA [?] MAY CONTAIN: MILK, PEANUT, SESAME, WHEAT.');
    expect(inner.text).toBe('OATS, CANE SUGAR. MACADAMIA [?] MAY CONTAIN: MILK, PEANUT, SESAME, WHEAT.');
  });

  it('lets the copied text win a disagreement, and reports it', () => {
    const m = mergeReadings('PEANUTS, MALTITOL, WHEY PROTEIN ISOLATE, SALT.', 'PEANUTS, MALTODEXTRIN, WHEY PROTEIN ISOLATE, SALT.', { pastedFromStart: true });
    expect(m.text).toBe('PEANUTS, MALTITOL, WHEY PROTEIN ISOLATE, SALT.');
    expect(m.differences).toEqual([{ pasted: 'MALTITOL,', app: 'MALTODEXTRIN,', used: 'pasted' }]);
  });

  it('settles a disagreement by the list of ingredient words when the copied word is no word at all', () => {
    const m = mergeReadings('PEANUTS, MALTODEXTRlN, RlBOFLAVIN, SALT.', 'PEANUTS, MALTODEXTRIN, RIBOFLAVIN, SALT.', { pastedFromStart: true });
    expect(m.text).toBe('PEANUTS, MALTODEXTRIN, RIBOFLAVIN, SALT.');
    expect(m.differences.map((d) => d.used)).toEqual(['app']);
    // Not when the app's word is a different word altogether, or no word either.
    expect(mergeReadings('PEANUTS, XYLOQZ, SALT.', 'PEANUTS, SUGAR, SALT.').text).toBe('PEANUTS, XYLOQZ, SALT.');
    expect(mergeReadings('PEANUTS, MALTODEXTRlN, SALT.', 'PEANUTS, MALTODEXTRlM, SALT.').text).toBe('PEANUTS, MALTODEXTRlN, SALT.');
  });

  it('does not let nonsense from the app into the middle of the list', () => {
    const m = mergeReadings('PEANUTS, SUGAR, SALT.', 'PEANUTS, UoaaTen ATE Fb SUGAR, SALT.', { pastedFromStart: true });
    expect(m.text).toBe('PEANUTS, SUGAR, SALT.');
    // But a run of real ingredients the copied text has a hole for is added.
    const hole = mergeReadings('PEANUTS, SUGAR, SALT.', 'PEANUTS, PALM KERNEL OIL, SOYBEAN OIL, MILK PROTEIN ISOLATE, SUGAR, SALT.', { pastedFromStart: true });
    expect(hole.text).toBe('PEANUTS, PALM KERNEL OIL, SOYBEAN OIL, MILK PROTEIN ISOLATE, SUGAR, SALT.');
    expect(hole.added).toHaveLength(1);
  });

  it('stands on one reading when the other is missing, or is of something else', () => {
    expect(mergeReadings('', 'PEANUTS, SALT.').text).toBe('PEANUTS, SALT.');
    expect(mergeReadings('PEANUTS, SALT.', '').text).toBe('PEANUTS, SALT.');
    expect(mergeReadings('PEANUTS, SALT.', 'WATER, BARLEY MALT, HOPS, YEAST.').text).toBe('PEANUTS, SALT.');
  });
});

describe('a request to the food database that stalls', () => {
  const realFetch = globalThis.fetch;
  const stalled = (url, { signal }) => new Promise((resolve, reject) => { signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });

  it('is given up after its time limit, with an error that says why', async () => {
    globalThis.fetch = stalled;
    try {
      const began = Date.now();
      await expect(timedFetch('https://example.org/x', {}, 60)).rejects.toThrow('took too long');
      expect(Date.now() - began).toBeLessThan(1000);
    } finally { globalThis.fetch = realFetch; }
  });

  it('can still be cancelled, which is not reported as a failure', async () => {
    globalThis.fetch = stalled;
    try {
      const controller = new AbortController();
      const pending = timedFetch('https://example.org/x', { signal: controller.signal }, 5000);
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    } finally { globalThis.fetch = realFetch; }
  });

  it('hands back an answer that arrives in time, body included', async () => {
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 1 }) });
    try {
      const res = await timedFetch('https://example.org/x', {}, 500);
      expect(res.ok).toBe(true);
      expect(res.json()).toEqual({ status: 1 });
    } finally { globalThis.fetch = realFetch; }
  });

  it('counts a body that never finishes as a stall too', async () => {
    globalThis.fetch = async (url, { signal }) => ({ ok: true, status: 200, json: () => new Promise((resolve, reject) => { signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); }) });
    try { await expect(timedFetch('https://example.org/x', {}, 60)).rejects.toThrow('took too long'); } finally { globalThis.fetch = realFetch; }
  });
});

describe('a list copied from the photo in several parts', () => {
  it('adds each part after the last', () => {
    const first = 'INGREDIENTS: PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR,';
    const both = appendCopied(first, 'MILK PROTEIN ISOLATE, GLYCERIN, SALT.');
    expect(both).toBe('INGREDIENTS: PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR,\nMILK PROTEIN ISOLATE, GLYCERIN, SALT.');
    expect(extractIngredients(appendCopied(both, 'CONTAINS: PEANUTS, MILK.'))).toBe('PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR, MILK PROTEIN ISOLATE, GLYCERIN, SALT. CONTAINS: PEANUTS, MILK.');
  });
  it('leaves out words the selections both took in', () => {
    expect(appendCopied('PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR,', 'Peanut flour, MILK PROTEIN ISOLATE, SALT.')).toBe('PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR,\nMILK PROTEIN ISOLATE, SALT.');
    // One word in common is not an overlap: "SALT, SUGAR" then "SUGAR, ..." could be two sugars.
    expect(appendCopied('WATER, SUGAR,', 'SUGAR, SALT.')).toBe('WATER, SUGAR,\nSUGAR, SALT.');
    // The same part pasted twice adds nothing.
    expect(appendCopied('WATER, CANE SUGAR, SALT.', 'WATER, CANE SUGAR, SALT.')).toBe('WATER, CANE SUGAR, SALT.');
  });
  it('starts from nothing, and ignores an empty paste', () => {
    expect(appendCopied('', ' OATS, HONEY. ')).toBe('OATS, HONEY.');
    expect(appendCopied('OATS, HONEY.', '  ')).toBe('OATS, HONEY.');
  });
});
