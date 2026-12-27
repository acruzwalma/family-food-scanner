// The label editor for a supplement: its name, who it is for, how often it is taken, and the
// Supplement Facts panel as rows, read from a photo or typed. What is saved here wins over the
// database's record of the product. Everything stays on this phone.
import { useEffect, useRef, useState } from 'preact/hooks';
import { back, recall } from '../store.jsx';
import { TopBar, Segmented, Help } from '../ui.jsx';
import { SEALS } from './rules.js';
import { fetchSupplement } from './dsld.js';
import { checkRows, rowsToFacts, factsToRows, sealWords, sealIds, audienceIn, UNITS } from './panel.js';
import { loadSupplements, saveSupplements, recallSupplement } from './state.js';
import './supplements.css';

const FOR = [
  { value: 'adult', label: 'Adults' },
  { value: 'child', label: 'Children' },
  { value: 'pregnancy', label: 'Pregnancy' },
];
const AGES = [
  { value: 'child4', label: '4 and over' },
  { value: 'child1', label: '1 to 3' },
  { value: 'infant', label: 'Under 1' },
];
// Names offered while typing, so a line can be added by hand in a few taps.
const COMMON = ['Vitamin A', 'Vitamin C', 'Vitamin D3', 'Vitamin E', 'Vitamin K', 'Thiamin', 'Riboflavin', 'Niacin', 'Vitamin B6', 'Folate', 'Vitamin B12', 'Biotin', 'Pantothenic Acid', 'Choline',
  'Calcium', 'Iron', 'Phosphorus', 'Iodine', 'Magnesium', 'Zinc', 'Selenium', 'Copper', 'Manganese', 'Chromium', 'Molybdenum', 'Potassium', 'Melatonin', 'Caffeine', 'Fish Oil', 'EPA (Eicosapentaenoic Acid)',
  'DHA (Docosahexaenoic Acid)', 'Total Omega-3 Fatty Acids', 'Proprietary Blend', 'Probiotic Blend', 'Creatine Monohydrate', 'Turmeric Root Extract', 'Ashwagandha Root Extract', 'Elderberry Extract', 'Coenzyme Q10', 'Collagen Peptides'];
const blankRow = (inside = false) => ({ name: '', amount: '', unit: 'mg', percent: '', inside, doubt: '' });
const CANNOT_READ = 'The app could not read that photo. Try again closer, straight on and in good light, or type the lines from the bottle.';

/**
 * The photo, shown so the Supplement Facts box can be marked with a dragged box. A photo of a whole
 * bottle reads badly: the print is small and everything around the box gets in the way.
 */
function MarkPart({ file, what, hasRows, onRead, onCancel }) {
  const [url, setUrl] = useState('');
  const [box, setBox] = useState(null); // {x, y, w, h} as fractions of the picture
  const frame = useRef(null);
  const from = useRef(null);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const at = (e) => {
    const r = frame.current.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const between = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const down = (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); from.current = at(e); setBox(null); };
  const move = (e) => { if (from.current) setBox(between(from.current, at(e))); };
  const up = (e) => {
    if (!from.current) return;
    const made = between(from.current, at(e));
    from.current = null;
    // A tap, or a sliver, is not a box.
    setBox(made.w > 0.05 && made.h > 0.02 ? made : null);
  };
  const pct = (v) => `${v * 100}%`;
  return (
    <div class="stack">
      <p style={{ margin: 0 }}><b>Drag a box over {what}.</b> <span class="muted">It does not have to be exact. Leave out the rest of the bottle.</span></p>
      <div class="mark-frame-wrap">
        <div class="mark-frame" ref={frame} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {url && <img src={url} alt="The photo you chose" draggable={false} />}
          {box && <div class="mark-box" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />}
        </div>
      </div>
      <button class="btn primary block" onClick={() => onRead(box, false)}>{box ? 'Read the marked part' : 'Read the whole photo'}</button>
      {hasRows && <button class="btn block" onClick={() => onRead(box, true)}>Read it and add to the lines already there</button>}
      <button class="btn quiet block" onClick={onCancel}>Back to the label</button>
    </div>
  );
}

