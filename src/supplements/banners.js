// The personal banners on a supplement's page: for a child in the household, and for pregnancy.
// They are shown only when the person has turned the setting on, they never change the score, and
// none of them says a product is right for anyone. Each states a fact with a source in
// docs/supplements-evidence.md.
import { LASTING, COMFORT, US_LIMITS_OLDER, AGES, PREGNANCY_VITAMIN_A, NOTES, RED_YEAST_RICE, GREEN_TEA_EXTRACT } from './rules.js';
import { everyRow, wordsOf, nutrientOf } from './facts.js';
import { amountText } from './amounts.js';
import { kindOf } from './kinds.js';

// Iron poisoning is a danger to children under 6, so the iron banner goes with these ages.
const SMALL = ['infant', 'child1', 'child4'];
// Plant parts and plant names: how a herbal ingredient shows on a label.
const HERB = /\b(?:extract|root|rhizome|leaf|leaves|herb|flower|bark|berry|berries|seed|aerial|whole plant|mushroom)\b|ashwagandha|turmeric|curcum|ginkgo|echinacea|elderberry|valerian|ginseng|garlic|black cohosh|saw palmetto|st\.? john'?s wort|cranberry|yohimb|bitter orange|garcinia|green tea|chamomile|lemon balm|passion ?flower|maca\b|tribulus|fenugreek|milk thistle|rhodiola|holy basil|bacopa|kava/i;
// Things that carry a plant word and are not herbs: oils, fibres, yeast, proteins.
const NOT_A_HERB = /\b(?:fish|krill|cod liver|algal|flax ?seed oil|sunflower|soy|rice|citrus bioflavonoids?|inulin|yeast|beta-?glucan|collagen|enzymes?|lecithin|protein|psyllium)\b/i;

/** The US upper limit a day for one nutrient at one age, or null where none is set. */
export function limitFor(key, age) {
  if (US_LIMITS_OLDER[age]) return US_LIMITS_OLDER[age][key] ?? null;
  const row = LASTING[key] || COMFORT[key];
  return row && row[age] ? row[age][1] : null;
}

/** The names of the herbal ingredients in a product, as its label gives them. */
export function herbsIn(product) {
  const names = [];
  for (const row of everyRow(product.facts)) {
    const name = String(row.name || '');
    // A trade name such as "KSM-66" says nothing; the plant is in the group or the form beside it.
    // A vitamin made from a plant ("vitamin C from acerola extract") is still a vitamin, so its form is not looked at.
    const words = nutrientOf(row) ? name : [name, row.group || '', ...(row.forms || [])].join(' | ');
    if (HERB.test(words) && !NOT_A_HERB.test(name) && !names.includes(name)) names.push(HERB.test(name) || !row.group ? name : `${name} (${row.group})`);
  }
  return names;
}

/**
 * @param {object} product as the score reads it
 * @param {object} result what scoreSupplement gave for it
 * @param {{ages?: string[], pregnancy?: boolean}} settings the person's settings
 * @returns {{severity: 'danger'|'warn'|'note'|'quiet', title: string, text: string}[]}
 */
