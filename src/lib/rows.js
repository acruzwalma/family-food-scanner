// Shapes for drawing a score part: the same facts as its written details, ready for the screen.
//   head   - a heading for one side of a part, with its points
//   scale  - a number between a "low" and a "high" line (sugar, sodium, protein per serving...)
//   line   - a row with points but nothing to place on a scale ("no added sugar")
//   ledger - a sum: where the points start, what takes some off, and what is left
//   steps  - one of a few ordered levels (protein source tiers...)
//   item   - one flagged thing, such as an additive, with how serious it is
//   note   - a plain line of text, kept for what is particular to this product
//
// Rows say what was found. The rules themselves are explained once, on the "How the scores work"
// page, not on every product.

import { VERDICTS } from './rules.js';

export const note = (text) => ({ kind: 'note', text });

/** A heading inside a part, with the points that section earned. `basis` is said once here, not on every row. */
export const head = (text, points, max, basis = '') => ({ kind: 'head', text, points, max, basis });

/** How good a share of the points is, as a color and a word. Used for rows and for whole parts. */
export function grade(share) {
  if (share >= VERDICTS.row.good) return { tone: 'excellent', word: 'Good' };
  if (share >= VERDICTS.row.fair) return { tone: 'poor', word: 'Fair' };
  return { tone: 'bad', word: 'Poor' };
}

const plain = (v) => String(Number(v.toFixed(2)));

/**
 * @param {'less'|'more'} better which direction is good
 * @param {number} [points] what the row earned, and `worth`, what it could earn
 * @param {string} [amount] how to write the value, when "58.9 g" is not enough ("4 g per 100 kcal")
 * @param {string} [why] replaces the usual "between 5 and 22.5 g" when a special rule decided the points
 */
export function scale({ id, label, value, unit, basis, marks, better = 'less', headroom = 1.25, points = null, worth = null, amount = '', why = '' }) {
  const [first, second] = marks;
  const level = better === 'less'
    ? (value <= first ? 'low' : value >= second ? 'high' : 'medium')
    : (value >= second ? 'high' : value >= first ? 'medium' : 'low');
  const u = unit === '%' ? '%' : unit ? ` ${unit}` : '';
  const where = better === 'less'
    ? (value <= first ? `at or under the ${plain(first)}${u} line` : value >= second ? `at or above the ${plain(second)}${u} line` : `between ${plain(first)} and ${plain(second)}${u}`)
    : (value >= second ? `at or above the ${plain(second)}${u} line` : value < first ? `under ${plain(first)}${u}` : `full marks at ${plain(second)}${u}`);
  return { kind: 'scale', id, label, value, unit, basis, better, marks, max: second * headroom, level, points, worth, amount, where: why || where };
}

/** A row that earns points without a scale. `tone` defaults to how good its share of the points is. */
export function line({ id, label, text, points, worth, tone = '' }) {
  return { kind: 'line', id, label, text, points, worth, tone: tone || grade(worth ? points / worth : 1).tone };
}

/**
 * @param {{text: string, sub?: string, amount: string}[]} lines the starting points, then what takes some off
 * @param {{text: string, amount: string}} total
 */
export const ledger = ({ id, lines, total }) => ({ kind: 'ledger', id, lines, total });

/**
 * @param {string[]} labels one short label per step, best step first
 * @param {string[]} tones 'excellent' | 'good' | 'poor' | 'bad' per step
 */
export function steps({ id, label, value, word, labels, tones, active }) {
  return { kind: 'steps', id, label, value, word, labels, tones, active };
}

/** @param {'excellent'|'good'|'poor'|'bad'} tone */
export const item = ({ tone, text, tag = '', points = '' }) => ({ kind: 'item', tone, text, tag, points });

/** The tone for a step from the share of points it earns. */
export function toneFor(points, max) {
  const share = max ? points / max : 0;
  if (share >= 0.9) return 'excellent';
  if (share >= 0.7) return 'good';
  if (share >= 0.4) return 'poor';
  return 'bad';
}

/**
 * Whole numbers for a list of exact amounts that add up to the rounded total, so the rows on
 * screen sum to the figure above them. The amounts closest to the next whole number are rounded up first.
 */
export function wholeNumbers(amounts, total = Math.round(amounts.reduce((a, b) => a + b, 0))) {
  const floors = amounts.map((a) => Math.floor(a));
  let left = total - floors.reduce((a, b) => a + b, 0);
  const order = amounts.map((a, i) => [a - Math.floor(a), i]).sort((x, y) => y[0] - x[0]);
  for (const [, i] of order) { if (left <= 0) break; floors[i] += 1; left -= 1; }
  return floors;
}
