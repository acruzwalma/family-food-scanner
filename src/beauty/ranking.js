// Puts a list of beauty products in order, best first, for a kind's list and for "better options".
import { scoreBeauty, beautyBanners } from './score.js';
import { activesToText } from './actives.js';

/**
 * products: from the database, or the person's own. own: the person's saved products by barcode,
 * which win. uses: their answers to "how is this used?". settings: their beauty settings.
 * Returns { ranked, leftOut, unscored }:
 *  - ranked: scored products, best first. One whose score is estimated (its list is very short or
 *    cut off) or not complete (a sunscreen with its active ingredients missing) comes after every
 *    product with a sure score: its own score may be too kind to rank by.
 *  - leftOut: products that list one of the person's known allergens, best first.
 *  - unscored: how many had no ingredient list, or no way to tell how they are used.
 */
export function rankBeauty(products, { own = {}, uses = {}, settings = {} } = {}) {
  const seen = new Set();
  const rows = [];
  let unscored = 0;
  for (const found of products) {
    const product = own[found.code] || found;
    if (seen.has(product.code)) continue;
    seen.add(product.code);
    const full = { ...product, use: uses[product.code], activesText: activesToText(product.actives) };
    const result = scoreBeauty(full);
    if (result.score === null) { unscored += 1; continue; }
    const allergens = beautyBanners(full, { allergies: settings.allergies || [] }, result).filter((b) => b.severity === 'danger').map((b) => b.title.replace(/^Contains /, ''));
    rows.push({ product, result, allergens });
  }
  // Sure scores first, then estimated ones (a list that is very short or cut off), then those not complete.
  const doubt = (r) => ({ ok: 0, estimated: 1, incomplete: 2 }[r.result.state]);
  const order = (a, b) => doubt(a) - doubt(b) || b.result.score - a.result.score || a.result.flags.length - b.result.flags.length;
  return {
    ranked: rows.filter((r) => !r.allergens.length).sort(order),
    leftOut: rows.filter((r) => r.allergens.length).sort(order),
    unscored,
  };
}
