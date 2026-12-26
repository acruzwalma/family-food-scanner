// The supplements side of the home screen, and the address that turns the section on for a phone.
import { useEffect } from 'preact/hooks';
import { ScoreChip, Pencil } from '../ui.jsx';
import { go } from '../store.jsx';
import { saveBeauty, loadBeauty } from '../beauty/state.js';
import { useSupplements, saveSupplements } from './state.js';
import { bandFor } from './score.js';
import './supplements.css';

export function SupplementsHome() {
  const { recent } = useSupplements();
  return (
    <div class="screen">
      <button class="btn primary block scan-big" onClick={() => go('/scan')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12" /></svg>
        Scan a barcode
      </button>
      <p class="muted" style={{ margin: '4px 0 14px' }}>Scan a vitamin, mineral, fish oil, probiotic or herbal product. The score comes from its Supplement Facts label.</p>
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
      <button class="btn block" style={{ marginTop: 14 }} onClick={() => go(`/supplement-label/new-${Date.now()}`)}><Pencil /> No barcode? Add a label</button>
      <button class="btn block" style={{ marginTop: 10 }} onClick={() => go('/supplement-uses')}>What each ingredient is used for ›</button>
      <p class="small muted s-promise">Rates the product in the bottle. It does not say whether anyone should take it, and it is not medical advice.</p>
    </div>
  );
}

/** Turns the section on or off for this phone, then goes home. Reached by the address #/preview/supplements. */
export function SupplementsPreview({ on }) {
  useEffect(() => {
    saveSupplements({ on });
    // The switch remembers its place in the beauty section's storage. Leaving Supplements puts it back on Food.
    if (on) saveBeauty({ section: 'supplements' });
    else if (loadBeauty().section === 'supplements') saveBeauty({ section: 'food' });
    window.location.replace('#/search');
  }, [on]);
  return null;
}
