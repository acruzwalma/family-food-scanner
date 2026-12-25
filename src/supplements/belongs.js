// Which section a product from the food database belongs to. The food database also holds
// vitamins and herbal products, filed under dietary supplements. Those open in Supplements, even
// when the person is in Food: as a food they would get no proper score.
// Protein powders, shakes and bars stay with Food, which rates their protein.

const SUPPLEMENT_CATEGORY = /dietary-supplement|food-supplement|vitamin|mineral-supplement|multivitamin|probiotic|herbal-supplement|omega-3|fish-oil/i;
const STAYS_FOOD = /protein|whey|casein|meal[- ]replacement|shake|bars?\b|bodybuilding|drink|beverage|water|juice|cereal|milk|yogh?urt|tea\b|coffee/i;
// With no nutrition figures in the database, a name like these is a supplement and not a food.
const SUPPLEMENT_NAME = /\b(?:multi[- ]?vitamins?|vitamins?\s+(?:[abcdek]\d{0,2}|b[- ]?complex)|d-?3|b-?12|dietary supplement|softgels?|capsules?|caplets?|melatonin|probiotics?|fish oil|omega[- ]?3|prenatal|magnesium|zinc|calcium|biotin|ashwagandha|turmeric|elderberry|glucosamine|collagen peptides|coq-?10|creatine)\b/i;

/** True when a product found in the food database should open in the Supplements section. */
export function belongsToSupplements(product) {
  if (!product) return false;
  const name = String(product.name || '');
  const categories = (product.categoriesTags || []).join(' ');
  if (STAYS_FOOD.test(name) || STAYS_FOOD.test(categories.replace(/dietary-supplements?|food-supplements?/gi, ''))) return false;
  if (SUPPLEMENT_CATEGORY.test(categories)) return true;
  const kcal = product.per100 ? product.per100.kcal : null;
  return (kcal === null || kcal === undefined) && SUPPLEMENT_NAME.test(name);
}
