// The beauty side of the home screen, and the switch between sections above it.
import { useEffect, useState } from 'preact/hooks';
import { Segmented, Pencil, Help } from '../ui.jsx';
import { KINDS } from './kinds.js';
import { BeautyFirstTime } from './Prefs.jsx';
import { go } from '../store.jsx';
import { sectionsOn, saveBeauty } from './state.js';
import './beauty.css';

/** Food | Beauty | Supplements, showing the sections switched on for this phone. It remembers where it was left. */
export function SectionSwitch({ section }) {
  return (
    <div class="b-switch">
      <Segmented label="Section" value={section} options={sectionsOn()} onChange={(value) => saveBeauty({ section: value })} />
    </div>
  );
}

export function BeautyHome() {
  const [text, setText] = useState('');
  const search = (e) => {
    e.preventDefault();
    if (text.trim().length > 1) go(`/beauty-search?q=${encodeURIComponent(text.trim())}`);
  };
  return (
    <div class="screen">
      <button class="btn primary block scan-big" onClick={() => go('/scan')}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12" /></svg>
        Scan a barcode
      </button>
      <BeautyFirstTime />
      <div class="helped"><h1>Search</h1>
        <Help label="How beauty search works"><p>Type a kind of product or a brand, or tap a tile. Lists are ranked by safety score, best first.</p><p>The beauty database is much smaller than the food one, so lists are short and many products have to be added from their label.</p></Help>
      </div>
      <form class="row" style={{ margin: '8px 0 12px' }} onSubmit={search}>
        <input type="search" placeholder="Body lotion, sunscreen…" enterkeyhint="search" aria-label="Beauty product to search for" value={text} onInput={(e) => setText(e.currentTarget.value)} />
        <button class="btn primary">Search</button>
      </form>
      <h2 style={{ margin: '14px 0 8px' }}>Beauty</h2>
      <div class="cat-grid">
        {KINDS.map((k) => <button class="cat-tile b-tile" onClick={() => go(`/beauty-list/${k.id}`)}>{k.label}</button>)}
      </div>
      <button class="btn block" style={{ marginTop: 14 }} onClick={() => go(`/beauty-label/new-${Date.now()}`)}><Pencil /> No barcode? Add a label</button>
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
