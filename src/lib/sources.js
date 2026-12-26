// Barcode lookups ask every source and combine the answers.
// Open Food Facts is always asked. USDA is asked when a key is set.
import { fetchProduct } from './off.js';
import { fetchUsda, usdaEnabled } from './usda.js';
import { parseIngredients } from './ingredients.js';
import { countedIngredients, healthScore } from './score.js';
import { dataQuality } from './quality.js';
import { SOURCE_NAMES, SOURCE_COMPARE, DATA_CHECKS } from './rules.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round = (v) => Math.round(v * 10) / 10;
const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
const hasNumbers = (p) => Object.values(p.per100 || {}).some((v) => num(v) !== null);

function inspect(product) {
  const parsed = parseIngredients(product.ingredientsText);
  return { product, parsed, quality: dataQuality(product, parsed), names: countedIngredients(parsed) };
}

/** Which of two entries should the scores be worked out from, and why. */
function choose(a, b) {
  const hasList = (x) => x.parsed.hasText;
  if (hasList(a) !== hasList(b)) return hasList(a) ? [a, b, 'the other source has no ingredient list'] : [b, a, 'the other source has no ingredient list'];
  if (hasNumbers(a.product) !== hasNumbers(b.product)) {
    return hasNumbers(a.product) ? [a, b, 'the other source has no nutrition facts'] : [b, a, 'the other source has no nutrition facts'];
  }
  const bad = (x) => x.quality.level === 'check';
  if (bad(a) !== bad(b)) return bad(a) ? [b, a, 'the other entry failed the data checks'] : [a, b, 'the other entry failed the data checks'];
  // Both are sound: the manufacturer-supplied record wins, unless it is old and the other one is not.
  const [usda, off] = a.product.source === 'usda' ? [a, b] : [b, a];
  if (usda.quality.stale && !off.quality.stale && off.quality.editedAt !== null) {
    return [off, usda, `the manufacturer's record is more than ${DATA_CHECKS.staleYears} years old`];
  }
  return [usda, off, 'it comes from the manufacturer'];
}

/** Where two entries for the same barcode disagree enough to matter. */
export function differences(used, other) {
  const C = SOURCE_COMPARE;
  const U = SOURCE_NAMES[used.product.source];
  const O = SOURCE_NAMES[other.product.source];
  const out = [];
  for (const line of C.numbers) {
    const x = num(used.product.per100?.[line.key]);
    const y = num(other.product.per100?.[line.key]);
    if (x === null || y === null) continue;
    const gap = Math.abs(x - y);
    if (gap > line.slack && gap > Math.max(x, y) * C.share) {
      out.push({ what: line.label, text: `${line.label} per 100 g: ${round(x)} ${line.unit} in ${U}, ${round(y)} ${line.unit} in ${O}` });
    }
  }
  if (!used.parsed.hasText || !other.parsed.hasText) return out;

  const key = (n) => n.toLowerCase().replace(C.ignoreWords, '').replace(/[^a-z]/g, '');
  const a = new Map(used.names.map((n) => [key(n), n]));
  const b = new Map(other.names.map((n) => [key(n), n]));
  const shared = [...a.keys()].filter((k) => b.has(k)).length;
  const overlap = shared / Math.max(1, Math.min(a.size, b.size));
  const countGap = Math.abs(a.size - b.size);
  const listsDiffer = overlap < C.minOverlap || countGap > Math.max(C.countSlack, Math.max(a.size, b.size) * C.share);
  if (listsDiffer) out.push({ what: 'Ingredient list', text: `Ingredient list: ${a.size} ingredients in ${U}, ${b.size} in ${O}` });

  // Small wording differences are ignored unless they move the score. Both entries are scored the
  // same way here, with the processing level worked out from each one's own ingredient list.
  const score = (x) => healthScore({ ...x.product, novaGroup: null, additivesTags: [] }, x.parsed, {}).score;
  const mine = score(used);
  const theirs = score(other);
  const sound = other.quality.level !== 'check' && used.quality.level !== 'check';
  if (sound && mine !== null && theirs !== null && Math.abs(mine - theirs) >= C.scoreGap) {
    out.push({ what: 'Health score', text: `Health score: about ${mine} from ${U}, about ${theirs} from ${O}` });
    const only = (x, y) => [...x.entries()].filter(([k]) => !y.has(k)).map(([, n]) => n).slice(0, 4);
    const [mineOnly, theirsOnly] = [only(a, b), only(b, a)];
    if (mineOnly.length) out.push({ what: 'Only in one list', text: `Listed only in ${U}: ${mineOnly.join(', ')}` });
    if (theirsOnly.length) out.push({ what: 'Only in one list', text: `Listed only in ${O}: ${theirsOnly.join(', ')}` });
  }
  return out;
}

