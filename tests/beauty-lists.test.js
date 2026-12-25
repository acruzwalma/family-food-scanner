// The beauty lists: which kind a product is, and the order a list is put in.
import { describe, it, expect } from 'vitest';
import { KINDS, kindOf, kindById, belongsTo } from '../src/beauty/kinds.js';
import { rankBeauty } from '../src/beauty/ranking.js';
import { guessUse } from '../src/beauty/use.js';

const FILLER = 'water, glycerin, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide';
const product = (code, name, extra = '') => ({ code, name, brand: 'Example', ingredientsText: extra === null ? '' : `${FILLER}${extra ? `, ${extra}` : ''}` });

describe('the kind of a product, from its name', () => {
  it('is one of the ten on the home screen', () => {
    expect(KINDS.map((k) => k.label)).toEqual(['Body lotions and creams', 'Face care', 'Shampoo', 'Conditioner', 'Body wash and soap', 'Sunscreen', 'Deodorant', 'Make-up', 'Lip care', 'Baby care']);
    const kind = (name) => (kindOf(name) || {}).id;
    expect(kind('Daily Moisturizing Lotion')).toBe('lotions');
    expect(kind('Working Hands Hand Cream')).toBe('lotions');
    expect(kind('Hydrating Facial Cleanser')).toBe('face');
    expect(kind('Daily Moisture Shampoo')).toBe('shampoo');
    expect(kind('Repair & Protect Conditioner')).toBe('conditioner');
    expect(kind('Deep Moisture Body Wash')).toBe('wash');
    expect(kind('Sport Sunscreen Lotion SPF 50')).toBe('sunscreen');
    expect(kind('Clinical Strength Antiperspirant')).toBe('deodorant');
    expect(kind('Lash Sensational Mascara')).toBe('makeup');
    expect(kind('Beeswax Lip Balm')).toBe('lips');
    expect(kind('Mystery Formula')).toBe(undefined);
  });
  it('puts anything for a baby under baby care', () => {
    expect(kindOf('Baby Daily Moisture Lotion').id).toBe('baby');
    expect(kindOf('Baby Shampoo').id).toBe('baby');
    expect(belongsTo(kindById('shampoo'), 'Baby Shampoo')).toBe(false);
  });
  it('keeps a sunscreen lotion out of the lotions', () => {
    expect(belongsTo(kindById('lotions'), 'Sunscreen Lotion SPF 30')).toBe(false);
    expect(belongsTo(kindById('sunscreen'), 'Sunscreen Lotion SPF 30')).toBe(true);
  });
  it('every make-up word also says how the product is used', () => {
    for (const name of ['Liquid Eyeliner', 'Powder Blush', 'Eyeshadow Palette', 'Matte Bronzer']) expect(guessUse(name)).not.toBe(null);
  });
});

describe('the order of a list', () => {
  const clean = product('1', 'Fragrance-Free Daily Lotion');
  const scented = product('2', 'Shea Body Cream', 'fragrance');
  const flagged = product('3', 'Daily Moisture Body Lotion', 'fragrance, methylisothiazolinone');
  const woolly = product('4', 'Wool Wax Hand Cream', 'lanolin');
  const bare = product('5', 'Night Lotion', null);
  const unclear = product('6', 'Hydra Care Formula', 'fragrance');

  it('is best first', () => {
    const { ranked } = rankBeauty([flagged, scented, clean, woolly]);
    expect(ranked.map((r) => r.product.code)).toEqual(['1', '4', '2', '3']);
    expect(ranked.map((r) => r.result.score)).toEqual([100, 95, 92, 47]);
  });
  it('leaves out, and counts, what cannot be scored', () => {
    const { ranked, unscored } = rankBeauty([clean, bare, unclear]);
    expect(ranked.map((r) => r.product.code)).toEqual(['1']);
    expect(unscored).toBe(2);
  });
  it('scores a product once the person has said how it is used', () => {
    expect(rankBeauty([unclear], { uses: { 6: 'rinseOff' } }).ranked[0].result.score).toBe(97);
  });
  it('leaves out products that list a known allergen, and keeps them to look through', () => {
    const { ranked, leftOut } = rankBeauty([clean, scented, woolly], { settings: { allergies: ['lanolin'] } });
    expect(ranked.map((r) => r.product.code)).toEqual(['1', '2']);
    expect(leftOut.map((r) => r.product.code)).toEqual(['4']);
    expect(leftOut[0].allergens).toEqual(['lanolin']);
  });
  it("uses the person's own version of a product in place of the database's", () => {
    const own = { 2: { ...scented, ingredientsText: FILLER, source: 'label' } };
    expect(rankBeauty([scented], { own }).ranked[0].result.score).toBe(100);
  });
  it('lists a sunscreen with no active ingredients after every complete product', () => {
    const complete = { ...product('7', 'Mineral Sunscreen SPF 30', 'fragrance'), actives: [{ name: 'Zinc oxide', percent: 20 }] };
    const incomplete = product('8', 'Sport Sunscreen SPF 50');
    const { ranked } = rankBeauty([incomplete, complete]);
    expect(ranked.map((r) => [r.product.code, r.result.score, r.result.state])).toEqual([['7', 92, 'ok'], ['8', 100, 'incomplete']]);
  });
  it('lists a product with a very short ingredient list after those with a sure score', () => {
    const short = { code: '9', name: 'Mystery Lotion', ingredientsText: 'water, glycerin' };
    const { ranked } = rankBeauty([short, scented]);
    expect(ranked.map((r) => [r.product.code, r.result.score, r.result.state])).toEqual([['2', 92, 'ok'], ['9', 100, 'estimated']]);
  });
  it('shows a product once, however many searches found it', () => {
    expect(rankBeauty([clean, clean]).ranked).toHaveLength(1);
  });
});
