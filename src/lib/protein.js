// Protein rating: how good a protein drink, powder, bar or snack is at its job.
// 70 points for usable protein at an effective dose, 30 for a clean formula.
import { names } from './ingredients.js';
import * as draw from './rows.js';
import { findAdditives, optionalPenalties, slide, chooseReasons } from './score.js';
import {
  PROTEIN_WEIGHTS, PROTEIN_TIER_POINTS, COLLAGEN_CAP, PROTEIN_SOURCES, AMINO_PADDING,
  PROTEIN_EXTRAS, cleanFormulaPoints, PROTEIN_CATEGORY, PROTEIN_NAME, PROTEIN_SNACK_NAME,
  PROTEIN_FIRST_INGREDIENT, ADDED_SUGAR, REASONS, VERDICTS,
} from './rules.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function sourceOf(leaf) {
  return PROTEIN_SOURCES.find((s) => s.pattern.test(leaf.text) && !(s.except && s.except.test(leaf.text)));
}

/** Protein sources in label order, first one being the largest by weight. */
export function proteinSources(parsed) {
  const seen = new Map();
  for (const leaf of parsed.leaves) {
    const source = sourceOf(leaf);
    if (source && !seen.has(source.id)) seen.set(source.id, source);
  }
  return [...seen.values()];
}

/** Should the protein rating be shown for this product? */
export function isProteinProduct(product, parsed, override) {
  if (override === true || override === false) return override;
  if (product.isProtein === true) return true;
  if ((product.categoriesTags || []).some((c) => PROTEIN_CATEGORY.test(c))) return true;
  // A name such as "whey protein powder", "protein shake" or "protein bar" is enough on its own.
  const name = product.name || '';
  if (PROTEIN_NAME.test(name)) return true;
  if (/protein/i.test(name) && PROTEIN_SNACK_NAME.test(name)) return true;
  const first = parsed.leaves[0]?.text || '';
  const named = /protein/i.test(product.name || '');
  const basis = servingBasis(product);
  const share = basis.protein !== null && basis.kcal ? (basis.protein * 4) / basis.kcal : null;
  return named && PROTEIN_FIRST_INGREDIENT.test(first) && share !== null && share >= 0.4;
}

/** Protein, calories and sugar for one serving, falling back to per-100 values. */
export function servingBasis(product) {
  const s = product.perServing || {};
  const h = product.per100 || {};
  const grams = num(product.servingG);
  const pick = (key) => {
    if (num(s[key]) !== null) return s[key];
    if (num(h[key]) !== null && grams) return (h[key] * grams) / 100;
    return null;
  };
  return {
    protein: pick('protein'),
    kcal: pick('kcal'),
    sugars: pick('sugars'),
    addedSugars: pick('addedSugars'),
    hasServing: num(s.protein) !== null || Boolean(grams),
    // Density does not depend on serving size, so per-100 values work as a fallback.
    densityProtein: num(s.protein) ?? num(h.protein),
    densityKcal: num(s.kcal) ?? num(h.kcal),
  };
}

