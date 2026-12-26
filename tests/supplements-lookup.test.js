// The supplements section around the score: finding a product by barcode, deciding which section
// a barcode belongs to, the amount scales, and matching ingredients to their write-ups.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { upcDigits, sameBarcode, rankLabels, fetchSupplement } from '../src/supplements/dsld.js';
import { belongsToSupplements } from '../src/supplements/belongs.js';
import { amountRows, DAILY_VALUES } from '../src/supplements/amounts.js';
import { scoreSupplement } from '../src/supplements/score.js';
import { usesFor, usesInName, firstSentence, isStale, checkedWords, shortTitle, inSentence, MATCHED_IDS, KIND_IDS } from '../src/supplements/uses.js';
import { USES } from '../src/supplements/uses-data.js';
import { build } from '../scripts/build-supplement-uses.mjs';
import { withRecent, RECENT_MAX } from '../src/supplements/state.js';
import { PAPER_TEST } from './supplements-fixtures.js';

const row = (name, amount, unit, more = {}) => ({ name, amount, unit, ...more });
const product = (name, facts, more = {}) => ({ name, audience: 'adult', perDay: 1, facts, other: '', seals: '', about: '', ...more });
const paper = (name) => PAPER_TEST.find((p) => p.name.startsWith(name));

describe('the barcode', () => {
  it('drops the extra zero a phone adds to a US barcode', () => {
    expect(upcDigits('0300054451767')).toBe('300054451767');
    expect(upcDigits('300054451767')).toBe('300054451767');
    expect(upcDigits('5000112345678')).toBe('5000112345678');
  });
  it('matches whatever spaces, dashes and zeros it is written with', () => {
    expect(sameBarcode('3 0005-4451-76 7', '300054451767')).toBe(true);
    expect(sameBarcode('0 31604 01328 8', '0031604013288')).toBe(true);
    expect(sameBarcode('0 31604 01328 8', '031604013289')).toBe(false);
    expect(sameBarcode('', '')).toBe(false);
  });
  it('tries the label still on sale first, then the newest', () => {
    const hits = [
      { _id: '8898', _source: { entryDate: '2012-06-01', offMarket: 1 } },
      { _id: '179425', _source: { entryDate: '2018-07-25', offMarket: 1 } },
      { _id: '271348', _source: { entryDate: '2022-07-21', offMarket: 0 } },
      { _id: '19095', _source: { entryDate: '2013-02-25', offMarket: 0 } },
    ];
    expect(rankLabels(hits).map((h) => h.id)).toEqual(['271348', '19095', '179425', '8898']);
    expect(rankLabels(undefined)).toEqual([]);
  });
});

describe('looking a barcode up in the NIH database', () => {
  const label = (id, upc, name) => ({ id, upcSku: upc, fullName: name, brandName: 'Example brand', entryDate: '2024-03-01', servingSizes: [{ order: 1, maxQuantity: 1, maxDailyServings: 1, unit: 'Tablet(s)' }], ingredientRows: [{ name: 'Vitamin C', quantity: [{ servingSizeOrder: 1, servingSizeQuantity: 1, quantity: 250, unit: 'mg' }] }] });
  const answer = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  let asked;
  const serve = (search, labels) => vi.stubGlobal('fetch', vi.fn(async (url) => {
    asked.push(String(url));
    if (String(url).includes('search-filter')) return answer(search);
    const id = String(url).split('/label/')[1];
    return labels[id] ? answer(labels[id]) : answer(null, 404);
  }));
  beforeEach(() => { asked = []; });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the barcode as one phrase and reads the label it finds', async () => {
    serve({ hits: [{ _id: '7', _source: { entryDate: '2024-03-01', offMarket: 0 } }] }, { 7: label(7, '0 12345 67890 5', 'Vitamin C 250 mg') });
    const found = await fetchSupplement('0012345678905');
    expect(decodeURIComponent(asked[0])).toContain('q="012345678905"');
    expect(found.name).toBe('Vitamin C 250 mg');
    expect(found.code).toBe('0012345678905');
    expect(scoreSupplement(found).score).toBe(100);
  });
  it('passes over a label that only mentions the digits', async () => {
    serve({ hits: [{ _id: '1', _source: { entryDate: '2025-01-01' } }, { _id: '2', _source: { entryDate: '2020-01-01' } }] },
      { 1: label(1, '9 99999 99999 9', 'Something else'), 2: label(2, '012345678905', 'The right one') });
    expect((await fetchSupplement('012345678905')).name).toBe('The right one');
  });
  it('answers null for a barcode that is not there, and for one too short to be a barcode', async () => {
    serve({ hits: [] }, {});
    expect(await fetchSupplement('012345678905')).toBe(null);
    expect(await fetchSupplement('123')).toBe(null);
  });
  it('says so plainly when the database cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchSupplement('012345678905')).rejects.toThrow('The supplement database could not be reached');
    vi.stubGlobal('fetch', vi.fn(async () => answer(null, 500)));
    await expect(fetchSupplement('012345678905')).rejects.toThrow('The supplement database could not be reached');
  });
});

