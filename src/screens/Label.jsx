import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, go, recall } from '../store.jsx';
import { Segmented, TopBar } from '../ui.jsx';

const toNum = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const show = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 10) / 10));

const clamp = (v) => Math.max(0, Math.min(1, v));

/**
 * Shows the photo so the ingredient list can be marked with a dragged box. Reading only that part
 * leaves out the nutrition panel and the rest of the package, which gives a cleaner result.
 */
function MarkArea({ file, onRead, onCancel }) {
  const [url, setUrl] = useState('');
  const [box, setBox] = useState(null); // {x, y, w, h} as fractions of the picture
  const frame = useRef(null);
  const from = useRef(null);

  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  const at = (e) => {
    const r = frame.current.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const between = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const down = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    from.current = at(e);
    setBox(null);
  };
  const move = (e) => { if (from.current) setBox(between(from.current, at(e))); };
  const up = (e) => {
    if (!from.current) return;
    const made = between(from.current, at(e));
    from.current = null;
    // A tap, or a sliver, is not a box.
    setBox(made.w > 0.05 && made.h > 0.03 ? made : null);
  };
  const pct = (v) => `${v * 100}%`;

  return (
    <div class="stack">
      <p style={{ margin: 0 }}><b>Drag a box around the ingredient list.</b> <span class="muted">Leave out the nutrition panel. Reading only the list gives the best result.</span></p>
      <div class="mark-frame-wrap">
        <div class="mark-frame" ref={frame} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {url && <img src={url} alt="The photo you chose" draggable={false} />}
          {box && <div class="mark-box" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />}
        </div>
      </div>
      <button class="btn primary block" disabled={!box} onClick={() => onRead(box)}>Read the marked part</button>
      <button class="btn block" onClick={() => onRead(null)}>Read the whole photo</button>
      <button class="btn quiet block" onClick={onCancel}>Choose another photo</button>
    </div>
  );
}

