// The personal banners of the supplements section: a child in the household, and pregnancy.
// They add to a product's page and never change its score.
import { describe, it, expect } from 'vitest';
import { supplementBanners, limitFor, herbsIn } from '../src/supplements/banners.js';
import { scoreSupplement } from '../src/supplements/score.js';
import { US_LIMITS_OLDER, AGES, LASTING, COMFORT } from '../src/supplements/rules.js';
import { PAPER_TEST } from './supplements-fixtures.js';

const row = (name, amount, unit, more = {}) => ({ name, amount, unit, ...more });
const product = (name, facts, more = {}) => ({ name, brand: 'Example', audience: 'adult', perDay: 1, facts, other: '', seals: '', about: '', ...more });
const banners = (p, settings) => supplementBanners(p, scoreSupplement(p), settings);
const titles = (p, settings) => banners(p, settings).map((b) => `${b.severity}: ${b.title}`);
const paper = (name) => PAPER_TEST.find((p) => p.name.startsWith(name));

describe('with nothing set', () => {
  it('shows no banner on any product', () => {
    for (const item of PAPER_TEST) expect([item.name, banners(item, {}).length]).toEqual([item.name, 0]);
  });
});

describe('a child in the household', () => {
  const kidsZinc = product('Kids Zinc Chewable', [row('Zinc', 10, 'mg')], { audience: 'child4', forChildren: true });
  it("checks a children's product against the limit for the age set, not the age on the label", () => {
    expect(scoreSupplement(kidsZinc).score).toBe(100);
    const [banner] = banners(kidsZinc, { ages: ['child1'] });
    expect(banner.severity).toBe('danger');
    expect(banner.title).toBe('Above the upper limit for a child of 1 to 3');
    expect(banner.text).toMatch(/zinc 10 mg a day \(limit 7 mg\)/);
    expect(titles(kidsZinc, { ages: ['child4'] })).toEqual([]);
    expect(titles(kidsZinc, { ages: ['child9', 'child14'] })).toEqual([]);
  });
  it('names the youngest age that is over when several are set', () => {
    expect(titles(kidsZinc, { ages: ['child14', 'child1', 'child4'] })).toEqual(['danger: Above the upper limit for a child of 1 to 3']);
  });
  it('knows the limits for older children', () => {
    expect(limitFor('zinc', 'child9')).toBe(23);
    expect(limitFor('zinc', 'child14')).toBe(34);
    expect(limitFor('vitaminA', 'child9')).toBe(1700);
    expect(limitFor('zinc', 'child4')).toBe(12);
    expect(limitFor('magnesium', 'child1')).toBe(65);
    expect(limitFor('biotin', 'child9')).toBe(null);
    const teen = product('Teen Zinc', [row('Zinc', 30, 'mg')], { name: 'Kids & Teens Zinc' });
    expect(titles(teen, { ages: ['child14'] })).toEqual([]);
    expect(titles(teen, { ages: ['child9'] })).toEqual(['danger: Above the upper limit for a child of 9 to 13']);
  });
  it('has limits for older children that are never below the younger ones, nor above the adult ones', () => {
    for (const [key, limit9] of Object.entries(US_LIMITS_OLDER.child9)) {
      const table = LASTING[key] || COMFORT[key];
      const limit4 = table.child4[1];
      const limit14 = US_LIMITS_OLDER.child14[key];
      const adult = table.adult[1];
      expect([key, limit4 === null || limit9 >= limit4, limit14 >= limit9]).toEqual([key, true, true]);
      // Calcium is the one exception NIH gives: 3,000 mg at 9 to 18, 2,500 mg for adults.
      if (key !== 'calcium') expect([key, limit14 <= adult]).toEqual([key, true]);
    }
    expect(AGES.map((a) => a.id)).toEqual(['infant', 'child1', 'child4', 'child9', 'child14']);
  });
  it('adds nothing to a product made for adults', () => {
    expect(titles(product('Zinc 50 mg', [row('Zinc', 50, 'mg')]), { ages: ['child4'] })).toEqual([]);
    for (const item of PAPER_TEST) expect(banners(item, { ages: AGES.map((a) => a.id) }).map((b) => b.title).join(' ')).not.toMatch(/not made for children/i);
  });
  it('brings melatonin to the top, on any product that holds it', () => {
    expect(titles(paper('Melatonin 5 mg'), { ages: ['child9'] })).toEqual(['warn: Melatonin, with a child in the household']);
    expect(titles(paper('Kids Sleep Gummies'), { ages: ['child4'] })).toEqual(['warn: Melatonin, with a child in the household']);
  });
  it('brings iron to the top when a child under 9 is set, and not for older children', () => {
    const iron = product('Iron 65 mg', [row('Iron', 65, 'mg')]);
    expect(titles(iron, { ages: ['child1'] })).toContain('warn: Iron, with a small child in the household');
    expect(titles(iron, { ages: ['child14'] })).toEqual([]);
  });
});

