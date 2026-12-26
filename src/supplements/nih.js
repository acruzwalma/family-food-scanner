// Turns a label record from the NIH Dietary Supplement Label Database into the shape the
// supplement score reads. Pure functions: no network here. The record is typed in by hand at
// NIH, so it can be out of date or hold a slip; the checks on that are a later piece of work.

// Lines of a nutrition panel that are not supplement ingredients.
const PANEL_LINES = /^(calories|calories from fat|total carbohydrates?|carbohydrates?|total sugars?|sugars?|added sugars?|includes .*added sugars?|sodium|total fat|saturated fat|trans fat|polyunsaturated fat|monounsaturated fat|cholesterol|dietary fiber|protein|total protein)$/i;
// What the pack says about itself: used to tell what kind of product it is.
const ABOUT_TYPES = /^(General Statements|Formulation re: Other|Formula re: (Contains|Type)|Brand IP)/i;

const UNITS = { 'Gram(s)': 'g', 'Calorie(s)': 'kcal' };
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/** Who the label is for, from the groups NIH lists. The youngest group named wins. */
export function audienceOf(label) {
  const groups = (label.targetGroups || []).join(' | ');
  if (/infant/i.test(groups)) return 'infant';
  if (/less than 4/i.test(groups) && !/4 or more/i.test(groups)) return 'child1';
  if (/children 4 or more/i.test(groups)) return 'child4';
  if (/pregnan|prenatal/i.test(groups.replace(/not pregnant[^|]*/gi, ''))) return 'pregnancy';
  return 'adult';
}

/**
 * Is this a children's product? NIH names children for many products made for adults and children
 * alike. One sold for children names no adults, or names children under 4.
 */
export function isForChildren(label) {
  const groups = (label.targetGroups || []).join(' | ');
  return /infant|less than 4/i.test(groups) || (/children/i.test(groups) && !/adult|senior|women|\bmen\b/i.test(groups));
}

/** The serving the panel is written for: the fullest one, and how many times a day at most. */
function servingOf(label) {
  const sizes = label.servingSizes || [];
  if (!sizes.length) return { order: null, quantity: null, perDay: 1, unit: '' };
  const fullest = sizes.reduce((best, s) => ((s.maxQuantity || 0) > (best.maxQuantity || 0) ? s : best), sizes[0]);
  return {
    order: fullest.order,
    quantity: fullest.maxQuantity,
    perDay: fullest.maxDailyServings || fullest.minDailyServings || 1,
    unit: fullest.unit || '',
  };
}

function rowOf(row, serving) {
  const list = row.quantity || [];
  const pick = list.find((q) => q.servingSizeOrder === serving.order && q.servingSizeQuantity === serving.quantity)
    || list.find((q) => q.servingSizeOrder === serving.order)
    || list[list.length - 1];
  // "NP" is the database's mark for "not present on the label": the amount is not given.
  const given = pick && pick.unit !== 'NP' && pick.quantity !== null && pick.quantity !== undefined;
  const out = { name: squash(row.name), amount: given ? pick.quantity : null, unit: given ? (UNITS[pick.unit] || pick.unit || '') : '' };
  // The percent of the Daily Value printed beside the amount, kept so the two can be checked against each other.
  const percent = given && pick.dailyValueTargetGroup && pick.dailyValueTargetGroup[0] ? pick.dailyValueTargetGroup[0].percent : null;
  if (typeof percent === 'number' && percent > 0) out.percent = percent;
  if (row.ingredientGroup && row.ingredientGroup !== row.name) out.group = row.ingredientGroup;
  const forms = (row.forms || []).map((f) => squash(f.name)).filter(Boolean);
  if (forms.length) out.forms = forms;
  if (row.notes) out.note = squash(row.notes).slice(0, 160);
  const parts = (row.nestedRows || []).map((r) => rowOf(r, serving));
  if (parts.length) out.parts = parts;
  return out;
}

/** Every name in the "other ingredients" list, including those listed under "contains less than 2% of". */
function otherNames(list, out = []) {
  for (const item of list || []) {
    if (item.name) out.push(squash(item.name));
    for (const form of item.forms || []) if (form.name) out.push(squash(form.name));
    otherNames(item.nestedRows, out);
  }
  return out;
}

/** A product the score can read, from one NIH label record. */
export function fromNihLabel(label) {
  const serving = servingOf(label);
  const statements = label.statements || [];
  const other = label.otheringredients || {};
  return {
    source: 'nih',
    id: label.id,
    code: String(label.upcSku || '').replace(/\D/g, ''),
    name: squash(label.fullName),
    brand: squash(label.brandName),
    entered: label.entryDate || '',
    offMarket: Boolean(label.offMarket),
    form: (label.physicalState || {}).langualCodeDescription || '',
    audience: audienceOf(label),
    forChildren: isForChildren(label),
    serving: serving.quantity ? `${serving.quantity} ${squash(serving.unit)}` : '',
    perDay: serving.perDay,
    facts: (label.ingredientRows || []).filter((row) => !PANEL_LINES.test(squash(row.name))).map((row) => rowOf(row, serving)),
    other: otherNames(other.ingredients).join(', ') || squash(other.text),
    seals: statements.filter((s) => /seal/i.test(s.type || '')).map((s) => squash(s.notes)).join(' | '),
    about: statements.filter((s) => ABOUT_TYPES.test(s.type || '')).map((s) => squash(s.notes)).join(' | ').slice(0, 900),
  };
}
