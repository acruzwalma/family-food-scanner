// What the beauty section remembers on this phone. It is kept apart from the food app's own
// storage, so nothing here can disturb it.
import { useEffect, useState } from 'preact/hooks';

const KEY = 'family-food-scanner.beauty.v1';
const CHANGED = 'beauty-state-changed';

// The sections of the home screen switch, in order. Another section is added by adding a line.
export const SECTIONS = [
  { value: 'food', label: 'Food' },
  { value: 'beauty', label: 'Beauty' },
];

const blank = () => ({
  // Off until the owner approves the section: the family's phones do not show it.
  on: false,
  section: 'food',
  // The person's answer to "how is this used?", by barcode.
  uses: {},
  // Products the person added or corrected from their label, by barcode. They win over the database.
  custom: {},
  settings: { fragrance: false, sensitive: false, baby: false, pregnancy: false, allergies: [] },
});

export function loadBeauty() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    const base = blank();
    return saved ? { ...base, ...saved, uses: { ...saved.uses }, custom: { ...saved.custom }, settings: { ...base.settings, ...saved.settings } } : base;
  } catch {
    return blank();
  }
}

export function saveBeauty(update) {
  const next = { ...loadBeauty(), ...update };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the section keeps working for this visit.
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
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  return state;
}

/** Where a scanned barcode goes. With the section off, exactly where it always went. */
export const scanTarget = (code) => (loadBeauty().on ? `/find/${code}` : `/product/${code}`);

// A product found while deciding which section a barcode belongs to, kept so its page opens at once.
const memory = new Map();
export const rememberBeauty = (product) => memory.set(product.code, product);
export const recallBeauty = (code) => memory.get(code);
