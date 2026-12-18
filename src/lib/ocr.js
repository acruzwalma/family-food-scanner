// Reads the text in a label photo, entirely on this phone. No photo leaves the device.
import { createWorker } from 'tesseract.js';

// The reader does best when the picture is neither huge nor tiny. Measured on a label screenshot
// and on tilted, blurred test photos, these settings read every ingredient word:
//   - straighten the picture first (hand-held photos are never level);
//   - for a whole photo, let the reader work out the layout, so a Nutrition Facts panel beside the
//     ingredients is read as its own column and not straight across;
//   - for a part the person marked, treat it as one block of text, which copes better with blur.
export const LONGEST_SIDE = { max: 2600, min: 1400, maxEnlarge: 3 };
const LAYOUT = { wholePhoto: '3', markedPart: '6' };

/** How much to scale a region of the given size. Small regions are enlarged, huge ones reduced. */
export function scaleFor(width, height) {
  const longest = Math.max(width, height);
  if (longest > LONGEST_SIDE.max) return LONGEST_SIDE.max / longest;
  if (longest < LONGEST_SIDE.min) return Math.min(LONGEST_SIDE.maxEnlarge, LONGEST_SIDE.min / longest);
  return 1;
}

/** @param crop {x, y, w, h} as fractions of the picture, or null for all of it */
async function prepare(file, crop) {
  const bitmap = await createImageBitmap(file);
  const area = crop
    ? { x: crop.x * bitmap.width, y: crop.y * bitmap.height, w: crop.w * bitmap.width, h: crop.h * bitmap.height }
    : { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
  const scale = scaleFor(area.w, area.h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.w * scale));
  canvas.height = Math.max(1, Math.round(area.h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * @param {Blob} file the photo
 * @param {(fraction: number) => void} onProgress
 * @param {{x:number, y:number, w:number, h:number}|null} crop the part to read, as fractions of the photo
 * @returns {Promise<string>} the raw text found
 */
export async function readText(file, onProgress = () => {}, crop = null) {
  const base = new URL('ocr/', document.baseURI).href;
  const image = await prepare(file, crop);
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}core`,
    langPath: `${base}lang`,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(0.3 + m.progress * 0.7);
      else if (typeof m.progress === 'number') onProgress(m.progress * 0.3);
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: crop ? LAYOUT.markedPart : LAYOUT.wholePhoto });
    const { data } = await worker.recognize(image, { rotateAuto: true });
    return data.text || '';
  } finally {
    await worker.terminate();
  }
}

export { extractIngredients } from './label-text.js';
