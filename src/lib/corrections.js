// Corrections: products a person entered or fixed from a label, kept on their phone.
// This turns them into a file that can be sent to someone else, and reads such a file back in.
// The file holds product details only. No settings, history or anything about the person.

const APP = 'family-food-scanner';
const FORMAT = 1;
const NUMBERS = ['sugars', 'addedSugars', 'sodiumMg', 'satFat', 'fiber', 'protein', 'kcal', 'fat', 'carbs'];
const KINDS = ['food', 'drink', 'powder'];

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max).trim() : '');
const number = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e6 ? v : null);
const tags = (v) => (Array.isArray(v) ? v.filter((t) => typeof t === 'string' && /^[\w :'-]{1,80}$/.test(t)).slice(0, 80) : []);
const numbers = (v) => Object.fromEntries(NUMBERS.map((k) => [k, number(v && v[k])]));
// Only the food database's own photo address is accepted, so a shared file cannot point a phone elsewhere.
const photo = (v) => (typeof v === 'string' && /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/.test(v) ? v : '');

/** One correction, rebuilt field by field so that nothing unexpected is kept. Null if it is not usable. */
export function cleanCorrection(p) {
  if (!p || typeof p !== 'object') return null;
  const code = String(p.code || '').replace(/\D/g, '');
  const ingredientsText = text(p.ingredientsText, 6000);
  if (code.length < 6 || code.length > 14 || !ingredientsText) return null;
  const servingG = number(p.servingG);
  const kind = KINDS.includes(p.kind) ? p.kind : 'food';
  return {
    code,
    name: text(p.name, 160) || 'Product from label photo',
    brand: text(p.brand, 80),
    image: photo(p.image),
    quantity: text(p.quantity, 40),
    ingredientsText,
    ingredientsCount: null,
    novaGroup: null,
    additivesTags: [],
    allergensTags: tags(p.allergensTags),
    tracesTags: tags(p.tracesTags),
    labelsTags: tags(p.labelsTags),
    categoriesTags: tags(p.categoriesTags),
    per100: numbers(p.per100),
    perServing: numbers(p.perServing),
    servingText: servingG ? `${servingG} ${kind === 'drink' ? 'ml' : 'g'}` : '',
    servingG,
    kind,
    isProtein: p.isProtein === true,
    source: 'label',
    corrects: p.corrects === 'off' || p.corrects === 'usda' ? p.corrects : null,
    savedAt: number(p.savedAt) || 0,
  };
}

const sorted = (custom) => Object.values(custom || {}).map(cleanCorrection).filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code));

/** The file's contents. */
export function exportCorrections(custom, now = Date.now()) {
  return { app: APP, kind: 'corrections', format: FORMAT, exportedAt: new Date(now).toISOString(), corrections: sorted(custom) };
}

export const exportFileName = (now = Date.now()) => `food-scanner-corrections-${new Date(now).toISOString().slice(0, 10)}.json`;

/** The same corrections as plain text, for pasting into a message. */
export function correctionsText(custom) {
  const lines = sorted(custom).map((p) => {
    const n = p.perServing;
    const facts = [
      p.servingG ? `serving ${p.servingG} ${p.kind === 'drink' ? 'ml' : 'g'}` : '',
      n.sugars !== null ? `sugars ${n.sugars} g` : '', n.sodiumMg !== null ? `sodium ${n.sodiumMg} mg` : '',
      n.satFat !== null ? `saturated fat ${n.satFat} g` : '', n.fiber !== null ? `fiber ${n.fiber} g` : '',
    ].filter(Boolean).join(', ');
    return [
      `${[p.brand, p.name].filter(Boolean).join(' ')} (barcode ${p.code})`,
      p.corrects ? 'Corrects the database entry.' : 'Not in the database.',
      `Ingredients: ${p.ingredientsText}`,
      facts ? `Per serving: ${facts}` : '',
    ].filter(Boolean).join('\n');
  });
  return lines.join('\n\n');
}

/** @returns {{ok: true, corrections: object[], skipped: number} | {ok: false, error: string}} */
export function readCorrectionsFile(contents) {
  let data;
  try { data = JSON.parse(contents); } catch { return { ok: false, error: 'That file could not be read. Choose a corrections file exported from this app.' }; }
  if (!data || data.app !== APP || data.kind !== 'corrections' || !Array.isArray(data.corrections)) {
    return { ok: false, error: 'That is not a corrections file from this app.' };
  }
  if (data.format > FORMAT) return { ok: false, error: 'That file was made by a newer version of the app. Update the app and try again.' };
  const corrections = data.corrections.slice(0, 2000).map(cleanCorrection).filter(Boolean);
  return { ok: true, corrections, skipped: data.corrections.length - corrections.length };
}

/**
 * Adds corrections from a file to the ones on this phone. For a product both have, the more
 * recently saved one is kept; when neither is newer, the one already on the phone stays.
 */
export function mergeCorrections(mine, incoming) {
  const custom = { ...mine };
  const result = { added: 0, updated: 0, kept: 0 };
  for (const p of incoming) {
    const here = custom[p.code];
    if (!here) { custom[p.code] = p; result.added++; }
    else if ((p.savedAt || 0) > (here.savedAt || 0)) { custom[p.code] = p; result.updated++; }
    else result.kept++;
  }
  return { custom, ...result };
}
