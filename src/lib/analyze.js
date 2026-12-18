// One call that runs every check on a product for one person's settings.
import { parseIngredients } from './ingredients.js';
import { healthScore } from './score.js';
import { checkAllergens, worstSeverity } from './allergens.js';
import { gutComfort } from './gut.js';
import { isProteinProduct, proteinRating } from './protein.js';
import { dataQuality } from './quality.js';
import { SOURCE_NAMES } from './rules.js';

const RANK = { none: 0, unknown: 1, traces: 2, contains: 3 };

export function analyze(product, settings = {}, proteinOverride) {
  const parsed = parseIngredients(product.ingredientsText);
  const health = healthScore(product, parsed, settings);
  let allergens = checkAllergens(product, parsed, settings.allergies);
  const altTags = [...(product.altAllergensTags || []), ...(product.altTracesTags || [])];
  if (product.altIngredientsText || altTags.length) {
    // A second source: an allergen is flagged when either source lists it.
    const altProduct = { ...product, allergensTags: product.altAllergensTags || [], tracesTags: product.altTracesTags || [] };
    const alt = checkAllergens(altProduct, parseIngredients(product.altIngredientsText || ''), settings.allergies);
    const other = SOURCE_NAMES[product.sources?.other] || 'the second source';
    allergens = allergens.map((a, i) => (RANK[alt[i].status] > RANK[a.status] ? { ...alt[i], why: `${alt[i].why} (from ${other} only)` } : a));
  }
  const gut = gutComfort(product, parsed, settings.gut);
  const isProtein = isProteinProduct(product, parsed, proteinOverride);
  const protein = isProtein ? proteinRating(product, parsed, settings) : null;
  return {
    product, parsed, health, allergens, allergenSeverity: worstSeverity(allergens), gut, isProtein, protein,
    quality: dataQuality(product, parsed),
  };
}
