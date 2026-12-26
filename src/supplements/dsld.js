// The NIH Dietary Supplement Label Database: a free public record of US supplement labels, typed
// in by NIH from the labels themselves. https://dsld.od.nih.gov. Only barcode lookups are made
// here: one search for the barcode, then one request for the label it finds.
import { timedFetch } from '../lib/net.js';
import { fromNihLabel } from './nih.js';

const BASE = 'https://api.ods.od.nih.gov/dsld/v9';
// One barcode often has several label versions on file. This many are tried, newest first.
const TRIES = 3;

/** The digits of a barcode as the label database holds them: a US code without the extra leading zero. */
export function upcDigits(code) {
  const digits = String(code || '').replace(/\D/g, '');
  return digits.length === 13 && digits.startsWith('0') ? digits.slice(1) : digits;
}

/** Do two barcodes name the same product, whatever spaces, dashes or leading zeros they carry? */
export const sameBarcode = (a, b) => {
  const bare = (code) => String(code || '').replace(/\D/g, '').replace(/^0+/, '');
  return bare(a) !== '' && bare(a) === bare(b);
};

/** The label versions a search found, best first: those still on sale, then the newest. */
export function rankLabels(hits) {
  return (hits || [])
    .map((hit) => ({ id: hit._id, offMarket: Boolean((hit._source || {}).offMarket), entered: String((hit._source || {}).entryDate || '') }))
    .filter((hit) => hit.id)
    .sort((a, b) => (a.offMarket - b.offMarket) || b.entered.localeCompare(a.entered));
}

async function getJson(url, signal, ms) {
  let res;
  try {
    res = await timedFetch(url, { signal }, ms);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(/too long/.test(e.message) ? 'The supplement database took too long to answer' : 'The supplement database could not be reached');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('The supplement database could not be reached');
  return res.json();
}

/** @returns {Promise<object|null>} the product, or null when the barcode is not in the database */
// When the person is in another section, the supplement database is only a last place to look.
// It is then given this long, so that a barcode no database knows is not kept waiting on it.
export const QUICK_MS = 5000;

/**
 * @param {number} [ms] how long each request may take; the usual time limit when left out
 */
export async function fetchSupplement(barcode, signal, ms) {
  // A product found by name may have no barcode on file. It is then known by its NIH label number.
  const byNumber = /^nih-(\d+)$/.exec(String(barcode));
  if (byNumber) {
    const label = await getJson(`${BASE}/label/${byNumber[1]}`, signal);
    return label && label.ingredientRows ? { ...fromNihLabel(label), code: String(barcode), versions: 1 } : null;
  }
  const digits = upcDigits(barcode);
  if (digits.length < 8) return null;
  // The search looks through every word of every label, so the barcode is asked for as one phrase
  // and each label found is checked to carry that barcode.
  const found = await getJson(`${BASE}/search-filter?q=${encodeURIComponent(`"${digits}"`)}&size=20`, signal, ms);
  const ranked = rankLabels(found && found.hits);
  for (const hit of ranked.slice(0, TRIES)) {
    const label = await getJson(`${BASE}/label/${hit.id}`, signal, ms);
    if (label && sameBarcode(label.upcSku, digits)) {
      return { ...fromNihLabel(label), code: String(barcode), versions: ranked.length };
    }
  }
  return null;
}

// How many products a search by name brings back, and how many labels are fetched at once.
export const SEARCH_SIZE = 24;
const AT_ONCE = 6;

/**
 * Products still on sale whose labels match the words typed. The search gives names only, so each
 * label is then fetched for its amounts. One label failing does not lose the others.
 * @returns {Promise<object[]>}
 */
export async function searchSupplements(words, signal, size = SEARCH_SIZE) {
  const q = String(words || '').replace(/["():\\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) return [];
  const found = await getJson(`${BASE}/search-filter?q=${encodeURIComponent(q)}&size=${size}&status=1`, signal);
  const ids = ((found && found.hits) || []).map((hit) => hit._id).filter(Boolean);
  const products = new Array(ids.length).fill(null);
  let next = 0;
  let failed = 0;
  const worker = async () => {
    while (next < ids.length) {
      const at = next;
      next += 1;
      try {
        const label = await getJson(`${BASE}/label/${ids[at]}`, signal);
        if (label && label.ingredientRows) {
          const product = fromNihLabel(label);
          products[at] = { ...product, code: upcDigits(product.code).length >= 8 ? upcDigits(product.code) : `nih-${ids[at]}` };
        }
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        failed += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, worker));
  if (ids.length && failed === ids.length) throw new Error('The supplement database could not be reached');
  return products.filter(Boolean);
}
