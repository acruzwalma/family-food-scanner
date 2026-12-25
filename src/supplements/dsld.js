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

async function getJson(url, signal) {
  let res;
  try {
    res = await timedFetch(url, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(/too long/.test(e.message) ? 'The supplement database took too long to answer' : 'The supplement database could not be reached');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('The supplement database could not be reached');
  return res.json();
}

/** @returns {Promise<object|null>} the product, or null when the barcode is not in the database */
export async function fetchSupplement(barcode, signal) {
  const digits = upcDigits(barcode);
  if (digits.length < 8) return null;
  // The search looks through every word of every label, so the barcode is asked for as one phrase
  // and each label found is checked to carry that barcode.
  const found = await getJson(`${BASE}/search-filter?q=${encodeURIComponent(`"${digits}"`)}&size=20`, signal);
  const ranked = rankLabels(found && found.hits);
  for (const hit of ranked.slice(0, TRIES)) {
    const label = await getJson(`${BASE}/label/${hit.id}`, signal);
    if (label && sameBarcode(label.upcSku, digits)) {
      return { ...fromNihLabel(label), code: String(barcode), versions: ranked.length };
    }
  }
  return null;
}