/** One product from the two sources' answers. Either may be null. */
export function combine(off, usda) {
  if (!off && !usda) return null;
  if (!off || !usda) {
    const only = off || usda;
    return { ...only, sources: { used: only.source, other: null, reason: '', differences: [], asked: usdaEnabled() ? ['off', 'usda'] : ['off'] } };
  }
  const [used, other, reason] = choose(inspect(off), inspect(usda));
  const p = used.product;
  const o = other.product;
  const fill = (mine, theirs) => Object.fromEntries(
    [...new Set([...Object.keys(mine || {}), ...Object.keys(theirs || {})])].map((k) => [k, num(mine?.[k]) ?? num(theirs?.[k])]),
  );
  const diffs = differences(used, other);
  // Open Food Facts works out the processing group from its own ingredient list, so it is only
  // kept when that list is the one being used, or is sound and matches the one being used.
  const offInspected = used.product.source === 'off' ? used : other;
  const listsDisagree = diffs.some((d) => d.what === 'Ingredient list' || d.what === 'Health score');
  const trustOffList = offInspected.parsed.hasText && !offInspected.quality.ingredientsInDoubt && !listsDisagree;
  const servingFromOther = num(p.servingG) === null && num(o.servingG) !== null;
  return {
    ...p,
    code: off.code || usda.code,
    name: off.name || usda.name,
    brand: off.brand || usda.brand,
    image: off.image,
    labelPhotos: off.labelPhotos,
    quantity: off.quantity || usda.quantity,
    novaGroup: p.source === 'off' || trustOffList ? off.novaGroup : null,
    additivesTags: p.source === 'off' || trustOffList ? off.additivesTags : [],
    labelsTags: off.labelsTags,
    categoriesTags: union(off.categoriesTags, usda.categoriesTags),
    kind: off.kind,
    per100: fill(p.per100, o.per100),
    perServing: fill(p.perServing, o.perServing),
    servingG: servingFromOther ? o.servingG : p.servingG,
    servingText: servingFromOther ? o.servingText : p.servingText || o.servingText,
    // The other source's ingredient list and allergen declarations are still read for allergy warnings,
    // and kept apart so a warning can say where it came from.
    altIngredientsText: o.ingredientsText && o.ingredientsText !== p.ingredientsText ? o.ingredientsText : '',
    altAllergensTags: o.allergensTags || [],
    altTracesTags: o.tracesTags || [],
    sources: { used: p.source, other: o.source, reason, differences: diffs, asked: ['off', 'usda'] },
  };
}

export const sourceName = (id) => SOURCE_NAMES[id] || id;

/** @returns {Promise<object|null>} one combined product, or null when no source has the barcode */
export async function lookup(barcode, signal) {
  const [off, usda] = await Promise.allSettled([fetchProduct(barcode, signal), fetchUsda(barcode, signal)]);
  const found = combine(off.status === 'fulfilled' ? off.value : null, usda.status === 'fulfilled' ? usda.value : null);
  // The second source failing never blocks a result. The main one failing with nothing else to show does.
  if (!found && off.status === 'rejected') throw off.reason;
  return found;
}
