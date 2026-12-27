// The supplements side of the home screen, and the address that turns the section on for a phone.
import { useEffect, useState } from 'preact/hooks';
import { ScoreChip, Pencil, Help } from '../ui.jsx';
import { KINDS } from './kinds.js';
import { SupplementsFirstTime } from './Prefs.jsx';
import { go } from '../store.jsx';
import { saveBeauty, loadBeauty } from '../beauty/state.js';
import { useSupplements, saveSupplements } from './state.js';
import { bandFor } from './score.js';
import './supplements.css';

export function SupplementsHome() {
  const { recent } = useSupplements();
  const [text, setText] = useState('');
  const search = (e) => {
    e.preventDefault();
    if (text.trim().length > 1) go(`/supplement-search?q=${encodeURIComponent(text.trim())}`);
  };
  return (
    <div class="screen">
      <SupplementsFirstTime />
      <button class="btn primary block scan-big" onClick={() => go('/scan')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12" /></svg>
        Scan a barcode
      </button>
      <p class="muted" style={{ margin: '4px 0 14px' }}>Scan a vitamin, mineral, fish oil, probiotic or herbal product. The score comes from its Supplement Facts label.</p>
      <div class="helped"><h1>Search</h1>
        <Help label="How supplement search works"><p>Type a product or a brand, or tap a tile. Lists are in order of score, highest first.</p><p>A tile shows well-known products the NIH label database holds. A search looks through the whole of that database, for products still on sale.</p><p>A higher score means less of concern was found on the label. It does not mean the product works better.</p></Help>
      </div>
      <form class="row" style={{ margin: '8px 0 12px' }} onSubmit={search}>
        <input type="search" placeholder="Vitamin D, a brand…" enterkeyhint="search" aria-label="Supplement to search for" value={text} onInput={(e) => setText(e.currentTarget.value)} />
        <button class="btn primary">Search</button>
      </form>
      <h2 style={{ margin: '14px 0 8px' }}>Supplements</h2>
      <div class="cat-grid">
        {KINDS.map((k) => <button class="cat-tile s-tile" onClick={() => go(`/supplement-list/${k.id}`)}>{k.label}</button>)}
      </div>
      {recent.length > 0 && (
        <>
          <h2 style={{ margin: '14px 0 8px' }}>Recently opened</h2>
          <div class="card flush">
            {recent.map((r) => (
              <button class="list-item" onClick={() => go(`/supplement/${r.code}`)}>
                <span class="grow"><span class="product-name">{r.name || 'Unnamed product'}</span><span class="muted small s-block">{r.brand}</span></span>
                <ScoreChip score={r.score ?? null} band={r.score === null || r.score === undefined ? null : bandFor(r.score)} />
              </button>
            ))}
          </div>
        </>
      )}
      <button class="btn block" style={{ marginTop: '14px' }} onClick={() => go(`/supplement-label/new-${Date.now()}`)}><Pencil /> No barcode? Add a label</button>
      <button class="btn block" style={{ marginTop: '10px' }} onClick={() => go('/supplement-uses')}>What each ingredient is used for ›</button>
      <p class="small muted s-promise">Rates the product in the bottle. It does not say whether anyone should take it, and it is not medical advice.</p>
    </div>
  );
}

/** Shows or hides the section on this phone, then goes home. Reached by the addresses #/preview/supplements and #/preview/supplements-off. */
export function SupplementsPreview({ on }) {
  useEffect(() => {
    saveSupplements({ hidden: !on });
    // The switch remembers its place in the beauty section's storage. Leaving Supplements puts it back on Food.
    if (on) saveBeauty({ section: 'supplements' });
    else if (loadBeauty().section === 'supplements') saveBeauty({ section: 'food' });
    window.location.replace('#/search');
  }, [on]);
  return null;
}
