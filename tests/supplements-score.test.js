// The supplement score: the rules of docs/supplements-rubric.md, checked against the 73 products
// scored by hand in step 2 and against each rule on its own. Nothing here touches the food score.
import { describe, it, expect } from 'vitest';
import { scoreSupplement, sealOf, kindOf, bandFor } from '../src/supplements/score.js';
import { dailyAmounts, hiddenBlends, toMcg } from '../src/supplements/facts.js';
import { fromNihLabel, audienceOf } from '../src/supplements/nih.js';
import { PAPER_TEST } from './supplements-fixtures.js';

const row = (name, amount, unit, more = {}) => ({ name, amount, unit, ...more });
const product = (name, facts, more = {}) => ({ name, audience: 'adult', perDay: 1, facts, other: '', seals: '', about: '', ...more });
const score = (...args) => scoreSupplement(product(...args)).score;
const labels = (result) => result.rows.map((r) => r.label).join(' | ');

describe('the products scored by hand in step 2', () => {
  for (const item of PAPER_TEST) {
    it(`${item.brand} ${item.name} scores ${item.paper}`, () => {
      expect(scoreSupplement(item).score).toBe(item.paper);
    });
  }
});

describe('the four words', () => {
  it('match the food and beauty bands', () => {
    expect(bandFor(100).label).toBe('Excellent');
    expect(bandFor(80).label).toBe('Excellent');
    expect(bandFor(79).label).toBe('Good');
    expect(bandFor(49).label).toBe('Poor');
    expect(bandFor(24).label).toBe('Bad');
  });
  it('gives no score without a Supplement Facts panel', () => {
    expect(scoreSupplement(product('Mystery pills', [])).state).toBe('none');
  });
  it('scores a plain, modest vitamin 100', () => {
    expect(score('Vitamin C 250 mg', [row('Vitamin C', 250, 'mg')])).toBe(100);
  });
});

describe('ingredients regulators have acted on', () => {
  it('fixes the score at 10 for an ingredient FDA has ruled against', () => {
    const result = scoreSupplement(product('Energy Powder', [row('DMAA', 50, 'mg'), row('Caffeine', 100, 'mg')]));
    expect(result.score).toBe(10);
    expect(result.band.label).toBe('Bad');
    expect(result.flags[0].label).toBe('DMAA');
  });
  it('knows a trade name and a claim on the pack', () => {
    expect(score('Powder', [row('Stimulant Matrix', 1870, 'mg', { parts: [row('Geranaburn', null, '')] })])).toBe(10);
    expect(score('Powder', [row('Beta-Alanine', 2, 'g')], { seals: 'DMAA enhanced' })).toBe(10);
    expect(score('Calm', [row('Mitragynine', 80, 'mg')])).toBe(10);
  });
  it('does not take "ephedra free" for ephedra', () => {
    expect(score('Vitamin C', [row('Vitamin C', 250, 'mg')], { about: 'Ephedra free. Contains no DMAA.' })).toBe(100);
  });
  it('takes 20 points for an FDA safety warning, Good at best', () => {
    const result = scoreSupplement(product('Herbal', [row('Vinpocetine', 10, 'mg')]));
    expect(result.score).toBe(79);
    expect(result.flags[0].label).toBe('vinpocetine');
  });
  it('caps red yeast rice at Poor', () => {
    expect(score('Red Yeast Rice 600 mg', [row('Red Yeast Rice', 1.2, 'g')])).toBe(49);
  });
  it('handles green tea extract by its EGCG', () => {
    const extract = (egcg) => [row('Green Tea Leaf Extract', 1000, 'mg', { parts: egcg === null ? undefined : [row('Epigallocatechin Gallate', egcg, 'mg')] })];
    expect(score('Green Tea', extract(200))).toBe(100);
    expect(score('Green Tea', extract(800))).toBe(49);
    expect(score('Green Tea', extract(null))).toBe(90);
  });
});

