// Lists of supplements: which kind a product is, the order of a list, "better options", the search
// by name, and the catalogue kept in the app.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { KINDS, kindOf, kindById } from '../src/supplements/kinds.js';
import { rankSupplements, standing } from '../src/supplements/ranking.js';
import { searchSupplements, fetchSupplement } from '../src/supplements/dsld.js';
import { scoreSupplement } from '../src/supplements/score.js';
import { CATALOGUE, CATALOGUE_MADE } from '../src/supplements/catalogue-data.js';
import { PAPER_TEST } from './supplements-fixtures.js';

const row = (name, amount, unit, more = {}) => ({ name, amount, unit, ...more });
const product = (name, facts, more = {}) => ({ code: name, name, brand: 'Example', audience: 'adult', perDay: 1, facts, other: '', seals: '', about: '', ...more });
const paper = (name) => PAPER_TEST.find((p) => p.name.startsWith(name));
const kind = (p) => (kindOf(p) || { id: null }).id;

describe('which kind a product is', () => {
  it('goes by what the product holds', () => {
    expect(kind(paper('Centrum Adults'))).toBe('multivitamins');
    expect(kind(paper('Vitamin D3 50 mcg'))).toBe('vitamin-d');
    expect(kind(paper('Biotin 10,000'))).toBe('b-vitamins');
    expect(kind(paper('Vitamin K2'))).toBe('other-vitamins');
    expect(kind(paper('Magnesium Citrate'))).toBe('minerals');
    expect(kind(paper('Fish Oil 1200'))).toBe('fish-oil');
    expect(kind(paper('Align Probiotic'))).toBe('probiotics');
    expect(kind(paper('KSM-66 Ashwagandha'))).toBe('herbal');
    expect(kind(paper('Melatonin 5 mg'))).toBe('sleep');
    expect(kind(paper('Micronized Creatine'))).toBe('sports');
  });
  it('puts who it is for first', () => {
    expect(kind(paper('Flintstones Complete'))).toBe('children');
    expect(kind(paper('Kids Sleep Gummies'))).toBe('children');
    expect(kind(paper('D-Vi-Sol'))).toBe('children');
    expect(kind(paper('Prenatal Multi'))).toBe('prenatal');
  });
  it('does not take a product for adults and children alike for a children\'s product', () => {
    const both = product('Daily Probiotic', [row('Lactobacillus rhamnosus GG', 10, 'billion CFU')], { audience: 'child4', source: 'nih' });
    expect(kind(both)).toBe('probiotics');
    expect(kind({ ...both, source: 'label' })).toBe('children');
  });
  it('sends every risky kind to sports and weight loss', () => {
    expect(kind(paper('C4 Original'))).toBe('sports');
    expect(kind(paper('Garcinia Cambogia'))).toBe('sports');
    expect(kind(paper('Nugenix'))).toBe('sports');
  });
  it('reads a B-complex by its name, though vitamin C is on its label too', () => {
    expect(kind(paper('Super B-Complex'))).toBe('b-vitamins');
  });
  it('has no kind for a product it cannot place, or cannot score', () => {
    expect(kindOf(product('Moon Dust', [row('Moon dust', 5, 'mg')]))).toBe(null);
    expect(kindOf(product('Empty', []))).toBe(null);
  });
  it('finds a kind for nearly every product scored by hand', () => {
    const none = PAPER_TEST.filter((p) => !kindOf(p)).map((p) => p.name);
    expect(none.length).toBeLessThanOrEqual(1);
  });
});

