// App-wide state: settings, history, label-photo products. Saved to this phone on every change.
import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { load, save, withHistory } from './lib/storage.js';

const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);

// Products already loaded this visit, so opening one from a list is instant.
const memory = new Map();
export const remember = (product) => memory.set(product.code, product);
export const recall = (code) => memory.get(code);

export function StoreProvider({ children }) {
  const [state, setState] = useState(load);
  useEffect(() => save(state), [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme.mode;
    root.dataset.accent = state.settings.theme.accent;
  }, [state.settings.theme]);

  const actions = useMemo(() => ({
    setSettings: (update) => setState((s) => ({ ...s, settings: typeof update === 'function' ? update(s.settings) : { ...s.settings, ...update } })),
    addHistory: (product) => setState((s) => ({ ...s, history: withHistory(s.history, { code: product.code, at: Date.now(), product }) })),
    clearHistory: () => setState((s) => ({ ...s, history: [] })),
    saveCustom: (product) => setState((s) => ({ ...s, custom: { ...s.custom, [product.code]: product } })),
    replaceCustom: (custom) => setState((s) => ({ ...s, custom })),
    removeCustom: (code) => setState((s) => { const { [code]: gone, ...rest } = s.custom; return { ...s, custom: rest }; }),
    setPicture: (code, thumb) => setState((s) => ({ ...s, pictures: { ...s.pictures, [code]: thumb } })),
    removePicture: (code) => setState((s) => { const { [code]: gone, ...rest } = s.pictures || {}; return { ...s, pictures: rest }; }),
    setProteinOverride: (code, value) => setState((s) => ({ ...s, proteinOverride: { ...s.proteinOverride, [code]: value } })),
  }), []);

  return <StoreContext.Provider value={{ ...state, ...actions }}>{children}</StoreContext.Provider>;
}

// ---------- Tiny hash router: #/scan, #/product/123, ... ----------
export function useRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setPath(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    // The address may have changed between the first read and this listener being attached.
    setPath(read());
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}
export const go = (path) => { window.location.hash = path; };
export const back = (fallback = '/search') => {
  if (window.history.length > 1) window.history.back();
  else go(fallback);
};
