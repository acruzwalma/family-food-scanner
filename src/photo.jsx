// The product photo on the result screen. Tapping it opens a viewer: the photo fits the screen
// first, and tapping it there zooms to full size, with dragging to move around.
import { useEffect, useRef, useState } from 'preact/hooks';
import { photoSizes } from './lib/images.js';

export function ProductPhoto({ src, name }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div class="thumb empty" aria-hidden="true">🛒</div>;
  return (
    <>
      <button class="thumb-button" onClick={() => setOpen(true)} aria-label="Enlarge the product photo">
        <img class="thumb" src={src} alt="" onError={() => setBroken(true)} />
      </button>
      {open && <PhotoViewer src={src} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function PhotoViewer({ src, name, onClose }) {
  const sizes = photoSizes(src);
  // Show the medium photo at once and swap in the full one when it has loaded.
  const [shown, setShown] = useState(sizes.medium);
  // 0 when the photo is fitted to the screen, otherwise its width in pixels.
  const [zoomWidth, setZoomWidth] = useState(0);
  const zoomed = zoomWidth > 0;
  const stage = useRef(null);
  const closeButton = useRef(null);
  const pendingCenter = useRef(null);

  useEffect(() => {
    if (sizes.full === sizes.medium) return undefined;
    const full = new Image();
    full.onload = () => setShown(sizes.full);
    full.src = sizes.full;
    return () => { full.onload = null; };
  }, [sizes.full]);

  // The phone's back button closes the viewer instead of leaving the product.
  useEffect(() => {
    let closedByBack = false;
    window.history.pushState({ photo: true }, '');
    const onBack = () => { closedByBack = true; onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') window.history.back(); };
    window.addEventListener('popstate', onBack);
    window.addEventListener('keydown', onKey);
    // A class, not a saved value: it comes off cleanly whatever order things close in.
    document.documentElement.classList.add('photo-open');
    closeButton.current?.focus();
    return () => {
      window.removeEventListener('popstate', onBack);
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('photo-open');
      if (!closedByBack && window.history.state && window.history.state.photo) window.history.back();
    };
  }, []);

  // After zooming in, keep the spot that was tapped in the middle of the screen.
  useEffect(() => {
    const el = stage.current;
    if (!el || !zoomed || !pendingCenter.current) return;
    const { x, y } = pendingCenter.current;
    el.scrollLeft = x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = y * el.scrollHeight - el.clientHeight / 2;
    pendingCenter.current = null;
  }, [zoomed]);

  const toggleZoom = (e) => {
    e.stopPropagation();
    if (zoomed) return setZoomWidth(0);
    const box = e.currentTarget.getBoundingClientRect();
    pendingCenter.current = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
    // Full size: the photo's own width, but at least twice and at most four times the screen's.
    const screen = stage.current.clientWidth;
    return setZoomWidth(Math.min(screen * 4, Math.max(screen * 2, e.currentTarget.naturalWidth || 0)));
  };

  return (
    <div class="photo-viewer" role="dialog" aria-modal="true" aria-label={`Photo of ${name || 'the product'}`}>
      <button class="photo-close" ref={closeButton} onClick={() => window.history.back()} aria-label="Close the photo">✕</button>
      <div class={`photo-stage${zoomed ? ' zoomed' : ''}`} ref={stage} onClick={() => { if (!zoomed) window.history.back(); }}>
        <img src={shown} alt={name ? `Photo of ${name}` : 'Product photo'} onClick={toggleZoom} style={zoomed ? { width: `${zoomWidth}px` } : undefined} />
      </div>
      <p class="photo-hint">{zoomed ? 'Drag to move. Tap the photo to fit it to the screen.' : 'Tap the photo to zoom in.'}</p>
    </div>
  );
}