describe('the order of a list', () => {
  const d = (name, mcg, more) => product(name, [row('Vitamin D', mcg, 'mcg')], more);
  it('is by score, highest first', () => {
    const { ranked } = rankSupplements([d('D 250', 250), d('D 25', 25), d('D 125', 125)]);
    expect(ranked.map((r) => r.product.name)).toEqual(['D 25', 'D 125', 'D 250']);
    expect(ranked.map((r) => r.result.score)).toEqual([100, 79, 49]);
  });
  it('puts a testing seal first among equals, then goes by brand', () => {
    const { ranked } = rankSupplements([d('D a', 25, { brand: 'Zeta' }), d('D b', 25, { brand: 'Alpha' }), d('D c', 25, { brand: 'Midway', seals: 'USP Verified' })]);
    expect(ranked.map((r) => r.product.brand)).toEqual(['Midway', 'Alpha', 'Zeta']);
  });
  it('lists a product once, and the person\'s own version in place of the record', () => {
    const mine = { ...d('D 250', 25), source: 'label' };
    const { ranked } = rankSupplements([d('D 250', 250), d('D 250', 250), { ...d('D 250', 250), code: 'another-version' }], { own: { 'D 250': mine } });
    expect(ranked.length).toBe(1);
    expect(ranked[0].result.score).toBe(100);
  });
  it('counts what could not be scored and leaves it out', () => {
    const { ranked, unscored } = rankSupplements([d('D 25', 25), product('No facts', [])]);
    expect(ranked.length).toBe(1);
    expect(unscored).toBe(1);
  });
  it('says how a product stands among the others', () => {
    const { ranked } = rankSupplements([d('D 250', 250), d('D 25', 25), d('D 50', 50), d('D 125', 125), d('D 126', 125)]);
    expect(standing(ranked, 'D 125')).toEqual({ score: 79, higher: 2, same: 1, of: 4 });
    expect(standing(ranked, 'D 25')).toEqual({ score: 100, higher: 0, same: 1, of: 4 });
    expect(standing(ranked, 'not here')).toBe(null);
  });
});

describe('searching the NIH database by name', () => {
  const label = (id, upc, name) => ({ id, upcSku: upc, fullName: name, brandName: 'Example brand', entryDate: '2024-03-01', servingSizes: [{ order: 1, maxQuantity: 1, maxDailyServings: 1, unit: 'Tablet(s)' }], ingredientRows: [{ name: 'Vitamin C', quantity: [{ servingSizeOrder: 1, servingSizeQuantity: 1, quantity: 250, unit: 'mg' }] }] });
  const answer = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  afterEach(() => vi.unstubAllGlobals());
  const serve = (ids, labels, asked = []) => vi.stubGlobal('fetch', vi.fn(async (url) => {
    asked.push(decodeURIComponent(String(url)));
    if (String(url).includes('search-filter')) return answer({ hits: ids.map((id) => ({ _id: String(id), _source: {} })) });
    const id = String(url).split('/label/')[1];
    if (labels[id] === 'down') throw new TypeError('Failed to fetch');
    return labels[id] ? answer(labels[id]) : answer(null, 404);
  }));

  it('asks for products still on sale, then reads each label for its amounts', async () => {
    const asked = [];
    serve([1, 2], { 1: label(1, '0 12345 67890 5', 'Vitamin C 250 mg'), 2: label(2, '', 'Vitamin C Powder') }, asked);
    const found = await searchSupplements('vitamin c "tablets"');
    expect(asked[0]).toContain('q=vitamin c tablets');
    expect(asked[0]).toContain('status=1');
    expect(found.map((p) => p.name)).toEqual(['Vitamin C 250 mg', 'Vitamin C Powder']);
    expect(found.map((p) => p.code)).toEqual(['012345678905', 'nih-2']);
    expect(scoreSupplement(found[0]).score).toBe(100);
  });
  it('keeps what it could read when one label fails', async () => {
    serve([1, 2, 3], { 1: label(1, '012345678905', 'One'), 2: 'down', 3: label(3, '012345678912', 'Three') });
    expect((await searchSupplements('vitamin')).map((p) => p.name)).toEqual(['One', 'Three']);
  });
  it('says so when nothing could be read, and asks nothing for a single letter', async () => {
    serve([1, 2], { 1: 'down', 2: 'down' });
    await expect(searchSupplements('vitamin')).rejects.toThrow('The supplement database could not be reached');
    expect(await searchSupplements('v')).toEqual([]);
  });
  it('opens a product with no barcode by its NIH label number', async () => {
    const asked = [];
    serve([], { 2: label(2, '', 'Vitamin C Powder') }, asked);
    const found = await fetchSupplement('nih-2');
    expect(found.name).toBe('Vitamin C Powder');
    expect(found.code).toBe('nih-2');
    expect(asked.length).toBe(1);
  });
});

