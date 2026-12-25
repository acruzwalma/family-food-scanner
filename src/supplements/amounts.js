// "How this amount compares": the product's daily amount of each vitamin and mineral, set beside
// the Daily Value and the upper limits. Pure functions.
import { toMcg, everyRow, nutrientOf } from './facts.js';
import { LASTING, COMFORT, NICOTINAMIDE_EU, FOLIC_ACID_PER_DFE } from './rules.js';

// US Daily Values, the figures behind the "% Daily Value" column of a label, by who the label is
// for: adults and children aged 4 and over, infants to 12 months, children 1 to 3, and pregnant
// or breastfeeding women. Read from FDA's questions and answers on the label rule
// (https://www.fda.gov/media/99069/download).
const dv = (unit, adult, infant, child1, pregnancy) => ({ unit, adult, child4: adult, infant, child1, pregnancy });
export const DAILY_VALUES = {
  vitaminA: dv('mcg', 900, 500, 300, 1300),
  vitaminC: dv('mg', 90, 50, 15, 120),
  calcium: dv('mg', 1300, 260, 700, 1300),
  iron: dv('mg', 18, 11, 7, 27),
  vitaminD: dv('mcg', 20, 10, 15, 15),
  vitaminE: dv('mg', 15, 5, 6, 19),
  vitaminK: dv('mcg', 120, 2.5, 30, 90),
  thiamin: dv('mg', 1.2, 0.3, 0.5, 1.4),
  riboflavin: dv('mg', 1.3, 0.4, 0.5, 1.6),
  niacin: dv('mg', 16, 4, 6, 18),
  vitaminB6: dv('mg', 1.7, 0.3, 0.5, 2),
  folate: dv('mcg', 400, 80, 150, 600),
  vitaminB12: dv('mcg', 2.4, 0.5, 0.9, 2.8),
  biotin: dv('mcg', 30, 6, 8, 35),
  pantothenicAcid: dv('mg', 5, 1.8, 2, 7),
  phosphorus: dv('mg', 1250, 275, 460, 1250),
  iodine: dv('mcg', 150, 130, 90, 290),
  magnesium: dv('mg', 420, 75, 80, 400),
  zinc: dv('mg', 11, 3, 3, 13),
  selenium: dv('mcg', 55, 20, 20, 70),
  copper: dv('mg', 0.9, 0.2, 0.3, 1.3),
  manganese: dv('mg', 2.3, 0.6, 1.2, 2.6),
  chromium: dv('mcg', 35, 5.5, 11, 45),
  molybdenum: dv('mcg', 45, 3, 17, 50),
  potassium: dv('mg', 4700, 700, 3000, 5100),
  choline: dv('mg', 550, 150, 200, 550),
};

export const GROUP_WORDS = { adult: 'adults', pregnancy: 'adults', child4: 'ages 4 to 8', child1: 'ages 1 to 3', infant: 'infants under 1' };
const LIMIT_GROUP = { adult: 'adult', pregnancy: 'adult', child4: 'child4', child1: 'child1', infant: 'infant' };

const LABELS = {
  vitaminA: 'Vitamin A', vitaminC: 'Vitamin C', calcium: 'Calcium', iron: 'Iron', vitaminD: 'Vitamin D', vitaminE: 'Vitamin E', vitaminK: 'Vitamin K',
  thiamin: 'Thiamin (B1)', riboflavin: 'Riboflavin (B2)', niacin: 'Niacin (B3)', vitaminB6: 'Vitamin B6', folate: 'Folate', vitaminB12: 'Vitamin B12',
  biotin: 'Biotin', pantothenicAcid: 'Pantothenic acid (B5)', phosphorus: 'Phosphorus', iodine: 'Iodine', magnesium: 'Magnesium', zinc: 'Zinc',
  selenium: 'Selenium', copper: 'Copper', manganese: 'Manganese', chromium: 'Chromium', molybdenum: 'Molybdenum', potassium: 'Potassium', choline: 'Choline',
};

