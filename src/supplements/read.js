// Reads a photo of a Supplement Facts panel on the phone, with the same reader the food and beauty
// label editors use, and hands back rows for the person to check. No photo leaves the device.
import { makeWords } from '../lib/label-words.js';
import { OTHER_WORDS } from '../lib/ingredient-words.js';
import { SUPPLEMENT_WORDS } from './supplement-words.js';
import { parsePanel, judgePanel, isNutritionLine } from './panel.js';

const words = makeWords(SUPPLEMENT_WORDS, OTHER_WORDS);
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const SUPPLEMENT = new Set(SUPPLEMENT_WORDS.split(' '));
const wordsIn = (text) => String(text || '').toLowerCase().match(/[a-z]{3,}/g) || [];

/** Is this text made of the words ingredients are named with? Every word must be a real one, and one at least a supplement word. */
export function isIngredient(text) {
  const all = wordsIn(text);
  return all.length > 0 && all.every((w) => words.isKnown(w)) && all.some((w) => SUPPLEMENT.has(w) && w.length > 3);
}
const UNKNOWN = 'The app does not recognise this name. Check it against the bottle.';

/**
 * Mends the misread words of an ingredient's name against the words supplement labels are made of:
 * "Cholecalciterol" becomes "Cholecalciferol". Short words and anything with a digit in it are
 * left alone, and so is a word with no near match: a wrong "correction" is worse than a misreading.
 */
export function mendName(name) {
  const mended = String(name || '').replace(/[A-Za-z]{4,}/g, (word) => {
    if (words.isKnown(word)) return word;
    const near = words.nearest(word);
    if (!near || near === word.toLowerCase()) return word;
    if (word === word.toUpperCase()) return near.toUpperCase();
    return /^[A-Z]/.test(word) ? near.charAt(0).toUpperCase() + near.slice(1) : near;
  });
  // A name starts with a capital, whatever the reader made of its first letter.
  return mended.replace(/^[a-z]/, (c) => c.toUpperCase());
}

/**
 * @param {Blob} file the photo
 * @param {(fraction: number) => void} onProgress
 * @param {{x:number, y:number, w:number, h:number}|null} crop the part the person marked, or null for all of it
 * @returns {Promise<object>} what parsePanel gives, with the names mended and `raw`, the text as read
 */
export async function readPanelPhoto(file, onProgress = () => {}, crop = null) {
  const { readList } = await import('../lib/ocr.js');
  // A table is read straight across, line by line, the way a marked part is.
  const { lines } = await readList(file, onProgress, crop || WHOLE, (all) => judgePanel(all, { isIngredient }));
  return { ...settle(parsePanel(lines, { isIngredient })), raw: lines.map((l) => l.text).join('\n') };
}

/** Mends the names of a parsed reading, and marks a line whose name holds no word the app knows. */
export function settle(parsed) {
  // A nutrition line can slip past with a misread name ("arbohydrate"); once mended it is recognised and left out.
  const rows = parsed.rows.filter((row) => !isNutritionLine(mendName(row.name))).map((row) => {
    const name = mendName(row.name);
    const known = wordsIn(name.replace(/\([^)]*\)?/g, ' ')).some((w) => SUPPLEMENT.has(w)) || /^vitamin\b/i.test(name);
    return { ...row, name, doubt: row.doubt || (known ? '' : UNKNOWN) };
  });
  return { ...parsed, rows, other: mendName(parsed.other) };
}

/** Reads a photo of the "Other ingredients" line under the panel. */
export async function readOtherPhoto(file, onProgress = () => {}, crop = null) {
  const { readText } = await import('../lib/ocr.js');
  const raw = String(await readText(file, onProgress, crop || WHOLE));
  const parsed = parsePanel(raw);
  const text = parsed.other || raw.replace(/^\W*(?:other |inactive )?ingredients?\s*[:;.]?/i, '').replace(/\s+/g, ' ').trim();
  return mendName(text).replace(/\.$/, '');
}
