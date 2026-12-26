// The beauty "safety score": the rules of docs/beauty-rubric.md, checked against the products
// scored by hand in step 2 and against each rule on its own. Nothing here touches the food score.
import { describe, it, expect } from 'vitest';
import { scoreBeauty, beautyBanners, bandFor } from '../src/beauty/score.js';
import { parseBeautyIngredients } from '../src/beauty/ingredients.js';
import { guessUse, drugFactsKind } from '../src/beauty/use.js';
import { isFragrance } from '../src/beauty/rules.js';
import { PAPER_TEST } from './beauty-fixtures.js';

const FILLER = 'water, glycerin, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide';
const lotion = (extra) => ({ name: 'Body Lotion', ingredientsText: `${FILLER}, ${extra}` });
const shampoo = (extra) => ({ name: 'Shampoo', ingredientsText: `${FILLER}, ${extra}` });

describe('the products scored by hand in step 2', () => {
  for (const product of PAPER_TEST) {
    it(`${product.name} scores ${product.paper}`, () => {
      expect(scoreBeauty(product).score).toBe(product.paper);
    });
  }
});

describe('how a product is used', () => {
  it('is read from the name', () => {
    expect(guessUse('Daily Moisture Shampoo')).toBe('rinseOff');
    expect(guessUse('Hydrating Facial Cleanser')).toBe('rinseOff');
    expect(guessUse('Deep Moisture Body Wash')).toBe('rinseOff');
    expect(guessUse('Daily Moisturizing Lotion')).toBe('leaveOn');
    expect(guessUse('Sport Sunscreen Lotion SPF 50')).toBe('leaveOn');
    expect(guessUse('Leave-In Conditioner')).toBe('leaveOn');
    expect(guessUse('Beeswax Lip Balm')).toBe('lips');
    expect(guessUse('Sport Sunscreen Spray SPF 50')).toBe('sprayPowder');
    expect(guessUse('Dry Shampoo')).toBe('sprayPowder');
  });
  it('is left open when the name does not say, and then there is no score yet', () => {
    expect(guessUse('Hydra Care Formula')).toBe(null);
    const result = scoreBeauty({ name: 'Hydra Care Formula', ingredientsText: `${FILLER}, fragrance` });
    expect(result.state).toBe('askUse');
    expect(result.score).toBe(null);
  });
  it("is the person's own answer when they give one", () => {
    const text = `${FILLER}, fragrance`;
    expect(scoreBeauty({ name: 'Hydra Care Formula', ingredientsText: text, use: 'rinseOff' }).score).toBe(97);
    expect(scoreBeauty({ name: 'Shampoo', ingredientsText: text, use: 'leaveOn' }).score).toBe(92);
  });
});

describe('the same ingredients, left on and rinsed off', () => {
  const list = `${FILLER}, cocamidopropyl betaine, fragrance, methylparaben, methylchloroisothiazolinone, methylisothiazolinone`;
  it('scores Excellent as a shampoo', () => {
    const result = scoreBeauty({ name: 'Everyday Moisture Shampoo', ingredientsText: list });
    expect(result.score).toBe(88);
    expect(result.flags).toEqual([]);
    expect(result.parts).toEqual({ rules: 0, skin: 12, debated: 0 });
    expect(result.notes.join(' ')).toMatch(/parabens: debated/);
  });
  it('scores Bad as a lotion, flagged by three rule books', () => {
    const result = scoreBeauty({ name: 'Everyday Moisture Lotion', ingredientsText: list });
    expect(result.flags).toHaveLength(1);
    expect(result.flags[0].books).toEqual(['EU', 'Korea', 'Japan']);
    expect(result.score).toBe(24); // 100 - 40 - 20 - 8 - 5 - 3
    expect(result.band.label).toBe('Bad');
  });
  it('a product banned by two or more rule books is Poor at best, whatever else it holds', () => {
    const result = scoreBeauty({ name: 'Plain Lotion', ingredientsText: `${FILLER}, methylchloroisothiazolinone` });
    expect(result.score).toBe(40); // 100 - 40 - 20
    expect(scoreBeauty({ name: 'Plain Lotion', ingredientsText: `${FILLER}, formaldehyde` }).score).toBe(49); // 60, capped
  });
});