describe('dose against the upper limits', () => {
  it('counts a pill at the limit as over when the limit counts food too', () => {
    expect(score('Vitamin D3', [row('Vitamin D', 99, 'mcg')])).toBe(100);
    expect(score('Vitamin D3', [row('Vitamin D', 100, 'mcg')])).toBe(79);
    expect(score('Vitamin D3', [row('Vitamin D', 4000, 'IU')])).toBe(79);
  });
  it('gets stricter at twice and four times the limit', () => {
    expect(score('Vitamin D3', [row('Vitamin D', 250, 'mcg')])).toBe(49);
    expect(score('Vitamin D3', [row('Vitamin D', 400, 'mcg')])).toBe(24);
  });
  it('takes 5 points above the EU limit only', () => {
    const result = scoreSupplement(product('B-50', [row('Vitamin B6', 50, 'mg')]));
    expect(result.score).toBe(95);
    expect(result.notes).toContain('euLimit');
    expect(score('B6', [row('Vitamin B6', 12, 'mg')])).toBe(100);
  });
  it('counts the EU-only points for two nutrients at most', () => {
    expect(score('Trio', [row('Vitamin B6', 50, 'mg'), row('Zinc', 30, 'mg'), row('Selenium', 300, 'mcg')])).toBe(90);
  });
  it('lets a supplement-only limit be reached but not passed', () => {
    expect(score('Folic Acid', [row('Folic Acid', 1000, 'mcg')])).toBe(100);
    expect(score('Folic Acid', [row('Folic Acid', 1200, 'mcg')])).toBe(79);
  });
  it('uses the limits for the age the label is aimed at', () => {
    const zinc = [row('Zinc', 15, 'mg')];
    expect(score('Zinc', zinc)).toBe(100);
    expect(score('Kids Zinc', zinc, { audience: 'child4' })).toBe(79);
    expect(score('Baby D drops', [row('Vitamin D', 10, 'mcg')], { audience: 'infant' })).toBe(100);
    expect(score('Baby D drops', [row('Vitamin D', 25, 'mcg')], { audience: 'infant' })).toBe(79);
  });
  it('multiplies by the servings a day', () => {
    expect(score('Vitamin D3', [row('Vitamin D', 50, 'mcg')], { perDay: 2 })).toBe(79);
    expect(score('Vitamin A', [row('Vitamin A', 7500, 'mcg', { forms: ['Retinyl Palmitate'] })], { perDay: 3 / 7 })).toBe(79);
  });
  it('takes only 5 for a limit set to prevent stomach upset or flushing', () => {
    expect(score('Calm', [row('Magnesium', 400, 'mg', { forms: ['Magnesium Citrate'] })])).toBe(95);
    expect(score('Iron', [row('Iron', 65, 'mg')])).toBe(95);
    expect(score('Vitamin C', [row('Vitamin C', 2000, 'mg')])).toBe(100);
  });
  it('treats niacin by its form', () => {
    expect(score('B3', [row('Niacin', 100, 'mg', { forms: ['Niacinamide'] })])).toBe(100);
    expect(score('B3', [row('Niacin', 500, 'mg', { forms: ['Nicotinic Acid'] })])).toBe(79);
    expect(score('Slo-Release B3', [row('Niacin', 500, 'mg', { forms: ['Nicotinic Acid'] })])).toBe(49);
  });
});

describe('reading the panel', () => {
  it('converts units', () => {
    expect(toMcg(1, 'mg')).toBe(1000);
    expect(toMcg(400, 'mcg DFE')).toBe(400);
    expect(toMcg(2, 'Gram(s)')).toBe(2e6);
    expect(toMcg(5, 'billion CFU')).toBe(null);
  });
  it('counts only the preformed part of vitamin A', () => {
    const mixed = dailyAmounts(product('Multi', [row('Vitamin A', 1000, 'mcg', { note: 'as 30% Beta-Carotene' })])).amounts.vitaminA;
    expect(Math.round(mixed.amount)).toBe(700);
    const carotene = dailyAmounts(product('Multi', [row('Vitamin A', 2500, 'IU', { forms: ['Beta-Carotene'] })])).amounts.vitaminA;
    expect(carotene.amount).toBe(0);
  });
  it('counts vitamin A as preformed when the label gives no form, and says so', () => {
    const result = scoreSupplement(product('Vitamin A', [row('Vitamin A', 3000, 'mcg')]));
    expect(result.score).toBe(79);
    expect(result.notes).toContain('vitaminAForm');
  });
  it('reads folic acid out of folate equivalents', () => {
    expect(dailyAmounts(product('Multi', [row('Folate', 667, 'mcg DFE', { parts: [row('Folic Acid', 400, 'mcg')] })])).amounts.folicAcid.amount).toBe(400);
    expect(Math.round(dailyAmounts(product('Multi', [row('Folate', 1000, 'mcg DFE')])).amounts.folicAcid.amount)).toBe(600);
  });
  it('doubts a part far larger than the whole it sits under', () => {
    const read = dailyAmounts(product('Multi', [row('Folate', 340, 'mcg DFE', { parts: [row('Folic Acid', 200, 'mg')] })]));
    expect(Math.round(read.amounts.folicAcid.amount)).toBe(204);
    expect(read.doubts).toContain('folic acid');
  });
  it('knows natural vitamin E is stronger per IU than synthetic', () => {
    const e = (amount, unit, forms) => dailyAmounts(product('E', [row('Vitamin E', amount, unit, { forms })])).amounts.vitaminE;
    expect(Math.round(e(180, 'mg', ['DL-Alpha-Tocopheryl Acetate']).iu)).toBe(400);
    expect(Math.round(e(268, 'mg', ['D-Alpha-Tocopherol']).iu)).toBe(400);
    expect(Math.round(e(400, 'IU', ['D-Alpha-Tocopherol']).amount)).toBe(268);
  });
});

