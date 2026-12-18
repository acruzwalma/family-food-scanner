// Open Food Facts: the free public food database. https://world.openfoodfacts.org
const BASE = 'https://world.openfoodfacts.org';

const FIELDS = [
  'code', 'product_name', 'product_name_en', 'generic_name', 'brands', 'quantity',
  'image_front_small_url', 'image_front_url',
  'ingredients_text', 'ingredients_text_en', 'ingredients_n',
  'nova_group', 'additives_tags', 'allergens_tags', 'traces_tags', 'labels_tags', 'categories_tags',
  'nutriments', 'serving_size', 'serving_quantity', 'serving_quantity_unit', 'nutrition_data_per',
].join(',');

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const stripLang = (tags) => (Array.isArray(tags) ? tags.map((t) => String(t).replace(/^[a-z]{2}:/, '')) : []);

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
  };
}

const DRINK_CATEGORY = /^(beverages|drinks|sodas|juices|waters|plant-based-beverages|energy-drinks|teas|coffees)$|-(beverages|drinks|sodas|juices|milks)$/;
const NOT_DRINK = /dried|dehydrated|powder|instant|to-be-rehydrated|mixes|syrups|capsules|tea-bags|ground|beans/;
const POWDER_CATEGORY = /powder|dehydrated-beverages|drink-mixes|instant-beverages|to-be-rehydrated/;

export function detectKind(categories, name, servingText, quantity) {
  const text = `${name || ''}`.toLowerCase();
  if (categories.some((c) => POWDER_CATEGORY.test(c)) || /\b(powder|drink mix)\b/.test(text)) {
    // Baking powder, cocoa powder, spices and the like are eaten as foods, not mixed into a drink.
    if (/protein|shake|drink|beverage|lemonade|electrolyte|pre-?workout|meal replacement/.test(`${text} ${categories.join(' ')}`)) return 'powder';
  }
  if (categories.some((c) => DRINK_CATEGORY.test(c) && !NOT_DRINK.test(c)) && !categories.some((c) => NOT_DRINK.test(c))) return 'drink';
  if (/\b(ml|fl\.? ?oz|l|cl)\b/i.test(`${servingText || ''}`) && /\b(ml|fl\.? ?oz|l|cl)\b/i.test(`${quantity || ''}`)) return 'drink';
  return 'food';
}

/** Converts a database record into the shape the scoring code expects. */
export function normalize(p) {
  const n = p.nutriments || {};
  const categories = stripLang(p.categories_tags);
  const name = p.product_name_en || p.product_name || p.generic_name || '';
  const nova = num(p.nova_group);
  return {
    code: String(p.code || ''),
    name: name.trim(),
    brand: String(p.brands || '').split(',')[0].trim(),
    image: p.image_front_small_url || p.image_front_url || '',
    quantity: p.quantity || '',
    ingredientsText: (p.ingredients_text_en || p.ingredients_text || '').trim(),
    ingredientsCount: num(p.ingredients_n),
    novaGroup: nova >= 1 && nova <= 4 ? nova : null,
    additivesTags: stripLang(p.additives_tags),
    allergensTags: stripLang(p.allergens_tags),
    tracesTags: stripLang(p.traces_tags),
    labelsTags: stripLang(p.labels_tags),
    categoriesTags: categories,
    per100: nutrients(n, '100g'),
    perServing: nutrients(n, 'serving'),
    servingText: p.serving_size || '',
    servingG: num(p.serving_quantity),
    kind: detectKind(categories, name, p.serving_size, p.quantity),
    source: 'off',
  };
}

async function getJson(url, signal) {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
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

/** The most-scanned US products matching the words typed. */
export async function searchProducts(query, signal) {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '50',
    sort_by: 'unique_scans_n',
    tagtype_0: 'countries',
    tag_contains_0: 'contains',
    tag_0: 'united-states',
    fields: FIELDS,
  });
  const data = await getJson(`${BASE}/cgi/search.pl?${params}`, signal);
  const products = (data && data.products) || [];
  return products.filter((p) => p.code && (p.product_name || p.product_name_en)).map(normalize);
}