function Row({ row, at, first, onChange, onRemove }) {
  const units = UNITS.includes(row.unit) || !row.unit ? UNITS : [row.unit, ...UNITS];
  return (
    <div class={`s-row-edit${row.inside ? ' s-inside-row' : ''}${row.check ? ' s-queried' : ''}`}>
      <div class="row">
        <input type="text" class="grow" list="s-names" aria-label={`Ingredient ${at + 1}`} value={row.name} placeholder={row.inside ? 'Ingredient in the blend' : 'Vitamin D3 (as cholecalciferol)'} autocapitalize="words" onInput={(e) => onChange({ name: e.currentTarget.value })} />
        <button class="linkish s-remove" aria-label={`Remove line ${at + 1}`} onClick={onRemove}>Remove</button>
      </div>
      <div class="row s-figures">
        <input type="number" inputmode="decimal" min="0" step="any" aria-label={`Amount of ingredient ${at + 1}`} value={row.amount} placeholder={row.inside ? 'none' : 'Amount'} onInput={(e) => onChange({ amount: e.currentTarget.value })} />
        <select aria-label={`Unit of ingredient ${at + 1}`} value={row.unit} onChange={(e) => onChange({ unit: e.currentTarget.value })}>
          <option value="">unit</option>
          {units.map((u) => <option value={u}>{u}</option>)}
        </select>
        <span class="s-percent"><input type="number" inputmode="decimal" min="0" step="any" aria-label={`Percent of the Daily Value for ingredient ${at + 1}`} value={row.percent} placeholder="†" onInput={(e) => onChange({ percent: e.currentTarget.value })} /><span class="muted">% DV</span></span>
      </div>
      {/* Offered where it can apply: a line with no amount, or one already inside a blend. */}
      {!first && (row.inside || row.amount === '' || row.amount === null) && <label class="s-tick small"><input type="checkbox" checked={row.inside} onChange={(e) => onChange({ inside: e.currentTarget.checked })} /> Inside the blend above</label>}
      {row.check && <p class="field-doubt" role="alert"><b>Please check.</b> {row.check}</p>}
    </div>
  );
}

