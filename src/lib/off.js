// Open Food Facts: the free public food database. https://world.openfoodfacts.org
// Barcode lookups use the product API. Text search uses the project's separate search service,
// because the older search address on the main site now requires a signed-in account.
import { timedFetch } from './net.js';

const BASE = 'https://world.openfoodfacts.org';
const SEARCH = 'https://search.openfoodfacts.org/search';

// What the database says about its own entry. Used for the data checks only.
const QUALITY_FIELDS = ['states_tags', 'data_quality_errors_tags', 'ingredients_lc', 'lang', 'last_modified_t'];

const FIELDS = [
  'code', 'product_name', 'product_name_en', 'generic_name', 'brands', 'quantity',
  'image_front_small_url', 'image_front_url',
  'image_ingredients_small_url', 'image_ingredients_url', 'image_nutrition_small_url', 'image_nutrition_url',
  'ingredients_text', 'ingredients_text_en', 'ingredients_n',
  'nova_group', 'additives_tags', 'allergens_tags', 'traces_tags', 'labels_tags', 'categories_tags',
  'nutriments', 'serving_size', 'serving_quantity', 'serving_quantity_unit', 'nutrition_data_per',
  ...QUALITY_FIELDS,
].join(',');

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const stripLang = (tags) => (Array.isArray(tags) ? tags.map((t) => String(t).replace(/^[a-z]{2}:/, '')) : []);
// The product API names a field `brands` (text) or `x_tags` (list); the search service uses lists named `x`.
const firstBrand = (brands) => (Array.isArray(brands) ? stripLang(brands)[0] || '' : String(brands || '').split(',')[0]).trim();

function nutrients(n, suffix) {
  const get = (key) => num(n[`${key}_${suffix}`]);
  let sodium = get('sodium');
  if (sodium === null && get('salt') !== null) sodium = get('salt') / 2.5;
  let kcal = get('energy-kcal');
  if (kcal === null && get('energy-kj') !== null) kcal = get('energy-kj') / 4.184;
  if (kcal === null && get('energy') !== null) kcal = get('energy') / 4.184;
  return {
    sugars: get('sugars'),
    addedSugars: get('added-sugars'),
    sodiumMg: sodium === null ? null : sodium * 1000,
    satFat: get('saturated-fat'),
    fiber: get('fiber'),
    protein: get('proteins'),
    kcal,
    fat: get('fat'),
    carbs: get('carbohydrates'),
  };
}

// Milk counts as a drink, like juice and soda.
const DRINK_CATEGORY = /^(beverages|drinks|sodas|juices|waters|plant-based-beverages|energy-drinks|teas|coffees|milks)$|-(beverages|drinks|sodas|juices|milks)$/;
const VOLUME_FOOD = /ice-cream|frozen|dessert|yogurt|soup|broth|sauce|oils?$|oils-|vinegar|condiment|dressing|syrup|honey|spread|cream|condensed|evaporated/;
// Umbrella groups say nothing about one product: "plant-based foods and beverages" holds foods too,
// and "milks, liquid and powder" is on every carton of liquid milk.
const UMBRELLA_CATEGORY = /foods-and-(beverages|drinks)$|^milks-liquid-and-powder$/;
// Not drunk as sold: dry goods, concentrates, and infant formula (mostly sold as powder).
const NOT_DRINK = /dried|dehydrated|powder|instant|to-be-rehydrated|mixes|syrups|capsules|tea-bags|ground|beans|condensed|evaporated|infant|baby-milks|formulas/;
const NOT_DRINK_NAME = /\b(condensed|evaporated|dry milk|formula)\b/;
const POWDER_CATEGORY = /powder|dehydrated-beverages|drink-mixes|instant-beverages|to-be-rehydrated/;

export function detectKind(allCategories, name, servingText, quantity) {
  const text = `${name || ''}`.toLowerCase();
  const categories = allCategories.filter((c) => !UMBRELLA_CATEGORY.test(c));
  if (categories.some((c) => POWDER_CATEGORY.test(c)) || /\b(powder|drink mix)\b/.test(text)) {
    // Baking powder, cocoa powder, spices and the like are eaten as foods, not mixed into a drink.
    if (/protein|shake|drink|beverage|lemonade|electrolyte|pre-?workout|meal replacement/.test(`${text} ${categories.join(' ')}`)) return 'powder';
  }
  if (NOT_DRINK_NAME.test(text)) return 'food';
  if (categories.some((c) => DRINK_CATEGORY.test(c)) && !categories.some((c) => NOT_DRINK.test(c))) return 'drink';
  // Sold and served by volume, and not one of the foods that also are (ice cream, oils, sauces...).
  const byVolume = /\b(ml|fl\.? ?oz|l|cl)\b/i;
  if (byVolume.test(`${servingText || ''}`) && byVolume.test(`${quantity || ''}`) && !categories.some((c) => VOLUME_FOOD.test(c))) return 'drink';
  return 'food';
}

