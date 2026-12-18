// Camera barcode reading. Uses a bundled reader so it behaves the same on iPhone and Android.
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Serve the reader's engine from this site instead of an outside CDN.
prepareZXingModule({
  overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
});

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/**
 * Starts the back camera in `video` and calls onCode with the digits of the first barcode seen.
 * @returns {Promise<{stop: () => void, torch: null | ((on: boolean) => Promise<void>)}>}
 */
export async function startScanner(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  await video.play();

  const detector = new BarcodeDetector({ formats: FORMATS });
  let stopped = false;
  let timer = null;
  const tick = async () => {
    if (stopped) return;
    try {
      if (video.readyState >= 2) {
        const found = await detector.detect(video);
        const hit = found.find((f) => /^\d{8,14}$/.test(f.rawValue));
        if (hit && !stopped) {
          stopped = true;
          onCode(hit.rawValue);
          return;
        }
      }
    } catch {
      // A frame that fails to decode is not an error; try the next one.
    }
    timer = setTimeout(tick, 160);
  };
  tick();

  const track = stream.getVideoTracks()[0];
  const canTorch = Boolean(track?.getCapabilities?.().torch);
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    },
    torch: canTorch ? (on) => track.applyConstraints({ advanced: [{ torch: on }] }) : null,
  };
}
