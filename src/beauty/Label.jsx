// The label editor for a beauty product. It works the way the food editor does: a picture of the
// product, a photo of the ingredient list that the app reads and that text can be copied from,
// the copied text pasted in, and a final list built from both. In place of the Nutrition Facts it
// has how the product is used and the active ingredients of a "Drug Facts" panel.
import { useEffect, useRef, useState } from 'preact/hooks';
import { back, go } from '../store.jsx';
import { TopBar, Segmented, Help } from '../ui.jsx';
import { MarkArea, PhotoToCopy } from '../screens/Label.jsx';
import { fetchBeautyProduct } from './obf.js';
import { guessUse, drugFactsKind } from './use.js';
import { useBeauty, loadBeauty, saveBeauty, recallBeauty, photoKey } from './state.js';
import './beauty.css';

const USE_OPTIONS = [
  { value: 'leaveOn', label: 'Left on' },
  { value: 'rinseOff', label: 'Rinsed off' },
  { value: 'lips', label: 'Lips' },
  { value: 'sprayPowder', label: 'Spray or powder' },
];
// The marker the word check leaves where a line of a photo could not be read. Kept here as well so
// that the big word list is only loaded when a photo is read or text is pasted.
const UNREADABLE = '[?]';
const blankActive = () => ({ name: '', percent: '' });

