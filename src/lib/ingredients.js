// Turns the ingredient text printed on a label into a list the scoring code can search.

const MAY_CONTAIN = /may contain|traces? of|facility|shared equipment|same equipment|same lines?|manufactured (in|on)|produced (in|on)|processed (in|on)|packaged (in|on)|made (in|on) (a |shared )/i;
const CONTAINS_STATEMENT = /^(contains|allergens?|allergy (advice|information))\b/i;
// "Contains 2% or less of: ..." introduces more ingredients, it is not an allergen statement.
const MINOR_PREFIX = /\b(and\s+)?(contains?\s+)?((less than|no more than)\s+\d+(\.\d+)?\s*%|\d+(\.\d+)?\s*%\s*or less)(\s*of)?(\s*each)?(\s*of)?(\s*the following)?\s*:?/gi;
const ONE_OR_MORE = /\b(contains\s+)?one or more of(\s+the following)?\s*:?/gi;

function splitSentences(text) {
  const out = [];
  let start = 0;
  const re = /\.\s+(?=[^\d\s])/g;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 2), m.index).toLowerCase();
    if (before === 'no') continue; // "Red No. 40"
    out.push(text.slice(start, m.index));
    start = m.index + m[0].length;
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

// Where an allergen or factory statement begins. Labels often run one into the list with no full
// stop between them, and text copied off a photo loses its full stops more often still.
// "Contains" with no colon counts only before an allergen: "contains 2% or less of", "contains live
// and active cultures" and the like go on listing ingredients.
const ALLERGEN_WORD = '(?:wheat|gluten|milk|dairy|soy|soya|soybeans?|eggs?|peanuts?|tree\\s*nuts?|nuts?|almonds?|cashews?|pecans?|walnuts?|hazelnuts?|pistachios?|coconuts?|fish|shellfish|crustaceans?|anchov\\w+|tuna|shrimp|sesame|sulfites?|sulphites?|mustard|celery|barley|rye|oats?)\\b';
const STATEMENT_START = new RegExp(`\\b(contains\\s*:|contains\\s+(?=${ALLERGEN_WORD})|allergens?\\s*:|allerg(?:y|en) (?:advice|information|statement|warning)|may (?:also )?contain|(?:manufactured|produced|processed|packaged|packed) (?:in|on)\\b|made (?:in|on) (?:a |shared ))`, 'gi');
const FACTORY_START = /^(may|manufactured|produced|processed|packaged|packed|made)\b/i;
// A word that announces a statement and belongs to it: "CAUTION: may contain…".
const LEAD_IN = /^(caution|warning|attention|note|notice|important|allerg(y|en) (alert|warning))\s*[:!\-–]*\s*$/i;
// Put where a footnote begins ("*Sustainably sourced"), before the marks themselves are taken out.
const FOOTNOTE = '\u0001';

/**
 * Cuts a sentence where a statement begins part-way through it, outside any brackets, so that
 * "…, sea salt CONTAINS: MILK MANUFACTURED IN A FACILITY THAT…" is a list and two statements. Without
 * this, one such phrase at the end made the whole list read as a "may contain" notice, with no
 * ingredients left to score.
 */
function splitStatements(sentence) {
  const cuts = [];
  const opening = sentence.replace(FOOTNOTE, '');
  // What the text is at this point: the list, an allergen statement, or a factory statement.
  let kind = 'list';
  if (CONTAINS_STATEMENT.test(opening)) kind = 'contains';
  else if (FACTORY_START.test(opening) && MAY_CONTAIN.test(opening.slice(0, 40))) kind = 'factory';
  let depth = 0;
  let at = 0;
  STATEMENT_START.lastIndex = 0;
  let m;
  while ((m = STATEMENT_START.exec(sentence))) {
    for (; at < m.index; at++) {
      if ('([{'.includes(sentence[at])) depth++;
      else if (')]}'.includes(sentence[at])) depth = Math.max(0, depth - 1);
    }
    const next = FACTORY_START.test(m[0]) ? 'factory' : 'contains';
    const before = sentence.slice(cuts.length ? cuts[cuts.length - 1] : 0, m.index).replace(FOOTNOTE, '').trim();
    // Nothing before it, or only "Caution:": the statement starts where the sentence does.
    if (depth > 0 || !before || (!cuts.length && LEAD_IN.test(before))) { if (depth === 0 && kind === 'list') kind = next; continue; }
    // "Allergen information: contains wheat" is one statement, and so is "…a facility that contains peanuts".
    if (next === 'contains' && kind === 'contains') continue;
    if (kind === 'factory' && /^contains\s*$/i.test(m[0])) continue;
    cuts.push(m.index);
    kind = next;
  }
  if (!cuts.length) return [sentence];
  const parts = [];
  let from = 0;
  for (const cut of [...cuts, sentence.length]) {
    parts.push(sentence.slice(from, cut).replace(/[\s,;:]+$/, '').trim());
    from = cut;
  }
  return parts.filter(Boolean);
}

