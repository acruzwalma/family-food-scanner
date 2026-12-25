// Open Beauty Facts: the free public database of cosmetics, sister of the food database.
// https://world.openbeautyfacts.org. Only barcode lookups are made here.
import { timedFetch } from '../lib/net.js';

const BASE = 'https://world.openbeautyfacts.org';
const FIELDS = ['code', 'product_name', 'product_name_en', 'brands', 'quantity', 'image_front_small_url', 'image_front_url', 'ingredients_text', 'ingredients_text_en', 'last_modified_t'].join(',');

export function normalizeBeauty(p) {
  return {
    code: String(p.code || ''),
    name: String(p.product_name_en || p.product_name || '').trim(),
    brand: String(p.brands || '').split(',')[0].trim(),
    quantity: String(p.quantity || '').trim(),
    image: p.image_front_small_url || p.image_front_url || '',
    ingredientsText: String(p.ingredients_text_en || p.ingredients_text || '').trim(),
    editedAt: typeof p.last_modified_t === 'number' ? p.last_modified_t * 1000 : null,
    source: 'obf',
  };
}

async function getJson(url, signal) {
  let res;
  try {
    res = await timedFetch(url, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(/too long/.test(e.message) ? 'The beauty database took too long to answer' : 'The beauty database could not be reached');
  }
  // The database answers "not found" with a 404 and a body that says so.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('The beauty database could not be reached');
  return res.json();
}

/** @returns {Promise<object|null>} the product, or null when the barcode is not in the database */
export async function fetchBeautyProduct(barcode, signal) {
  const code = String(barcode).replace(/\D/g, '');
  const tryCode = async (c) => {
    const data = await getJson(`${BASE}/api/v2/product/${c}.json?fields=${FIELDS}`, signal);
    return data && data.status === 1 && data.product ? normalizeBeauty({ code: c, ...data.product }) : null;
  };
  const found = await tryCode(code);
  if (found || code.length !== 12) return found;
  return tryCode(`0${code}`); // US 12-digit codes are sometimes stored with a leading zero
}

const SEARCH_FIELDS = ['code', 'product_name', 'product_name_en', 'brands', 'quantity', 'image_front_small_url', 'ingredients_text', 'ingredients_text_en'].join(',');
// How many products one search brings back. The most-scanned come first.
export const SEARCH_SIZE = 100;

/** US products matching the words typed, the most-scanned first. Products without a name are dropped. */
export async function searchBeauty(words, signal) {
  const params = new URLSearchParams({
    search_terms: words, tagtype_0: 'countries', tag_contains_0: 'contains', tag_0: 'united-states',
    action: 'process', json: '1', page_size: String(SEARCH_SIZE), sort_by: 'unique_scans_n', fields: SEARCH_FIELDS,
  });
  const data = await getJson(`${BASE}/cgi/search.pl?${params}`, signal);
  return ((data && data.products) || []).filter((p) => p.code && (p.product_name || p.product_name_en)).map(normalizeBeauty);
}

/** Several searches as one list, each product once. One search failing does not lose the others. */
export async function searchBeautyAll(terms, signal) {
  const results = await Promise.allSettled(terms.map((t) => searchBeauty(t, signal)));
  if (results.every((r) => r.status === 'rejected')) throw results[0].reason;
  const seen = new Set();
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((p) => !seen.has(p.code) && seen.add(p.code));
}
