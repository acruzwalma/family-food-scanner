// The kinds of supplement on the home screen, and which kind a product is. A kind is told from
// what the product holds and who it is for, not only from its name.
import { scoreSupplement } from './score.js';
import { usesFor } from './uses.js';

// `terms` are the words the catalogue is gathered with (see scripts/build-supplement-catalogue.mjs).
export const KINDS = [
  { id: 'multivitamins', label: 'Multivitamins', terms: ['multivitamin', 'multi vitamin', 'one a day'] },
  { id: 'vitamin-d', label: 'Vitamin D', terms: ['vitamin d3', 'vitamin d'] },
  { id: 'b-vitamins', label: 'B vitamins', terms: ['vitamin b12', 'b complex', 'biotin', 'folic acid'] },
  { id: 'other-vitamins', label: 'Vitamins A, C, E and K', terms: ['vitamin c', 'vitamin e', 'vitamin k2', 'vitamin a'] },
  { id: 'minerals', label: 'Minerals', terms: ['magnesium', 'zinc', 'calcium', 'iron', 'potassium'] },
  { id: 'children', label: "Children's", terms: ['kids multivitamin', 'kids vitamins gummies', 'toddler vitamins', 'kids probiotic'] },
  { id: 'prenatal', label: 'Prenatal', terms: ['prenatal'] },
  { id: 'fish-oil', label: 'Fish oil and omega-3', terms: ['fish oil', 'omega 3', 'krill oil'] },
  // "Probiotic" alone brings back yogurts and drinks, so the words here are those of the capsules.
  { id: 'probiotics', label: 'Probiotics', terms: ['probiotic supplement', 'probiotic capsules', 'culturelle', 'align probiotic', 'acidophilus', 'florastor'] },
  { id: 'herbal', label: 'Herbal and other', terms: ['turmeric', 'ashwagandha', 'elderberry', 'ginkgo', 'cranberry', 'glucosamine', 'collagen', 'coq10'] },
  { id: 'sports', label: 'Sports and weight loss', terms: ['creatine', 'pre workout', 'fat burner', 'bcaa'] },
  { id: 'sleep', label: 'Sleep', terms: ['melatonin', 'sleep'] },
];
export const kindById = (id) => KINDS.find((k) => k.id === id) || null;

// Which kind the product's first write-up points to.
const BY_USE = {
  multivitamins: 'multivitamins',
  'vitamin-d': 'vitamin-d',
  'vitamin-b6': 'b-vitamins', 'vitamin-b12': 'b-vitamins', 'folate-and-folic-acid': 'b-vitamins', niacin: 'b-vitamins', biotin: 'b-vitamins', 'thiamin-and-riboflavin': 'b-vitamins', choline: 'b-vitamins',
  'vitamin-a': 'other-vitamins', 'beta-carotene': 'other-vitamins', 'vitamin-c': 'other-vitamins', 'vitamin-e': 'other-vitamins', 'vitamin-k': 'other-vitamins', 'the-eye-formula': 'other-vitamins',
  calcium: 'minerals', iron: 'minerals', magnesium: 'minerals', zinc: 'minerals', selenium: 'minerals', iodine: 'minerals', copper: 'minerals', potassium: 'minerals', chromium: 'minerals',
  'fish-oil-and-omega-3': 'fish-oil',
  probiotics: 'probiotics',
  melatonin: 'sleep', valerian: 'sleep',
  creatine: 'sports', caffeine: 'sports', 'beta-alanine': 'sports', 'branched-chain-amino-acids': 'sports', citrulline: 'sports', 'beetroot-or-beet-juice': 'sports',
  'bitter-orange': 'sports', 'green-coffee-bean-extract': 'sports', glucomannan: 'sports', 'conjugated-linoleic-acid': 'sports', chitosan: 'sports', 'raspberry-ketone': 'sports', yohimbe: 'sports',
  'green-tea-extract-and-weight-loss-ingredients': 'sports',
};
const HERBAL = ['ashwagandha', 'glucosamine-and-chondroitin', 'collagen', 'turmeric-and-curcumin', 'st-johns-wort', 'ginkgo', 'echinacea-and-elderberry', 'cranberry', 'psyllium-fibre', 'saw-palmetto', 'coenzyme-q10', 'red-yeast-rice', 'black-cohosh', 'garlic-and-ginseng'];
for (const id of HERBAL) BY_USE[id] = 'herbal';

const CHILD = /\b(?:kids?|child(?:ren)?(?:'s)?|toddlers?|bab(?:y|ies)|infants?|junior)\b/i;

/**
 * The kind a product is, or null when it fits none. Who it is for comes first: a children's
 * probiotic is compared with children's products, and a prenatal with prenatals.
 */
export function kindOf(product, result = scoreSupplement(product)) {
  if (!product || result.state !== 'scored') return null;
  const name = String(product.name || '');
  // The NIH record names children for many products made for adults and children alike. Those
  // are scored with the children's limits, but only one sold for children is a children's product.
  const forChildren = product.forChildren === true || ['child1', 'infant'].includes(product.audience) || (product.audience === 'child4' && product.source === 'label');
  if (forChildren || CHILD.test(`${product.brand || ''} ${name}`)) return kindById('children');
  if (product.audience === 'pregnancy' || /prenatal|pregnan/i.test(name)) return kindById('prenatal');
  if (result.kind && result.kind.risky) return kindById('sports');
  if (/\bsleep\b/i.test(name)) return kindById('sleep');
  if (/\bb[- ]?complex\b|\bb-?(?:50|100)\b/i.test(name)) return kindById('b-vitamins');
  if (result.kind && result.kind.record && !/melatonin/.test(result.kind.record.label)) return kindById('herbal');
  const { main } = usesFor(product, result);
  for (const id of main) if (BY_USE[id]) return kindById(BY_USE[id]);
  return null;
}
