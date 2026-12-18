// Gluten and peanut checks. This never reports "safe": the best result is "none listed".
import { ALLERGENS } from './rules.js';
import { names } from './ingredients.js';

/**
 * status: 'contains' | 'traces' | 'unknown' | 'none'
 * severity (depends on the person's mode): 'danger' | 'warn' | 'note' | 'quiet'
 */
export function checkAllergen(id, product, parsed, mode) {
  const rule = ALLERGENS[id];
  const tagHit = (tags) => (tags || []).some((t) => rule.tag.test(t));
  const labelText = `${(product.labelsTags || []).join(' ')} ${product.name || ''}`.toLowerCase();
  const labeledFree = rule.freeLabel.test(labelText);

  const hits = parsed.leaves.filter((l) => rule.contains.test(l.text) || (rule.exact && rule.exact.test(l.text)));
  const statementContains = rule.contains.test(parsed.containsStatement);
  const cross = rule.crossContact
    ? parsed.leaves.filter((l) => rule.crossContact.test(l.text) && !rule.freeLabel.test(l.text))
    : [];
  const statementTraces = rule.contains.test(parsed.mayContainStatement);

  let status = 'none';
  let why = '';
  if (hits.length || statementContains || tagHit(product.allergensTags)) {
    status = 'contains';
    why = hits.length ? `Listed: ${names(hits).slice(0, 3).join(', ')}` : 'Declared on the label';
  } else if (statementTraces || tagHit(product.tracesTags)) {
    status = 'traces';
    why = 'The label says it may contain traces';
  } else if (cross.length && !labeledFree) {
    status = 'traces';
    why = rule.crossContactNote;
  } else if (!parsed.hasText && !(product.allergensTags || []).length && !(product.tracesTags || []).length) {
    status = 'unknown';
    why = 'No ingredient or allergen data for this product';
  }

  const strict = mode === 'strict';
  const severity = {
    contains: 'danger',
    traces: strict ? 'warn' : 'note',
    unknown: strict ? 'warn' : 'note',
    none: 'quiet',
  }[status];
  const label = rule.label;
  const message = {
    contains: `Contains ${label.toLowerCase()}`,
    traces: `May contain ${label.toLowerCase()}`,
    unknown: `${label} data missing, check the label`,
    none: `No ${label.toLowerCase()} listed`,
  }[status];
  return { id, label, status, severity, message, why, labeledFree };
}

/** Checks every allergen the person has switched on. */
export function checkAllergens(product, parsed, allergies = {}) {
  return Object.keys(ALLERGENS)
    .filter((id) => allergies[id] && allergies[id] !== 'off')
    .map((id) => checkAllergen(id, product, parsed, allergies[id]));
}

export const SEVERITY_ORDER = ['danger', 'warn', 'note', 'quiet'];
export function worstSeverity(results) {
  return SEVERITY_ORDER.find((s) => results.some((r) => r.severity === s)) || null;
}
