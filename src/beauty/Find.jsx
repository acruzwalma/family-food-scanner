// A scanned barcode could be a food, a cosmetic or a supplement. This looks in the section the
// person is in first and then in the others, and hands over to the page that has the product.
import { useEffect } from 'preact/hooks';
import { remember } from '../store.jsx';
import { TopBar, Spinner } from '../ui.jsx';
import { fetchProduct } from '../lib/off.js';
import { fetchBeautyProduct } from './obf.js';
import { sectionsOn, sectionNow, rememberBeauty } from './state.js';
import { fetchSupplement, QUICK_MS } from '../supplements/dsld.js';
import { rememberSupplement } from '../supplements/state.js';
import { belongsToSupplements } from '../supplements/belongs.js';

const LOOKUPS = {
  food: { page: (code) => `/product/${code}`, fetch: fetchProduct, keep: remember },
  beauty: { page: (code) => `/beauty/${code}`, fetch: fetchBeautyProduct, keep: rememberBeauty },
  supplements: { page: (code) => `/supplement/${code}`, fetch: fetchSupplement, keep: rememberSupplement },
};

export function Find({ code }) {
  useEffect(() => {
    const controller = new AbortController();
    const first = sectionNow();
    const on = sectionsOn().map((s) => s.value);
    const order = [first, ...on.filter((section) => section !== first)];
    // Replaces this address, so that Back from the product goes to the scanner and not here.
    const open = (section) => window.location.replace(`#${LOOKUPS[section].page(code)}`);
    // The food and beauty databases are asked at the same moment, so a cosmetic scanned from the
    // Food side does not wait for the food database to say no first. The answers are still taken in
    // order: the section the person is in wins when two know the barcode. The supplement database
    // is only asked in its turn, when the ones before it did not have the product.
    const AT_ONCE = ['food', 'beauty'];
    const asked = {};
    const ask = (section) => {
      if (!asked[section]) {
        // Looked for from another section, the supplement database is the last place tried and gets less time.
        asked[section] = LOOKUPS[section].fetch(code, controller.signal, section === 'supplements' && section !== first ? QUICK_MS : undefined);
        asked[section].catch(() => {}); // looked at in its turn, below
      }
      return asked[section];
    };
    for (const section of order) if (AT_ONCE.includes(section)) ask(section);
    (async () => {
      for (const section of order) {
        try {
          const product = await ask(section);
          if (product) {
            LOOKUPS[section].keep(product);
            // The food database also holds vitamins. Those open in Supplements, which looks the
            // barcode up in the supplement database and falls back on what was found here.
            if (section === 'food' && on.includes('supplements') && belongsToSupplements(product)) return open('supplements');
            return open(section);
          }
        } catch (e) {
          if (e.name === 'AbortError') return undefined;
          // The supplement database failing must not stop a food or a cosmetic from being found.
          if (section === 'supplements' && section !== first) continue;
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
