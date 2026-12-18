import { describe, it, expect } from 'vitest';
import * as fx from './fixtures.js';
import { analyze } from '../src/lib/analyze.js';
import { parseIngredients } from '../src/lib/ingredients.js';
import { slide, countedIngredients } from '../src/lib/score.js';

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
