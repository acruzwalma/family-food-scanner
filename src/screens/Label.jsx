import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, go, recall } from '../store.jsx';
import { Segmented, TopBar } from '../ui.jsx';
import { extractNutrition, hasPanel, isSettled } from '../lib/panel-text.js';
import { findByCode, sameCode } from '../lib/barcode.js';

const toNum = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const show = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 10) / 10));

const clamp = (v) => Math.max(0, Math.min(1, v));
// The marker the word check leaves where a line of a photo could not be read (see label-words.js).
// Kept here as well so that the big word list is only loaded when a photo is read.
const UNREADABLE = '[?]';
// The iPhone and iPad have a camera reader built into every text box.
const IPHONE = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

// The numbers a Nutrition Facts panel gives, and the form field each one fills.
const PANEL_FIELDS = { servingG: 'serving', kcal: 'kcal', fat: 'fat', satFat: 'satFat', sodiumMg: 'sodium', carbs: 'carbs', fiber: 'fiber', sugars: 'sugars', addedSugars: 'addedSugars', protein: 'protein' };

// How much the spot under the finger is enlarged while a box is drawn, and how big that view is.
const LOUPE = { zoom: 2.6, size: 132 };

/**
 * Shows the photo so one part of it can be marked with a dragged box: the ingredient list, or the
 * Nutrition Facts panel. Small print is hard to hit on a phone, so while the finger is down an
 * enlarged view of the spot under it is shown, out of the finger's way.
 */
function MarkArea({ file, what, onRead, onCancel, onCopy }) {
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
      {onCopy && <button class="btn block two-line" onClick={onCopy}>Copy the text from the photo<small>Uses the iPhone's own reader. More accurate.</small></button>}
      <button class="btn quiet block" onClick={onCancel}>Choose another photo</button>
    </div>
  );
}

const SIZES = [1, 2, 3];

/**
 * Shows the photo large, to be read by the phone itself: on an iPhone, pressing and holding on
 * print in a picture selects it as text, which can then be copied. That reader is far better than
 * the app's own, and the bigger the print on screen, the easier it is to select the right part.
 * The picture scrolls in its frame, and nothing here gets in the way of the press.
 */
function CopyFromPhoto({ file, onPaste, onBack }) {
  const [url, setUrl] = useState('');
  const [size, setSize] = useState(2);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return (
    <div class="stack">
      <ol class="copy-steps">
        <li><b>Press and hold</b> on the ingredients until some are selected.</li>
        <li>Drag the two handles to cover the whole list, then tap <b>Copy</b>.</li>
        {onPaste ? <li>Tap <b>Paste what I copied</b> below.</li> : <li>Go back and paste it where it belongs.</li>}
      </ol>
      <div class="toolbar" style={{ marginBottom: 0 }}>
        {SIZES.map((z) => <button class="toggle-chip" aria-pressed={String(size === z)} onClick={() => setSize(z)}>{z === 1 ? 'Whole photo' : `${z}× bigger`}</button>)}
      </div>
      <div class="photo-text">{url && <img src={url} alt="Your photo of the label" style={{ width: `${size * 100}%` }} />}</div>
      {onPaste && <button class="btn primary block" onClick={onPaste}>Paste what I copied</button>}
      <button class="btn quiet block" onClick={onBack}>{onPaste ? 'Back' : 'Back to the text'}</button>
    </div>
  );
}

