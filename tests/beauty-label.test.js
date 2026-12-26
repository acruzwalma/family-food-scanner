// The beauty label editor's helpers: the cosmetics word list, picking the list out of a reading,
// and the "Drug Facts" panel. The food word list and its mending are tested in score.test.js.
import { describe, it, expect } from 'vitest';
import { beautyWords, extractBeautyList, parseActives, activesToText } from '../src/beauty/label.js';
import { mendWords, isKnown } from '../src/lib/label-words.js';
import { scoreBeauty } from '../src/beauty/score.js';

describe('mending a reading of a cosmetic label', () => {
  it('knows the words cosmetic ingredient lists are made of', () => {
    for (const word of ['phenoxyethanol', 'dimethicone', 'cocamidopropyl', 'panthenol', 'methylisothiazolinone', 'butyrospermum', 'tocopheryl']) expect(beautyWords.isKnown(word)).toBe(true);
  });
  it('mends misread letters', () => {
    const mended = beautyWords.mendWords('WATER, DIMETHlCONE, PHENOXYETHANOL, TOCOPHERYL ACETALE, COCAMIDOPROPYL BETAlNE, GLYCERlN');
    expect(mended.text).toBe('WATER, DIMETHICONE, PHENOXYETHANOL, TOCOPHERYL ACETATE, COCAMIDOPROPYL BETAINE, GLYCERIN');
    expect(mended.changes.map((c) => c.to)).toEqual(['DIMETHICONE', 'ACETATE', 'BETAINE', 'GLYCERIN']);
  });
  it('leaves a word it cannot place as it was read, and says so', () => {
    const mended = beautyWords.mendWords('Water, Glycerin, Zzyqxplorate, Dimethicone');
    expect(mended.text).toContain('Zzyqxplorate');
    expect(mended.doubts).toEqual(['Zzyqxplorate']);
  });
  it('does not change the food word list: a cosmetics word is still unknown there', () => {
    expect(isKnown('methylisothiazolinone')).toBe(false);
    expect(isKnown('maltodextrin')).toBe(true);
    expect(mendWords('MALTODEXTRlN, SOYBEANOIL').text).toBe('MALTODEXTRIN, SOYBEAN OIL');
  });
});

describe('picking the ingredient list out of a label', () => {
  it('takes what follows "Inactive ingredients" on a product with a Drug Facts panel', () => {
    expect(extractBeautyList('Drug Facts\nActive ingredients: Zinc Oxide 20%\nInactive ingredients: Water, Glycerin, Cetyl Alcohol.\n\nQuestions? 1-800')).toBe('Water, Glycerin, Cetyl Alcohol.');
  });
  it('takes what follows "Ingredients" otherwise', () => {
    expect(extractBeautyList('INGREDIENTS: Water, Glycerin, Dimethicone, Fragrance.\n\nDistributed by Example')).toBe('Water, Glycerin, Dimethicone, Fragrance.');
  });
});

describe('the Drug Facts panel', () => {
  it('gives the active ingredients and their percentages', () => {
    expect(parseActives('Drug Facts Active ingredients Purpose Avobenzone 3%, Homosalate 10%, Octisalate 5%, Octocrylene 7% ........ Sunscreen Uses helps prevent sunburn')).toEqual([
      { name: 'Avobenzone', percent: 3 }, { name: 'Homosalate', percent: 10 }, { name: 'Octisalate', percent: 5 }, { name: 'Octocrylene', percent: 7 },
    ]);
    expect(parseActives('Active ingredient Purpose\nAluminum Zirconium Tetrachlorohydrex Gly (19%) .... Antiperspirant\nUse reduces underarm wetness')).toEqual([{ name: 'Aluminum Zirconium Tetrachlorohydrex Gly', percent: 19 }]);
    expect(parseActives('Active Ingredient: Zinc Oxide 20.5% Purpose: Sunscreen')).toEqual([{ name: 'Zinc Oxide', percent: 20.5 }]);
  });
  it('finds nothing where there are no percentages', () => {
    expect(parseActives('Ingredients: water, glycerin')).toEqual([]);
  });
  it('is handed to the scoring as text, and completes a sunscreen', () => {
    const actives = [{ name: 'Avobenzone', percent: 3 }, { name: 'Homosalate', percent: 10 }, { name: 'Zinc oxide', percent: null }, { name: ' ', percent: 1 }];
    expect(activesToText(actives)).toBe('Avobenzone 3%, Homosalate 10%, Zinc oxide');
    const product = { name: 'Sport Sunscreen Lotion SPF 50', ingredientsText: 'water, glycerin, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide' };
    expect(scoreBeauty(product).state).toBe('incomplete');
    const whole = scoreBeauty({ ...product, activesText: activesToText(actives) });
    expect(whole.state).toBe('ok');
    expect(whole.flags[0].text).toBe('homosalate 10%: above the limit in the EU');
  });
});

describe('building the list from the copied text and the app\'s reading', () => {
  const app = 'WATER, GLYCERIN, [?] DIMETHICONE, PHENOXYETHANOL, FRAGRANCE, XANTHAN GUM';
  const pasted = 'Ingredients: WATER, GLYCERlN, CETEARYL ALCOHOL, DIMETHlCONE, PHENOXYETHANOL, FRAGRANCE';
  it('uses the copied text where they differ, mends it, and adds what only the app read', async () => {
    const { buildBeautyList } = await import('../src/beauty/label.js');
    const made = buildBeautyList(app, pasted);
    expect(made.use).toBe('both');
    expect(made.text).toContain('CETEARYL ALCOHOL, DIMETHICONE');
    expect(made.text).toContain('XANTHAN GUM');
    expect(made.text).not.toContain('[?]');
    expect(made.notes.added).toEqual(['XANTHAN GUM']);
  });
  it('lets the app\'s word stand when the copied one is no real cosmetics word and the app\'s is', async () => {
    const { buildBeautyList } = await import('../src/beauty/label.js');
    const made = buildBeautyList('WATER, PHENOXYETHANOL, DIMETHICONE, GLYCERIN', 'WATER, PHENOXYETHAN0L, DIMETHICONE, GLYCERIN', 'both');
    expect(made.notes.differences[0].used).toBe('app');
    expect(made.text).toBe('WATER, PHENOXYETHANOL, DIMETHICONE, GLYCERIN');
  });
  it('works from either reading alone', async () => {
    const { buildBeautyList, tidyBeautyList } = await import('../src/beauty/label.js');
    expect(buildBeautyList(app, '').use).toBe('app');
    expect(buildBeautyList('', pasted).text).toBe('WATER, GLYCERIN, CETEARYL ALCOHOL, DIMETHICONE, PHENOXYETHANOL, FRAGRANCE');
    expect(tidyBeautyList('Ingredients: water, dimethlcone, fragrance. Distributed by X').text).toBe('water, dimethicone, fragrance.');
  });
  it('leaves the food editor\'s merging as it was: there a cosmetics word is no real word', async () => {
    const { mergeReadings } = await import('../src/lib/label-merge.js');
    const food = mergeReadings('WATER, PHENOXYETHAN0L, SALT', 'WATER, PHENOXYETHANOL, SALT');
    expect(food.differences[0].used).toBe('pasted');
    const sure = mergeReadings('WATER, MALTODEXTRlN, SALT', 'WATER, MALTODEXTRIN, SALT');
    expect(sure.differences[0].used).toBe('app');
  });
});
