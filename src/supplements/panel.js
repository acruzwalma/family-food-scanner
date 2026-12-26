// Turns the text read from a photo of a Supplement Facts panel into rows a person can check:
// ingredient, amount, unit and percent of the Daily Value. Pure functions, no camera and no network.
//
// The reading of a photo is never trusted as it stands. Whatever looks doubtful is marked, and the
// person corrects the rows against the bottle before anything is scored.
import { BLEND_WORD, SEALS, LASTING, COMFORT } from './rules.js';
import { IU, FOLIC_ACID_PER_DFE } from './rules.js';
import { nutrientOf, toMcg } from './facts.js';
import { DAILY_VALUES, amountText } from './amounts.js';

// Lines of a panel that are not ingredients: the same ones the NIH reader leaves out.
const NUTRITION_LINE = /^(calories|calories from fat|total carbohydrates?|carbohydrates?|total sugars?|sugars?|added sugars?|includes .*added sugars?|sodium|total fat|saturated fat|trans fat|polyunsaturated fat|monounsaturated fat|cholesterol|dietary fib(?:er|re)|soluble fib(?:er|re)|insoluble fib(?:er|re)|protein|total protein)\b/i;
/** A nutrition line, whatever stray marks the reader put before it ("1 Includes 2 g Added Sugars"). */
export const isNutritionLine = (text) => NUTRITION_LINE.test(tidy(String(text)).replace(/^(?:[^A-Za-z]*\b[A-Za-z0-9]{1,2}\b)*[^A-Za-z]*/, '')) || /^\W*\w{0,2}\W*includes\b/i.test(String(text));
const HEADING = /supplement\s*fact|nutrition\s*fact|amount\s*per|per\s*serving|daily\s*value|%\s*dv\b|servings?\s*per|^\W*\(?\s*dv\s*\)?\W*$/i;
const FOOTNOTE = /percent daily values?|daily values? (?:\(dv\) )?(?:are|is|not)|not established|2,?000 calorie|these statements|food and drug administration|intended to diagnose/i;
// Where the table ends and the rest of the label begins.
const AFTER_TABLE = /^\W*(other ingredients?|inactive ingredients?|ingredients?)\s*[:;.]/i;
const END = /^\W*(?:(?:warnings?|caution|directions|suggested use|recommended use|distributed by|manufactured (?:by|for)|keep out of|store (?:in|at|tightly)|allergen|questions|made in)\b|contains\s*:)/i;

const UNIT_WORDS = [
  [/^(?:mcg|meg|mcq|meq|ncg|µg|μg|ug)\s*dfe$/i, 'mcg DFE'],
  [/^(?:mcg|meg|mcq|meq|ncg|µg|μg|ug)\s*rae$/i, 'mcg RAE'],
  [/^(?:mcg|meg|mcq|meq|ncg|µg|μg|ug)$/i, 'mcg'],
  [/^(?:mg|mq|rng|rag|mg\.)\s*ne$/i, 'mg NE'],
  [/^(?:mg|mq|rng|rag)$/i, 'mg'],
  [/^(?:g|gm|grams?)$/i, 'g'],
  [/^(?:iu|lu|1u|\|u|i\.u\.?)$/i, 'IU'],
  [/^billion(?:\s*(?:cfu|cfus|live cultures|organisms|cells))?$/i, 'billion CFU'],
  [/^million(?:\s*(?:cfu|cfus|live cultures|organisms|cells))?$/i, 'million CFU'],
  [/^(?:ml|mL)$/i, 'mL'],
];
export const UNITS = ['mg', 'mcg', 'g', 'IU', 'mcg DFE', 'mcg RAE', 'mg NE', 'billion CFU', 'million CFU', 'mL'];
const unitOf = (word) => (UNIT_WORDS.find(([pattern]) => pattern.test(word.trim())) || [])[1] || '';

// A number followed by a unit: "125 mcg", "1,000mg", "2.5 g", "10 billion CFU", "<1 g".
const AMOUNT = /(?:<\s*)?(\d[\d,]*(?:\.\d+)?)\s*(mcg\s*dfe|mcg\s*rae|meg\s*dfe|meg\s*rae|mg\s*ne|mcg|meg|mcq|meq|ncg|µg|μg|ug|mg|mq|rng|grams?|gm|g|i\.?u\.?|lu|1u|\|u|billion(?:\s*(?:cfus?|live cultures|organisms|cells))?|million(?:\s*(?:cfus?|live cultures|organisms|cells))?|ml)(?![a-z])/gi;
const PERCENT = /(?:<\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:%|9%$)/g;