describe('the catalogue kept in the app', () => {
  it('says when it was made', () => {
    expect(CATALOGUE_MADE).toMatch(/^\d{4}-\d{2}$/);
  });
  it('holds products for every kind, each of them scored and of that kind', () => {
    for (const k of KINDS) {
      const mine = CATALOGUE.filter((p) => p.kind === k.id);
      expect([k.id, mine.length >= 3]).toEqual([k.id, true]);
    }
    for (const p of CATALOGUE) {
      const result = scoreSupplement(p);
      expect([p.name, result.state]).toEqual([p.name, 'scored']);
      expect([p.name, (kindOf(p, result) || {}).id]).toEqual([p.name, p.kind]);
      expect(kindById(p.kind)).not.toBe(null);
      expect(p.code).toMatch(/^\d{8,14}$/);
    }
  });
  it('lists no product twice', () => {
    const codes = CATALOGUE.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('a figure in a record that cannot be right', () => {
  const multi = (more = {}) => product('Senior Multi', [row('Vitamin A', 1050, 'mg', { percent: 117 }), row('Vitamin C', 120, 'mg', { percent: 133 }), row('Vitamin D3', 25, 'mg', { percent: 125 })], more);
  it('is not scored: milligrams typed for micrograms would put a multivitamin at 250 times the limit', () => {
    const result = scoreSupplement(multi());
    expect(result.state).toBe('suspect');
    expect(result.score).toBe(null);
    expect(result.suspect.map((s) => s.label)).toEqual(['preformed vitamin A', 'vitamin D']);
    expect(result.suspect[1].text).toBe('The record gives vitamin D as 25,000 mcg a day, 250 times the upper limit');
  });
  it('is left out of a list, and counted', () => {
    const { ranked, unscored } = rankSupplements([multi(), product('Fine', [row('Vitamin C', 120, 'mg')])]);
    expect(ranked.map((r) => r.product.name)).toEqual(['Fine']);
    expect(unscored).toBe(1);
    expect(kindOf(multi())).toBe(null);
  });
  it("is scored as given once the person has entered it from the bottle", () => {
    expect(scoreSupplement(multi({ source: 'label' })).state).toBe('scored');
  });
  it('does not catch the highest real doses', () => {
    expect(scoreSupplement(product('D 50,000 IU', [row('Vitamin D', 1250, 'mcg')])).score).toBe(24);
    expect(scoreSupplement(product('Niacin 1000', [row('Niacin', 1000, 'mg', { forms: ['Nicotinic Acid'] })], { perDay: 2 })).state).toBe('scored');
    expect(scoreSupplement(product('B6 500', [row('Vitamin B6', 500, 'mg')])).state).toBe('scored');
  });
  it('catches an amount typed too small beside a percent that points over the limit', () => {
    const hidden = scoreSupplement(product('Vitamin A', [row('Vitamin A', 3.6, 'mcg', { percent: 400, forms: ['Retinyl Palmitate'] })]));
    expect(hidden.state).toBe('suspect');
    expect(hidden.suspect[0].text).toMatch(/does not go with the 400% of the Daily Value beside it/);
  });
  it('lets a harmless slip pass, and a label printed before the Daily Values changed', () => {
    // Vitamin C typed as 60 mcg beside 67%: the percent points to 60 mg, nowhere near a limit.
    expect(scoreSupplement(product('Multi', [row('Vitamin C', 60, 'mcg', { percent: 67 })])).state).toBe('scored');
    // Biotin at 300 mcg was 100% of the older Daily Value and is 1,000% of today's.
    expect(scoreSupplement(product('Biotin', [row('Biotin', 300, 'mcg', { percent: 100 })])).state).toBe('scored');
    expect(scoreSupplement(product('D', [row('Vitamin D', 50, 'mcg', { percent: 500 })])).score).toBe(100);
  });
  it('leaves every product scored by hand as it was', () => {
    for (const item of PAPER_TEST) expect([item.name, scoreSupplement(item).state]).toEqual([item.name, 'scored']);
  });
});
