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
const END = /\b(contains\s+(a\s+)?bioengineered|the\s+%\s*daily|percent\s+daily\s+values|distributed\s+by|manufactured\s+(by|for)|dist\.\s+by|best\s+(by|before)|keep\s+(refrigerated|frozen)|net\s+wt|see\s+product\s+pack|\$\s*\d)/i;

const ALLERGEN_STATEMENT = /^\s*(contains\s*:|may\s+contain|(made|manufactured|produced|processed|packaged)\s+(in|on)\b|allergens?\s*:)|\b(contains\s*:|may\s+contain\b)/i;

/** @param {string} text everything the photo contained @returns {string} the ingredient list, ready for the person to check */
export function extractIngredients(text) {
  let t = String(text || '').replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const start = t.search(/ingredients?\s*[:;.]/i);
  if (start >= 0) t = t.slice(start).replace(/^ingredients?\s*[:;.]\s*/i, '');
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
