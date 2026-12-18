import { useEffect, useMemo, useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { searchProducts } from '../lib/off.js';
import { analyze } from '../lib/analyze.js';
import { ScoreChip, Thumb, Spinner } from '../ui.jsx';

// The last search stays on screen when you come back from a result.
let last = { query: '', products: null };

export function Search({ query: fromLink }) {
  const { settings, proteinOverride } = useStore();
  const [text, setText] = useState(fromLink || last.query);
  const [query, setQuery] = useState(fromLink || last.query);
  const [state, setState] = useState({ status: last.products && !fromLink ? 'ready' : 'idle', products: last.products || [], error: '' });
  const [hideAllergens, setHideAllergens] = useState(false);
  const [completeOnly, setCompleteOnly] = useState(false);
  const [sortBy, setSortBy] = useState(null); // null = automatic

  useEffect(() => {
    if (!query) return undefined;
    if (query === last.query && last.products) {
      setState({ status: 'ready', products: last.products, error: '' });
      return undefined;
    }
    const controller = new AbortController();
    setState({ status: 'loading', products: [], error: '' });
    searchProducts(query, controller.signal)
      .then((products) => {
        last = { query, products };
        setState({ status: 'ready', products, error: '' });
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setState({ status: 'error', products: [], error: navigator.onLine ? e.message : 'You appear to be offline.' });
      });
    return () => controller.abort();
  }, [query]);

  const rows = useMemo(
    () => state.products.map((p) => analyze(p, settings, proteinOverride[p.code])),
    [state.products, settings, proteinOverride],
  );
  const proteinCount = rows.filter((r) => r.isProtein && r.protein.score !== null).length;
  const hasAllergies = Object.values(settings.allergies).some((m) => m !== 'off');
  const autoSort = proteinCount > 0 && proteinCount >= rows.length / 2 ? 'protein' : 'health';
  const sort = sortBy || autoSort;

  const shown = useMemo(() => {
    const value = (r) => (sort === 'protein' ? (r.isProtein ? r.protein.score : null) : r.health.score);
    return rows
      .filter((r) => !hideAllergens || !['danger', 'warn'].includes(r.allergenSeverity))
      .filter((r) => !completeOnly || (r.health.score !== null && !r.health.estimated))
      .sort((a, b) => {
        const va = value(a);
        const vb = value(b);
        if (va === null || vb === null) return (vb === null ? 0 : 1) - (va === null ? 0 : 1);
        return vb - va || Number(a.health.estimated) - Number(b.health.estimated);
      });
  }, [rows, hideAllergens, completeOnly, sort]);

  const submit = (e) => {
    e.preventDefault();
    const q = text.trim();
    if (q) {
      setSortBy(null);
      setQuery(q);
    }
  };

  return (
    <div class="screen">
      <h1>Search</h1>
      <p class="muted">Type a food to rank brands by score.</p>
      <form class="row" onSubmit={submit} style={{ marginBottom: 12 }}>
        <input type="search" placeholder="peanut butter, granola, protein powder…" value={text}
          onInput={(e) => setText(e.currentTarget.value)} enterkeyhint="search" aria-label="Food to search for" />
        <button class="btn primary">Search</button>
      </form>

      {state.status === 'ready' && rows.length > 0 && (
        <div class="toolbar">
          {hasAllergies && (
            <button class="toggle-chip" aria-pressed={String(hideAllergens)} onClick={() => setHideAllergens(!hideAllergens)}>Hide my allergens</button>
          )}
          <button class="toggle-chip" aria-pressed={String(completeOnly)} onClick={() => setCompleteOnly(!completeOnly)}>Complete data only</button>
          {proteinCount > 0 && (
            <button class="toggle-chip" aria-pressed={String(sort === 'protein')} onClick={() => setSortBy(sort === 'protein' ? 'health' : 'protein')}>Rank by protein rating</button>
          )}
        </div>
      )}

      {state.status === 'idle' && <p class="muted small">Results come from the most-scanned US products in the Open Food Facts database. It covers packaged foods, so fresh produce will not appear.</p>}
      {state.status === 'loading' && <Spinner label="Searching and scoring…" />}
      {state.status === 'error' && <div class="card"><p class="error">{state.error}</p><button class="btn" onClick={() => { last = { query: '', products: null }; setQuery(''); setTimeout(() => setQuery(text.trim()), 0); }}>Try again</button></div>}
      {state.status === 'ready' && rows.length === 0 && <div class="card"><p>No products found for "{query}".</p><p class="muted small">Try a simpler word, or scan the barcode instead.</p></div>}
      {state.status === 'ready' && rows.length > 0 && shown.length === 0 && <div class="card"><p class="muted">Every result is hidden by your filters.</p></div>}

      {state.status === 'ready' && shown.length > 0 && (
        <div>
          <p class="muted small">{shown.length} product{shown.length === 1 ? '' : 's'}, best first{sort === 'protein' ? ' by protein rating' : ''}.</p>
          <div class="card flush">
            {shown.map((r, i) => {
              const p = r.product;
              const band = r.health.band;
              return (
                <button class="list-item" onClick={() => go(`/product/${p.code}`)}>
                  <span class="rank">{i + 1}</span>
                  <Thumb src={p.image} />
                  <span class="grow">
                    <span class="product-name" style={{ display: 'block' }}>{p.name}</span>
                    <span class="muted small" style={{ display: 'block' }}>{p.brand}</span>
                    <span class="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                      <ScoreChip score={r.health.score} band={band} />
                      {band && <span class="small" style={{ fontWeight: 700 }}>{band.label}</span>}
                      {r.health.estimated && r.health.score !== null && <span class="chip">Estimated</span>}
                      {r.isProtein && r.protein.score !== null && <span class="chip">Protein {r.protein.score}</span>}
                      {r.gut && r.gut.level !== 'unknown' && <span class={`chip gut-${r.gut.level}`}>Gut: {r.gut.label}</span>}
                      {r.allergenSeverity === 'danger' && <span class="chip danger">⚠ Allergen</span>}
                      {r.allergenSeverity === 'warn' && <span class="chip warn">⚠ Check label</span>}
                      {r.quality.level === 'check' && <span class="chip">Data in doubt</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
