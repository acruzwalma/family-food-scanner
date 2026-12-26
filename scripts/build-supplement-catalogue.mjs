// Builds src/supplements/catalogue-data.js: the well-known supplements behind each kind's list.
//
//   node scripts/build-supplement-catalogue.mjs
//
// For each kind it asks the open food database, by the same open search the app uses, for the
// most-scanned US products matching the kind's words, leaves out plain foods, and looks
// each one up by barcode in the NIH Dietary Supplement Label Database. A product NIH holds, and
// that is of the kind, goes in, with its label as NIH recorded it. Scores are not stored: the app
// works them out from the label with whatever the rules are at the time.
// Run it again to refresh the catalogue; the monthly watch does. It makes a few hundred requests,
// a few at a time. A run that comes back much thinner than the catalogue in hand changes nothing.
import { writeFileSync } from 'node:fs';
import { searchProducts } from '../src/lib/off.js';
import { fetchSupplement } from '../src/supplements/dsld.js';
import { belongsToSupplements } from '../src/supplements/belongs.js';
import { KINDS, kindOf } from '../src/supplements/kinds.js';
import { scoreSupplement } from '../src/supplements/score.js';

const PER_KIND = 16;
const PER_BRAND = 3;
const TRIES = 90; // candidates looked up at NIH for one kind, at most
const AT_ONCE = 4;
const OUT = new URL('../src/supplements/catalogue-data.js', import.meta.url);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const slimRow = (row) => {
  const out = { name: row.name, amount: row.amount, unit: row.unit };
  if (row.group) out.group = row.group;
  if (row.percent) out.percent = row.percent;
  if (row.forms) out.forms = row.forms;
  if (row.note && /%|beta|caroten|dl-|d-alpha/i.test(row.note)) out.note = row.note;
  if (row.parts) out.parts = row.parts.map(slimRow);
  return out;
};

const catalogue = [];
const taken = new Set();
for (const kind of KINDS) {
  // The candidates of each word in turn, the most-scanned of each first.
  const lists = [];
  for (const term of kind.terms) {
    // Supplements first, then the rest: the food database files few of them under a category, and
    // the NIH lookup that follows is what settles whether a product is a supplement at all.
    try { const found = await searchProducts(term); lists.push([...found.filter(belongsToSupplements), ...found.filter((p) => !belongsToSupplements(p) && !(p.per100 && p.per100.kcal > 40))]); } catch (e) { console.log(`  search "${term}" failed: ${e.message}`); lists.push([]); }
    await pause(1500);
  }
  const candidates = [];
  for (let i = 0; candidates.length < TRIES && lists.some((l) => l[i]); i += 1) for (const l of lists) if (l[i] && !candidates.some((c) => c.code === l[i].code)) candidates.push(l[i]);
  const kept = [];
  const brands = new Map();
  let next = 0;
  const worker = async () => {
    while (next < candidates.length && kept.length < PER_KIND) {
      const food = candidates[next];
      next += 1;
      if (taken.has(food.code)) continue;
      let product = null;
      try { product = await fetchSupplement(food.code); } catch { await pause(2000); }
      if (!product || product.offMarket) continue;
      const result = scoreSupplement(product);
      const is = kindOf(product, result);
      const brand = (product.brand || '').toLowerCase();
      if (!is || is.id !== kind.id || kept.length >= PER_KIND || (brands.get(brand) || 0) >= PER_BRAND) continue;
      if (kept.some((k) => k.name === product.name && k.brand === product.brand)) continue;
      brands.set(brand, (brands.get(brand) || 0) + 1);
      taken.add(food.code);
      kept.push({
        kind: kind.id, code: food.code, name: product.name, brand: product.brand, image: food.image || '', entered: product.entered, source: 'nih',
        audience: product.audience, ...(product.forChildren ? { forChildren: true } : {}), serving: product.serving, perDay: product.perDay, facts: product.facts.map(slimRow), other: product.other, seals: product.seals, about: product.about.slice(0, 400),
      });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  console.log(`${kind.label}: ${kept.length} of ${Math.min(next, candidates.length)} looked up (${candidates.length} candidates)`);
  catalogue.push(...kept);
}

// A run that comes back much thinner than the catalogue in hand is a bad day at one of the
// databases, not news. The catalogue in hand is kept, and the run says so.
const KEEP_IF_UNDER = 0.8;
const FEWEST_PER_KIND = 3;
let inHand = 0;
try { inHand = (await import(`${OUT.href}?${Date.now()}`)).CATALOGUE.length; } catch { /* no catalogue yet */ }
const thin = KINDS.filter((kind) => catalogue.filter((p) => p.kind === kind.id).length < FEWEST_PER_KIND).map((kind) => kind.label);
if (catalogue.length < inHand * KEEP_IF_UNDER || thin.length) {
  console.log(`Kept the catalogue in hand (${inHand} products): this run found ${catalogue.length}${thin.length ? `, with too few for ${thin.join(', ')}` : ''}.`);
  process.exit(0);
}

const made = new Date().toISOString().slice(0, 7);
const head = `// Made by scripts/build-supplement-catalogue.mjs. Do not edit by hand: run the script again.
// ${catalogue.length} well-known US supplements: the most-scanned in the open food database that the NIH
// Dietary Supplement Label Database also holds, with their labels as NIH recorded them.
export const CATALOGUE_MADE = '${made}';
export const CATALOGUE = `;
writeFileSync(OUT, `${head}${JSON.stringify(catalogue).replace(/\},\{"kind"/g, '},\n{"kind"')};\n`);
console.log(`Wrote ${catalogue.length} products`);
