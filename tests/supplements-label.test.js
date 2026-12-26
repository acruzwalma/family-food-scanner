// The supplement label editor's reading of a Supplement Facts panel: text into rows, rows into a
// product the score can read, and the cross-checks that send the person back to the bottle.
import { describe, it, expect } from 'vitest';
import { parseRow, parsePanel, judgePanel, rowsToFacts, factsToRows, checkRows, timesADay, audienceIn, sealWords, sealIds, dailyValueKey } from '../src/supplements/panel.js';
import { mendName } from '../src/supplements/read.js';
import { scoreSupplement, sealOf } from '../src/supplements/score.js';
import { PAPER_TEST } from './supplements-fixtures.js';

const PANEL = `Supplement Facts
Serving Size 1 Softgel
Servings Per Container 90
Amount Per Serving % Daily Value
Vitamin C (as Ascorbic Acid) 250 mg 278%
Vitamin D3 (as Cholecalciferol) 50 mcg (2,000 IU) 250%
Folate 667 mcg DFE (400 mcg folic acid) 167%
Zinc (as Zinc Citrate) 30 mg 273%
Calming Blend 300 mg †
Lemon Balm Leaf Extract, Chamomile Flower Extract, L-Theanine
† Daily Value not established.
Other ingredients: Gelatin, Glycerin, Purified Water, Titanium Dioxide.
Directions: Take 1 softgel twice daily with food.
USP Dietary Supplement Verified`;

describe('one line of the panel', () => {
  it('reads the ingredient, its form, the amount, the unit and the percent', () => {
    expect(parseRow('Vitamin C (as Ascorbic Acid) 250 mg 278%')).toMatchObject({ name: 'Vitamin C (as Ascorbic Acid)', amount: 250, unit: 'mg', percent: 278 });
    expect(parseRow('Magnesium (as Magnesium Citrate) ........ 1,000mg 238%')).toMatchObject({ name: 'Magnesium (as Magnesium Citrate)', amount: 1000, unit: 'mg', percent: 238 });
    expect(parseRow('Vitamin B12 2.4 mcg 100%')).toMatchObject({ name: 'Vitamin B12', amount: 2.4, unit: 'mcg' });
  });
  it('leaves the same amount in other units out of the name', () => {
    expect(parseRow('Vitamin D3 (as Cholecalciferol) 50 mcg (2,000 IU) 250%')).toMatchObject({ name: 'Vitamin D3 (as Cholecalciferol)', amount: 50, unit: 'mcg', percent: 250 });
    expect(parseRow('Vitamin D3 (as Cholecalciferol) 50 mcg (2,000 IV) 250%').name).toBe('Vitamin D3 (as Cholecalciferol)');
    expect(parseRow('Vitamin A 900 mcg RAE (3,000 IU) 100%')).toMatchObject({ name: 'Vitamin A', amount: 900, unit: 'mcg RAE' });
  });
  it('keeps the folic acid a folate figure holds', () => {
    expect(parseRow('Folate 667 mcg DFE (400 mcg folic acid) 167%')).toMatchObject({ name: 'Folate', amount: 667, unit: 'mcg DFE', percent: 167, folicAcid: 400 });
  });
  it('takes a dagger for "no Daily Value", not for a percent', () => {
    expect(parseRow('Calming Blend 300 mg †').percent).toBe(null);
    expect(parseRow('Melatonin 5 mg *').percent).toBe(null);
    expect(parseRow('Ashwagandha Root Extract 300 mg t')).toMatchObject({ name: 'Ashwagandha Root Extract', amount: 300, percent: null });
  });
  it('knows the units the food side never sees', () => {
    expect(parseRow('Lactobacillus rhamnosus GG 10 billion CFU **')).toMatchObject({ amount: 10, unit: 'billion CFU' });
    expect(parseRow('Vitamin E 400 IU 1333%')).toMatchObject({ amount: 400, unit: 'IU', percent: 1333 });
    expect(parseRow('Niacin 16 mg NE 100%').unit).toBe('mg NE');
    expect(parseRow('Creatine Monohydrate 5 g †')).toMatchObject({ amount: 5, unit: 'g' });
  });
  it("puts right the reader's usual slips", () => {
    expect(parseRow('fitamin D3 125 meg (5000 |U) 625Y')).toMatchObject({ name: 'Vitamin D3', amount: 125, unit: 'mcg', percent: 625 });
    expect(parseRow('lamin D (as cholecalciferol) 50 mcg (2000 IU) 250%').name).toBe('Vitamin D (as cholecalciferol)');
    expect(parseRow('Vitamin B6 2 rng 118%').unit).toBe('mg');
    expect(parseRow('Vitamin D 400 lU 100%').unit).toBe('IU');
  });
  it('takes the last column when a label gives two, and says so', () => {
    const row = parseRow('Vitamin C 30 mg 200% 60 mg 67%');
    expect(row).toMatchObject({ name: 'Vitamin C', amount: 60, percent: 67 });
    expect(row.columns).toBe(2);
  });
  it('gives nothing for a line with no amount', () => {
    expect(parseRow('Amount Per Serving % Daily Value')).toBe(null);
    expect(parseRow('Lemon Balm Leaf Extract, Chamomile Flower Extract')).toBe(null);
    expect(parseRow('250 mg')).toBe(null);
  });
});

