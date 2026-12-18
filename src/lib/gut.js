// Gut comfort add-on: flags known digestive triggers and gives a Low / Moderate / High rating
// based on FODMAP content. A guide to likely triggers, not a diagnosis.
import { GUT_TRIGGERS, HIGH_FAT_PER_100G } from './rules.js';
import { names } from './ingredients.js';

function leafMatches(trigger, leaf) {
  if (trigger.except && trigger.except.test(leaf.text)) return false;
  return trigger.pattern.test(leaf.text) || (trigger.exact ? trigger.exact.test(leaf.text) : false);
}

/**
 * @param {{enabled:boolean, triggers:string[]}} gutSettings
 * @returns {null | {level:'low'|'moderate'|'high'|'unknown', label:string, found:object[], highlighted:object[]}}
 */
export function gutComfort(product, parsed, gutSettings) {
  if (!gutSettings?.enabled) return null;
  const selected = new Set(gutSettings.triggers || []);
  if (!parsed.hasText) {
    return { level: 'unknown', label: 'Unknown', found: [], highlighted: [], note: 'No ingredient list to check' };
  }

  const found = [];
  for (const trigger of GUT_TRIGGERS) {
    if (trigger.nutrient) {
      const fat = product.per100?.fat;
      if (typeof fat === 'number' && fat >= HIGH_FAT_PER_100G && product.kind === 'food') {
        found.push({ id: trigger.id, label: trigger.label, fodmap: false, weight: 0, hits: [`${Math.round(fat)} g fat per 100 g`] });
      }
      continue;
    }
    const leaves = parsed.leaves.filter((l) => leafMatches(trigger, l));
    if (!leaves.length) continue;
    // Earlier in the list means more of it. Sugar alcohols count fully wherever they appear.
    const early = leaves.some((l) => l.top < 3);
    const weight = trigger.fodmap ? (trigger.strong || early ? 2 : 1) : 0;
    found.push({ id: trigger.id, label: trigger.label, fodmap: trigger.fodmap, weight, hits: names(leaves).slice(0, 4) });
  }

  const total = found.reduce((s, f) => s + f.weight, 0);
  const level = total >= 3 ? 'high' : total >= 1 ? 'moderate' : 'low';
  for (const f of found) f.selected = selected.has(f.id);
  return {
    level,
    label: { low: 'Low', moderate: 'Moderate', high: 'High' }[level],
    found: found.filter((f) => f.fodmap || f.selected),
    highlighted: found.filter((f) => f.selected),
  };
}
