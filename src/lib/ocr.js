// Reads the text in a label photo, entirely on this phone. No photo leaves the device.
import { createWorker } from 'tesseract.js';
import { flattenGrey } from './picture.js';

// The reader does best when the picture is neither huge nor tiny. Measured on a label screenshot
// and on tilted, blurred test photos, these settings read every ingredient word:
//   - straighten the picture first (hand-held photos are never level);
//   - for a whole photo, let the reader work out the layout, so a Nutrition Facts panel beside the
//     ingredients is read as its own column and not straight across;
//   - for a part the person marked, treat it as one block of text, which copes better with blur.
export const LONGEST_SIDE = { max: 2600, min: 1400, maxEnlarge: 3 };
// A part the person marked is mostly print, and small print at that: a list four lines deep can run
// the whole width of the label. It is kept at the size the camera took it, and enlarged if small.
// (At 2600 a wide box was being shrunk, which cost a real photo a fifth of its words.)
export const MARKED_SIDE = { max: 3600, min: 2200, maxEnlarge: 3 };
const LAYOUT = { wholePhoto: '3', markedPart: '6' };
// Before it reads, the reader turns the picture into pure black and white. Its usual way picks one
// cut-off between dark and light for the whole picture, which loses print on a coloured or unevenly
// lit package: dark red on orange came back as nothing at all. Its "local" way decides for each
// small area by itself. Measured on a real photo of a wrapper: 0 of 74 words right the usual way, 57 the local way.
export const BLACK_AND_WHITE = { whole: '0', local: '2' };

/** How much to scale a region of the given size. Small regions are enlarged, huge ones reduced. */
export function scaleFor(width, height, side = LONGEST_SIDE) {
  const longest = Math.max(width, height);
  if (longest > side.max) return side.max / longest;
  if (longest < side.min) return Math.min(side.maxEnlarge, side.min / longest);
  return 1;
}

// A second look at a Nutrition Facts panel uses a sharpened copy of the picture. Sharpening rescues
// an out-of-focus photo and can spoil a good one, so it is never used alone: the two readings are
// compared number by number (see panel-text.js). The radius grows with the picture.
const SHARPEN = { radiusPerPixel: 1 / 325, amount: 2 };

/**
 * Opens the photo the same way the screen that shows it does: as a picture element. A phone stores
 * which way up a photo was taken as a note inside the file. A picture element always obeys that
 * note; the quicker way of opening a file does not on every phone, and then a box drawn on the
 * upright picture would be cut out of the sideways or upside-down one.
 */
async function open(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // The picture is already decoded, so the address can go.
    URL.revokeObjectURL(url);
  }
}

/** @param crop {x, y, w, h} as fractions of the picture, or null for all of it */
async function prepare(file, crop, side = LONGEST_SIDE) {
  const picture = await open(file);
  const bitmap = { width: picture.naturalWidth, height: picture.naturalHeight };
  const area = crop
    ? { x: crop.x * bitmap.width, y: crop.y * bitmap.height, w: crop.w * bitmap.width, h: crop.h * bitmap.height }
    : { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
  const scale = scaleFor(area.w, area.h, side);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.w * scale));
  canvas.height = Math.max(1, Math.round(area.h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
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

/**
 * A cleaned-up copy: grey, with the light evened out, as dark print on white paper (see picture.js),
 * and a white margin round it, which the reader needs to find print that runs to the edge.
 */
function cleaned(canvas) {
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  const grey = new Float32Array(canvas.width * canvas.height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  flattenGrey(grey, canvas.width, canvas.height);
  for (let i = 0; i < grey.length; i++) { d[i * 4] = grey[i]; d[i * 4 + 1] = grey[i]; d[i * 4 + 2] = grey[i]; d[i * 4 + 3] = 255; }
  const margin = Math.round(Math.max(canvas.width, canvas.height) * MARGIN_SHARE);
  // Work on a copy of the pixels: the picture itself is read again, and shown to the person.
  const copy = document.createElement('canvas');
  copy.width = canvas.width + margin * 2;
  copy.height = canvas.height + margin * 2;
  const out = copy.getContext('2d');
  out.fillStyle = '#fff';
  out.fillRect(0, 0, copy.width, copy.height);
  out.putImageData(image, margin, margin);
  return copy;
}
const MARGIN_SHARE = 0.02;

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
    const read = async (image, onProgress, method = BLACK_AND_WHITE.whole) => {
      recognizing = onProgress;
      await worker.setParameters({ thresholding_method: method });
      const { data } = await worker.recognize(image, { rotateAuto: true }, { text: true, blocks: true });
      const lines = [];
      for (const block of data.blocks || []) for (const para of block.paragraphs || []) for (const line of para.lines || []) {
        lines.push({ text: (line.text || '').trim(), confidence: line.confidence, words: (line.words || []).map((w) => ({ text: w.text, confidence: w.confidence })) });
      }
      const text = new String(data.text || '');
      text.lines = lines;
      return text;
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

/**
 * Reads an ingredient list, up to three ways, and keeps the best reading: the photo with the
 * reader's local black-and-white, then its usual one, then a cleaned-up copy. It stops at the
 * first reading that is clearly good.
 * @param {(lines: {text: string, confidence: number}[]) => {good: boolean, score: number}} judge how well a reading came out
 * @returns {Promise<{lines: object[], picture: HTMLCanvasElement}>} the best reading line by line, and the part of the photo it was read from
 */
export async function readList(file, onProgress = () => {}, crop = null, judge = () => ({ good: true, score: 0 })) {
  const image = await prepare(file, crop, crop ? MARKED_SIDE : LONGEST_SIDE);
  const ways = [
    () => [image, BLACK_AND_WHITE.local],
    () => [image, BLACK_AND_WHITE.whole],
    () => [cleaned(image), BLACK_AND_WHITE.whole],
  ];
  const lines = await withReader(crop, (p) => onProgress(p * 0.15), async (read) => {
    let best = null;
    for (let i = 0; i < ways.length; i++) {
      const [picture, method] = ways[i]();
      const reading = await read(picture, (p) => onProgress(0.15 + ((i + p) / ways.length) * 0.85), method);
      const verdict = judge(reading.lines);
      if (!best || verdict.score > best.verdict.score) best = { lines: reading.lines, verdict };
      if (verdict.good) break;
    }
    onProgress(1);
    return best.lines;
  });
  return { lines, picture: image };
}

export { extractIngredients, findHeading } from './label-text.js';