describe('the whole panel', () => {
  const parsed = parsePanel(PANEL);
  it('finds the rows, with the contents of a blend inside it', () => {
    expect(parsed.rows.map((r) => r.name)).toEqual(['Vitamin C (as Ascorbic Acid)', 'Vitamin D3 (as Cholecalciferol)', 'Folate', 'Zinc (as Zinc Citrate)', 'Calming Blend', 'Lemon Balm Leaf Extract', 'Chamomile Flower Extract', 'L-Theanine']);
    expect(parsed.rows.map((r) => r.inside)).toEqual([false, false, false, false, false, true, true, true]);
  });
  it('finds the serving, the times a day, the other ingredients and the seal', () => {
    expect(parsed.serving).toBe('1 Softgel');
    expect(parsed.perDay).toBe(2);
    expect(parsed.other).toBe('Gelatin, Glycerin, Purified Water, Titanium Dioxide');
    expect(parsed.seals).toEqual(['usp']);
  });
  it('leaves out the nutrition lines, the headings and the footnotes', () => {
    const gummy = parsePanel('Supplement Facts\nServing Size 2 Gummies\nCalories 15\nTotal Carbohydrate 3 g 1%**\nTotal Sugars 2 g *\nIncludes 2 g Added Sugars 4%**\nVitamin D3 125 mcg (5000 IU) 625%\n(as Cholecalciferol)\n* Daily Value not established.\n** Percent Daily Values are based on a 2,000 calorie diet.');
    expect(gummy.rows.length).toBe(1);
    expect(gummy.rows[0]).toMatchObject({ name: 'Vitamin D3 (as Cholecalciferol)', amount: 125, unit: 'mcg', percent: 625 });
    expect(gummy.serving).toBe('2 Gummies');
  });
  it('marks a line the reader was unsure of, and drops one it could not read', () => {
    const read = parsePanel([{ text: 'Supplement Facts', confidence: 95 }, { text: 'Zinc 15 mg 136%', confidence: 41 }, { text: 'Energy Blend 500 mg †', confidence: 90 }, { text: 'Green Tea Leaf Extract', confidence: 88 }, { text: 'xk Qw rrt vbn', confidence: 12 }]);
    expect(read.rows[0].doubt).toMatch(/unsure/);
    expect(read.rows.map((r) => r.name)).toEqual(['Zinc', 'Energy Blend', 'Green Tea Leaf Extract']);
  });
  it('stops at the warnings and the address', () => {
    const read = parsePanel('Supplement Facts\nIron 65 mg 361%\nOther ingredients: Cellulose, Stearic Acid.\nWarning: Accidental overdose of iron-containing products is a leading cause of fatal poisoning. Contains 500 mg of nothing.');
    expect(read.rows.length).toBe(1);
    expect(read.other).toBe('Cellulose, Stearic Acid');
  });
  it('prefers a reading that found what is inside a blend', () => {
    const lines = PANEL.split('\n').map((text) => ({ text, confidence: 95 }));
    const without = lines.filter((l) => !/Lemon Balm/.test(l.text));
    expect(judgePanel(lines).good).toBe(true);
    expect(judgePanel(without).good).toBe(false);
    expect(judgePanel(lines).score).toBeGreaterThan(judgePanel(without).score);
  });
  it('reads how often it is taken and who it is for', () => {
    expect(timesADay('Take 1 tablet twice daily')).toBe(2);
    expect(timesADay('Adults take one (1) capsule three times a day with meals')).toBe(3);
    expect(timesADay('Take 1 to 3 times daily')).toBe(3);
    expect(timesADay('Chew two gummies daily')).toBe(1);
    expect(timesADay('Supplement Facts')).toBe(null);
    expect(audienceIn("Kids' Multivitamin Gummies")).toBe('child4');
    expect(audienceIn('Prenatal Multi + DHA')).toBe('pregnancy');
    expect(audienceIn('Toddler vitamin drops')).toBe('child1');
    expect(audienceIn('Vitamin D3 2000 IU')).toBe(null);
  });
});

