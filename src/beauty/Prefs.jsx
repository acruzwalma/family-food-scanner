// The person's own beauty warnings: four switches and their known contact allergies. They show
// banners on a product page and leave products out of a list. They never change the score.
// Used in Settings, and once on the Beauty home screen the first time it is opened.
import { useEffect, useRef } from 'preact/hooks';
import { go } from '../store.jsx';
import { Switch, Help } from '../ui.jsx';
import { KNOWN_ALLERGIES } from './rules.js';
import { useBeauty, saveBeauty } from './state.js';
import './beauty.css';

const SWITCHES = [
  { id: 'fragrance', label: 'Fragrance sensitivity', blurb: 'Warns on any fragrance, essential oil or named fragrance substance.', help: 'Fragrance is the most common cause of skin allergy from cosmetics. "Unscented" on a pack is ignored: only the ingredient list counts.' },
  { id: 'sensitive', label: 'Sensitive or eczema-prone skin', blurb: 'Warns on fragrance, strong allergens and harsh cleansers left on.', help: 'Eczema-prone skin takes up more of what is put on it and reacts more easily to harsh cleansers.' },
  { id: 'baby', label: 'Baby warnings', blurb: 'For use on a child under 3. Off until you turn it on.', help: 'Warns on fragrance left on the skin, salicylic acid, two parabens the EU restricts for the nappy area, and sprays or loose powders that can be breathed in.' },
  { id: 'pregnancy', label: 'Pregnancy', blurb: 'Flags retinol and its relatives, and hydroquinone.', help: 'A precaution: the evidence is weak. Ask your doctor about anything you use every day.' },
];

export function BeautyPrefs() {
  const { settings } = useBeauty();
  const set = (patch) => saveBeauty({ settings: { ...settings, ...patch } });
  const tick = (id, on) => set({ allergies: on ? [...new Set([...settings.allergies, id])] : settings.allergies.filter((a) => a !== id) });
  return (
    <div>
      <div class="card">
        {SWITCHES.map((s) => (
          <div class="switch-row">
            <div class="grow">
              <div class="helped"><span style={{ fontWeight: 600, flex: '1 1 0', minWidth: 0 }}>{s.label}</span><Help label={`About ${s.label.toLowerCase()}`}>{s.help}</Help></div>
              <div class="muted small">{s.blurb}</div>
            </div>
            <Switch label={s.label} checked={Boolean(settings[s.id])} onChange={(on) => set({ [s.id]: on })} />
          </div>
        ))}
      </div>
      <div class="helped section-head">
        <h3 style={{ margin: 0 }}>Known contact allergies</h3>
        <Help label="About known contact allergies"><p>Tick what a patch test or your doctor has found.</p><p>A ticked item is flagged in red in every product, rinsed off or not, and products that list it are left out of the lists.</p></Help>
      </div>
      <div class="card">
        {KNOWN_ALLERGIES.map((a) => (
          <div class="helped trigger-row">
            <label class="check-row"><input type="checkbox" checked={settings.allergies.includes(a.id)} onChange={(e) => tick(a.id, e.currentTarget.checked)} /><span style={{ fontWeight: 600 }}>{a.setting}</span></label>
            <Help label={`On a label: ${a.setting.toLowerCase()}`}>On a label: {a.names}.</Help>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The Beauty part of the Settings screen. Nothing at all while the section is off for this phone. */
export function BeautySettings() {
  const { on } = useBeauty();
  const head = useRef(null);
  // Reached from "Set your warnings" on the Beauty home screen: the page opens at this part.
  useEffect(() => { if (on && /[?&]at=beauty\b/.test(window.location.hash) && head.current) head.current.scrollIntoView(); }, [on]);
  if (!on) return null;
  return (
    <>
      <div class="helped section-head" ref={head}>
        <h2>Beauty</h2>
        <Help label="About the beauty settings">These show a banner on a beauty product's page and leave products out of the beauty lists. They do not change the safety score, so the same product shows the same score on everyone's phone.</Help>
      </div>
      <BeautyPrefs />
    </>
  );
}

/** Shown on the Beauty home screen until it is tapped or put away: one line that leads to the settings. */
export function BeautyFirstTime() {
  const { setupDone } = useBeauty();
  if (setupDone) return null;
  const done = () => saveBeauty({ setupDone: true });
  return (
    <div class="b-first">
      <button class="b-first-go" onClick={() => { done(); go('/settings?at=beauty'); }}>
        <b>Set your warnings</b>
        <span class="muted small">Fragrance, allergies, sensitive skin, baby, pregnancy</span>
      </button>
      <button class="linkish" onClick={done}>Not now</button>
    </div>
  );
}
