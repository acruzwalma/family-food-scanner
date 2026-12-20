import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, go, recall } from '../store.jsx';
import { Segmented, TopBar } from '../ui.jsx';
import { extractNutrition, hasPanel, isSettled } from '../lib/panel-text.js';
import { findByCode, keyFor, sameCode } from '../lib/barcode.js';

const toNum = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const show = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 10) / 10));

const clamp = (v) => Math.max(0, Math.min(1, v));
// The marker the word check leaves where a line of a photo could not be read (see label-words.js).
// Kept here as well so that the big word list is only loaded when a photo is read.
const UNREADABLE = '[?]';

// The numbers a Nutrition Facts panel gives, and the form field each one fills.
const PANEL_FIELDS = { servingG: 'serving', kcal: 'kcal', fat: 'fat', satFat: 'satFat', sodiumMg: 'sodium', carbs: 'carbs', fiber: 'fiber', sugars: 'sugars', addedSugars: 'addedSugars', protein: 'protein' };

// How much the spot under the finger is enlarged while a box is drawn, and how big that view is.
const LOUPE = { zoom: 2.6, size: 132 };

/**
 * Shows the photo so one part of it can be marked with a dragged box: the ingredient list, or the
 * Nutrition Facts panel. Small print is hard to hit on a phone, so while the finger is down an
 * enlarged view of the spot under it is shown, out of the finger's way.
 */
function MarkArea({ file, what, onRead, onCancel, cancelLabel = 'Choose another photo' }) {
  const [url, setUrl] = useState('');
  const [box, setBox] = useState(null); // {x, y, w, h} as fractions of the picture
  const [loupe, setLoupe] = useState(null); // where the finger is, in pixels of the frame
  const frame = useRef(null);
  const from = useRef(null);

  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  const at = (e) => {
    const r = frame.current.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height), w: r.width, h: r.height };
  };
  const between = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const down = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    from.current = at(e);
    setLoupe(from.current);
    setBox(null);
  };
  const move = (e) => {
    if (!from.current) return;
    const now = at(e);
    setLoupe(now);
    setBox(between(from.current, now));
  };
  const up = (e) => {
    if (!from.current) return;
    const made = between(from.current, at(e));
    from.current = null;
    setLoupe(null);
    // A tap, or a sliver, is not a box.
    setBox(made.w > 0.05 && made.h > 0.02 ? made : null);
  };
  const pct = (v) => `${v * 100}%`;
  // The enlarged view sits above the finger, or below it near the top of the picture.
  const half = LOUPE.size / 2;
  const view = loupe && {
    left: Math.max(0, Math.min(loupe.w - LOUPE.size, loupe.x * loupe.w - half)),
    top: loupe.y * loupe.h > LOUPE.size + 40 ? loupe.y * loupe.h - LOUPE.size - 34 : loupe.y * loupe.h + 44,
    shiftX: -(loupe.x * loupe.w * LOUPE.zoom - half),
    shiftY: -(loupe.y * loupe.h * LOUPE.zoom - half),
  };

  return (
    <div class="stack">
      <p style={{ margin: 0 }}><b>Drag a box over {what}.</b> <span class="muted">It does not have to be exact.</span></p>
      <div class="mark-frame-wrap">
        <div class="mark-frame" ref={frame} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {url && <img src={url} alt="The photo you chose" draggable={false} />}
          {box && <div class="mark-box" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />}
          {view && url && (
            <div class="loupe" aria-hidden="true" style={{ left: `${view.left}px`, top: `${view.top}px`, width: `${LOUPE.size}px`, height: `${LOUPE.size}px` }}>
              <img src={url} alt="" draggable={false} style={{ width: `${loupe.w * LOUPE.zoom}px`, height: `${loupe.h * LOUPE.zoom}px`, transform: `translate(${view.shiftX}px, ${view.shiftY}px)` }} />
            </div>
          )}
        </div>
      </div>
      <button class="btn primary block" onClick={() => onRead(box)}>{box ? 'Read the marked part' : 'Read the whole photo'}</button>
      <button class="btn quiet block" onClick={onCancel}>{cancelLabel}</button>
    </div>
  );
}

const SIZES = [1, 2, 3];

