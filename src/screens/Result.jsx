import { useEffect, useMemo, useState } from 'preact/hooks';
import { useStore, go, remember, recall } from '../store.jsx';
import { lookup, sourceName } from '../lib/sources.js';
import { analyze } from '../lib/analyze.js';
import { ALLERGENS } from '../lib/rules.js';
import { ScoreRing, TopBar, Spinner } from '../ui.jsx';
import { ProductPhoto } from '../photo.jsx';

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

const LEVEL_WORD = { low: 'Low', medium: 'Medium', high: 'High' };
const amount = (value, unit) => (unit === 'g' ? `${Math.round(value * 10) / 10} g` : unit === '%' ? `${Math.round(value)}%` : `${Math.round(value)} ${unit}`);
const cutoff = (value, unit) => (unit === '%' ? `${Number(value.toFixed(2))}%` : `${Number(value.toFixed(2))} ${unit}`);

/**
 * Where one number falls between its "low" and "high" lines. The zone the food is in is drawn
 * solid and the other two faded; a marker shows the exact spot. The level is also written out,
 * so the colors are never the only cue.
 */
function Scale({ row, hideBasis }) {
  const [first, second] = row.marks;
  const zones = [first, second - first, row.max - second].map((w) => (w / row.max) * 100);
  const levels = ['low', 'medium', 'high'];
  const at = Math.max(0, Math.min(1, row.value / row.max)) * 100;
  const explain = row.better === 'less'
    ? `Low is up to ${cutoff(first, row.unit)}. High is ${cutoff(second, row.unit)} or more.`
    : `High is ${cutoff(second, row.unit)} or more. More is better.`;
  return (
    <div class="scale" role="img" aria-label={`${row.label}: ${amount(row.value, row.unit)} ${row.basis}, ${LEVEL_WORD[row.level].toLowerCase()}. ${explain}`}>
      <div class="scale-head" aria-hidden="true">
        <span class="scale-name">{row.label}</span>
        <span class="scale-value">{amount(row.value, row.unit)}{!hideBasis && <span class="muted"> {row.basis}</span>}</span>
        <span class={`scale-level tone-${row.better}-${row.level}`}><i />{LEVEL_WORD[row.level]}</span>
      </div>
      <div class="scale-track" aria-hidden="true">
        {zones.map((w, i) => <span class={`zone tone-${row.better}-${levels[i]}${levels[i] === row.level ? ' on' : ''}`} style={{ width: `${w}%` }} />)}
        <b style={{ left: `clamp(7px, ${at}%, calc(100% - 7px))` }} />
      </div>
      <div class="scale-ticks" aria-hidden="true">
        <span style={{ left: `${zones[0]}%` }}>{cutoff(first, row.unit)}</span>
        <span style={{ left: `${zones[0] + zones[1]}%` }}>{cutoff(second, row.unit)}</span>
      </div>
    </div>
  );
}

