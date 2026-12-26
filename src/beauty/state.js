// What the beauty section remembers on this phone. It is kept apart from the food app's own
// storage, so nothing here can disturb it.
import { useEffect, useState } from 'preact/hooks';
import { supplementsOn } from '../supplements/state.js';

const KEY = 'family-food-scanner.beauty.v1';
const CHANGED = 'beauty-state-changed';

// The sections of the home screen switch, in order. Another section is added by adding a line.
// `on` says whether the section is switched on for this phone; Food always is.
export const SECTIONS = [
  { value: 'food', label: 'Food' },
  { value: 'beauty', label: 'Beauty', on: () => loadBeauty().on },
  { value: 'supplements', label: 'Supplements', on: supplementsOn },
];
/** The sections this phone shows. With only Food, there is no switch at all. */
export const sectionsOn = () => SECTIONS.filter((s) => !s.on || s.on());
/** The section the switch is on, or Food when that section has since been turned off. */
export const sectionNow = () => {
  const { section } = loadBeauty();
  return sectionsOn().some((s) => s.value === section) ? section : 'food';
};

// The owner turned the beauty section on for everyone on 26 December 2026. A phone that last saved
// its state before then is switched on once; after that, the choice made under Settings, More
// (or at a preview address) is that phone's own and is kept.
const RELEASED = 1;

const blank = () => ({
  // On for everyone. A phone can hide the section under Settings, More.
  on: true,
  released: RELEASED,
  section: 'food',
  // The first-time card with the personal warnings has been seen.
  setupDone: false,
  // The person's answer to "how is this used?", by barcode.
  uses: {},
  // Products the person added or corrected from their label, by barcode. They win over the database.
  custom: {},
  // A small copy of the person's own picture of a product, by barcode. The full photos are in the
  // phone's picture store (src/lib/photos.js), under the key photoKey gives.
  pictures: {},
  // The beauty products looked at, newest first: a short summary of each, for the History screen.
  history: [],
  settings: { fragrance: false, sensitive: false, baby: false, pregnancy: false, allergies: [] },
});

// The state as last read, and the text it was read from. Reading it is asked for many times a
// screen; the saved text is only taken apart again when it has changed.
let kept = { raw: undefined, state: null };

export function loadBeauty() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* storage blocked: the section starts blank */ }
  if (kept.state && raw === kept.raw) return kept.state;
  const base = blank();
  let state = base;
  try {
    const saved = JSON.parse(raw || 'null');
    if (saved) state = { ...base, ...saved, uses: { ...saved.uses }, custom: { ...saved.custom }, pictures: { ...saved.pictures }, history: Array.isArray(saved.history) ? saved.history : [], settings: { ...base.settings, ...saved.settings } };
    // Saved before the section was turned on for everyone: it is on now, whatever was saved then.
    if (saved && saved.released !== RELEASED) state = { ...state, on: true, released: RELEASED };
  } catch { /* not readable: the section starts blank */ }
  kept = { raw, state };
  return state;
}

export function saveBeauty(update) {
  const next = { ...loadBeauty(), ...update };
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
    kept = { raw, state: next };
  } catch {
    // Storage full or blocked: the section keeps working for this visit.
    kept = { raw: kept.raw, state: next };
  }
  window.dispatchEvent(new Event(CHANGED));
  return next;
}

/** The beauty state, kept fresh wherever it is shown. */
export function useBeauty() {
  const [state, setState] = useState(loadBeauty);
  useEffect(() => {
    const refresh = () => setState(loadBeauty());
    window.addEventListener(CHANGED, refresh);
    // A change made before this listener was attached, as when the app is opened straight at a
    // preview address, would otherwise be missed.
    refresh();
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  return state;
}

/** Where a scanned barcode goes. With every other section off, exactly where it always went. */
export const scanTarget = (code) => (sectionsOn().length > 1 ? `/find/${code}` : `/product/${code}`);

// A product found while deciding which section a barcode belongs to, kept so its page opens at once.
const memory = new Map();
export const rememberBeauty = (product) => memory.set(product.code, product);
export const recallBeauty = (code) => memory.get(code);

/** Where a beauty product's photos are kept in the phone's picture store, apart from any food with the same barcode. */
export const photoKey = (code) => `b-${code}`;

const HISTORY_LIMIT = 100;
/**
 * Puts a beauty product at the top of the history, in place of any older entry for it. The entry
 * is a summary (name, score, band), so the History screen needs none of the scoring code.
 */
export function noteBeautyScan(entry) {
  const state = loadBeauty();
  const was = state.history.find((h) => h.code === entry.code);
  // Looked at again with nothing changed: only its place in the list moves, and only when it is not already first.
  const same = was && ['name', 'brand', 'image', 'score', 'band', 'label', 'state'].every((k) => was[k] === entry[k]);
  if (same && state.history[0] === was) return;
  saveBeauty({ history: [{ ...entry, at: Date.now() }, ...state.history.filter((h) => h.code !== entry.code)].slice(0, HISTORY_LIMIT) });
}