describe('doses that did harm in large trials', () => {
  it('takes 20 for vitamin E at 400 IU, Good at best', () => {
    expect(score('Vitamin E', [row('Vitamin E', 180, 'mg', { forms: ['DL-Alpha-Tocopheryl Acetate'] })])).toBe(79);
    expect(score('Vitamin E', [row('Vitamin E', 100, 'IU')])).toBe(100);
  });
  it('takes 20 for beta-carotene sold by itself, but not for the amount in a multivitamin', () => {
    expect(score('Beta Carotene', [row('Vitamin A', 7500, 'mcg', { forms: ['Beta-Carotene'] })])).toBe(79);
    expect(score('Daily Multi', [row('Vitamin A', 750, 'mcg', { forms: ['Beta-Carotene'] }), row('Vitamin C', 60, 'mg'), row('Zinc', 11, 'mg')])).toBe(100);
  });
  it('halves the points for the eye formula and keeps it at Good', () => {
    const eye = [row('Vitamin C', 250, 'mg'), row('Vitamin E', 200, 'IU'), row('Zinc', 40, 'mg'), row('Copper', 1, 'mg'), row('Lutein', 5, 'mg'), row('Zeaxanthin', 1, 'mg')];
    const result = scoreSupplement(product('Eye Vitamin', eye, { perDay: 2 }));
    expect(result.eyeFormula).toBe(true);
    expect(result.score).toBe(72);
    expect(result.band.label).toBe('Good');
  });
});

describe('openness', () => {
  const blend = (parts, amount = 1000) => row('Proprietary Blend', amount, 'mg', { parts });
  it('takes 15 for main ingredients hidden in a blend, Good at best', () => {
    expect(score('Herbal Mix', [blend([row('Maca root', null, ''), row('Tribulus', null, '')])])).toBe(79);
  });
  it('takes 5 for a small side blend', () => {
    expect(score('Multi', [row('Vitamin C', 1000, 'mg'), row('Calcium', 500, 'mg'), blend([row('Acerola', null, ''), row('Elderberry', null, '')], 50)])).toBe(95);
  });
  it('is firmer when the blend hides a stimulant', () => {
    const result = scoreSupplement(product('Mix', [blend([row('Caffeine Anhydrous', null, ''), row('Taurine', null, '')])]));
    expect(result.score).toBe(49);
    expect(result.notes).toContain('blend');
  });
  it('sees caffeine written as a chemical name', () => {
    expect(hiddenBlends(product('Mix', [blend([row('1,3,7-Trimethylpurine-2,6-dione', null, ''), row('Taurine', null, '')])]))[0].hidesFlagged).toBe(true);
  });
  it('does not treat a blend with every amount given as hidden', () => {
    expect(score('Mix', [blend([row('Beta-Alanine', 2, 'g'), row('L-Citrulline', 1.2, 'g')], 3200)])).toBe(100);
  });
  it('does not treat a list of probiotic strains as a hidden blend', () => {
    expect(score('Probiotic', [row('Probiotic Blend', null, '', { parts: [row('Lactobacillus acidophilus LA-14', null, ''), row('Bifidobacterium longum Bl-05', null, '')] })])).toBe(100);
  });
  it('expects a fish oil to state its EPA and DHA', () => {
    expect(score('Fish Oil', [row('Fish Oil', 1000, 'mg')])).toBe(90);
    expect(score('Fish Oil', [row('Fish Oil', 1000, 'mg', { parts: [row('Eicosapentaenoic Acid', 180, 'mg'), row('Docosahexaenoic Acid', 120, 'mg')] })])).toBe(100);
  });
});

