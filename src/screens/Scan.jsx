import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../store.jsx';
import { Pencil } from '../ui.jsx';
import { scanTarget } from '../beauty/state.js';

export function Scan() {
  const videoRef = useRef(null);
  const [status, setStatus] = useState('starting'); // starting | scanning | error
  const [error, setError] = useState('');
  const [denied, setDenied] = useState(false);
  // Counts the tries, so that asking for the camera again starts it afresh.
  const [attempt, setAttempt] = useState(0);
  const [torch, setTorch] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [manual, setManual] = useState('');

  useEffect(() => {
    let scanner = null;
    let cancelled = false;
    setStatus('starting');
    (async () => {
      try {
        const { startScanner } = await import('../lib/scanner.js');
        if (cancelled) return;
        scanner = await startScanner(videoRef.current, (code) => {
          if (navigator.vibrate) navigator.vibrate(60);
          go(scanTarget(code));
        });
        if (cancelled) return scanner.stop();
        setTorch(() => scanner.torch);
        setStatus('scanning');
      } catch (e) {
        if (cancelled) return;
        const refused = Boolean(e) && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        setDenied(refused);
        // A phone asks again when the camera is asked for again, so a slip of the finger is no reason to restart the app.
        setError(refused
          ? (attempt === 0 ? 'The camera was not allowed.' : 'The camera is still not allowed. If the phone did not ask, allow the camera for this app in the phone\'s Settings.')
          : 'The camera could not be started.');
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      if (scanner) scanner.stop();
    };
  }, [attempt]);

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
    if (code.length >= 8 && code.length <= 14) go(scanTarget(code));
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
        {status === 'error' && (
          <div class="message">
            <p style={{ margin: '0 0 12px' }}>{error}</p>
            <button class="btn primary" onClick={() => setAttempt(attempt + 1)}>{denied ? 'Allow the camera' : 'Try the camera again'}</button>
            <p class="small" style={{ margin: '12px 0 0', opacity: 0.85 }}>Or type the barcode below.</p>
          </div>
        )}
        {torch && (
          <button class="torch" aria-label="Flashlight" aria-pressed={String(torchOn)} onClick={toggleTorch}>🔦</button>
        )}
      </div>

      <form class="card" style={{ marginTop: '12px' }} onSubmit={submitManual}>
        <label class="field">
          <span>Or type the barcode</span>
          <div class="row">
            <input type="tel" inputmode="numeric" placeholder="Numbers under the bars" value={manual}
              onInput={(e) => setManual(e.currentTarget.value)} />
            <button class="btn primary" disabled={!validManual}>Look up</button>
          </div>
        </label>
      </form>
      <button class="btn block" onClick={() => go(`/label/new-${Date.now()}`)}><Pencil /> No barcode? Add a label</button>
    </div>
  );
}
