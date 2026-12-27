import { useEffect, useMemo, useState } from 'preact/hooks';
import { grade } from '../lib/rows.js';
import { useStore, go, remember, recall } from '../store.jsx';
import { lookup, sourceName } from '../lib/sources.js';
import { analyze } from '../lib/analyze.js';
import { similarTo } from '../lib/categories.js';
import { ALLERGENS, PROCESSING } from '../lib/rules.js';
import { ScoreRing, TopBar, Spinner, EditCorner, EditButton, Help } from '../ui.jsx';
import { ProductPhoto, OwnPhotos, DatabasePhotos, useSavedPhotos } from '../photo.jsx';
import { savePhoto, shrink, thumbnail } from '../lib/photos.js';
import { findByCode, keyFor, sameCode } from '../lib/barcode.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Splits the label text into plain and highlighted pieces. Allergens win over additives, which win over gut triggers. */
function highlight(text, analysis) {
  const rules = [];
  for (const a of analysis.allergens) {
    if (a.status === 'contains') rules.push({ re: new RegExp(ALLERGENS[a.id].contains.source, 'gi'), cls: 'm-allergen' });
  }
  for (const add of analysis.health.parts.additives.found || []) rules.push({ re: new RegExp(add.pattern.source, 'gi'), cls: 'm-additive' });
  for (const f of analysis.gut?.found || []) {
    for (const hit of f.hits) if (!/ g fat /.test(hit)) rules.push({ re: new RegExp(escapeRe(hit), 'gi'), cls: 'm-gut' });
  }
  const ranges = [];
  rules.forEach((rule, priority) => {
    for (const m of text.matchAll(rule.re)) {
      if (m[0]) ranges.push({ start: m.index, end: m.index + m[0].length, cls: rule.cls, priority });
    }
  });
  ranges.sort((a, b) => a.start - b.start || a.priority - b.priority);
  const out = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.start < pos) continue;
    if (r.start > pos) out.push(text.slice(pos, r.start));
    out.push(<mark class={r.cls}>{text.slice(r.start, r.end)}</mark>);
    pos = r.end;
  }
  out.push(text.slice(pos));
  return out;
}

const amount = (value, unit) => (unit === 'g' ? `${Math.round(value * 10) / 10} g` : unit === '%' ? `${Math.round(value)}%` : `${Math.round(value)}${unit ? ` ${unit}` : ''}`);

/** A colored dot with the same thing in words beside it, so color is never the only cue. */
function Verdict({ tone, children }) {
  return <span class="verdict"><i class={`dot tone-${tone}`} aria-hidden="true" />{children}</span>;
}

/** The verdict for a scale: from its points when it has them, otherwise from where the value falls. */
function gradeOf(row) {
  if (row.points !== null && row.worth) return grade(row.points / row.worth);
  const good = row.better === 'less' ? 'low' : 'high';
  const bad = row.better === 'less' ? 'high' : 'low';
  return row.level === good ? grade(1) : row.level === bad ? grade(0) : grade(0.5);
}

/**
 * Where one number falls between its two lines: the three ranges are drawn faintly and a marker
 * shows the spot. The amount, the points and the verdict are all written out beside it.
 */
function Scale({ row }) {
  const [first, second] = row.marks;
  const zones = [first, second - first, row.max - second].map((w) => (w / row.max) * 100);
  const levels = ['low', 'medium', 'high'];
  const at = Math.max(0, Math.min(1, row.value / row.max)) * 100;
  const g = gradeOf(row);
  const shown = row.amount || `${amount(row.value, row.unit)}${row.basis ? ` ${row.basis}` : ''}`;
  const points = row.points !== null && row.worth !== null ? `${row.points} / ${row.worth}` : '';
  return (
    <div class="srow" role="group" aria-label={`${row.label}: ${shown}. ${g.word}: ${row.where}.${points ? ` ${row.points} of ${row.worth} points.` : ''}`}>
      <div class="srow-head" aria-hidden="true">
        <b>{row.label}</b>
        <span class="amt">{shown}</span>
        {points && <span class="rp">{points}</span>}
      </div>
      <div class="scale-track" aria-hidden="true">
        {zones.map((w, i) => <span class={`zone tone-${row.better}-${levels[i]}`} style={{ width: `${w}%` }} />)}
        <b style={{ left: `clamp(7px, ${at}%, calc(100% - 7px))` }} />
      </div>
      <div aria-hidden="true"><Verdict tone={g.tone}>{g.word}: {row.where}</Verdict></div>
    </div>
  );
}

