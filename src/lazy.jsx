// A screen that is fetched the first time it is shown, and not when the app starts. The beauty
// and supplements sections are loaded this way, so a phone that only uses the food side starts as
// fast as it did before they existed.
import { useEffect, useState } from 'preact/hooks';
import { Spinner } from './ui.jsx';

/**
 * @param {() => Promise<object>} load fetches the file the screen is in
 * @param {(module: object) => Function} pick takes the screen out of it
 * @param {{quiet?: boolean}} [how] quiet: show nothing while it loads (a part of a page, not a page)
 */
export function lazyScreen(load, pick, { quiet = false } = {}) {
  let Screen = null;
  let loading = null;
  const fetchIt = () => {
    loading = loading || load().then((module) => { Screen = pick(module); }).catch((e) => { loading = null; throw e; });
    return loading;
  };
  // `before` is drawn above the screen once it is ready, so a page is never shown half made.
  function Lazy({ before = null, ...props }) {
    const [state, setState] = useState(Screen ? 'ready' : 'loading');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
      // It may have arrived between this screen being drawn and now: draw it again with the screen in.
      if (Screen) { setState('ready'); return undefined; }
      let live = true;
      fetchIt().then(() => { if (live) setState('ready'); }, () => { if (live) setState('failed'); });
      return () => { live = false; };
    }, [attempt]);
    if (Screen) return <>{before}<Screen {...props} /></>;
    if (quiet) return null;
    if (state === 'failed') {
      return (
        <div class="screen"><div class="card">
          <p style={{ marginTop: 0 }}>This part of the app could not be loaded. Check the connection.</p>
          <button class="btn block" onClick={() => { setState('loading'); setAttempt(attempt + 1); }}>Try again</button>
        </div></div>
      );
    }
    return <div class="screen"><Spinner label="Loading…" /></div>;
  }
  // Fetches it ahead of time, quietly, so the first tap does not wait.
  Lazy.preload = () => { fetchIt().catch(() => {}); };
  return Lazy;
}
