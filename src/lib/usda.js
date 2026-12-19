// USDA FoodData Central, Branded Foods: label data that manufacturers supply. https://fdc.nal.usda.gov
// A second source, used only for barcode lookups and only when a key is set (see README).
import { detectKind } from './off.js';
import { timedFetch } from './net.js';

const API = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const ENV = import.meta.env || {};
export const USDA_KEY = ENV.VITE_USDA_API_KEY || '';
export const usdaEnabled = () => Boolean(USDA_KEY);

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// FoodData Central nutrient numbers. Branded amounts are per 100 g, or per 100 ml for liquids.
const NUTRIENT_IDS = {
  protein: [1003], fat: [1004], carbs: [1005], kcal: [1008, 2047, 2048], sugars: [2000, 1063],
  fiber: [1079], sodiumMg: [1093], addedSugars: [1235], satFat: [1258],
};
const UNITS = { grm: 'g', g: 'g', mlt: 'ml', ml: 'ml' };
const PACK_UNITS = { ONZ: 'oz', GRM: 'g', MLT: 'ml', LBR: 'lb', KGM: 'kg', LTR: 'l', FLO: 'fl oz' };

const tidyName = (text) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  // Many records are in capitals. Sentence-like case reads better and matches the rest of the app.
  return clean === clean.toUpperCase() ? clean.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : clean;
};
const slug = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Converts a FoodData Central record into the shape the scoring code expects. */
export function normalizeUsda(f, barcode) {
  const byId = new Map((f.foodNutrients || []).map((n) => [n.nutrientId, num(n.value)]));
  const per100 = Object.fromEntries(Object.entries(NUTRIENT_IDS).map(([key, ids]) => {
    const id = ids.find((i) => byId.get(i) !== null && byId.get(i) !== undefined);
    return [key, id === undefined ? null : byId.get(id)];
  }));
  const unit = UNITS[String(f.servingSizeUnit || '').toLowerCase()] || null;
  const serving = unit ? num(f.servingSize) : null;
  const perServing = Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, v === null || !serving ? null : (v * serving) / 100]));
  const name = tidyName(f.description);
  const category = slug(f.foodCategory);
  const edited = Date.parse(f.modifiedDate || f.publishedDate || '');
  const household = String(f.householdServingFullText || '').trim();
  return {
    code: String(barcode || f.gtinUpc || ''),
    name,
    brand: tidyName(f.brandName || f.brandOwner),
    image: '',
    quantity: String(f.packageWeight || '').replace(/\b[A-Z]{3}\b/g, (u) => PACK_UNITS[u] || u.toLowerCase()),
    ingredientsText: String(f.ingredients || '').replace(/^\s*ingredients?\s*:\s*/i, '').trim(),
    ingredientsCount: null,
    novaGroup: null,
    additivesTags: [],
    allergensTags: [],
    tracesTags: [],
    labelsTags: [],
    categoriesTags: category ? [category] : [],
    per100,
    perServing,
    servingText: serving ? [household, `(${serving} ${unit})`].filter(Boolean).join(' ') : household,
    servingG: serving,
    kind: unit === 'ml' ? 'drink' : detectKind(category ? [category] : [], name, '', ''),
    quality: { states: [], errors: [], ingredientsLang: 'en', editedAt: Number.isFinite(edited) ? edited : null },
    source: 'usda',
  };
}

/** @returns {Promise<object|null>} normalized product, or null when USDA does not have the barcode */
export async function fetchUsda(barcode, signal) {
  if (!usdaEnabled()) return null;
  const core = String(barcode).replace(/\D/g, '').replace(/^0+/, '');
  if (!core) return null;
  // Newer records hold the barcode as 14 digits, older ones as 12.
  for (const form of [...new Set([core.padStart(14, '0'), core.padStart(12, '0')])]) {
    const params = new URLSearchParams({ api_key: USDA_KEY, query: `gtinUpc:${form}`, dataType: 'Branded', pageSize: '10' });
    const res = await timedFetch(`${API}?${params}`, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`USDA answered with an error (${res.status})`);
    const data = await res.json();
    const matches = (data.foods || [])
      .filter((f) => String(f.gtinUpc || '').replace(/\D/g, '').replace(/^0+/, '') === core)
      .sort((a, b) => String(b.publishedDate || '').localeCompare(String(a.publishedDate || '')));
    if (matches.length) return normalizeUsda(matches[0], barcode);
  }
  return null;
}
