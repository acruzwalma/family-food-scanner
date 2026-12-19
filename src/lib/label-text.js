// Pulls the ingredient list out of the raw text read from a label photo.
//
// On many packages, and in most shop screenshots, the Nutrition Facts panel sits beside the
// ingredients. A text reader then returns the two interleaved, line by line:
//     "Nutrition Facts IRON, ASCORBIC ACID [DOUGH CONDITIONER], THIAMINE"
//     "Calories 350 AND/OR OLIVE OIL), SUGAR, SALT, SPICE, MALTODEXTRIN, DRIED"
// So the panel's own phrases are taken out wherever they appear, and the list is not cut at them.

// A number as a text reader sees it: digits, or a zero misread as the letter O before a unit.
const NUM = String.raw`(?:\d[\d.]*|[Oo](?=\s*m?c?g))`;
const PERCENT = String.raw`(?:\s+\d{1,3}\s*%)?`;
const AMOUNT = String.raw`\s*${NUM}\s*(?:mc?g|g|9)?${PERCENT}`; // "17g 22%", "0g", "59" for a misread "5g"
const WITH_UNIT = String.raw`\s*${NUM}\s*(?:mc?g|g)${PERCENT}`; // the unit is required, so "SODIUM NITRITE" and "IRON," are left alone
const PANEL = [
  /nutrition\s+facts/gi,
  /amount\s+per\s+serving/gi,
  /\d+\s+servings?\s+per\s+container/gi,
  /serving\s+size\s+[^,;]*?\(\s*\d+\s*(?:g|ml)\s*\)/gi,
  /%\s*daily\s+value\*?/gi,
  /calories\s+\d+/gi,
  new RegExp(String.raw`(?:total|saturated|sat\.?|trans)\s+fat${AMOUNT}`, 'gi'),
  new RegExp(String.raw`(?:cholest(?:erol)?\.?|sodium|potassium|potas\.?|calcium|iron)${WITH_UNIT}`, 'gi'),
  new RegExp(String.raw`total\s+carb(?:ohydrate)?s?\.?${AMOUNT}`, 'gi'),
  new RegExp(String.raw`dietary\s+fiber${AMOUNT}`, 'gi'),
  new RegExp(String.raw`total\s+sugars${AMOUNT}`, 'gi'),
  new RegExp(String.raw`incl(?:udes|\.)?\s*${NUM}\s*g?\s*added\s+sugars${PERCENT}`, 'gi'),
  new RegExp(String.raw`protein\s+\d[\d.]*\s*(?:g|9)?(?=\s|$)${PERCENT}`, 'gi'),
  new RegExp(String.raw`vit(?:amin)?\.?\s+[a-e]${WITH_UNIT}`, 'gi'),
];
// Where a list ends when nothing else marks it.
const END = /\b(contains\s+(a\s+)?bioengineered|the\s+%\s*daily|percent\s+daily\s+values|distributed\s+by|manufactured\s+(by|for)|dist\.\s+by|best\s+(by|before)|keep\s+(refrigerated|frozen|in\s+a)|store\s+in|refrigerate\s+after|questions\s*\?|net\s+wt|see\s+product\s+pack|\$\s*\d)/i;

const ALLERGEN_STATEMENT = /^\s*(contains\s*:|may\s+contain|(made|manufactured|produced|processed|packaged)\s+(in|on)\b|allergens?\s*:)|\b(contains\s*:|may\s+contain\b)/i;

/**
 * Adds a newly copied piece to what was copied before. A long list is often copied in two or three
 * selections, one after the other. Where the new piece starts by repeating the last words of the
 * old (the selections overlapped), the repeat is left out.
 */
export function appendCopied(existing, more) {
  const before = String(existing || '').trimEnd();
  const piece = String(more || '').trim();
  if (!before) return piece;
  if (!piece) return before;
  const bare = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '');
  const old = before.split(/\s+/);
  const fresh = piece.split(/\s+/);
  // The longest run of words that both ends the old text and begins the new.
  let overlap = 0;
  for (let n = Math.min(old.length, fresh.length, 40); n >= 2; n--) {
    if (old.slice(-n).every((w, i) => bare(w) && bare(w) === bare(fresh[i]))) { overlap = n; break; }
  }
  const rest = fresh.slice(overlap).join(' ');
  return rest ? `${before}\n${rest}` : before;
}

// How a reader may spell the heading: a letter or two wrong, as in "INGREDIENIS:" or "NGREDIENTS:".
const HEADING = { word: 'ingredients', off: 2, commasWithin: 220 };