describe('rule books', () => {
  it('one rule book: 25 points and Good at best', () => {
    const result = scoreBeauty(lotion('methylisothiazolinone'));
    expect(result.flags[0].text).toBe('Not allowed in leave-on products in the EU');
    expect(result.score).toBe(55); // 100 - 25 - 20 for the strong allergen
    expect(scoreBeauty(lotion('butylphenyl methylpropional')).score).toBe(67); // a ban, and it is a fragrance
  });
  it('a ban holds for rinsed-off products too', () => {
    const result = scoreBeauty(shampoo('zinc pyrithione'));
    expect(result.flags[0].text).toBe('Banned in the EU');
    expect(result.score).toBe(75);
  });
  it('two rule books: 40 points and Poor at best', () => {
    const result = scoreBeauty(lotion('formaldehyde'));
    expect(result.flags[0].text).toBe('Banned in the EU and Japan');
    expect(result.score).toBe(49);
  });
  it('a preservative allowed when rinsed off is not flagged in a shampoo', () => {
    expect(scoreBeauty(shampoo('dmdm hydantoin')).flags).toEqual([]);
    expect(scoreBeauty(lotion('dmdm hydantoin')).flags[0].books).toEqual(['Japan']);
  });
  it('a printed amount above a limit is flagged, and caps the score at Good', () => {
    const sunscreen = { name: 'Sunscreen Lotion SPF 50', ingredientsText: `Active ingredients: Avobenzone 3%, Homosalate 15%, Octisalate 5%. Inactive ingredients: ${FILLER}` };
    const result = scoreBeauty(sunscreen);
    expect(result.flags[0].text).toBe('homosalate 15%: above the limit in the EU and Japan');
    expect(result.score).toBe(79); // 100 - 15 - 3, capped
    const within = scoreBeauty({ ...sunscreen, ingredientsText: sunscreen.ingredientsText.replace('15%', '7%') });
    expect(within.flags).toEqual([]);
    expect(within.score).toBe(97);
  });
  it('a limited ingredient with no printed amount is a note, not a flag', () => {
    const result = scoreBeauty({ name: 'Sunscreen Lotion SPF 30', ingredientsText: `homosalate, avobenzone, ${FILLER}` });
    expect(result.flags).toEqual([]);
    expect(result.notes.join(' ')).toMatch(/homosalate: limited to 7.34% in the EU and 10% in Japan. The amount here is not printed/);
  });
  it('shows Korea only where its rule is confirmed', () => {
    const books = (extra) => scoreBeauty(lotion(extra)).flags.flatMap((f) => f.books);
    expect(books('methylchloroisothiazolinone')).toContain('Korea');
    expect(books('methylisothiazolinone')).not.toContain('Korea');
    expect(books('formaldehyde')).not.toContain('Korea');
  });
});

describe('skin reactions', () => {
  it('fragrance is counted once however many fragrance substances are named', () => {
    expect(scoreBeauty(lotion('fragrance')).score).toBe(92);
    expect(scoreBeauty(lotion('parfum, linalool, limonene, citronellol, geraniol, lavandula angustifolia oil')).score).toBe(92);
  });
  it('an essential oil is fragrance, a seed oil is not', () => {
    expect(isFragrance('citrus limon (lemon) peel oil')).toBe(true);
    expect(isFragrance('lavandula angustifolia (lavender) oil')).toBe(true);
    expect(isFragrance('melaleuca alternifolia (tea tree) leaf oil')).toBe(true);
    expect(isFragrance('citrus paradisi (grapefruit) seed oil')).toBe(false);
    expect(isFragrance('simmondsia chinensis (jojoba) seed oil')).toBe(false);
    expect(isFragrance('helianthus annuus (sunflower) seed oil')).toBe(false);
    expect(isFragrance('benzyl alcohol')).toBe(false);
  });
  it('regular allergens take 5 each left on and 2 rinsed off', () => {
    expect(scoreBeauty(lotion('lanolin, propylene glycol')).score).toBe(90);
    expect(scoreBeauty(shampoo('cocamidopropyl betaine, decyl glucoside')).score).toBe(96);
    expect(scoreBeauty(lotion('propylene glycol dicaprylate')).score).toBe(100);
  });
  it('sodium lauryl sulfate counts only when left on', () => {
    expect(scoreBeauty(lotion('sodium lauryl sulfate')).score).toBe(95);
    expect(scoreBeauty(shampoo('sodium lauryl sulfate')).score).toBe(100);
  });
  it('rare allergens and mineral filters are not counted', () => {
    expect(scoreBeauty(lotion('phenoxyethanol, tocopherol, zinc oxide, titanium dioxide')).score).toBe(100);
  });
});

describe('debated ingredients', () => {
  it('take 3 points a group when left on, and only a note when rinsed off', () => {
    expect(scoreBeauty(lotion('methylparaben, propylparaben')).score).toBe(97);
    expect(scoreBeauty(shampoo('methylparaben')).score).toBe(100);
    expect(scoreBeauty({ name: 'Antiperspirant', ingredientsText: `aluminum zirconium tetrachlorohydrex gly 19%, ${FILLER}` }).score).toBe(97);
    expect(scoreBeauty(lotion('aluminum starch octenylsuccinate')).score).toBe(100);
  });
  it('a sunscreen is scored like anything else', () => {
    const result = scoreBeauty({ name: 'Sunscreen SPF 30', ingredientsText: `Avobenzone 3%, Octocrylene 7%, ${FILLER}, fragrance` });
    expect(result.score).toBe(89); // fragrance 8, chemical filters 3
  });
});