/** A row that earns points without a scale: "None added", "Not counted", "As good as water". */
function Line({ row }) {
  return (
    <div class="srow">
      <div class="srow-head"><b>{row.label}</b><span class="rp">{row.points} / {row.worth}</span></div>
      <Verdict tone={row.tone}>{row.text}</Verdict>
    </div>
  );
}

/** A sum: where the points start, what takes some off, and what is left. */
function Ledger({ row }) {
  return (
    <table class="ledger">
      <tbody>
        {row.lines.map((l) => <tr><td>{l.text}{l.sub && <small>{l.sub}</small>}</td><td>{l.amount}</td></tr>)}
        <tr class="total"><td>{row.total.text}</td><td>{row.total.amount}</td></tr>
      </tbody>
    </table>
  );
}

/** One of a few ordered levels, best on the left. The level the food is on is solid and marked. */
function Steps({ row }) {
  const n = row.labels.length;
  const tone = row.tones[row.active];
  return (
    <div class="srow" role="img" aria-label={`${row.label}: ${row.value}, ${row.word}. Level ${row.active + 1} of ${n}, where 1 is best.`}>
      <div class="srow-head" aria-hidden="true"><b>{row.label}</b><span class="amt">{row.value}</span></div>
      <div class="scale-track steps-track" aria-hidden="true">
        {row.labels.map((_, i) => <span class={`zone tone-${row.tones[i]}${i === row.active ? ' on' : ''}`} style={{ flex: 1 }} />)}
        <b style={{ left: `${((row.active + 0.5) / n) * 100}%` }} />
      </div>
      <div class="step-labels" aria-hidden="true">
        {row.labels.map((l, i) => <span class={i === row.active ? 'on' : ''}>{l}</span>)}
      </div>
      <div aria-hidden="true"><Verdict tone={tone}>{row.word}</Verdict></div>
    </div>
  );
}

/** One flagged thing, with a colored dot for how serious it is and the same in words. */
function Flag({ row }) {
  return (
    <div class="flag">
      <i class={`tone-${row.tone}`} />
      <span class="flag-text">{row.text}{row.tag && <span class="flag-tag">{row.tag}</span>}</span>
      {row.points && <span class="flag-points">{row.points}</span>}
    </div>
  );
}

/** A heading for one side of a part, with the points that side earned. */
function Head({ row }) {
  return <p class="scale-headline"><b>{row.text}{row.basis && <span class="basis"> · {row.basis}</span>}</b><span>{row.points} / {row.max}</span></p>;
}

/** The rows of one part. What the rules are is explained once, on the "How the scores work" page. */
/** What the app means by an industrial ingredient, for whoever wants to know. */
function IndustrialHelp() {
  return (
    <Help label="What is an industrial ingredient?">
      <p><b>An industrial ingredient</b> is one you would not use in a home kitchen: flavorings (natural ones too), colors, sweeteners, emulsifiers, gums, modified starches, protein isolates, phosphates and the like.</p>
      <p>Each takes {PROCESSING.perIndustrial} points off Processing. Parts simply taken out of an ordinary food, such as whey, gluten, added fiber, pectin or gelatin, take {PROCESSING.perMild}.</p>
      <p>Preservatives are not counted here. The ones with known risks are under Additives.</p>
    </Help>
  );
}

function PartRows({ rows }) {
  const draw = { scale: Scale, line: Line, ledger: Ledger, steps: Steps, item: Flag, head: Head };
  return (
    <div class="scales">
      {rows.map((r) => { const View = draw[r.kind]; return View ? <View row={r} /> : <p class="scale-note">{r.text}</p>; })}
    </div>
  );
}

