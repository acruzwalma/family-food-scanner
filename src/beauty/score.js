// The 0-100 beauty "safety score". Pure functions: product in, score and reasons out.
// It starts at 100 and takes points off for three kinds of things: what a rule book objects to,
// what can cause a skin reaction, and what is debated. The rules are in rules.js and their
// reasons in docs/beauty-rubric.md. It never says a product is safe: 100 means nothing of concern
// was found on the label.
import { parseBeautyIngredients } from './ingredients.js';
import { guessUse, drugFactsKind } from './use.js';
import {
  BANDS, USES, POINTS, CEILINGS, ESTIMATE, BOOKS, BANS, LEAVE_ON_BANS, LIMITS, STRONG_ALLERGENS, REGULAR_ALLERGENS, SLS,
  DEBATED, DEBATED_NOTE, KNOWN_ALLERGIES, PREGNANCY, BABY, isFragrance,
} from './rules.js';

export const bandFor = (score) => BANDS.find((b) => score >= b.min);
const listBooks = (books) => {
  const names = books.map((b) => BOOKS[b]);
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};
const unique = (list) => [...new Set(list)];

/**
 * product: { name, ingredientsText, activesText, use }. `use` is the person's own answer and wins
 * over the guess from the name.
 * options.known(name): says whether an ingredient name is recognized; without it nothing is
 * counted as unrecognized.
 */
export function scoreBeauty(product, options = {}) {
  const parsed = parseBeautyIngredients(product.ingredientsText, product.activesText);
  const use = product.use && USES[product.use] ? product.use : guessUse(product.name);
  if (!parsed.hasText) return { state: 'none', score: null, band: null, use, rows: [], flags: [], notes: [], marks: [], parsed };
  // The score cannot be worked out until it is known whether the product stays on the skin.
  if (!use) return { state: 'askUse', score: null, band: null, use: null, rows: [], flags: [], notes: [], marks: [], parsed };

  const leftOn = USES[use].leftOn;
  const pts = (kind) => POINTS[kind][leftOn ? 'leftOn' : 'rinsedOff'];
  const names = parsed.items.map((i) => i.name);
  const all = names.join(' | ');
  const found = (pattern) => unique(names.filter((n) => pattern.test(n)));
  const rows = [];
  const flags = [];
  const notes = [];
  const marks = [];
  const mark = (list, kind) => { for (const name of list) marks.push({ name, kind }); };

  // ---- Rule books ----
  let bannedByMore = false;
  const ban = (rule, hits, text) => {
    const points = rule.books.length > 1 ? POINTS.ban.more : POINTS.ban.one;
    if (rule.books.length > 1) bannedByMore = true;
    flags.push({ label: rule.label, books: rule.books, text });
    rows.push({ part: 'rules', label: text, detail: hits.join(', '), points });
    mark(hits, 'flag');
  };
  for (const rule of BANS) {
    const hits = found(rule.pattern);
    if (hits.length) ban(rule, hits, `Banned in ${listBooks(rule.books)}`);
  }
  if (leftOn) {
    for (const rule of LEAVE_ON_BANS) {
      if (rule.unless && rule.unless.test(all)) continue;
      const hits = found(rule.pattern);
      if (hits.length) ban(rule, hits, `Not allowed in leave-on products in ${listBooks(rule.books)}`);
    }
  }
  for (const rule of LIMITS) {
    const item = parsed.items.find((i) => rule.pattern.test(i.name));
    if (!item) continue;
    if (item.percent === null) {
      notes.push(`${rule.label}: limited to ${rule.limits.map((l) => `${l.max}% in ${BOOKS[l.book]}`).join(' and ')}. The amount here is not printed.`);
      continue;
    }
    const over = rule.limits.filter((l) => item.percent > l.max);
    if (!over.length) continue;
    const books = over.map((l) => l.book);
    const text = `${rule.label} ${item.percent}%: above the limit in ${listBooks(books)}`;
    flags.push({ label: rule.label, books, text });
    rows.push({ part: 'rules', label: text, detail: over.map((l) => `${BOOKS[l.book]} ${l.max}%`).join(', '), points: over.length > 1 ? POINTS.overLimit.more : POINTS.overLimit.one });
    mark([item.name], 'flag');
  }

  // ---- Skin reactions ----
  for (const group of STRONG_ALLERGENS) {
    const hits = found(group.pattern);
    if (!hits.length) continue;
    rows.push({ part: 'skin', label: `A strong allergen, ${leftOn ? 'left on' : 'rinsed off'}`, detail: hits.join(', '), points: pts('strong') });
    mark(hits, 'allergen');
  }
  const fragrance = unique(names.filter(isFragrance));
  if (fragrance.length) {
    // Counted once however many are named, so that naming them is never punished.
    rows.push({ part: 'skin', label: 'Fragrance', detail: fragrance.slice(0, 4).join(', '), points: pts('fragrance') });
    mark(fragrance, 'allergen');
  }
  for (const group of REGULAR_ALLERGENS) {
    const hits = found(group.pattern);
    if (!hits.length) continue;
    rows.push({ part: 'skin', label: 'A regular allergen', detail: hits.join(', '), points: pts('regular') });
    mark(hits, 'allergen');
  }
  const sls = found(SLS);
  if (sls.length && leftOn) {
    rows.push({ part: 'skin', label: 'A harsh cleanser, left on', detail: sls.join(', '), points: pts('slsLeftOn') });
    mark(sls, 'allergen');
  }

  // ---- Debated ----
  for (const group of DEBATED) {
    const hits = found(group.pattern);
    if (!hits.length) continue;
    mark(hits, 'debated');
    if (pts('debated')) rows.push({ part: 'debated', label: 'Debated', detail: `${group.label}: ${DEBATED_NOTE.replace('debated: ', '')}`, points: pts('debated') });
    else notes.push(`${group.label}: ${DEBATED_NOTE.replace('debated: ', 'debated, ')}. Rinsed off, so no points.`);
  }

  let score = Math.max(0, Math.round(100 - rows.reduce((sum, r) => sum + r.points, 0)));
  if (flags.length) score = Math.min(score, CEILINGS.flagged);
  if (bannedByMore) score = Math.min(score, CEILINGS.bannedByMore);

  // ---- How far the score can be trusted ----
  let state = 'ok';
  const reasons = [];
  if (parsed.cutOff) reasons.push('The ingredient list looks cut off.');
  if (parsed.items.length < ESTIMATE.fewestIngredients && !product.fewIngredients) reasons.push('The ingredient list is very short.');
  if (options.known) {
    const unknown = unique(names.filter((n) => !options.known(n)));
    if (unknown.length / unique(names).length > ESTIMATE.unrecognizedShare) reasons.push(`${unknown.length} ingredients were not recognized.`);
  }
  if (reasons.length) state = 'estimated';
  const kind = drugFactsKind(product.name);
  if (kind && !kind.active.test(all)) {
    state = 'incomplete';
    reasons.unshift(`The active ingredients of this ${kind.what} are missing. They are in the "Drug Facts" panel on the pack.`);
  }

  const part = (id) => rows.filter((r) => r.part === id).reduce((sum, r) => sum + r.points, 0);
  return {
    state, reasons, score, band: bandFor(score), use, leftOn, rows, flags, notes,
    parts: { rules: part('rules'), skin: part('skin'), debated: part('debated') },
    marks, parsed,
  };
}

