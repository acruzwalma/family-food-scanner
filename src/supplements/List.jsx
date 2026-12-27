// A list of supplements, highest score first: one kind of product from the home screen, the
// "better options" for a product, or what a search for some words found.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go } from '../store.jsx';
import { TopBar, ScoreChip, Thumb, Spinner } from '../ui.jsx';
import { searchSupplements } from './dsld.js';
import { kindById } from './kinds.js';
import { rankSupplements, standing } from './ranking.js';
import { useSupplements, rememberSupplement, recallSupplement } from './state.js';
import './supplements.css';

// The catalogue is fetched the first time a list is opened, so it adds nothing to the app's start-up.
let catalogue = null;
const loadCatalogue = () => {
  catalogue = catalogue || import('./catalogue-data.js').then((m) => m.CATALOGUE);
  return catalogue;
};
// The search last shown, so that coming back from a product does not run it again.
let last = { key: '', products: [] };

const KIND_CHIP = { 'weight-loss': 'Weight loss', 'sexual-enhancement': 'Sexual enhancement', 'muscle-building': 'Muscle building', 'pre-workout': 'Pre-workout', stimulant: 'Stimulant' };

function Row({ row, mine }) {
  const { product, result } = row;
  return (
    <button class={`list-item${mine ? ' s-mine' : ''}`} onClick={() => { rememberSupplement(product); go(`/supplement/${product.code}`); }}>
      {product.image ? <Thumb src={product.image} /> : <div class="thumb empty" aria-hidden="true">💊</div>}
      <span class="grow">
        <span class="product-name" style={{ display: 'block' }}>{product.name || 'Unnamed product'}</span>
        <span class="muted small" style={{ display: 'block' }}>{product.brand}{mine ? ' · the one you were looking at' : ''}</span>
        <span class="row" style={{ gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
          <ScoreChip score={result.score} band={result.band} />
          <span class="small" style={{ fontWeight: 700 }}>{result.band.label}</span>
          {result.seal && <span class="chip">✓ {result.seal.label}</span>}
          {result.flags.length > 0 && <span class="chip danger">{result.fixed ? 'Not lawful' : 'FDA warning'}</span>}
          {result.notes.includes('riskyKind') && !result.seal && <span class="chip warn">{KIND_CHIP[result.kind.risky.label] || 'Risky kind'}</span>}
          {product.source === 'label' && <span class="chip">Your label</span>}
        </span>
      </span>
    </button>
  );
}

export function SupplementList({ kindId = '', query = '', from = '' }) {
  const supp = useSupplements();
  const kind = kindById(kindId);
  const words = query.trim();
  const key = kind ? `kind:${kind.id}` : `words:${words.toLowerCase()}`;
  const [state, setState] = useState(() => (last.key === key ? { status: 'ready', products: last.products } : { status: 'loading', products: [] }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (last.key === key && attempt === 0) { setState({ status: 'ready', products: last.products }); return undefined; }
    const controller = new AbortController();
    let live = true;
    setState({ status: 'loading', products: [] });
    const fail = (e) => { if (live && e.name !== 'AbortError') setState({ status: 'error', products: [], error: navigator.onLine ? e.message : 'You appear to be offline.' }); };
    if (kind) {
      // A kind's list is the catalogue kept in the app: nothing is asked of any database.
      loadCatalogue().then((products) => { if (live) setState({ status: 'ready', products }); }).catch(() => fail(new Error('The list could not be opened')));
    } else {
      searchSupplements(words, controller.signal)
        .then((products) => { last = { key, products }; if (live) setState({ status: 'ready', products }); })
        .catch(fail);
    }
    return () => { live = false; controller.abort(); };
  }, [key, attempt]);

  const { ranked, unscored } = useMemo(() => {
    // The person's own products, those they opened lately and the one they came from are in the
    // running too, whether or not the catalogue has them.
    const mine = [...Object.values(supp.custom), ...supp.recent.map((r) => r.product).filter(Boolean)];
    const came = from && (supp.custom[from] || recallSupplement(from));
    const pool = [...(came ? [came] : []), ...mine.filter((p) => kind || (words && `${p.brand} ${p.name}`.toLowerCase().includes(words.toLowerCase()))), ...state.products];
    const all = rankSupplements(pool, { own: supp.custom });
    return kind ? { ...all, ranked: all.ranked.filter((r) => r.kind && r.kind.id === kind.id) } : all;
  }, [state.products, supp.custom, supp.recent, key, from]);

  const title = from ? 'Better options' : kind ? kind.label : 'Search';
  if (state.status === 'loading') return <div class="screen"><TopBar title={title} /><Spinner label={kind ? 'Opening the list…' : 'Checking the supplement database…'} /></div>;
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title={title} />
        <div class="card"><p class="error">{String(state.error).replace(/\.$/, '')}.</p>
          <button class="btn block" style={{ marginTop: '12px' }} onClick={() => setAttempt(attempt + 1)}>Try again</button></div>
      </div>
    );
  }
  const stands = from ? standing(ranked, from) : null;
  const count = `${ranked.length} product${ranked.length === 1 ? '' : 's'}, highest score first.`;
  return (
    <div class="screen">
      <TopBar title={title} />
      {from && kind && <div class="product-name" style={{ marginBottom: '4px' }}>{kind.label}</div>}
      {!kind && <p class="muted" style={{ margin: '0 0 8px' }}>Results for "{words}"</p>}
      {stands && (
        <p class="card s-stands">
          The one you were looking at scores <b>{stands.score}</b>. {stands.higher === 0 ? 'Nothing here scores higher.' : `${stands.higher} of the ${stands.of} others here score${stands.higher === 1 ? 's' : ''} higher.`}
          {stands.same > 0 && ` ${stands.same} score${stands.same === 1 ? 's' : ''} the same.`}
        </p>
      )}
      <p class="small muted list-count">
        {ranked.length ? `${count} ` : ''}
        {kind ? 'Well-known products the NIH label database holds, with any you have scanned or added.' : 'Products still on sale whose labels match, from the NIH label database.'}
        {unscored ? ` ${unscored} could not be scored: ${unscored === 1 ? 'its record has' : 'their records have'} no Supplement Facts, or a figure that cannot be right.` : ''}
      </p>
      {ranked.length > 0 ? (
        <div class="card flush">{ranked.map((row) => <Row row={row} mine={Boolean(from) && row.product.code === from} />)}</div>
      ) : (
        <div class="card"><p style={{ margin: 0 }}>{kind ? 'Nothing to list here yet.' : 'Nothing found for those words.'}</p><p class="muted" style={{ marginBottom: 0 }}>Scan a product, or add one from its label, and it joins its list.</p></div>
      )}
      {ranked.length > 1 && <p class="small muted">Many supplements score the same. Among equals, one with a recognised testing seal is listed first, then the order is by brand.</p>}
      <p class="small muted s-promise">A higher score means less of concern was found on the label. It does not mean the product works better, or that anyone needs it. Not medical advice.</p>
    </div>
  );
}