/** One part of a score: its name, points, a one-line verdict and a bar, with the detail behind a tap. */
function Part({ title, part, help = null }) {
  const scored = part.available !== false;
  const verdict = !scored ? null : part.verdict || grade(part.max ? part.points / part.max : 0);
  return (
    <details class="part">
      <summary class="ps">
        <span class="part-name">{title}</span>
        <span class="pts">{scored ? `${part.points} / ${part.max}` : '—'}</span>
        <span class="part-verdict">{scored ? <Verdict tone={verdict.tone}>{verdict.word}</Verdict> : <span class="muted small">Not scored</span>}</span>
        {scored && <span class="part-meter" aria-hidden="true"><i class={`tone-${verdict.tone}`} style={{ width: `${(part.points / part.max) * 100}%` }} /></span>}
      </summary>
      {part.rows ? <PartRows rows={part.rows} /> : <ul>{part.details.map((d) => <li>{d}</li>)}</ul>}
      {scored && help}
    </details>
  );
}

/** Scrolls to a section of the page, smoothly unless the phone is set to reduce motion. */
function jumpTo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

/** One rating as a circle with its name under it. Tapping it goes to the reasons for that rating. */
function ScoreTile({ label, score, band, word, plain = false, estimated, target }) {
  const scored = score !== null;
  return (
    <button class={`score-tile band-${band ? band.id : 'none'}`} onClick={() => jumpTo(target)} disabled={!scored}
      aria-label={scored ? `${label}: ${score} out of 100${plain ? '' : `, ${word}`}. Show why.` : `${label}: no score`}>
      <ScoreRing score={score} band={band} size={88} />
      <span class="muted small">{label}</span>
      <span class={`tile-word ${plain ? 'muted small' : 'band-word'}`}>{word}</span>
      {estimated && <span class="chip">Estimated</span>}
      {scored && <span class="see-why">See why ›</span>}
    </button>
  );
}

