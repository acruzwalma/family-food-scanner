// One call that runs every check on a product for one person's settings.
import { parseIngredients } from './ingredients.js';
import { healthScore } from './score.js';
import { checkAllergens, worstSeverity } from './allergens.js';
import { gutComfort } from './gut.js';
import { isProteinProduct, proteinRating } from './protein.js';
import { dataQuality } from './quality.js';

export function analyze(product, settings = {}, proteinOverride) {
  const parsed = parseIngredients(product.ingredientsText);
  const health = healthScore(product, parsed, settings);
  const allergens = checkAllergens(product, parsed, settings.allergies);
  const gut = gutComfort(product, parsed, settings.gut);
  const isProtein = isProteinProduct(product, parsed, proteinOverride);
  const protein = isProtein ? proteinRating(product, parsed, settings) : null;
  return {
    product, parsed, health, allergens, allergenSeverity: worstSeverity(allergens), gut, isProtein, protein,
    quality: dataQuality(product, parsed),
  };
}