describe('the kind of product', () => {
  const plain = [row('L-Carnitine', 500, 'mg')];
  it('takes 25 for a risky kind, Good at best', () => {
    const result = scoreSupplement(product('Thermogenic Fat Burner', plain));
    expect(result.score).toBe(75);
    expect(result.notes).toContain('riskyKind');
    expect(score('Daily Essentials', plain, { about: 'Total testosterone boosting formula' })).toBe(75);
  });
  it('lets a testing seal remove those points', () => {
    expect(score('Pre-Workout', plain, { seals: 'NSF Certified for Sport' })).toBe(100);
    expect(score('Pre-Workout', plain, { seals: 'GMP Certified | Made in USA | Third Party Tested' })).toBe(75);
  });
  it('caps a risky kind that hides its amounts at Poor', () => {
    expect(score('Male Enhancement', [row('Blend', 1000, 'mg', { parts: [row('Maca', null, ''), row('Tribulus', null, '')] })])).toBe(49);
  });
  it('does not take a mention of another product for the kind', () => {
    expect(kindOf(product('Creatine', plain, { about: 'Stack it with your favorite pre-workout.' }), '').risky).toBe(null);
  });
  it('takes 10 for melatonin and "brain" products unless they carry a seal', () => {
    expect(score('Sleep', [row('Melatonin', 3, 'mg')])).toBe(90);
    expect(score('Sleep', [row('Melatonin', 3, 'mg')], { seals: 'USP Dietary Supplement Verified' })).toBe(100);
    expect(score('Brain Boost', plain)).toBe(90);
  });
  it('adds 15 for a stimulant with a record of harm, Poor at best', () => {
    expect(score('Yohimbe', [row('Yohimbe', 100, 'mg')])).toBe(49);
  });
  it('adds 15 for caffeine at 400 mg a day', () => {
    expect(score('Energy', [row('Caffeine', 200, 'mg')], { perDay: 2 })).toBe(85);
    expect(score('Energy', [row('Caffeine', 200, 'mg')])).toBe(100);
  });
  it('recognises the testing seals and nothing else', () => {
    expect(sealOf({ seals: 'USP Verified' }).id).toBe('usp');
    expect(sealOf({ seals: 'NSF Certified Sport' }).id).toBe('nsf-sport');
    expect(sealOf({ seals: 'NSF Contents Certified' }).id).toBe('nsf');
    expect(sealOf({ seals: 'Informed-Sport' }).id).toBe('informed');
    expect(sealOf({ seals: 'Non GMO Project Verified | GMP Quality Assured' })).toBe(null);
  });
});

describe('form and other ingredients', () => {
  it('takes 5 for magnesium oxide in a magnesium product only', () => {
    expect(score('Magnesium 300', [row('Magnesium', 300, 'mg', { forms: ['Magnesium Oxide'] })])).toBe(95);
    expect(score('Magnesium 300', [row('Magnesium', 300, 'mg', { forms: ['Magnesium Citrate'] })])).toBe(100);
    expect(score('Daily Multi', [row('Magnesium', 50, 'mg', { forms: ['Magnesium Oxide'] })])).toBe(100);
  });
  it('takes 5 for iodine from kelp', () => {
    expect(score('Kelp', [row('Iodine', 225, 'mcg', { forms: ['Kelp'] })])).toBe(95);
  });
  it('takes 3 for titanium dioxide and for Red No. 3', () => {
    expect(score('Vitamin C', [row('Vitamin C', 250, 'mg')], { other: 'Cellulose, Titanium Dioxide' })).toBe(97);
    expect(score('Vitamin C', [row('Vitamin C', 250, 'mg')], { other: 'Gelatin, FD&C Red No. 3' })).toBe(97);
    expect(score('Vitamin C', [row('Vitamin C', 250, 'mg')], { other: 'Gelatin, FD&C Red 40' })).toBe(100);
  });
});