// Nutrients with a Daily Value that the score does not track, because no upper limit is used for them.
const MORE = [
  ['vitaminB12', /^vitamin b-?12\b|cobalamin/i],
  ['thiamin', /^thiamin|^vitamin b-?1\b/i],
  ['riboflavin', /^riboflavin|^vitamin b-?2\b/i],
  ['pantothenicAcid', /^pantothenic|^vitamin b-?5\b/i],
  ['phosphorus', /^phosphorus/i],
  ['chromium', /^chromium/i],
  ['molybdenum', /^molybdenum/i],
  ['potassium', /^potassium/i],
  ['choline', /^choline/i],
];

const round = (n) => (n >= 100 ? Math.round(n) : n >= 10 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100);
export const amountText = (n, unit) => `${round(n).toLocaleString('en-US')} ${unit}`;
// The order of a Supplement Facts panel: vitamins, then minerals.
const ORDER = Object.keys(LABELS);

/**
 * One row for each vitamin and mineral in the product:
 *   { key, label, amount, unit, text, percent, dailyValue, eu, us, tone, line, scale }
 * tone is 'over' at or above the US limit, 'eu' above the EU limit only, 'ok' within the limits,
 * and 'plain' where no limit is used. scale holds positions from 0 to 1 for the drawing.
 */
