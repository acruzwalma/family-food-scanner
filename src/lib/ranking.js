// Orders search results. Products with complete, believable data are ranked against each other.
// Products whose score is an estimate, or whose entry failed a data check, are kept apart: a score
// built on partial or wrong data often reads too high.

// The database holds the same product several times over: one entry per box size or pack. Entries
// from one brand with the same name, whose scores are within `within` points of each other, are
// shown as one line. A point or two of difference is how two volunteers typed the same label.
export const SAME_PRODUCT = { within: 2 };

const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
// Words that say how much is in the box, not what is in it.
const SIZE_WORDS = /\b(family|giant|mega|large|king|party|value|snack|fun|share|sharing|travel|club|bonus|twin)( size| sized| pack)\b|\bsingle serve\b|\b\d+(\.\d+)? ?(oz|fl oz|g|kg|lb|lbs|ml|l|ct|count|pk|pack)\b|\bpack of \d+\b/g;

/** What two entries for one product have in common: the brand and the name, less the brand's own words and the pack size. */
export function productKey(product) {
  const brand = plain(product && product.brand);
  const whole = plain(product && product.name);
  if (!brand || !whole) return '';
  let name = whole.replace(SIZE_WORDS, ' ');
  for (const word of brand.split(' ')) if (word.length > 2) name = name.replace(new RegExp(`\\b${word}\\b`, 'g'), ' ');
  return `${brand.replace(/ /g, '')}|${name.replace(/ /g, '') || whole.replace(/ /g, '')}`;
}

/**
 * Folds repeats of one product into its first entry, which in a list from the database is the
 * most-scanned one. A folded row is a copy that carries `alike`, the number of entries folded into it.
 */
function foldRepeats(scored) {
  const close = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= SAME_PRODUCT.within);
  const kept = [];
  const groups = new Map();
  for (const x of scored) {
    const key = productKey(x.row.product);
    const twin = key && (groups.get(key) || []).find((k) => close(k.score, x.score)
      && close(k.row.health.score, x.row.health.score) && k.row.allergenSeverity === x.row.allergenSeverity);
    if (twin) { twin.alike += 1; continue; }
    const entry = { ...x, alike: 0 };
    kept.push(entry);
    if (key) groups.set(key, [...(groups.get(key) || []), entry]);
  }
  return kept.map((k) => (k.alike ? { ...k, row: { ...k.row, alike: k.alike } } : k));
}

/** @param {'health'|'protein'} sort */
export function rankRows(rows, sort = 'health') {
  const pick = (r) => {
    if (sort === 'protein') return r.isProtein && r.protein ? { score: r.protein.score, estimated: Boolean(r.protein.estimated) } : { score: null, estimated: false };
    return { score: r.health.score, estimated: Boolean(r.health.estimated) };
  };
  const doubtful = (r) => Boolean(r.quality && r.quality.level === 'check');
  const scored = rows.map((row) => { const p = pick(row); return { row, score: p.score, estimated: p.estimated || doubtful(row) }; });
  const byScore = (a, b) => b.score - a.score;
  // Each group is folded on its own, so a sound entry never swallows a doubtful one.
  const rowsOf = (list) => list.map((x) => x.row);
  const ranked = foldRepeats(scored.filter((x) => x.score !== null && !x.estimated)).sort(byScore);
  const estimated = foldRepeats(scored.filter((x) => x.score !== null && x.estimated)).sort(byScore);
  const unscored = foldRepeats(scored.filter((x) => x.score === null));
  return {
    ranked: rowsOf(ranked),
    estimated: rowsOf(estimated),
    unscored: rowsOf(unscored),
    // How many entries were folded into another line.
    folded: [...ranked, ...estimated, ...unscored].reduce((n, x) => n + x.alike, 0),
  };
}

/**
 * Splits a list by the person's allergies. A product that contains one of their allergens, or
 * that their settings say to treat as a warning (traces or no data, in strict mode), is left out
 * of the ranking. What is kept is not thereby safe: it only carries no warning in the data.
 */
export function splitByAllergy(rows) {
  const leftOut = (r) => r.allergenSeverity === 'danger' || r.allergenSeverity === 'warn';
  return { kept: rows.filter((r) => !leftOut(r)), leftOut: rows.filter(leftOut) };
}
