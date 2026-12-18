import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../store.jsx';

export function Scan() {
  const videoRef = useRef(null);
  const [status, setStatus] = useState('starting'); // starting | scanning | error
  const [error, setError] = useState('');
  const [torch, setTorch] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [manual, setManual] = useState('');

  useEffect(() => {
    let scanner = null;
    let cancelled = false;
    (async () => {
      try {
        const { startScanner } = await import('../lib/scanner.js');
        if (cancelled) return;
        scanner = await startScanner(videoRef.current, (code) => {
          if (navigator.vibrate) navigator.vibrate(60);
          go(`/product/${code}`);
        });
        if (cancelled) return scanner.stop();
        setTorch(() => scanner.torch);
        setStatus('scanning');
      } catch (e) {
        if (cancelled) return;
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        setError(denied
          ? 'Camera access is blocked. Allow the camera for this site in your browser settings, or type the barcode below.'
          : 'The camera could not be started. You can type the barcode below.');
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      if (scanner) scanner.stop();
    };
  }, []);

  const toggleTorch = async () => {
    try {
      await torch(!torchOn);
      setTorchOn(!torchOn);
    } catch {
      setTorch(null);
    }
  };

  const submitManual = (e) => {
    e.preventDefault();
    const code = manual.replace(/\D/g, '');
    if (code.length >= 8 && code.length <= 14) go(`/product/${code}`);
  };
  const validManual = /^\d{8,14}$/.test(manual.replace(/\D/g, ''));

  return (
    <div class="screen">
      <h1>Scan a barcode</h1>
      <p class="muted">Hold the barcode inside the frame.</p>
      <div class="scanner">
        <video ref={videoRef} muted playsinline />
        {status === 'scanning' && <div class="frame" />}
        {status === 'scanning' && <div class="hint">Looking for a barcode…</div>}
        {status === 'starting' && <div class="message">Starting the camera…</div>}
        {status === 'error' && <div class="message">{error}</div>}
        {torch && (
          <button class="torch" aria-label="Flashlight" aria-pressed={String(torchOn)} onClick={toggleTorch}>🔦</button>
        )}
      </div>

      <form class="card" style={{ marginTop: 12 }} onSubmit={submitManual}>
        <label class="field">
          <span>Or type the barcode</span>
          <div class="row">
            <input type="tel" inputmode="numeric" placeholder="Numbers under the bars" value={manual}
              onInput={(e) => setManual(e.currentTarget.value)} />
            <button class="btn primary" disabled={!validManual}>Look up</button>
          </div>
        </label>
      </form>
      <button class="btn block" onClick={() => go(`/label/new-${Date.now()}`)}>No barcode? Photo the label</button>
    </div>
  );
}