export function supplementBanners(product, result, { ages = [], pregnancy = false } = {}) {
  const banners = [];
  if (!product || !result || result.state !== 'scored') return banners;
  const amounts = result.amounts || {};
  const text = everyRow(product.facts).map(wordsOf).join(' | ');
  const kind = kindOf(product, result);
  const forChildren = Boolean(kind && kind.id === 'children') || ['infant', 'child1', 'child4'].includes(product.audience);

  const mine = AGES.filter((age) => ages.includes(age.id));
  if (mine.length) {
    if (forChildren) {
      // Each age set, youngest first, against its own limits. The limits rise with age, so the
      // youngest is where a product is over first.
      for (const age of mine) {
        const over = [];
        for (const [key, dose] of Object.entries(amounts)) {
          const limit = limitFor(key, age.id);
          const table = LASTING[key] || COMFORT[key];
          if (!limit || !table) continue;
          const counted = LASTING[key] && LASTING[key].total;
          if (counted ? dose.amount >= limit : dose.amount > limit) over.push(`${table.label} ${amountText(dose.amount, table.unit)} a day (limit ${amountText(limit, table.unit)})`);
        }
        if (over.length) {
          banners.push({ severity: 'danger', title: `Above the upper limit for ${age.words}`, text: `At the label's largest serving: ${over.join('; ')}. These are the US upper limits for that age. A label with a smaller serving for younger children is checked at its largest.` });
          break;
        }
      }
    }
    // A product made for adults gets no banner of its own: the owner had "Not made for children"
    // taken out, as it showed on nearly every page once an age was ticked.
    if (amounts.melatonin || /melatonin/i.test(text)) {
      banners.push({ severity: 'warn', title: 'Melatonin, with a child in the household', text: 'US poison centres took 260,435 reports of children swallowing melatonin in 2012 to 2021, most of them by accident at home. Tests have also found the amount in the bottle far from the label.' });
    }
    if (amounts.iron && mine.some((age) => SMALL.includes(age.id))) {
      banners.push({ severity: 'warn', title: 'Iron, with a small child in the household', text: NOTES.iron.text });
    }
  }

  if (pregnancy) {
    const a = amounts.vitaminA;
    if (a && a.amount >= PREGNANCY_VITAMIN_A) {
      banners.push({ severity: 'danger', title: 'Preformed vitamin A at or above the pregnancy limit', text: `${amountText(a.amount, 'mcg')} a day. NIH: women who are or might be pregnant should not take more than 3,000 mcg (10,000 IU) of preformed vitamin A a day from supplements.` });
    }
    if (/vinpocetine/i.test(text)) {
      banners.push({ severity: 'danger', title: 'Vinpocetine', text: 'FDA advises pregnant women and women who could become pregnant not to take vinpocetine.' });
    }
    if (RED_YEAST_RICE.test(text)) {
      banners.push({ severity: 'warn', title: 'Red yeast rice and pregnancy', text: 'EU rules require red yeast rice products to carry a warning against use in pregnancy and breastfeeding.' });
    }
    if (GREEN_TEA_EXTRACT.test(text)) {
      banners.push({ severity: 'warn', title: 'Green tea extract and pregnancy', text: 'EU rules require green tea extract products to say they are not to be taken in pregnancy or breastfeeding.' });
    }
    const herbs = herbsIn(product).filter((name) => !RED_YEAST_RICE.test(name) && !GREEN_TEA_EXTRACT.test(name));
    if (herbs.length) {
      banners.push({ severity: 'note', title: `Herbal ingredient${herbs.length === 1 ? '' : 's'}: ${herbs.slice(0, 4).join(', ')}${herbs.length > 4 ? ` and ${herbs.length - 4} more` : ''}`, text: 'Most herbs have not been tested in pregnancy. In a review of the trials, only ginger had evidence of no harm.' });
    }
    if (product.audience === 'pregnancy' || /prenatal/i.test(product.name || '')) {
      const part = (key, name, unit) => (amounts[key] ? `${name} ${amountText(amounts[key].amount, unit)}` : `no ${name}`);
      banners.push({ severity: 'quiet', title: `This prenatal holds ${part('folicAcid', 'folic acid', 'mcg')}, ${part('iodine', 'iodine', 'mcg')} and ${part('iron', 'iron', 'mg')} a day.`, text: 'The US preventive task force names 400 to 800 mcg of folic acid a day for anyone who is planning or could become pregnant.' });
    }
  }
  // The most serious first.
  const weight = { danger: 0, warn: 1, note: 2, quiet: 3 };
  return banners.map((b, i) => [b, i]).sort((x, y) => weight[x[0].severity] - weight[y[0].severity] || x[1] - y[1]).map(([b]) => b);
}
