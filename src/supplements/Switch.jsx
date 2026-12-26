// In Settings, under More: shows or hides the Supplements section on this phone. The section is
// on for everyone; this is for a phone whose owner would rather not have it. It is small and part
// of the app's start-up; everything else in the section is loaded when it is first used.
import { Switch } from '../ui.jsx';
import { saveBeauty, sectionNow } from '../beauty/state.js';
import { useSupplements, saveSupplements } from './state.js';

export function ShowSupplements() {
  const { on } = useSupplements();
  const set = (next) => {
    // The home screen switch remembers its place in the beauty section's storage. Hiding
    // Supplements while it is chosen puts the switch back on Food.
    if (!next && sectionNow() === 'supplements') saveBeauty({ section: 'food' });
    saveSupplements({ hidden: !next });
  };
  return (
    <div class="card">
      <div class="switch-row">
        <div class="grow">
          <div style={{ fontWeight: 600 }}>Supplements section</div>
          <div class="muted small">Vitamins, minerals, fish oil, probiotics and herbal products, with a score from the label.</div>
        </div>
        <Switch label="Supplements section" checked={on} onChange={set} />
      </div>
    </div>
  );
}