describe('what the score cannot be sure of', () => {
  it('no ingredient list: no score', () => {
    expect(scoreBeauty({ name: 'Body Lotion', ingredientsText: '' }).state).toBe('none');
  });
  it('a sunscreen or antiperspirant without its active ingredients is incomplete', () => {
    const sunscreen = scoreBeauty({ name: 'Sport Sunscreen Lotion SPF 50', ingredientsText: `${FILLER}, fragrance` });
    expect(sunscreen.state).toBe('incomplete');
    expect(sunscreen.reasons[0]).toMatch(/active ingredients of this sunscreen are missing/);
    expect(scoreBeauty({ name: 'Antiperspirant Stick', ingredientsText: `cyclopentasiloxane, stearyl alcohol, ${FILLER}` }).state).toBe('incomplete');
    expect(drugFactsKind('Daily Moisturizing Lotion')).toBe(null);
  });
  it('the Drug Facts panel can be given apart from the list', () => {
    const result = scoreBeauty({ name: 'Sport Sunscreen Lotion SPF 50', ingredientsText: FILLER, activesText: 'Avobenzone 3%, Homosalate 10%, Octisalate 5%, Octocrylene 7%' });
    expect(result.state).toBe('ok');
    expect(result.flags[0].text).toBe('homosalate 10%: above the limit in the EU');
  });
  it('a list that is cut off or very short is estimated', () => {
    expect(scoreBeauty({ name: 'Body Lotion', ingredientsText: `${FILLER}, fragrance,` }).state).toBe('estimated');
    expect(scoreBeauty({ name: 'Body Lotion', ingredientsText: 'water, glycerin' }).state).toBe('estimated');
    expect(scoreBeauty({ name: 'Healing Ointment', ingredientsText: 'petrolatum', fewIngredients: true }).state).toBe('ok');
  });
  it('too many unrecognized ingredients make it estimated', () => {
    const known = (name) => !/^zz/.test(name);
    expect(scoreBeauty(lotion('zzone, zztwo, zzthree'), { known }).state).toBe('estimated');
    expect(scoreBeauty(lotion('zzone'), { known }).state).toBe('ok');
  });
});

describe('reading a cosmetic ingredient list', () => {
  const names = (text) => parseBeautyIngredients(text).items.map((i) => i.name);
  it('keeps a comma between digits inside a name', () => {
    expect(names('Water, 1,2-Hexanediol, Glycerin')).toEqual(['water', '1,2-hexanediol', 'glycerin']);
  });
  it('keeps a common name in brackets with its Latin name', () => {
    expect(names('Butyrospermum Parkii (Shea) Butter, Aqua/Water/Eau')).toEqual(['butyrospermum parkii (shea) butter', 'aqua/water/eau']);
  });
  it('reads active ingredients and their percentages', () => {
    const { items } = parseBeautyIngredients('Active ingredients: Zinc Oxide 20%. Inactive ingredients: Water, Glycerin');
    expect(items[0]).toEqual({ name: 'zinc oxide', percent: 20, active: true });
    expect(items[1].active).toBe(false);
  });
});

describe('personal settings', () => {
  const product = lotion('fragrance, lanolin, propylparaben, retinyl palmitate');
  it('never change the number', () => {
    expect(scoreBeauty(product).score).toBe(84);
  });
  it('a known allergy is a danger banner in any product, rinsed off or not', () => {
    const rinsed = { name: 'Body Wash', ingredientsText: `${FILLER}, lanolin` };
    expect(beautyBanners(rinsed, { allergies: ['lanolin'] })[0]).toEqual({ severity: 'danger', title: 'Contains lanolin', text: 'Listed: lanolin' });
    expect(beautyBanners(lotion('shea butter'), { allergies: ['lanolin'] })[0].title).toBe('No lanolin listed. Always check the label.');
  });
  it('fragrance sensitivity warns, and says when the label hides what the fragrance is', () => {
    expect(beautyBanners(product, { fragrance: true })[0].text).toBe('Listed: fragrance. The label does not say which substances.');
    expect(beautyBanners(lotion('linalool'), { fragrance: true })[0].text).toBe('Listed: linalool.');
  });
  it('baby warnings are off until switched on', () => {
    expect(beautyBanners(product, {})).toEqual([]);
    expect(beautyBanners(product, { baby: true })[0].text).toBe('Has fragrance left on the skin, propyl- or butylparaben left on.');
    expect(beautyBanners({ name: 'Baby Powder', ingredientsText: `talc, ${FILLER}` }, { baby: true })[0].text).toMatch(/can be breathed in/);
  });
  it('puts the most serious banner first', () => {
    const got = beautyBanners(product, { fragrance: true, baby: true, allergies: ['capb', 'lanolin'] }).map((b) => b.severity);
    expect(got).toEqual(['danger', 'warn', 'warn', 'quiet']);
  });
  it('pregnancy flags retinol relatives as a precaution', () => {
    expect(beautyBanners(product, { pregnancy: true })[0].text).toMatch(/retinyl palmitate.*precaution/);
  });
});

describe('bands', () => {
  it('are the same four as food', () => {
    expect([100, 80, 79, 50, 49, 25, 24, 0].map((n) => bandFor(n).label)).toEqual(['Excellent', 'Excellent', 'Good', 'Good', 'Poor', 'Poor', 'Bad', 'Bad']);
  });
});