/**
 * The person's own settings as banners. They never change the number. A banner never says a
 * product is safe: the best it says is "none listed".
 * settings: { fragrance, sensitive, baby, pregnancy, allergies: [ids] }
 */
export function beautyBanners(product, settings = {}, result = scoreBeauty(product)) {
  if (!result.parsed.hasText) return [];
  const names = result.parsed.items.map((i) => i.name);
  const leftOn = result.use ? USES[result.use].leftOn : true;
  const fragrance = unique(names.filter(isFragrance));
  const banners = [];
  const listed = (hits) => `Listed: ${hits.slice(0, 3).join(', ')}`;

  for (const id of settings.allergies || []) {
    const allergy = KNOWN_ALLERGIES.find((a) => a.id === id);
    if (!allergy) continue;
    const hits = unique(names.filter((n) => (allergy.test ? allergy.test(n) : allergy.pattern.test(n))));
    banners.push(hits.length
      ? { severity: 'danger', title: `Contains ${allergy.label}`, text: listed(hits) }
      : { severity: 'quiet', title: `No ${allergy.label} listed. Always check the label.` });
  }
  if (settings.fragrance && !(settings.allergies || []).includes('fragrance')) {
    banners.push(fragrance.length
      ? { severity: 'warn', title: 'Contains fragrance', text: `${listed(fragrance)}.${fragrance.some((n) => /fragrance|parfum|aroma|flavou?r/.test(n)) ? ' The label does not say which substances.' : ''}` }
      : { severity: 'quiet', title: 'No fragrance listed. Always check the label.' });
  }
  if (settings.sensitive) {
    const why = [];
    if (fragrance.length) why.push('fragrance');
    if (STRONG_ALLERGENS.some((g) => names.some((n) => g.pattern.test(n)))) why.push('a strong allergen');
    if (leftOn && names.some((n) => SLS.test(n))) why.push('a harsh cleanser left on');
    if (why.length) banners.push({ severity: 'warn', title: 'For sensitive skin', text: `Has ${why.join(', ')}.` });
  }
  if (settings.baby) {
    const why = [];
    if (fragrance.length && leftOn) why.push('fragrance left on the skin');
    if (names.some((n) => BABY.salicylic.test(n))) why.push('salicylic acid');
    if (leftOn && names.some((n) => BABY.parabens.test(n))) why.push('propyl- or butylparaben left on');
    if (result.use === 'sprayPowder') why.push('a spray or loose powder, which can be breathed in');
    if (why.length) banners.push({ severity: 'warn', title: 'For a child under 3', text: `Has ${why.join(', ')}.` });
  }
  if (settings.pregnancy) {
    const hits = unique(names.filter((n) => PREGNANCY.test(n)));
    if (hits.length) banners.push({ severity: 'warn', title: 'In pregnancy', text: `${listed(hits)}. Avoiding these is a precaution: the evidence is weak. Ask your doctor.` });
  }
  // The most serious first: a known allergen, then the warnings, then the "none listed" lines.
  const rank = { danger: 0, warn: 1, quiet: 2 };
  return banners.map((b, i) => [b, i]).sort((x, y) => rank[x[0].severity] - rank[y[0].severity] || x[1] - y[1]).map(([b]) => b);
}
