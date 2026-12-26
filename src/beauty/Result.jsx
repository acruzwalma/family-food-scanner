// The product page of the beauty section: the safety score, why, and the ingredient list.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go } from '../store.jsx';
import { TopBar, ScoreRing, Spinner, Help, EditCorner, EditButton } from '../ui.jsx';
import { fetchBeautyProduct } from './obf.js';
import { scoreBeauty, beautyBanners } from './score.js';
import { USES } from './rules.js';
import { useBeauty, saveBeauty, loadBeauty, recallBeauty, rememberBeauty, photoKey } from './state.js';
import { ProductPhoto, OwnPhotos, useSavedPhotos } from '../photo.jsx';
import { activesToText } from './actives.js';
import { kindOf } from './kinds.js';
import './beauty.css';

const USE_CHOICES = [
  ['leaveOn', 'Left on the skin or hair'],
  ['rinseOff', 'Rinsed off'],
  ['lips', 'Used on the lips'],
  ['sprayPowder', 'A spray or loose powder'],
];
const PARTS = [
  ['rules', 'Rule books', 'No flags'],
  ['skin', 'Skin reactions', 'Nothing found that often causes them'],
  ['debated', 'Debated ingredients', 'None found'],
];

/** The ingredient list as printed, with the ingredients that took points marked. */
function MarkedList({ text, marks }) {
  // Longest first, so "methylchloroisothiazolinone" is not cut short by "methylisothiazolinone".
  const order = { flag: 0, allergen: 1, debated: 2 };
  const wanted = [...marks].sort((a, b) => order[a.kind] - order[b.kind] || b.name.length - a.name.length);
  const lower = text.toLowerCase();
  const taken = [];
  for (const { name, kind } of wanted) {
    let at = lower.indexOf(name);
    while (at >= 0) {
      const end = at + name.length;
      if (!taken.some((t) => at < t.end && end > t.at)) taken.push({ at, end, kind });
      at = lower.indexOf(name, end);
    }
  }
  taken.sort((a, b) => a.at - b.at);
  const out = [];
  let from = 0;
  for (const t of taken) {
    if (t.at > from) out.push(text.slice(from, t.at));
    out.push(<span class={`b-mark b-${t.kind}`}>{text.slice(t.at, t.end)}</span>);
    from = t.end;
  }
  out.push(text.slice(from));
  return <div class="card ingredients b-list">{out}</div>;
}