describe('which section a product from the food database belongs to', () => {
  const food = (name, categories = [], kcal = null) => ({ name, categoriesTags: categories, per100: { kcal } });
  it('sends what the food database files under supplements to Supplements', () => {
    expect(belongsToSupplements(food('Vitamin D3 2000 IU', ['dietary-supplements', 'vitamins']))).toBe(true);
    expect(belongsToSupplements(food('Daily gummies', ['food-supplements']))).toBe(true);
  });
  it('keeps protein powders, shakes and bars with Food', () => {
    expect(belongsToSupplements(food('Whey Protein Powder Chocolate', ['dietary-supplements', 'protein-powders'], 380))).toBe(false);
    expect(belongsToSupplements(food('Chocolate Protein Shake', ['dietary-supplements']))).toBe(false);
    expect(belongsToSupplements(food('Peanut Protein Bar', ['dietary-supplements', 'bars']))).toBe(false);
    expect(belongsToSupplements(food('Vitamin Water Zero', ['beverages']))).toBe(false);
  });
  it('goes by the name when the product has no nutrition figures', () => {
    expect(belongsToSupplements(food('Melatonin 5 mg tablets'))).toBe(true);
    expect(belongsToSupplements(food('Fish Oil 1200 mg softgels'))).toBe(true);
    expect(belongsToSupplements(food('Calcium fortified orange juice', [], 45))).toBe(false);
    expect(belongsToSupplements(food('Creamy Peanut Butter', ['spreads'], 590))).toBe(false);
    expect(belongsToSupplements(food('Corn Flakes'))).toBe(false);
    expect(belongsToSupplements(null)).toBe(false);
  });
});

describe('how an amount compares', () => {
  const rowsOf = (p) => { const r = scoreSupplement(p); return amountRows(p, r); };
  it('sets the amount beside the Daily Value and the limits', () => {
    const [d] = rowsOf(product('Vitamin D3', [row('Vitamin D', 50, 'mcg')]));
    expect(d.label).toBe('Vitamin D');
    expect(d.text).toBe('50 mcg (2,000 IU)');
    expect(d.percent).toBe(250);
    expect(d.tone).toBe('ok');
    expect(d.scale.product).toBeCloseTo(1 / 3, 5);
    expect(d.scale.dailyValue).toBeCloseTo(20 / 150, 5);
  });
  it('marks an amount at or above the US limit, and one above only the EU limit', () => {
    expect(rowsOf(product('Vitamin D3', [row('Vitamin D', 250, 'mcg')]))[0].tone).toBe('over');
    expect(rowsOf(product('Vitamin D3', [row('Vitamin D', 250, 'mcg')]))[0].scale.product).toBe(1);
    const [zinc] = rowsOf(product('Zinc', [row('Zinc', 30, 'mg')]));
    expect(zinc.tone).toBe('eu');
    expect(zinc.line).toBe('Above the EU limit of 25 mg, within the US limit of 40 mg');
    expect(rowsOf(product('Magnesium', [row('Magnesium', 400, 'mg')]))[0].line).toBe('Above the US upper limit of 350 mg, set to avoid loose stools');
  });
  it('agrees with the score on every product scored by hand', () => {
    for (const item of PAPER_TEST) {
      const result = scoreSupplement(item);
      if (result.fixed) continue;
      const over = amountRows(item, result).filter((r) => r.tone === 'over').length;
      const usRows = result.rows.filter((r) => r.part === 'limits' && !/EU limit/.test(r.label)).length;
      expect([item.name, over]).toEqual([item.name, usRows]);
    }
  });
  it('uses the Daily Values and limits for the age the label is aimed at', () => {
    const [zinc] = rowsOf(product('Kids Zinc', [row('Zinc', 5, 'mg')], { audience: 'child1' }));
    expect(zinc.dailyValue).toBe(3);
    expect(zinc.us).toBe(7);
    expect(DAILY_VALUES.iron.pregnancy).toBe(27);
    expect(DAILY_VALUES.vitaminD.infant).toBe(10);
  });
  it('lists a nutrient with a Daily Value and no limit plainly', () => {
    const [b12] = rowsOf(product('B12', [row('Vitamin B12', 500, 'mcg')]));
    expect(b12.tone).toBe('plain');
    expect(b12.scale).toBe(null);
    expect(b12.percent).toBe(20833);
  });
  it('says when a label does not give the form of niacin', () => {
    expect(rowsOf(product('Multi', [row('Niacin', 20, 'mg')]))[0].note).toMatch(/does not say which form/);
    expect(rowsOf(product('Multi', [row('Niacin', 20, 'mg', { forms: ['Nicotinic Acid'] })]))[0].note).toBe('');
    expect(rowsOf(product('Multi', [row('Niacin', 20, 'mg', { forms: ['Niacinamide'] })]))[0].text).toBe('20 mg as niacinamide');
  });
  it('follows the order of a label and multiplies by the servings a day', () => {
    const rows = rowsOf(product('Multi', [row('Zinc', 5, 'mg'), row('Vitamin C', 60, 'mg'), row('Thiamin', 1.2, 'mg')], { perDay: 2 }));
    expect(rows.map((r) => r.key)).toEqual(['vitaminC', 'thiamin', 'zinc']);
    expect(rows.map((r) => r.amount)).toEqual([120, 2.4, 10]);
  });
});

