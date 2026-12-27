import { useEffect, useMemo, useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { searchProducts, searchCategory, searchCategoryAt, searchCategoryWithout, searchFirstCategory } from '../lib/off.js';
import { CATEGORIES, STORES, CATEGORY_GROUPS, CATEGORY_POOL, CATEGORY_FETCH, ALLERGY_FILL, SIMILAR, belongsIn } from '../lib/categories.js';
import { analyze } from '../lib/analyze.js';
import { rankRows, splitByAllergy } from '../lib/ranking.js';
import { ALLERGENS } from '../lib/rules.js';
import { findByCode } from '../lib/barcode.js';
import { ScoreChip, Thumb, Spinner, Help } from '../ui.jsx';

// The last search stays on screen when you come back from a result.
// A request is words that were typed, a category that was picked, or (from "See healthier options"
// on a product with none of the app's categories) the database's own category names for that product.
const NOTHING = { kind: 'none', value: '' };
const FRESH = { request: NOTHING, products: null, fill: null, tag: '' };
// `fill` remembers a top-up made for an allergy: which list and settings it was for, and how many it added.
// `tag` is the database category the list came from.
let last = FRESH;
// A category can be narrowed to one store, which makes it a different list.
const same = (a, b) => a.kind === b.kind && a.value === b.value && (a.store || '') === (b.store || '');
// The Search tab, tapped while already on Search, goes back to the categories. The remembered
// search is dropped here as well, in case the screen is not on show at that moment.
const HOME = 'tab-again:/search';
if (typeof window !== 'undefined') window.addEventListener(HOME, () => { last = FRESH; });
/** The request an address asks for, as in #/search?cat=cereal. */
function fromAddress(query, cat, like) {
  if (CATEGORIES.some((c) => c.id === cat)) return { kind: 'category', value: cat };
  const tags = like.split(',').filter((t) => /^[a-z0-9-]+$/.test(t)).slice(0, SIMILAR.tries);
  if (tags.length) return { kind: 'tags', value: tags.join(',') };
  return query ? { kind: 'text', value: query } : null;
}
// Once another list is chosen on the screen, the address goes back to plain Search, so that
// coming back from a product returns to the list last shown and not to the one in the address.
const plainAddress = () => { if (window.location.hash.startsWith('#/search?')) window.history.replaceState(null, '', '#/search'); };
/** "extruded-cereals" as a heading: "Extruded cereals". */
const readable = (tag) => tag.charAt(0).toUpperCase() + tag.slice(1).replace(/-/g, ' ');
/** "gluten", "gluten or peanut", "gluten, peanut or milk". */
const listOf = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

/**
 * One product in a list. In a list ranked by protein rating, the protein rating is the main
 * number and the health score sits beside it; opening the product then leads with protein too.
 */
function Row({ r, rank, lead }) {
  const p = r.product;
  const { pictures } = useStore();
  const band = r.health.band;
  const proteinFirst = lead === 'protein' && r.isProtein && r.protein.score !== null;
  const estimated = proteinFirst ? r.protein.estimated : r.health.estimated && r.health.score !== null;
  return (
    <button class="list-item" onClick={() => go(`/product/${p.code}${proteinFirst ? '?lead=protein' : ''}`)}>
      {rank ? <span class="rank">{rank}</span> : <span class="rank" aria-hidden="true">·</span>}
      <Thumb src={findByCode(pictures, p.code) || p.image} />
      <span class="grow">
        <span class="product-name" style={{ display: 'block' }}>{p.name}</span>
        <span class="muted small" style={{ display: 'block' }}>{p.brand}</span>
        <span class="row" style={{ gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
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
          {r.alike > 0 && <span class="chip">+{r.alike} more of the same</span>}
        </span>
      </span>
    </button>
  );
}

export function Search({ query = '', cat = '', like = '' }) {
  const { settings, proteinOverride, custom } = useStore();
  const start = fromAddress(query, cat, like) || last.request;
  const [text, setText] = useState(start.kind === 'text' ? start.value : '');
  const [request, setRequest] = useState(start);
  // Start on the right screen straight away, so the category tiles never flash before a search loads.
  const cached = start.kind !== 'none' && same(start, last.request) && last.products;
  const [state, setState] = useState({ status: start.kind === 'none' ? 'idle' : cached ? 'ready' : 'loading', products: cached || [], error: '', tag: cached ? last.tag : '' });
  // With an allergy switched on, products that carry a warning for it are left out of the ranking unless asked for.
  const [hideAllergens, setHideAllergens] = useState(true);
  const [sortBy, setSortBy] = useState(null); // null = automatic
  const [attempt, setAttempt] = useState(0);
  const category = request.kind === 'category' ? CATEGORIES.find((c) => c.id === request.value) : null;
  const shop = category && request.store ? STORES.find((s) => s.id === request.store) || null : null;

  useEffect(() => {
    if (request.kind === 'none') {
      setState({ status: 'idle', products: [], error: '', tag: '' });
      return undefined;
    }
    if (same(request, last.request) && last.products) {
      setState({ status: 'ready', products: last.products, error: '', tag: last.tag });
      return undefined;
    }
    const controller = new AbortController();
    setState({ status: 'loading', products: [], error: '', tag: '' });
    let run;
    // A category fetches extra products, drops the ones filed there by mistake, and keeps the top of what is left.
    // One store's list is not the category's own list, so it carries no category tag: nothing is topped up from the wider category.
    if (category && shop) run = searchCategoryAt(category.tag, shop, CATEGORY_FETCH, controller.signal).then((found) => ({ tag: '', products: found.filter((p) => belongsIn(category, p)).slice(0, CATEGORY_POOL) }));
    else if (category) run = searchCategory(category.tag, CATEGORY_FETCH, controller.signal).then((found) => ({ tag: category.tag, products: found.filter((p) => belongsIn(category, p)).slice(0, CATEGORY_POOL) }));
    else if (request.kind === 'tags') run = searchFirstCategory(request.value.split(','), SIMILAR.enough, CATEGORY_POOL, controller.signal);
    else run = searchProducts(request.value, controller.signal).then((products) => ({ tag: '', products }));
    run
      .then(({ tag, products }) => {
        // The database holds nothing under the product's categories: its name is searched instead.
        if (request.kind === 'tags' && !products.length && query) {
          setText(query);
          setRequest({ kind: 'text', value: query });
          return;
        }
        last = { request, products, fill: null, tag };
        setState({ status: 'ready', products, error: '', tag });
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setState({ status: 'error', products: [], error: navigator.onLine ? e.message : 'You appear to be offline.', tag: '' });
      });
    return () => controller.abort();
  }, [request, attempt]);

  const rows = useMemo(
    // A product the person has corrected from its label is shown as corrected.
    () => state.products.map((p) => analyze(findByCode(custom, p.code) || p, settings, proteinOverride[p.code])),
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
  // The database category behind the list on show; a typed search has none.
  const listTag = state.status === 'ready' ? state.tag : '';
  const fillKey = listTag && allergyKey ? `${listTag}|${allergyKey}` : '';
  const [fill, setFill] = useState(last.fill);
  useEffect(() => {
    if (state.status !== 'ready' || !fillKey || !hideAllergens) return undefined;
    if (fill && fill.key === fillKey) return undefined;
    if (split.kept.length >= ALLERGY_FILL.below) { setFill({ key: fillKey, status: 'done', added: 0 }); return undefined; }
    const controller = new AbortController();
    const ids = Object.keys(ALLERGENS).filter((id) => settings.allergies[id] && settings.allergies[id] !== 'off');
    const strict = ids.some((id) => settings.allergies[id] === 'strict');
    setFill({ key: fillKey, status: 'loading', added: 0 });
    searchCategoryWithout(listTag, ids.flatMap((id) => ALLERGENS[id].searchTags || []), strict, ALLERGY_FILL.fetch, controller.signal)
      .then((found) => {
        const have = new Set(state.products.map((p) => p.code));
        // The database only knows what was declared, so each one is checked here too before it joins the list.
        const fresh = found
          .filter((p) => !have.has(p.code) && (!category || belongsIn(category, p)))
          // Stricter than the list itself: an entry with no ingredient list cannot be checked, so it is not brought in.
          .filter((p) => analyze(findByCode(custom, p.code) || p, settings, proteinOverride[p.code]).allergens.every((a) => a.status === 'none'))
          .slice(0, ALLERGY_FILL.add);
        const done = { key: fillKey, status: 'done', added: fresh.length };
        const products = [...state.products, ...fresh];
        last = { request, products, fill: done, tag: listTag };
        setFill(done);
        if (fresh.length) setState({ status: 'ready', products, error: '', tag: listTag });
      })
      .catch((e) => { if (e.name !== 'AbortError') setFill({ key: fillKey, status: 'failed', added: 0 }); });
    return () => controller.abort();
  }, [state.status, fillKey, hideAllergens, split.kept.length]);
  const filled = fill && fill.key === fillKey ? fill : null;
  const added = filled ? filled.added : 0;
  const groups = useMemo(() => rankRows(split.kept, sort), [split, sort]);
  // Those left out, best first, so they can still be looked through.
  const leftOut = useMemo(() => { const g = rankRows(split.leftOut, sort); return [...g.ranked, ...g.estimated, ...g.unscored]; }, [split, sort]);
  const shownCount = groups.ranked.length + groups.estimated.length + groups.unscored.length;

  const begin = (next) => {
    plainAddress();
    setSortBy(null);
    setHideAllergens(true);
    setRequest(next);
  };
  // The same category at one store, or at all of them. The sorting and allergy choices stay as they are.
  const atStore = (id) => {
    plainAddress();
    setRequest(id ? { kind: 'category', value: request.value, store: id } : { kind: 'category', value: request.value });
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
    last = FRESH;
    setText('');
    begin(NOTHING);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    window.addEventListener(HOME, clear);
    return () => window.removeEventListener(HOME, clear);
  }, []);

  let heading = `"${request.value}"`;
  if (category) heading = category.label;
  else if (request.kind === 'tags') heading = state.tag ? readable(state.tag) : 'Similar products';

  return (
    <div class="screen">
      {request.kind === 'none' && (
        <button class="btn primary block scan-big" onClick={() => go('/scan')}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12" /></svg>
          Scan a barcode
        </button>
      )}
      <div class="helped">
        <h1>Search</h1>
        <Help label="How search works">
          <p>Type a food to rank brands by score, or pick a category.</p>
          <p>A category shows its {CATEGORY_POOL} most-scanned US products, ranked best first. Results come from the Open Food Facts database, which covers packaged foods, so fresh produce will not appear.</p>
        </Help>
      </div>
      <form class="row" onSubmit={submit} style={{ margin: '8px 0 12px' }}>
        <input type="search" placeholder="Peanut butter, granola…" value={text}
          onInput={(e) => setText(e.currentTarget.value)} enterkeyhint="search" aria-label="Food to search for" />
        <button class="btn primary">Search</button>
      </form>

      {request.kind !== 'none' && (
        <div style={{ margin: '16px 0 10px' }}>
          <button class="btn back-home" onClick={clear}><span aria-hidden="true">‹</span> All categories</button>
          <h2 style={{ margin: '12px 0 0' }}>{heading}</h2>
        </div>
      )}

      {category && (
        <div class="store-row" role="group" aria-label="Narrow the list to one store">
          <button class="toggle-chip" aria-pressed={String(!shop)} onClick={() => atStore('')}>All stores</button>
          {STORES.map((s) => (
            <button class="toggle-chip" aria-pressed={String(shop === s)} onClick={() => atStore(s.id)}>{s.label}</button>
          ))}
        </div>
      )}

      {state.status === 'ready' && rows.length > 0 && (hasAllergies || proteinCount > 0) && (
        <div class="toolbar">
          {hasAllergies && (
            <button class="toggle-chip" aria-pressed={String(hideAllergens)} onClick={() => setHideAllergens(!hideAllergens)}>Leave out my allergens</button>
          )}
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
        </div>
      )}
      {state.status === 'loading' && <Spinner label="Searching and scoring…" />}
      {state.status === 'error' && <div class="card"><p class="error">{state.error}</p><button class="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
      {state.status === 'ready' && rows.length === 0 && (
        <div class="card">
          <p>No products found for {request.kind === 'text' ? heading : heading.toLowerCase()}{shop ? ` at ${shop.label}` : ''}.</p>
          <p class="muted small">{request.kind === 'text' ? 'Try a simpler word, or scan the barcode instead.' : shop ? 'The food database lists none there. Try another store, or All stores.' : 'Type the kind of food in the box above, or pick a category.'}</p>
        </div>
      )}
      {state.status === 'ready' && filled && filled.status === 'loading' && <p class="muted small" role="status">Looking further down the list for products without {listOf(myAllergens)}…</p>}
      {state.status === 'ready' && rows.length > 0 && shownCount === 0 && (
        <div class="card"><p class="muted" style={{ margin: 0 }}>Every product here carries a warning for {listOf(myAllergens)}. They are listed below.</p></div>
      )}

      {state.status === 'ready' && shownCount > 0 && (
        <div>
          {leftOut.length > 0 && (
            <p class="card allergy-note" role="status">
              <b>{leftOut.length} left out for {listOf(myAllergens)}.</b> The rest carry no warning in the data, which is not a promise that they are free of it. Always read the label.
            </p>
          )}
          <div class="helped list-count">
            <span class="muted small">{groups.ranked.length > 0 ? `${groups.ranked.length} ranked, best first${sort === 'protein' ? ' by protein rating' : ''}` : 'None could be ranked'}</span>
            <Help label="About this list">
            {listTag
              ? `The ${rows.length - added} most-scanned US products in this category${added ? `, and ${added} more from further down the list that carry no warning for ${listOf(myAllergens)}` : ''}.`
              : shop
                ? `The ${rows.length === 1 ? 'one product' : `${rows.length} most-scanned products`} in this category that the food database lists for ${shop.label}: its own brand, and others recorded as sold there. The database does not know everything a store sells.`
                : `${rows.length} product${rows.length === 1 ? '' : 's'}.`}
            {' '}{groups.ranked.length > 0
              ? `${groups.ranked.length} with complete data, ranked best first${sort === 'protein' ? ' by protein rating' : ''}.`
              : 'None has complete data, so none is ranked.'}
            {groups.folded > 0 && ` ${groups.folded === 1 ? 'One repeat of the same product is' : `${groups.folded} repeats of the same product are`} folded into ${groups.folded === 1 ? 'its' : 'their'} first entry.`}
            </Help>
          </div>
          {groups.ranked.length > 0 && <div class="card flush">{groups.ranked.map((r, i) => <Row r={r} rank={i + 1} lead={sort} />)}</div>}
          {/* Kept folded away under the ranking, and opened when there is no ranking to show. */}
          {groups.estimated.length > 0 && (
            <details class="left-out tucked" open={groups.ranked.length === 0}>
              <summary>Incomplete or doubtful data ({groups.estimated.length})</summary>
              <p class="muted small">These scores rest on partial data or on an entry that looks wrong, so they are not ranked against the list above. Highest first.</p>
              <div class="card flush">{groups.estimated.map((r) => <Row r={r} lead={sort} />)}</div>
            </details>
          )}
          {groups.unscored.length > 0 && (
            <details class="left-out tucked" open={groups.ranked.length === 0 && groups.estimated.length === 0}>
              <summary>{sort === 'protein' ? 'No protein rating' : 'No score'} ({groups.unscored.length})</summary>
              <div class="card flush">{groups.unscored.map((r) => <Row r={r} lead={sort} />)}</div>
            </details>
          )}
        </div>
      )}
      {state.status === 'ready' && leftOut.length > 0 && (
        <details class="left-out allergy">
          <summary>Left out for your allergies ({leftOut.length})</summary>
          <p class="muted small">These contain {listOf(myAllergens)}, or your settings treat them as a warning. Highest score first.</p>
          <div class="card flush">{leftOut.map((r) => <Row r={r} lead={sort} />)}</div>
        </details>
      )}
    </div>
  );
}
