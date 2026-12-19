// Orders search results. Products with complete, believable data are ranked against each other.
// Products whose score is an estimate, or whose entry failed a data check, are kept apart: a score
// built on partial or wrong data often reads too high.

// The database holds the same product several times over: one entry per box size or pack. Entries
// from one brand with the same name, whose scores are within `within` points of each other, are
// shown as one line. A point or two of difference is how two volunteers typed the same label.
// Two entries whose names differ only in word order or in filler words ("Grape-Nuts Cereal" and
// "Grapenuts") are also one product, provided their ingredient lists share at least `alike` of
// their words. The name is what tells flavors and shapes apart, so only these words are ignored.
export const SAME_PRODUCT = { within: 2, alike: 0.6 };
const FILLER = new Set(['and', 'with', 'the', 'of', 'in', 'made', 'brand', 'flavor', 'flavored', 'flavour', 'flavoured', 'original', 'classic', 'regular', 'taste',
  'cereal', 'chip', 'crisp', 'cracker', 'cookie', 'soda', 'cola', 'drink', 'beverage', 'juice', 'bar', 'yogurt', 'yoghurt', 'cheese', 'tea', 'snack', 'candy', 'bread', '100']);
const IDLE = new Set(['organic', 'contains', 'less', 'than', 'and', 'the', 'each', 'following', 'one', 'more', 'for', 'added', 'with', 'from']);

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

const single = (word) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

/** The same, looser: word order, plurals and filler words are ignored. "" when nothing but filler is left. */
export function looseKey(product) {
  const brand = plain(product && product.brand);
  const whole = plain(product && product.name);
  if (!brand || !whole) return '';
  const own = new Set(brand.split(' ').filter((w) => w.length > 2));
  const words = whole.replace(SIZE_WORDS, ' ').split(' ').filter((w) => w && !own.has(w)).map(single).filter((w) => !FILLER.has(w));
  return words.length ? `${brand.replace(/ /g, '')}|${words.sort().join('')}` : '';
}

const ingredientWords = (product) => new Set(plain(product && product.ingredientsText).split(' ').filter((w) => w.length > 2 && !IDLE.has(w) && !/^\d/.test(w)));
/** The share of their words two ingredient lists have in common; 0 when either has none. */
function likeness(a, b) {
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const w of a) if (b.has(w)) both += 1;
  return both / (a.size + b.size - both);
}

/**
 * Folds repeats of one product into its first entry, which in a list from the database is the
 * most-scanned one. A folded row is a copy that carries `alike`, the number of entries folded into it.
 */
function foldRepeats(scored) {
  const close = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= SAME_PRODUCT.within);
  const kept = [];
  const groups = new Map();
  const add = (key, entry) => { if (key) groups.set(key, [...(groups.get(key) || []), entry]); };
  for (const x of scored) {
    const key = productKey(x.row.product);
    const loose = looseKey(x.row.product);
    const words = ingredientWords(x.row.product);
    const near = (k) => close(k.score, x.score) && close(k.row.health.score, x.row.health.score) && k.row.allergenSeverity === x.row.allergenSeverity;
    const twin = (key && (groups.get(key) || []).find(near))
      // A looser match on the name has to be borne out by the ingredient lists.
      || (loose && (groups.get(`~${loose}`) || []).find((k) => near(k) && likeness(k.words, words) >= SAME_PRODUCT.alike));
    if (twin) { twin.alike += 1; continue; }
    const entry = { ...x, alike: 0, words };
    kept.push(entry);
    add(key, entry);
    add(loose && `~${loose}`, entry);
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