const number = (text) => Number(String(text).replace(/,/g, ''));
const tidy = (text) => String(text).replace(/[|_~=]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—.:;,*†‡'"“”‘’\]\[]+|[\s\-–—.:;,'"“”‘’\[]+$/g, '').trim();
/** What the reader makes of a line before it is taken apart: stray marks out, look-alike units put right. */
function clean(text) {
  return String(text || '')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\|U\b/g, 'IU').replace(/\b[l1]U\b/g, 'IU')
    // "625Y" and "49;" at the end of a line are a percent sign the reader misread.
    .replace(/(\d)\s*[Y¥](?=\s*[*†‡]*\s*$)/, '$1%')
    .replace(/\s+/g, ' ').trim();
}

/** "fitamin D3", "lamin C" and "itamin B-12": the first letters of "Vitamin" are the reader's most common loss, at the edge of the box. */
const fixVitamin = (name) => name.replace(/^\W*[A-Za-z]{0,3}[il1]?[tl]?amin\s+(?=[ABCDEK]\b|[BDK]-?\d{1,2}\b)/i, 'Vitamin ');

/** The text of a line with what is inside brackets blanked out, so positions still line up. */
const outsideBrackets = (text) => text.replace(/\([^)]*\)?/g, (m) => ' '.repeat(m.length));
const isMostlyWords = (text) => {
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  return text.length >= 4 && letters / text.length >= 0.6 && /[A-Za-z]{3}/.test(text);
};

/**
 * One line of the table as a row, or null when the line holds no amount.
 * A label with two columns of amounts (children and adults) gives its last column, and says so.
 */
export function parseRow(line) {
  const text = clean(line);
  const open = outsideBrackets(text);
  const amounts = [...open.matchAll(AMOUNT)];
  if (!amounts.length) return null;
  const first = amounts[0];
  const last = amounts[amounts.length - 1];
  const name = fixVitamin(tidy(text.slice(0, first.index).replace(/\([^)]*\)?/g, ' ').replace(/\.{2,}|…+/g, ' ')));
  // A name is made of letters. A line of specks and strokes with a number in it is not a row.
  if (!name || !/[A-Za-z]{2}/.test(name) || (name.match(/[A-Za-z]/g) || []).length / name.replace(/\s/g, '').length < 0.6) return null;
  const percents = [...open.slice(last.index + last[0].length).matchAll(PERCENT)];
  const row = {
    name, amount: number(last[1]), unit: unitOf(last[2]),
    percent: percents.length ? number(percents[percents.length - 1][1]) : null,
    inside: false, doubt: '',
  };
  if (/^\s*</.test(last[0])) row.amount = null; // "less than 1 g" is not an amount
  // What the brackets hold: the form ("as cholecalciferol"), the folic acid in a folate figure, or
  // the same amount in other units, which is left out.
  const notes = [];
  for (const bracket of text.matchAll(/\(([^)]*)\)?/g)) {
    const inner = tidy(bracket[1]);
    if (!inner) continue;
    const folic = /(\d[\d,]*(?:\.\d+)?)\s*(?:mcg|meg|mcq|µg|ug)\s*(?:of\s*)?(?:folic acid|l-?5-?m|methylfolate)/i.exec(inner);
    if (folic) { row.folicAcid = number(folic[1]); continue; }
    // "(2,000 IU)" beside "50 mcg" is the same amount again, whatever the reader made of its unit.
    if (/^\s*\d[\d,.]*\s*[A-Za-z|.]{1,4}\s*$/.test(inner) || (/^\s*\d[\d,.]*\s*(?:mcg|meg|mg|g|iu)\b/i.test(inner) && !/[A-Za-z]{4,}\s+[A-Za-z]{4,}/.test(inner))) continue;
    notes.push(inner);
  }
  if (notes.length) row.name = `${row.name} (${notes.join('; ')})`;
  if (amounts.length > 1 && amounts.some((a) => a !== last && /%|[*†‡]/.test(open.slice(a.index + a[0].length, last.index)))) row.columns = amounts.length;
  return row;
}

