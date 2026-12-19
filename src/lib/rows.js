// Shapes for drawing a score part: the same facts as its written details, ready for the screen.
//   note  - a plain line of text
//   head  - a heading for a section of a part, with its points
//   scale - a number between a "low" and a "high" line (sugar, sodium, protein per serving...)
//   steps - one of a few ordered levels (processing group, ingredient count...)
//   item  - one flagged thing, such as an additive, with how serious it is

export const note = (text) => ({ kind: 'note', text });

/** A heading inside a part, with the points that section earned. */
export const head = (text, points, max) => ({ kind: 'head', text, points, max });

/** @param {'less'|'more'} better which direction is good */
export function scale({ id, label, value, unit, basis, marks, better = 'less', headroom = 1.25 }) {
  const [first, second] = marks;
  const level = better === 'less'
    ? (value <= first ? 'low' : value >= second ? 'high' : 'medium')
    : (value >= second ? 'high' : value >= first ? 'medium' : 'low');
  return { kind: 'scale', id, label, value, unit, basis, better, marks, max: second * headroom, level };
}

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