export function Label({ code }) {
  const { custom, saveCustom, history } = useStore();
  const existing = custom[code];
  // Correcting a product the database already has: its name and numbers are the starting point.
  const known = existing ? null : recall(code) || history.find((h) => h.code === code)?.product || null;
  const from = existing || known;
  const startValue = (key) => {
    const direct = from?.perServing?.[key];
    if (direct !== null && direct !== undefined) return direct;
    const per100 = from?.per100?.[key];
    return per100 !== null && per100 !== undefined && from?.servingG ? (per100 * from.servingG) / 100 : null;
  };
  const [step, setStep] = useState(existing ? 2 : 1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [text, setText] = useState(existing?.ingredientsText || '');
  const [form, setForm] = useState(() => ({
    name: from?.name || '',
    kind: from?.kind || 'food',
    serving: show(from?.servingG),
    sugars: show(startValue('sugars')),
    sodium: show(startValue('sodiumMg')),
    satFat: show(startValue('satFat')),
    fiber: show(startValue('fiber')),
    isProtein: Boolean(existing?.isProtein),
    protein: show(startValue('protein')),
    kcal: show(startValue('kcal')),
  }));
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value }));

  const [photo, setPhoto] = useState(null);

  const onPhoto = (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    setError('');
    setPhoto(file);
  };

  /** Reads the photo: all of it, or only the part the person marked. */
  const read = async (crop) => {
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const { readText, extractIngredients } = await import('../lib/ocr.js');
      const raw = await readText(photo, setProgress, crop);
      // A marked part is the list itself, so there may be no "Ingredients:" heading to look for.
      const found = extractIngredients(raw);
      setText(found);
      if (!found) setError('No text could be read from that photo. Try again in better light, or type the ingredients.');
      setStep(2);
    } catch {
      setError('The photo could not be read. You can type the ingredients instead.');
      setStep(2);
    } finally {
      setBusy(false);
      setPhoto(null);
    }
  };

  /** Text copied from elsewhere, such as from a photo in the phone's own photo app. */
  const paste = async () => {
    let pasted = '';
    try { pasted = await navigator.clipboard.readText(); } catch { /* the phone said no, or has no such feature */ }
    if (pasted.trim()) {
      const { extractIngredients } = await import('../lib/label-text.js');
      setText(extractIngredients(pasted));
      setError('');
    } else {
      setError('Nothing could be pasted automatically. Press and hold in the box below and choose Paste.');
    }
    setStep(2);
  };

  const finish = () => {
    const serving = toNum(form.serving);
    const perServing = {
      sugars: toNum(form.sugars), addedSugars: null, sodiumMg: toNum(form.sodium), satFat: toNum(form.satFat),
      fiber: toNum(form.fiber), protein: form.isProtein ? toNum(form.protein) : null, kcal: form.isProtein ? toNum(form.kcal) : null, fat: null,
    };
    // The health score compares per 100 g, which needs the serving size.
    const per100 = Object.fromEntries(Object.entries(perServing).map(([k, v]) => [k, v === null || !serving ? null : (v / serving) * 100]));
    saveCustom({
      code, name: form.name.trim() || 'Product from label photo',
      // What the database knew that a label photo does not replace: brand, photo, categories.
      // Its allergen declarations are kept too, since they can only add a warning.
      brand: from?.brand || '', image: from?.image || '', quantity: from?.quantity || '',
      ingredientsText: text.trim(), ingredientsCount: null, novaGroup: null, additivesTags: [],
      allergensTags: from?.allergensTags || [], tracesTags: from?.tracesTags || [],
      labelsTags: from?.labelsTags || [], categoriesTags: from?.categoriesTags || [],
      per100, perServing, servingText: serving ? `${serving} ${form.kind === 'drink' ? 'ml' : 'g'}` : '',
      servingG: serving, kind: form.kind, isProtein: form.isProtein, source: 'label',
      // Set when this replaces a database entry, so it can be undone.
      corrects: known ? known.source || 'off' : existing?.corrects || null,
      // When it was saved, so that a shared copy can tell which of two versions is newer.
      savedAt: Date.now(),
    });
    go(`/product/${code}`);
  };

  const unit = form.kind === 'drink' ? 'ml' : 'g';
  const numbersNeedServing = !toNum(form.serving) && [form.sugars, form.sodium, form.satFat, form.fiber].some((v) => toNum(v) !== null) && form.kind !== 'powder';

  return (
    <div class="screen no-nav">
      <TopBar title="Label photo" onBack={step > 1 && !existing ? () => setStep(step - 1) : undefined} />
      <div class="steps" aria-hidden="true">{[1, 2, 3].map((i) => <i class={i <= step ? 'on' : ''} />)}</div>

      {step === 1 && (
        <div class="stack">
          <h2>{photo && !busy ? '1. Mark the ingredient list' : '1. Photo the ingredient list'}</h2>
          {/* Once a photo is chosen, the picture needs the room. */}
          {!photo && known && <p class="card" style={{ margin: 0 }}>You are correcting <b>{known.name || 'this product'}</b> on this phone. Its name and nutrition numbers are copied in for you to check. The food database itself is not changed.</p>}
          {!photo && <p class="muted">Fill the frame with the ingredients, keep the package flat, and avoid glare. A screenshot of the label works too. The photo is read on your phone and is not uploaded anywhere.</p>}
          {busy ? (
            <div class="card">
              <p>Reading the label… {Math.round(progress * 100)}%</p>
              <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
              <p class="muted small" style={{ margin: '8px 0 0' }}>The first photo takes longer while the reader loads.</p>
            </div>
          ) : photo ? (
            <MarkArea file={photo} onRead={read} onCancel={() => setPhoto(null)} />
          ) : (
            <div class="stack">
              <label class="btn primary block">
                Take a photo
                <input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
              </label>
              <label class="btn block">
                Choose from photos
                <input type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} />
              </label>
              <button class="btn block" onClick={paste}>Paste copied text</button>
              <button class="btn quiet block" onClick={() => { if (known && !text) setText(known.ingredientsText || ''); setStep(2); }}>{known ? 'Edit the ingredients by hand' : 'Type the ingredients instead'}</button>
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div class="stack">
          <h2>2. Check the text</h2>
          <p class="muted">Fix any misread words. Keep "contains" and "may contain" statements: the allergy check uses them.</p>
          {error && <p class="error">{error}</p>}
          <label class="field"><span>Ingredients</span>
            <textarea value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Peanuts, salt." />
          </label>
          <p class="muted small" style={{ margin: 0 }}>On an iPhone you can also press and hold in the box and choose Scan Text to read the label with the camera, or copy the text from a photo in the Photos app and paste it here.</p>
          <label class="field"><span>Product name <small>(optional)</small></span>
            <input type="text" value={form.name} onInput={set('name')} placeholder="Brand and product" />
          </label>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>What is it?</div>
            <Segmented label="Kind of product" value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind }))}
              options={[{ value: 'food', label: 'Food' }, { value: 'drink', label: 'Drink' }, { value: 'powder', label: 'Powder to mix' }]} />
          </div>
          <button class="btn primary block" disabled={!text.trim()} onClick={() => setStep(3)}>Next</button>
          {!existing && <button class="btn quiet block" onClick={() => setStep(1)}>Retake the photo</button>}
        </div>
      )}

      {step === 3 && (
        <div class="stack">
          <h2>3. Nutrition numbers</h2>
          <p class="muted">Copy these from the Nutrition Facts panel, per serving. You can skip this step: the score will then use processing, simplicity and additives only.</p>
          <div class="grid2">
            <label class="field"><span>Serving size ({unit})</span><input type="number" inputmode="decimal" min="0" value={form.serving} onInput={set('serving')} /></label>
            <label class="field"><span>Total sugars (g)</span><input type="number" inputmode="decimal" min="0" value={form.sugars} onInput={set('sugars')} /></label>
            <label class="field"><span>Sodium (mg)</span><input type="number" inputmode="decimal" min="0" value={form.sodium} onInput={set('sodium')} /></label>
            <label class="field"><span>Saturated fat (g)</span><input type="number" inputmode="decimal" min="0" value={form.satFat} onInput={set('satFat')} /></label>
            <label class="field"><span>Fiber (g)</span><input type="number" inputmode="decimal" min="0" value={form.fiber} onInput={set('fiber')} /></label>
          </div>
          {numbersNeedServing && <p class="error small">Add the serving size so the numbers can be compared fairly.</p>}
          <label class="check-row">
            <input type="checkbox" checked={form.isProtein} onChange={set('isProtein')} />
            <span><b style={{ fontWeight: 600 }}>This is a protein drink, powder, bar or snack</b> <span class="muted small">adds the protein rating</span></span>
          </label>
          {form.isProtein && (
            <div class="grid2">
              <label class="field"><span>Protein (g)</span><input type="number" inputmode="decimal" min="0" value={form.protein} onInput={set('protein')} /></label>
              <label class="field"><span>Calories</span><input type="number" inputmode="decimal" min="0" value={form.kcal} onInput={set('kcal')} /></label>
            </div>
          )}
          <button class="btn primary block" disabled={numbersNeedServing} onClick={finish}>See the score</button>
          <button class="btn quiet block" onClick={() => setStep(2)}>Back to the text</button>
        </div>
      )}
    </div>
  );
}