export function SupplementLabel({ code }) {
  const isNew = code.startsWith('new-');
  const saved = loadSupplements().custom[code];
  const fromProduct = (p) => ({
    name: p.name || '', brand: p.brand || '', audience: p.audience || 'adult', perDay: p.perDay ? String(Math.round(p.perDay * 100) / 100) : '1', serving: p.serving || '',
    rows: factsToRows(p.facts), other: p.other || '', seals: sealIds(p.seals), about: p.about || '',
  });
  const [form, setForm] = useState(() => {
    const known = saved || recallSupplement(code);
    if (known) return fromProduct(known);
    const food = recall(code);
    return { name: food ? food.name || '' : '', brand: food ? food.brand || '' : '', audience: (food && audienceIn(food.name)) || 'adult', perDay: '1', serving: '', rows: [], other: '', seals: [], about: '' };
  });
  const [loading, setLoading] = useState(!saved && !recallSupplement(code) && !isNew && /^\d+$/.test(code));
  const [photo, setPhoto] = useState(null); // { file, what: 'panel' | 'other' }
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  // A product the NIH database holds is the starting point for the person's own version of it.
  useEffect(() => {
    if (!loading) return undefined;
    const controller = new AbortController();
    fetchSupplement(code, controller.signal)
      .then((p) => { if (p) setForm((f) => (f.rows.length ? f : { ...fromProduct(p), name: f.name || p.name, brand: f.brand || p.brand })); })
      .catch(() => { /* offline, or not in the database: the form starts empty */ })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [code]);

  const pick = (what) => (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (file) { setPhoto({ file, what }); setError(''); setNote(''); }
  };
  const read = async (box, add) => {
    const { file, what } = photo;
    setPhoto(null); setReading(true); setProgress(0); setError(''); setNote('');
    try {
      const reader = await import('./read.js');
      if (what === 'other') {
        const text = await reader.readOtherPhoto(file, setProgress, box);
        if (text) set({ other: text }); else setError(CANNOT_READ);
        return;
      }
      const got = await reader.readPanelPhoto(file, setProgress, box);
      if (!got.rows.length) { setError(CANNOT_READ); return; }
      setForm((f) => ({
        ...f,
        rows: add ? [...f.rows, ...got.rows] : got.rows,
        serving: got.serving || f.serving,
        perDay: got.perDay ? String(got.perDay) : f.perDay,
        other: got.other || f.other,
        seals: [...new Set([...f.seals, ...got.seals])],
        audience: f.audience === 'adult' && got.audience ? got.audience : f.audience,
      }));
      const unclear = got.rows.filter((r) => r.doubt).length;
      const words = [`The app read ${got.rows.length} line${got.rows.length === 1 ? '' : 's'}.`, 'Check each one against the bottle: a photo is often misread.'];
      // Most of it in doubt: a better photo will save more typing than correcting this one.
      if (unclear * 2 >= got.rows.length) words.push('Much of this photo was unclear. A closer photo usually reads better: fill the picture with the Supplement Facts box, straight on, with no glare.');
      if (got.columns) words.push('This label gives amounts for two groups. The app took the last column; check it is the one you want.');
      setNote(words.join(' '));
    } catch {
      setError(CANNOT_READ);
    } finally {
      setReading(false);
    }
  };

  const audience = form.audience;
  const rows = checkRows(form.rows, audience);
  const queried = rows.filter((r) => r.check).length;
  const setRow = (at, patch) => set({ rows: form.rows.map((r, i) => (i === at ? { ...r, ...patch, doubt: '' } : r)) });
  const named = form.rows.filter((r) => String(r.name).trim());
  const perDay = Number(form.perDay);
  const canSave = form.name.trim() && named.length > 0 && perDay > 0 && !reading;
  const save = () => {
    const state = loadSupplements();
    const product = {
      code, name: form.name.trim(), brand: form.brand.trim(), audience, perDay, serving: form.serving.trim(), facts: rowsToFacts(form.rows),
      other: form.other.trim(), seals: sealWords(form.seals), about: form.about, source: 'label', savedAt: Date.now(),
    };
    saveSupplements({ custom: { ...state.custom, [code]: product } });
    window.location.replace(`#/supplement/${code}`);
  };
  const remove = () => {
    const { [code]: gone, ...rest } = loadSupplements().custom;
    saveSupplements({ custom: rest, recent: loadSupplements().recent.filter((r) => r.code !== code || !isNew) });
    window.location.replace(isNew ? '#/search' : `#/supplement/${code}`);
  };

  if (photo) {
    return (
      <div class="screen no-nav">
        <TopBar title="Mark the part to read" onBack={() => setPhoto(null)} />
        <MarkPart file={photo.file} what={photo.what === 'other' ? 'the other ingredients' : 'the Supplement Facts box'} hasRows={photo.what === 'panel' && form.rows.length > 0} onRead={read} onCancel={() => setPhoto(null)} />
      </div>
    );
  }

  return (
    <div class="screen no-nav">
      <TopBar title={saved ? 'Edit this product' : 'Add this product'} onBack={() => back('/search')} />
      {!saved && !isNew && !loading && !form.rows.length && <div class="banner quiet">Not in the supplement database. A photo of the Supplement Facts panel is the quickest way in.</div>}
      {!saved && form.rows.length > 0 && !note && <div class="banner quiet">These lines are from the NIH record. Correct whatever your bottle says differently.</div>}
      <datalist id="s-names">{COMMON.map((name) => <option value={name} />)}</datalist>
      <div class="stack">
        <label class="field"><span>Product name</span>
          <input type="text" value={form.name} onInput={(e) => set({ name: e.currentTarget.value })} placeholder="Vitamin D3 2,000 IU" />
        </label>
        <label class="field"><span>Brand</span>
          <input type="text" value={form.brand} onInput={(e) => set({ brand: e.currentTarget.value })} />
        </label>

        <div>
          <div class="helped"><span class="s-label">Who it is for</span>
            <Help label="Why the app asks who it is for"><p>The upper limits are lower for children, so the same amount can be fine in an adult's product and too much in a child's.</p><p>Go by what the label says it is for, not by who takes it.</p></Help>
          </div>
          <div class="s-seg"><Segmented label="Who it is for" value={['child4', 'child1', 'infant'].includes(audience) ? 'child' : audience} options={FOR} onChange={(value) => set({ audience: value === 'child' ? 'child4' : value })} /></div>
          {['child4', 'child1', 'infant'].includes(audience) && <div class="s-seg" style={{ marginTop: '6px' }}><Segmented label="Age of the children it is for" value={audience} options={AGES} onChange={(value) => set({ audience: value })} /></div>}
        </div>

        <div class="row s-taken">
          <label class="field grow"><span>One serving <small>as the label puts it</small></span>
            <input type="text" value={form.serving} onInput={(e) => set({ serving: e.currentTarget.value })} placeholder="2 gummies" />
          </label>
          <label class="field"><span>Times a day <small>at most</small></span>
            <input type="number" inputmode="decimal" min="0" step="any" aria-label="Servings a day, at most" value={form.perDay} onInput={(e) => set({ perDay: e.currentTarget.value })} />
          </label>
        </div>
        <p class="small muted" style={{ margin: '-4px 0 0' }}>The amounts on a label are for one serving. "Take 1 tablet twice daily" is 2 times a day.</p>

        <div>
          <div class="helped"><span class="s-label">Supplement Facts</span>
            <Help label="How to photograph the panel"><p>Fill the picture with the Supplement Facts box, straight on and in good light. Turn a round bottle so the box faces the camera.</p><p>The app reads the photo on this phone and makes a line for each ingredient. Small or curved print is often misread, so every line can be corrected, and lines can be added by hand.</p><p>A dagger (†) in the percent column means no Daily Value is set: leave the percent empty.</p></Help>
          </div>
          <div class="stack tight" style={{ marginTop: '4px' }}>
            <label class="btn block">
              Photograph the Supplement Facts
              <input type="file" accept="image/*" capture="environment" onChange={pick('panel')} style={{ display: 'none' }} />
            </label>
            <p class="other-ways"><label class="linkish">Choose a photo<input type="file" accept="image/*" onChange={pick('panel')} style={{ display: 'none' }} /></label></p>
            {reading && (
              <div class="card app-read">
                <p style={{ margin: '0 0 8px' }}>Reading the photo… {Math.round(progress * 100)}%</p>
                <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
              </div>
            )}
            {error && <p class="error">{error}</p>}
            {note && <p class="card s-read-note">{note}</p>}
            {queried > 0 && <p class="small" style={{ margin: 0 }}><b>{queried} line{queried === 1 ? '' : 's'} to check</b>, marked below.</p>}
            {rows.map((row, at) => <Row row={row} at={at} first={at === 0} onChange={(patch) => setRow(at, patch)} onRemove={() => set({ rows: form.rows.filter((_, i) => i !== at) })} />)}
            <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
              <button class="linkish" onClick={() => set({ rows: [...form.rows, blankRow()] })}>+ Add a line</button>
              {form.rows.length > 0 && <button class="linkish" onClick={() => set({ rows: [...form.rows, blankRow(true)] })}>+ Add a line inside a blend</button>}
            </p>
          </div>
        </div>

        <div>
          <div class="helped"><span class="s-label">Testing seals on the pack</span>
            <Help label="About testing seals"><p>A few independent bodies test supplements and let the maker print their seal. Tick one only if its mark is on this pack.</p><p>"GMP", "third-party tested", "lab tested" and "made in USA" are not seals.</p></Help>
          </div>
          <div class="s-seals">
            {SEALS.map((seal) => (
              <label class="s-tick"><input type="checkbox" checked={form.seals.includes(seal.id)} onChange={(e) => set({ seals: e.currentTarget.checked ? [...form.seals, seal.id] : form.seals.filter((id) => id !== seal.id) })} /> {seal.label}</label>
            ))}
          </div>
        </div>

        <div>
          <span class="s-label">Other ingredients</span>
          <textarea aria-label="Other ingredients" value={form.other} onInput={(e) => set({ other: e.currentTarget.value })} placeholder="Gelatin, glycerin, …" style={{ marginTop: '4px' }} />
          <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
            <label class="linkish">Photograph the other ingredients<input type="file" accept="image/*" capture="environment" onChange={pick('other')} style={{ display: 'none' }} /></label>
          </p>
        </div>

        <button class="btn primary block" disabled={!canSave} onClick={save}>Save and score</button>
        {!canSave && !reading && <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Needs a name and at least one line of the Supplement Facts.</p>}
        {saved && <button class="btn quiet block" onClick={remove}>{isNew ? 'Delete this product' : 'Remove my version'}</button>}
        <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Kept on this phone only.</p>
      </div>
    </div>
  );
}
