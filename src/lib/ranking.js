// Orders search results. Products with complete, believable data are ranked against each other.
// Products whose score is an estimate, or whose entry failed a data check, are kept apart: a score
// built on partial or wrong data often reads too high.

/** @param {'health'|'protein'} sort */
export function rankRows(rows, sort = 'health') {
  const pick = (r) => {
    if (sort === 'protein') return r.isProtein && r.protein ? { score: r.protein.score, estimated: Boolean(r.protein.estimated) } : { score: null, estimated: false };
    return { score: r.health.score, estimated: Boolean(r.health.estimated) };
  };
  const doubtful = (r) => Boolean(r.quality && r.quality.level === 'check');
  const scored = rows.map((row) => { const p = pick(row); return { row, score: p.score, estimated: p.estimated || doubtful(row) }; });
  const byScore = (a, b) => b.score - a.score;
  const rowsOf = (list) => list.map((x) => x.row);
  return {
    ranked: rowsOf(scored.filter((x) => x.score !== null && !x.estimated).sort(byScore)),
    estimated: rowsOf(scored.filter((x) => x.score !== null && x.estimated).sort(byScore)),
    unscored: rowsOf(scored.filter((x) => x.score === null)),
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
