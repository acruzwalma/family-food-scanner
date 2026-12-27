// The product photo on the result screen. Tapping it opens a viewer: the photo fits the screen
// first, and tapping it there zooms to full size, with dragging to move around.
import { useEffect, useRef, useState } from 'preact/hooks';
import { photoSizes, loadPhoto, bestReady, markPhotoReady } from './lib/images.js';
import { KINDS, loadSavedPhoto } from './lib/photos.js';

export function ProductPhoto({ src, name, onAdd, large = false, onBroken }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  // Large, across the top of the page: the medium photo replaces the small one once it is in.
  // It is the one the app already fetches in the background, so nothing more is downloaded.
  const [sharper, setSharper] = useState(() => (large ? bestReady(src) : src));
  useEffect(() => {
    if (!large || !src) return undefined;
    let live = true;
    setSharper(bestReady(src));
    loadPhoto(photoSizes(src).medium).then(() => { if (live) setSharper(bestReady(src)); });
    return () => { live = false; };
  }, [large, src]);
  // No picture yet: the empty square takes one, there and then.
  if ((!src || broken) && onAdd) {
    return (
      <label class="thumb empty add-picture">
        <span aria-hidden="true">📷</span><span class="small">Add photo</span>
        <input type="file" accept="image/*" capture="environment" onChange={onAdd} style={{ display: 'none' }} />
      </label>
    );
  }
  if (!src || broken) return <div class="thumb empty" aria-hidden="true">🛒</div>;
  const shown = large ? sharper || src : src;
  return (
    <>
      <button class="thumb-button" onClick={() => setOpen(true)} aria-label="Enlarge the product photo">
        <img
          class="thumb" src={shown} alt="" crossorigin="anonymous"
          // A sharper photo that fails falls back to the small one; the small one failing means no photo.
          onError={() => { if (shown !== src) setSharper(src); else { setBroken(true); if (onBroken) onBroken(); } }}
          // Once the small photo is in, fetch the medium one quietly so it is ready if the photo is tapped.
          onLoad={() => { markPhotoReady(shown); loadPhoto(photoSizes(src).medium); }}
        />
      </button>
      {open && <PhotoViewer src={src} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

export function PhotoViewer({ src, name, onClose }) {
  const sizes = photoSizes(src);
  // Open at once with the sharpest photo already on the phone (at worst the small one, enlarged),
  // then swap in sharper ones as they arrive. Nothing waits on the slow photo server.
  const [shown, setShown] = useState(() => bestReady(src));
  const [sharpening, setSharpening] = useState(() => bestReady(src) !== sizes.full);
  // 0 when the photo is fitted to the screen, otherwise its width in pixels.
  const [zoomWidth, setZoomWidth] = useState(0);
  const zoomed = zoomWidth > 0;
  const stage = useRef(null);
  const closeButton = useRef(null);
  const pendingCenter = useRef(null);

  useEffect(() => {
    let open = true;
    const upgrade = () => { if (open) setShown(bestReady(src)); };
    loadPhoto(sizes.medium).then(upgrade);
    loadPhoto(sizes.full).then(() => { upgrade(); if (open) setSharpening(false); });
    return () => { open = false; };
  }, [src]);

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
    // Fitted, the picture is drawn centered inside its box. Work out where it actually is.
    const img = e.currentTarget;
    const box = img.getBoundingClientRect();
    const scale = Math.min(box.width / (img.naturalWidth || 1), box.height / (img.naturalHeight || 1));
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const x = (e.clientX - (box.left + (box.width - w) / 2)) / w;
    const y = (e.clientY - (box.top + (box.height - h) / 2)) / h;
    // A tap beside the picture closes the viewer, like a tap on the dark background.
    if (x < 0 || x > 1 || y < 0 || y > 1) return window.history.back();
    pendingCenter.current = { x, y };
    // Full size: the full photo's own width where known, but at least twice and at most four times the screen's.
    const screen = stage.current.clientWidth;
    return setZoomWidth(Math.min(screen * 4, Math.max(screen * 2, shown === sizes.full ? img.naturalWidth : 0)));
  };

  return (
    <div class="photo-viewer" role="dialog" aria-modal="true" aria-label={`Photo of ${name || 'the product'}`}>
      <button class="photo-close" ref={closeButton} onClick={() => window.history.back()} aria-label="Close the photo">✕</button>
      <div class={`photo-stage${zoomed ? ' zoomed' : ''}`} ref={stage} onClick={() => { if (!zoomed) window.history.back(); }}>
        <img src={shown} crossorigin="anonymous" decoding="async" alt={name ? `Photo of ${name}` : 'Product photo'} onClick={toggleZoom} style={zoomed ? { width: `${zoomWidth}px` } : undefined} />
      </div>
      <p class="photo-hint">
        {zoomed ? 'Drag to move. Tap the photo to fit it to the screen.' : 'Tap the photo to zoom in.'}
        {sharpening && <span class="photo-status"> Loading a sharper photo…</span>}
      </p>
    </div>
  );
}

/**
 * The photos the person took of a product, fetched from the phone's picture store.
 * @param {{front?: boolean, ingredients?: boolean, panel?: boolean}} photos which ones the product has
 * @returns {{front?: string, ingredients?: string, panel?: string}} an address for each one found
 */
export function useSavedPhotos(code, photos) {
  const [urls, setUrls] = useState({});
  const wanted = KINDS.filter((kind) => photos && photos[kind]).join(',');
  useEffect(() => {
    let live = true;
    const made = [];
    setUrls({});
    if (!wanted) return undefined;
    Promise.all(wanted.split(',').map(async (kind) => [kind, await loadSavedPhoto(code, kind)])).then((found) => {
      if (!live) return;
      const next = {};
      for (const [kind, blob] of found) if (blob) { next[kind] = URL.createObjectURL(blob); made.push(next[kind]); }
      setUrls(next);
    });
    return () => { live = false; for (const url of made) URL.revokeObjectURL(url); };
  }, [code, wanted]);
  return urls;
}

const CAPTION = { front: 'Front', ingredients: 'Ingredients', panel: 'Nutrition Facts' };

/** The person's own photos of the label, small, each opening in the viewer. */
export function OwnPhotos({ urls, name, captions = CAPTION }) {
  const [open, setOpen] = useState('');
  const kinds = KINDS.filter((kind) => urls[kind]);
  if (!kinds.length) return null;
  return (
    <div class="card">
      <div style={{ fontWeight: 700, marginBottom: 8 }}>Your photos</div>
      <div class="own-photos">
        {kinds.map((kind) => (
          <button onClick={() => setOpen(kind)} aria-label={`Enlarge your photo: ${captions[kind]}`}>
            <img src={urls[kind]} alt="" />
            <span>{captions[kind]}</span>
          </button>
        ))}
      </div>
      <p class="muted small" style={{ margin: '8px 0 0' }}>Kept on this phone only. Tap one to compare it with the details above.</p>
      {open && urls[open] && <PhotoViewer src={urls[open]} name={`${name || 'the product'}: ${captions[open].toLowerCase()}`} onClose={() => setOpen('')} />}
    </div>
  );
}

const LABEL_KINDS = ['ingredients', 'panel'];
const MISSING = { ingredients: 'the ingredient list', panel: 'the Nutrition Facts' };

/** The food database's own photos of the label, small, each opening in the viewer. */
export function DatabasePhotos({ photos, name }) {
  const [open, setOpen] = useState('');
  const [broken, setBroken] = useState({});
  const urls = photos || {};
  const kinds = LABEL_KINDS.filter((kind) => urls[kind] && !broken[kind]);
  if (!kinds.length) return null;
  const missing = LABEL_KINDS.filter((kind) => !urls[kind]).map((kind) => MISSING[kind]);
  return (
    <div class="card">
      <div style={{ fontWeight: 700, marginBottom: 8 }}>Label photos</div>
      <div class="own-photos">
        {kinds.map((kind) => (
          <button onClick={() => setOpen(kind)} aria-label={`Enlarge the label photo: ${CAPTION[kind]}`}>
            <img
              src={urls[kind]} alt="" crossorigin="anonymous" loading="lazy" onError={() => setBroken({ ...broken, [kind]: true })}
              // As with the product photo: fetch the medium one quietly so it is ready if this one is tapped.
              onLoad={() => { markPhotoReady(urls[kind]); loadPhoto(photoSizes(urls[kind]).medium); }}
            />
            <span>{CAPTION[kind]}</span>
          </button>
        ))}
      </div>
      <p class="muted small" style={{ margin: '8px 0 0' }}>
        From the food database. Tap one to check it against the details above.
        {missing.length > 0 && ` It has no photo of ${missing.join(' or ')}.`}
      </p>
      {open && urls[open] && <PhotoViewer src={urls[open]} name={`${name || 'the product'}: ${CAPTION[open].toLowerCase()}`} onClose={() => setOpen('')} />}
    </div>
  );
}
