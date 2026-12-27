// The page for one supplement: its score, what its ingredients are used for, why it scored as it
// did, and how its amounts compare with the Daily Value and the upper limits.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go, recall } from '../store.jsx';
import { TopBar, Spinner, ScoreRing, Help, EditCorner, EditButton, Thumb } from '../ui.jsx';
import { kindOf } from './kinds.js';
import { supplementBanners } from './banners.js';
import { useSupplementSettings } from './Prefs.jsx';
import { fetchProduct } from '../lib/off.js';
import { fetchSupplement } from './dsld.js';
import { scoreSupplement } from './score.js';
import { everyRow } from './facts.js';
import { NOTES } from './rules.js';
import { amountRows, GROUP_WORDS } from './amounts.js';
import { usesFor, usesInName, shortTitle } from './uses.js';
import { UseCard, useUses } from './Uses.jsx';
import { useSupplements, saveSupplements, loadSupplements, withRecent, recallSupplement, rememberSupplement } from './state.js';
import './supplements.css';

// Notes with a place of their own on the page, so not repeated in the list at the bottom.
const SHOWN_ELSEWHERE = ['notAdvice', 'riskyKind', 'stJohnsWort', 'euLimit', 'blend'];
const KIND_WORDS = { 'weight-loss': 'Weight-loss', 'sexual-enhancement': 'Sexual-enhancement', 'muscle-building': 'Muscle-building', 'pre-workout': 'Pre-workout', stimulant: 'Stimulant' };
const AUDIENCE = { pregnancy: 'Made for pregnancy', child4: 'Made for children aged 4 and over', child1: 'Made for children aged 1 to 3', infant: 'Made for infants' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// A label record older than this is flagged: the maker may have changed the product since.
const OLD_LABEL_YEARS = 3;

/** "1 Tablet(s)" taken twice a day, as "1 tablet, 2 times a day". */
function servingWords(product) {
  const serving = String(product.serving || '').replace(/\(s\)/gi, /^1\b/.test(product.serving || '') ? '' : 's').toLowerCase();
  const perDay = Number(product.perDay) || 1;
  const times = perDay === 1 ? 'once a day' : Number.isInteger(perDay) ? `${perDay} times a day` : '';
  return [serving, times].filter(Boolean).join(', ');
}

function Scale({ row }) {
  const s = row.scale;
  const pct = (n) => `${Math.round(n * 1000) / 10}%`;
  return (
    <div class={`s-scale s-tone-${row.tone}`} aria-hidden="true">
      <div class="s-track">
        <i class="s-safe" style={{ width: pct(s.eu ?? s.top) }} />
        {s.eu !== null && <i class="s-between" style={{ left: pct(s.eu), width: pct(s.top - s.eu) }} />}
        <i class="s-beyond" style={{ left: pct(s.top) }} />
        {s.dailyValue !== null && <i class="s-tick" style={{ left: pct(s.dailyValue) }} />}
        <i class="s-tick s-limit" style={{ left: pct(s.top) }} />
        <i class="s-dot" style={{ left: pct(s.product) }} />
      </div>
      <div class="s-ends"><span>0</span><span style={{ left: pct(s.top) }}>limit</span></div>
    </div>
  );
}

function AmountRow({ row }) {
  return (
    <div class="s-amount">
      <div class="s-amount-head"><b>{row.label}</b><span>{row.text} a day</span></div>
      {row.scale && <Scale row={row} />}
      <p class={`small s-line s-tone-${row.tone}`}>
        {row.tone !== 'plain' && <i class="s-led" aria-hidden="true" />}
        <span>{[row.percent !== null && row.dailyValue ? `${row.percent.toLocaleString('en-US')}% of the Daily Value` : '', row.line].filter(Boolean).join('. ')}{row.note ? `. ${row.note}` : '.'}</span>
      </p>
    </div>
  );
}

function Amounts({ rows, audience }) {
  if (!rows.length) return null;
  const raised = rows.filter((r) => r.tone === 'over' || r.tone === 'eu');
  const rest = rows.filter((r) => !raised.includes(r));
  const fold = rows.length > 3;
  return (
    <div class="card" id="s-amounts">
      <div class="helped">
        <h2 class="s-cap">How this amount compares</h2>
        <Help label="How to read the amounts">
          <p>The dot is this product's amount for a day, taken as the label directs. The short mark is the Daily Value, the figure behind the "% Daily Value" on a US label. The long mark is the upper limit: the most that official bodies consider safe every day, from food and supplements together.</p>
          <p>Being above 100% of the Daily Value is normal and mostly harmless. The upper limit is what matters.</p>
          <p>The limits used are those for {GROUP_WORDS[audience] || 'adults'}. Where the US and the EU differ, both are given.</p>
        </Help>
      </div>
      {(fold ? raised : rows).map((row) => <AmountRow row={row} />)}
      {fold && (
        <details class="s-fold">
          <summary>{raised.length ? `${rest.length} more within the limits` : `${rows.length} vitamins and minerals, all within the limits`}</summary>
          {rest.map((row) => <AmountRow row={row} />)}
        </details>
      )}
    </div>
  );
}

function FactsList({ product }) {
  const line = (row, depth = 0) => (
    <>
      <li class={depth ? 's-nested' : ''}><span>{row.name}{(row.forms || []).length > 0 && <span class="muted"> ({row.forms.join(', ')})</span>}</span><span class="s-qty">{row.amount === null || row.amount === undefined ? (depth ? '' : 'amount not given') : `${row.amount.toLocaleString('en-US')} ${row.unit}`}</span></li>
      {(row.parts || []).map((part) => line(part, depth + 1))}
    </>
  );
  const other = String(product.other || '').trim();
  return (
    <div class="card flush">
      <details class="part">
        <summary><span class="part-name">Supplement Facts</span><span class="pts">{everyRow(product.facts).length}</span></summary>
        <p class="small muted s-inside">For one serving{product.serving ? ` (${servingWords({ ...product, perDay: 0 }) || product.serving})` : ''}.</p>
        <ul class="s-facts">{(product.facts || []).map((row) => line(row))}</ul>
      </details>
      {other && (
        <details class="part">
          <summary><span class="part-name">Other ingredients</span><span class="pts">{other.split(',').length}</span></summary>
          <p class="s-inside">{other}</p>
        </details>
      )}
    </div>
  );
}

function Uses({ ids, also, unmatched, uses }) {
  if (!uses) return null;
  const cards = ids.map((id) => uses.get(id)).filter(Boolean);
  const more = also.map((id) => uses.get(id)).filter(Boolean);
  return (
    <>
      {cards.map((use) => <UseCard use={use} />)}
      {(more.length > 0 || unmatched > 0) && (
        <div class="card s-also">
          {more.length > 0 && <span class="s-cap">Also in this product</span>}
          {more.length > 0 && <div class="s-chips">{more.map((use) => <button onClick={() => go(`/supplement-use/${use.id}`)}>{shortTitle(use.title)} ›</button>)}</div>}
          {unmatched > 0 && <p class="small muted" style={{ margin: more.length ? '10px 0 0' : 0 }}>{unmatched} {unmatched === 1 ? 'ingredient has' : 'ingredients have'} no write-up yet.</p>}
        </div>
      )}
    </>
  );
}

/** A barcode the NIH database does not hold: what the food database knows, and what comes next. */
function NotOnFile({ code, fallback, uses }) {
  const ids = fallback ? usesInName(fallback.name) : [];
  return (
    <div class="screen"><TopBar title="Product" />
      {fallback && (
        <div class="product-head">
          <div class="thumb empty" aria-hidden="true">💊</div>
          <div class="grow"><div class="product-name">{fallback.name || 'Unnamed product'}</div><div class="muted small">{[fallback.brand, fallback.quantity].filter(Boolean).join(' · ')}</div></div>
        </div>
      )}
      <div class="card stack">
        <p style={{ margin: 0, fontWeight: 700 }}>Not scored yet</p>
        <p class="muted">Barcode <b>{code}</b> is not in the NIH database of supplement labels{fallback ? '. The food database knows the product, but not the amounts on its Supplement Facts panel, and the score depends on those' : ', and the food database does not know it either'}.</p>
        <p class="muted">Add it from its label: a photo of the Supplement Facts panel, which the app reads on your phone and you check.</p>
        <EditButton onClick={() => go(`/supplement-label/${code}`)}>Photograph the Supplement Facts panel</EditButton>
        <button class="btn block" onClick={() => go('/scan')}>Scan something else</button>
      </div>
      {uses && ids.map((id) => uses.get(id)).filter(Boolean).map((use) => <UseCard use={use} />)}
      {fallback && fallback.ingredientsText && (
        <div class="card"><span class="s-cap">Ingredients, from the food database</span><p class="small" style={{ margin: '8px 0 0' }}>{fallback.ingredientsText}</p></div>
      )}
    </div>
  );
}

export function SupplementResult({ code }) {
  const supp = useSupplements();
  const mine = useSupplementSettings();
  const uses = useUses();
  // The person's own version of a product, from its label, wins over the database's.
  const own = supp.custom[code];
  const [state, setState] = useState(() => {
    const known = own || recallSupplement(code);
    return known ? { status: 'ready', product: known } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (own) { setState({ status: 'ready', product: own }); return undefined; }
    if (state.status === 'ready' && attempt === 0) return undefined;
    // A code made up for a product with no barcode is in no database.
    if (!/^\d+$/.test(code)) { setState({ status: 'missing', fallback: null }); return undefined; }
    const controller = new AbortController();
    setState({ status: 'loading' });
    (async () => {
      try {
        const product = await fetchSupplement(code, controller.signal);
        if (product) { rememberSupplement(product); setState({ status: 'ready', product }); return; }
        // Not on file at NIH. The food database may still know its name and ingredient list.
        const fallback = recall(code) || await fetchProduct(code, controller.signal).catch((e) => { if (e.name === 'AbortError') throw e; return null; });
        setState({ status: 'missing', fallback });
      } catch (e) {
        if (e.name !== 'AbortError') setState({ status: 'error', error: navigator.onLine ? e.message : 'You appear to be offline.' });
      }
    })();
    return () => controller.abort();
  }, [code, attempt, own]);

  const product = state.status === 'ready' ? state.product : null;
  const result = useMemo(() => (product ? scoreSupplement(product) : null), [product]);
  const amounts = useMemo(() => (product && result.state === 'scored' ? amountRows(product, result) : []), [result]);
  const used = useMemo(() => (product ? usesFor(product, result) : null), [result]);
  // The person's own banners. They sit above the score and never change it.
  const banners = useMemo(() => (product ? supplementBanners(product, result, mine) : []), [result, mine.pregnancy, mine.ages.join()]);

  // Remembered for the "Recently opened" list on the home screen.
  useEffect(() => {
    if (!product) return;
    // The product itself is kept too, so that it takes its place in its kind's list.
    const entry = { code, name: product.name, brand: product.brand, score: result.score, at: Date.now(), product };
    const { recent } = loadSupplements();
    if (recent[0] && recent[0].code === code && recent[0].score === entry.score) return;
    saveSupplements({ recent: withRecent(recent, entry) });
  }, [product]);

  if (state.status === 'loading') return <div class="screen"><TopBar title="Looking it up" /><Spinner label="Checking the supplement database…" /></div>;
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title="Something went wrong" />
        <div class="card"><p class="error">{String(state.error).replace(/\.$/, '')}.</p>
          <div class="stack" style={{ marginTop: '12px' }}>
            <button class="btn block" onClick={() => setAttempt(attempt + 1)}>Try again</button>
            <button class="btn quiet block" onClick={() => go('/scan')}>Scan something else</button>
          </div>
        </div>
      </div>
    );
  }
  if (state.status === 'missing') return <NotOnFile code={code} fallback={state.fallback} uses={uses} />;

  const edit = () => go(`/supplement-label/${code}`);
  const head = (
    <div class="product-head">
      {product.image ? <Thumb src={product.image} /> : <div class="thumb empty" aria-hidden="true">💊</div>}
      <div class="grow">
        <div class="product-name">{product.name || 'Unnamed product'}</div>
        <div class="muted small">{[product.brand, servingWords(product)].filter(Boolean).join(' · ')}</div>
        {AUDIENCE[product.audience] && <div class="muted small">{AUDIENCE[product.audience]}</div>}
      </div>
    </div>
  );
  if (result.state === 'none') {
    return (
      <div class="screen"><TopBar title="Product" action={<EditCorner onClick={edit} />} />
        {head}
        <div class="card stack"><p style={{ margin: 0 }}>The record for this product has no Supplement Facts, so it cannot be scored.</p>
          <EditButton onClick={edit}>Add them from the label</EditButton></div>
      </div>
    );
  }

  if (result.state === 'suspect') {
    return (
      <div class="screen"><TopBar title="Product" action={<EditCorner onClick={edit} />} />
        {head}
        <div class="card stack">
          <p style={{ margin: 0, fontWeight: 700 }}>Not scored: a figure in the record cannot be right</p>
          <ul class="s-suspect">{result.suspect.map((s) => <li>{s.text}.</li>)}</ul>
          <p class="muted">The NIH database is typed in by hand from labels, and now and then a unit goes wrong, such as mg typed for mcg. The app does not guess: check the line against your bottle and correct it.</p>
          <EditButton onClick={edit}>Check it against your bottle</EditButton>
        </div>
        {used && <Uses ids={used.main} also={used.also} unmatched={used.unmatched} uses={uses} />}
        <FactsList product={product} />
        <p class="small muted s-promise">From the label on file at the NIH Dietary Supplement Label Database. Not medical advice.</p>
      </div>
    );
  }

  const { score, band, rows, flags, notes, seal, kind } = result;
  const kind_ = kindOf(product, result);
  const has = (part) => rows.some((r) => r.part === part);
  const limited = amounts.filter((r) => r.tone !== 'plain');
  const good = [];
  if (!flags.length && !has('regulators')) good.push('Nothing regulators have acted against');
  // Points come off above a US limit; an amount above only the stricter EU one is shown in the amounts below.
  const within = limited.some((r) => r.tone === 'eu') ? 'the US one' : 'it';
  if (limited.length && !has('limits')) good.push(limited.length === 1 ? `${limited[0].label} is within ${within === 'it' ? 'the upper limit' : 'the US upper limit'}` : `${limited.length === 2 ? 'Both' : `All ${limited.length}`} vitamins and minerals that have an upper limit are within ${within}`);
  if (!has('openness')) good.push('Every amount is stated');
  if (seal) good.push(`Carries the ${seal.label} testing seal`);
  // A product fixed at the bottom is not looked at further, so nothing is said in its favour.
  if (result.fixed) good.length = 0;
  const everyone = notes.filter((key) => !SHOWN_ELSEWHERE.includes(key) && NOTES[key]);
  const entered = /^(\d{4})-(\d{2})/.exec(product.entered || '');
  const oldLabel = entered && new Date().getFullYear() - Number(entered[1]) >= OLD_LABEL_YEARS;

  return (
    <div class="screen">
      <TopBar title="Product" action={<EditCorner onClick={edit} />} />
      <div>
        {flags.map((f) => <div class={`banner ${result.fixed ? 'danger' : 'warn'}`} role="alert">⚠ {f.text}</div>)}
        {banners.map((b) => (
          <div class={`banner ${b.severity} s-personal`} role={b.severity === 'quiet' ? undefined : 'alert'}>
            {b.severity === 'danger' ? `⚠ ${b.title.toUpperCase()}` : b.title}{b.text && <small>{b.text}</small>}
          </div>
        ))}
        {notes.includes('riskyKind') && (
          <div class="banner warn" role="alert">A risky kind of product<small>{KIND_WORDS[kind.risky.label] || 'These'} products have the worst record for hidden drugs and wrong labels. This one may be fine; a label cannot show it.{seal ? ` It carries the ${seal.label} seal, so no points were taken off for that.` : ''}</small></div>
        )}
        {notes.includes('stJohnsWort') && <div class="banner warn" role="alert">Interacts with many medicines<small>{NOTES.stJohnsWort.text}</small></div>}
      </div>
      {head}
      <div class="card">
        <button class={`score-tile wide band-${band.id}`} aria-label={`Supplement score ${score} out of 100, ${band.label}. Show why.`} onClick={() => document.getElementById('s-why')?.scrollIntoView({ behavior: 'smooth' })}>
          <ScoreRing score={score} band={band} />
          <span class="score-side">
            <span class="muted small">Supplement score</span>
            <span class="band-label">{band.label}</span>
            {seal && <span class="chip s-seal">✓ {seal.label} seal</span>}
            <span class="see-why">See why ›</span>
          </span>
        </button>
        <p class="small muted s-rates">Rates the product in the bottle, not whether you need it.</p>
      </div>

      {kind_ && <button class="btn primary block healthier" onClick={() => go(`/supplement-list/${kind_.id}?from=${code}`)}>{score < 100 ? 'See better options ›' : 'See others of this kind ›'}</button>}

      {used && <Uses ids={used.main} also={used.also} unmatched={used.unmatched} uses={uses} />}

      <div class="card why" id="s-why">
        <h2>Why it scores {score}</h2>
        <ul>
          {rows.map((r) => (
            <li><span class="sign minus" aria-hidden="true">−</span><span class="why-text"><span><span class="sr-only">Against it: </span><b>{r.label.charAt(0).toUpperCase() + r.label.slice(1)}</b>{r.detail && <span class="muted"> {KIND_WORDS[r.detail] ? `${KIND_WORDS[r.detail]} product` : r.detail.charAt(0).toUpperCase() + r.detail.slice(1)}</span>}{r.points > 0 && !result.fixed && <span class="muted"> (−{r.points})</span>}</span></span></li>
          ))}
          {good.map((text) => (
            <li><span class="sign plus" aria-hidden="true">+</span><span class="why-text"><span><span class="sr-only">In its favor: </span><b>{text}</b></span></span></li>
          ))}
        </ul>
        {result.fixed && <p class="small muted s-after">A product with an ingredient FDA has ruled against is fixed at {score}, whatever else is in it.</p>}
        {result.ceiling !== null && !result.fixed && score === result.ceiling && <p class="small muted s-after">One of these holds the score at {result.ceiling} at most, whatever the points add up to.</p>}
        {result.eyeFormula && <p class="small muted s-after">This is the eye formula tested in two large US trials. Its doses are above the limits on purpose, so they count at half.</p>}
        <div class="helped s-after">
          <span class="small muted">How is this scored?</span>
          <Help label="How the supplement score works">
            <p>Every product starts at 100. Points come off for an ingredient regulators have acted against, a daily amount over the upper limits, amounts hidden in a blend, and kinds of product with a poor record.</p>
            <p>A high score means nothing of concern was found on the label. It is not a promise that the product is safe, that it works, or that the bottle holds what the label says.</p>
            <p><button class="linkish" onClick={() => go('/supplement-about')}>Every rule and its points</button></p>
          </Help>
        </div>
      </div>

      <Amounts rows={amounts} audience={product.audience} />

      {everyone.length > 0 && (
        <div class="card s-notes">
          <span class="s-cap">Worth knowing</span>
          <ul>{everyone.map((key) => <li>{NOTES[key].text}</li>)}</ul>
        </div>
      )}

      <FactsList product={product} />
      <p class="small muted s-promise">
        {product.source === 'nih' && entered ? `From the label on file at the NIH Dietary Supplement Label Database, entered ${MONTHS[Number(entered[2]) - 1]} ${entered[1]}. ` : ''}
        {product.source === 'nih' && (product.offMarket || oldLabel) ? 'The product may have changed since: compare the amounts with your bottle, and correct them with the pencil at the top. ' : ''}
        {product.source === 'label' ? 'Your own version of this product, from its label. ' : ''}
        Not medical advice.
      </p>
    </div>
  );
}