/** Converts a database record into the shape the scoring code expects. */
export function normalize(p) {
  const n = p.nutriments || {};
  const categories = stripLang(p.categories_tags || p.categories);
  const name = p.product_name_en || p.product_name || p.generic_name || '';
  const nova = num(p.nova_group);
  return {
    code: String(p.code || ''),
    name: name.trim(),
    brand: firstBrand(p.brands),
    image: p.image_front_small_url || p.image_front_url || '',
    // The database's own photos of the label, when it has them. Only the product lookup asks for these.
    labelPhotos: {
      ingredients: p.image_ingredients_small_url || p.image_ingredients_url || '',
      panel: p.image_nutrition_small_url || p.image_nutrition_url || '',
    },
    quantity: p.quantity || '',
    ingredientsText: (p.ingredients_text_en || p.ingredients_text || '').trim(),
    ingredientsCount: num(p.ingredients_n),
    novaGroup: nova >= 1 && nova <= 4 ? nova : null,
    additivesTags: stripLang(p.additives_tags),
    allergensTags: stripLang(p.allergens_tags || p.allergens),
    tracesTags: stripLang(p.traces_tags || p.traces),
    labelsTags: stripLang(p.labels_tags || p.labels),
    categoriesTags: categories,
    per100: nutrients(n, '100g'),
    perServing: nutrients(n, 'serving'),
    servingText: p.serving_size || '',
    servingG: num(p.serving_quantity),
    kind: detectKind(categories, name, p.serving_size, p.quantity),
    quality: {
      states: stripLang(p.states_tags),
      errors: stripLang(p.data_quality_errors_tags),
      // English text is used when the entry has it, whatever its main language is.
      ingredientsLang: p.ingredients_text_en ? 'en' : (p.ingredients_text ? p.ingredients_lc || p.lang || null : null),
      editedAt: num(p.last_modified_t) === null ? null : num(p.last_modified_t) * 1000,
    },
    source: 'off',
  };
}

async function getJson(url, signal) {
  const res = await timedFetch(url, { signal, headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The food database answered with an error (${res.status})`);
  return res.json();
}

/** @returns {Promise<object|null>} normalized product, or null when the barcode is not in the database */
export async function fetchProduct(barcode, signal) {
  const code = String(barcode).replace(/\D/g, '');
  const tryCode = async (c) => {
    const data = await getJson(`${BASE}/api/v2/product/${c}.json?fields=${FIELDS}`, signal);
    return data && data.status === 1 && data.product ? normalize({ code: c, ...data.product }) : null;
  };
  const found = await tryCode(code);
  if (found || code.length !== 12) return found;
  return tryCode(`0${code}`); // US 12-digit codes are sometimes stored with a leading zero
}

const SEARCH_FIELDS = [
  'code', 'product_name', 'product_name_en', 'generic_name', 'brands', 'quantity', 'image_front_small_url',
  'ingredients_text', 'ingredients_text_en', 'ingredients_n', 'nova_group',
  'allergens', 'traces', 'labels', 'categories', 'nutriments', 'serving_size', 'serving_quantity',
  ...QUALITY_FIELDS,
].join(',');

// Search results are summaries: good enough to rank, while the result screen loads the full record by barcode.
async function runSearch(q, size, signal) {
  const params = new URLSearchParams({ q, langs: 'en', page_size: String(size), sort_by: '-unique_scans_n', fields: SEARCH_FIELDS });
  const data = await getJson(`${SEARCH}?${params}`, signal);
  if (data && data.errors && data.errors.length) throw new Error('The food database could not run that search');
  const hits = (data && data.hits) || [];
  return hits.filter((p) => p.code && (p.product_name || p.product_name_en)).map(normalize);
}

/** The most-scanned US products matching the words typed. */
export function searchProducts(query, signal) {
  const words = query.replace(/["():\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return runSearch(`${words} countries:"en:united-states"`, 50, signal);
}

/**
 * The most-scanned products filed under one category, limited to those scanned mainly in the US.
 * The plain "sold in the US" tag is not enough here: many entries from other countries carry it too.
 * The database marks its US-scanned products per year, so the last three years are accepted.
 */
function categoryQuery(tag, year) {
  const safe = String(tag).replace(/[^a-z0-9-]/g, '');
  const years = [year, year - 1, year - 2].map((y) => `"top-country-us-scans-${y}"`).join(' OR ');
  return `categories:"en:${safe}" popularity_tags:(${years})`;
}

/**
 * The most-scanned US products in a category that the database lists for one store: the store's own
 * brands, and anything recorded as sold there. Brand names are stored as "xx:great-value".
 */
function storeQuery(tag, store) {
  const safe = (t) => String(t).replace(/[^a-z0-9-]/g, '');
  const any = (list, prefix) => list.map((t) => `"${prefix}${safe(t)}"`).join(' OR ');
  return `categories:"en:${safe(tag)}" countries:"en:united-states" (brands:(${any(store.brands, 'xx:')}) OR stores:(${any(store.names, '')}))`;
}

export function searchCategoryAt(tag, store, size, signal) {
  return runSearch(storeQuery(tag, store), size, signal);
}

export function searchCategory(tag, size, signal, year = new Date().getFullYear()) {
  return runSearch(categoryQuery(tag, year), size, signal);
}

/**
 * Tries category names in turn and stops at the first that holds enough products.
 * If none does, the one that held the most is used.
 * @returns {Promise<{tag: string, products: object[]}>}
 */
export async function searchFirstCategory(tags, enough, size, signal) {
  let best = { tag: tags[0] || '', products: [] };
  for (const tag of tags) {
    const products = await searchCategory(tag, size, signal);
    if (products.length > best.products.length) best = { tag, products };
    if (products.length >= enough) break;
  }
  return best;
}

/**
 * The same list with the products that declare an allergen left out, so that a category where
 * nearly everything contains it (bread and gluten) still has something to rank. Many entries declare
 * nothing at all, so what comes back is only a starting point: each product is still checked here.
 * @param {string[]} allergenTags the database's tags, such as "en:gluten"
 * @param {boolean} alsoTraces leave out products that say they may contain it too
 */
export function searchCategoryWithout(tag, allergenTags, alsoTraces, size, signal, year = new Date().getFullYear()) {
  const tags = allergenTags.filter((t) => /^en:[a-z-]+$/.test(t)).map((t) => `"${t}"`).join(' OR ');
  if (!tags) return Promise.resolve([]);
  return runSearch(`${categoryQuery(tag, year)} -allergens:(${tags})${alsoTraces ? ` -traces:(${tags})` : ''}`, size, signal);
}
