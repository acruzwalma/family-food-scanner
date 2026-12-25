// The label editor for a beauty product: its name, how it is used, the active ingredients of a
// "Drug Facts" panel, and the ingredient list, typed or read from a photo. No nutrition section.
import { useEffect, useRef, useState } from 'preact/hooks';
import { back } from '../store.jsx';
import { TopBar, Segmented, Help } from '../ui.jsx';
import { fetchBeautyProduct } from './obf.js';
import { guessUse, drugFactsKind } from './use.js';
import { loadBeauty, saveBeauty, recallBeauty } from './state.js';
import './beauty.css';

const USE_OPTIONS = [
  { value: 'leaveOn', label: 'Left on' },
  { value: 'rinseOff', label: 'Rinsed off' },
  { value: 'lips', label: 'Lips' },
  { value: 'sprayPowder', label: 'Spray or powder' },
];
const UNREADABLE = '[?]';
const blankActive = () => ({ name: '', percent: '' });

export function BeautyLabel({ code, focus = '' }) {
  const isNew = code.startsWith('new-');
  const saved = loadBeauty().custom[code];
  const [form, setForm] = useState(() => {
    const from = saved || recallBeauty(code) || {};
    return {
      name: from.name || '', brand: from.brand || '', ingredientsText: from.ingredientsText || '',
      actives: from.actives && from.actives.length ? from.actives.map((a) => ({ name: a.name, percent: a.percent ?? '' })) : [],
      // The person's own choice, once made. Until then it follows the name.
      use: loadBeauty().uses[code] || from.use || '',
    };
  });
  const [loading, setLoading] = useState(!saved && !recallBeauty(code) && !isNew);
  const [reading, setReading] = useState(null); // 'list' | 'panel' | null
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [reader, setReader] = useState(null); // what the last reading of a photo changed or doubted
  const activesRef = useRef(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  // A product the database knows is the starting point for the person's own version of it.
  useEffect(() => {
    if (!loading) return undefined;
    const controller = new AbortController();
    fetchBeautyProduct(code, controller.signal)
      .then((p) => { if (p) setForm((f) => ({ ...f, name: f.name || p.name, brand: f.brand || p.brand, ingredientsText: f.ingredientsText || p.ingredientsText })); })
      .catch(() => { /* offline, or not in the database: the form starts empty */ })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [code]);

  const guessed = guessUse(form.name);
  const use = form.use || guessed || '';
  const kind = drugFactsKind(form.name);
  const showActives = Boolean(kind) || form.actives.length > 0 || focus === 'actives';
  useEffect(() => { if (focus === 'actives' && !loading && activesRef.current) activesRef.current.scrollIntoView(); }, [loading]);

  const onListPhoto = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    setReading('list'); setError(''); setProgress(0); setReader(null);
    try {
      const { readBeautyList } = await import('./label.js');
      const got = await readBeautyList(file, setProgress);
      if (!got.text) setError('The app could not read that photo. Try again closer and in good light, or type the list.');
      else { set({ ingredientsText: got.text }); setReader(got); }
    } catch {
      setError('The app could not read that photo. Try again closer and in good light, or type the list.');
    } finally {
      setReading(null);
    }
  };
  const onPanelPhoto = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    setReading('panel'); setError(''); setProgress(0);
    try {
      const { readActives } = await import('./label.js');
      const found = await readActives(file, setProgress);
      if (found.length) set({ actives: found });
      else setError('No active ingredients with a percentage were found in that photo. Type them from the box that starts "Active ingredients".');
    } catch {
      setError('The app could not read that photo. Type the active ingredients from the pack.');
    } finally {
      setReading(null);
    }
  };
  const setActive = (at, patch) => set({ actives: form.actives.map((a, i) => (i === at ? { ...a, ...patch } : a)) });

  const gaps = form.ingredientsText.split(UNREADABLE).length - 1;
  const canSave = form.name.trim() && form.ingredientsText.trim() && use && !reading;
  const save = () => {
    const state = loadBeauty();
    const actives = form.actives.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), percent: a.percent === '' ? null : Number(a.percent) }));
    const product = { code, name: form.name.trim(), brand: form.brand.trim(), ingredientsText: form.ingredientsText.trim(), actives, source: 'label', savedAt: Date.now() };
    saveBeauty({ custom: { ...state.custom, [code]: product }, uses: { ...state.uses, [code]: use } });
    window.location.replace(`#/beauty/${code}`);
  };

  return (
    <div class="screen no-nav">
      <TopBar title={saved ? 'Edit this product' : 'Add this product'} onBack={() => back('/search')} />
      {!saved && !isNew && !loading && !form.ingredientsText && <div class="banner quiet">Not in the database yet. A photo of the label is enough.</div>}
      <div class="stack">
        <label class="field"><span>Product name</span>
          <input type="text" value={form.name} onInput={(e) => set({ name: e.currentTarget.value })} placeholder="Daily Moisturizing Lotion" />
        </label>
        <label class="field"><span>Brand</span>
          <input type="text" value={form.brand} onInput={(e) => set({ brand: e.currentTarget.value })} />
        </label>
        <div>
          <div class="helped"><span style={{ fontWeight: 600, fontSize: '0.92rem' }}>How it is used</span>
            <Help label="Why the app asks how it is used"><p>The same ingredient counts much more in a product that stays on the skin than in one that is rinsed off.</p><p>The app reads it from the name where it can. Change it if it is wrong.</p></Help>
          </div>
          <div class="b-use"><Segmented label="How it is used" value={use} options={USE_OPTIONS} onChange={(value) => set({ use: value })} /></div>
          {!use && <p class="small muted" style={{ margin: '4px 0 0' }}>Choose one: the name does not say.</p>}
        </div>

        {showActives && (
          <div ref={activesRef}>
            <div class="helped"><span style={{ fontWeight: 600, fontSize: '0.92rem' }}>Active ingredients, from the Drug Facts panel</span>
              <Help label="About active ingredients"><p>Sunscreens, antiperspirants and dandruff shampoos print these in a separate box on the back, each with a percentage.</p><p>Without them a sunscreen's score is too kind.</p></Help>
            </div>
            <div class="card b-actives">
              {form.actives.map((a, at) => (
                <div class="row">
                  <input type="text" aria-label={`Active ingredient ${at + 1}`} class="grow" value={a.name} placeholder="Zinc oxide" onInput={(e) => setActive(at, { name: e.currentTarget.value })} />
                  <input type="number" inputmode="decimal" min="0" max="100" step="0.01" aria-label={`Percent of active ingredient ${at + 1}`} value={a.percent} placeholder="%" onInput={(e) => setActive(at, { percent: e.currentTarget.value })} />
                  <button class="linkish" aria-label={`Remove active ingredient ${at + 1}`} onClick={() => set({ actives: form.actives.filter((_, i) => i !== at) })}>Remove</button>
                </div>
              ))}
              <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
                <button class="linkish" onClick={() => set({ actives: [...form.actives, blankActive()] })}>+ Add {form.actives.length ? 'another' : 'one'}</button>
                <label class="linkish">Photograph the panel<input type="file" accept="image/*" capture="environment" onChange={onPanelPhoto} style={{ display: 'none' }} /></label>
              </p>
            </div>
          </div>
        )}
        {!showActives && <p class="other-ways" style={{ justifyContent: 'flex-start' }}><button class="linkish" onClick={() => set({ actives: [blankActive()] })}>It has a Drug Facts panel</button></p>}

        <div>
          <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>Ingredients</span>
          <div class="stack tight" style={{ marginTop: 4 }}>
            <label class="btn block">
              Photograph the ingredients
              <input type="file" accept="image/*" capture="environment" onChange={onListPhoto} style={{ display: 'none' }} />
            </label>
            <p class="other-ways"><label class="linkish">Choose a photo<input type="file" accept="image/*" onChange={onListPhoto} style={{ display: 'none' }} /></label></p>
            {reading && (
              <div class="card app-read">
                <p style={{ margin: '0 0 8px' }}>Reading the photo… {Math.round(progress * 100)}%</p>
                <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
              </div>
            )}
            {error && <p class="error">{error}</p>}
            <textarea aria-label="Ingredients" value={form.ingredientsText} onInput={(e) => { set({ ingredientsText: e.currentTarget.value }); setReader(null); }} placeholder="Water, glycerin, …" />
            {gaps > 0 && <p class="card word-gap" role="alert" style={{ margin: 0 }}><b>{gaps === 1 ? 'One place' : `${gaps} places`} unclear</b>, marked <b>{UNREADABLE}</b>. Fix {gaps === 1 ? 'it' : 'them'} from the pack.</p>}
            {reader && reader.changes.length > 0 && <p class="small muted" style={{ margin: 0 }}>{reader.changes.length} misread word{reader.changes.length === 1 ? ' was' : 's were'} corrected: {reader.changes.slice(0, 4).map((c) => `${c.from} to ${c.to}`).join(', ')}{reader.changes.length > 4 ? '…' : ''}. Check {reader.changes.length === 1 ? 'it' : 'them'} against the pack.</p>}
            {reader && reader.doubts.length > 0 && <p class="small" style={{ margin: 0 }}><b>{reader.doubts.length} word{reader.doubts.length === 1 ? '' : 's'} not recognized:</b> {reader.doubts.slice(0, 6).join(', ')}. Check {reader.doubts.length === 1 ? 'it' : 'them'} against the pack.</p>}
          </div>
        </div>

        <button class="btn primary block" disabled={!canSave} onClick={save}>Save and score</button>
        {!canSave && !reading && <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Needs a name, how it is used and the ingredients.</p>}
        <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Kept on this phone only.</p>
      </div>
    </div>
  );
}