describe('which write-ups go with a product', () => {
  const used = (p) => usesFor(p, scoreSupplement(p));
  it('describes a product with many vitamins and minerals as a multivitamin', () => {
    const multi = used(paper('Centrum Adults'));
    expect(multi.main).toEqual(['multivitamins']);
    expect(multi.also).toEqual(expect.arrayContaining(['vitamin-d', 'zinc', 'folate-and-folic-acid']));
    expect(used(paper('Prenatal Multi')).main).toEqual(['multivitamins']);
  });
  it('puts what the product is named for first', () => {
    expect(used(paper('Melatonin 5 mg')).main[0]).toBe('melatonin');
    expect(used(paper('Magnesium Glycinate')).main[0]).toBe('magnesium');
    expect(used(paper('Garcinia Cambogia')).main[0]).toBe('green-tea-extract-and-weight-loss-ingredients');
  });
  it('puts herbs and stimulants ahead of a pinch of vitamins, and full write-ups ahead of one-liners', () => {
    expect(used(paper('C4 Original')).main).toEqual(['creatine', 'caffeine', 'beta-alanine']);
  });
  it('shows three cards at most and counts what has no write-up', () => {
    const many = used(product('Mix', [row('Ashwagandha', 300, 'mg'), row('Ginkgo', 60, 'mg'), row('Valerian', 100, 'mg'), row('Cranberry', 100, 'mg'), row('Moon dust', 5, 'mg')]));
    expect(many.main.length).toBe(3);
    expect(many.also).toEqual(['cranberry']);
    expect(many.unmatched).toBe(1);
  });
  it('tells beta-carotene from vitamin A, and knows the eye formula', () => {
    expect(used(paper('Beta Carotene')).main).toEqual(['beta-carotene']);
    expect(used(paper('Vitamin A 10,000 IU')).main).toEqual(['vitamin-a']);
    expect(used(paper('PreserVision')).main).toEqual(['the-eye-formula']);
  });
  it('does not take the form of a vitamin for a second ingredient', () => {
    expect(used(product('Vitamin A', [row('Vitamin A', 3000, 'mcg', { forms: ['Fish Liver Oil'] })])).main).toEqual(['vitamin-a']);
    expect(used(product('B5', [row('Pantothenic Acid', 10, 'mg', { forms: ['Calcium D-Pantothenate'] })])).main).toEqual([]);
  });
  it('finds a write-up from a name alone', () => {
    expect(usesInName('Vitamin D3 2000 IU softgels')).toEqual(['vitamin-d']);
    expect(usesInName("Kids' Complete Multivitamin Gummies")).toEqual(['multivitamins']);
    expect(usesInName('Corn Flakes')).toEqual([]);
  });
});

