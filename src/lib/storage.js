// Everything the app remembers stays on this phone, in the browser's local storage.
const KEY = 'family-food-scanner.v1';
const HISTORY_LIMIT = 100;

export const DEFAULT_SETTINGS = {
  setupDone: false,
  allergies: { gluten: 'off', peanut: 'off', treeNut: 'off' }, // off | relaxed | strict
  penalties: { seedOils: false, sweeteners: false, emulsifiers: false, naturalFlavors: false },
  gut: { enabled: false, triggers: [] },
  theme: { mode: 'auto', accent: 'blue' }, // auto | light | dark
};

function blank() {
  // `pictures` holds a small copy of each photo the person took of a product's front, by barcode.
  return { settings: structuredClone(DEFAULT_SETTINGS), history: [], custom: {}, proteinOverride: {}, pictures: {} };
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved) return blank();
    const base = blank();
    return {
      ...base,
      ...saved,
      settings: {
        ...base.settings,
        ...saved.settings,
        allergies: { ...base.settings.allergies, ...saved.settings?.allergies },
        penalties: { ...base.settings.penalties, ...saved.settings?.penalties },
        gut: { ...base.settings.gut, ...saved.settings?.gut },
        theme: { ...base.settings.theme, ...saved.settings?.theme },
      },
    };
  } catch {
    return blank();
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the app keeps working for this visit.
  }
}

/** Adds a scan to the top of the history, replacing an older entry for the same product. */
export function withHistory(history, entry) {
  const rest = history.filter((h) => h.code !== entry.code);
  return [entry, ...rest].slice(0, HISTORY_LIMIT);
}