/** Letters added, dropped or changed between two short words. */
function lettersOff(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/**
 * Finds the heading that opens the ingredient list: the word "Ingredients" or "Ingredient", with
 * or without a colon, or a near miss of it before a colon. A label says "ingredient" elsewhere too
 * ("contains a bioengineered food ingredient"), so the one chosen is the one a list follows:
 * words with commas between them.
 * @returns {{start: number, end: number} | null} where the heading is; the list begins at `end`
 */
export function findHeading(text) {
  const t = String(text || '');
  let best = null;
  for (const m of t.matchAll(/([A-Za-z]{8,13})(\s*[:;.])?/g)) {
    const word = m[1].toLowerCase();
    const exact = /^ingredients?$/.test(word);
    // A misspelt heading only counts with its colon.
    if (!exact && !(m[2] && /[:;]/.test(m[2]) && lettersOff(word, HEADING.word) <= HEADING.off)) continue;
    const after = t.slice(m.index + m[0].length);
    const before = t.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    if (/(bioengineered|food|following|these|of the)\s*$/.test(before) || after.trim().length < 6) continue;
    const commas = (after.slice(0, HEADING.commasWithin).match(/,/g) || []).length;
    const score = (m[2] && /[:;]/.test(m[2]) ? 2 : 0) + (commas >= 2 ? 2 : 0) + (exact ? 1 : 0);
    if (score >= 2 && (!best || score > best.score)) best = { start: m.index, end: m.index + m[0].length, score };
  }
  return best && { start: best.start, end: best.end };
}

/** @param {string} text everything the photo contained @returns {string} the ingredient list, ready for the person to check */
export function extractIngredients(text) {
  let whole = String(text || '');
  // The list starts after its heading and runs to the end of that paragraph. Allergen statements
  // set off in paragraphs of their own, straight after it, still belong to it.
  const heading = findHeading(whole);
  const start = heading ? 0 : -1;
  if (heading) {
    const paragraphs = whole.slice(heading.end).split(/\n[ \t]*\n/).filter((p) => p.trim());
    // A gap in the text is the end of the list only where the list has plainly come to a stop: at a
    // full stop. A text reader puts gaps in the middle of a list too, and cutting real ingredients
    // off would be worse than letting a stray line through for the person to delete.
    const finished = (soFar) => /[.!?]["')\]]?$/.test(soFar.trim());
    let kept = 1;
    while (kept < paragraphs.length && (!finished(paragraphs.slice(0, kept).join(' ')) || ALLERGEN_STATEMENT.test(paragraphs[kept].trimStart().slice(0, 60)))) kept += 1;
    whole = paragraphs.slice(0, kept).join('\n');
  }
  let t = whole.replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
  for (const phrase of PANEL) t = t.replace(phrase, ' ');
  // Allergen statements close a list. Keep every one of them ("Contains: wheat." "May contain
  // peanuts." "Made in a facility that also processes tree nuts."), and stop after the last.
  const allergens = t.search(ALLERGEN_STATEMENT);
  let stop = -1;
  if (allergens >= 0) {
    let at = allergens;
    // A reader often puts a full stop where the label has a comma: "MAY CONTAIN: MILK. PEANUT, SESAME."
    // What follows a statement is still part of it when it is a short list of words with commas.
    const goesOn = (from) => {
      if (from <= allergens) return false;
      const dot = t.indexOf('.', from);
      const next = t.slice(from, dot < 0 ? t.length : dot);
      return next.length < 140 && /,/.test(next) && !/\d/.test(next) && !END.test(next);
    };
    while ((ALLERGEN_STATEMENT.test(t.slice(at).trimStart().slice(0, 60)) || goesOn(at)) && /^\s*\S/.test(t.slice(at))) {
      const dot = t.indexOf('.', at);
      if (dot < 0) { stop = t.length - 1; break; }
      stop = dot;
      at = dot + 1;
    }
  }
  if (stop >= 0) t = t.slice(0, stop + 1);
  else {
    // With no "Ingredients:" heading to start from, a marker near the top is more likely a title than an end.
    const end = t.search(END);
    if (end > (start >= 0 ? 0 : 40)) t = t.slice(0, end);
  }
  t = t
    .replace(/[|\\]/g, 'l')
    // Leftovers from the panel's rules and columns: runs of dashes, and digits standing alone.
    .replace(/(^|\s)[—_=~-]{2,}(?=\s|$)/g, ' ')
    // Marks read out of the package's edges and artwork, standing by themselves.
    .replace(/(^|\s)[=<>~^*_©®§¥@#«»¢£°]+(?=\s|$)/g, ' ')
    .replace(/(^|\s)\d(?=\s+[A-Za-z(\u2047])(?!\s*%)/g, ' ');
  // A list printed in capitals has no lower-case words of its own: any that turn up are misread
  // bits of the panel.
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (letters.length > 40 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.85) {
    t = t.replace(/(^|\s)(?=[^\sA-Z]*[a-z])[^\sA-Z]+(?=\s|$)/g, ' ');
  }
  return t.replace(/\s+([,.;:)\]])/g, '$1').replace(/\s+/g, ' ').trim();
}
