// Which "what it is used for" write-ups go with a product. The write-ups themselves are in
// uses-data.js, made from docs/supplements-uses.md; this file only matches ingredients to them.
import { everyRow } from './facts.js';
import { CAFFEINE, PROBIOTIC, RED_YEAST_RICE } from './rules.js';

// Write-up id, then the words that name it on a label. Vitamins and minerals are matched on the
// start of the row's name, so that "Calcium Pantothenate" is not taken for calcium.
const NUTRIENTS = [
  ['vitamin-a', /^vitamin a\b|^retin/i],
  ['beta-carotene', /beta[- ]?carotene/i],
  ['vitamin-b6', /^vitamin b-?6\b|^pyridox/i],
  ['vitamin-b12', /^vitamin b-?12\b|cobalamin/i],
  ['vitamin-c', /^vitamin c\b|^ascorb/i],
  ['vitamin-d', /^vitamin d\d?\b|calciferol/i],
  ['vitamin-e', /^vitamin e\b|^d[l]?-alpha[- ]tocopher/i],
  ['vitamin-k', /^vitamin k\d?\b|menaquinone|phytonadione/i],
  ['folate-and-folic-acid', /^folate|^folic acid|methylfolate/i],
  ['niacin', /^niacin|^vitamin b-?3\b|^nicotin/i],
  ['biotin', /^biotin/i],
  ['thiamin-and-riboflavin', /^thiamin|^riboflavin|^vitamin b-?[12]\b/i],
  ['calcium', /^calcium/i],
  ['iron', /^iron\b|^ferrous|^ferric/i],
  ['magnesium', /^magnesium/i],
  ['zinc', /^zinc/i],
  ['selenium', /^selenium/i],
  ['iodine', /^iodine|^kelp/i],
  ['copper', /^copper/i],
  ['potassium', /^potassium/i],
  ['chromium', /^chromium/i],
  ['choline', /^choline/i],
];
const OTHERS = [
  ['fish-oil-and-omega-3', /fish oil|omega-?3|eicosapentaenoic|docosahexaenoic|\bepa\b|\bdha\b|krill|cod liver|algal oil/i],
  ['probiotics', new RegExp(`probiotic|${PROBIOTIC.source}`, 'i')],
  ['ashwagandha', /ashwagandha|withania/i],
  ['melatonin', /melatonin/i],
  ['glucosamine-and-chondroitin', /glucosamine|chondroitin/i],
  ['collagen', /collagen/i],
  ['creatine', /creatine/i],
  ['caffeine', CAFFEINE],
  ['turmeric-and-curcumin', /turmeric|curcum/i],
  ['st-johns-wort', /st\.? john'?s wort|hypericum/i],
  ['ginkgo', /ginkgo/i],
  ['echinacea-and-elderberry', /echinacea|elderberry|sambucus/i],
  ['cranberry', /cranberry/i],
  ['psyllium-fibre', /psyllium/i],
  ['saw-palmetto', /saw palmetto|serenoa/i],
  ['coenzyme-q10', /coenzyme q-?10|co-?q-?10|ubiquino/i],
  ['red-yeast-rice', RED_YEAST_RICE],
  ['green-tea-extract-and-weight-loss-ingredients', /green tea|egcg|epigallocatechin|garcinia/i],
  ['black-cohosh', /black cohosh|cimicifuga|actaea racemosa/i],
  ['valerian', /valerian/i],
  ['garlic-and-ginseng', /garlic|ginseng/i],
  ['beta-alanine', /beta[- ]?alanine/i],
  ['branched-chain-amino-acids', /branched[- ]chain|\bbcaas?\b|leucine|isoleucine|valine/i],
  ['citrulline', /citrulline/i],
  ['beetroot-or-beet-juice', /\bbeet/i],
  ['bitter-orange', /bitter orange|synephrine|citrus aurantium/i],
  ['green-coffee-bean-extract', /green coffee/i],
  ['glucomannan', /glucomannan|konjac/i],
  ['conjugated-linoleic-acid', /conjugated linoleic|\bcla\b/i],
  ['chitosan', /chitosan/i],
  ['raspberry-ketone', /raspberry ketone/i],
  ['yohimbe', /yohimb/i],
];
// Write-ups for a kind of product, chosen by what the product is and not by one ingredient.
// "Protein" has a write-up but no match: protein products stay on the food side.
export const KIND_IDS = ['multivitamins', 'the-eye-formula'];
export const MATCHED_IDS = [...NUTRIENTS, ...OTHERS].map(([id]) => id);
const VITAMINS_AND_MINERALS = new Set(NUTRIENTS.map(([id]) => id));
// The sports and weight-loss ingredients NIH sums up in one line each, from its table.
const BRIEF = new Set(OTHERS.slice(OTHERS.findIndex(([id]) => id === 'beta-alanine')).map(([id]) => id));
const MINERALS = new Set(['calcium', 'iron', 'magnesium', 'zinc', 'selenium', 'iodine', 'copper', 'potassium', 'chromium']);
// A product with this many vitamins and minerals, two of them minerals, is described as a multivitamin.
export const MULTI_FROM = 8;
const MULTI_NAME = /multi[- ]?vitamin|\bmulti\b|prenatal|one[- ]a[- ]day/i;

function idsOf(row) {
  const name = String(row.name || '').trim();
  const group = String(row.group || '').trim();
  const ids = NUTRIENTS.filter(([, pattern]) => pattern.test(name) || pattern.test(group)).map(([id]) => id);
  // The form of a vitamin ("as fish liver oil") is not a second ingredient.
  const words = ids.length ? `${name} | ${group}` : [name, group, ...(row.forms || [])].join(' | ');
  for (const [id, pattern] of OTHERS) if (pattern.test(words)) ids.push(id);
  if (/beta[- ]?carotene/i.test([name, ...(row.forms || []), row.note || ''].join(' | ')) && !ids.includes('beta-carotene')) ids.push('beta-carotene');
  return ids;
}

/**
 * The write-ups for a product: { main, also, unmatched }.
 * main is the ids shown as cards, three at most; also is every other id found; unmatched counts
 * the ingredients no write-up covers.
 */
export function usesFor(product, result = {}) {
  const found = [];
  let unmatched = 0;
  const top = product.facts || [];
  for (const row of top) {
    const ids = new Set(idsOf(row));
    for (const part of everyRow(row.parts)) for (const id of idsOf(part)) ids.add(id);
    if (!ids.size) unmatched += 1;
    for (const id of ids) if (!found.includes(id)) found.push(id);
  }
  // Vitamin A given wholly as beta-carotene is described by the beta-carotene write-up, and
  // beta-carotene that is only part of the vitamin A by the vitamin A one.
  const a = (result.amounts || {}).vitaminA;
  const drop = a && a.betaShare === 1 ? 'vitamin-a' : found.includes('vitamin-a') ? 'beta-carotene' : null;
  const all = found.filter((id) => id !== drop);
  // What the product is named for comes first, then herbs and the like, then vitamins and minerals:
  // in a pre-workout powder the caffeine says more about the product than its pinch of vitamin B6.
  // Among the herbs and the like, those with a full write-up come before NIH's one-line summaries.
  const named = usesInName(product.name, Infinity);
  const rank = (id) => (named.includes(id) ? 0 : VITAMINS_AND_MINERALS.has(id) ? 3 : BRIEF.has(id) ? 2 : 1);
  const place = (id, i) => (named.includes(id) ? named.indexOf(id) : i);
  const ids = all.map((id, i) => [id, place(id, i)]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(([id]) => id);
  const nutrients = all.filter((id) => VITAMINS_AND_MINERALS.has(id));
  const minerals = nutrients.filter((id) => MINERALS.has(id));
  const multi = MULTI_NAME.test(product.name || '') || (!ids.some((id) => named.includes(id)) && nutrients.length >= MULTI_FROM && minerals.length >= 2);
  const kinds = result.eyeFormula ? ['the-eye-formula'] : multi && nutrients.length >= 3 ? ['multivitamins'] : [];
  if (kinds.length) return { main: kinds, also: ids, unmatched };
  return { main: ids.slice(0, 3), also: ids.slice(3), unmatched };
}

/** The write-ups a product's name alone points to, for a product with no Supplement Facts yet. */
export function usesInName(name, most = 3) {
  const text = String(name || '');
  if (most === 3 && MULTI_NAME.test(text)) return ['multivitamins'];
  const loose = (pattern) => new RegExp(pattern.source.replace(/\^/g, '\\b'), 'i');
  // In the order the name gives them: "Calcium 600 mg with Vitamin D3" is a calcium product first.
  return [...NUTRIENTS.map(([id, p]) => [id, loose(p)]), ...OTHERS]
    .map(([id, pattern]) => [id, text.search(pattern)]).filter(([, at]) => at >= 0)
    .sort((a, b) => a[1] - b[1]).map(([id]) => id).slice(0, most);
}

/** A write-up's title without its brackets: "Niacin (vitamin B3)" is "Niacin". */
export const shortTitle = (title) => String(title).replace(/\s*\([^)]*\)/g, '');
/** The title as it reads inside a sentence: "vitamin D", "the eye formula", "St John's wort". */
export const inSentence = (title) => shortTitle(title).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/^st John/, 'St John');

