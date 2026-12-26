// Puts two readings of one ingredient list together: the text the person copied from the photo
// with the phone's own reader, and the app's own reading of the same photo.
//
// The copied text is the better of the two by a long way, so it is the base, and it wins wherever
// the two disagree. What the app's reading adds is cover for what the person's selection missed:
// they may have started a line late, or stopped before the "Contains" line. So the two are lined
// up word for word, and where the app read something the copied text has nothing for, it is added
// if it reads like part of a list, and pointed out. Every place the two differ is reported, since
// those are the places worth a look at the package.
import { isKnown, distance, UNREADABLE } from './label-words.js';

export const MERGE = {
  // What the app alone read is added at the start or the end when it has at least this many words
  // and this share of them are real ones. In the middle of the list, where the copied text is far
  // less likely to have a hole, the bar is higher.
  edge: { words: 2, share: 0.6 },
  middle: { words: 4, share: 0.8 },
  // Two different spellings count as the same word misread when they are this close: letters out, and share of the word.
  sameWord: { off: 3, share: 0.4 },
};

const plainKey = (word) => word.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');

/** A text as words, each with the punctuation that stands by itself after it. A gap matches nothing. */
function wordsOf(text) {
  const out = [];
  for (const piece of String(text || '').split(/\s+/).filter(Boolean)) {
    if (piece === UNREADABLE) out.push({ text: piece, key: `?${out.length}`, gap: true });
    else if (!plainKey(piece) && out.length && !out[out.length - 1].gap) out[out.length - 1].text += ` ${piece}`;
    else if (plainKey(piece)) out.push({ text: piece, key: plainKey(piece) });
  }
  return out;
}

/** The longest run of words the two have in common, in order: pairs of positions [inA, inB]. */
function inCommon(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = new Uint16Array(rows * cols);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] = a[i].key === b[j].key ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].key === b[j].key) { pairs.push([i, j]); i += 1; j += 1; } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) i += 1; else j += 1;
  }
  return pairs;
}

const joined = (words) => words.map((w) => w.text).join(' ');
/**
 * Two readings of one word that disagree. The copied one stands, with one exception: when it is no
 * real word and the app's is, and the two are close enough to be the same word, the real one is
 * right. ("MALTODEXTRlN" copied, "MALTODEXTRIN" read by the app.)
 */
const appIsRight = (mine, theirs, known = isKnown) => {
  if (known(mine.key) || !known(theirs.key)) return false;
  const a = mine.key.toLowerCase();
  const b = theirs.key.toLowerCase();
  const limit = Math.min(MERGE.sameWord.off, Math.max(a.length, b.length) * MERGE.sameWord.share);
  return distance(a, b, limit) <= limit;
};
const solid = (words, bar, known = isKnown) => {
  if (words.some((w) => w.gap)) return false;
  const real = words.filter((w) => w.key.replace(/\d/g, '').length >= 3);
  return real.length >= bar.words && real.filter((w) => known(w.key)).length / real.length >= bar.share;
};

/**
 * @param {string} pasted the list as copied from the photo
 * @param {string} app the list as the app read it, with [?] where it could not
 * @param {{pastedFromStart?: boolean}} [how] true when the copied text began at the word "Ingredients", so nothing can be missing before it
 *   `how.isKnown` says which words are real ones; by default, the words of food ingredient lists
 * @returns {{text: string, differences: {pasted: string, app: string, used: 'pasted'|'app'}[], added: string[], agreed: number}}
 *   the combined list; where the two differed (the copied text was used); what was added from the app's reading; and how many words they agreed on
 */
export function mergeReadings(pasted, app, how = {}) {
  const known = how.isKnown || isKnown;
  const p = wordsOf(pasted);
  const a = wordsOf(app);
  if (!p.length) return { text: String(app || '').trim(), differences: [], added: [], agreed: 0 };
  if (!a.length) return { text: String(pasted || '').trim(), differences: [], added: [], agreed: 0 };
  const pairs = inCommon(p, a);
  const out = [];
  const differences = [];
  const added = [];
  let pi = 0;
  let ai = 0;
  const between = (pEnd, aEnd, where) => {
    const mine = p.slice(pi, pEnd);
    const theirs = a.slice(ai, aEnd);
    if (mine.length) {
      // A gap in the app's reading tells nothing; a different word does.
      const said = theirs.filter((w) => !w.gap);
      // Word against word, the list of ingredient words can settle it. Otherwise the copied text stands.
      const settled = said.length === mine.length && said.length === theirs.length
        ? mine.map((word, n) => (appIsRight(word, said[n], known) ? said[n] : word))
        : mine;
      out.push(...settled);
      if (said.length) differences.push({ pasted: joined(mine), app: joined(said), used: settled.some((w, n) => w !== mine[n]) ? 'app' : 'pasted' });
    } else if (theirs.length) {
      const bar = where === 'middle' ? MERGE.middle : MERGE.edge;
      // A gap where the app's reading meets the copied text is what the copied text has already
      // covered. One further in stays: something there was read by neither, and the person must see it.
      let from = 0;
      let to = theirs.length;
      while (from < to && theirs[from].gap) from += 1;
      while (to > from && theirs[to - 1].gap) to -= 1;
      const more = theirs.slice(from, to);
      if (!(where === 'start' && how.pastedFromStart) && solid(more.filter((w) => !w.gap), bar, known)) { out.push(...more); added.push(joined(more)); }
    }
    pi = pEnd;
    ai = aEnd;
  };
  pairs.forEach(([pAt, aAt], n) => {
    between(pAt, aAt, n === 0 ? 'start' : 'middle');
    out.push(p[pAt]);
    pi = pAt + 1;
    ai = aAt + 1;
  });
  // With nothing in common the two are not readings of the same list: the copied text stands alone.
  if (pairs.length) between(p.length, a.length, 'end'); else out.push(...p);
  return { text: joined(out), differences, added, agreed: pairs.length };
}