describe('pregnant or could become pregnant', () => {
  const on = { pregnancy: true };
  it('flags preformed vitamin A at the limit, and not beta-carotene', () => {
    const [banner] = banners(paper('Vitamin A 10,000 IU'), on);
    expect(banner.severity).toBe('danger');
    expect(banner.title).toBe('Preformed vitamin A at or above the pregnancy limit');
    expect(banner.text).toMatch(/3,000 mcg a day/);
    expect(titles(paper('Beta Carotene'), on)).toEqual([]);
    expect(titles(product('Multi', [row('Vitamin A', 900, 'mcg', { forms: ['Retinyl Palmitate'] })]), on)).toEqual([]);
  });
  it('flags vinpocetine, red yeast rice and green tea extract', () => {
    expect(titles(paper('Focus Factor'), on)).toContain('danger: Vinpocetine');
    expect(titles(paper('Red Yeast Rice'), on)).toEqual(['warn: Red yeast rice and pregnancy']);
    expect(titles(paper('EGCg Green Tea'), on)).toContain('warn: Green tea extract and pregnancy');
  });
  it('notes herbal ingredients by name', () => {
    const [banner] = banners(paper('KSM-66 Ashwagandha'), on);
    expect(banner.severity).toBe('note');
    expect(banner.title).toMatch(/^Herbal ingredient: .*Ashwagandha/);
    expect(banner.text).toMatch(/only ginger had evidence of no harm/);
    expect(herbsIn(product('Fish Oil', [row('Fish Oil', 1000, 'mg'), row('Vitamin E', 10, 'mg', { forms: ['Sunflower Oil'] })]))).toEqual([]);
    expect(herbsIn(product('Calm', [row('Blend', 300, 'mg', { parts: [row('Lemon Balm Leaf Extract', null, ''), row('L-Theanine', null, '')] })]))).toEqual(['Lemon Balm Leaf Extract']);
  });
  it('says plainly what a prenatal holds', () => {
    const [banner] = banners(paper('Prenatal Multi'), on);
    expect(banner.severity).toBe('quiet');
    expect(banner.title).toMatch(/^This prenatal holds folic acid [\d,.]+ mcg, iodine [\d,.]+ mcg and iron [\d,.]+ mg a day\.$/);
    expect(banner.text).toMatch(/400 to 800 mcg of folic acid/);
    const gummy = banners(paper('PreNatal Natural'), on).find((b) => /prenatal holds/.test(b.title));
    expect(gummy.title).toMatch(/no iron/);
  });
  it('says nothing on an ordinary vitamin', () => {
    expect(titles(paper('Vitamin D3 50 mcg'), on)).toEqual([]);
  });
});

describe('what banners never do', () => {
  const all = { ages: AGES.map((a) => a.id), pregnancy: true };
  it('change a score', () => {
    for (const item of PAPER_TEST) {
      const before = scoreSupplement(item).score;
      supplementBanners(item, scoreSupplement(item), all);
      expect([item.name, scoreSupplement(item).score]).toEqual([item.name, before]);
    }
  });
  it('say a product is right for anyone', () => {
    for (const item of PAPER_TEST) {
      for (const b of banners(item, all)) expect(`${b.title} ${b.text}`).not.toMatch(/\b(safe for|suitable|recommended for you|fine for|good for|ok for|you should|you can take)\b/i);
    }
  });
  it('show on a product that could not be scored', () => {
    const slip = product('Kids Multi', [row('Vitamin A', 1050, 'mg', { percent: 117 })], { audience: 'child4', forChildren: true });
    expect(banners(slip, all)).toEqual([]);
  });
});
