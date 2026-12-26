// Puts a list of supplements in order, best first, for a kind's list, a search and "better options".
import { scoreSupplement } from './score.js';
import { kindOf } from './kinds.js';

/**
 * products: from the catalogue, a search, or the person's own. own: the person's saved products by
 * barcode, which win over a record of the same product.
 * Returns { ranked, unscored }: ranked is [{ product, result, kind }], best first.
 * Many supplements score the same. Among equals, one with a recognised testing seal comes first,
 * then the order is by brand, so that it is the same every time.
 */
export function rankSupplements(products, { own = {} } = {}) {
  const seen = new Set();
  const rows = [];
  let unscored = 0;
  for (const found of products) {
    const product = own[found.code] || found;
    // The same product can reach a list twice: under its barcode, and under two versions of its label.
    const key = `${String(product.brand || '').toLowerCase()}|${String(product.name || '').toLowerCase()}`;
    if (seen.has(product.code) || seen.has(key)) continue;
    seen.add(product.code);
    seen.add(key);
    const result = scoreSupplement(product);
    if (result.state !== 'scored') { unscored += 1; continue; }
    rows.push({ product, result, kind: kindOf(product, result) });
  }
  const order = (a, b) => b.result.score - a.result.score
    || Boolean(b.result.seal) - Boolean(a.result.seal)
    || String(a.product.brand || '').localeCompare(String(b.product.brand || ''))
    || String(a.product.name || '').localeCompare(String(b.product.name || ''));
  return { ranked: rows.sort(order), unscored };
}

/** For "better options": how the product the person came from stands among the rest. */
export function standing(ranked, code) {
  const mine = ranked.find((r) => r.product.code === code);
  if (!mine) return null;
  const others = ranked.filter((r) => r.product.code !== code);
  return { score: mine.result.score, higher: others.filter((r) => r.result.score > mine.result.score).length, same: others.filter((r) => r.result.score === mine.result.score).length, of: others.length };
}
