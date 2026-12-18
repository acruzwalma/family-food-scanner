// Open Food Facts serves each product photo in several sizes: ...front_en.12.200.jpg (small),
// .400.jpg (medium) and .full.jpg (as uploaded). The app stores the small one.
// Its photo server is slow (seconds per photo), so larger sizes are fetched in the background
// and remembered, and nothing on screen waits for them.

/** @returns {{medium: string, full: string}} larger versions of a product photo, or the same address when it has no size in it */
export function photoSizes(url) {
  const sized = /\.(100|200|400|full)\.jpg$/;
  if (!url || !sized.test(url)) return { medium: url || '', full: url || '' };
  return { medium: url.replace(sized, '.400.jpg'), full: url.replace(sized, '.full.jpg') };
}

const ready = new Set();
const pending = new Map();

/** Whether a photo has already been fetched in this visit, so it can be shown without a wait. */
export const photoReady = (url) => ready.has(url);
export const markPhotoReady = (url) => { if (url) ready.add(url); };

/** Fetches a photo in the background. Resolves to true once it can be shown instantly, false if it failed. */
export function loadPhoto(url) {
  if (!url) return Promise.resolve(false);
  if (ready.has(url)) return Promise.resolve(true);
  if (!pending.has(url)) {
    pending.set(url, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { ready.add(url); pending.delete(url); resolve(true); };
      img.onerror = () => { pending.delete(url); resolve(false); };
      img.src = url;
    }));
  }
  return pending.get(url);
}

/** The sharpest version of a photo that is ready right now. */
export function bestReady(url) {
  const { medium, full } = photoSizes(url);
  if (ready.has(full)) return full;
  if (ready.has(medium)) return medium;
  return url;
}