function AskUse({ onPick, current }) {
  return (
    <div class="card b-ask">
      <h2>How is this used?</h2>
      <p class="muted" style={{ margin: 0 }}>{current ? 'The score depends on it.' : 'The name does not say, and the score depends on it. You can change the answer later.'}</p>
      <div class="stack">
        {USE_CHOICES.map(([use, label]) => (
          <button class={`btn block${current === use ? ' primary' : ''}`} onClick={() => onPick(use)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export function BeautyResult({ code }) {
  const beauty = useBeauty();
  // The person's own version of a product, from its label, wins over the database's.
  const own = beauty.custom[code];
  const [state, setState] = useState(() => {
    const known = own || recallBeauty(code);
    return known ? { status: 'ready', product: known } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  // The person's own picture of the product, and the label photos kept with their version of it.
  const picture = beauty.pictures[code] || '';
  const ownFront = useSavedPhotos(photoKey(code), picture ? { front: true } : null);
  const ownPhotos = useSavedPhotos(photoKey(code), own?.photos);
  const addPicture = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    try {
      const { thumbnail, shrink, savePhoto } = await import('../lib/photos.js');
      saveBeauty({ pictures: { ...loadBeauty().pictures, [code]: await thumbnail(file) } });
      await savePhoto(photoKey(code), 'front', await shrink(file));
    } catch { /* the product stays without a picture */ }
  };

  useEffect(() => {
    if (own) { setState({ status: 'ready', product: own }); return undefined; }
    if (state.status === 'ready' && attempt === 0) return undefined;
    // A code made up for a product with no barcode is in no database.
    if (!/^\d+$/.test(code)) { setState({ status: 'missing' }); return undefined; }
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchBeautyProduct(code, controller.signal)
      .then((product) => { if (product) rememberBeauty(product); setState(product ? { status: 'ready', product } : { status: 'missing' }); })
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', error: navigator.onLine ? e.message : 'You appear to be offline.' }); });
    return () => controller.abort();
  }, [code, attempt, own]);

  const product = state.status === 'ready' ? { ...state.product, use: beauty.uses[code], activesText: activesToText(state.product.actives) } : null;
  const result = useMemo(() => (product ? scoreBeauty(product) : null), [state, beauty.uses[code]]);
  const banners = useMemo(() => (product ? beautyBanners(product, beauty.settings, result) : []), [result, beauty.settings]);

  const edit = () => go(`/beauty-label/${code}`);
  if (state.status === 'loading') return <div class="screen"><TopBar title="Looking it up" /><Spinner label="Checking the beauty database…" /></div>;
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title="Something went wrong" />
        <div class="card"><p class="error">{String(state.error).replace(/\.$/, '')}.</p>
          <div class="stack" style={{ marginTop: 12 }}>
            <button class="btn block" onClick={() => setAttempt(attempt + 1)}>Try again</button>
            <button class="btn quiet block" onClick={() => go('/scan')}>Scan something else</button>
          </div>
        </div>
      </div>
    );
  }
  if (state.status === 'missing') {
    return (
      <div class="screen"><TopBar title="Not in the database" />
        <div class="card stack">
          <p>Barcode <b>{code}</b> is not in the beauty database or the food database yet.</p>
          <p class="muted">Add it from its label: a photo of the ingredient list, and the app reads and scores it on your phone.</p>
          <EditButton onClick={edit}>Add label</EditButton>
          <button class="btn block" onClick={() => go('/scan')}>Scan something else</button>
        </div>
      </div>
    );
  }

  const pick = (use) => { saveBeauty({ uses: { ...beauty.uses, [code]: use } }); setAsking(false); };
  const head = (
    <div class="product-head">
      <ProductPhoto src={ownFront.front || picture || product.image} name={product.name} onAdd={addPicture} />
      <div class="grow">
        <div class="product-name">{product.name || 'Unnamed product'}</div>
        <div class="muted small">{[product.brand, product.quantity].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  );

  if (result.state === 'none') {
    return (
      <div class="screen"><TopBar title="Result" action={<EditCorner onClick={edit} />} />
        {head}
        <div class="card"><p style={{ margin: 0 }}>The database has no ingredient list for this product, so it cannot be scored yet.</p>
          <p class="muted">Add the list from a photo of the label.</p>
          <EditButton onClick={edit}>Add label</EditButton></div>
      </div>
    );
  }
  if (result.state === 'askUse' || asking) {
    return (
      <div class="screen"><TopBar title="Result" onBack={asking ? () => setAsking(false) : undefined} />
        {head}
        <AskUse onPick={pick} current={asking ? result.use : null} />
        <p class="small muted">Most products never ask: "shampoo", "body wash", "lotion" and "sunscreen" in the name settle it.</p>
      </div>
    );
  }

  const { score, band, rows, flags, notes, parts } = result;
  const kind = kindOf(product.name);
  const unsure = result.state !== 'ok';
  return (
    <div class="screen">
      <TopBar title="Result" action={<EditCorner onClick={edit} />} />
      <div>
        {banners.map((b) => (
          <div class={`banner ${b.severity}`} role={b.severity === 'quiet' ? undefined : 'alert'}>
            {b.severity === 'quiet' ? b.title : `⚠ ${b.title.toUpperCase()}`}{b.text && <small>{b.text}</small>}
          </div>
        ))}
      </div>
      {head}
      {result.state === 'incomplete' && <div class="banner warn" role="alert">⚠ SCORE NOT COMPLETE<small>{result.reasons[0]} Without them this score is too kind.</small></div>}
      {result.state === 'incomplete' && (
        <div class="card">
          <p style={{ margin: '0 0 4px', fontWeight: 700 }}>Add the Drug Facts panel</p>
          <p class="muted" style={{ margin: '0 0 12px' }}>It is the box on the back that starts "Active ingredients". One photo is enough.</p>
          <button class="btn primary block" onClick={() => go(`/beauty-label/${code}?focus=actives`)}>Add the active ingredients</button>
        </div>
      )}
      <div class="card">
        <button class={`score-tile wide band-${band.id}`} aria-label={`Safety score ${score} out of 100, ${band.label}. Show why.`} onClick={() => document.getElementById('why-safety')?.scrollIntoView({ behavior: 'smooth' })}>
          <ScoreRing score={score} band={band} />
          <span class="score-side">
            <span class="muted small">Safety score</span>
            <span class="band-label">{band.label}{unsure && <span class="b-star"> *</span>}</span>
            <span class="see-why">See why ›</span>
          </span>
        </button>
      </div>
      {result.state === 'estimated' && <p class="small muted">* Estimated. {result.reasons.join(' ')}</p>}
      <div class="card b-used">
        <span><span class="muted small">How it is used</span><b>{USES[result.use].label}</b></span>
        <button class="btn quiet" onClick={() => setAsking(true)}>Change</button>
      </div>

      {kind && <button class="btn primary block healthier" onClick={() => go(`/beauty-list/${kind.id}?from=${code}`)}>See better options ›</button>}

      <div class="card why" id="why-safety">
        <h2>Why it scores {score}</h2>
        <ul>
          {!flags.length && <li><span class="sign plus" aria-hidden="true">+</span><span class="why-text"><span><span class="sr-only">In its favor: </span><b>No rule-book flags</b></span></span></li>}
          {!rows.length && <li><span class="sign plus" aria-hidden="true">+</span><span class="why-text"><span><span class="sr-only">In its favor: </span><b>Nothing of concern found on the label</b></span></span></li>}
          {rows.map((r) => (
            <li><span class="sign minus" aria-hidden="true">−</span><span class="why-text"><span><span class="sr-only">Against it: </span><b>{r.label}</b><span class="muted"> {r.detail}</span></span></span></li>
          ))}
        </ul>
      </div>

      <div class="card flush">
        {PARTS.map(([id, name, none]) => {
          const mine = rows.filter((r) => r.part === id);
          const tone = !parts[id] ? 'excellent' : id === 'debated' ? 'poor' : parts[id] >= 20 ? 'bad' : 'poor';
          return (
            <details class="part">
              <summary class="ps">
                <span class="part-name">{name}</span>
                <span class="pts">{parts[id] ? `−${parts[id]}` : '0'}</span>
                <span class="part-verdict"><span class="verdict"><i class={`dot tone-${tone}`} aria-hidden="true" />{mine.length ? `${mine.length} found` : none}</span></span>
              </summary>
              <ul>
                {mine.map((r) => <li>{r.label}: {r.detail} (−{r.points})</li>)}
                {!mine.length && <li>{none}.</li>}
                {id === 'skin' && !result.leftOn && <li>Rinsed off, so these count at one third.</li>}
              </ul>
            </details>
          );
        })}
        <div class="helped part-help">
          <span class="small muted">How is this scored?</span>
          <Help label="How the safety score works">
            <p>Every product starts at 100. Points come off for an ingredient that the rules of the US, the EU, Japan or Korea object to, for ingredients that often cause skin reactions, and a few for ingredients whose safety is debated.</p>
            <p>A product that is rinsed off counts at one third, because far less of it stays on the skin.</p>
            <p>It says nothing about whether the product works, and marketing words on the pack do not change it.</p>
          </Help>
        </div>
      </div>
      {notes.length > 0 && <ul class="small muted b-notes">{notes.map((n) => <li>{n}</li>)}</ul>}
      <p class="small muted">Checked against the rules of the US, the EU and Japan, and Korea where confirmed.</p>

      <OwnPhotos urls={ownPhotos} name={product.name} captions={{ front: 'Front', ingredients: 'Ingredients', panel: 'Drug Facts' }} />

      <h2 style={{ margin: '18px 0 8px' }}>Ingredients</h2>
      <MarkedList text={product.ingredientsText} marks={result.marks} />
      <div class="small muted b-key">
        <span><span class="b-mark b-flag">red</span> rule-book flag</span>
        <span><span class="b-mark b-allergen">yellow</span> can cause skin reactions</span>
        <span><span class="b-mark b-debated">dotted</span> debated</span>
      </div>
      <p class="small muted b-promise">{product.source === 'label' ? 'Your own version of this product, from its label. ' : ''}A high score means nothing of concern was found on the label. It is not a promise that the product is safe for you: a label cannot show amounts or contaminants.</p>
    </div>
  );
}
