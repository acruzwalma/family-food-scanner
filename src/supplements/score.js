// The 0-100 supplement score. Pure functions: product in, score and reasons out.
// It starts at 100 and takes points off for what the label shows: an ingredient regulators have
// acted on, a dose over the upper limits, hidden amounts, a risky kind of product. The rules are
// in rules.js and their reasons in docs/supplements-rubric.md.
// It rates the product in the bottle. It never says whether anyone should take it, and 100 never
// means "safe": it means nothing of concern was found on the label.
import { dailyAmounts, namedAmount, hiddenBlends, everyRow, wordsOf, toMcg } from './facts.js';
import { suspectFigures } from './suspect.js';
import {
  BANDS, POINTS, CEILINGS, LASTING, COMFORT, NICOTINAMIDE_EU, RULED_AGAINST, WARNED, RED_YEAST_RICE, GREEN_TEA_EXTRACT, EGCG, EGCG_LIMIT,
  GREEN_TEA_MAIN, CAFFEINE, CAFFEINE_A_DAY, HARMFUL_STIMULANTS, RISKY_KINDS, LABEL_RECORD_KINDS, SEALS, COLOURS, SLOW_RELEASE,
  NIACIN_DRUG_DOSE, VITAMIN_E_TRIAL_IU, EYE_FORMULA, NOTES, BIOTIN_NOTE, FISH_OIL_NOTE,
} from './rules.js';

