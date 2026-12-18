// Orders search results. Products with complete data are ranked against each other. Products whose
// score is an estimate are kept apart, because an estimate from partial data often reads too high.

/** @param {'health'|'protein'} sort */
export function rankRows(rows, sort = 'health') {
  const pick = (r) => {
    if (sort === 'protein') return r.isProtein && r.protein ? { score: r.protein.score, estimated: Boolean(r.protein.estimated) } : { score: null, estimated: false };
    return { score: r.health.score, estimated: Boolean(r.health.estimated) };
  };
  const scored = rows.map((row) => ({ row, ...pick(row) }));
  const byScore = (a, b) => b.score - a.score;
  const rowsOf = (list) => list.map((x) => x.row);
  return {
    ranked: rowsOf(scored.filter((x) => x.score !== null && !x.estimated).sort(byScore)),
    estimated: rowsOf(scored.filter((x) => x.score !== null && x.estimated).sort(byScore)),
    unscored: rowsOf(scored.filter((x) => x.score === null)),
  };
}