describe('notes shown to everyone', () => {
  const notes = (...args) => scoreSupplement(product(...args)).notes;
  it('always says it is not medical advice', () => {
    expect(notes('Vitamin C', [row('Vitamin C', 250, 'mg')])).toContain('notAdvice');
  });
  it("flags St John's wort without changing the number", () => {
    const result = scoreSupplement(product("St. John's Wort", [row("St. John's Wort extract", 300, 'mg')]));
    expect(result.score).toBe(100);
    expect(result.notes).toContain('stJohnsWort');
    expect(result.notes).toContain('surgery');
  });
  it('notes minerals, iron, vitamin K, melatonin and high-dose biotin', () => {
    expect(notes('Iron', [row('Iron', 18, 'mg')])).toEqual(expect.arrayContaining(['minerals', 'iron']));
    expect(notes('K2', [row('Vitamin K2', 100, 'mcg')])).toContain('vitaminK');
    expect(notes('Sleep', [row('Melatonin', 3, 'mg')])).toContain('melatonin');
    expect(notes('Biotin', [row('Biotin', 10000, 'mcg')])).toContain('biotinHigh');
    expect(notes('Hair', [row('Biotin', 2500, 'mcg')])).toContain('biotin');
  });
  it('notes rare liver injury for the herbs with reports of it', () => {
    expect(notes('Turmeric', [row('Turmeric root extract', 500, 'mg')])).toContain('liver');
    expect(labels(scoreSupplement(product('Turmeric', [row('Turmeric root extract', 500, 'mg')])))).toBe('');
  });
  it('notes fish oil above 1 g of EPA and DHA a day', () => {
    const oil = [row('Total Omega-3 Fatty Acids', 1280, 'mg', { parts: [row('Eicosapentaenoic Acid', 650, 'mg'), row('Docosahexaenoic Acid', 450, 'mg')] })];
    expect(notes('Omega', oil)).toContain('fishOil');
  });
});

describe('reading an NIH label record', () => {
  const label = (more) => ({ fullName: 'Test', brandName: 'Brand', servingSizes: [{ order: 1, maxQuantity: 1, maxDailyServings: 1, unit: 'Tablet(s)' }], ingredientRows: [], ...more });
  const quantity = (amount, unit, per = 1, order = 1) => ({ servingSizeOrder: order, servingSizeQuantity: per, quantity: amount, unit });
  it('picks the amount for the serving on the label and multiplies by the times a day', () => {
    const read = fromNihLabel(label({
      servingSizes: [{ order: 1, maxQuantity: 1, maxDailyServings: 2, unit: 'Softgel(s)' }],
      ingredientRows: [{ name: 'Zinc', quantity: [quantity(40, 'mg', 1), quantity(80, 'mg', 2)] }],
    }));
    expect(read.facts[0].amount).toBe(40);
    expect(read.perDay).toBe(2);
    expect(dailyAmounts(read).amounts.zinc.amount).toBe(80);
  });
  it('drops the nutrition lines and keeps what is nested', () => {
    const read = fromNihLabel(label({ ingredientRows: [
      { name: 'Calories', quantity: [quantity(10, 'Calorie(s)')] },
      { name: 'Energy Blend', quantity: [quantity(0, 'NP')], nestedRows: [{ name: 'Caffeine', quantity: [quantity(150, 'mg')] }] },
    ] }));
    expect(read.facts.length).toBe(1);
    expect(read.facts[0].amount).toBe(null);
    expect(read.facts[0].parts[0].amount).toBe(150);
  });
  it('tells who the label is for', () => {
    expect(audienceOf({ targetGroups: ['Adult (18 - 50 Years)', 'Women (not pregnant or lactating)'] })).toBe('adult');
    expect(audienceOf({ targetGroups: ['Pregnant Women', 'Adult Female (18 - 50 Years)'] })).toBe('pregnancy');
    expect(audienceOf({ targetGroups: ['Children 4 or More Years of Age'] })).toBe('child4');
    expect(audienceOf({ targetGroups: ['Children more than 1 but less than 4'] })).toBe('child1');
    expect(audienceOf({ targetGroups: ['Infants/Baby (0 - 1 Year)'] })).toBe('infant');
  });
  it('reads the other ingredients, the seals and the claims', () => {
    const read = fromNihLabel(label({
      otheringredients: { ingredients: [{ name: 'Cellulose' }, { name: 'Contains less than 2% of', nestedRows: [{ name: 'Titanium Dioxide' }] }] },
      statements: [{ type: 'Seals/Symbols', notes: 'USP Verified' }, { type: 'General Statements: All Other Content', notes: 'Supports weight loss' }, { type: 'Formulation re: Does NOT Contain', notes: 'No ephedra' }],
    }));
    expect(read.other).toContain('Titanium Dioxide');
    expect(read.seals).toBe('USP Verified');
    expect(read.about).toBe('Supports weight loss');
  });
});
