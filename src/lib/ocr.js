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

// A second look at a Nutrition Facts panel uses a sharpened copy of the picture. Sharpening rescues
// an out-of-focus photo and can spoil a good one, so it is never used alone: the two readings are
// compared number by number (see panel-text.js). The radius grows with the picture.
const SHARPEN = { radiusPerPixel: 1 / 325, amount: 2 };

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

/** Sharpens grey values in place: each pixel is pushed away from the average of its surroundings. */
export function sharpenGrey(grey, width, height, radius, amount) {
  const n = radius * 2 + 1;
  const at = (v, max) => Math.min(max - 1, Math.max(0, v));
  // A box blur run twice, across and then down, is close to a soft blur and takes one pass per row.
  const blur = (src) => {
    const across = new Float32Array(width * height);
    const out = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += src[y * width + at(x, width)];
      for (let x = 0; x < width; x++) {
        across[y * width + x] = sum / n;
        sum += src[y * width + at(x + radius + 1, width)] - src[y * width + at(x - radius, width)];
      }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += across[at(y, height) * width + x];
      for (let y = 0; y < height; y++) {
        out[y * width + x] = sum / n;
        sum += across[at(y + radius + 1, height) * width + x] - across[at(y - radius, height) * width + x];
      }
    }
    return out;
  };
  const soft = blur(blur(grey));
  for (let i = 0; i < grey.length; i++) grey[i] = Math.max(0, Math.min(255, grey[i] + amount * (grey[i] - soft[i])));
  return grey;
}

/** A grey, sharpened copy of a prepared picture. */
function sharpened(canvas) {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  const image = ctx.getImageData(0, 0, copy.width, copy.height);
  const d = image.data;
  const grey = new Float32Array(copy.width * copy.height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const radius = Math.max(1, Math.round(Math.max(copy.width, copy.height) * SHARPEN.radiusPerPixel));
  sharpenGrey(grey, copy.width, copy.height, radius, SHARPEN.amount);
  for (let i = 0; i < grey.length; i++) { d[i * 4] = grey[i]; d[i * 4 + 1] = grey[i]; d[i * 4 + 2] = grey[i]; }
  ctx.putImageData(image, 0, 0);
  return copy;
}

/** Starts the reader, hands it to `job`, and always shuts it down again. `job` reports its own progress. */
async function withReader(crop, onLoad, job) {
  const base = new URL('ocr/', document.baseURI).href;
  let recognizing = () => {};
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}core`,
    langPath: `${base}lang`,
    logger: (m) => {
      if (m.status === 'recognizing text') recognizing(m.progress);
      else if (typeof m.progress === 'number') onLoad(m.progress);
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: crop ? LAYOUT.markedPart : LAYOUT.wholePhoto });
    const read = async (image, onProgress) => {
      recognizing = onProgress;
      const { data } = await worker.recognize(image, { rotateAuto: true });
      return data.text || '';
    };
    return await job(read);
  } finally {
    await worker.terminate();
  }
}

/**
 * @param {Blob} file the photo
 * @param {(fraction: number) => void} onProgress
 * @param {{x:number, y:number, w:number, h:number}|null} crop the part to read, as fractions of the photo
 * @returns {Promise<string>} the raw text found
 */
export async function readText(file, onProgress = () => {}, crop = null) {
  const image = await prepare(file, crop);
  return withReader(crop, (p) => onProgress(p * 0.3), (read) => read(image, (p) => onProgress(0.3 + p * 0.7)));
}

/**
 * Reads a Nutrition Facts panel. When the first reading leaves anything open, the picture is
 * read a second time, sharpened, so the two can be compared.
 * @param {(text: string) => boolean} isSettled says whether a reading needs no second look
 * @returns {Promise<{first: string, second: string}>} `second` is empty when one reading was enough
 */
export async function readPanel(file, onProgress = () => {}, crop = null, isSettled = () => false) {
  const image = await prepare(file, crop);
  return withReader(crop, (p) => onProgress(p * 0.2), async (read) => {
    const first = await read(image, (p) => onProgress(0.2 + p * 0.4));
    if (isSettled(first)) { onProgress(1); return { first, second: '' }; }
    const second = await read(sharpened(image), (p) => onProgress(0.6 + p * 0.4));
    return { first, second };
  });
}

export { extractIngredients } from './label-text.js';
