// Cleans a label photo up for the text reader. The reader was built for scanned pages: flat,
// evenly lit, black on white. A photo of a package has a shadow across it, a shine from the
// kitchen light, grain, and often pale print on a dark wrapper. Given such a picture as it is,
// the reader frequently finds no block of text at all. This turns it into the page it expects.
// Plain arithmetic on grey values, with no browser in it, so that it can be tested by itself.

export const CLEAN = {
  // The light falling on the package is estimated by blurring the print away. The blur reaches
  // this share of the picture's longest side.
  lightShare: 1 / 60,
  minRadius: 8,
  // Grain is smoothed over this many pixels before the print is told from the background.
  smooth: 1,
  // Print covers the smaller part of a label. Whichever side of the background has the longer
  // tail of values is the print: pale print when the bright tail is longer by this factor.
  paleBy: 1.25,
  // After the light is evened out, the darkest `inkShare` of the picture is taken as full ink,
  // and anything within `paper` of the background as blank paper.
  inkShare: 0.02,
  paper: 0.9,
};

/** A box blur run across and then down. Twice over, it is close to a soft blur. */
export function boxBlur(src, width, height, radius) {
  const n = radius * 2 + 1;
  const at = (v, max) => Math.min(max - 1, Math.max(0, v));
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
}

/** The value below which the given share of a list of 0-255 values falls. */
function percentile(values, share, step = 5) {
  const counts = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < values.length; i += step) { counts[Math.max(0, Math.min(255, Math.round(values[i])))] += 1; total += 1; }
  let seen = 0;
  for (let v = 0; v < 256; v++) { seen += counts[v]; if (seen >= total * share) return v; }
  return 255;
}

/**
 * Evens out the light and returns dark print on white paper, whichever way round the label was.
 * @param {Float32Array} grey values 0-255, changed in place
 * @returns {{grey: Float32Array, pale: boolean}} `pale` says the print was lighter than its background
 */
export function flattenGrey(grey, width, height) {
  const n = width * height;
  const radius = Math.max(CLEAN.minRadius, Math.round(Math.max(width, height) * CLEAN.lightShare));
  const smooth = boxBlur(grey, width, height, CLEAN.smooth);
  let light = boxBlur(boxBlur(smooth, width, height, radius), width, height, radius);
  // How far the print stands out from the light around it, on either side.
  const offset = new Float32Array(n);
  for (let i = 0; i < n; i++) offset[i] = smooth[i] - light[i] + 128;
  const darkTail = 128 - percentile(offset, 0.02);
  const brightTail = percentile(offset, 0.98) - 128;
  const pale = brightTail > darkTail * CLEAN.paleBy;
  if (pale) {
    for (let i = 0; i < n; i++) { smooth[i] = 255 - smooth[i]; }
    light = light.map((v) => 255 - v);
  }
  // Each pixel as a share of the light around it: 1 is blank paper, less is ink.
  const ratio = new Float32Array(n);
  for (let i = 0; i < n; i++) ratio[i] = Math.min(255, (smooth[i] / Math.max(1, light[i])) * 200);
  const ink = percentile(ratio, CLEAN.inkShare);
  const paper = 200 * CLEAN.paper;
  const span = Math.max(1, paper - ink);
  for (let i = 0; i < n; i++) grey[i] = Math.max(0, Math.min(255, ((ratio[i] - ink) / span) * 255));
  return { grey, pale };
}
