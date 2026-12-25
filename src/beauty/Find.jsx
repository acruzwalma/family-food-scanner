// A scanned barcode could be a food or a cosmetic. This looks in the section the person is in
// first and then in the other, and hands over to the page that has the product.
import { useEffect } from 'preact/hooks';
import { remember } from '../store.jsx';
import { TopBar, Spinner } from '../ui.jsx';
import { fetchProduct } from '../lib/off.js';
import { fetchBeautyProduct } from './obf.js';
import { loadBeauty, rememberBeauty } from './state.js';

const LOOKUPS = {
  food: { page: (code) => `/product/${code}`, fetch: fetchProduct, keep: remember },
  beauty: { page: (code) => `/beauty/${code}`, fetch: fetchBeautyProduct, keep: rememberBeauty },
};

export function Find({ code }) {
  useEffect(() => {
    const controller = new AbortController();
    const first = loadBeauty().section === 'beauty' ? 'beauty' : 'food';
    const order = [first, first === 'beauty' ? 'food' : 'beauty'];
    // Replaces this address, so that Back from the product goes to the scanner and not here.
    const open = (section) => window.location.replace(`#${LOOKUPS[section].page(code)}`);
    (async () => {
      for (const section of order) {
        try {
          const product = await LOOKUPS[section].fetch(code, controller.signal);
          if (product) {
            LOOKUPS[section].keep(product);
            return open(section);
          }
        } catch (e) {
          if (e.name === 'AbortError') return undefined;
          // Its own page says what went wrong and offers to try again.
          return open(section);
        }
      }
      return open(first);
    })();
    return () => controller.abort();
  }, [code]);
  return <div class="screen"><TopBar title="Looking it up" /><Spinner label="Checking the databases…" /></div>;
}
