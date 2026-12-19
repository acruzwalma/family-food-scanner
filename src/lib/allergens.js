// Allergen checks: gluten, peanut and tree nuts. This never reports "safe": the best result is "none listed".
import { ALLERGENS } from './rules.js';
import { names } from './ingredients.js';

/**
 * status: 'contains' | 'traces' | 'unknown' | 'none'
 * severity (depends on the person's mode): 'danger' | 'warn' | 'note' | 'quiet'
 */
export function checkAllergen(id, product, parsed, mode) {
  const rule = ALLERGENS[id];
  const tagHit = (tags) => (tags || []).some((t) => rule.tag.test(String(t).toLowerCase()));
  // Wording that looks like the allergen and is not, taken out before the text is checked.
  const clean = (text) => (rule.except ? text.replace(rule.except, ' ') : text);
  const inStatement = (text) => rule.contains.test(clean(text)) || Boolean(rule.statement && rule.statement.test(clean(text)));
  const labelText = `${(product.labelsTags || []).join(' ')} ${product.name || ''}`.toLowerCase();
  const labeledFree = rule.freeLabel.test(labelText);

  const hits = parsed.leaves.filter((l) => rule.contains.test(clean(l.text)) || (rule.exact && rule.exact.test(l.text)));
  const statementContains = inStatement(parsed.containsStatement);
  const cross = rule.crossContact
    ? parsed.leaves.filter((l) => rule.crossContact.test(l.text) && !rule.freeLabel.test(l.text))
    : [];
  const statementTraces = inStatement(parsed.mayContainStatement);

  let status = 'none';
  let why = '';
  if (hits.length || statementContains || tagHit(product.allergensTags)) {
    status = 'contains';
    if (hits.length) why = `Listed: ${names(hits).slice(0, 3).join(', ')}`;
    else if (statementContains) why = 'Declared on the label';
    // Only the database's own allergen field says so. Volunteers fill that in, and not always correctly.
    else why = parsed.hasText ? 'Declared in the database entry, but not named in its ingredient list' : 'Declared in the database entry';
    // Still a warning: the database entry says it is there. But the reason is spelled out.
    if (!hits.length && !statementContains && rule.notCounted && parsed.leaves.some((l) => rule.notCounted.test(l.text))) why = rule.notCountedNote;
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
    unknown: `${rule.single || label} data missing, check the label`,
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