export const bandFor = (score) => BANDS.find((b) => score >= b.min);
const round = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
const amountText = (n, unit) => `${round(n).toLocaleString('en-US')} ${unit}`;
const GROUPS = { adult: 'adult', pregnancy: 'adult', child4: 'child4', child1: 'child1', infant: 'infant' };
// "Does not contain ephedra" must not count as containing it.
const DENIED = /(?:\bno|\bnot|free of|free from|without|does not contain|doesn't contain|zero)\s+(?:[a-z-]+\s+){0,3}$/i;
function mentions(text, pattern) {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  for (const m of String(text || '').matchAll(new RegExp(pattern.source, flags))) {
    const before = text.slice(Math.max(0, m.index - 40), m.index + 1);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (!DENIED.test(before) && !/^[\s-]*free\b/i.test(after)) return true;
  }
  return false;
}

/** The testing seal on the pack, if it is one of the recognised ones. */
export function sealOf(product) {
  return SEALS.find((seal) => seal.pattern.test(String(product.seals || ''))) || null;
}

/** What kind of product this is, from its name, its claims and what is in it. */
export function kindOf(product, ingredientText) {
  const claims = `${product.name || ''} | ${product.about || ''}`;
  const risky = RISKY_KINDS.find((kind) => mentions(claims, kind.pattern));
  const stimulants = HARMFUL_STIMULANTS.filter((s) => s.pattern.test(ingredientText));
  const record = LABEL_RECORD_KINDS.find((kind) => (kind.inIngredients && kind.inIngredients.test(ingredientText))
    || (kind.inName && kind.inName.test(product.name || '')) || (kind.inClaims && kind.inClaims.test(product.about || '')));
  return { risky: risky || (stimulants.length ? { label: 'stimulant' } : null), stimulants, record: record || null };
}

function isEyeFormula(amounts, product) {
  const lutein = namedAmount(product, /lutein/i).mg;
  const zeaxanthin = namedAmount(product, /zeaxanthin/i).mg;
  const zinc = amounts.zinc ? amounts.zinc.amount : 0;
  const c = amounts.vitaminC ? amounts.vitaminC.amount : 0;
  const e = amounts.vitaminE ? amounts.vitaminE.iu : 0;
  return lutein >= EYE_FORMULA.lutein && zeaxanthin >= EYE_FORMULA.zeaxanthin && EYE_FORMULA.zinc.includes(Math.round(zinc))
    && Math.round(c) === EYE_FORMULA.vitaminC && Math.round(e) === EYE_FORMULA.vitaminEIu;
}

/**
 * Scores one product. Returns:
 *   state   'scored'; 'none' when there is no Supplement Facts panel to go on; or 'suspect' when a
 *           database record holds a figure that cannot be right (see suspect.js), listed in `suspect`
 *   score   0 to 100, with its band
 *   rows    what took points off: { part, label, detail, points }
 *   flags   what a regulator has acted on, to show at the top of the page
 *   notes   keys into NOTES, shown to everyone
 *   seal    the recognised testing seal, or null
 */
export function scoreSupplement(product) {
  const facts = product.facts || [];
  if (!facts.length) return { state: 'none', score: null, band: null, rows: [], flags: [], notes: [], seal: null, kind: null, amounts: {} };

  const all = everyRow(facts);
  const ingredientText = all.map(wordsOf).join(' | ');
  const claimText = `${product.name || ''} | ${product.about || ''} | ${product.seals || ''}`;
  const group = GROUPS[product.audience] || 'adult';
  const { amounts, doubts } = dailyAmounts(product);
  const seal = sealOf(product);
  const rows = [];
  const flags = [];
  const notes = new Set(['notAdvice']);
  let ceiling = 100;
  const off = (part, points, label, detail = '', cap = null, tag = '') => {
    rows.push({ part, label, detail, points, cap, tag });
    if (cap !== null) ceiling = Math.min(ceiling, cap);
  };

  // ---- 1. Ingredients regulators have acted on ----
  const ruled = RULED_AGAINST.find((rule) => rule.pattern.test(ingredientText) || mentions(claimText, rule.pattern));
  if (ruled) {
    const text = `FDA says ${ruled.label} is not lawful in supplements`;
    return {
      state: 'scored', score: POINTS.fixedAt, band: bandFor(POINTS.fixedAt), fixed: true, seal,
      rows: [{ part: 'regulators', label: text, detail: '', points: 100 - POINTS.fixedAt, cap: null, tag: 'fixed' }],
      flags: [{ label: ruled.label, text }], notes: ['notAdvice'], kind: kindOf(product, ingredientText), amounts,
    };
  }
  for (const rule of WARNED) {
    if (!rule.pattern.test(ingredientText)) continue;
    flags.push({ label: rule.label, text: `FDA has issued a safety warning about ${rule.label}` });
    off('regulators', POINTS.warned, `FDA safety warning: ${rule.label}`, '', CEILINGS.good);
  }
  if (RED_YEAST_RICE.test(ingredientText)) {
    flags.push({ label: 'red yeast rice', text: 'Red yeast rice holds a statin-like drug in an amount the label does not give' });
    off('regulators', POINTS.redYeastRice, 'Red yeast rice, active amount not stated', '', CEILINGS.poor);
  }
  const egcg = namedAmount(product, EGCG);
  if (egcg.stated && egcg.mg >= EGCG_LIMIT) {
    off('regulators', POINTS.egcgOver, 'Green tea extract at or above the EU limit', `${amountText(egcg.mg, 'mg')} of EGCG a day; the EU limit is under ${EGCG_LIMIT} mg`, CEILINGS.poor);
  } else if (!egcg.stated) {
    const extract = facts.find((row) => GREEN_TEA_EXTRACT.test(row.name || '') && (toMcg(row.amount, row.unit) || 0) / 1000 * (product.perDay || 1) >= GREEN_TEA_MAIN);
    if (extract) off('regulators', POINTS.egcgUnstated, 'Green tea extract: amount of EGCG not stated');
  }

  // ---- 2. Dose against the upper limits ----
  let euOnly = 0;
  let usOver = 0;
  for (const [key, limit] of Object.entries(LASTING)) {
    const dose = amounts[key];
    if (!dose) continue;
    const [eu, us] = limit[group] || [null, null];
    const v = dose.amount;
    const overUs = us !== null && (limit.total ? v >= us : v > us);
    if (overUs) {
      const times = v / us;
      const detail = `${amountText(v, limit.unit)} a day against a US limit of ${amountText(us, limit.unit)}`;
      if (times >= 4) off('limits', POINTS.usFourfold, `${limit.label} at ${round(times)} times the US limit`, detail, CEILINGS.bad, 'limit');
      else if (times >= 2) off('limits', POINTS.usDouble, `${limit.label} at ${round(times)} times the US limit`, detail, CEILINGS.poor, 'limit');
      else off('limits', usOver === 0 ? POINTS.usFirst : POINTS.usNext, `${limit.label} at or above the US limit`, detail, CEILINGS.good, 'limit');
      usOver += 1;
    } else if (eu !== null && v > eu) {
      euOnly += 1;
      notes.add('euLimit');
      const detail = `${amountText(v, limit.unit)} a day: above the EU ${limit.safe ? 'safe level' : 'limit'} of ${amountText(eu, limit.unit)}${us === null ? '' : `, within the US limit of ${amountText(us, limit.unit)}`}`;
      off('limits', euOnly <= POINTS.euOnlyCounted ? POINTS.euOnly : 0, `${limit.label} above the EU limit`, detail, null, 'limit');
    }
  }
  for (const [key, limit] of Object.entries(COMFORT)) {
    const dose = amounts[key];
    if (!dose) continue;
    const us = (limit[group] || [null, null])[1];
    const v = dose.amount;
    if (key === 'nicotinicAcid' && v >= NIACIN_DRUG_DOSE) {
      const slow = SLOW_RELEASE.test(`${product.name || ''} | ${ingredientText}`);
      if (slow) off('limits', POINTS.niacinSlowRelease, 'Slow-release niacin at a drug-size dose', `${amountText(v, 'mg')} a day`, CEILINGS.poor, 'limit');
      else off('limits', POINTS.niacinDrugDose, 'Niacin at a drug-size dose', `${amountText(v, 'mg')} a day`, CEILINGS.good, 'limit');
    } else if (us !== null && v > us) {
      off('limits', v >= 2 * us ? POINTS.comfortDouble : POINTS.comfort, `${limit.label} above the comfort limit`,
        `${amountText(v, limit.unit)} a day against a US limit of ${amountText(us, limit.unit)}, ${limit.why}`, null, 'limit');
    }
  }
  if (amounts.nicotinamide && NICOTINAMIDE_EU[group] && amounts.nicotinamide.amount > NICOTINAMIDE_EU[group]) {
    off('limits', POINTS.euOnly, 'niacinamide above the EU limit', `${amountText(amounts.nicotinamide.amount, 'mg')} a day against ${NICOTINAMIDE_EU[group]} mg`, null, 'limit');
  }

  // ---- 3. Doses that did harm in large trials ----
  if (amounts.vitaminE && Math.round(amounts.vitaminE.iu) >= VITAMIN_E_TRIAL_IU) {
    off('trials', POINTS.trialHarm, 'Vitamin E at 400 IU, which the US task force recommends against', `${amountText(amounts.vitaminE.iu, 'IU')} a day`, CEILINGS.good, 'trial');
  }
  const a = amounts.vitaminA;
  const limited = Object.keys(amounts).filter((key) => key in LASTING || key in COMFORT);
  if (a && a.betaShare === 1 && (/caroten/i.test(product.name || '') || limited.length === 1)) {
    notes.add('betaCarotene');
    off('trials', POINTS.trialHarm, 'Beta-carotene on its own, which the US task force recommends against', `${amountText(a.betaCaroteneMg, 'mg')} a day`, CEILINGS.good, 'trial');
  }

  // ---- 4. Openness ----
  const blends = hiddenBlends(product);
  const worst = blends.find((b) => b.hidesFlagged) || blends.find((b) => b.main) || blends[0];
  if (worst) {
    notes.add('blend');
    const detail = `${worst.name}: ${worst.count} ingredients with no amounts`;
    if (worst.hidesFlagged) off('openness', POINTS.blendHidingFlagged, 'Blend hiding a stimulant or a flagged ingredient', detail, CEILINGS.poor);
    else if (worst.main) off('openness', POINTS.blendMain, 'Main ingredients hidden in a blend', detail, CEILINGS.good);
    else off('openness', POINTS.blendMinor, 'A small blend with hidden amounts', detail);
  }
  const inBlend = blends.length > 0;
  const caffeine = namedAmount(product, CAFFEINE);
  if (caffeine.hidden && !inBlend) off('openness', POINTS.missingAmount, 'Amount not stated: caffeine');
  const omega = namedAmount(product, /eicosapentaenoic|docosahexaenoic|\bepa\b|\bdha\b|omega-?3 fatty/i);
  const epaDha = namedAmount(product, /eicosapentaenoic|docosahexaenoic|\bepa\b|\bdha\b/i);
  // Only a product sold as a fish oil is expected to state its EPA and DHA.
  if (facts.some((row) => /fish oil|krill|cod liver oil|algal oil|omega-?3/i.test(row.name || '')) && !omega.stated) {
    off('openness', POINTS.missingAmount, 'Amount not stated: EPA and DHA');
  }

  // ---- 5. The kind of product ----
  const kind = kindOf(product, ingredientText);
  if (kind.risky) {
    notes.add('riskyKind');
    if (!seal) {
      off('kind', POINTS.riskyKind, 'Risky kind of product, with no testing seal', kind.risky.label, CEILINGS.good);
      if (blends.some((b) => b.main || b.hidesFlagged)) ceiling = Math.min(ceiling, CEILINGS.poor);
    }
  } else if (kind.record && !seal) {
    off('kind', POINTS.labelRecord, 'Label-accuracy record for this kind of product', `${kind.record.label} products were often far from their labels when tested`);
  }
  for (const stimulant of kind.stimulants) {
    off('kind', POINTS.stimulant, `${stimulant.label}, a stimulant with a record of harm`, '', CEILINGS.poor);
  }
  if (caffeine.stated && caffeine.mg >= CAFFEINE_A_DAY) {
    off('kind', POINTS.caffeine, 'Caffeine at or above 400 mg a day', `${amountText(caffeine.mg, 'mg')} a day`);
  }

  // ---- 7. Form, in a product sold for that nutrient ----
  const soldFor = (word) => new RegExp(word, 'i').test(product.name || '');
  const OTHER_FORMS = /citrate|glycinate|malate|chloride|lactate|aspartate|taurate|taurinate|threonate|gluconate|picolinate|chelate|sulfate|acetate|orotate|carbonate/i;
  if (amounts.magnesium && soldFor('magnesium') && /oxide/i.test(amounts.magnesium.words) && !OTHER_FORMS.test(amounts.magnesium.words)) {
    off('form', 5, 'Magnesium oxide: a poorly absorbed form');
  }
  if (amounts.zinc && soldFor('zinc') && /oxide/i.test(amounts.zinc.words) && !OTHER_FORMS.test(amounts.zinc.words)) {
    off('form', 3, 'Zinc oxide: absorbed less than other forms');
  }
  if (amounts.iodine && soldFor('kelp|iodine|seaweed') && /kelp|seaweed|bladderwrack/i.test(amounts.iodine.words)) {
    off('form', 5, 'Iodine from kelp: content varies widely');
  }

  // ---- 8. Other ingredients ----
  for (const colour of COLOURS) {
    if (colour.pattern.test(String(product.other || ''))) off('other', POINTS.colour, colour.label, colour.why);
  }

  // ---- The eye formula: the tested doses are above the limits on purpose ----
  const eyeFormula = isEyeFormula(amounts, product);
  if (eyeFormula) {
    ceiling = 100;
    for (const row of rows) {
      if (row.tag === 'limit' || row.tag === 'trial') {
        row.points = Math.ceil(row.points / 2);
        row.cap = CEILINGS.good;
      }
      if (row.cap !== null) ceiling = Math.min(ceiling, row.cap);
    }
  }

  // ---- Notes shown to everyone ----
  for (const [key, note] of Object.entries(NOTES)) {
    if (note.pattern && note.pattern.test(ingredientText)) notes.add(key);
  }
  if (amounts.vitaminK) notes.add('vitaminK');
  if (['calcium', 'iron', 'magnesium', 'zinc'].some((key) => amounts[key])) notes.add('minerals');
  if (amounts.iron) notes.add('iron');
  if (amounts.melatonin || /melatonin/i.test(ingredientText)) notes.add('melatonin');
  if (a && !a.formKnown) notes.add('vitaminAForm');
  if (a && a.betaCaroteneMg > 0 && a.betaShare === 1) notes.add('betaCarotene');
  if (amounts.vitaminE && amounts.vitaminE.iu >= VITAMIN_E_TRIAL_IU) notes.add('bloodThinners');
  if (amounts.biotin && amounts.biotin.amount >= BIOTIN_NOTE.firm) notes.add('biotinHigh');
  else if (amounts.biotin && amounts.biotin.amount >= BIOTIN_NOTE.soft) notes.add('biotin');
  if (epaDha.stated && epaDha.mg > FISH_OIL_NOTE) notes.add('fishOil');

  // A database record with a figure that cannot be right is not scored. What the person entered
  // from the bottle is taken as they gave it: the editor has already asked them to check.
  const suspect = product.source === 'label' ? [] : suspectFigures(product, amounts);
  if (suspect.length) {
    return { state: 'suspect', score: null, band: null, fixed: false, suspect, seal, kind, rows: [], flags, notes: ['notAdvice'], ceiling: null, eyeFormula: false, amounts, doubts };
  }

  const total = rows.reduce((sum, row) => sum + row.points, 0);
  const score = Math.max(0, Math.min(ceiling, 100 - total));
  return {
    state: 'scored', score, band: bandFor(score), fixed: false, seal, kind, rows, flags, notes: [...notes],
    ceiling: ceiling < 100 ? ceiling : null, eyeFormula, amounts, doubts,
  };
}