/** One of a few ordered levels, best on the left. The level the food is on is solid and marked. */
function Steps({ row }) {
  const n = row.labels.length;
  const tone = row.tones[row.active];
  return (
    <div class="scale" role="img" aria-label={`${row.label}: ${row.value}, ${row.word}. Level ${row.active + 1} of ${n}, where 1 is best.`}>
      <div class="scale-head" aria-hidden="true">
        <span class="scale-name">{row.label}</span>
        <span class="scale-value">{row.value}</span>
        <span class={`scale-level wide tone-${tone}`}><i />{row.word}</span>
      </div>
      <div class="scale-track" aria-hidden="true">
        {row.labels.map((_, i) => <span class={`zone tone-${row.tones[i]}${i === row.active ? ' on' : ''}`} style={{ flex: 1 }} />)}
        <b style={{ left: `${((row.active + 0.5) / n) * 100}%` }} />
      </div>
      <div class="step-labels" aria-hidden="true">
        {row.labels.map((l, i) => <span class={i === row.active ? 'on' : ''}>{l}</span>)}
      </div>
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
  return <p class="scale-headline"><b>{row.text}</b><span>{row.points} / {row.max}</span></p>;
}

function PartRows({ rows, legend }) {
  const draw = { scale: Scale, steps: Steps, item: Flag, head: Head };
  // Several amounts on the same basis: say "per 100 g" once, below, instead of on every line.
  // A ratio has no basis of its own and does not count.
  const bases = [...new Set(rows.filter((r) => r.kind === 'scale' && r.basis).map((r) => r.basis))];
  const shared = rows.filter((r) => r.kind === 'scale').length > 1 && bases.length === 1 ? bases[0] : '';
  return (
    <div class="scales">
      {rows.map((r) => { const View = draw[r.kind]; return View ? <View row={r} hideBasis={Boolean(shared)} /> : <p class="scale-note">{r.text}</p>; })}
      {(legend || shared) && <p class="scale-note legend">{shared ? `Amounts are ${shared}. ` : ''}{legend}</p>}
    </div>
  );
}

function Part({ title, part }) {
  return (
    <details class="part">
      <summary>
        {title}
        <span class="pts">{part.available === false ? '—' : `${part.points} / ${part.max}`}</span>
      </summary>
      {part.available !== false && <div class="bar"><i style={{ width: `${(part.points / part.max) * 100}%` }} /></div>}
      {part.rows ? <PartRows rows={part.rows} legend={part.legend} /> : <ul>{part.details.map((d) => <li>{d}</li>)}</ul>}
    </details>
  );
}

function AllergyBanners({ allergens }) {
  if (!allergens.length) return null;
  const loud = allergens.filter((a) => a.severity !== 'quiet');
  const quiet = allergens.filter((a) => a.severity === 'quiet');
  return (
    <div>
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

function GutBlock({ gut }) {
  if (!gut) return null;
  return (
    <div class="card">
      <div class="row">
        <div class="grow" style={{ fontWeight: 700 }}>Gut comfort</div>
        <div class={`gut-${gut.level}`} style={{ fontWeight: 800 }}>{gut.label}</div>
      </div>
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
      {onCorrect && <button class="btn primary block" style={{ marginTop: 10 }} onClick={onCorrect}>Enter the real ingredients</button>}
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

function suggestQuery(product) {
  const tags = (product.categoriesTags || []).filter((t) => !/:/.test(t));
  const last = tags[tags.length - 1];
  return (last ? last.replace(/-/g, ' ') : product.name || '').trim();
}

export function Result({ code, lead = 'health' }) {
  const store = useStore();
  const { settings, custom, history, proteinOverride } = store;
  const [state, setState] = useState({ status: 'loading', product: null, error: '' });

  useEffect(() => {
    // A label-photo product, or one already looked up in this visit, is used as it is.
    const fresh = custom[code] || recall(code);
    if (fresh) {
      setState({ status: 'ready', product: fresh, error: '' });
      store.addHistory(fresh);
      return undefined;
    }
    // A saved copy from an earlier visit shows at once, then is checked against the database
    // so label changes are picked up. Offline, the saved copy stays.
    const saved = history.find((h) => h.code === code)?.product;
    const controller = new AbortController();
    setState(saved ? { status: 'ready', product: saved, error: '' } : { status: 'loading', product: null, error: '' });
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
      });
    return () => controller.abort();
  }, [code, custom[code]]);

  const analysis = useMemo(
    () => (state.product ? analyze(state.product, settings, proteinOverride[code]) : null),
    [state.product, settings, proteinOverride[code]],
  );

  if (state.status === 'loading') return <div class="screen"><TopBar title="Looking it up" /><Spinner label="Checking the food database…" /></div>;
  if (state.status === 'error') {
    return (
      <div class="screen"><TopBar title="Something went wrong" />
        <div class="card"><p class="error">{state.error}</p><p class="muted">The food database could not be reached. Check your connection and try again.</p>
          <button class="btn primary block" onClick={() => window.location.reload()}>Try again</button></div>
      </div>
    );
  }
  if (state.status === 'missing') {
    return (
      <div class="screen"><TopBar title="Not in the database" />
        <div class="card stack">
          <p>Barcode <b>{code}</b> is not in the food database yet.</p>
          <p class="muted">Take a photo of the ingredient list and the app will read and score it on your phone.</p>
          <button class="btn primary block" onClick={() => go(`/label/${code}`)}>Photo the label</button>
          <button class="btn block" onClick={() => go('/scan')}>Scan something else</button>
        </div>
      </div>
    );
  }

  const { product, health, allergens, gut, isProtein, protein, quality } = analysis;
  const proteinFirst = lead === 'protein' && isProtein && protein.score !== null;
  const missingParts = Object.entries(health.parts).filter(([, p]) => !p.available).map(([k]) => k);
  const query = suggestQuery(product);

  return (
    <div class="screen">
      <TopBar title="Result" />
      <AllergyBanners allergens={allergens} />

      <div class="product-head">
        <ProductPhoto src={product.image} name={product.name} />
        <div class="grow">
          <div class="product-name">{product.name || 'Unnamed product'}</div>
          <div class="muted small">{[product.brand, product.quantity].filter(Boolean).join(' · ')}</div>
        </div>
      </div>

      <div class="card">
        {proteinFirst ? (
          // Opened from a list ranked by protein rating: that rating leads, the health score follows.
          <div class="row" style={{ justifyContent: 'space-around' }}>
            <div class="row band-protein" style={{ gap: 10 }}>
              <ScoreRing score={protein.score} band={{ id: 'protein' }} />
              <div>
                <div class="lead-label">Protein rating</div>
                <div class="muted small">out of 100</div>
                {protein.estimated && <span class="chip">Estimated</span>}
              </div>
            </div>
            <div class={`center band-${health.band ? health.band.id : 'none'}`}>
              <ScoreRing score={health.score} band={health.band} size={72} />
              <div class="muted small" style={{ whiteSpace: 'nowrap' }}>Health score</div>
              <div class="small" style={{ fontWeight: 700, color: 'var(--band)' }}>{health.band ? health.band.label : 'No score'}</div>
            </div>
          </div>
        ) : (
          <div class="row" style={{ justifyContent: 'space-around' }}>
            <div class={`row band-${health.band ? health.band.id : 'none'}`}>
              <ScoreRing score={health.score} band={health.band} />
              <div>
                <div class="muted small">Health score</div>
                <div class="band-label">{health.band ? health.band.label : 'No score'}</div>
                {health.estimated && health.score !== null && <span class="chip">Estimated</span>}
              </div>
            </div>
            {isProtein && protein.score !== null && (
              <div class="center">
                <ScoreRing score={protein.score} band={{ id: 'protein' }} size={72} />
                <div class="muted small">Protein rating</div>
              </div>
            )}
          </div>
        )}
        {health.score === null && <p class="muted small" style={{ margin: '10px 0 0' }}>{health.reason}. A label photo adds what is missing.</p>}
        {health.score !== null && missingParts.length > 0 && (
          <p class="muted small" style={{ margin: '10px 0 0' }}>Scored without {missingParts.join(' and ')} data.</p>
        )}
        {health.cap && <p class="small" style={{ margin: '10px 0 0' }}><b>{health.cap.reason}.</b></p>}
      </div>

      <DataCheck quality={quality} allergyOn={allergens.length > 0} onCorrect={product.source === 'label' ? null : () => go(`/label/${code}`)} />
      <SourcesCard sources={product.sources} allergyOn={allergens.length > 0} />

      {proteinFirst && <ProteinCard protein={protein} />}

      <GutBlock gut={gut} />

      {proteinFirst && health.score !== null && <h2 style={{ margin: '18px 0 8px' }}>Health score</h2>}

      {health.score !== null && (
        <div class="card flush">
          <Part title="Processing" part={health.parts.processing} />
          <Part title="Nutrition" part={health.parts.nutrition} />
          <Part title="Additives" part={health.parts.additives} />
          {health.optional.map((o) => (
            <details class="part"><summary>{o.label} <span class="tag-precaution">precautionary</span><span class="pts">−{o.points}</span></summary><ul><li>{o.hits.join(', ')}</li></ul></details>
          ))}
        </div>
      )}
      {health.score !== null && (
        <p class="muted small" style={{ margin: '0 2px 12px' }}>
          {product.kind === 'food' || !product.kind
            ? 'The score compares this with other foods. Drinks are scored against water, so the two are not on the same footing.'
            : 'The score compares this with other drinks, measured against water. Foods are scored on a different footing.'}
        </p>
      )}

      {isProtein && !proteinFirst && <ProteinCard protein={protein} />}

      <h2 style={{ margin: '18px 0 8px' }}>Ingredients</h2>
      <div class="card ingredients">
        {product.ingredientsText ? highlight(product.ingredientsText, analysis) : <span class="muted">No ingredient list in the database for this product.</span>}
      </div>

      <div class="stack">
        {query && <button class="btn primary block" onClick={() => go(`/search?q=${encodeURIComponent(query)}`)}>See healthier options ›</button>}
        {(product.source === 'label' || !product.ingredientsText || health.score === null || quality.level === 'check') && (
          <button class="btn block" onClick={() => go(`/label/${code}`)}>
            {product.source === 'label' ? 'Edit label details' : product.ingredientsText ? 'Correct it from the label' : 'Add a label photo'}
          </button>
        )}
        <p class="center small muted">
          <button class="linkish" onClick={() => store.setProteinOverride(code, !isProtein)}>
            {isProtein ? 'This is not a protein product' : 'This is a protein drink, powder, bar or snack'}
          </button>
        </p>
        {product.source !== 'label' && product.ingredientsText && health.score !== null && quality.level !== 'check' && (
          <p class="center small muted">
            <button class="linkish" onClick={() => go(`/label/${code}`)}>Details wrong? Correct them from the label</button>
          </p>
        )}
        {product.corrects && (
          <p class="center small muted">
            <button class="linkish" onClick={() => store.removeCustom(code)}>Remove my correction and use the database entry</button>
          </p>
        )}
        <p class="center small muted">
          {sourceLine(product)} Always check the label.
        </p>
        {product.source !== 'label' && quality.editedAt !== null && (
          <p class="center small muted">
            Entry last edited {monthYear(quality.editedAt)}.{quality.stale ? ' That is a while ago, and the recipe may have changed.' : ''}
          </p>
        )}
      </div>
    </div>
  );
}
