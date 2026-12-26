// What the supplements section remembers on this phone. It has its own storage, apart from the
// food app's and the beauty section's, so nothing here can disturb them.
import { useEffect, useState } from 'preact/hooks';

const KEY = 'family-food-scanner.supplements.v1';
const CHANGED = 'supplements-state-changed';
// How many products the "Recently opened" list keeps.
export const RECENT_MAX = 30;

const blank = () => ({
  // The owner turned the section on for everyone on 26 December 2026. A phone can still hide it,
  // in Settings under More. (While the section was being built it was off unless a phone turned
  // it on; what phones saved then is not read any more, so that "on for everyone" means everyone.)
  hidden: false,
  // Products the person added or corrected from their label, by barcode. They win over the database.
  custom: {},
  // The supplements opened lately, newest first: { code, name, brand, score, band, at }.
  recent: [],
  // The ages of the children in the household, for the banners. Pregnancy is one switch shared
  // with the beauty section, and is kept there.
  settings: { ages: [] },
  // The first-time card with the personal settings has been seen.
  setupDone: false,
});

export function loadSupplements() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    const base = blank();
    return withOn(saved ? { ...base, ...saved, hidden: saved.hidden === true, custom: { ...saved.custom }, recent: Array.isArray(saved.recent) ? saved.recent : [], settings: { ...base.settings, ...saved.settings, ages: Array.isArray((saved.settings || {}).ages) ? saved.settings.ages : [] } } : base);
  } catch {
    return withOn(blank());
  }
}
/** `on` is what the screens ask: the section shows unless this phone has hidden it. */
const withOn = (state) => ({ ...state, on: !state.hidden });

export function saveSupplements(update) {
  const next = withOn({ ...loadSupplements(), ...update });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the section keeps working for this visit.
  }
  window.dispatchEvent(new Event(CHANGED));
  return next;
}

/** Does this phone show the section? */
export const supplementsOn = () => loadSupplements().on;

/** The supplements state, kept fresh wherever it is shown. */
export function useSupplements() {
  const [state, setState] = useState(loadSupplements);
  useEffect(() => {
    const refresh = () => setState(loadSupplements());
    window.addEventListener(CHANGED, refresh);
    // A change made before this listener was attached, as when the app is opened straight at a
    // preview address, would otherwise be missed.
    refresh();
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  return state;
}

/** The list of recent products with this one put first. */
export function withRecent(recent, entry) {
  return [entry, ...recent.filter((r) => r.code !== entry.code)].slice(0, RECENT_MAX);
}

// A product found while deciding which section a barcode belongs to, kept so its page opens at once.
const memory = new Map();
export const rememberSupplement = (product) => memory.set(product.code, product);
export const recallSupplement = (code) => memory.get(code);