export function proteinRating(product, parsed, settings = {}) {
  const W = PROTEIN_WEIGHTS;
  const parts = {};
  const notes = [];
  if (!parsed.hasText) {
    return { score: null, reason: 'The protein rating needs an ingredient list', parts: {}, notes: [] };
  }

  // Quality: the first-listed protein decides the tier.
  const sources = proteinSources(parsed);
  const first = sources[0];
  let tier = first ? first.tier : 3;
  const plants = sources.filter((s) => s.plant);
  if (first?.plant && plants.length >= 2) tier = 2;
  let quality = PROTEIN_TIER_POINTS[tier];
  const qualityDetails = [];
  if (!first) qualityDetails.push('Protein source not recognized, rated as a single plant protein');
  else if (tier === 4) qualityDetails.push(`${first.label}: not a complete protein and does not build muscle like whey`);
  else if (first.plant && plants.length >= 2) qualityDetails.push(`Plant blend: ${plants.map((s) => s.label.toLowerCase()).join(', ')}`);
  else qualityDetails.push(`Main protein: ${first.label.toLowerCase()}`);
  const padding = names(parsed.leaves.filter((l) => AMINO_PADDING.test(l.text)));
  if (padding.length && tier !== 4) {
    quality = Math.max(0, quality - 5);
    qualityDetails.push(`Free amino acids listed (${padding.join(', ')}): these can inflate the protein number`);
  }
  parts.quality = {
    label: 'Protein quality', max: W.quality, points: quality, details: qualityDetails, tier, source: first ? first.label : '', blend: Boolean(first?.plant && plants.length >= 2), padding,
    rows: [
      draw.steps({
        id: 'tier', label: 'Main protein', value: first ? first.label : 'Not recognized', word: `Tier ${tier}`,
        labels: ['Dairy, egg', 'Soy, blend', 'One plant', 'Collagen'], tones: ['excellent', 'good', 'poor', 'bad'], active: tier - 1,
      }),
      // The plain "Main protein: whey" line would only repeat the scale above it.
      ...qualityDetails.filter((d) => !/^Main protein:/.test(d)).map((d) => draw.note(d)),
    ],
    legend: `Tier points: ${[1, 2, 3, 4].map((t) => PROTEIN_TIER_POINTS[t]).join(', ')}.`,
  };

  const basis = servingBasis(product);

  // Dose: 20 to 40 g per serving (ISSN position stand, 2017).
  if (basis.protein !== null && basis.hasServing) {
    parts.dose = {
      label: 'Effective dose', max: W.dose, available: true, grams: basis.protein,
      points: Math.min(1, basis.protein / 20) * W.dose,
      details: [`${Math.round(basis.protein)} g protein per serving (20 to 40 g is the effective range)`],
      rows: [draw.scale({ id: 'dose', label: 'Protein', value: basis.protein, unit: 'g', basis: 'per serving', marks: [10, 20], better: 'more' })],
      legend: 'Full points at 20 g or more per serving. 20 to 40 g is the effective range.',
    };
  } else parts.dose = { label: 'Effective dose', max: W.dose, available: false, points: 0, details: ['Protein per serving not known'] };

  // Density: share of calories that come from protein.
  if (basis.densityProtein !== null && basis.densityKcal) {
    const share = Math.min(1, (basis.densityProtein * 4) / basis.densityKcal);
    parts.density = {
      label: 'Protein density', max: W.density, available: true,
      points: W.density - slide(share, 0.3, 0.7, W.density),
      details: [`${Math.round(share * 100)}% of calories from protein`],
      rows: [draw.scale({ id: 'density', label: 'From protein', value: share * 100, unit: '%', basis: 'of calories', marks: [30, 70], better: 'more' })],
      legend: 'No points at 30% or less, full points at 70% or more.',
      share,
    };
  } else parts.density = { label: 'Protein density', max: W.density, available: false, points: 0, details: ['Calories not known'] };

  // Without any protein amount the rating would rest on the ingredient list alone and read too high.
  if (!parts.dose.available && !parts.density.available) {
    return { score: null, reason: 'The protein rating needs the nutrition facts', parts: {}, notes: [] };
  }

  // Clean formula.
  const extras = names(parsed.leaves.filter((l) => PROTEIN_EXTRAS.some((re) => re.test(l.text))));
  parts.clean = {
    label: 'Clean formula', max: W.clean, points: cleanFormulaPoints(extras.length), extras,
    details: extras.length ? [`${extras.length} extra${extras.length === 1 ? '' : 's'}: ${extras.slice(0, 6).join(', ')}${extras.length > 6 ? '…' : ''}`] : ['No sweeteners, gums, flavors, fillers or added oils'],
    rows: [
      draw.steps({
        id: 'extras', label: 'Extras', value: String(extras.length), word: ['None', 'Few', 'Some', 'Many', 'Very many'][[0, 2, 4, 6, Infinity].findIndex((c) => extras.length <= c)],
        labels: ['0', '1–2', '3–4', '5–6', '7+'], tones: [0, 1, 3, 5, 7].map((c) => draw.toneFor(cleanFormulaPoints(c), W.clean)),
        active: [0, 2, 4, 6, Infinity].findIndex((c) => extras.length <= c),
      }),
      draw.note(extras.length ? `${extras.slice(0, 8).join(', ')}${extras.length > 8 ? '…' : ''}` : 'No sweeteners, gums, flavors, fillers or added oils'),
    ],
    legend: 'Extras are sweeteners, flavors, gums and emulsifiers, fillers, added oils and colors. Each one lowers the points.',
  };

  // Added sugar per serving.
  const hasSweetener = parsed.leaves.some((l) => ADDED_SUGAR.test(l.text));
  let sugar = basis.addedSugars;
  if (sugar === null) sugar = hasSweetener ? basis.sugars : 0;
  if (sugar !== null) {
    parts.sugar = {
      label: 'Added sugar', max: W.sugar, available: true, grams: sugar, points: slide(sugar, 1, 10, W.sugar),
      details: [sugar > 0 ? `${Math.round(sugar * 10) / 10} g per serving` : 'None'],
      rows: [draw.scale({ id: 'sugar', label: 'Added sugar', value: sugar, unit: 'g', basis: 'per serving', marks: [1, 10] })],
      legend: 'Full points at 1 g or less per serving, none at 10 g or more.',
    };
  } else parts.sugar = { label: 'Added sugar', max: W.sugar, available: false, points: 0, details: ['Sugar per serving not known'] };

  const risky = findAdditives(product, parsed);
  parts.additives = {
    label: 'Risky additives', max: W.additives, found: risky,
    points: risky.some((a) => a.tier === 'A') ? 0 : risky.length ? 2 : W.additives,
    details: risky.length ? risky.map((a) => a.name) : ['None'],
    rows: risky.length
      ? risky.map((a) => draw.item({ tone: a.tier === 'A' ? 'bad' : 'poor', text: a.name, tag: a.tier === 'A' ? 'Documented risk' : 'Moderate concern' }))
      : [draw.item({ tone: 'excellent', text: 'None' })],
  };

  const list = Object.values(parts);
  for (const p of list) {
    if (p.available === undefined) p.available = true;
    p.points = Math.round(p.points);
  }
  const available = list.filter((p) => p.available);
  let score = (available.reduce((s, p) => s + p.points, 0) / available.reduce((s, p) => s + p.max, 0)) * 100;

  const optional = optionalPenalties(parsed, settings.penalties);
  score -= optional.reduce((s, p) => s + p.points, 0);
  let cap = null;
  if (tier === 4 && score > COLLAGEN_CAP) {
    score = COLLAGEN_CAP;
    cap = { limit: COLLAGEN_CAP, reason: `Collagen as the main protein limits the rating to ${COLLAGEN_CAP}` };
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Estimated leucine per serving, against the ISSN target of 700 to 3,000 mg.
  let leucineMg = null;
  if (basis.protein !== null && basis.hasServing && first && tier !== 4) {
    const used = first.plant && plants.length >= 2 ? plants : [first];
    const known = used.filter((s) => s.leucine);
    if (known.length) {
      const pct = known.reduce((s, x) => s + x.leucine, 0) / known.length;
      leucineMg = Math.round((basis.protein * pct * 10) / 10) * 10;
    }
  }
  notes.push('Heavy metals such as lead are not on the label and cannot be scored. Look for a third-party testing seal.');

  return {
    score, parts, optional, cap, notes, reasons: proteinReasons(parts, optional, cap, score),
    estimated: product.source === 'label' || available.length < list.length,
    facts: {
      proteinPerServing: basis.hasServing ? basis.protein : null,
      proteinPer100kcal: basis.densityProtein !== null && basis.densityKcal ? (basis.densityProtein / basis.densityKcal) * 100 : null,
      leucineMg,
    },
  };
}

/**
 * The main reasons for a protein rating, in plain words, each with its number.
 * @returns {{sign: '-'|'+', text: string, detail: string}[]}
 */
export function proteinReasons(parts, optional = [], cap = null, score = 0) {
  const minus = [];
  const plus = [];
  const one = (v) => Math.round(v * 10) / 10;
  const lost = (p) => p.max - p.points;
  const good = (p) => p.points / p.max >= VERDICTS.row.good;
  const lower = (name) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);

  const q = parts.quality;
  // When collagen also caps the rating, the cap line says it; otherwise it gets a line of its own.
  if (q.tier === 4) { if (!cap) minus.push({ weight: lost(q), text: 'Collagen is the main protein', detail: 'not a complete protein' }); }
  else if (!q.source) minus.push({ weight: lost(q), text: 'Protein source not recognized', detail: 'rated as a single plant protein' });
  else if (q.blend) (good(q) ? plus : minus).push({ weight: good(q) ? q.points : lost(q), text: 'A blend of plant proteins', detail: 'not as complete as dairy or egg protein' });
  else if (q.tier === 3) minus.push({ weight: lost(q), text: 'A single plant protein', detail: lower(q.source) });
  else plus.push({ weight: q.points, text: `Main protein: ${lower(q.source)}`, detail: '' });
  if (q.padding && q.padding.length && q.tier !== 4) minus.push({ weight: 5, text: 'Free amino acids are added', detail: 'they can inflate the protein number' });

  const d = parts.dose;
  if (d.available) {
    const g = Math.round(d.grams);
    if (good(d)) plus.push({ weight: d.points, text: `${g} g of protein in a serving`, detail: '' });
    else if (lost(d) >= REASONS.minLoss) minus.push({ weight: lost(d), text: `Only ${g} g of protein in a serving`, detail: 'the effective range starts at 20 g' });
  }
  const n = parts.density;
  if (n.available) {
    const pct = Math.round(n.share * 100);
    if (good(n)) plus.push({ weight: n.points, text: `${pct}% of its calories come from protein`, detail: '' });
    else if (lost(n) >= REASONS.minLoss) minus.push({ weight: lost(n), text: `Only ${pct}% of its calories come from protein`, detail: '' });
  }
  const c = parts.clean;
  if (!c.extras.length) plus.push({ weight: c.points, text: 'No sweeteners, flavors, gums or fillers', detail: '' });
  else if (lost(c) >= REASONS.minLoss) minus.push({ weight: lost(c), text: `${c.extras.length} extra${c.extras.length === 1 ? '' : 's'} in the formula`, detail: `${c.extras.slice(0, 4).join(', ')}${c.extras.length > 4 ? ` and ${c.extras.length - 4} more` : ''}` });
  const s = parts.sugar;
  if (s.available) {
    if (lost(s) >= REASONS.minLoss) minus.push({ weight: lost(s), text: `${one(s.grams)} g of added sugar in a serving`, detail: '' });
    else if (good(s)) plus.push({ weight: s.points, text: s.grams > 0 ? 'Very little added sugar' : 'No added sugar', detail: '' });
  }
  for (const a of parts.additives.found || []) minus.push({ weight: a.tier === 'A' ? 5 : 3, text: `Contains ${lower(a.name)}`, detail: a.tier === 'A' ? 'an additive with a documented risk' : 'an additive of moderate concern' });
  for (const o of optional) minus.push({ weight: o.points, text: o.label, detail: 'a penalty you switched on' });
  if (cap) minus.unshift({ weight: 100, text: cap.reason, detail: q.tier === 4 ? 'collagen is not a complete protein' : '' });
  return chooseReasons(minus, plus, score);
}