describe('from rows to a product, and back', () => {
  const rows = parsePanel(PANEL).rows;
  const product = { name: 'Calm Daily', audience: 'adult', perDay: 2, facts: rowsToFacts(rows), other: 'Gelatin, Titanium Dioxide', seals: sealWords(['usp']), about: '' };
  it('makes facts the score reads as it reads a database record', () => {
    expect(product.facts.length).toBe(5);
    expect(product.facts[1]).toMatchObject({ name: 'Vitamin D3', forms: ['Cholecalciferol'], amount: 50, unit: 'mcg' });
    expect(product.facts[2].parts).toEqual([{ name: 'Folic Acid', amount: 400, unit: 'mcg' }]);
    expect(product.facts[4].parts.map((p) => p.name)).toEqual(['Lemon Balm Leaf Extract', 'Chamomile Flower Extract', 'L-Theanine']);
    const result = scoreSupplement(product);
    // Twice a day: vitamin D reaches the limit (100 mcg), zinc passes it (60 mg), the blend hides its amounts.
    expect(result.amounts.vitaminD.amount).toBe(100);
    expect(result.amounts.folicAcid.amount).toBe(800);
    expect(result.rows.map((r) => r.part)).toEqual(expect.arrayContaining(['limits', 'openness', 'other']));
    expect(sealOf(product).id).toBe('usp');
  });
  it('goes there and back without loss', () => {
    const again = rowsToFacts(factsToRows(product.facts));
    expect(again).toEqual(product.facts);
  });
  it('gives the same score for a database record after a trip through the editor', () => {
    for (const item of PAPER_TEST) {
      const edited = { ...item, facts: rowsToFacts(factsToRows(item.facts)) };
      expect([item.name, scoreSupplement(edited).score]).toEqual([item.name, item.paper]);
    }
  });
  it('remembers each recognised seal by words the score recognises', () => {
    for (const id of ['usp', 'nsf-sport', 'nsf', 'informed', 'bscg']) expect(sealIds(sealWords([id]))).toContain(id);
    expect(sealIds(sealWords(['nsf']))).toEqual(['nsf']);
    expect(sealIds('')).toEqual([]);
  });
  it('skips empty lines and reads an amount left blank as not given', () => {
    expect(rowsToFacts([{ name: '  ', amount: 5, unit: 'mg' }, { name: 'Taurine', amount: '', unit: 'mg', inside: false }])).toEqual([{ name: 'Taurine', amount: null, unit: '' }]);
  });
});

describe('the cross-checks', () => {
  const check = (row, audience) => checkRows([{ inside: false, doubt: '', percent: '', ...row }], audience)[0].check;
  it('pass a line whose percent goes with its amount', () => {
    expect(check({ name: 'Vitamin C (as Ascorbic Acid)', amount: 250, unit: 'mg', percent: 278 })).toBe('');
    expect(check({ name: 'Vitamin D3', amount: 2000, unit: 'IU', percent: 250 })).toBe('');
    expect(check({ name: 'Ashwagandha Root Extract', amount: 300, unit: 'mg' })).toBe('');
  });
  it('query a unit a thousand times out', () => {
    expect(check({ name: 'Vitamin B12', amount: 2.4, unit: 'mg', percent: 100 })).toMatch(/works out at about 100,000% of the Daily Value, and this line says 100%/);
    expect(check({ name: 'Zinc', amount: 15, unit: 'mcg', percent: 136 })).toMatch(/Check the amount, the unit and the percent/);
  });
  it('allow for a label printed before the Daily Values changed', () => {
    // Vitamin C at 60 mg was 100% of the older Daily Value and is 67% of today's.
    expect(check({ name: 'Vitamin C', amount: 60, unit: 'mg', percent: 100 })).toBe('');
  });
  it('query an amount far over the upper limit', () => {
    expect(check({ name: 'Vitamin D3', amount: 125, unit: 'mg' })).toMatch(/1250 times the upper limit/);
    expect(check({ name: 'Vitamin D3', amount: 125, unit: 'mcg', percent: 625 })).toBe('');
  });
  it('query a missing unit, a nameless amount and an unknown name with a percent', () => {
    expect(check({ name: 'Zinc', amount: 15, unit: '' })).toMatch(/Choose the unit/);
    expect(check({ name: '', amount: 15, unit: 'mg' })).toMatch(/no name/);
    expect(check({ name: 'Zlnk', amount: 15, unit: 'mg', percent: 136 })).toMatch(/does not recognise this name/);
  });
  it("use the Daily Value for the age the label is for", () => {
    expect(check({ name: 'Vitamin D', amount: 10, unit: 'mcg', percent: 100 }, 'infant')).toBe('');
    expect(dailyValueKey({ name: 'Vitamin B12' })).toBe('vitaminB12');
    expect(dailyValueKey({ name: 'Folic Acid' })).toBe('folate');
    expect(dailyValueKey({ name: 'Lutein' })).toBe(null);
  });
  it("keep the reader's own doubt when nothing else is wrong", () => {
    expect(checkRows([{ name: 'Zinc', amount: 15, unit: 'mg', percent: 136, inside: false, doubt: 'The app was unsure of this line.' }])[0].check).toMatch(/unsure/);
  });
});