export function Label({ code }) {
  const { custom, saveCustom, history } = useStore();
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
  const [step, setStep] = useState(existing ? 2 : 1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [text, setText] = useState(existing?.ingredientsText || '');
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
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value }));

  // What the word check did to the text that was read: words mended, stray letters dropped, words to check.
  const [mended, setMended] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [readFrom, setReadFrom] = useState('');
  const [noHeading, setNoHeading] = useState(false);
  // Came here to use the iPhone's own camera reader in the text box.
  const [scanHelp, setScanHelp] = useState(false);
  const [bigPreview, setBigPreview] = useState(false);
  // The photo shown large, for the phone's own reader: 'first' before any text, 'again' to fetch a missing part.
  const [copyView, setCopyView] = useState(null);
  // The text was just tidied on the way to the next step, and is waiting for a second look.
  const [tidied, setTidied] = useState(false);
  // Photos to keep with the product: the ones that were read, and one of the front if the person adds it.
  const [kept, setKept] = useState({});
  const [frontThumb, setFrontThumb] = useState('');
  const keep = (kind, file) => setKept((k) => ({ ...k, [kind]: file }));
  const onFront = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    if (!file) return;
    keep('front', file);
    try { const { thumbnail } = await import('../lib/photos.js'); setFrontThumb(await thumbnail(file)); } catch { setFrontThumb(''); }
  };
  // The Nutrition Facts panel: a photo of it waiting to be marked, the text of an ingredient photo
  // that showed the panel too, and what the last reading filled in.
  const [panelPhoto, setPanelPhoto] = useState(null);
  const [panelText, setPanelText] = useState('');
  const [filled, setFilled] = useState(null);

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
      const [{ readList, extractIngredients, findHeading }, { mendWords, assessReading, withMarkers, listLines }] = await Promise.all([import('../lib/ocr.js'), import('../lib/label-words.js')]);
      // A whole photo holds more than the list: the list's own lines are picked out before a reading is judged.
      const judge = (all) => assessReading(crop ? all : listLines(all));
      const { lines, picture } = await readList(photo, setProgress, crop, judge);
      keep('ingredients', photo);
      // The part of the photo that was read, shown beside the text so the two can be compared.
      setReadFrom(picture.toDataURL('image/jpeg', 0.8));
      const raw = lines.map((l) => l.text).join('\n');
      // A marked part is the list itself, so there may be no "Ingredients:" heading to look for.
      // With the word "Ingredients" not read, nothing shows that the list was read from its start: the
      // first line is often the hardest, and the reader can pass over it without a trace. So the start is marked.
      const headed = Boolean(findHeading(raw));
      const read = withMarkers(extractIngredients(judge(lines).text));
      const found = headed || !read || read.startsWith(UNREADABLE) ? read : `${UNREADABLE} ${read}`;
      const checked = mendWords(found);
      setText(checked.text);
      setMended({ ...checked, original: found });
      // With no heading in what was read, the top line of the box may have been missed.
      setNoHeading(!headed);
      // A whole photo, such as a screenshot of a shop page, often shows the Nutrition Facts as well.
      setPanelText(!crop && hasPanel(raw) ? raw : '');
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

  /**
   * Tidies typed, scanned or pasted text: keeps what follows the word "Ingredients", to the end of
   * that paragraph, and mends misread words. Scanned text often brings the Nutrition Facts or the
   * maker's address along. @returns {Promise<boolean>} whether anything changed
   */
  const checkWords = async () => {
    const [{ extractIngredients }, { mendWords }] = await Promise.all([import('../lib/label-text.js'), import('../lib/label-words.js')]);
    const checked = mendWords(extractIngredients(text) || text);
    // Spacing does not count as a change worth a second look.
    const bare = (t) => t.replace(/\s+/g, '');
    const changed = bare(checked.text) !== bare(text);
    setText(checked.text);
    setMended({ ...checked, original: text, trimmed: checked.text.length < text.trim().length - 20 });
    return changed;
  };
  /** Going on from the text: it is tidied first, every time, and if that changed it the person looks again. */
  const onward = async () => {
    setError('');
    if (mended && mended.text === text) return setStep(3);
    if (await checkWords()) return setTidied(true);
    return setStep(3);
  };

  /** Text copied from elsewhere, such as from a photo in the phone's own photo app. */
  const paste = async () => {
    let pasted = '';
    try { pasted = await navigator.clipboard.readText(); } catch { /* the phone said no, or has no such feature */ }
    if (pasted.trim()) {
      const [{ extractIngredients }, { mendWords }] = await Promise.all([import('../lib/label-text.js'), import('../lib/label-words.js')]);
      const found = extractIngredients(pasted);
      const checked = mendWords(found);
      setText(checked.text);
      setMended({ ...checked, original: found });
      setError('');
    } else {
      setError('Nothing could be pasted automatically. Press and hold in the box below and choose Paste.');
    }
    setStep(2);
  };

  /** Puts the numbers found in the text of a Nutrition Facts panel into the form, for the person to check. */
  const fill = (raw, secondReading = '') => {
    const { values, doubts, count, hardToRead } = extractNutrition(raw, secondReading);
    const read = Object.fromEntries(Object.entries(PANEL_FIELDS).filter(([key]) => values[key] !== null).map(([key, field]) => [field, show(values[key])]));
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
    // The photos go into the phone's picture store first, so the product can say which it has.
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
    saveCustom({
      code: saveAs, name: form.name.trim() || 'Product from label photo',
      // What the database knew that a label photo does not replace: brand, photo, categories.
      // Its allergen declarations are kept too, since they can only add a warning.
      // A photo of the front taken here stands in for the database's picture.
      brand: from?.brand || '', image: (photos.front && frontThumb) || from?.image || '', quantity: from?.quantity || '', photos,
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
    go(`/product/${saveAs}`);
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

  return (
    <div class="screen no-nav">
      <TopBar title="Label photo" onBack={step > 1 && !existing ? () => setStep(step - 1) : undefined} />
      <div class="steps" aria-hidden="true">{[1, 2, 3].map((i) => <i class={i <= step ? 'on' : ''} />)}</div>

      {step === 1 && (
        <div class="stack">
          <h2>{photo && !busy ? (copyView ? '1. Copy the ingredients' : '1. Mark the ingredients') : '1. Get the ingredients'}</h2>
          {/* Once a photo is chosen, the picture needs the room. */}
          {!photo && known && <p class="card" style={{ margin: 0 }}>You are correcting <b>{known.name || 'this product'}</b> on this phone. Its name and nutrition numbers are copied in for you to check. The food database itself is not changed.</p>}
          {!photo && <p class="muted" style={{ margin: 0 }}>Lay the package flat in good light. Nothing is uploaded.</p>}
          {busy ? (
            <div class="card">
              <p>Reading the label… {Math.round(progress * 100)}%</p>
              <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
              <p class="muted small" style={{ margin: '8px 0 0' }}>The first photo takes longer while the reader loads.</p>
            </div>
          ) : photo ? (
            copyView === 'first' ? (
            <CopyFromPhoto file={photo} onBack={() => setCopyView(null)} onPaste={async () => { keep('ingredients', photo); setCopyView(null); setReadFrom(''); await paste(); setPhoto(null); }} />
          ) : (
            <MarkArea file={photo} what="the ingredients" onRead={read} onCancel={() => setPhoto(null)} onCopy={IPHONE ? () => setCopyView('first') : null} />
          )
          ) : (
            <div class="stack">
              {IPHONE && (
                <button class="btn primary block two-line" onClick={() => { setScanHelp(true); setReadFrom(''); setStep(2); }}>
                  Scan with the iPhone camera
                  <small>Most accurate</small>
                </button>
              )}
              <label class={`btn block${IPHONE ? '' : ' primary'}`}>
                Take a photo
                <input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
              </label>
              <p class="other-ways">
                <label class="linkish">Choose a photo<input type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} /></label>
                <button class="linkish" onClick={paste}>Paste text</button>
                <button class="linkish" onClick={() => { if (known && !text) setText(known.ingredientsText || ''); setStep(2); }}>{known ? 'Edit by hand' : 'Type it'}</button>
              </p>
            </div>
          )}
        </div>
      )}

      {step === 2 && copyView === 'again' && kept.ingredients && (
        <div class="stack">
          <h2>2. Copy from the photo</h2>
          <CopyFromPhoto file={kept.ingredients} onBack={() => setCopyView(null)} />
        </div>
      )}

      {step === 2 && !(copyView === 'again' && kept.ingredients) && (
        <div class="stack">
          <h2>2. Check the ingredients</h2>
          <p class="muted" style={{ margin: 0 }}>Compare with the package and fix anything wrong. Keep the "contains" and "may contain" lines.</p>
          {error && <p class="error">{error}</p>}
          {scanHelp && !text.trim() && (
            <div class="card scan-help">
              <ol>
                <li>Tap in the <b>Ingredients</b> box, then tap it once more.</li>
                <li>Tap <b>AutoFill</b>, then <b>Scan Text</b>.</li>
                <li>Aim at the ingredients and tap <b>Insert</b>. Extra text around the list is fine.</li>
              </ol>
              <p class="muted small" style={{ margin: '8px 0 0' }}>No Scan Text under AutoFill? Go back, take a photo, and choose "Copy the text from the photo".</p>
            </div>
          )}
          {readFrom && (
            <figure class={`read-from${bigPreview ? ' big' : ''}`}>
              <button onClick={() => setBigPreview(!bigPreview)} aria-label={bigPreview ? 'Make the picture smaller' : 'Make the picture bigger'}><img src={readFrom} alt="The part of the photo that was read" /></button>
              <figcaption class="muted small">What was read. Tap to {bigPreview ? 'shrink' : 'enlarge'}.</figcaption>
            </figure>
          )}
          {IPHONE && kept.ingredients && <button class="btn block" onClick={() => setCopyView('again')}>See the photo large, to copy from it</button>}
          {gap && (
            <p class="card word-gap" role="alert" style={{ margin: 0 }}>
              <b>{gaps === 1 ? 'One place' : `${gaps} places`} could not be read</b>, marked <b>{UNREADABLE}</b> in the text. Replace {gaps === 1 ? 'it' : 'each'} with the words on the package, or delete it if nothing is missing there.
            </p>
          )}
          <label class="field"><span>Ingredients</span>
            <textarea value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Peanuts, salt." />
          </label>
          {noHeading && gap && readFrom && text.trimStart().startsWith(UNREADABLE) && <p class="muted small" style={{ margin: 0 }}>The first {UNREADABLE} is there because the word "Ingredients" was not read. Check the start of the list, then delete it.</p>}
          {text.trim() && !gap && (!mended || text !== mended.text) && <button class="btn block" onClick={checkWords}>Tidy up the text</button>}
          {scanHelp && text.trim() && (!mended || text !== mended.text) && <p class="muted small" style={{ margin: 0 }}>Extra text is fine: only what follows the word "Ingredients" is kept.</p>}
          {mended && mended.changes.length > 0 && text === mended.text && (
            <div class="card word-check" role="status">
              <p style={{ margin: 0 }}><b>{mended.changes.length} word{mended.changes.length === 1 ? '' : 's'} corrected.</b> <button class="linkish" onClick={() => { setText(mended.original); setMended({ ...mended, changes: [], removed: [], text: mended.original }); }}>Undo</button></p>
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
          {IPHONE && !scanHelp && gap && <p class="muted small" style={{ margin: 0 }}>Tip: tap in the box, tap once more, then AutoFill and Scan Text, to read a missing part with the camera.</p>}
          <label class="field"><span>Product name <small>(optional)</small></span>
            <input type="text" value={form.name} onInput={set('name')} placeholder="Brand and product" />
          </label>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>Photo of the front <small class="muted" style={{ fontWeight: 400 }}>(optional)</small></div>
            <div class="front-photo">
              {frontThumb && <img src={frontThumb} alt="The front of the package" />}
              <label class="btn">
                {kept.front ? 'Retake' : 'Take a photo'}
                <input type="file" accept="image/*" capture="environment" onChange={onFront} style={{ display: 'none' }} />
              </label>
              <label class="btn">
                Choose
                <input type="file" accept="image/*" onChange={onFront} style={{ display: 'none' }} />
              </label>
            </div>
            <p class="muted small" style={{ margin: '6px 0 0' }}>Shown as the product's picture. The label photos you read are kept with the product too. All of them stay on this phone.</p>
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>What is it?</div>
            <Segmented label="Kind of product" value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind }))}
              options={[{ value: 'food', label: 'Food' }, { value: 'drink', label: 'Drink' }, { value: 'powder', label: 'Powder to mix' }]} />
          </div>
          {tidied && mended && text === mended.text && (
            <p class="card word-check" role="status" style={{ margin: 0 }}>
              <b>{mended.trimmed ? 'Kept only the ingredient list' : 'Tidied the text'}.</b> Check it once more, then tap Next. <button class="linkish" onClick={() => { setText(mended.original); setMended(null); setTidied(false); }}>Undo</button>
            </p>
          )}
          <button class="btn primary block" disabled={!text.trim() || gap} onClick={onward}>Next</button>
          {!existing && <button class="btn quiet block" onClick={() => { setScanHelp(false); setStep(1); }}>{scanHelp ? 'Take a photo instead' : 'Retake the photo'}</button>}
        </div>
      )}

      {step === 3 && (
        <div class="stack">
          <h2>{panelPhoto && !busy ? '3. Mark the Nutrition Facts' : '3. Nutrition numbers'}</h2>
          {busy ? (
            <div class="card">
              <p>Reading the numbers… {Math.round(progress * 100)}%</p>
              <div class="progress"><i style={{ width: `${progress * 100}%` }} /></div>
            </div>
          ) : panelPhoto ? (
            <MarkArea file={panelPhoto} what="the Nutrition Facts, serving size included" onRead={readPanel} onCancel={() => setPanelPhoto(null)} />
          ) : (
            <div class="stack">
              <p class="muted" style={{ margin: 0 }}>These come from the Nutrition Facts panel, per serving. A photo of the panel can fill them in for you to check, or you can type them. You can skip this step: the score will then use processing and additives only.</p>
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
              <button class="btn primary block" disabled={numbersNeedServing} onClick={finish}>See the score</button>
              <button class="btn quiet block" onClick={() => setStep(2)}>Back to the text</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
