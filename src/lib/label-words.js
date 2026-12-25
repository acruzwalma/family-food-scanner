// Mends the words a label reader got wrong. A photo of small print comes back with words such as
// "MALTODEXTRlN", "RlBOFLAVlN" or "SOYBEANOIL", and with stray letters read out of the package's
// artwork. Each word is checked against the words that ingredient lists are made of; one that is
// not among them is changed to the nearest that is, when one is near enough to be sure of.
//
// It is deliberately cautious. A word it cannot place is left as it was read and pointed out, so
// the person checks it against the package: a wrong "correction" would be worse than a misreading.
import { INGREDIENT_WORDS, OTHER_WORDS } from './ingredient-words.js';

/**
 * Everything below works from one list of ingredient words. The food list is built in at the foot
 * of this file; another kind of product (cosmetics) makes its own with its own list.
 * @param {string} ingredientWords the words ingredient lists are made of, most-used first, with spaces between
 * @param {string} otherWords real words that are not ingredients, left as they are and never chosen as a correction
 */
export function makeWords(ingredientWords, otherWords) {
  const LIST = ingredientWords.split(' ');
  // Most-used first, so the place in the list says how common a word is.
  const RANK = new Map(LIST.map((w, i) => [w, i]));
  const BY_LENGTH = new Map();
  for (const w of LIST) BY_LENGTH.set(w.length, [...(BY_LENGTH.get(w.length) || []), w]);
  // Real words that are not ingredients. They are left as they are, and nothing is changed into one.
  const OTHER = new Set(otherWords.split(' '));

  const WORDS = {
    // How far a misread word may be from the word it is changed to, by its length. A swap between
    // letters that look alike counts half.
    limit: (length) => (length <= 4 ? 0 : length <= 6 ? 1 : length <= 11 ? 2 : 3),
    // And never more than this share of its letters.
    share: 0.3,
    lookalike: 0.5,
    // A change of more than one letter is only made into one of this many most-used words: a rare
    // word is a poor guess at what a badly misread one was.
    commonFirst: 2000,
    shortFirst: 250,
    // A reading counts as good when this share of its words are real ones, and it has this many.
    goodShare: 0.9,
    goodWords: 8,
    // A line of a photo counts as unreadable when the reader was this unsure of it and under half
    // its words are real, or when hardly any are real whatever the reader thought. Lines of fewer
    // than `lineWords` words are too short to judge that way.
    lineConfidence: 60,
    // A single word the reader was less sure of than this is treated as not read. On a real photo of
    // a curved wrapper the wrong words at the ends of each line scored 50 or less, the right ones 61 or more.
    wordConfidence: 55,
    sureFloor: 5,
    sureLine: 90,
    // A finished list of at least `sureWords` words with at most `sureMarks` places in doubt, and
    // `wordsPerMark` words for each of them, is taken as read: its doubtful words are kept, unmarked.
    sureWords: 20,
    sureMarks: 3,
    wordsPerMark: 30,
    sureLength: 6,
    // A line of an ingredient list has at least this many ingredient words and commas.
    listWords: 3,
    listCommas: 2,
    lineShare: 0.3,
    lineWords: 3,
    // A word must be at least this long to be split in two, and each half this long.
    splitFrom: 7,
    splitPart: 3,
  };

  // Letters, and pairs of letters, that small print gets confused.
  const LOOKALIKE = new Set(['uo', 'ou', 'yi', 'iy', 'zl', 'lz', 'il', 'li', 'ij', 'ji', 'it', 'ti', 'lt', 'tl', 'oc', 'co', 'ce', 'ec', 'eo', 'oe', 'oa', 'ao', 'uv', 'vu', 'nh', 'hn', 'mn', 'nm', 'nu', 'un', 'gq', 'qg', 'gy', 'yg', 'bh', 'hb', 'fl', 'lf', 'ft', 'tf', 'sz', 'zs', 'vy', 'yv', 'oq', 'qo', 'od', 'do', 'ae', 'ea', 'rn', 'nr', 'kx', 'xk', 'pf', 'fp', 'bd', 'db', 'ri', 'ir']);
  const DIGIT_AS_LETTER = { 0: 'o', 1: 'l', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g' };
  // One letter read as two, or two as one.
  const SPLIT_LETTERS = [['rn', 'm'], ['m', 'rn'], ['vv', 'w'], ['w', 'vv'], ['cl', 'd'], ['d', 'cl'], ['ii', 'u'], ['li', 'h'], ['ri', 'n'], ['nn', 'm'], ['iii', 'm'], ['lll', 'm']];
  // Short pieces of a label that are not words: vitamins B6 and D3, "FD&C", "dl-alpha", "2%".
  const SHORT = new Set(['a', 'b', 'c', 'd', 'e', 'k', 'l', 'n', 'of', 'or', 'to', 'in', 'as', 'an', 'on', 'by', 'is', 'no', 'if', 'at', 'dl', 'fd', 'us', 'st', 'mg', 'ml', 'oz', 'lb', 'iu', 'g']);
  const CODE = /^([a-z]\d{1,3}|\d+[a-z]{0,2})$/; // b12, e330, 2nd, 100g

  const fold = (word) => word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  /** A word that needs no mending: an ingredient word, another real word, or a plain variant of one ("cow's", "browned", "unpeeled"). */
  const real = (word) => RANK.has(word) || OTHER.has(word);
  const ENDINGS = ['s', 'es', 'd', 'ed', 'ing', 'ly'];
  const stands = (word) => real(word)
    || ENDINGS.some((end) => word.length > end.length + 2 && word.endsWith(end) && real(word.slice(0, -end.length)))
    || (word.length > 5 && word.startsWith('un') && real(word.slice(2)));
  const isKnown = (word) => stands(fold(word));

  /** How far apart two words are: 1 for a letter added, dropped or changed, half for a change between look-alikes. */
  function distance(a, b, limit = Infinity) {
    if (Math.abs(a.length - b.length) > limit) return Infinity;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let least = i;
      for (let j = 1; j <= b.length; j++) {
        const swap = a[i - 1] === b[j - 1] ? 0 : LOOKALIKE.has(a[i - 1] + b[j - 1]) ? WORDS.lookalike : 1;
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + swap);
        if (row[j] < least) least = row[j];
      }
      if (least > limit) return Infinity;
      prev = row;
    }
    return prev[b.length];
  }

  /** The known word a misread one most likely was, or "" when none is near enough to be sure of. */
  function nearest(misread) {
    const word = fold(misread).replace(/\d/g, (d) => DIGIT_AS_LETTER[d]);
    if (RANK.has(word)) return word;
    if (word.length < 3) return '';
    // A three- or four-letter word is only mended by one look-alike letter, and only into a very common word: "UIL" to "OIL".
    if (word.length < 5) {
      const near = (BY_LENGTH.get(word.length) || []).filter((known) => RANK.get(known) < WORDS.shortFirst && distance(word, known, WORDS.lookalike) <= WORDS.lookalike);
      return near.length === 1 ? near[0] : '';
    }
    for (const [from, to] of SPLIT_LETTERS) {
      for (let at = word.indexOf(from); at >= 0; at = word.indexOf(from, at + 1)) {
        const mended = word.slice(0, at) + to + word.slice(at + from.length);
        if (RANK.has(mended)) return mended;
      }
    }
    const limit = Math.min(WORDS.limit(word.length), word.length * WORDS.share);
    let best = '';
    let bestCost = Infinity;
    let rivals = 0;
    for (let length = Math.max(3, word.length - Math.floor(limit)); length <= word.length + Math.floor(limit); length++) {
      for (const known of BY_LENGTH.get(length) || []) {
        const cost = distance(word, known, Math.min(limit, bestCost));
        if (cost > limit || (cost > 1 && RANK.get(known) >= WORDS.commonFirst)) continue;
        if (cost < bestCost) { best = known; bestCost = cost; rivals = 1; } else if (cost === bestCost) {
          rivals += 1;
          // Of two equally near words, the more common one.
          if (RANK.get(known) < RANK.get(best)) best = known;
        }
      }
    }
    // Several words equally far away, and none of them close: a guess, so no change.
    if (rivals > 1 && bestCost > 1) return '';
    return best;
  }

  /** Two known words run together, as in "soybeanoil". */
  function splitInTwo(word) {
    if (word.length < WORDS.splitFrom) return null;
    let best = null;
    for (let at = WORDS.splitPart; at <= word.length - WORDS.splitPart; at++) {
      const a = word.slice(0, at);
      const b = word.slice(at);
      if (!RANK.has(a) || !RANK.has(b)) continue;
      const worst = Math.max(RANK.get(a), RANK.get(b));
      if (!best || worst < best.worst) best = { a, b, worst };
    }
    return best;
  }

  const sameCase = (original, word) => {
    const letters = original.replace(/[^A-Za-z]/g, '');
    // Capitals, give or take a misread letter or two: "MALTODEXTRlN".
    const capitals = letters.replace(/[^A-Z]/g, '').length;
    if (letters.length > 1 && capitals / letters.length >= 0.7) return word.toUpperCase();
    if (/^[A-Z]/.test(original)) return word[0].toUpperCase() + word.slice(1);
    return word;
  };

  /**
   * @param {string} text an ingredient list as read from a photo
   * @returns {{text: string, changes: {from: string, to: string}[], removed: string[], doubts: string[]}}
   *   the mended text; what was changed; stray letters taken out; and words still not recognized
   */
  function mendWords(text) {
    // A marker for an unreadable line is not text to mend.
    if (String(text || '').includes(UNREADABLE)) {
      const pieces = String(text).split(UNREADABLE).map((piece) => mendWords(piece));
      return {
        text: pieces.map((p) => p.text).join(` ${UNREADABLE} `).replace(/\s+/g, ' ').trim(),
        changes: pieces.flatMap((p) => p.changes), removed: pieces.flatMap((p) => p.removed), doubts: [...new Set(pieces.flatMap((p) => p.doubts))],
      };
    }
    const changes = [];
    const removed = [];
    const doubts = [];
    // Words, with the punctuation and spaces between them kept as they are.
    const parts = String(text || '').split(/([A-Za-z0-9\u00c0-\u024f]+(?:['’][A-Za-z]+)?)/);
    const isWord = (i) => i % 2 === 1;

    // A word broken in two, as in "MALTO DEXTRIN": joined when the halves mean nothing and the whole does.
    for (let i = 1; i + 2 < parts.length; i += 2) {
      const a = fold(parts[i]);
      const b = fold(parts[i + 2]);
      if (parts[i + 1] !== ' ' || a.length < 2 || b.length < 2 || /\d/.test(a + b)) continue;
      if ((stands(a) && stands(b)) || !RANK.has(a + b)) continue;
      const joined = sameCase(parts[i], a + b);
      changes.push({ from: `${parts[i]} ${parts[i + 2]}`, to: joined });
      parts[i] = joined;
      parts[i + 1] = '';
      parts[i + 2] = '';
    }

    for (let i = 1; i < parts.length; i++) {
      if (!isWord(i) || !parts[i]) continue;
      const original = parts[i];
      const word = fold(original);
      if (!word || /^\d+$/.test(word) || stands(word) || SHORT.has(word) || CODE.test(word)) continue;
      if (word.length < 3) {
        // One or two stray letters, read out of a line or a speck: taken out, with the space before them.
        removed.push(original);
        parts[i] = '';
        if (/^\s+$/.test(parts[i - 1]) && i > 1) parts[i - 1] = parts[i - 1].slice(0, -1);
        continue;
      }
      const near = nearest(word);
      if (near) {
        const mended = sameCase(original, near);
        if (mended !== original) changes.push({ from: original, to: mended });
        parts[i] = mended;
        continue;
      }
      const two = /\d/.test(word) ? null : splitInTwo(word);
      if (two) {
        const mended = `${sameCase(original, two.a)} ${original === original.toUpperCase() ? two.b.toUpperCase() : two.b}`;
        changes.push({ from: original, to: mended });
        parts[i] = mended;
        continue;
      }
      if (!doubts.includes(original)) doubts.push(original);
    }
    const out = parts.join('').replace(/ {2,}/g, ' ').replace(/\s+([,.;:)\]])/g, '$1').replace(/([([])\s+/g, '$1').trim();
    return { text: out, changes, removed, doubts };
  }

  // Stands in for something the reader could not make out, until the text is shown to the person.
  // One character with no letters in it, so that nothing along the way takes it for a word.
  const GAP = '\u2047';
  const UNREADABLE = '[?]';
  // Gaps with nothing but punctuation between them are one gap.
  const withMarkers = (text) => String(text || '').replace(new RegExp(`${GAP}([\\s,.;:]*${GAP})+`, 'g'), GAP)
    .split(GAP).map((t) => t.trim()).join(` ${UNREADABLE} `).replace(/\s+/g, ' ').trim();

  // A long ingredient word does not come out of a smudge by chance, so one is kept even when the
  // reader was unsure of it ("ISOMALTO-OLIGOSACCHARIDES"). Short ones do ("SET", "ATE"), and are not.
  const surelyRead = (word) => {
    const parts = fold(word.text.replace(/[^A-Za-z\u00c0-\u024f]+/g, ' ').trim()).length ? word.text.split(/[^A-Za-z\u00c0-\u024f]+/).filter(Boolean) : [];
    return word.confidence >= WORDS.sureFloor && parts.length > 0 && parts.every((part) => part.length >= WORDS.sureLength && RANK.has(fold(part)));
  };

  /**
   * From a reading of a whole photo, the lines that make up the ingredient list. A label carries
   * much else (the Nutrition Facts, the maker's address), and a list can be told from it without
   * its heading, which is often the hardest word on the package to read: its lines are full of
   * ingredient words with commas between them.
   */
  function listLines(lines) {
    const all = lines || [];
    if (all.some((l) => /ingredients?\s*[:;.]/i.test(l.text || ''))) return all;
    const listy = (l) => {
      const text = l.text || '';
      const words = (text.match(/[A-Za-z\u00c0-\u024f]{4,}/g) || []).filter((w) => RANK.has(fold(w))).length;
      return words >= WORDS.listWords && (text.match(/,/g) || []).length >= WORDS.listCommas;
    };
    const first = all.findIndex(listy);
    if (first < 0) return all;
    let last = first;
    for (let i = first; i < all.length; i++) if (listy(all[i]) || /\b(contains|may contain)\b/i.test(all[i].text || '')) last = i;
    // A line above that the reader could not make out may be the first line of the list: it is kept, to be marked.
    const above = first > 0 && all[first - 1].confidence < WORDS.lineConfidence ? first - 1 : first;
    return all.slice(above, last + 1);
  }

  /**
   * Goes through a reading of a photo. Whatever the reader could not make out (a whole line, or
   * the few words at the end of one where a wrapper curves away) is neither passed on as nonsense
   * nor dropped without a word: it is replaced by a gap, for the person to fill.
   * @param {{text: string, confidence: number, cut?: boolean, words?: {text: string, confidence: number}[]}[]} lines
   * @returns {{text: string, good: boolean, score: number, gaps: number}} `score` rises with real words
   *   and falls with unreal words and gaps; `good` means nothing more needs trying
   */
  function assessReading(lines) {
    const marked = gather(lines, true);
    const share = marked.real + marked.unreal ? marked.real / (marked.real + marked.unreal) : 0;
    return {
      text: marked.text, gaps: marked.gaps,
      // The same reading with its doubtful words kept as they were read. A line that was lost is still a gap.
      plain: marked.gaps ? gather(lines, false).text : marked.text,
      good: marked.gaps === 0 && share >= WORDS.goodShare && marked.real >= WORDS.goodWords,
      score: marked.real - marked.unreal - marked.gaps * 2,
    };
  }

  /**
   * Decides between the two forms of a finished list: with every doubtful word marked, or with
   * those words kept as read. When a long list has only a spot or two in doubt, the reader plainly
   * got it, and those few words are nearly always right anyway (a bracket read with less than full
   * confidence): they are kept and nothing is marked. A list with more in doubt keeps its marks.
   * @returns {{text: string, sure: boolean}}
   */
  function settleList(marked, plain) {
    const count = (t) => t.split(UNREADABLE).length - 1;
    const words = (marked.match(/[A-Za-z\u00c0-\u024f]{3,}/g) || []).length;
    const marks = count(marked);
    const sure = words >= WORDS.sureWords && marks <= WORDS.sureMarks && words >= marks * WORDS.wordsPerMark;
    return { text: sure ? plain : marked, sure };
  }

  // A line that belongs to the Nutrition Facts, which often sit beside the list in a photo.
  const PANEL_LINE = /servings?\b|calories|daily value|amount per|total (fat|carb|sugars)|\d\s*%.*\d\s*%/i;

  /** One pass over a reading. With `mark`, what was not read becomes a gap; without, doubtful words are kept as read. */
  function gather(lines, mark) {
    const out = [];
    let real = 0;
    let unreal = 0;
    let lostLines = 0;
    let unsure = 0;
    let count = 0;
    const gap = () => { if (out[out.length - 1] !== GAP) out.push(GAP); };
    for (const line of lines || []) {
      const words = (line.text || '').match(/[A-Za-z\u00c0-\u024f]{3,}/g) || [];
      const known = words.filter(isKnown).length;
      const share = words.length ? known / words.length : 0;
      // A few specks or symbols, and nothing that is a word: not a line of the list.
      if (words.length < WORDS.lineWords && !known) continue;
      const lost = words.length >= WORDS.lineWords && (share < WORDS.lineShare || (line.confidence < WORDS.lineConfidence && share < 0.5));
      // Even a line the box was drawn through is marked: leaving out a real line would be the worse mistake.
      // (A lost line of the Nutrition Facts is no loss, and is left out.)
      if (lost) { if (!PANEL_LINE.test(line.text || '')) { lostLines += 1; gap(); } continue; }
      count += words.length;
      // A line the reader was sure of as a whole is taken as it stands: on clean print its few unsure
      // words are mostly brackets and the like, read right all the same.
      if (!line.words || !line.words.length || line.confidence >= WORDS.sureLine) { real += known; unreal += words.length - known; out.push(line.text, '\n'); continue; }
      // Word by word. What the reader was unsure of becomes a gap, unless it is a real word it was
      // only a little unsure of. A short real word is no evidence by itself ("SET", "ATE" come out
      // of smudges), so one of those goes into a gap it stands beside.
      const kinds = line.words.map((word) => {
        const letters = word.text.replace(/[^A-Za-z\u00c0-\u024f]/g, '');
        if (!/[A-Za-z0-9]/.test(word.text)) return word.confidence >= WORDS.wordConfidence ? 'keep' : 'drop';
        if (word.confidence >= WORDS.wordConfidence) return 'keep';
        // An amount strayed in from the Nutrition Facts beside the list: "17g", "22%".
        if (/^\W*\d[\d.]*(g|mg|mcg|%)?\W*$/i.test(word.text)) return 'drop';
        if (surelyRead(word)) return 'keep';
        return word.confidence >= WORDS.sureFloor && letters.length >= 3 && isKnown(letters) ? 'weak' : 'gap';
      });
      // The nearest thing on either side that is not left out; before the first word, the end of the line above.
      const lastOut = () => { let k = out.length - 1; while (k >= 0 && out[k] === '\n') k -= 1; return out[k]; };
      const neighbour = (at, step) => { let k = at + step; while (k >= 0 && k < kinds.length && kinds[k] === 'drop') k += step; return k < 0 ? (lastOut() === GAP ? 'gap' : '') : kinds[k] || ''; };
      const besideGap = (at) => neighbour(at, -1) === 'gap' || neighbour(at, 1) === 'gap';
      line.words.forEach((word, at) => {
        let kind = kinds[at] === 'weak' ? (mark && besideGap(at) ? 'gap' : 'keep') : kinds[at];
        if (kind === 'drop') return;
        if (kind === 'gap') {
          unsure += 1;
          kinds[at] = 'gap';
          if (mark) { gap(); return; }
          // Kept as read; a speck of one or two characters is not worth keeping.
          if (word.text.replace(/[^A-Za-z0-9\u00c0-\u024f]/g, '').length < 3) return;
          kind = 'keep';
        }
        if (/[A-Za-z\u00c0-\u024f]{3,}/.test(word.text)) { if (isKnown(word.text.replace(/[^A-Za-z\u00c0-\u024f]/g, ''))) real += 1; else unreal += 1; }
        out.push(word.text);
      });
      out.push('\n');
    }
    while (out[out.length - 1] === '\n') out.pop();
    // A gap at the very end is the edge of the box cutting through whatever came after the list.
    if (out[out.length - 1] === GAP) out.pop();
    const text = out.join(' ').replace(/ ?\n ?/g, '\n').replace(new RegExp(`${GAP}(\\s*${GAP})+`, 'g'), GAP).trim();
    return { text, gaps: text.split(GAP).length - 1, real, unreal, lostLines, unsure, words: count };
  }
  return { WORDS, isKnown, distance, nearest, mendWords, UNREADABLE, withMarkers, listLines, assessReading, settleList };
}

// The food app's own: the words of food ingredient lists.
export const { WORDS, isKnown, distance, nearest, mendWords, UNREADABLE, withMarkers, listLines, assessReading, settleList } = makeWords(INGREDIENT_WORDS, OTHER_WORDS);