/** The main reasons for the score, in plain words, before the numbers. */
function Why({ id, title, reasons }) {
  if (!reasons || !reasons.length) return null;
  return (
    <div class="card why" id={id}>
      <h2>{title}</h2>
      <ul>
        {reasons.map((r) => (
          <li>
            <span class={`sign ${r.sign === '+' ? 'plus' : 'minus'}`} aria-hidden="true">{r.sign === '+' ? '+' : '−'}</span>
            <span class={/industrial ingredient/i.test(r.text) ? 'helped why-text' : 'why-text'}>
              <span><span class="sr-only">{r.sign === '+' ? 'In its favor: ' : 'Against it: '}</span><b>{r.text}</b>{r.detail && <span class="muted"> {r.detail}</span>}</span>
              {/industrial ingredient/i.test(r.text) && <IndustrialHelp />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AllergyBanners({ allergens }) {
  if (!allergens.length) return null;
  const loud = allergens.filter((a) => a.severity !== 'quiet');
  const quiet = allergens.filter((a) => a.severity === 'quiet');
  return (
    <div class="banners">
      {loud.map((a) => (
        <div class={`banner ${a.severity}`} role={a.severity === 'danger' ? 'alert' : 'status'}>
          {a.severity === 'danger' || a.severity === 'warn' ? '⚠ ' : ''}{a.status === 'contains' ? a.message.toUpperCase() : a.message}
          {a.why && <small>{a.why}</small>}
        </div>
      ))}
      {quiet.length > 0 && (
        <div class="banner quiet">{quiet.map((a) => a.message).join(' · ')}. Always check the label.</div>
      )}
    </div>
  );
}

/** One line with the rating, which opens to what was found. A High rating, or a trigger the person chose, starts open. */
function GutBlock({ gut }) {
  if (!gut) return null;
  return (
    <details class="fold gut-fold" open={gut.level === 'high' || gut.highlighted.length > 0}>
      <summary><span class="row" style={{ flex: 1 }}><span class="grow">Gut comfort</span><span class={`gut-${gut.level}`} style={{ fontWeight: 800 }}>{gut.label}</span></span></summary>
      <div class="fold-body">
      {gut.note && <p class="muted small" style={{ margin: '6px 0 0' }}>{gut.note}</p>}
      {gut.found.length > 0 && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }} class="small">
          {gut.found.map((f) => (
            <li style={{ fontWeight: f.selected ? 700 : 400 }}>
              {f.selected ? '★ ' : ''}{f.label}: <span class="muted">{f.hits.join(', ')}</span>
            </li>
          ))}
        </ul>
      )}
      {gut.level === 'low' && gut.found.length === 0 && <p class="muted small" style={{ margin: '6px 0 0' }}>No common triggers found in the ingredient list.</p>}
      {gut.highlighted.length > 0 && <p class="muted small" style={{ margin: '8px 0 0' }}>★ marks a trigger you selected.</p>}
      </div>
    </details>
  );
}

const monthYear = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/** Shown only when the database entry looks wrong. Uses the neutral note style, never an allergy color. */
function DataCheck({ quality, allergyOn, onCorrect }) {
  if (quality.level !== 'check') return null;
  return (
    <div class="card data-check">
      <b>Check the package: this entry may be wrong</b>
      <ul class="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {quality.issues.map((i) => <li>{i.text}.</li>)}
        {quality.stale && <li>The entry was last edited in {monthYear(quality.editedAt)}.</li>}
      </ul>
      <p class="muted small" style={{ margin: '8px 0 0' }}>
        The scores here use the database entry as it is.
        {quality.ingredientsInDoubt && allergyOn ? ' Allergy checks depend on this ingredient list, so read the package.' : ''}
      </p>
      {onCorrect && <div style={{ marginTop: 10 }}><EditButton onClick={onCorrect} /></div>}
    </div>
  );
}

/** Shown when two sources hold the same barcode and their labels differ. */
function SourcesCard({ sources, allergyOn }) {
  if (!sources || !sources.other || sources.differences.length === 0) return null;
  return (
    <div class="card data-check">
      <b>Two sources disagree about this product</b>
      <ul class="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {sources.differences.map((d) => <li>{d.text}.</li>)}
      </ul>
      <p class="muted small" style={{ margin: '8px 0 0' }}>
        Scored from {sourceName(sources.used)} because {sources.reason}. {/failed the data checks/.test(sources.reason) ? 'Go by the package.' : 'The recipe may have changed, so go by the package.'}
        {allergyOn ? ' An allergen is flagged when either source lists it.' : ''}
      </p>
    </div>
  );
}

function sourceLine(product) {
  if (product.source === 'label') return product.corrects ? 'Corrected from the label on this phone. The food database is not changed.' : 'Entered from a label photo on this phone.';
  const s = product.sources;
  const describe = { off: 'Open Food Facts, a volunteer-run database', usda: 'USDA FoodData Central, supplied by the manufacturer' };
  const main = `Data from ${describe[s?.used || 'off']}.`;
  if (!s || !s.other) return main;
  return `${main} ${s.differences.length ? `${sourceName(s.other)} differs.` : `${sourceName(s.other)} agrees.`}`;
}

function ProteinCard({ protein }) {
  if (protein.score === null) return <div class="card"><b>Protein rating</b><p class="muted small" style={{ margin: '6px 0 0' }}>{protein.reason}</p></div>;
  const f = protein.facts;
  return (
    <div>
      <h2 style={{ margin: '18px 0 8px' }}>Protein rating</h2>
      <div class="card">
        <div class="facts">
          <div class="fact"><b>{f.proteinPerServing === null ? '—' : `${Math.round(f.proteinPerServing)} g`}</b><span>protein per serving</span></div>
          <div class="fact"><b>{f.proteinPer100kcal === null ? '—' : `${Math.round(f.proteinPer100kcal)} g`}</b><span>protein per 100 calories</span></div>
          <div class="fact" style={{ gridColumn: '1 / -1' }}>
            <b>{f.leucineMg === null ? 'Not estimated' : `about ${f.leucineMg.toLocaleString()} mg`}</b>
            <span>estimated leucine per serving (target 700 to 3,000 mg)</span>
          </div>
        </div>
      </div>
      <Why id="why-protein" title={`Why its protein rating is ${protein.score}`} reasons={protein.reasons} />
      <div class="card flush">
        {Object.values(protein.parts).map((p) => <Part title={p.label} part={p} />)}
        {protein.optional.map((o) => (
          <details class="part"><summary>{o.label} <span class="tag-precaution">precautionary</span><span class="pts">−{o.points}</span></summary><ul><li>{o.hits.join(', ')}</li></ul></details>
        ))}
      </div>
      {protein.cap && <p class="small"><b>{protein.cap.reason}.</b></p>}
      {protein.notes.map((n) => <p class="muted small">{n}</p>)}
    </div>
  );
}

/**
 * Where "See healthier options" leads: the app's own category for this kind of product, or failing
 * that the database's categories for it. Only a product with no category at all is searched by name.
 */
function similarLink(product) {
  const like = similarTo(product);
  const name = (product.name || '').trim();
  const byName = name ? `q=${encodeURIComponent(name)}` : '';
  if (like && like.kind === 'category') return `/search?cat=${like.value}`;
  // The name goes along in case the database holds nothing under those categories.
  if (like) return `/search?like=${encodeURIComponent(like.value)}${byName && `&${byName}`}`;
  return byName && `/search?${byName}`;
}

// A lookup normally answers in about a second. After this long, the waiting screen offers a way on.
const SLOW_AFTER_MS = 4000;

export function Result({ code, lead = 'health' }) {
  const store = useStore();
  const { settings, custom, history, proteinOverride } = store;
  const [state, setState] = useState({ status: 'loading', product: null, error: '' });
  // Counts the tries, so that "Try again" looks the product up afresh without reloading the app.
  const [attempt, setAttempt] = useState(0);
  // The lookup is taking longer than it should: the person is offered a way on.
  const [slow, setSlow] = useState(false);
  // A product photo that would not load: the page goes back to its plain top, with the small square.
  const [brokenPhoto, setBrokenPhoto] = useState('');
  // The person's own photos of this product, if they added it or corrected it from a label.
  // The person's own version of this product, kept under whichever way its barcode was written then.
  const mine = findByCode(custom, code);
  // Their own picture of the product, which any product can have, corrected or not.
  const pictureKey = keyFor(store.pictures, code);
  const picture = (store.pictures || {})[pictureKey] || '';
  const ownPhotos = useSavedPhotos(mine?.code || code, mine?.photos);
  const ownFront = useSavedPhotos(pictureKey, picture ? { front: true } : null);
  const addPicture = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    try { store.setPicture(pictureKey, await thumbnail(file)); await savePhoto(pictureKey, 'front', await shrink(file)); } catch { /* the product stays without a picture */ }
  };

  useEffect(() => {
    // A label-photo product, or one already looked up in this visit, is used as it is.
    const fresh = mine || recall(code);
    if (fresh) {
      setState({ status: 'ready', product: fresh, error: '' });
      store.addHistory(fresh);
      return undefined;
    }
    // A saved copy from an earlier visit shows at once, then is checked against the database
    // so label changes are picked up. Offline, the saved copy stays.
    const saved = history.find((h) => sameCode(h.code, code))?.product;
    const controller = new AbortController();
    setState(saved ? { status: 'ready', product: saved, error: '' } : { status: 'loading', product: null, error: '' });
    setSlow(false);
    const waiting = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    if (saved) store.addHistory(saved);
    lookup(code, controller.signal)
      .then((product) => {
        if (!product) {
          if (!saved) setState({ status: 'missing', product: null, error: '' });
          return;
        }
        remember(product);
        store.addHistory(product);
        setState({ status: 'ready', product, error: '' });
      })
      .catch((e) => {
        if (e.name === 'AbortError' || saved) return;
        setState({ status: 'error', product: null, error: navigator.onLine ? e.message : 'You appear to be offline.' });
      })
      .finally(() => clearTimeout(waiting));
    return () => { clearTimeout(waiting); controller.abort(); };
  }, [code, mine, attempt]);

  const analysis = useMemo(
    () => (state.product ? analyze(state.product, settings, proteinOverride[code]) : null),
    [state.product, settings, proteinOverride[code]],
  );

  // What can be done without the database: try again, read the label instead, or scan something else.
  const waysOn = (
    <div class="stack" style={{ marginTop: 12 }}>
      <button class="btn block" onClick={() => setAttempt(attempt + 1)}>Try again</button>
      <EditButton onClick={() => go(`/label/${code}`)}>Add the label yourself</EditButton>
      <button class="btn quiet block" onClick={() => go('/scan')}>Scan something else</button>
    </div>
  );
  if (state.status === 'loading') {
    return (
      <div class="screen"><TopBar title="Looking it up" />
        <Spinner label="Checking the food database…" />
        {slow && (
          <div class="card" role="status" style={{ marginTop: 12 }}>
            <p style={{ margin: 0 }}>This is taking longer than usual. The connection may be slow.</p>
            {waysOn}
          </div>
        )}
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title="Something went wrong" />
        <div class="card"><p class="error">{String(state.error).replace(/\.$/, '')}.</p><p class="muted" style={{ marginBottom: 0 }}>The food database could not be reached. Check the connection and try again, or read the label yourself.</p>
          {waysOn}</div>
      </div>
    );
  }
  if (state.status === 'missing') {
    return (
      <div class="screen"><TopBar title="Not in the database" />
        <div class="card stack">
          <p>Barcode <b>{code}</b> is not in the food database yet.</p>
          <p class="muted">Add it from its label: a photo of the ingredient list, and the app reads and scores it on your phone.</p>
          <EditButton onClick={() => go(`/label/${code}`)}>Add label</EditButton>
          <button class="btn block" onClick={() => go('/scan')}>Scan something else</button>
        </div>
      </div>
    );
  }

  const { product, health, allergens, gut, isProtein, protein, quality } = analysis;
  const proteinFirst = lead === 'protein' && isProtein && protein.score !== null;
  const missingParts = Object.entries(health.parts).filter(([, p]) => !p.available).map(([k]) => k);
  const similar = similarLink(product);

  // With a photo, it runs across the top of the page and the name and score sit on a frosted panel
  // over its lower edge. Without one, the page keeps its plain top with the small square.
  const photo = ownFront.front || picture || ownPhotos.front || product.image;
  const hero = Boolean(photo) && brokenPhoto !== photo;
  const top = (
    <>
      <TopBar title="Result" action={<EditCorner onClick={() => go(`/label/${code}`)} />} />
      <AllergyBanners allergens={allergens} />
    </>
  );
  const naming = (
    <>
      <div class="product-name">{product.name || 'Unnamed product'}</div>
      <div class="muted small">{[product.brand, product.quantity].filter(Boolean).join(' · ')}</div>
    </>
  );
  const scoreCard = (
    <div class="card">
      {isProtein && protein.score !== null ? (
        // Two ratings, drawn the same size. Opened from a list ranked by protein rating, that one comes first.
        <div class="score-pair">
          {(proteinFirst ? ['protein', 'health'] : ['health', 'protein']).map((which) => (which === 'health'
            ? <ScoreTile label="Health score" score={health.score} band={health.band} word={health.band ? health.band.label : 'No score'} estimated={health.estimated && health.score !== null} target="why-health" />
            : <ScoreTile label="Protein rating" score={protein.score} band={{ id: 'protein' }} word="out of 100" plain estimated={protein.estimated} target="why-protein" />))}
        </div>
      ) : (
        <button class={`score-tile wide band-${health.band ? health.band.id : 'none'}`} onClick={() => jumpTo('why-health')} disabled={health.score === null}
          aria-label={health.score === null ? 'No health score' : `Health score ${health.score} out of 100, ${health.band.label}. Show why.`}>
          <ScoreRing score={health.score} band={health.band} />
          <span class="score-side">
            <span class="muted small">Health score</span>
            <span class="band-label">{health.band ? health.band.label : 'No score'}</span>
            {health.estimated && health.score !== null && <span class="chip">Estimated</span>}
            {health.score !== null && <span class="see-why">See why ›</span>}
          </span>
        </button>
      )}
      {health.score === null && (product.ingredientsText && !analysis.parsed.hasText
        // There is a list, but the app found no ingredients in it: saying "add a label photo" would send the person in a circle.
        ? <p class="small" style={{ margin: '10px 0 0' }}><b>The app could not make out the ingredients in the list below.</b> Tap the pencil and check that it starts with the first ingredient, with commas between them.</p>
        : <p class="muted small" style={{ margin: '10px 0 0' }}>{health.reason}. A label photo adds what is missing.</p>)}
      {health.score !== null && missingParts.length > 0 && (
        <p class="muted small" style={{ margin: '10px 0 0' }}>Scored without {missingParts.join(' and ')} data.</p>
      )}
      {health.cap && <p class="small" style={{ margin: '10px 0 0' }}><b>{health.cap.reason}.</b></p>}
    </div>
  );

  return (
    <div class={`screen product-page${hero ? ` has-hero glow-${health.band ? health.band.id : 'none'}` : ''}`}>
      {hero ? (
        <>
          <div class="hero">
            <div class="product-head hero-photo">
              <ProductPhoto large key={photo} src={photo} name={product.name} onBroken={() => setBrokenPhoto(photo)} />
            </div>
            {top}
          </div>
          <div class="summary">
            <div class="summary-name">{naming}</div>
            {scoreCard}
          </div>
        </>
      ) : (
        <>
          {top}
          <div class="product-head">
            <ProductPhoto src={photo} name={product.name} onAdd={addPicture} />
            <div class="grow">{naming}</div>
          </div>
          {scoreCard}
        </>
      )}

      {similar && <button class="btn primary block healthier" onClick={() => go(similar)}>See healthier options ›</button>}

      <DataCheck quality={quality} allergyOn={allergens.length > 0} onCorrect={product.source === 'label' ? null : () => go(`/label/${code}`)} />
      <SourcesCard sources={product.sources} allergyOn={allergens.length > 0} />

      {proteinFirst && <ProteinCard protein={protein} />}

      {proteinFirst && health.score !== null && <h2 style={{ margin: '18px 0 8px' }}>Health score</h2>}

      {health.score !== null && <Why id="why-health" title={`Why it scores ${health.score}`} reasons={health.reasons} />}

      {health.score !== null && (
        <div class="card flush">
          <Part title="Nutrition" part={health.parts.nutrition} />
          <Part title="Processing" part={health.parts.processing} help={<div class="helped part-help"><span class="muted small">What is an industrial ingredient?</span><IndustrialHelp /></div>} />
          <Part title="Additives" part={health.parts.additives} />
          {health.optional.map((o) => (
            <details class="part"><summary>{o.label} <span class="tag-precaution">precautionary</span><span class="pts">−{o.points}</span></summary><ul><li>{o.hits.join(', ')}</li></ul></details>
          ))}
          <div class="helped how-scored-row">
            <span class="muted small">How is this scored?</span>
            <Help label="How is this scored?">
              <p>Out of 100: nutrition 45, processing 40, additives 15. Tap a row to see what earned or cost points.</p>
              <p><button class="linkish" onClick={() => go('/about')}>The full explanation</button></p>
            </Help>
          </div>
        </div>
      )}

      <GutBlock gut={gut} />

      {isProtein && !proteinFirst && <ProteinCard protein={protein} />}

      <OwnPhotos urls={ownPhotos} name={product.name} />

      <h2 style={{ margin: '18px 0 8px' }}>Ingredients</h2>
      <div class="card ingredients">
        {product.ingredientsText ? highlight(product.ingredientsText, analysis) : <span class="muted">No ingredient list in the database for this product.</span>}
      </div>

      <DatabasePhotos photos={product.labelPhotos} name={product.name} />

      <div class="stack">
        {(!product.ingredientsText || health.score === null) && <EditButton onClick={() => go(`/label/${code}`)}>{product.ingredientsText ? 'Edit label' : 'Add label'}</EditButton>}
        <div class="helped source-line">
          <span class="small muted">{product.source === 'label' ? 'Your own version of this product. ' : ''}Always check the label.</span>
          <Help label="Where this information comes from">
            <p>{sourceLine(product)}</p>
            {product.source !== 'label' && quality.editedAt !== null && <p>Entry last edited {monthYear(quality.editedAt)}.{quality.stale ? ' That is a while ago, and the recipe may have changed.' : ''}</p>}
            <p>Something wrong, or rated as the wrong kind of product? The pencil at the top opens the editor.</p>
          </Help>
        </div>
      </div>
    </div>
  );
}
