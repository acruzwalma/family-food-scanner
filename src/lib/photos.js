// Photos the person took of a product: the front of the package, the ingredient list and the
// Nutrition Facts panel. They are kept on this phone only, in the browser's own database, which has
// room for pictures (the small store the settings live in does not). They are never uploaded, and
// they are not part of the file made by "Share my corrections".
const DATABASE = 'family-food-scanner-photos';
const STORE = 'photos';
export const KINDS = ['front', 'ingredients', 'panel'];
// Kept large enough to read the small print by, and no larger.
export const KEEP = { longestSide: 1600, quality: 0.8, thumbSide: 120, thumbQuality: 0.7 };

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, job) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = job(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const key = (code, kind) => `${code}:${kind}`;

/** Keeps a photo. Returns false when the phone would not store it (private browsing, no room). */
export async function savePhoto(code, kind, blob) {
  try { await run('readwrite', (store) => store.put(blob, key(code, kind))); return true; } catch { return false; }
}
/** @returns {Promise<Blob|null>} */
export async function loadSavedPhoto(code, kind) {
  try { return (await run('readonly', (store) => store.get(key(code, kind)))) || null; } catch { return null; }
}
export async function deletePhoto(code, kind) {
  try { await run('readwrite', (store) => store.delete(key(code, kind))); } catch { /* nothing was kept */ }
}
/** The photos of a product's label. Its front photo is the person's picture of the product, and is kept. */
export async function deleteLabelPhotos(code) {
  try { await run('readwrite', (store) => { for (const kind of KINDS) if (kind !== 'front') store.delete(key(code, kind)); }); } catch { /* nothing was kept */ }
}
export async function deletePhotos(code) {
  try { await run('readwrite', (store) => { for (const kind of KINDS) store.delete(key(code, kind)); }); } catch { /* nothing was kept */ }
}

/** The size a picture is kept at: its longest side brought down to `longest`, never enlarged. */
export function keptSize(width, height, longest) {
  const scale = Math.min(1, longest / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Draws a photo file, the right way up, at the size it is kept at. */
async function drawn(file, longest) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const size = keptSize(img.naturalWidth, img.naturalHeight, longest);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size.width, size.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A smaller copy of a photo to keep. @returns {Promise<Blob>} */
export async function shrink(file) {
  const canvas = await drawn(file, KEEP.longestSide);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', KEEP.quality));
}

/** A tiny copy for lists, as text that can be stored with the product. */
export async function thumbnail(file) {
  return (await drawn(file, KEEP.thumbSide)).toDataURL('image/jpeg', KEEP.thumbQuality);
}