/** A long finding cut to its first sentence, for the short card. */
export function firstSentence(text) {
  const cut = /^(.*?[.!?])\s+(?=["“(]?[A-Z])/.exec(String(text));
  return cut ? cut[1] : String(text);
}

/** "2026-12" as "Dec 2026". */
export function checkedWords(checked) {
  const [year, month] = String(checked).split('-').map(Number);
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`;
}

/** A write-up not looked at for more than a year is marked as possibly out of date. */
export function isStale(checked, now = new Date()) {
  const [year, month] = String(checked).split('-').map(Number);
  return (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month) > 12;
}

/**
 * The source pages of a write-up that have changed since it was checked, as the monthly watch
 * found them: [{ title, url, was, now }]. Empty when none have.
 */
export function changedSourcesFor(id, watch) {
  return ((watch && watch.changed) || []).filter((source) => (source.backs || []).includes(id));
}

/** The watch runs once a month. Past this many days without a run, the page says it has stopped. */
export const WATCH_LATE_DAYS = 45;
export function watchIsLate(ran, now = new Date()) {
  const then = new Date(`${ran}T00:00:00Z`).getTime();
  return !Number.isFinite(then) || (now.getTime() - then) / 86400000 > WATCH_LATE_DAYS;
}
/** "2026-12-26" as "26 Dec 2026". */
export function dayWords(day) {
  const [year, month, date] = String(day).split('-').map(Number);
  return `${date} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`;
}

/** The write-ups, loaded when first needed so that they add nothing to the food side's start-up. */
let loading = null;
export const loadUses = () => {
  loading = loading || import('./uses-data.js').then((m) => new Map(m.USES.map((use) => [use.id, use])));
  return loading;
};
