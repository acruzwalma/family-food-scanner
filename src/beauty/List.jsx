// A list of beauty products, best first: one kind of product from the home screen, the "better
// options" for a product, or what a search for some words found.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go } from '../store.jsx';
import { TopBar, ScoreChip, Thumb, Spinner } from '../ui.jsx';
import { searchBeautyAll } from './obf.js';
import { kindById, belongsTo } from './kinds.js';
import { rankBeauty } from './ranking.js';
import { useBeauty, rememberBeauty } from './state.js';
import './beauty.css';

// The lists already fetched in this visit, so that coming back to one does not fetch it again.
const fetched = new Map();
const KEEP_LISTS = 20;
const keepList = (key, products) => {
  fetched.delete(key);
  fetched.set(key, products);
  if (fetched.size > KEEP_LISTS) fetched.delete(fetched.keys().next().value);
};

function Row({ row, rank, picture }) {
  const { product, result } = row;
  const books = [...new Set(result.flags.flatMap((f) => f.books))];
  return (
    <button class="list-item" onClick={() => { rememberBeauty(product); go(`/beauty/${product.code}`); }}>
      {rank ? <span class="rank">{rank}</span> : <span class="rank" aria-hidden="true">·</span>}
      <Thumb src={picture || product.image} />
      <span class="grow">
        <span class="product-name" style={{ display: 'block' }}>{product.name}</span>
        <span class="muted small" style={{ display: 'block' }}>{product.brand}</span>
        <span class="row" style={{ gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
          <ScoreChip score={result.score} band={result.band} />
          <span class="small" style={{ fontWeight: 700 }}>{result.band.label}{result.state !== 'ok' ? ' *' : ''}</span>
          {result.state === 'incomplete' && <span class="chip">Not complete</span>}
          {books.length > 0 && <span class="chip warn">Flag: {books.join(', ')}</span>}
          {row.allergens.length > 0 && <span class="chip danger">{row.allergens.join(', ')}</span>}
        </span>
      </span>
    </button>
  );
}

export function BeautyList({ kindId = '', query = '', from = '' }) {
  const beauty = useBeauty();
  const kind = kindById(kindId);
  const words = query.trim();
  const key = kind ? `kind:${kind.id}` : `words:${words.toLowerCase()}`;
  const [state, setState] = useState(() => (fetched.has(key) ? { status: 'ready', products: fetched.get(key) } : { status: 'loading', products: [] }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (fetched.has(key) && attempt === 0) { setState({ status: 'ready', products: fetched.get(key) }); return undefined; }
    const controller = new AbortController();
    setState({ status: 'loading', products: [] });
    searchBeautyAll(kind ? kind.terms : [words], controller.signal)
      .then((found) => {
        // A search for "lotion" brings back sunscreen lotions too: only what belongs to the kind is kept.
        const products = kind ? found.filter((p) => belongsTo(kind, p.name)) : found;
        keepList(key, products);
        setState({ status: 'ready', products });
      })
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', products: [], error: navigator.onLine ? e.message : 'You appear to be offline.' }); });
    return () => controller.abort();
  }, [key, attempt]);

  const { ranked, leftOut, unscored } = useMemo(() => {
    // The person's own products of this kind are in the list too, whether or not the database has them.
    const mine = Object.values(beauty.custom).filter((p) => (kind ? belongsTo(kind, p.name) : words && p.name.toLowerCase().includes(words.toLowerCase())));
    return rankBeauty([...mine, ...state.products], { own: beauty.custom, uses: beauty.uses, settings: beauty.settings });
  }, [state.products, beauty.custom, beauty.uses, beauty.settings, key]);

  const title = from ? 'Better options' : kind ? kind.label : 'Search';
  if (state.status === 'loading') return <div class="screen"><TopBar title={title} /><Spinner label="Checking the beauty database…" /></div>;
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title={title} />
        <div class="card"><p class="error">{String(state.error).replace(/\.$/, '')}.</p>
          <button class="btn block" style={{ marginTop: '12px' }} onClick={() => setAttempt(attempt + 1)}>Try again</button></div>
      </div>
    );
  }
  const sure = ranked.filter((r) => r.result.state === 'ok');
  const fromRank = from ? sure.findIndex((r) => r.product.code === from) : -1;
  return (
    <div class="screen">
      <TopBar title={title} />
      {from && kind && <div class="product-name" style={{ marginBottom: '4px' }}>{kind.label}</div>}
      {!kind && <p class="muted" style={{ margin: '0 0 8px' }}>Results for "{words}"</p>}
      <p class="small muted list-count">
        {ranked.length ? `${ranked.length} product${ranked.length === 1 ? '' : 's'}, best first. ` : ''}Only products with a full ingredient list are ranked{unscored ? `; ${unscored} had none` : ''}. The beauty database is small, so the list is short.
      </p>
      {from && fromRank >= 0 && <p class="small" style={{ margin: '0 0 8px' }}>The product you were looking at is number {fromRank + 1} of {sure.length}.</p>}
      {ranked.length > 0 ? (
        <div class="card flush">{ranked.map((row, i) => <Row row={row} rank={row.result.state === 'ok' ? i + 1 : 0} picture={beauty.pictures[row.product.code]} />)}</div>
      ) : (
        <div class="card"><p style={{ margin: 0 }}>Nothing to rank here yet.</p><p class="muted" style={{ marginBottom: 0 }}>Scan a product, or add one from its label, and it joins this list.</p></div>
      )}
      {ranked.some((r) => r.result.state !== 'ok') && <p class="small muted">* Estimated or not complete: the ingredient list is very short or cut off, or the active ingredients are missing. These are listed last and not numbered, because the score may be too kind.</p>}
      {leftOut.length > 0 && (
        <>
          <div class="banner quiet" style={{ marginTop: '12px' }}><b>{leftOut.length} left out for your allergies.</b> The rest list none of them, which is not a promise that they are free of them. Always read the label.</div>
          <details class="left-out">
            <summary>Left out for your allergies ({leftOut.length})</summary>
            <div class="card flush">{leftOut.map((row) => <Row row={row} rank={0} picture={beauty.pictures[row.product.code]} />)}</div>
          </details>
        </>
      )}
    </div>
  );
}
