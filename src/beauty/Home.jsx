// The beauty side of the home screen, and the switch between sections above it.
import { useEffect } from 'preact/hooks';
import { Segmented, Pencil } from '../ui.jsx';
import { go } from '../store.jsx';
import { SECTIONS, saveBeauty } from './state.js';
import './beauty.css';

/** Food | Beauty. It remembers where it was left. */
export function SectionSwitch({ section }) {
  return (
    <div class="b-switch">
      <Segmented label="Section" value={section} options={SECTIONS} onChange={(value) => saveBeauty({ section: value })} />
    </div>
  );
}

export function BeautyHome() {
  return (
    <div class="screen">
      <button class="btn primary block scan-big" onClick={() => go('/scan')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12" /></svg>
        Scan a barcode
      </button>
      <h1>Beauty</h1>
      <p class="muted">Scan a lotion, shampoo, sunscreen, deodorant or make-up to see its safety score.</p>
      <div class="card">
        <p style={{ margin: 0 }}><b>Being built.</b> Scanning, the product page and adding a product by photo work. The lists by kind of product and the personal settings come next.</p>
      </div>
      <button class="btn block" onClick={() => go(`/beauty-label/new-${Date.now()}`)}><Pencil /> No barcode? Add a label</button>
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
