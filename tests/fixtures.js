// Typical label values for the worked examples used when the scoring was designed.
const base = {
  code: '0', name: '', brand: '', ingredientsText: '', novaGroup: null, additivesTags: [], allergensTags: [],
  tracesTags: [], labelsTags: [], categoriesTags: [], per100: {}, perServing: {}, servingG: null, kind: 'food', source: 'off',
};
const make = (over) => ({ ...base, ...over });

export const oats = make({
  name: 'Old Fashioned Rolled Oats', ingredientsText: 'Whole grain rolled oats.', novaGroup: 1,
  per100: { sugars: 1, sodiumMg: 5, satFat: 1.2, fiber: 10, protein: 13, kcal: 380, fat: 6.5 },
});
export const naturalPB = make({
  name: 'Natural Peanut Butter', ingredientsText: 'Dry roasted peanuts, salt.', novaGroup: 3,
  per100: { sugars: 6, sodiumMg: 200, satFat: 10, fiber: 6, protein: 25, kcal: 600, fat: 50 },
});
export const conventionalPB = make({
  name: 'Creamy Peanut Butter', novaGroup: 4,
  ingredientsText: 'Roasted peanuts, sugar, contains 2% or less of: molasses, fully hydrogenated vegetable oils (rapeseed and soybean), mono and diglycerides, salt.',
  per100: { sugars: 10, sodiumMg: 430, satFat: 10, fiber: 6, protein: 22, kcal: 590, fat: 50 },
});
export const dietSoda = make({
  name: 'Diet Cola', kind: 'drink', novaGroup: 4, categoriesTags: ['beverages', 'sodas'],
  ingredientsText: 'Carbonated water, caramel color, aspartame, phosphoric acid, potassium benzoate, natural flavors, citric acid, caffeine.',
  per100: { sugars: 0, sodiumMg: 11, satFat: 0, fiber: 0, protein: 0, kcal: 0, fat: 0 },
});
export const frostedCereal = make({
  name: 'Frosted Flakes', novaGroup: 4,
  ingredientsText: 'Milled corn, sugar, malt flavor, contains 2% or less of salt. Vitamins and Minerals: iron (ferric phosphate), niacinamide, vitamin B6 (pyridoxine hydrochloride), vitamin B2 (riboflavin), vitamin B1 (thiamin hydrochloride), folic acid, vitamin D3, vitamin B12. BHT added to packaging for freshness.',
  per100: { sugars: 35, sodiumMg: 500, satFat: 0.5, fiber: 3, protein: 4, kcal: 375, fat: 0 },
});
export const bacon = make({
  name: 'Bacon', novaGroup: 4,
  ingredientsText: 'Pork, water, salt, sugar, sodium phosphates, sodium erythorbate, sodium nitrite.',
  per100: { sugars: 0, sodiumMg: 1700, satFat: 13, fiber: 0, protein: 37, kcal: 540, fat: 42 },
});
export const crackers = make({
  name: 'Snack Crackers', novaGroup: 4,
  ingredientsText: 'Enriched flour (wheat flour, niacin, reduced iron, thiamine mononitrate, riboflavin, folic acid), soybean oil, sugar, partially hydrogenated cottonseed oil, salt, soy lecithin. May contain peanuts.',
  per100: { sugars: 8, sodiumMg: 800, satFat: 4, fiber: 2, protein: 7, kcal: 490, fat: 22 },
});
export const wheyIsolate = make({
  name: 'Unflavored Whey Protein Isolate', kind: 'powder', categoriesTags: ['dietary-supplements', 'protein-powders'],
  ingredientsText: 'Whey protein isolate, sunflower lecithin.',
  perServing: { sugars: 0, sodiumMg: 50, satFat: 0, fiber: 0, protein: 25, kcal: 110, fat: 0.5 }, servingG: 28,
});
export const flavoredWhey = make({
  name: 'Chocolate Whey Protein Powder', kind: 'powder', categoriesTags: ['protein-powders'],
  ingredientsText: 'Protein blend (whey protein isolate, whey protein concentrate), cocoa (processed with alkali), natural and artificial flavors, soy lecithin, xanthan gum, sucralose, salt.',
  perServing: { sugars: 2, sodiumMg: 130, satFat: 1, fiber: 1, protein: 24, kcal: 130, fat: 1.5 }, servingG: 32,
});
export const peaRice = make({
  name: 'Vanilla Plant Protein', kind: 'powder', categoriesTags: ['protein-powders'],
  ingredientsText: 'Pea protein isolate, brown rice protein, natural flavors, guar gum, stevia leaf extract, sea salt.',
  perServing: { sugars: 0, sodiumMg: 300, satFat: 0.5, fiber: 1, protein: 20, kcal: 120, fat: 2 }, servingG: 30,
});
export const peaOnly = make({
  name: 'Vanilla Pea Protein', kind: 'powder', categoriesTags: ['protein-powders'],
  ingredientsText: 'Pea protein isolate, natural flavors, guar gum, stevia leaf extract, sea salt.',
  perServing: { sugars: 0, sodiumMg: 300, satFat: 0.5, fiber: 1, protein: 20, kcal: 120, fat: 2 }, servingG: 30,
});
export const collagen = make({
  name: 'Collagen Peptides Protein Powder', kind: 'powder', categoriesTags: ['protein-powders'],
  ingredientsText: 'Bovine collagen peptides.',
  perServing: { sugars: 0, sodiumMg: 60, satFat: 0, fiber: 0, protein: 18, kcal: 70, fat: 0 }, servingG: 20,
});
export const rtdShake = make({
  name: 'Chocolate Protein Shake', kind: 'drink', categoriesTags: ['beverages', 'protein-shakes'],
  ingredientsText: 'Water, milk protein concentrate, calcium caseinate, cocoa powder (processed with alkali), high oleic sunflower oil, natural and artificial flavors, cellulose gel, cellulose gum, carrageenan, sucralose, acesulfame potassium, salt, dipotassium phosphate, Vitamin and Mineral Blend (magnesium phosphate, tricalcium phosphate, sodium ascorbate, zinc sulfate, niacinamide, vitamin A palmitate, vitamin D3, vitamin B12).',
  per100: { sugars: 0.3, sodiumMg: 95, satFat: 0.15, fiber: 0.9, protein: 9.2, kcal: 49, fat: 0.9 },
  perServing: { sugars: 1, sodiumMg: 310, satFat: 0.5, fiber: 3, protein: 30, kcal: 160, fat: 3 }, servingG: 325,
});
export const granolaBar = make({
  name: 'Chewy Granola Bar', novaGroup: 4,
  ingredientsText: 'Whole grain oats, chicory root extract, honey, almonds, sorbitol, wheat flour, milk chocolate (sugar, cocoa butter, milk, soy lecithin), salt.',
  per100: { sugars: 25, sodiumMg: 250, satFat: 4, fiber: 12, protein: 8, kcal: 420, fat: 15 },
});
export const noData = make({ name: 'Mystery Snack' });