/**
 * The photo, in a frame that scrolls, at up to three times the width of the screen. On an iPhone,
 * pressing and holding on print in a picture selects it as text, which can then be copied: the
 * phone's own reader, and far better than the app's. The bigger the print, the easier the right
 * part is to select, and nothing here gets in the way of the press.
 */
function PhotoToCopy({ file }) {
  const [url, setUrl] = useState('');
  const [size, setSize] = useState(2);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return (
    <div class="photo-copy">
      <div class="photo-text">{url && <img src={url} alt="Your photo of the label" style={{ width: `${size * 100}%` }} />}</div>
      <div class="toolbar" style={{ margin: '8px 0 0' }}>
        {SIZES.map((z) => <button class="toggle-chip" aria-pressed={String(size === z)} onClick={() => setSize(z)}>{z === 1 ? 'Whole photo' : `${z}× bigger`}</button>)}
      </div>
    </div>
  );
}

export function Label({ code }) {
  const { custom, saveCustom, removeCustom, history, pictures, setPicture, removePicture } = useStore();
  // A version the person already made, kept under whichever way the barcode was written then.
  const existing = findByCode(custom, code);
  // It is saved under that same code again, so that it is replaced and not kept twice.
  const saveAs = existing?.code || code;
  // Correcting a product the database already has: its name and numbers are the starting point.
  const known = existing ? null : recall(code) || history.find((h) => sameCode(h.code, code))?.product || null;
  const from = existing || known;
  const startValue = (key) => {
    const direct = from?.perServing?.[key];
    if (direct !== null && direct !== undefined) return direct;
    const per100 = from?.per100?.[key];
    return per100 !== null && per100 !== undefined && from?.servingG ? (per100 * from.servingG) / 100 : null;
  };
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  // The editor opens on what is saved now, whether that is the database's entry or the person's own.
  const [text, setText] = useState(from?.ingredientsText || '');
  // Whether the nutrition numbers were changed here: if not, they are saved exactly as they were.
  const [numbersTouched, setNumbersTouched] = useState(false);
  const [form, setForm] = useState(() => ({
    name: from?.name || '',
    kind: from?.kind || 'food',
    serving: show(from?.servingG),
    kcal: show(startValue('kcal')),
    fat: show(startValue('fat')),
    satFat: show(startValue('satFat')),
    sodium: show(startValue('sodiumMg')),
    carbs: show(startValue('carbs')),
    fiber: show(startValue('fiber')),
    sugars: show(startValue('sugars')),
    addedSugars: show(startValue('addedSugars')),
    protein: show(startValue('protein')),
    isProtein: Boolean(existing?.isProtein),
  }));
  const set = (key) => (e) => {
    const value = e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value;
    if (Object.values(PANEL_FIELDS).includes(key)) setNumbersTouched(true);
    setForm((f) => ({ ...f, [key]: value }));
  };

  // What the word check did to the text that was read: words mended, stray letters dropped, words to check.
  const [mended, setMended] = useState(null);
  // The two readings the final list is built from: the app's own, and text the person copied from the photo.
  const [appText, setAppText] = useState('');
  const [pasted, setPasted] = useState('');
  // Which of them the final list was last built from, the list as it was built, and what building it found.
  const [source, setSource] = useState('');
  const [built, setBuilt] = useState(from?.ingredientsText || '');
  const [combo, setCombo] = useState(null);
  const [reading, setReading] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  // The photo shown for a box to be drawn on it, when the reading of the whole photo was not enough.
  const [marking, setMarking] = useState(false);
  // The step on show and the latest text, for work that finishes later (a reading takes seconds).
  const now = useRef({});
  // The text was just tidied on the way to the next step, and is waiting for a second look.
  const [tidied, setTidied] = useState(false);
  // The label photos that were read, kept with the product when it is saved.
  const [kept, setKept] = useState({});
  const keep = (kind, file) => setKept((k) => ({ ...k, [kind]: file }));
  // The person's own picture of the product. It belongs to the barcode, not to this edit: it is saved
  // the moment it is chosen, and a product needs no other change to have one.
  const pictureKey = keyFor(pictures, code);
  const picture = (pictures || {})[pictureKey] || '';
  const [pictureNote, setPictureNote] = useState('');
  const onFront = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    try {
      const { thumbnail, shrink, savePhoto } = await import('../lib/photos.js');
      setPicture(pictureKey, await thumbnail(file));
      await savePhoto(pictureKey, 'front', await shrink(file));
      setPictureNote('Picture saved.');
    } catch { setPictureNote('The picture could not be saved.'); }
  };
  const removeFront = async () => {
    removePicture(pictureKey);
    try { const { deletePhoto } = await import('../lib/photos.js'); await deletePhoto(pictureKey, 'front'); } catch { /* nothing was kept */ }
    setPictureNote('Picture removed.');
  };
  // The Nutrition Facts panel: a photo of it waiting to be marked, the text of an ingredient photo
  // that showed the panel too, and what the last reading filled in.
  const [panelPhoto, setPanelPhoto] = useState(null);
  const [panelText, setPanelText] = useState('');
  const [filled, setFilled] = useState(null);

  /**
   * Builds the final list from the readings there are. With both, they are compared word for word:
   * the copied text wins where they disagree, the app's reading fills in what the selection missed,
   * and a word that is still not a real one is put right by the list of ingredient words.
   * @param {'both'|'pasted'|'app'} [from] which to use; by default, whatever there is
   */
  const rebuild = async (from, { app = appText, raw = pasted } = {}) => {
    const [{ extractIngredients, findHeading }, { mendWords }, { mergeReadings }] = await Promise.all([import('../lib/label-text.js'), import('../lib/label-words.js'), import('../lib/label-merge.js')]);
    const copied = raw.trim() ? extractIngredients(raw) || raw.trim() : '';
    const use = from || (copied && app ? 'both' : copied ? 'pasted' : 'app');
    let notes = null;
    let base = use === 'app' ? app : copied;
    if (use === 'both') {
      notes = mergeReadings(copied, app, { pastedFromStart: Boolean(findHeading(raw)) });
      base = notes.text;
    }
    const checked = mendWords(base);
    setText(checked.text);
    setBuilt(checked.text);
    setMended({ ...checked, original: base });
    setCombo(notes);
    setSource(use);
    setTidied(false);
  };
  // The person has changed the final list by hand: it is theirs, and is not rebuilt under them.
  const edited = text.trim() !== '' && text !== built;
  now.current = { edited, pasted };

  /** A photo is read straight away, all of it, while the person gets on with the next screen. */
  const onPhoto = (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    setError('');
    keep('ingredients', file);
    setAppText('');
    read(null, file);
  };

  /** Reads the photo: all of it, or only the part the person marked. */
  const read = async (crop, file) => {
    setReading(true);
    setError('');
    setReadProgress(0);
    try {
      const [{ readList, extractIngredients, findHeading }, { mendWords, assessReading, withMarkers, listLines, settleList }] = await Promise.all([import('../lib/ocr.js'), import('../lib/label-words.js')]);
      // A whole photo holds more than the list: the list's own lines are picked out before a reading is judged.
      const judge = (all) => assessReading(crop ? all : listLines(all));
      const { lines } = await readList(file, setReadProgress, crop, judge);
      const raw = lines.map((l) => l.text).join('\n');
      const verdict = judge(lines);
      const headed = Boolean(findHeading(raw));
      // A long list with only a spot or two in doubt is taken as read; one with more keeps its marks.
      const { text: list, sure } = settleList(withMarkers(extractIngredients(verdict.text)), withMarkers(extractIngredients(verdict.plain)));
      // With the word "Ingredients" not read, nothing shows that the list was read from its start: the
      // first line is often the hardest, and the reader can pass over it without a trace. So the start
      // is marked, unless the reading was sure of itself throughout.
      const found = headed || sure || !list || list.startsWith(UNREADABLE) ? list : `${UNREADABLE} ${list}`;
      const app = mendWords(found).text;
      setAppText(app);
      // A whole photo, such as a screenshot of a shop page, often shows the Nutrition Facts as well.
      setPanelText(!crop && hasPanel(raw) ? raw : '');
      if (!app && !now.current.pasted.trim()) setError('The app could not read that photo. Copy the text from the photo yourself, or type it.');
      // The final list follows, unless the person has moved on or made it their own.
      if (app && !now.current.edited) await rebuild(undefined, { app, raw: now.current.pasted });
    } catch {
      if (!now.current.pasted.trim()) setError('The app could not read that photo. Copy the text from the photo yourself, or type it.');
    } finally {
      setReading(false);
    }
  };

  /** The copied text changed: by typing, by the phone's own Paste, or by the button. */
  const onPasted = (raw) => {
    setPasted(raw);
    if (!edited) rebuild(undefined, { raw });
  };
  const pasteIn = async () => {
    let got = '';
    try { got = await navigator.clipboard.readText(); } catch { /* the phone said no, or has no such feature */ }
    if (!got.trim()) return setError('Nothing could be pasted automatically. Press and hold in the box and choose Paste.');
    setError('');
    // A list copied in several selections: each paste is added after the last, not put in its place.
    const { appendCopied } = await import('../lib/label-text.js');
    return onPasted(appendCopied(now.current.pasted, got));
  };

  /**
   * Tidies text the person typed or changed: keeps what follows the word "Ingredients", to the end
   * of that paragraph, and mends misread words. @returns {Promise<boolean>} whether anything changed
   */
  const checkWords = async () => {
    const [{ extractIngredients }, { mendWords }] = await Promise.all([import('../lib/label-text.js'), import('../lib/label-words.js')]);
    const checked = mendWords(extractIngredients(text) || text);
    // Spacing does not count as a change worth a second look.
    const bare = (t) => t.replace(/\s+/g, '');
    const changed = bare(checked.text) !== bare(text);
    setText(checked.text);
    setBuilt(checked.text);
    setMended({ ...checked, original: text, trimmed: checked.text.length < text.trim().length - 20 });
    return changed;
  };
  /** Saving: the text is tidied first, every time, and if that changed it the person looks again. */
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return undefined;
    setError('');
    setSaving(true);
    try {
      if (text.trim() && !(mended && mended.text === text) && text !== (from?.ingredientsText || '')) {
        if (await checkWords()) return setTidied(true);
      }
      return await finish();
    } finally {
      // Keeping the photos takes a moment: a second tap in that moment must not save twice.
      setSaving(false);
    }
  };
  /** Text copied before the editor was opened, such as from a photo in the phone's own photo app. */
  const paste = () => pasteIn();

  /** Puts the numbers found in the text of a Nutrition Facts panel into the form, for the person to check. */
  const fill = (raw, secondReading = '') => {
    const { values, doubts, count, hardToRead } = extractNutrition(raw, secondReading);
    const read = Object.fromEntries(Object.entries(PANEL_FIELDS).filter(([key]) => values[key] !== null).map(([key, field]) => [field, show(values[key])]));
    setNumbersTouched(true);
    setForm((f) => ({ ...f, ...read }));
    setFilled({
      count, hardToRead,
      noServing: values.servingG === null,
      // A doubt belongs to the number as it was read: once the person changes it, it is theirs.
      doubts: Object.fromEntries(Object.entries(doubts).map(([key, why]) => [PANEL_FIELDS[key], { why, value: read[PANEL_FIELDS[key]] }])),
    });
  };

  const onPanelPhoto = (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (file) { setError(''); setPanelPhoto(file); }
  };

  const readPanel = async (crop) => {
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const { readPanel } = await import('../lib/ocr.js');
      const { first, second } = await readPanel(panelPhoto, setProgress, crop, isSettled);
      keep('panel', panelPhoto);
      fill(first, second);
    } catch {
      setError('The photo could not be read. You can type the numbers instead.');
    } finally {
      setBusy(false);
      setPanelPhoto(null);
    }
  };

  const pastePanel = async () => {
    let pasted = '';
    try { pasted = await navigator.clipboard.readText(); } catch { /* the phone said no, or has no such feature */ }
    if (pasted.trim()) { setError(''); fill(pasted); } else setError('Nothing could be pasted. Copy the text of the Nutrition Facts panel first, for example from a photo in the Photos app.');
  };

  const finish = async () => {
    // The label photos go into the phone's picture store first, so the product can say which it has.
    const photos = { ...(existing?.photos || {}) };
    if (Object.keys(kept).length) {
      try {
        const { savePhoto, shrink } = await import('../lib/photos.js');
        for (const [kind, file] of Object.entries(kept)) photos[kind] = await savePhoto(saveAs, kind, await shrink(file));
      } catch { /* the product is saved without its photos */ }
    }
    const serving = toNum(form.serving);
    const perServing = {
      kcal: toNum(form.kcal), fat: toNum(form.fat), satFat: toNum(form.satFat), sodiumMg: toNum(form.sodium), carbs: toNum(form.carbs),
      fiber: toNum(form.fiber), sugars: toNum(form.sugars), addedSugars: toNum(form.addedSugars), protein: toNum(form.protein),
    };
    // The health score compares per 100 g, which needs the serving size.
    const per100 = Object.fromEntries(Object.entries(perServing).map(([k, v]) => [k, v === null || !serving ? null : (v / serving) * 100]));
    // Numbers that were not touched here are kept exactly as they were. The form shows them per
    // serving, and an entry that only has them per 100 g would lose them on the way through it.
    const numbers = numbersTouched || !from
      ? { per100, perServing, servingText: serving ? `${serving} ${form.kind === 'drink' ? 'ml' : 'g'}` : '', servingG: serving }
      : { per100: from.per100 || {}, perServing: from.perServing || {}, servingText: from.servingText || '', servingG: from.servingG ?? null };
    // The same goes for what the database worked out from an ingredient list that was left as it was.
    const sameList = Boolean(from) && text.trim() === (from.ingredientsText || '').trim();
    saveCustom({
      code: saveAs, name: form.name.trim() || from?.name || 'Product from its label',
      // What the database knew that a label does not replace: brand, photo, categories.
      // Its allergen declarations are kept too, since they can only add a warning.
      brand: from?.brand || '', image: from?.image || '', quantity: from?.quantity || '', photos,
      ingredientsText: text.trim(),
      ingredientsCount: sameList ? from.ingredientsCount ?? null : null, novaGroup: sameList ? from.novaGroup ?? null : null, additivesTags: sameList ? from.additivesTags || [] : [],
      allergensTags: from?.allergensTags || [], tracesTags: from?.tracesTags || [],
      labelsTags: from?.labelsTags || [], categoriesTags: from?.categoriesTags || [],
      ...numbers, kind: form.kind, isProtein: form.isProtein, source: 'label',
      // Set when this replaces a database entry, so it can be undone.
      corrects: known ? known.source || 'off' : existing?.corrects || null,
      // When it was saved, so that a shared copy can tell which of two versions is newer.
      savedAt: Date.now(),
    });
    go(`/product/${saveAs}`);
  };
  /** Throws the person's version away and goes back to the database's entry. Their picture of the product stays. */
  const undoAll = async () => {
    try { const { deleteLabelPhotos } = await import('../lib/photos.js'); await deleteLabelPhotos(saveAs); } catch { /* nothing was kept */ }
    removeCustom(saveAs);
    go(`/product/${code}`);
  };

  const gaps = text.split(UNREADABLE).length - 1;
  const gap = gaps > 0;
  const unit = form.kind === 'drink' ? 'ml' : 'g';
  const numbersNeedServing = !toNum(form.serving) && Object.values(PANEL_FIELDS).some((k) => k !== 'serving' && toNum(form[k]) !== null) && form.kind !== 'powder';
  const doubtAbout = (k) => (filled?.doubts?.[k] && filled.doubts[k].value === form[k] ? filled.doubts[k].why : '');
  const doubtCount = Object.keys(filled?.doubts || {}).filter(doubtAbout).length;
  const numberField = (k, label) => (
    <label class={`field${doubtAbout(k) ? ' doubt' : ''}`}><span>{label}</span>
      <input type="number" inputmode="decimal" min="0" value={form[k]} onInput={set(k)} />
      {doubtAbout(k) && <small class="field-doubt">Check this: {doubtAbout(k)}.</small>}
    </label>
  );

  // Marking a part of a photo takes the whole screen, and comes back to the same page.
  if (marking && kept.ingredients) {
    return (
      <div class="screen no-nav">
        <TopBar title="Mark the ingredients" onBack={() => setMarking(false)} />
        <MarkArea file={kept.ingredients} what="the ingredients" cancelLabel="Back to the label" onCancel={() => setMarking(false)}
          onRead={(box) => { setMarking(false); read(box, kept.ingredients); }} />
      </div>
    );
  }
  if (panelPhoto && !busy) {
    return (
      <div class="screen no-nav">
        <TopBar title="Mark the Nutrition Facts" onBack={() => setPanelPhoto(null)} />
        <MarkArea file={panelPhoto} what="the Nutrition Facts, serving size included" cancelLabel="Back to the label" onRead={readPanel} onCancel={() => setPanelPhoto(null)} />
      </div>
    );
  }

  return (
    <div class="screen no-nav">
      <TopBar title={from ? 'Edit label' : 'Add label'} />
      <p class="muted" style={{ margin: '0 0 4px' }}>
        {known ? <>This is what the database has for <b>{known.name || 'this product'}</b>. Change what is wrong and save. </> : existing ? 'This is your own version of this product. ' : 'Add what the label says. '}
        Everything stays on this phone{known || existing?.corrects ? '; the food database itself is not changed' : ''}.
      </p>

      <section class="edit-part stack tight">
        <h2>Product</h2>
        <div class="front-photo">
          {picture && <img src={picture} alt="Your picture of the product" />}
          <label class="btn">
            {picture ? 'Retake' : 'Take a picture'}
            <input type="file" accept="image/*" capture="environment" onChange={onFront} style={{ display: 'none' }} />
          </label>
          <label class="btn">
            Choose
            <input type="file" accept="image/*" onChange={onFront} style={{ display: 'none' }} />
          </label>
          {picture && <button class="btn quiet" onClick={removeFront}>Remove</button>}
        </div>
        <p class="muted small" style={{ margin: 0 }} role="status">{pictureNote || 'The product\'s picture. It is saved as soon as you choose it.'}</p>
        <label class="field"><span>Name</span>
          <input type="text" value={form.name} onInput={set('name')} placeholder="Brand and product" />
        </label>
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>What is it?</div>
          <Segmented label="Kind of product" value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind }))}
            options={[{ value: 'food', label: 'Food' }, { value: 'drink', label: 'Drink' }, { value: 'powder', label: 'Powder to mix' }]} />
        </div>
      </section>

      <section class="edit-part stack tight">
        <h2>Ingredients</h2>
        {error && <p class="error">{error}</p>}
        {!kept.ingredients ? (
          <div class="stack tight">
            <label class="btn primary block">
              Take a photo of the ingredients
              <input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
            </label>
            <p class="other-ways">
              <label class="linkish">Choose a photo<input type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} /></label>
              <button class="linkish" onClick={paste}>Paste text</button>
            </p>
            <p class="muted small" style={{ margin: 0 }}>Or type in the box below. Lay the package flat in good light for a photo.</p>
          </div>
        ) : (
          <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
            <label class="linkish">Retake the photo<input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} /></label>
            <label class="linkish">Choose another<input type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} /></label>
          </p>
        )}
        {kept.ingredients && (
          <section class="stack tight">
            <h3 class="part">The photo</h3>
            <PhotoToCopy file={kept.ingredients} />
            <p class="muted small" style={{ margin: 0 }}>To copy the list yourself: press and hold on the print, drag the handles over the list, and tap Copy.</p>
          </section>
        )}

        {(kept.ingredients || pasted) && (
          <section class="stack tight">
            <h3 class="part">Copied text <small>optional, and the most accurate</small></h3>
            <textarea class="paste-box" aria-label="Copied text" value={pasted} onInput={(e) => onPasted(e.currentTarget.value)} placeholder="Paste what you copied from the photo here. A long list can be copied and pasted in parts." />
            <div class="row" style={{ gap: 8 }}>
              <button class="btn" onClick={pasteIn}>{pasted.trim() ? 'Paste the next part' : 'Paste'}</button>
              {pasted && <button class="btn quiet" onClick={() => onPasted('')}>Clear</button>}
            </div>
          </section>
        )}

        {(reading || appText || kept.ingredients) && (
          <section class="stack tight">
            <h3 class="part">What the app read</h3>
            {reading ? (
              <div class="card app-read">
                <p style={{ margin: '0 0 8px' }}>Reading the photo… {Math.round(readProgress * 100)}%</p>
                <div class="progress"><i style={{ width: `${readProgress * 100}%` }} /></div>
              </div>
            ) : appText ? (
              <details class="card app-read">
                <summary>{appText.includes(UNREADABLE) ? `Unsure in ${appText.split(UNREADABLE).length - 1} place${appText.split(UNREADABLE).length === 2 ? '' : 's'}, marked ${UNREADABLE}` : 'Read with nothing in doubt'} <span class="muted">· show</span></summary>
                <p class="small" style={{ margin: '8px 0 0' }}>{appText}</p>
              </details>
            ) : (
              <p class="card app-read muted" style={{ margin: 0 }}>Nothing could be read from the photo.</p>
            )}
            {!reading && kept.ingredients && <p class="other-ways" style={{ justifyContent: 'flex-start' }}><button class="linkish" onClick={() => setMarking(true)}>Mark the list and read again</button></p>}
          </section>
        )}

        <section class="stack tight">
          <h3 class="part">Final list <small>this is what is saved</small></h3>
          {appText && pasted.trim() && (
            <div class="toolbar" style={{ marginBottom: 0 }} role="group" aria-label="Build the list from">
              {[['both', 'Both combined'], ['pasted', 'Copied text only'], ['app', "App's reading only"]].map(([id, label]) => (
                <button class="toggle-chip" aria-pressed={String(source === id && !edited)} onClick={() => { if (!edited || window.confirm('Replace the changes you made to the list?')) rebuild(id); }}>{label}</button>
              ))}
            </div>
          )}
          <textarea aria-label="Ingredients" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Peanuts, salt." />
          {edited && (appText || pasted.trim()) && source && <p class="muted small" style={{ margin: 0 }}>You have changed this list by hand, so it is no longer rebuilt for you. <button class="linkish" onClick={() => rebuild()}>Rebuild it</button></p>}
          {!edited && source === 'both' && combo && (
            <div class="card word-check" role="status">
              <p style={{ margin: 0 }}><b>Built from both readings.</b> They agree on {combo.agreed} word{combo.agreed === 1 ? '' : 's'}.{combo.differences.length > 0 && ` They differ in ${combo.differences.length} place${combo.differences.length === 1 ? '' : 's'}: check ${combo.differences.length === 1 ? 'it' : 'these'} against the package.`}</p>
              {combo.differences.length > 0 && (
                <ul class="differences">
                  {combo.differences.slice(0, 8).map((d) => (
                    <li><span class="muted">Copied:</span> <b class={d.used === 'pasted' ? 'used' : ''}>{d.pasted}</b> <span class="muted">· App:</span> <b class={d.used === 'app' ? 'used' : ''}>{d.app}</b></li>
                  ))}
                  {combo.differences.length > 8 && <li class="muted">and {combo.differences.length - 8} more</li>}
                </ul>
              )}
              {combo.added.length > 0 && <p style={{ margin: '8px 0 0' }}><b>Added from the app's reading</b>, as the copied text did not have it: {combo.added.map((a) => `"${a}"`).join('; ')}</p>}
            </div>
          )}
          {gap && (
            <p class="card word-gap" role="alert" style={{ margin: 0 }}>
              <b>{gaps === 1 ? 'One place' : `${gaps} places`} could not be read</b>, marked <b>{UNREADABLE}</b>. Replace {gaps === 1 ? 'it' : 'each'} with the words on the package, or delete it if nothing is missing there.{kept.ingredients && !pasted.trim() ? ' Or copy the list from the photo above and paste it in.' : ''}
            </p>
          )}
          {text.trim() && !gap && edited && <button class="btn block" onClick={checkWords}>Tidy up the text</button>}
          {mended && mended.changes.length > 0 && text === mended.text && (
            <div class="card word-check" role="status">
              <p style={{ margin: 0 }}><b>{mended.changes.length} word{mended.changes.length === 1 ? '' : 's'} corrected to the closest ingredient.</b> <button class="linkish" onClick={() => { setText(mended.original); setBuilt(mended.original); setMended({ ...mended, changes: [], removed: [], text: mended.original }); }}>Undo</button></p>
              <ul class="word-changes">
                {mended.changes.slice(0, 12).map((c) => <li><s>{c.from}</s> <span aria-hidden="true">→</span> <b>{c.to}</b></li>)}
                {mended.changes.length > 12 && <li class="muted">and {mended.changes.length - 12} more</li>}
              </ul>
            </div>
          )}
          {mended && mended.doubts.filter((w) => text.includes(w)).length > 0 && (
            <p class="card word-doubts" role="status" style={{ margin: 0 }}>
              <b>Check these words:</b> {mended.doubts.filter((w) => text.includes(w)).slice(0, 15).join(', ')}{mended.doubts.filter((w) => text.includes(w)).length > 15 ? ' and more' : ''}
            </p>
          )}
        </section>

      </section>

      <section class="edit-part stack tight">
        <h2>Nutrition facts</h2>
        {busy && (
          <div class="card">
            <p>Reading the numbers… {Math.round(progress * 100)}%</p>
            <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
          </div>
        )}
        <div class="stack">
          <p class="muted" style={{ margin: 0 }}>Per serving, from the Nutrition Facts panel. A photo of the panel can fill them in for you to check, or you can type them. Left empty, the score uses processing and additives only.</p>
          {panelText && !filled && (
            <div class="card" style={{ margin: 0 }}>
              <p style={{ margin: '0 0 10px' }}>The photo you used also shows the Nutrition Facts.</p>
              <button class="btn primary block" onClick={() => fill(panelText)}>Fill in the numbers from it</button>
            </div>
          )}
          <div class="grid2">
            <label class="btn">
              Photo the panel
              <input type="file" accept="image/*" capture="environment" onChange={onPanelPhoto} style={{ display: 'none' }} />
            </label>
            <label class="btn">
              Choose a photo
              <input type="file" accept="image/*" onChange={onPanelPhoto} style={{ display: 'none' }} />
            </label>
          </div>
          <button class="btn quiet block" onClick={pastePanel}>Paste copied text of the panel</button>
          {error && <p class="error">{error}</p>}
          {filled && filled.count === 0 && <p class="error">No nutrition numbers could be read. Try again with only the panel marked, or type the numbers.</p>}
          {filled && filled.count > 0 && (
            <p class="card panel-read" role="status" style={{ margin: 0 }}>
              <b>{filled.count} number{filled.count === 1 ? '' : 's'} filled in.</b>{' '}
              {filled.hardToRead
                ? 'That is only a few, so the photo was hard to read. Check every number, or try again with a sharper photo of the panel alone.'
                : `Check each one against the label before you go on.${doubtCount > 0 ? ` ${doubtCount} ${doubtCount === 1 ? 'is' : 'are'} marked: look at ${doubtCount === 1 ? 'that one' : 'those'} first.` : ''}`}
              {filled.noServing && ' The serving size was not read, so add it.'}
            </p>
          )}
          <div class="grid2">
            {numberField('serving', `Serving size (${unit})`)}
            {numberField('kcal', 'Calories')}
            {numberField('fat', 'Total fat (g)')}
            {numberField('satFat', 'Saturated fat (g)')}
            {numberField('sodium', 'Sodium (mg)')}
            {numberField('carbs', 'Total carbohydrate (g)')}
            {numberField('fiber', 'Fiber (g)')}
            {numberField('sugars', 'Total sugars (g)')}
            {numberField('addedSugars', 'Added sugars (g)')}
            {numberField('protein', 'Protein (g)')}
          </div>
          {numbersNeedServing && <p class="error small">Add the serving size so the numbers can be compared fairly.</p>}
          <label class="check-row">
            <input type="checkbox" checked={form.isProtein} onChange={set('isProtein')} />
            <span><b style={{ fontWeight: 600 }}>This is a protein drink, powder, bar or snack</b> <span class="muted small">adds the protein rating</span></span>
          </label>
        </div>
      </section>

      <div class="stack" style={{ marginTop: 16 }}>
        {tidied && mended && text === mended.text && (
          <p class="card word-check" role="status" style={{ margin: 0 }}>
            <b>{mended.trimmed ? 'Kept only the ingredient list' : 'Tidied the ingredients'}.</b> Check them once more, then tap Save. <button class="linkish" onClick={() => { setText(mended.original); setBuilt(mended.original); setMended(null); setTidied(false); }}>Undo</button>
          </p>
        )}
        {gap && <p class="muted small" style={{ margin: 0 }}>Replace or delete each {UNREADABLE} in the ingredients before saving.</p>}
        <button class="btn primary block" disabled={saving || gap || numbersNeedServing || reading || busy || (!text.trim() && !from)} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
        {existing?.corrects && <p class="other-ways"><button class="linkish" onClick={undoAll}>Undo my changes and use the database entry</button></p>}
      </div>
    </div>
  );
}
