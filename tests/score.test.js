import { describe, it, expect } from 'vitest';
import * as fx from './fixtures.js';
import { analyze } from '../src/lib/analyze.js';
import { parseIngredients } from '../src/lib/ingredients.js';
import { slide, countedIngredients } from '../src/lib/score.js';
import { normalizeUsda } from '../src/lib/usda.js';
import { detectKind, searchCategory, searchProducts } from '../src/lib/off.js';
import { CATEGORIES, belongsIn } from '../src/lib/categories.js';
import { rankRows } from '../src/lib/ranking.js';
import { photoSizes } from '../src/lib/images.js';
import { extractIngredients } from '../src/lib/label-text.js';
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

describe('health score', () => {
  it('slides between the low and high lines', () => {
    expect(slide(5, 5, 22.5, 12)).toBe(12);
    expect(slide(22.5, 5, 22.5, 12)).toBe(0);
    expect(slide(13.75, 5, 22.5, 12)).toBeCloseTo(6);
  });
  it('gives plain oats a perfect score', () => {
    const h = health(fx.oats);
    expect(h.score).toBe(100);
    expect(h.band.id).toBe('excellent');
    expect(h.estimated).toBe(false);
  });
  it('separates natural from conventional peanut butter', () => {
    expect(health(fx.naturalPB).score).toBe(85);
    expect(health(fx.conventionalPB).score).toBe(44);
  });
  it('exempts nuts from the saturated fat penalty but not when hydrogenated oil is added', () => {
    expect(health(fx.naturalPB).parts.nutrition.details.join(' ')).toMatch(/not penalized/);
    expect(health(fx.conventionalPB).parts.nutrition.details.join(' ')).not.toMatch(/not penalized/);
  });
  it('does not count natural sugar when no sweetener is listed', () => {
    expect(health(fx.naturalPB).parts.nutrition.details[0]).toMatch(/natural sugar, not counted/);
  });
  it('keeps diet soda out of the Good band', () => {
    const h = health(fx.dietSoda);
    expect(h.parts.processing.points).toBe(0);
    expect(h.band.id).toBe('poor');
  });
  it('does not treat plain sparkling water as ultra-processed', () => {
    const h = health({ ...fx.dietSoda, novaGroup: null, ingredientsText: 'Carbonated water.' });
    expect(h.parts.processing.nova).toBe(1);
  });
  it('does not count added vitamins as ingredients', () => {
    const h = health(fx.frostedCereal);
    expect(h.parts.simplicity.count).toBe(5);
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
  it('never changes a score', () => {
    const bad = { ...base, per100: { ...base.per100, kcal: 900 } };
    const settings = { allergies: {}, penalties: {}, gut: {} };
    expect(analyze(bad, settings).health.score).toBe(analyze(base, settings).health.score);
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
    expect(found.find((a) => a.id === 'gluten')).toMatchObject({ status: 'contains', why: 'Declared on the label (from Open Food Facts only)' });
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
  it('fills in fiber and saturated fat for a drink, so the score is no longer an estimate', () => {
    const listed = health(soda({ sugars: 10.6, sodiumMg: 4, satFat: 0, fiber: 0, fat: 0 }));
    const leftOff = health(soda({ sugars: 10.6, sodiumMg: 4, fat: 0 }));
    expect(leftOff.parts.nutrition.estimated).toBe(false);
    expect(leftOff.score).toBe(listed.score);
    expect(leftOff.parts.nutrition.details.join(' ')).toMatch(/Fiber: not listed, counted as none/);
    expect(leftOff.parts.nutrition.details.join(' ')).toMatch(/Saturated fat: not listed, at most 0 g/);
  });
  it('does not guess saturated fat when total fat is missing or not near zero', () => {
    expect(health(soda({ sugars: 10.6, sodiumMg: 4 })).parts.nutrition.estimated).toBe(true);
    expect(health(soda({ sugars: 5, sodiumMg: 40, fat: 3.5 })).parts.nutrition.estimated).toBe(true);
  });
  it('leaves foods and powders alone', () => {
    const food = health({ ...fx.granolaBar, per100: { sugars: 25, sodiumMg: 250, fat: 0 } });
    expect(food.parts.nutrition.estimated).toBe(true);
    expect(food.parts.nutrition.details.join(' ')).not.toMatch(/not listed/);
    const powder = health({ ...fx.wheyIsolate, perServing: { sugars: 1, sodiumMg: 50, fat: 0, protein: 25, kcal: 110 }, per100: {} });
    expect(powder.parts.nutrition.details.join(' ')).not.toMatch(/not listed/);
  });
});

describe('nutrient scales', () => {
  const rowsOf = (p) => health(p).parts.nutrition.rows;
  const cereal = { ...fx.granolaBar, ingredientsText: 'Whole grain oats, corn starch, sugar, salt.', per100: { sugars: 2.6, sodiumMg: 487, satFat: 1.3, fiber: 10.3 } };
  it('places each nutrient between its low and high lines', () => {
    const rows = rowsOf(cereal);
    expect(rows.map((r) => r.id)).toEqual(['sugar', 'sodium', 'satFat', 'fiber']);
    expect(rows.find((r) => r.id === 'sugar')).toMatchObject({ kind: 'scale', value: 2.6, unit: 'g', marks: [5, 22.5], level: 'low', better: 'less', basis: 'per 100 g' });
    expect(rows.find((r) => r.id === 'sodium')).toMatchObject({ marks: [120, 600], level: 'medium', unit: 'mg' });
    expect(rows.find((r) => r.id === 'satFat')).toMatchObject({ marks: [1.5, 5], level: 'low' });
    expect(rows.find((r) => r.id === 'fiber')).toMatchObject({ marks: [3, 6], level: 'high', better: 'more' });
    for (const r of rows) expect(r.max).toBeGreaterThan(r.marks[1]);
  });
  it('marks a value at or past the high line as high', () => {
    const rows = rowsOf({ ...cereal, per100: { sugars: 22.5, sodiumMg: 900, satFat: 5.1, fiber: 1 } });
    expect(rows.map((r) => r.level)).toEqual(['high', 'high', 'high', 'low']);
  });
  it('uses the halved lines for drinks', () => {
    const rows = rowsOf({ ...fx.dietSoda, ingredientsText: 'Carbonated water, sugar, natural flavors.', per100: { sugars: 10.6, sodiumMg: 4, satFat: 0, fiber: 0 } });
    expect(rows.find((r) => r.id === 'sugar')).toMatchObject({ marks: [2.5, 11.25], level: 'medium', basis: 'per 100 ml' });
    expect(rows.find((r) => r.id === 'sodium').marks).toEqual([60, 300]);
  });
  it('writes a plain note where there is nothing to place on a scale', () => {
    const milk = rowsOf({ ...fx.oats, name: 'Whole Milk', kind: 'drink', ingredientsText: 'Milk, vitamin D3.', per100: { sugars: 4.8, sodiumMg: 44, fat: 3.3, satFat: 1.9 } });
    expect(milk[0]).toEqual({ kind: 'note', text: '4.8 g natural sugar, not counted' });
    expect(milk.find((r) => r.kind === 'note' && /Fiber: not listed/.test(r.text))).toBeTruthy();
    const nuts = rowsOf(fx.peanutButter || { ...fx.oats, name: 'Peanut Butter', ingredientsText: 'Peanuts.', per100: { sugars: 6, sodiumMg: 5, satFat: 10, fiber: 6 } });
    expect(nuts.some((r) => r.kind === 'note' && /Saturated fat not penalized/.test(r.text))).toBe(true);
    expect(nuts.some((r) => r.id === 'satFat')).toBe(false);
  });
  it('keeps the written details in step with the scales', () => {
    const part = health(cereal).parts.nutrition;
    expect(part.details).toEqual(['Sugar: 2.6 g per 100 g', 'Sodium: 487 mg per 100 g', 'Saturated fat: 1.3 g per 100 g', 'Fiber: 10.3 g per 100 g']);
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
    expect(rows[0]).toMatchObject({ id: 'sugar', label: 'Sugar', value: 10.6, level: 'medium' });
    expect(rows[1].text).toMatch(/Added sugar is listed as 0/);
    expect(wrong.quality.issues.map((i) => i.id)).toContain('added-sugar');
    expect(right.quality.level).toBe('ok');
  });
  it('still trusts 0 g added sugar when the sweetener is a minor ingredient or the food is not sugary', () => {
    const bread = { ...fx.granolaBar, name: 'Bread', ingredientsText: 'Whole wheat flour, water, yeast, wheat gluten, salt, sugar, vinegar.', per100: { sugars: 6, addedSugars: 0, sodiumMg: 400, satFat: 0.5, fiber: 7 } };
    expect(health(bread).parts.nutrition.rows[0]).toMatchObject({ label: 'Added sugar', value: 0, level: 'low' });
    const lowSugar = cola({ sugars: 1, addedSugars: 0 });
    expect(health(lowSugar).parts.nutrition.rows[0]).toMatchObject({ label: 'Added sugar', value: 0 });
    expect(analyze(lowSugar, none).quality.issues.map((i) => i.id)).not.toContain('added-sugar');
  });
  it('flags added sugar above total sugar', () => {
    expect(analyze(cola({ sugars: 11.3, addedSugars: 12.5 }), none).quality.issues.map((i) => i.id)).toContain('added-sugar');
  });
});

describe('scales for processing, simplicity and additives', () => {
  const partsOf = (p) => health(p).parts;
  it('shows the processing group as one of four steps', () => {
    const oats = partsOf(fx.oats).processing;
    expect(oats.rows[0]).toMatchObject({ kind: 'steps', id: 'nova', value: '1', word: 'Unprocessed', active: 0, labels: ['1', '2', '3', '4'] });
    expect(oats.rows[0].tones).toEqual(['excellent', 'good', 'poor', 'bad']);
    expect(oats.legend).toMatch(/Group 1 earns 40 points/);
  });
  it('adds the industrial-ingredient count for ultra-processed foods', () => {
    const p = { ...fx.granolaBar, novaGroup: 4, ingredientsText: 'Corn, vegetable oil, maltodextrin, natural flavors, monosodium glutamate, red 40, salt.' };
    const part = partsOf(p).processing;
    expect(part.rows[0]).toMatchObject({ id: 'nova', value: '4', word: 'Ultra-processed', active: 3 });
    const markers = part.rows.find((r) => r.id === 'markers');
    expect(markers.labels).toEqual(['0 to 1', '2 to 3', '4 or more']);
    expect(markers.active).toBe([1, 3, Infinity].findIndex((c) => part.markers.length <= c));
    expect(markers.word).toBe(`${part.points} of 40 points`);
    expect(part.rows.some((r) => r.kind === 'note' && r.text.includes(part.markers[0]))).toBe(true);
  });
  it('shows the ingredient count on its five steps', () => {
    const one = partsOf(fx.oats).simplicity.rows[0];
    expect(one).toMatchObject({ kind: 'steps', id: 'count', labels: ['1–3', '4–5', '6–9', '10–14', '15+'], active: 0, word: 'Very short' });
    expect(one.tones).toEqual(['excellent', 'good', 'poor', 'bad', 'bad']);
    const long = partsOf({ ...fx.oats, ingredientsText: 'a, b, c, d, e, f, g, h, i, j, k, l.' }).simplicity.rows[0];
    expect(long).toMatchObject({ value: '12', active: 3, word: 'Long' });
  });
  it('lists each flagged additive with how serious it is', () => {
    const none = partsOf(fx.oats).additives.rows;
    expect(none).toEqual([{ kind: 'item', tone: 'excellent', text: 'No additives of concern', tag: '', points: '' }]);
    const p = { ...fx.granolaBar, ingredientsText: 'Sugar, corn syrup, red 40, titanium dioxide, BHT.' };
    const rows = partsOf(p).additives.rows;
    expect(rows.every((r) => r.kind === 'item')).toBe(true);
    expect(rows.find((r) => /titanium/i.test(r.text))).toMatchObject({ tone: 'bad', tag: 'Documented risk', points: '−8' });
    expect(rows.find((r) => /red 40/i.test(r.text))).toMatchObject({ tone: 'poor', tag: 'Moderate concern', points: '−3' });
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
    expect(after.health.parts.additives.rows.some((row) => /nitrite/i.test(row.text) && row.tone === 'bad')).toBe(true);
    expect(after.health.parts.simplicity.points).toBe(0);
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
    expect(r.health.parts.additives.rows.some((row) => /nitrite/i.test(row.text))).toBe(true);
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
