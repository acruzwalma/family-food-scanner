// Requests to the food databases, with a time limit. A phone's connection can stall without
// failing: the request then neither answers nor errors, and without a limit the app would wait
// for it for ever.

// The databases answer in about a second. Past this, the request is given up as stalled.
export const TIME_LIMIT_MS = 12000;

/**
 * fetch, given up after `ms`. Cancelling through `signal` still works and still raises an
 * AbortError; a request that ran out of time raises an ordinary error that says so.
 */
export async function timedFetch(url, { signal, ...options } = {}, ms = TIME_LIMIT_MS) {
  const limit = new AbortController();
  const cancel = () => limit.abort();
  if (signal) {
    if (signal.aborted) limit.abort();
    else signal.addEventListener('abort', cancel, { once: true });
  }
  let ranOut = false;
  const timer = setTimeout(() => { ranOut = true; limit.abort(); }, ms);
  try {
    const res = await fetch(url, { ...options, signal: limit.signal });
    // The body is part of the request: a stall can come after the first byte too. So it is read
    // here, inside the time limit. An answer that is an error has no body worth reading.
    const body = res.ok ? await res.json() : null;
    return { ok: res.ok, status: res.status, json: () => body };
  } catch (e) {
    if (ranOut) throw new Error('The food database took too long to answer');
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', cancel);
  }
}
