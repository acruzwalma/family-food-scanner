// Reads the text in a label photo, entirely on this phone. No photo leaves the device.
import { createWorker } from 'tesseract.js';

const MAX_SIDE = 2000;

async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** @returns {Promise<string>} the raw text found in the photo */
export async function readText(file, onProgress = () => {}) {
  const base = new URL('ocr/', document.baseURI).href;
  const image = await shrink(file);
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
    const { data } = await worker.recognize(image);
    return data.text || '';
  } finally {
    await worker.terminate();
  }
}

export { extractIngredients } from './label-text.js';
