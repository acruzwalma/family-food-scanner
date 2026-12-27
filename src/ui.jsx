import { useEffect, useRef, useState } from 'preact/hooks';
// Small shared pieces used by several screens.
import { back } from './store.jsx';

// The number is a third of the ring's width unless a screen's own styles size it: the size is set on
// the ring, not on the number, so that a rule for `.value` (the food product page has one) still wins.
export function ScoreRing({ score, band, size = 96 }) {
  const stroke = size >= 80 ? 9 : 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const cls = `score-ring band-${band ? band.id : 'none'}`;
  return (
    <div class={cls} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.34}px` }} role="img" aria-label={score === null ? 'No score' : `Score ${score} out of 100`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--note-bg)" stroke-width={stroke} />
        {score !== null && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--band)" stroke-width={stroke}
            stroke-linecap="round" stroke-dasharray={c} stroke-dashoffset={c * (1 - score / 100)} />
        )}
      </svg>
      <div class="value">{score === null ? '?' : score}</div>
    </div>
  );
}

export function ScoreChip({ score, band }) {
  if (score === null || score === undefined) return <span class="chip">No score</span>;
  return <span class={`chip score band-${band.id}`}>{score}</span>;
}

export function Thumb({ src, alt = '' }) {
  if (!src) return <div class="thumb empty" aria-hidden="true">🛒</div>;
  return <img class="thumb" src={src} alt={alt} loading="lazy" crossorigin="anonymous" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />;
}

export function TopBar({ title, onBack, action }) {
  return (
    <div class="topbar">
      <button class="back" onClick={onBack || (() => back())} aria-label="Back">‹ Back</button>
      <h1>{title}</h1>
      {action}
    </div>
  );
}

/**
 * Help that stays out of the way: a small "?" that opens a short note under it, and closes on a
 * second tap or a tap anywhere else. A phone has no hover, so it is a tap. Put it inside an element
 * with the class "helped", which lets the note take a line of its own.
 */
export function Help({ children, label = 'Help' }) {
  const [open, setOpen] = useState(false);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (button.current && !button.current.contains(e.target) && !(e.target.closest && e.target.closest('.help-note'))) setOpen(false); };
    // Caught on the way down, so that a tap on another "?" closes this one too.
    document.addEventListener('click', away, true);
    return () => document.removeEventListener('click', away, true);
  }, [open]);
  return (
    <>
      <button type="button" ref={button} class={`help${open ? ' on' : ''}`} aria-expanded={String(open)} aria-label={label} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open); }}>?</button>
      {open && <div class="help-note" role="note">{children}</div>}
    </>
  );
}

/** The pencil: wherever it appears, it opens the same label editor. */
export function Pencil() {
  return (
    <svg class="pencil" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
/** In the corner of every product page: small, always in the same place. */
export function EditCorner({ onClick, label = 'Edit label' }) {
  return <button class="edit-corner" onClick={onClick} aria-label={label}><Pencil /></button>;
}
/** Where a product is flagged or not found: the same pencil, large and spelled out. */
export function EditButton({ onClick, children = 'Edit label' }) {
  return <button class="btn primary block edit-button" onClick={onClick}><Pencil /> {children}</button>;
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" aria-pressed={String(value === o.value)} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }) {
  return (
    <label class="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} aria-label={label} />
      <span />
    </label>
  );
}

export function Spinner({ label }) {
  return (
    <div class="center muted" role="status">
      <div class="spinner" />
      {label}
    </div>
  );
}

const ICONS = {
  scan: <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M16.5 8v8" />,
  search: <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" />,
  history: <path d="M12 7v5l3 2M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4 5v3.5h3.5" />,
  settings: <path d="M5 7h9M18 7h1M5 12h1M10 12h9M5 17h7M16 17h3M16 5v4M8 10v4M14 15v4" />,
};

export function Nav({ path }) {
  const tabs = [
    ['scan', 'Scan', '/scan'],
    ['search', 'Search', '/search'],
    ['history', 'History', '/history'],
    ['settings', 'Settings', '/settings'],
  ];
  // Tapping the tab you are already on starts that screen afresh. For Search that means back to
  // the list of categories, whatever was searched or opened before.
  const again = (href) => (e) => {
    if (!path.startsWith(href)) return;
    e.preventDefault();
    window.dispatchEvent(new Event(`tab-again:${href}`));
    if (window.location.hash !== `#${href}`) window.location.hash = `#${href}`;
    window.scrollTo(0, 0);
  };
  return (
    <nav class="nav" aria-label="Main">
      {tabs.map(([icon, label, href]) => (
        <a href={`#${href}`} aria-current={path.startsWith(href) ? 'page' : undefined} onClick={again(href)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[icon]}</svg>
          {label}
        </a>
      ))}
    </nav>
  );
}