// Split on commas and semicolons that are not inside brackets.
function splitTop(str) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of str) {
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === ',' || ch === ';' || ch === '•')) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  // An unclosed bracket would swallow the rest of the list, so fall back to a plain split.
  if (depth > 0) return str.split(/[,;•]/).map((p) => p.replace(/[()[\]{}]/g, ' ').trim()).filter(Boolean);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function clean(name) {
  return name
    .toLowerCase()
    .replace(/\(?\b\d+(\.\d+)?\s*%\)?/g, ' ')
    .replace(/^[\s:.\-]+|[\s:.\-]+$/g, '')
    .replace(/^and\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function walk(item, top, parent, leaves) {
  const open = item.search(/[([{]/);
  if (open > 0 && /[)\]}]\s*$/.test(item)) {
    const name = item.slice(0, open);
    const inner = item.replace(/^[^([{]*[([{]/, '').replace(/[)\]}]\s*$/, '');
    const children = splitTop(inner);
    if (children.length > 1) {
      // Keep the group name ("enriched flour", "vegetable oil") so checks can still see it.
      const group = clean(name);
      if (group) leaves.push({ text: group, top, parent, wrapper: true });
      for (const child of children) walk(child, top, group, leaves);
      return;
    }
  }
  const text = clean(item);
  // A stray mark left by a misread is not an ingredient.
  if (text && /[\p{L}\p{N}]/u.test(text)) leaves.push({ text, top, parent });
}

/**
 * @param {string} raw ingredient text as printed
 * `leaves` holds every ingredient in label order. Entries marked `wrapper` are group names whose
 * members follow them; they are searched by the checks but not counted as ingredients.
 * @returns {{leaves: {text:string, top:number, parent:string|null, wrapper?:boolean}[], topCount:number,
 *   containsStatement:string, mayContainStatement:string, hasText:boolean}}
 */
export function parseIngredients(raw) {
  const empty = { leaves: [], topCount: 0, containsStatement: '', mayContainStatement: '', hasText: false };
  if (!raw || !raw.trim()) return empty;
  let text = raw.replace(/\s+/g, ' ').trim();
  // A mark at the start of a word, after the end of another, begins a footnote: "…lecithin. *Sustainably
  // sourced palm oil". A mark after a comma ("oats, *almonds") only flags that ingredient.
  text = text.replace(/(?<=[\w)\]])\.?\s+[*†‡]+(?=[A-Za-z])/g, `. ${FOOTNOTE}`);
  text = text.replace(/[_*†‡]/g, '');
  text = text.replace(/^ingredients?\s*[:\-]?\s*/i, '');
  // "Made from roasted peanuts and sugar, ..." is two ingredients behind a lead-in phrase.
  text = text.replace(/^(made (from|with|of)|prepared (from|with))\s+([^,;.()]+?)\s+and\s+/i, '$4, ');
  text = text.replace(/^(made (from|with|of)|prepared (from|with))\s+/i, '');

  const listParts = [];
  const contains = [];
  const mayContain = [];
  for (let sentence of splitSentences(text).flatMap(splitStatements)) {
    const footnote = sentence.startsWith(FOOTNOTE);
    sentence = sentence.replace(FOOTNOTE, '').replace(/\.$/, '');
    // A footnote explains a mark in the list. It is not an ingredient, unless it is a list itself.
    if (footnote && !MAY_CONTAIN.test(sentence) && !CONTAINS_STATEMENT.test(sentence) && splitTop(sentence).length === 1) continue;
    const minor = sentence.replace(MINOR_PREFIX, ' ').replace(ONE_OR_MORE, ' ').trim();
    const isMinorIntro = minor !== sentence.trim();
    if (MAY_CONTAIN.test(sentence)) mayContain.push(sentence);
    else if (CONTAINS_STATEMENT.test(sentence) && !isMinorIntro) contains.push(sentence);
    else listParts.push(minor);
  }

  const leaves = [];
  let top = 0;
  for (const part of listParts) {
    for (const item of splitTop(part)) {
      if (MAY_CONTAIN.test(item)) {
        mayContain.push(item);
        continue;
      }
      const before = leaves.length;
      walk(item, top, null, leaves);
      if (leaves.length > before) top++;
    }
  }
  return {
    leaves,
    topCount: top,
    containsStatement: contains.join('. ').toLowerCase(),
    mayContainStatement: mayContain.join('. ').toLowerCase(),
    hasText: leaves.length > 0,
  };
}

/** Leaves whose text matches the pattern. */
export function match(parsed, pattern) {
  return parsed.leaves.filter((l) => pattern.test(l.text));
}

export function has(parsed, pattern) {
  return parsed.leaves.some((l) => pattern.test(l.text));
}

/** Distinct ingredient names, in label order. */
export function names(leaves) {
  return [...new Set(leaves.map((l) => l.text))];
}