/** Who a label is for, when its words say. */
export function audienceIn(text) {
  if (/\binfants?\b|\bbab(?:y|ies)\b|0\s*(?:-|to)\s*12 months/i.test(text)) return 'infant';
  if (/\btoddlers?\b|children\s*(?:1|one)\s*(?:-|to|through)\s*3|1\s*(?:-|to)\s*3 years/i.test(text)) return 'child1';
  if (/\bkids?\b|\bchildren'?s?\b|\bchild\b/i.test(text)) return 'child4';
  if (/prenatal|pregnan/i.test(text)) return 'pregnancy';
  return null;
}

/** "Take 1 tablet twice daily" as 2. The highest figure in the directions is used. */
export function timesADay(text) {
  const t = String(text || '').toLowerCase();
  const words = { once: 1, one: 1, twice: 2, two: 2, three: 3, four: 4, thrice: 3 };
  let most = null;
  const take = (n) => { if (n >= 1 && n <= 12) most = Math.max(most || 0, n); };
  for (const m of t.matchAll(/\b(once|twice|thrice)\s+(?:a|per|each)?\s*(?:day|daily)\b/g)) take(words[m[1]]);
  for (const m of t.matchAll(/\b(?:(\d+)|(one|two|three|four))\s*(?:\(\d+\)\s*)?(?:to|-|or)?\s*(?:(\d+)|(one|two|three|four))?\s*times\s+(?:a|per|each)?\s*(?:day|daily)\b/g)) {
    take(Number(m[3]) || words[m[4]] || Number(m[1]) || words[m[2]]);
  }
  if (most === null && /\b(?:daily|a day|per day|each day)\b/.test(t) && /\btake\b|\bchew\b/.test(t)) most = 1;
  return most;
}

/**
 * The whole reading, taken apart.
 * @param {{text: string, confidence?: number}[]|string} reading the lines read from the photo
 * @param {{isIngredient?: (text: string) => boolean}} options isIngredient says whether a line with no amount is
 *   made of ingredient words. Such a line is kept, for the person to add the amount: on a round
 *   bottle the amounts at the edge of the box are the first thing a photo loses.
 * @returns {{serving: string, perDay: number|null, rows: object[], other: string, seals: string[], audience: string|null, columns: boolean}}
 */
export function parsePanel(reading, { isIngredient = () => false } = {}) {
  const lines = (typeof reading === 'string' ? reading.split('\n').map((text) => ({ text })) : reading || [])
    .map((l) => ({ text: clean(l.text), confidence: typeof l.confidence === 'number' ? l.confidence : 100 }))
    .filter((l) => l.text);
  const all = lines.map((l) => l.text).join('\n');
  const out = { serving: '', perDay: timesADay(all), rows: [], other: '', seals: SEALS.filter((s) => s.pattern.test(all)).map((s) => s.id), audience: audienceIn(all), columns: false };

  const serving = /serving\s*size\s*:?\s*([^\n]{1,40})/i.exec(all);
  // A lone character after the serving is a speck or a box edge the reader took for print.
  if (serving) out.serving = tidy(serving[1].replace(/servings?\s*per.*$/i, '').replace(/^(\S+\s+\S.*?)\s+\S$/, '$1'));

  let where = 'table';
  const other = [];
  const tail = [];
  let blend = null; // the row whose contents the following lines list
  for (const line of lines) {
    const { text } = line;
    if (where === 'other') {
      if (END.test(text) || FOOTNOTE.test(text)) { where = 'done'; continue; }
      other.push(text);
      continue;
    }
    const after = AFTER_TABLE.exec(text);
    // "Other ingredients:" only counts once the table has begun, or at the very start of a line.
    if (after && (out.rows.length || /other|inactive/i.test(after[1]))) {
      where = 'other';
      const rest = tidy(text.slice(after[0].length));
      if (rest) other.push(rest);
      continue;
    }
    if (where === 'done') continue;
    if (END.test(text) && out.rows.length) { where = 'done'; continue; }
    // The footnotes close the table. What follows them is the rest of the label: the other
    // ingredients, when their heading was read (above) or when the text is plainly a list.
    if (where === 'after') { tail.push(text); continue; }
    if (FOOTNOTE.test(text) && out.rows.length) { where = 'after'; continue; }
    if (FOOTNOTE.test(text) || HEADING.test(text) || /^\W*serving/i.test(text)) continue;
    if (isNutritionLine(text)) { blend = null; continue; }

    const row = parseRow(text);
    if (row) {
      if (isNutritionLine(row.name)) { blend = null; continue; }
      if (line.confidence < UNSURE) row.doubt = 'The app was unsure of this line. Check it against the bottle.';
      if (row.columns) out.columns = true;
      delete row.columns;
      out.rows.push(row);
      blend = BLEND_WORD.test(row.name) ? row : null;
      continue;
    }
    // A line with no amount. It continues the row above, lists what is in a blend, or is not part of the table.
    const bare = tidy(text.replace(/[*†‡+]+\s*$/, ''));
    const previous = out.rows[out.rows.length - 1];
    if (!bare) continue;
    // Ingredient words with no amount, and no blend above to belong to: kept, for the amount to be added by hand.
    const lone = () => {
      const name = fixVitamin(tidy(bare.replace(/(\s+[a-z]{1,2})+$/, '')));
      if (line.confidence < UNSURE - 10 || NOT_A_ROW.test(name) || !isIngredient(name)) return false;
      const row = { name, amount: null, unit: '', percent: null, inside: false, doubt: 'No amount was read on this line. Add it from the bottle.' };
      out.rows.push(row);
      blend = BLEND_WORD.test(row.name) ? row : null;
      return true;
    };
    if (!previous) { lone(); continue; }
    if (/^\(/.test(text.trim()) || /^(?:as|from|standardi[sz]ed|providing)\b/i.test(bare)) {
      previous.name = `${previous.name} (${tidy(bare.replace(/^\(|\)$/g, ''))})`.replace(/\(\(/g, '(');
      continue;
    }
    if (!isMostlyWords(bare) || line.confidence < UNREADABLE) continue;
    if (blend) {
      for (const piece of bare.split(/\s*,\s*|\s+and\s+(?=[A-Z])/)) {
        const name = tidy(piece);
        if (isMostlyWords(name)) out.rows.push({ name, amount: null, unit: '', percent: null, inside: true, doubt: line.confidence < UNSURE ? 'The app was unsure of this line. Check it against the bottle.' : '' });
      }
    } else lone();
  }
  // With no heading read, text after the footnotes that is a list of several things is taken for the other ingredients.
  if (!other.length) {
    const listed = [];
    for (const text of tail) {
      if (END.test(text)) break;
      if (!FOOTNOTE.test(text)) listed.push(text);
    }
    // Its heading, however it was misread ("Olher ingredienls:"), is not part of the list.
    const joined = listed.join(' ').replace(/^.{0,14}ingredien\w*\s*[:;.]?\s*/i, '');
    if ((joined.match(/,/g) || []).length >= 3) other.push(joined);
  }
  out.other = tidy(other.join(' ').replace(/\s+/g, ' ')).replace(/\.$/, '');
  return out;
}
// Words of the panel's own furniture, which are never an ingredient.
const NOT_A_ROW = /contains|serving|scoop|container|amount|daily|value|facts|percent|calorie/i;
// The reader's own measure of how sure it was of a line, out of 100.
const UNSURE = 60;
const UNREADABLE = 30;

/** How well a reading came out, for choosing between several readings of one photo. */
export function judgePanel(lines, options = {}) {
  const parsed = parsePanel(lines, options);
  const rows = parsed.rows.filter((r) => r.amount !== null && !r.inside);
  const inside = parsed.rows.filter((r) => r.inside).length;
  const sure = rows.filter((r) => !r.doubt).length;
  const known = rows.filter((r) => nutrientOf(r) || r.percent !== null).length;
  // A blend with nothing listed under it has probably lost a line: another way of reading may find it.
  const emptyBlend = parsed.rows.some((r, i) => !r.inside && BLEND_WORD.test(r.name) && !(parsed.rows[i + 1] && parsed.rows[i + 1].inside));
  return { score: rows.length * 2 + sure + known + inside + (parsed.serving ? 1 : 0), good: rows.length >= 1 && sure === rows.length && Boolean(parsed.serving) && !emptyBlend };
}

// ---- From the editor's rows to a product the score can read, and back ----

/** "Vitamin D3 (as Cholecalciferol)" as a name and its forms. */
function nameAndForms(text) {
  const name = tidy(String(text || '').replace(/\([^)]*\)?/g, ' '));
  const notes = [...String(text || '').matchAll(/\(([^)]*)\)?/g)].map((m) => tidy(m[1])).filter(Boolean);
  const forms = notes.flatMap((note) => note.replace(/^(?:as|from)\s+/i, '').split(/\s*(?:;|,|\band\b)\s*/)).map(tidy).filter(Boolean);
  return { name: name || tidy(text), forms, note: notes.join('; ') };
}

/** The rows of the editor as the facts of a product. A row marked "inside" belongs to the row above it. */
export function rowsToFacts(rows) {
  const facts = [];
  let parent = null;
  for (const row of rows || []) {
    if (!String(row.name || '').trim()) continue;
    const { name, forms, note } = nameAndForms(row.name);
    const amount = row.amount === '' || row.amount === null || row.amount === undefined || Number.isNaN(Number(row.amount)) ? null : Number(row.amount);
    const fact = { name, amount, unit: amount === null ? '' : String(row.unit || '') };
    if (forms.length) fact.forms = forms;
    if (note) fact.note = note;
    if (row.folicAcid) fact.parts = [{ name: 'Folic Acid', amount: Number(row.folicAcid), unit: 'mcg' }];
    if (row.percent !== '' && row.percent !== null && row.percent !== undefined) fact.percent = Number(row.percent);
    if (row.inside && parent) {
      parent.parts = [...(parent.parts || []), fact];
    } else {
      facts.push(fact);
      parent = fact;
    }
  }
  return facts;
}

/** The facts of a product as rows for the editor. */
export function factsToRows(facts) {
  const rows = [];
  const put = (fact, inside) => {
    const forms = (fact.forms || []).join(', ');
    const folic = (fact.parts || []).find((p) => /^folic acid$/i.test(p.name || '') && p.amount !== null && p.amount !== undefined);
    rows.push({
      name: fact.note ? `${fact.name} (${fact.note})` : forms ? `${fact.name} (${forms})` : fact.name,
      amount: fact.amount ?? '', unit: fact.unit || '', percent: fact.percent ?? '', inside, doubt: '', ...(folic ? { folicAcid: folic.amount } : {}),
    });
    for (const part of fact.parts || []) if (part !== folic) put(part, true);
  };
  for (const fact of facts || []) put(fact, false);
  return rows;
}

// ---- Cross-checks: things worth a second look at the bottle ----

// How far the label's percent may be from the percent its amount works out to before the row is
// queried. Wide on purpose: labels printed before the Daily Values changed in 2016 differ from
// today's by up to a few times, and a misread unit or a dropped digit is out by ten times or more.
const PERCENT_SLACK = 4;
// An amount this many times the upper limit is more likely a misreading than a real product.
const LIMIT_TIMES = 4;
const DV_KEYS = { folicAcid: 'folate', nicotinicAcid: 'niacin', nicotinamide: 'niacin', inositol: 'niacin' };
const MORE_NAMES = [
  ['vitaminB12', /^vitamin b-?12\b|cobalamin/i], ['thiamin', /^thiamin|^vitamin b-?1\b/i], ['riboflavin', /^riboflavin|^vitamin b-?2\b/i],
  ['pantothenicAcid', /^pantothenic|^vitamin b-?5\b/i], ['phosphorus', /^phosphorus/i], ['chromium', /^chromium/i], ['molybdenum', /^molybdenum/i],
  ['potassium', /^potassium/i], ['choline', /^choline/i],
];
/** Which Daily Value a row is measured against, if any. */
export function dailyValueKey(row) {
  const which = nutrientOf(row);
  if (which) return which in DAILY_VALUES ? which : DV_KEYS[which] || (which === 'folate' ? 'folate' : null);
  const hit = MORE_NAMES.find(([, pattern]) => pattern.test(String(row.name || '').trim()));
  return hit ? hit[0] : null;
}

/** A row's amount in the unit its Daily Value is given in, or null when it cannot be worked out. */
function inDailyValueUnit(row, key) {
  const amount = Number(row.amount);
  const unit = String(row.unit || '');
  const want = DAILY_VALUES[key].unit;
  if (/^iu$/i.test(unit)) {
    if (key === 'vitaminA') return amount * IU.vitaminA;
    if (key === 'vitaminD') return amount * IU.vitaminD;
    if (key === 'vitaminE') return amount * (/\bdl[- ]/i.test(row.name) ? IU.vitaminESynthetic : IU.vitaminENatural);
    return null;
  }
  const mcg = toMcg(amount, unit);
  if (mcg === null) return null;
  return want === 'mg' ? mcg / 1000 : mcg;
}

/**
 * What a row's amount works out to as a percent of today's Daily Value, with the figures behind it,
 * or null when the row is not a vitamin or mineral with a Daily Value.
 */
export function worksOut(row, audience = 'adult') {
  const group = audience in DAILY_VALUES.zinc ? audience : 'adult';
  const fact = { name: String(row.name || '').replace(/\([^)]*\)?/g, ' ').trim(), group: row.group, amount: row.amount, unit: row.unit };
  const key = dailyValueKey(fact);
  if (!key || row.amount === null || row.amount === undefined || row.amount === '') return null;
  const value = inDailyValueUnit({ ...row, name: String(row.name || '') }, key);
  const dailyValue = DAILY_VALUES[key][group];
  return value === null || !dailyValue ? null : { key, value, dailyValue, unit: DAILY_VALUES[key].unit, percent: (value / dailyValue) * 100 };
}

/**
 * Looks each row over and returns the same rows with a `check` on those worth a second look:
 * a percent that does not go with the amount, a vitamin with no unit, an amount far over the limit.
 * Nothing is changed: the person decides.
 */
export function checkRows(rows, audience = 'adult') {
  const group = audience in DAILY_VALUES.zinc ? audience : 'adult';
  const limitGroup = group === 'pregnancy' ? 'adult' : group;
  return (rows || []).map((row) => {
    const fact = { name: String(row.name || '').replace(/\([^)]*\)?/g, ' ').trim(), amount: row.amount, unit: row.unit };
    const has = row.amount !== '' && row.amount !== null && row.amount !== undefined && !Number.isNaN(Number(row.amount));
    const percent = row.percent === '' || row.percent === null || row.percent === undefined ? null : Number(row.percent);
    const key = dailyValueKey(fact);
    let check = '';
    if (!String(row.name || '').trim()) check = has ? 'This line has an amount but no name.' : '';
    else if (has && !row.unit) check = 'Choose the unit: mg and mcg are a thousand times apart.';
    else if (!key && percent !== null && !row.inside) check = 'A line with a % Daily Value is a vitamin or mineral, and the app does not recognise this name. Check the spelling.';
    else if (key && has) {
      const value = inDailyValueUnit({ ...row, name: String(row.name) }, key);
      const dailyValue = DAILY_VALUES[key][group];
      if (value !== null && percent !== null && percent > 0 && dailyValue) {
        const worksOut = (value / dailyValue) * 100;
        if (worksOut / percent > PERCENT_SLACK || percent / worksOut > PERCENT_SLACK) {
          check = `${amountText(Number(row.amount), row.unit)} works out at about ${Math.round(worksOut).toLocaleString('en-US')}% of the Daily Value, and this line says ${percent.toLocaleString('en-US')}%. Check the amount, the unit and the percent against the bottle.`;
        }
      }
      const which = nutrientOf(fact);
      const limit = which && (LASTING[which === 'folate' ? 'folicAcid' : which] || COMFORT[which === 'niacin' ? 'nicotinicAcid' : which]);
      const us = limit && limit[limitGroup] ? limit[limitGroup][1] : null;
      const inLimitUnit = value === null ? null : which === 'folate' ? (row.folicAcid ? Number(row.folicAcid) : /dfe/i.test(row.unit || '') ? value * FOLIC_ACID_PER_DFE : value) : value;
      if (!check && us && inLimitUnit !== null && inLimitUnit >= us * LIMIT_TIMES) {
        check = `This is ${Math.round(inLimitUnit / us)} times the upper limit. If the bottle really says ${amountText(Number(row.amount), row.unit)}, leave it; if not, correct the amount or the unit.`;
      }
    }
    return { ...row, check: check || row.doubt || '' };
  });
}

/** The words of the seals found in a reading, for ticking them in the editor. */
const SEAL_WORDS = { usp: 'USP Verified', 'nsf-sport': 'NSF Certified for Sport', nsf: 'NSF Certified', informed: 'Informed Choice', bscg: 'BSCG Certified' };
export const sealWords = (ids) => SEALS.filter((s) => ids.includes(s.id)).map((s) => SEAL_WORDS[s.id]).join(' | ');
/** Which seals a product's saved words name. */
export const sealIds = (words) => SEALS.filter((s) => s.pattern.test(String(words || ''))).map((s) => s.id);