describe('mending a misread name', () => {
  it('puts right a word that is nearly a supplement word', () => {
    expect(mendName('Vitamin D3 (as Cholecalciterol)')).toBe('Vitamin D3 (as Cholecalciferol)');
    expect(mendName('Magneslum (as Magnesium Cilrate)')).toBe('Magnesium (as Magnesium Citrate)');
    expect(mendName('fitamin C')).toBe('Vitamin C');
    expect(mendName('Proprletary Blend')).toBe('Proprietary Blend');
  });
  it('leaves alone short words, codes and words with no near match', () => {
    expect(mendName('KSM-66 Ashwagandha')).toBe('KSM-66 Ashwagandha');
    expect(mendName('Vitamin B12 (as Methylcobalamin)')).toBe('Vitamin B12 (as Methylcobalamin)');
    expect(mendName('Qwzxv Root')).toBe('Qwzxv Root');
  });
});

describe('a line whose amount the photo lost', () => {
  it('is kept when it is made of ingredient words, for the amount to be added', async () => {
    const { isIngredient, settle } = await import('../src/supplements/read.js');
    const lines = ['SUPPLEMENT FACTS', 'Serving Size: One Scoop (5 g)', 'One Scoop (5 g) Contains:', 'Creatine Monohydrate se —', '*Daily Value (DV) not established'].map((text) => ({ text, confidence: 80 }));
    const read = settle(parsePanel(lines, { isIngredient }));
    expect(read.rows.length).toBe(1);
    expect(read.rows[0]).toMatchObject({ name: 'Creatine Monohydrate', amount: null });
    expect(read.rows[0].doubt).toMatch(/No amount was read/);
    expect(isIngredient('One Scoop Contains')).toBe(false);
    expect(isIngredient('xk Qw rrt vbn')).toBe(false);
  });
  it('marks a name with no word the app knows', async () => {
    const { settle } = await import('../src/supplements/read.js');
    const read = settle(parsePanel('Supplement Facts\nZinc 15 mg 136%\nUn 110 mg\nBy Noh ] ¥ - 101 b 3 g'));
    expect(read.rows.map((r) => r.name)).toEqual(['Zinc', 'Un']);
    expect(read.rows[0].doubt).toBe('');
    expect(read.rows[1].doubt).toMatch(/does not recognise this name/);
  });
});

describe('where the table ends', () => {
  it('stops at the footnotes, and takes a list after them for the other ingredients', () => {
    const read = parsePanel('Supplement Facts\nVitamin D (as cholecalciferol) 50 mcg (2000 IU) 250%\n* Percent Daily Values are based on a 2,000 calorie diet.\n† Daily Value not established.\nOlher ingredienls: Glucose syrup, sugar, water, gelatin,\ncitric acid, natural flavors, pectin.\nContains: tree nuts (coconut).\nKEEP OUT OF REACH OF CHILDREN');
    expect(read.rows.map((r) => r.name)).toEqual(['Vitamin D (as cholecalciferol)']);
    expect(read.other).toBe('Glucose syrup, sugar, water, gelatin, citric acid, natural flavors, pectin');
  });
  it('leaves out a nutrition line with stray marks before it', async () => {
    const { settle } = await import('../src/supplements/read.js');
    const read = settle(parsePanel('Supplement Facts\n1 Includes 2 g Added Sugars 4%\narbohydrate 3 g 1%\nVitamin D3 125 mcg 625%'));
    expect(read.rows.map((r) => r.name)).toEqual(['Vitamin D3']);
  });
});