export function BeautyLabel({ code, focus = '' }) {
  const beauty = useBeauty();
  const isNew = code.startsWith('new-');
  const saved = beauty.custom[code];
  const known = saved ? null : recallBeauty(code) || null;
  const [from, setFrom] = useState(saved || known);
  const [form, setForm] = useState(() => ({
    name: from?.name || '', brand: from?.brand || '',
    actives: from?.actives && from.actives.length ? from.actives.map((a) => ({ name: a.name, percent: a.percent ?? '' })) : [],
    // The person's own choice, once made. Until then it follows the name.
    use: loadBeauty().uses[code] || '',
  }));
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const [loading, setLoading] = useState(!from && !isNew);
  const [error, setError] = useState('');

  // The final list, and the two readings it is built from: the app's own, and text the person
  // copied from the photo.
  const [text, setText] = useState(from?.ingredientsText || '');
  const [built, setBuilt] = useState(from?.ingredientsText || '');
  const [appText, setAppText] = useState('');
  const [pasted, setPasted] = useState('');
  const [source, setSource] = useState('');
  const [combo, setCombo] = useState(null);
  const [mended, setMended] = useState(null);
  const [reading, setReading] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [marking, setMarking] = useState(false);
  const [tidied, setTidied] = useState(false);
  const [saving, setSaving] = useState(false);
  // The label photos: `kept` is what is on show, `fresh` what was taken in this visit and is saved with the product.
  const [kept, setKept] = useState({});
  const fresh = useRef({});
  const keep = (kind, file) => { fresh.current[kind] = file; setKept((k) => ({ ...k, [kind]: file })); };
  const [panelReading, setPanelReading] = useState(false);
  const now = useRef({});
  const activesRef = useRef(null);

  // A product the database knows is the starting point for the person's own version of it.
  useEffect(() => {
    if (!loading) return undefined;
    const controller = new AbortController();
    fetchBeautyProduct(code, controller.signal)
      .then((p) => {
        if (!p) return;
        setFrom(p);
        setForm((f) => ({ ...f, name: f.name || p.name, brand: f.brand || p.brand }));
        setText((t) => t || p.ingredientsText);
        setBuilt((t) => t || p.ingredientsText);
      })
      .catch(() => { /* offline, or not in the database: the form starts empty */ })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [code]);

  // The photo of the list that was kept with the product, so its text can be copied again.
  useEffect(() => {
    if (!saved?.photos?.ingredients) return undefined;
    let live = true;
    import('../lib/photos.js').then(({ loadSavedPhoto }) => loadSavedPhoto(photoKey(code), 'ingredients')).then((blob) => { if (live && blob) setKept((k) => (k.ingredients ? k : { ...k, ingredients: blob })); }).catch(() => {});
    return () => { live = false; };
  }, [code]);

  // The person's own picture of the product. It belongs to the barcode, not to this edit: it is
  // saved the moment it is chosen, and a product needs no other change to have one.
  const picture = beauty.pictures[code] || '';
  const [pictureNote, setPictureNote] = useState('');
  const onFront = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const { thumbnail, shrink, savePhoto } = await import('../lib/photos.js');
      saveBeauty({ pictures: { ...loadBeauty().pictures, [code]: await thumbnail(file) } });
      await savePhoto(photoKey(code), 'front', await shrink(file));
      setPictureNote('Picture saved.');
    } catch { setPictureNote('The picture could not be saved.'); }
  };
  const removeFront = async () => {
    const { [code]: gone, ...rest } = loadBeauty().pictures;
    saveBeauty({ pictures: rest });
    try { const { deletePhoto } = await import('../lib/photos.js'); await deletePhoto(photoKey(code), 'front'); } catch { /* nothing was kept */ }
    setPictureNote('Picture removed.');
  };

  /** Builds the final list from the readings there are: with both, the copied text wins where they differ. */
  const rebuild = async (which, { app = appText, raw = pasted } = {}) => {
    const { buildBeautyList } = await import('./label.js');
    const made = buildBeautyList(app, raw, which);
    setText(made.text);
    setBuilt(made.text);
    setMended(made);
    setCombo(made.notes);
    setSource(made.use);
    setTidied(false);
  };
  // The person has changed the final list by hand: it is theirs, and is not rebuilt under them.
  const edited = text.trim() !== '' && text !== built;
  now.current = { edited, pasted };

  /** Reads the photo: all of it, or only the part the person marked. */
  const read = async (crop, file) => {
    setReading(true);
    setError('');
    setReadProgress(0);
    try {
      const { readBeautyList } = await import('./label.js');
      const { text: app } = await readBeautyList(file, setReadProgress, crop);
      setAppText(app);
      if (!app && !now.current.pasted.trim()) setError('The app could not read that photo. Copy the text from the photo yourself, or type it.');
      // The final list follows, unless the person has moved on or made it their own.
      if (app && !now.current.edited) await rebuild(undefined, { app, raw: now.current.pasted });
    } catch {
      if (!now.current.pasted.trim()) setError('The app could not read that photo. Copy the text from the photo yourself, or type it.');
    } finally {
      setReading(false);
    }
  };
  /** A photo is read straight away, all of it, while the person gets on with copying from it. */
  const onPhoto = (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    setError('');
    keep('ingredients', file);
    setAppText('');
    read(null, file);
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

  /** Tidies text the person typed or changed. @returns {Promise<boolean>} whether anything changed */
  const checkWords = async () => {
    const { tidyBeautyList } = await import('./label.js');
    const checked = tidyBeautyList(text);
    const bare = (t) => t.replace(/\s+/g, '');
    const changed = bare(checked.text) !== bare(text);
    setText(checked.text);
    setBuilt(checked.text);
    setMended({ ...checked, trimmed: checked.text.length < text.trim().length - 20 });
    return changed;
  };

  // The "Drug Facts" panel: a photo of it gives the active ingredients and their percentages.
  const onPanelPhoto = async (e) => {
    const file = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    setPanelReading(true); setError(''); setReadProgress(0);
    keep('panel', file);
    try {
      const { readActives } = await import('./label.js');
      const found = await readActives(file, setReadProgress);
      if (found.length) set({ actives: found });
      else setError('No active ingredients with a percentage were found in that photo. Type them from the box that starts "Active ingredients".');
    } catch {
      setError('The app could not read that photo. Type the active ingredients from the pack.');
    } finally {
      setPanelReading(false);
    }
  };
  const setActive = (at, patch) => set({ actives: form.actives.map((a, i) => (i === at ? { ...a, ...patch } : a)) });

  const guessed = guessUse(form.name);
  const use = form.use || guessed || '';
  const kind = drugFactsKind(form.name);
  const showActives = Boolean(kind) || form.actives.length > 0 || focus === 'actives';
  useEffect(() => { if (focus === 'actives' && !loading && activesRef.current) activesRef.current.scrollIntoView(); }, [loading]);

  const finish = async () => {
    // The label photos go into the phone's picture store first, so the product can say which it has.
    const photos = { ...(saved?.photos || {}) };
    if (Object.keys(fresh.current).length) {
      try {
        const { savePhoto, shrink } = await import('../lib/photos.js');
        for (const [kind, file] of Object.entries(fresh.current)) photos[kind] = await savePhoto(photoKey(code), kind, await shrink(file));
      } catch { /* the product is saved without its photos */ }
    }
    const state = loadBeauty();
    const actives = form.actives.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), percent: a.percent === '' ? null : Number(a.percent) }));
    const product = {
      code, name: form.name.trim(), brand: form.brand.trim(), ingredientsText: text.trim(), actives, photos,
      // What the database knew that a label does not replace.
      image: from?.image || '', quantity: from?.quantity || '', source: 'label', savedAt: Date.now(),
    };
    saveBeauty({ custom: { ...state.custom, [code]: product }, uses: { ...state.uses, [code]: use } });
    window.location.replace(`#/beauty/${code}`);
  };
  /** Saving: the text is tidied first, every time, and if that changed it the person looks again. */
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
      setSaving(false);
    }
  };
  /** Throws the person's version away and goes back to the database's entry. Their picture of the product stays. */
  const undoAll = async () => {
    try { const { deleteLabelPhotos } = await import('../lib/photos.js'); await deleteLabelPhotos(photoKey(code)); } catch { /* nothing was kept */ }
    const state = loadBeauty();
    const { [code]: gone, ...rest } = state.custom;
    saveBeauty({ custom: rest });
    go(isNew ? '/search' : `/beauty/${code}`);
  };

  // Marking a part of the photo takes the whole screen, and comes back to the same page.
  if (marking && kept.ingredients) {
    return (
      <div class="screen no-nav">
        <TopBar title="Mark the ingredients" onBack={() => setMarking(false)} />
        <MarkArea file={kept.ingredients} what="the ingredients" cancelLabel="Back to the label" onCancel={() => setMarking(false)}
          onRead={(box) => { setMarking(false); read(box, kept.ingredients); }} />
      </div>
    );
  }

  const gaps = text.split(UNREADABLE).length - 1;
  const gap = gaps > 0;
  const copiedWords = pasted.trim() ? pasted.trim().split(/\s+/).length : 0;
  const unsure = appText.split(UNREADABLE).length - 1;
  const builtFrom = { both: 'Built from both readings', pasted: 'From the copied text', app: "From the app's reading" }[source] || '';
  const canSave = form.name.trim() && text.trim() && use && !reading && !panelReading && !saving;
  const useName = (USE_OPTIONS.find((o) => o.value === use) || {}).label || 'not chosen';
  // Decided once, when the page opens: choosing how it is used must not fold the choices away under the finger.
  const startOpen = useRef(!use).current;

  return (
    <div class="screen no-nav editor">
      <div class="helped">
        <div style={{ flex: 1 }}><TopBar title={saved || known || from ? 'Edit label' : 'Add label'} onBack={() => back('/search')} /></div>
        <Help label="About this page">
          {saved ? <p>This is your own version of this product.</p> : from ? <p>This is what the database has for <b>{from.name || 'this product'}</b>. Change what is wrong and save.</p> : <p>Add what the label says.</p>}
          <p>Everything stays on this phone; the beauty database itself is not changed.</p>
        </Help>
      </div>

      <section class="stack tight">
        <div class="product-row">
          <label class="thumb empty add-picture" aria-label={picture ? 'Change the picture of the product' : 'Add a picture of the product'}>
            {picture ? <img src={picture} alt="" /> : <><span aria-hidden="true">📷</span><span class="small">Add photo</span></>}
            <input type="file" accept="image/*" capture="environment" onChange={onFront} style={{ display: 'none' }} />
          </label>
          <label class="field" style={{ flex: 1, margin: 0 }}><span>Name</span>
            <input type="text" value={form.name} onInput={(e) => set({ name: e.currentTarget.value })} placeholder="Product name" />
          </label>
        </div>
        {pictureNote && <p class="muted small" style={{ margin: 0 }} role="status">{pictureNote}</p>}
        <details class="fold" open={startOpen}>
          <summary><span>{useName} <small>· {form.brand.trim() || 'no brand'}{picture ? ' · picture' : ''}</small></span></summary>
          <div class="fold-body stack tight">
            <div>
              <div class="helped"><span style={{ fontWeight: 600, fontSize: '0.92rem' }}>How it is used</span>
                <Help label="Why the app asks how it is used"><p>The same ingredient counts much more in a product that stays on the skin than in one that is rinsed off.</p><p>The app reads it from the name where it can. Change it if it is wrong.</p></Help>
              </div>
              <div class="b-use"><Segmented label="How it is used" value={use} options={USE_OPTIONS} onChange={(value) => set({ use: value })} /></div>
              {!use && <p class="small muted" style={{ margin: '4px 0 0' }}>Choose one: the name does not say.</p>}
            </div>
            <label class="field" style={{ margin: 0 }}><span>Brand</span>
              <input type="text" value={form.brand} onInput={(e) => set({ brand: e.currentTarget.value })} />
            </label>
            <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
              <label class="linkish">Choose a picture from photos<input type="file" accept="image/*" onChange={onFront} style={{ display: 'none' }} /></label>
              {picture && <button class="linkish" onClick={removeFront}>Remove the picture</button>}
            </p>
          </div>
        </details>
      </section>

      <section class="edit-part stack tight">
        <div class="helped">
          <h2>Ingredients</h2>
          <Help label="How to add the ingredients">
            <p>Take a photo of the ingredient list. The app reads it; you check the final list.</p>
            <p><b>Most accurate:</b> pinch the photo bigger, press and hold on the print, drag the handles over the list, tap Copy, then tap "Paste copied text". A long list can be pasted in parts.</p>
            <p>With both, the copied text wins where they differ. A place neither could read is marked {UNREADABLE}.</p>
          </Help>
        </div>
        {error && <p class="error">{error}</p>}
        {!kept.ingredients ? (
          <div class="stack tight">
            <label class="btn primary block">
              Take a photo of the ingredients
              <input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
            </label>
            <p class="other-ways">
              <label class="linkish">Choose a photo<input type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} /></label>
              <button class="linkish" onClick={pasteIn}>Paste text</button>
            </p>
          </div>
        ) : (
          <>
            <PhotoToCopy file={kept.ingredients} />
            <div class="row" style={{ gap: '8px' }}>
              <button class="btn primary" style={{ flex: 1 }} onClick={pasteIn}>{pasted.trim() ? 'Paste the next part' : 'Paste copied text'}</button>
              <label class="btn" style={{ flex: 'none' }}>Retake<input type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} /></label>
            </div>
          </>
        )}
        {(kept.ingredients || pasted) && (
          <details class="fold">
            <summary><span>Copied text <small>· {copiedWords ? `${copiedWords} words` : 'none yet'}</small></span></summary>
            <div class="fold-body stack tight">
              <textarea class="paste-box" aria-label="Copied text" value={pasted} onInput={(e) => onPasted(e.currentTarget.value)} placeholder="Paste what you copied from the photo here." />
              {pasted && <p class="other-ways" style={{ justifyContent: 'flex-start' }}><button class="linkish" onClick={() => onPasted('')}>Clear</button></p>}
            </div>
          </details>
        )}
        {reading && (
          <div class="card app-read">
            <p style={{ margin: '0 0 8px' }}>Reading the photo… {Math.round(readProgress * 100)}%</p>
            <div class="progress"><i style={{ width: `${readProgress * 100}%` }} /></div>
          </div>
        )}
        {!reading && appText && (
          <details class="fold app-read">
            <summary><span>App's reading <small>· {unsure ? `unsure in ${unsure} place${unsure === 1 ? '' : 's'}` : 'nothing in doubt'}</small></span></summary>
            <div class="fold-body"><p class="small" style={{ margin: 0 }}>{appText}</p></div>
          </details>
        )}
        {!reading && !appText && fresh.current.ingredients && <p class="card app-read muted" style={{ margin: 0 }}>The app could not read the photo.</p>}
        {!reading && kept.ingredients && <p class="other-ways" style={{ justifyContent: 'flex-start' }}><button class="linkish" onClick={() => setMarking(true)}>Mark the list and read again</button></p>}

        <label class="field" style={{ margin: 0 }}><span>Final list <small>saved</small></span>
          <textarea class="final-list" aria-label="Ingredients" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Water, glycerin, …" />
        </label>
        {gap && (
          <p class="card word-gap" role="alert" style={{ margin: 0 }}>
            <b>{gaps === 1 ? 'One place' : `${gaps} places`} unclear</b>, marked <b>{UNREADABLE}</b>. Fix {gaps === 1 ? 'it' : 'them'} from the pack{kept.ingredients && !pasted.trim() ? ', or paste the copied text' : ''}.
          </p>
        )}
        {edited && (appText || pasted.trim()) && source && <p class="muted small" style={{ margin: 0 }}>You changed this list by hand, so it is no longer rebuilt. <button class="linkish" onClick={() => rebuild()}>Rebuild it</button></p>}
        {text.trim() && !gap && edited && <button class="btn block" onClick={checkWords}>Tidy up the text</button>}
        {mended && mended.changes.length > 0 && text === mended.text && (
          <details class="fold word-check" role="status">
            <summary><span>{mended.changes.length} word{mended.changes.length === 1 ? '' : 's'} corrected <small>· check {mended.changes.length === 1 ? 'it' : 'them'}</small></span></summary>
            <div class="fold-body">
              <ul class="word-changes">
                {mended.changes.slice(0, 12).map((c) => <li><s>{c.from}</s> <span aria-hidden="true">→</span> <b>{c.to}</b></li>)}
                {mended.changes.length > 12 && <li class="muted">and {mended.changes.length - 12} more</li>}
              </ul>
              <button class="linkish" onClick={() => { setText(mended.original); setBuilt(mended.original); setMended({ ...mended, changes: [], removed: [], text: mended.original }); }}>Undo the corrections</button>
            </div>
          </details>
        )}
        {mended && mended.doubts.filter((w) => text.includes(w)).length > 0 && (
          <p class="card word-doubts" role="status" style={{ margin: 0 }}>
            <b>Check these words:</b> {mended.doubts.filter((w) => text.includes(w)).slice(0, 15).join(', ')}{mended.doubts.filter((w) => text.includes(w)).length > 15 ? ' and more' : ''}
          </p>
        )}
        {!edited && appText && pasted.trim() && (
          <details class="fold built-from">
            <summary><span>{builtFrom}{source === 'both' && combo ? <small> · {combo.differences.length ? `differ in ${combo.differences.length} place${combo.differences.length === 1 ? '' : 's'}` : 'they agree'}{combo.added.length ? ', some added' : ''}</small> : null}</span></summary>
            <div class="fold-body stack tight">
              <div class="toolbar" style={{ marginBottom: 0 }} role="group" aria-label="Build the list from">
                {[['both', 'Both combined'], ['pasted', 'Copied text only'], ['app', "App's reading only"]].map(([id, label]) => (
                  <button class="toggle-chip" aria-pressed={String(source === id)} onClick={() => rebuild(id)}>{label}</button>
                ))}
              </div>
              {source === 'both' && combo && <p class="small" style={{ margin: 0 }}>They agree on {combo.agreed} word{combo.agreed === 1 ? '' : 's'}. Where they differ, the copied text is used unless it is no real word.</p>}
            </div>
          </details>
        )}
      </section>

      {showActives ? (
        <section class="edit-part stack tight" ref={activesRef}>
          <div class="helped">
            <h2>Active ingredients</h2>
            <Help label="About active ingredients"><p>Sunscreens, antiperspirants and dandruff shampoos print these in a separate "Drug Facts" box on the back, each with a percentage.</p><p>Without them a sunscreen's score is too kind.</p></Help>
          </div>
          <div class="card b-actives" style={{ marginBottom: 0 }}>
            {form.actives.map((a, at) => (
              <div class="row">
                <input type="text" aria-label={`Active ingredient ${at + 1}`} class="grow" value={a.name} placeholder="Zinc oxide" onInput={(e) => setActive(at, { name: e.currentTarget.value })} />
                <input type="number" inputmode="decimal" min="0" max="100" step="0.01" aria-label={`Percent of active ingredient ${at + 1}`} value={a.percent} placeholder="%" onInput={(e) => setActive(at, { percent: e.currentTarget.value })} />
                <button class="linkish" aria-label={`Remove active ingredient ${at + 1}`} onClick={() => set({ actives: form.actives.filter((_, i) => i !== at) })}>Remove</button>
              </div>
            ))}
            <p class="other-ways" style={{ justifyContent: 'flex-start' }}>
              <button class="linkish" onClick={() => set({ actives: [...form.actives, blankActive()] })}>+ Add {form.actives.length ? 'another' : 'one'}</button>
              <label class="linkish">Take a photo of the panel<input type="file" accept="image/*" capture="environment" onChange={onPanelPhoto} style={{ display: 'none' }} /></label>
            </p>
          </div>
          {panelReading && (
            <div class="card app-read">
              <p style={{ margin: '0 0 8px' }}>Reading the panel… {Math.round(readProgress * 100)}%</p>
              <div class="progress"><i style={{ width: `${readProgress * 100}%` }} /></div>
            </div>
          )}
        </section>
      ) : (
        <p class="other-ways" style={{ justifyContent: 'flex-start', marginTop: '14px' }}><button class="linkish" onClick={() => set({ actives: [blankActive()] })}>It has a Drug Facts panel</button></p>
      )}

      <div class="edit-part stack">
        {tidied && mended && text === mended.text && <p class="card word-check" role="status" style={{ margin: 0 }}><b>The text was tidied.</b> Look it over, then save.</p>}
        <button class="btn primary block" disabled={!canSave} onClick={save}>{saving ? 'Saving…' : 'Save and score'}</button>
        {!canSave && !reading && !saving && <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Needs a name, how it is used and the ingredients.</p>}
        {saved && <button class="btn quiet block" onClick={undoAll}>{isNew ? 'Remove this product' : "Remove my version and use the database's"}</button>}
        <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Kept on this phone only.</p>
      </div>
    </div>
  );
}