describe('the write-ups', () => {
  it('are in step with docs/supplements-uses.md', () => {
    const doc = readFileSync(new URL('../docs/supplements-uses.md', import.meta.url), 'utf8');
    const made = readFileSync(new URL('../src/supplements/uses-data.js', import.meta.url), 'utf8');
    expect(build(doc)).toBe(made);
  });
  it('each have what the page shows, and a source', () => {
    for (const use of USES) {
      expect([use.id, Boolean(use.what || (use.idea && use.tested))]).toEqual([use.id, true]);
      expect([use.id, /\]\(https:\/\//.test(use.sources)]).toEqual([use.id, true]);
      expect(use.checked).toMatch(/^\d{4}-\d{2}$/);
    }
    expect(USES.length).toBe(57);
  });
  it('never give an idea without what testing showed', () => {
    for (const use of USES) if (use.idea) expect([use.id, use.short ? Boolean(use.tested) : true]).toEqual([use.id, true]);
  });
  it('are all reachable from an ingredient, and every match has a write-up', () => {
    const ids = USES.map((use) => use.id);
    for (const id of [...MATCHED_IDS, ...KIND_IDS]) expect(ids).toContain(id);
    // Protein products stay on the food side, so nothing points at the protein write-up.
    expect(ids.filter((id) => !MATCHED_IDS.includes(id) && !KIND_IDS.includes(id))).toEqual(['protein']);
  });
  it('cut a finding to its first sentence for the short card', () => {
    expect(firstSentence('preventing rickets (soft bones) in infants and children. Paediatricians advise 400 IU a day for infants.')).toBe('preventing rickets (soft bones) in infants and children.');
    expect(firstSentence('0.1 mg to 5 mg, most often 2 mg.')).toBe('0.1 mg to 5 mg, most often 2 mg.');
    expect(firstSentence('depression.')).toBe('depression.');
  });
  it('show when they were checked, and turn amber after a year', () => {
    expect(checkedWords('2026-12')).toBe('Dec 2026');
    expect(isStale('2026-12', new Date(2027, 11, 20))).toBe(false);
    expect(isStale('2026-12', new Date(2028, 0, 2))).toBe(true);
  });
  it('read naturally inside a sentence', () => {
    expect(shortTitle('Thiamin (vitamin B1) and riboflavin (vitamin B2)')).toBe('Thiamin and riboflavin');
    expect(inSentence('Vitamin D')).toBe('vitamin D');
    expect(inSentence("St John's wort")).toBe("St John's wort");
    expect(inSentence('The eye formula (vitamins C and E, zinc, copper, lutein and zeaxanthin)')).toBe('the eye formula');
    expect(inSentence('Coenzyme Q10')).toBe('coenzyme Q10');
  });
});

describe('recently opened', () => {
  it('puts the newest first, each product once, and keeps a limited number', () => {
    let recent = [];
    for (let i = 0; i < RECENT_MAX + 5; i += 1) recent = withRecent(recent, { code: String(i) });
    recent = withRecent(recent, { code: '20', score: 97 });
    expect(recent.length).toBe(RECENT_MAX);
    expect(recent[0]).toEqual({ code: '20', score: 97 });
    expect(recent.filter((r) => r.code === '20').length).toBe(1);
  });
});

describe('the section is on for everyone', () => {
  const KEY = 'family-food-scanner.supplements.v1';
  let store;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } });
    vi.stubGlobal('window', { dispatchEvent: () => {}, addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal('Event', class { constructor(type) { this.type = type; } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows on a phone that has never saved anything', async () => {
    const { loadSupplements, supplementsOn } = await import('../src/supplements/state.js');
    expect(supplementsOn()).toBe(true);
    expect(loadSupplements().hidden).toBe(false);
  });
  it('shows on a phone that had it off while it was being built', async () => {
    const { supplementsOn } = await import('../src/supplements/state.js');
    store[KEY] = JSON.stringify({ on: false, custom: {}, recent: [] });
    expect(supplementsOn()).toBe(true);
  });
  it('stays hidden on a phone that hides it, and comes back when shown again', async () => {
    const { supplementsOn, saveSupplements, loadSupplements } = await import('../src/supplements/state.js');
    saveSupplements({ hidden: true });
    expect(supplementsOn()).toBe(false);
    expect(JSON.parse(store[KEY]).hidden).toBe(true);
    saveSupplements({ hidden: false });
    expect(supplementsOn()).toBe(true);
    // Hiding the section keeps what the phone had saved.
    saveSupplements({ custom: { 1: { name: 'Mine' } }, hidden: true });
    saveSupplements({ hidden: false });
    expect(loadSupplements().custom[1].name).toBe('Mine');
  });
  it('gives the supplement database less time when it is only the last place tried', async () => {
    const { QUICK_MS } = await import('../src/supplements/dsld.js');
    const { TIME_LIMIT_MS } = await import('../src/lib/net.js');
    expect(QUICK_MS).toBeLessThan(TIME_LIMIT_MS);
  });
});