export function amountRows(product, result) {
  const audience = product.audience in GROUP_WORDS ? product.audience : 'adult';
  const group = LIMIT_GROUP[audience];
  const perDay = Number(product.perDay) > 0 ? Number(product.perDay) : 1;
  const amounts = result.amounts || {};
  const found = {};
  const put = (key, row) => { if (!found[key]) found[key] = row; };

  for (const [key, dose] of Object.entries(amounts)) {
    if (key === 'vitaminA') {
      const text = dose.betaShare === 1 ? `${amountText(dose.all, 'mcg')}, all as beta-carotene` : dose.betaShare > 0 ? `${amountText(dose.all, 'mcg')}, ${amountText(dose.amount, 'mcg')} of it preformed` : amountText(dose.all, 'mcg');
      put('vitaminA', { amount: dose.amount, forValue: dose.all, unit: 'mcg', text, limit: LASTING.vitaminA, note: 'The limit counts only preformed vitamin A (retinol), not beta-carotene.' });
    } else if (key === 'vitaminD') {
      put('vitaminD', { amount: dose.amount, unit: 'mcg', text: `${amountText(dose.amount, 'mcg')} (${Math.round(dose.amount * 40).toLocaleString('en-US')} IU)`, limit: LASTING.vitaminD });
    } else if (key === 'vitaminE') {
      put('vitaminE', { amount: dose.amount, unit: 'mg', text: `${amountText(dose.amount, 'mg')} (${Math.round(dose.iu).toLocaleString('en-US')} IU)`, limit: LASTING.vitaminE });
    } else if (key === 'folicAcid') {
      put('folate', { amount: dose.amount, forValue: dose.amount / FOLIC_ACID_PER_DFE, unit: 'mcg', text: `${amountText(dose.amount, 'mcg')} of folic acid`, limit: LASTING.folicAcid, note: 'The limit is for folic acid from supplements. The Daily Value is counted in food-folate equivalents.' });
    } else if (key === 'nicotinicAcid') {
      // Most multivitamins use niacinamide, which does not cause flushing. When the label does not
      // say, the stricter reading is used, and said.
      const row = everyRow(product.facts).find((r) => nutrientOf(r) === 'niacin');
      const said = row && /nicotinic|niacin\b(?!amide)/i.test((row.forms || []).join(' | '));
      put('niacin', { amount: dose.amount, unit: 'mg', text: amountText(dose.amount, 'mg'), limit: COMFORT.nicotinicAcid, comfort: true, note: said ? '' : 'The label does not say which form of niacin this is. These limits are for nicotinic acid, the form that causes flushing; niacinamide has a much higher one.' });
    } else if (key === 'nicotinamide') {
      put('niacin', { amount: dose.amount, unit: 'mg', text: `${amountText(dose.amount, 'mg')} as niacinamide`, limit: { unit: 'mg', [group]: [NICOTINAMIDE_EU[group] || null, null] }, note: 'Niacinamide does not cause flushing. Only Europe sets a limit for it.' });
    } else if (key === 'inositol') {
      put('niacin', { amount: dose.amount, unit: 'mg', text: amountText(dose.amount, 'mg') });
    } else if (key in LASTING) {
      put(key, { amount: dose.amount, unit: dose.unit, text: amountText(dose.amount, dose.unit), limit: LASTING[key] });
    } else if (key in COMFORT) {
      put(key, { amount: dose.amount, unit: dose.unit, text: amountText(dose.amount, dose.unit), limit: COMFORT[key], comfort: true });
    } else if (key in DAILY_VALUES) {
      put(key, { amount: dose.amount, unit: dose.unit, text: amountText(dose.amount, dose.unit) });
    }
  }
  for (const row of everyRow(product.facts)) {
    if (row.amount === null || row.amount === undefined || nutrientOf(row)) continue;
    const hit = MORE.find(([, pattern]) => pattern.test(String(row.group || '').trim()) || pattern.test(String(row.name || '').trim()));
    if (!hit) continue;
    const mcg = toMcg(row.amount, row.unit);
    if (mcg === null) continue;
    const { unit } = DAILY_VALUES[hit[0]];
    const amount = (unit === 'mg' ? mcg / 1000 : mcg) * perDay;
    put(hit[0], { amount, unit, text: amountText(amount, unit) });
  }

  return ORDER.filter((key) => found[key]).map((key) => {
    const row = found[key];
    const dailyValue = DAILY_VALUES[key][audience];
    const percent = dailyValue ? Math.round(((row.forValue ?? row.amount) / dailyValue) * 100) : null;
    const [eu, us] = (row.limit && row.limit[group]) || [null, null];
    const unit = row.unit;
    const counted = row.limit && row.limit.total;
    const overUs = us !== null && (counted ? row.amount >= us : row.amount > us);
    const overEu = eu !== null && row.amount > eu;
    let tone = 'plain';
    let line = '';
    if (overUs) {
      tone = 'over';
      line = `${counted ? 'At or above' : 'Above'} the US upper limit of ${amountText(us, unit)}${row.comfort ? `, ${row.limit.why}` : ''}`;
    } else if (overEu) {
      tone = 'eu';
      line = `Above the EU ${row.limit.safe ? 'safe level' : 'limit'} of ${amountText(eu, unit)}${us === null ? '' : `, within the US limit of ${amountText(us, unit)}`}`;
    } else if (us !== null || eu !== null) {
      tone = 'ok';
      const both = us !== null && eu !== null;
      line = both && us !== eu ? `Within both limits: ${amountText(eu, unit)} in the EU, ${amountText(us, unit)} in the US` : `Within the upper limit of ${amountText(us ?? eu, unit)}`;
    }
    let scale = null;
    const top = us ?? eu;
    if (top !== null) {
      // The drawing runs to one and a half times the higher limit; a larger amount sits at its end.
      const end = top * 1.5;
      const at = (value) => Math.max(0, Math.min(1, value / end));
      // The Daily Value mark is drawn in the limit's own terms: for vitamin A and folate the two count differently.
      const dvInLimitTerms = dailyValue && row.forValue !== undefined ? (key === 'folate' ? dailyValue * FOLIC_ACID_PER_DFE : dailyValue) : dailyValue;
      scale = { product: at(row.amount), dailyValue: dvInLimitTerms ? at(dvInLimitTerms) : null, eu: eu !== null && eu !== top ? at(eu) : null, top: at(top) };
    }
    return { key, label: LABELS[key], amount: row.amount, unit, text: row.text, percent, dailyValue, eu, us, tone, line, note: row.note || '', scale };
  });
}
