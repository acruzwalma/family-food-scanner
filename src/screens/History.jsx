import { useStore, go } from '../store.jsx';
import { analyze } from '../lib/analyze.js';
import { ScoreChip, Thumb } from '../ui.jsx';
import { findByCode } from '../lib/barcode.js';

const dateText = (at) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function History() {
  const { history, settings, proteinOverride, custom, pictures } = useStore();
  return (
    <div class="screen">
      <h1>History</h1>
      <p class="muted">Your recent scans, kept on this phone.</p>
      {history.length === 0 ? (
        <div class="card center">
          <p>Nothing scanned yet.</p>
          <button class="btn primary" onClick={() => go('/scan')}>Scan a food</button>
        </div>
      ) : (
        <div class="card flush">
          {history.map((h) => {
            const product = custom[h.code] || h.product;
            const r = analyze(product, settings, proteinOverride[h.code]);
            return (
              <button class="list-item" onClick={() => go(`/product/${h.code}`)}>
                <Thumb src={findByCode(pictures, product.code) || product.image} />
                <span class="grow">
                  <span class="product-name" style={{ display: 'block' }}>{product.name || 'Unnamed product'}</span>
                  <span class="muted small" style={{ display: 'block' }}>{[product.brand, dateText(h.at)].filter(Boolean).join(' · ')}</span>
                  <span class="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                    <ScoreChip score={r.health.score} band={r.health.band} />
                    {r.health.band && <span class="small" style={{ fontWeight: 700 }}>{r.health.band.label}</span>}
                    {r.allergenSeverity === 'danger' && <span class="chip danger">⚠ Allergen</span>}
                    {r.allergenSeverity === 'warn' && <span class="chip warn">⚠ Check label</span>}
                    {r.quality.level === 'check' && <span class="chip">Data in doubt</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
