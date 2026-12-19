import { useEffect, useMemo, useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { searchProducts, searchCategory, searchCategoryWithout } from '../lib/off.js';
import { CATEGORIES, CATEGORY_GROUPS, CATEGORY_POOL, CATEGORY_FETCH, ALLERGY_FILL, belongsIn } from '../lib/categories.js';
import { analyze } from '../lib/analyze.js';
import { rankRows, splitByAllergy } from '../lib/ranking.js';
import { ALLERGENS } from '../lib/rules.js';
import { ScoreChip, Thumb, Spinner } from '../ui.jsx';

// The last search stays on screen when you come back from a result.
// A request is either words that were typed or a category that was picked.
const NOTHING = { kind: 'none', value: '' };
// `fill` remembers a top-up made for an allergy: which list and settings it was for, and how many it added.
let last = { request: NOTHING, products: null, fill: null };
const same = (a, b) => a.kind === b.kind && a.value === b.value;
// The Search tab, tapped while already on Search, goes back to the categories. The remembered
// search is dropped here as well, in case the screen is not on show at that moment.
const HOME = 'tab-again:/search';
if (typeof window !== 'undefined') window.addEventListener(HOME, () => { last = { request: NOTHING, products: null, fill: null }; });
/** "gluten", "gluten or peanut", "gluten, peanut or milk". */
const listOf = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

/**
 * One product in a list. In a list ranked by protein rating, the protein rating is the main
 * number and the health score sits beside it; opening the product then leads with protein too.
 */
function Row({ r, rank, lead }) {
  const p = r.product;
  const band = r.health.band;
  const proteinFirst = lead === 'protein' && r.isProtein && r.protein.score !== null;
  const estimated = proteinFirst ? r.protein.estimated : r.health.estimated && r.health.score !== null;
  return (
    <button class="list-item" onClick={() => go(`/product/${p.code}${proteinFirst ? '?lead=protein' : ''}`)}>
      {rank ? <span class="rank">{rank}</span> : <span class="rank" aria-hidden="true">·</span>}
      <Thumb src={p.image} />
      <span class="grow">
        <span class="product-name" style={{ display: 'block' }}>{p.name}</span>
        <span class="muted small" style={{ display: 'block' }}>{p.brand}</span>
        <span class="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
          {proteinFirst ? (
            <>
              <span class="chip score protein">Protein {r.protein.score}</span>
              <span class="chip health-mini"><i class={`band-${band ? band.id : 'none'}`} />{r.health.score === null ? 'No health score' : `Health ${r.health.score}`}</span>
            </>
          ) : (
            <>
              <ScoreChip score={r.health.score} band={band} />
              {band && <span class="small" style={{ fontWeight: 700 }}>{band.label}</span>}
              {r.isProtein && r.protein.score !== null && <span class="chip">Protein {r.protein.score}</span>}
            </>
          )}
          {estimated && <span class="chip">Estimated</span>}
          {r.gut && r.gut.level !== 'unknown' && <span class={`chip gut-${r.gut.level}`}>Gut: {r.gut.label}</span>}
          {r.allergenSeverity === 'danger' && <span class="chip danger">⚠ Allergen</span>}
          {r.allergenSeverity === 'warn' && <span class="chip warn">⚠ Check label</span>}
          {r.quality.level === 'check' && <span class="chip">Data in doubt</span>}
          {p.corrects && <span class="chip">Your correction</span>}
        </span>
      </span>
    </button>
  );
}

export function Search({ query: fromLink }) {
  const { settings, proteinOverride, custom } = useStore();
  const start = fromLink ? { kind: 'text', value: fromLink } : last.request;
  const [text, setText] = useState(start.kind === 'text' ? start.value : '');
  const [request, setRequest] = useState(start);
  // Start on the right screen straight away, so the category tiles never flash before a search loads.
  const cached = start.kind !== 'none' && same(start, last.request) && last.products;
  const [state, setState] = useState({ status: start.kind === 'none' ? 'idle' : cached ? 'ready' : 'loading', products: cached || [], error: '' });
  // With an allergy switched on, products that carry a warning for it are left out of the ranking unless asked for.
  const [hideAllergens, setHideAllergens] = useState(true);
  const [completeOnly, setCompleteOnly] = useState(false);
  const [sortBy, setSortBy] = useState(null); // null = automatic
  const [attempt, setAttempt] = useState(0);
  const category = request.kind === 'category' ? CATEGORIES.find((c) => c.id === request.value) : null;

  useEffect(() => {
    if (request.kind === 'none') {
      setState({ status: 'idle', products: [], error: '' });
      return undefined;
    }
    if (same(request, last.request) && last.products) {
      setState({ status: 'ready', products: last.products, error: '' });
      return undefined;
    }
    const controller = new AbortController();
    setState({ status: 'loading', products: [], error: '' });
    // A category fetches extra products, drops the ones filed there by mistake, and keeps the top of what is left.
    const run = category
      ? searchCategory(category.tag, CATEGORY_FETCH, controller.signal).then((found) => found.filter((p) => belongsIn(category, p)).slice(0, CATEGORY_POOL))
      : searchProducts(request.value, controller.signal);
    run
      .then((products) => {
        last = { request, products, fill: null };
        setState({ status: 'ready', products, error: '' });
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setState({ status: 'error', products: [], error: navigator.onLine ? e.message : 'You appear to be offline.' });
      });
    return () => controller.abort();
  }, [request, attempt]);

  const rows = useMemo(
    // A product the person has corrected from its label is shown as corrected.
    () => state.products.map((p) => analyze(custom[p.code] || p, settings, proteinOverride[p.code])),
    [state.products, settings, proteinOverride, custom],
  );
  const proteinCount = rows.filter((r) => r.isProtein && r.protein.score !== null).length;
  const myAllergens = Object.keys(ALLERGENS).filter((id) => settings.allergies[id] && settings.allergies[id] !== 'off').map((id) => ALLERGENS[id].label.toLowerCase());
  const hasAllergies = myAllergens.length > 0;
  const autoSort = proteinCount > 0 && proteinCount >= rows.length / 2 ? 'protein' : 'health';
  const sort = sortBy || autoSort;

  const split = useMemo(() => (hasAllergies && hideAllergens ? splitByAllergy(rows) : { kept: rows, leftOut: [] }), [rows, hasAllergies, hideAllergens]);

  // A category where nearly everything carries the allergen (bread and gluten) would rank almost
  // nothing. So the database is asked once for more of the category without it.
  const allergyKey = Object.keys(ALLERGENS).filter((id) => settings.allergies[id] && settings.allergies[id] !== 'off').map((id) => `${id}:${settings.allergies[id]}`).join(',');
  const fillKey = category && allergyKey ? `${category.id}|${allergyKey}` : '';
  const [fill, setFill] = useState(last.fill);
  useEffect(() => {
    if (state.status !== 'ready' || !fillKey || !hideAllergens) return undefined;
    if (fill && fill.key === fillKey) return undefined;
    if (split.kept.length >= ALLERGY_FILL.below) { setFill({ key: fillKey, status: 'done', added: 0 }); return undefined; }
    const controller = new AbortController();
    const ids = Object.keys(ALLERGENS).filter((id) => settings.allergies[id] && settings.allergies[id] !== 'off');
    const strict = ids.some((id) => settings.allergies[id] === 'strict');
    setFill({ key: fillKey, status: 'loading', added: 0 });
    searchCategoryWithout(category.tag, ids.flatMap((id) => ALLERGENS[id].searchTags || []), strict, ALLERGY_FILL.fetch, controller.signal)
      .then((found) => {
        const have = new Set(state.products.map((p) => p.code));
        // The database only knows what was declared, so each one is checked here too before it joins the list.
        const fresh = found
          .filter((p) => !have.has(p.code) && belongsIn(category, p))
          // Stricter than the list itself: an entry with no ingredient list cannot be checked, so it is not brought in.
          .filter((p) => analyze(custom[p.code] || p, settings, proteinOverride[p.code]).allergens.every((a) => a.status === 'none'))
          .slice(0, ALLERGY_FILL.add);
        const done = { key: fillKey, status: 'done', added: fresh.length };
        const products = [...state.products, ...fresh];
        last = { request, products, fill: done };
        setFill(done);
        if (fresh.length) setState({ status: 'ready', products, error: '' });
      })
      .catch((e) => { if (e.name !== 'AbortError') setFill({ key: fillKey, status: 'failed', added: 0 }); });
    return () => controller.abort();
  }, [state.status, fillKey, hideAllergens, split.kept.length]);
  const filled = fill && fill.key === fillKey ? fill : null;
  const added = filled ? filled.added : 0;
  const groups = useMemo(() => rankRows(split.kept, sort), [split, sort]);
  // Those left out, best first, so they can still be looked through.
  const leftOut = useMemo(() => { const g = rankRows(split.leftOut, sort); return [...g.ranked, ...g.estimated, ...g.unscored]; }, [split, sort]);
  const shownCount = groups.ranked.length + (completeOnly ? 0 : groups.estimated.length + groups.unscored.length);

  const begin = (next) => {
    setSortBy(null);
    setHideAllergens(true);
    setCompleteOnly(false);
    setRequest(next);
  };
  const submit = (e) => {
    e.preventDefault();
    const q = text.trim();
    if (q) begin({ kind: 'text', value: q });
  };
  const pick = (c) => {
    setText('');
    begin({ kind: 'category', value: c.id });
    window.scrollTo(0, 0);
  };
  const clear = () => {
    last = { request: NOTHING, products: null, fill: null };
    setText('');
    begin(NOTHING);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    window.addEventListener(HOME, clear);
    return () => window.removeEventListener(HOME, clear);
  }, []);

  return (
    <div class="screen">
      <h1>Search</h1>
      <p class="muted">Type a food to rank brands by score, or pick a category.</p>
      <form class="row" onSubmit={submit} style={{ marginBottom: 12 }}>
        <input type="search" placeholder="peanut butter, granola, protein powder…" value={text}
          onInput={(e) => setText(e.currentTarget.value)} enterkeyhint="search" aria-label="Food to search for" />
        <button class="btn primary">Search</button>
      </form>

      {request.kind !== 'none' && (
        <div style={{ margin: '16px 0 10px' }}>
          <button class="btn back-home" onClick={clear}><span aria-hidden="true">‹</span> All categories</button>
          <h2 style={{ margin: '12px 0 0' }}>{category ? category.label : `"${request.value}"`}</h2>
        </div>
      )}

      {state.status === 'ready' && rows.length > 0 && (
        <div class="toolbar">
          {hasAllergies && (
            <button class="toggle-chip" aria-pressed={String(hideAllergens)} onClick={() => setHideAllergens(!hideAllergens)}>Leave out my allergens</button>
          )}
          <button class="toggle-chip" aria-pressed={String(completeOnly)} onClick={() => setCompleteOnly(!completeOnly)}>Complete data only</button>
          {proteinCount > 0 && (
            <button class="toggle-chip" aria-pressed={String(sort === 'protein')} onClick={() => setSortBy(sort === 'protein' ? 'health' : 'protein')}>Rank by protein rating</button>
          )}
        </div>
      )}

      {state.status === 'idle' && (
        <div>
          {CATEGORY_GROUPS.map((g) => (
            <section>
              <h2 style={{ margin: '14px 0 8px' }}>{g.label}</h2>
              <div class="cat-grid">
                {CATEGORIES.filter((c) => c.group === g.id).map((c) => (
                  <button class="cat-tile" onClick={() => pick(c)}>{c.label}</button>
                ))}
              </div>
            </section>
          ))}
          <p class="muted small" style={{ marginTop: 14 }}>
            A category shows its {CATEGORY_POOL} most-scanned US products, ranked best first. Results come from the Open Food Facts
            database, which covers packaged foods, so fresh produce will not appear.
          </p>
        </div>
      )}
      {state.status === 'loading' && <Spinner label="Searching and scoring…" />}
      {state.status === 'error' && <div class="card"><p class="error">{state.error}</p><button class="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
      {state.status === 'ready' && rows.length === 0 && (
        <div class="card"><p>No products found for {category ? category.label.toLowerCase() : `"${request.value}"`}.</p><p class="muted small">Try a simpler word, or scan the barcode instead.</p></div>
      )}
      {state.status === 'ready' && filled && filled.status === 'loading' && <p class="muted small" role="status">Looking further down the list for products without {listOf(myAllergens)}…</p>}
      {state.status === 'ready' && rows.length > 0 && shownCount === 0 && (
        <div class="card"><p class="muted" style={{ margin: 0 }}>{leftOut.length === rows.length ? `Every product here carries a warning for ${listOf(myAllergens)}. They are listed below.` : 'Every result is hidden by your filters.'}</p></div>
      )}

      {state.status === 'ready' && shownCount > 0 && (
        <div>
          {leftOut.length > 0 && (
            <p class="card allergy-note" role="status">
              <b>{leftOut.length} left out for {listOf(myAllergens)}.</b> The rest carry no warning in the data, which is not a promise that they are free of it. Always read the label.
            </p>
          )}
          <p class="muted small">
            {category
              ? `The ${rows.length - added} most-scanned US products in this category${added ? `, and ${added} more from further down the list that carry no warning for ${listOf(myAllergens)}` : ''}.`
              : `${rows.length} product${rows.length === 1 ? '' : 's'}.`}
            {' '}{groups.ranked.length > 0
              ? `${groups.ranked.length} with complete data, ranked best first${sort === 'protein' ? ' by protein rating' : ''}.`
              : 'None has complete data, so none is ranked.'}
          </p>
          {groups.ranked.length > 0 && <div class="card flush">{groups.ranked.map((r, i) => <Row r={r} rank={i + 1} lead={sort} />)}</div>}
          {!completeOnly && groups.estimated.length > 0 && (
            <section>
              <h2 style={{ margin: '16px 0 4px' }}>Incomplete or doubtful data ({groups.estimated.length})</h2>
              <p class="muted small">These scores rest on partial data or on an entry that looks wrong, so they are not ranked against the list above. Highest first.</p>
              <div class="card flush">{groups.estimated.map((r) => <Row r={r} lead={sort} />)}</div>
            </section>
          )}
          {!completeOnly && groups.unscored.length > 0 && (
            <section>
              <h2 style={{ margin: '16px 0 4px' }}>{sort === 'protein' ? 'No protein rating' : 'No score'} ({groups.unscored.length})</h2>
              <div class="card flush">{groups.unscored.map((r) => <Row r={r} lead={sort} />)}</div>
            </section>
          )}
        </div>
      )}
      {state.status === 'ready' && leftOut.length > 0 && (
        <details class="left-out">
          <summary>Left out for your allergies ({leftOut.length})</summary>
          <p class="muted small">These contain {listOf(myAllergens)}, or your settings treat them as a warning. Highest score first.</p>
          <div class="card flush">{leftOut.map((r) => <Row r={r} lead={sort} />)}</div>
        </details>
      )}
    </div>
  );
}
