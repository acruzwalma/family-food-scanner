// The switch between sections above the home screen, and the address that turns the beauty
// section on or off for one phone. Both are small and are part of the app's start-up; everything
// else in the beauty section is loaded when it is first used.
import { useEffect } from 'preact/hooks';
import { Segmented } from '../ui.jsx';
import { sectionsOn, saveBeauty } from './state.js';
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
