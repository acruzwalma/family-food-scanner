// The switch between sections above the home screen, and the address that turns the beauty
// section on or off for one phone. Both are small and are part of the app's start-up; everything
// else in the beauty section is loaded when it is first used.
import { useEffect } from 'preact/hooks';
import { Segmented, Switch } from '../ui.jsx';
import { sectionsOn, sectionNow, saveBeauty, useBeauty } from './state.js';
import './switch.css';

/** Food | Beauty | Supplements, whichever are on for this phone. It remembers where it was left. */
export function SectionSwitch({ section }) {
  return (
    <div class="b-switch">
      <Segmented label="Section" value={section} options={sectionsOn()} onChange={(value) => saveBeauty({ section: value })} />
    </div>
  );
}

/** Turns the section on or off for this phone, then goes home. Reached by the address #/preview/beauty or #/preview/off. */
export function Preview({ on }) {
  useEffect(() => {
    saveBeauty(on ? { on: true } : { on: false, section: 'food' });
    window.location.replace('#/search');
  }, [on]);
  return null;
}

/**
 * In Settings, under More: turns the beauty section on or off for this phone. It is the way in
 * for an app opened from the Home Screen icon, which has no address bar for the preview address.
 */
export function TryBeauty() {
  const { on } = useBeauty();
  const set = (next) => saveBeauty(next ? { on: true } : { on: false, ...(sectionNow() === 'beauty' ? { section: 'food' } : {}) });
  return (
    <div class="card">
      <div class="switch-row">
        <div class="grow">
          <div style={{ fontWeight: 600 }}>Beauty section</div>
          <div class="muted small">Lotions, shampoos, sunscreens and make-up, with a safety score. Still being tried out.</div>
        </div>
        <Switch label="Beauty section" checked={on} onChange={set} />
      </div>
    </div>
  );
}
