// Figures in a database record that cannot be right. A record is typed in by hand from the label,
// and now and then a unit goes wrong: "1,050 mg" of vitamin A where the label says 1,050 mcg.
// Scored as it stands, a well-known multivitamin would come out at 250 times the upper limit.
// Such a product is not scored. The page says which figure is in doubt and offers the label
// editor, where the person can put it right from the bottle. Nothing is corrected silently.
import { LASTING, COMFORT, FOLIC_ACID_PER_DFE } from './rules.js';
import { amountText } from './amounts.js';
import { worksOut } from './panel.js';

// How many times the upper limit an amount must be before it is taken for a slip. No product on
// sale comes near these: the highest real doses met in the research were about 30 times a limit
// (niacin tablets, whose limit is set for flushing), and under 15 times for every other nutrient.
export const FAR_OUT = { lasting: 50, comfort: 100 };
// And how far the label's own percent must be from what the amount works out to. Labels printed
// before the Daily Values changed differ by up to about ten times; a wrong unit is out by a thousand.
export const PERCENT_FAR_OUT = 100;
const LIMIT_GROUP = { adult: 'adult', pregnancy: 'adult', child4: 'child4', child1: 'child1', infant: 'infant' };
const LIMIT_KEY = { folate: 'folicAcid', niacin: 'nicotinicAcid' };

/**
 * @param {object} product as the score reads it
 * @param {object} amounts the daily amounts the score worked out
 * @returns {{label: string, text: string}[]} the figures in doubt; empty when there are none
 */
export function suspectFigures(product, amounts = {}) {
  const group = LIMIT_GROUP[product.audience] || 'adult';
  const perDay = Number(product.perDay) > 0 ? Number(product.perDay) : 1;
  const out = [];
  const far = (table, times) => {
    for (const [key, limit] of Object.entries(table)) {
      const dose = amounts[key];
      const [eu, us] = limit[group] || [null, null];
      const top = us ?? eu;
      if (!dose || !top || dose.amount < top * times) continue;
      out.push({ label: limit.label, text: `The record gives ${limit.label} as ${amountText(dose.amount, limit.unit)} a day, ${Math.round(dose.amount / top).toLocaleString('en-US')} times the upper limit` });
    }
  };
  far(LASTING, FAR_OUT.lasting);
  far(COMFORT, FAR_OUT.comfort);
  // An amount typed too small hides a dose instead of inventing one: "3 mcg" of vitamin A beside
  // "333% of the Daily Value". It matters when the amount the percent points to is over a limit.
  for (const row of product.facts || []) {
    if (!row.percent) continue;
    const worked = worksOut(row, product.audience);
    if (!worked || worked.percent <= 0 || row.percent / worked.percent < PERCENT_FAR_OUT) continue;
    const limit = LASTING[LIMIT_KEY[worked.key] || worked.key] || COMFORT[LIMIT_KEY[worked.key] || worked.key];
    const us = limit && limit[group] ? limit[group][1] : null;
    const pointsTo = (row.percent / 100) * worked.dailyValue * perDay * (worked.key === 'folate' ? FOLIC_ACID_PER_DFE : 1);
    if (us && pointsTo >= us && !out.some((o) => o.label === limit.label)) {
      out.push({ label: limit.label, text: `The record gives ${row.name} as ${amountText(Number(row.amount), row.unit)}, which does not go with the ${row.percent.toLocaleString('en-US')}% of the Daily Value beside it. The percent points to an amount over the upper limit` });
    }
  }
  return out;
}
