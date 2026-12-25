// How a product is used, read from its name. The beauty database rarely carries a category, and
// the score depends on whether a product stays on the skin or is rinsed off.
import { USE_WORDS, NEEDS_ACTIVE } from './rules.js';

/** 'leaveOn' | 'rinseOff' | 'lips' | 'sprayPowder', or null when the name does not settle it. */
export function guessUse(name) {
  const text = String(name || '').toLowerCase();
  for (const { use, pattern } of USE_WORDS) if (pattern.test(text)) return use;
  return null;
}

/** For a product that carries a "Drug Facts" panel: what it is and the pattern its active must match. */
export function drugFactsKind(name) {
  const text = String(name || '').toLowerCase();
  return NEEDS_ACTIVE.find((k) => k.name.test(text)) || null;
}
