// Turns the ingredient text of a cosmetic into a list the scoring code can search.
// A cosmetic label differs from a food label: names carry commas ("1,2-hexanediol"), a common name
// follows a Latin one in brackets, one ingredient may be given in three languages ("aqua/water/eau"),
// and a US sunscreen or antiperspirant lists its active ingredients, with percentages, apart from
// the rest.

const HEADING = /\b(active|inactive|other)?\s*ingredients?\s*(\(inci\))?\s*:/gi;
const PERCENT = /(\d+(?:\.\d+)?)\s*%/;

/** Splits at commas and semicolons, but not inside brackets and not between two digits. */
function split(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if ((c === ',' || c === ';' || c === '•' || c === '·') && depth === 0) {
      if (c === ',' && /\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || '')) continue;
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}

function clean(raw) {
  const percent = PERCENT.exec(raw);
  const name = raw
    .toLowerCase()
    .replace(/\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/[*†‡]/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/^[\s.:\-–]+|[\s.:\-–]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { name, percent: percent ? Number(percent[1]) : null };
}

/**
 * text: the ingredient list as printed. activesText: the "Active ingredients" of a Drug Facts
 * panel, when they were entered apart from the list.
 * Returns { hasText, items: [{ name, percent, active }], cutOff }.
 */
export function parseBeautyIngredients(text, activesText = '') {
  const whole = String(text || '').replace(/\s+/g, ' ').trim();
  const items = [];
  const add = (part, active) => {
    for (const raw of split(part)) {
      const item = clean(raw);
      if (item.name.length > 1) items.push({ ...item, active });
    }
  };
  if (activesText) add(String(activesText).replace(HEADING, ' '), true);
  // "Active ingredients: ... Inactive ingredients: ..." in one text.
  const inactiveAt = whole.search(/\b(inactive|other) ingredients?\s*:/i);
  const activeAt = whole.search(/\bactive ingredients?\s*:/i);
  if (activeAt >= 0 && inactiveAt > activeAt) {
    add(whole.slice(activeAt, inactiveAt).replace(HEADING, ' '), true);
    add(whole.slice(inactiveAt).replace(HEADING, ' '), false);
  } else {
    add(whole.replace(HEADING, ' '), false);
  }
  // A percentage printed beside a name marks an active ingredient even without a heading.
  for (const item of items) if (item.percent !== null && !item.active && /oxide|benzone|salate|crylene|octinoxate|alumin/.test(item.name)) item.active = true;
  const cutOff = Boolean(whole) && (/[,;(\-/]\s*$/.test(whole) || /\b(and|with)\s*$/i.test(whole));
  return { hasText: items.length > 0, items, cutOff };
}
