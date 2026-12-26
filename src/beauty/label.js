// What the beauty label editor needs that is not a screen: the cosmetics words for mending a
// reading of a photo, picking the list out of what was read, and the "Drug Facts" panel.
import { makeWords } from '../lib/label-words.js';
import { extractIngredients, findHeading } from '../lib/label-text.js';
import { mergeReadings } from '../lib/label-merge.js';
import { OTHER_WORDS } from '../lib/ingredient-words.js';
import { BEAUTY_WORDS } from './beauty-words.js';

export { activesToText } from './actives.js';

// The same mending as the food editor's, from the words cosmetic ingredient lists are made of.
export const beautyWords = makeWords(BEAUTY_WORDS, OTHER_WORDS);
export const UNREADABLE = beautyWords.UNREADABLE;

/**
 * The ingredient list in a reading of a whole label. A product with a "Drug Facts" panel prints
 * its list under "Inactive ingredients"; the active ones are entered apart, with their amounts.
 */
export function extractBeautyList(raw) {
  const text = String(raw || '');
  const inactive = /\b(inactive|other)\s+ingredients?\s*[:;.]?/i.exec(text);
  if (inactive) {
    // To the end of the paragraph, or to the next heading of the panel.
    const rest = text.slice(inactive.index + inactive[0].length);
    const stop = rest.search(/\n\s*\n|\b(questions|comments)\b\s*\??|\bother information\b|\bdistributed by\b/i);
    return (stop > 0 ? rest.slice(0, stop) : rest).replace(/\s+/g, ' ').trim();
  }
  return extractIngredients(text) || text.replace(/\s+/g, ' ').trim();
}

const PURPOSE = /\b(sunscreen|antiperspirant|anti-?dandruff|skin protectant|acne (treatment|medication)|antiseptic|purposes?)\b/gi;

/**
 * The active ingredients of a "Drug Facts" panel, with their amounts: "Avobenzone 3%, Homosalate
 * 10% ... Sunscreen" gives [{ name: 'Avobenzone', percent: 3 }, { name: 'Homosalate', percent: 10 }].
 */
export function parseActives(raw) {
  let text = String(raw || '').replace(/\s+/g, ' ');
  const from = /\bactive ingredients?\b\s*(\([^)]*\))?\s*:?/i.exec(text);
  if (from) text = text.slice(from.index + from[0].length);
  const until = text.search(/\b(uses?|warnings?|directions|inactive ingredients?|other ingredients?)\b\s*:?/i);
  if (until > 0) text = text.slice(0, until);
  text = text.replace(PURPOSE, ' ').replace(/\.{2,}|…+/g, ' ');
  const found = [];
  for (const m of text.matchAll(/([A-Za-z][A-Za-z -]*[A-Za-z])\s*\(?\s*(\d+(?:\.\d+)?)\s*%/g)) {
    const name = m[1].replace(/^(and|with)\s+/i, '').replace(/\s+/g, ' ').trim();
    const percent = Number(m[2]);
    if (name.length > 2 && percent > 0 && percent <= 100 && !found.some((f) => f.name.toLowerCase() === name.toLowerCase())) found.push({ name, percent });
  }
  return found;
}

/**
 * Reads a photo of an ingredient list on the phone, the way the food editor does: all of it, or
 * only the part the person marked.
 * @returns {Promise<{text: string, raw: string}>} the list as the app read it, with [?] where it could not
 */
export async function readBeautyList(file, onProgress = () => {}, crop = null) {
  const { readList } = await import('../lib/ocr.js');
  const { assessReading, listLines, settleList, withMarkers, mendWords } = beautyWords;
  // A whole photo holds more than the list: the list's own lines are picked out before a reading is judged.
  const judge = (all) => assessReading(crop ? all : listLines(all));
  const { lines } = await readList(file, onProgress, crop, judge);
  const raw = lines.map((l) => l.text).join('\n');
  const verdict = judge(lines);
  const { text: list, sure } = settleList(withMarkers(extractBeautyList(verdict.text)), withMarkers(extractBeautyList(verdict.plain)));
  // With the word "Ingredients" not read, nothing shows that the list was read from its start.
  const headed = Boolean(findHeading(raw)) || /\b(inactive|other)\s+ingredients?\b/i.test(raw);
  const found = headed || sure || !list || list.startsWith(UNREADABLE) ? list : `${UNREADABLE} ${list}`;
  return { text: mendWords(found).text, raw };
}

/**
 * Builds the final list from the readings there are, as the food editor does: with both, the
 * copied text wins where they differ and the app's reading fills in what the selection missed.
 * @param {'both'|'pasted'|'app'} [from] which to use; by default, whatever there is
 */
export function buildBeautyList(app, rawPasted, from) {
  const raw = String(rawPasted || '');
  const copied = raw.trim() ? extractBeautyList(raw) || raw.trim() : '';
  const use = from || (copied && app ? 'both' : copied ? 'pasted' : 'app');
  let notes = null;
  let base = use === 'app' ? app : copied;
  if (use === 'both') {
    notes = mergeReadings(copied, app, { pastedFromStart: /ingredients?\s*[:;.]/i.test(raw), isKnown: beautyWords.isKnown });
    base = notes.text;
  }
  const checked = beautyWords.mendWords(base || '');
  return { ...checked, original: base || '', notes, use };
}

/** Tidies a list the person typed or changed: keeps what follows "Ingredients", and mends misread words. */
export function tidyBeautyList(text) {
  const checked = beautyWords.mendWords(extractBeautyList(text) || text);
  return { ...checked, original: text };
}

/** Reads a photo of a "Drug Facts" panel and picks out its active ingredients. */
export async function readActives(file, onProgress = () => {}) {
  const { readText } = await import('../lib/ocr.js');
  const raw = await readText(file, onProgress);
  return parseActives(raw).map((a) => {
    // A misread name is mended word by word; one that cannot be placed is left as it was read.
    const mended = beautyWords.mendWords(a.name);
    return { ...a, name: mended.text || a.name };
  });
}
