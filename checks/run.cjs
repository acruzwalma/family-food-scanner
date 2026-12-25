const { chromium, devices } = require('playwright');
const path = require('node:path');
const shots = path.join(__dirname, 'shots');
require('node:fs').mkdirSync(shots, { recursive: true });

const off = (over) => ({
  code: '0', product_name: '', brands: '', ingredients_text_en: '', nova_group: null, additives_tags: [], allergens_tags: [],
  traces_tags: [], labels_tags: [], categories_tags: [], nutriments: {}, serving_size: '', ...over,
});
const PB = off({
  code: '0051500255162', product_name: 'Creamy Peanut Butter', brands: 'Jif', quantity: '16 oz', nova_group: 4,
  ingredients_text_en: 'Roasted peanuts, sugar, contains 2% or less of: molasses, fully hydrogenated vegetable oils (rapeseed and soybean), mono and diglycerides, salt.',
  allergens_tags: ['en:peanuts'], categories_tags: ['en:plant-based-foods', 'en:spreads', 'en:nut-butters', 'en:peanut-butters'],
  nutriments: { sugars_100g: 9.4, sodium_100g: 0.43, 'saturated-fat_100g': 10.9, fiber_100g: 6.3, proteins_100g: 21.9, 'energy-kcal_100g': 594, fat_100g: 50 },
  serving_size: '2 Tbsp (32 g)', serving_quantity: 32,
});
const NAT = off({
  code: '0051500720016', product_name: 'Natural Peanut Butter', brands: 'Crazy Richard\'s', nova_group: 1,
  ingredients_text_en: 'Peanuts.', allergens_tags: ['en:peanuts'], categories_tags: ['en:peanut-butters'],
  nutriments: { sugars_100g: 6, sodium_100g: 0, 'saturated-fat_100g': 9.4, fiber_100g: 9, proteins_100g: 25, 'energy-kcal_100g': 594, fat_100g: 50 },
});
const SUNB = off({
  code: '0011111111111', product_name: 'Sunflower Seed Butter', brands: 'SunSpread', nova_group: 3,
  ingredients_text_en: 'Roasted sunflower seeds, sugar, salt. Made in a peanut-free facility.', categories_tags: ['en:seed-butters'],
  nutriments: { sugars_100g: 9, sodium_100g: 0.3, 'saturated-fat_100g': 5, fiber_100g: 6, proteins_100g: 22, 'energy-kcal_100g': 620, fat_100g: 53 },
});
const NODATA = off({ code: '0022222222222', product_name: 'Peanut Butter Cups (no data)', brands: 'Mystery' });
const WHEY = off({
  code: '0033333333333', product_name: 'Chocolate Whey Protein Powder', brands: 'LiftCo', categories_tags: ['en:dietary-supplements', 'en:protein-powders'],
  ingredients_text_en: 'Protein blend (whey protein isolate, whey protein concentrate), cocoa (processed with alkali), natural and artificial flavors, soy lecithin, xanthan gum, sucralose, salt.',
  nutriments: { sugars_serving: 2, sodium_serving: 0.13, 'saturated-fat_serving': 1, fiber_serving: 1, proteins_serving: 24, 'energy-kcal_serving': 130, fat_serving: 1.5,
    sugars_100g: 6.25, sodium_100g: 0.406, 'saturated-fat_100g': 3.1, fiber_100g: 3.1, proteins_100g: 75, 'energy-kcal_100g': 406, fat_100g: 4.7 },
  serving_size: '1 scoop (32 g)', serving_quantity: 32,
});
const DB = Object.fromEntries([PB, NAT, SUNB, NODATA, WHEY].map((p) => [p.code, p]));

const log = [];
const check = (name, ok, extra = '') => { log.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

(async () => {
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(__dirname, 'barcode.mjpeg')}`],
  });
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['camera'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The text reader prints a harmless note about a picture's resolution; it is not an app error.
  page.on('console', (m) => { if (m.type() === 'error' && !/^Estimating resolution as \d+/.test(m.text())) errors.push(m.text()); });
  const requests = [];
  await context.route('https://search.openfoodfacts.org/**', async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const q = url.searchParams.get('q') || '';
    const hits = (/protein/.test(q) ? [WHEY] : /peanut|nut/.test(q) ? [PB, NODATA, SUNB, NAT] : []).map((p) => ({
      ...p, brands: [`xx:${p.brands}`], categories: p.categories_tags, allergens: p.allergens_tags, categories_tags: undefined, allergens_tags: undefined,
    }));
    return route.fulfill({ json: { hits, count: hits.length } });
  });
  await context.route('https://world.openfoodfacts.org/**', async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const m = url.pathname.match(/\/api\/v2\/product\/(\d+)\.json/);
    if (m) {
      const p = DB[m[1]];
      return route.fulfill({ json: p ? { status: 1, code: m[1], product: p } : { status: 0, code: m[1], status_verbose: 'product not found' } });
    }
    if (url.pathname === '/cgi/search.pl') {
      const q = url.searchParams.get('search_terms') || '';
      const products = /protein/.test(q) ? [WHEY] : /peanut|nut/.test(q) ? [PB, NODATA, SUNB, NAT] : [];
      return route.fulfill({ json: { count: products.length, products } });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  const shot = (name) => page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
  const BASE = 'http://localhost:4173/';

  // ---- Setup ----
  await page.goto(BASE);
  await page.getByRole('heading', { name: 'Welcome' }).waitFor();
  await shot('01-setup-welcome');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('group', { name: 'Gluten' }).getByRole('button', { name: 'Strict' }).click();
  await page.getByRole('group', { name: 'Peanut' }).getByRole('button', { name: 'Relaxed' }).click();
  await shot('02-setup-allergies');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('checkbox', { name: 'Artificial sweeteners' }).check({ force: true });
  await page.getByRole('checkbox', { name: 'Emulsifiers and gums' }).check({ force: true });
  await shot('03-setup-penalties');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('checkbox', { name: 'Gut comfort' }).check({ force: true });
  await page.getByText('Lactose').click();
  await shot('04-setup-gut');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Get started' }).click();
  // The app now opens on the category search screen; the scanner is one tap away.
  await page.locator('.cat-tile').first().waitFor();
  await page.getByRole('link', { name: 'Scan' }).click();

  // ---- Scan with the fake camera ----
  await page.getByRole('heading', { name: 'Scan a barcode' }).waitFor();
  await page.waitForTimeout(600);
  await shot('05-scan');
  await page.waitForURL(/#\/product\/0?051500255162/, { timeout: 20000 }).then(() => check('camera reads the barcode', true, page.url().split('#')[1])).catch(() => check('camera reads the barcode', false, page.url()));
  await page.getByText('Creamy Peanut Butter').waitFor({ timeout: 8000 });
  const body = await page.locator('.screen').innerText();
  check('result shows peanut danger banner', /CONTAINS PEANUT/.test(body));
  check('result shows quiet gluten line', /No gluten listed/.test(body));
  check('result shows a Good score', /Good/.test(body), (body.match(/Health score\s*\n?\s*\w+/) || [''])[0]);
  check('optional emulsifier penalty applied', /Emulsifiers and gums/.test(body) && /precautionary/i.test(body));
  check('gut comfort shown', /Gut comfort/.test(body));
  await page.locator('details.part').first().click();
  await shot('06-result-conventional-pb');
  const score1 = await page.locator('.score-ring .value').first().innerText();
  check('score value', true, `conventional PB = ${score1}`);

  // ---- Healthier options -> search ----
  await page.getByRole('button', { name: /See healthier options/ }).click();
  // Wait for the results themselves: the empty search screen also mentions "best first".
  await page.locator('.list-item').first().waitFor({ timeout: 8000 });
  await page.getByText(/ranked, best first$/).waitFor({ timeout: 8000 });
  const visibleNames = () => page.locator('.list-item:visible .product-name').allInnerTexts();
  // With a peanut allergy on, peanut products are left out of the ranking without being asked.
  const kept = await visibleNames();
  check('allergy: products with my allergen are left out by default', !kept.includes('Creamy Peanut Butter') && !kept.includes('Natural Peanut Butter') && kept.includes('Sunflower Seed Butter'), kept.join(' > '));
  const noteText = await page.locator('.allergy-note').innerText();
  check('allergy: it says how many were left out and never promises safety', /\d+ left out for (gluten or peanut|peanut)\./.test(noteText) && /not a promise/.test(noteText) && /Always read the label/.test(noteText), noteText.replace(/\s+/g, ' '));
  check('healthier options asks the database for the peanut butter category', requests.some((r) => /^\/search\?q=categories%3A%22en%3Apeanut-butters%22/.test(r)), requests.filter((r) => r.startsWith('/search')).map((r) => r.slice(0, 70)).join(' | '));
  await shot('07-search-ranked');
  await page.locator('details.allergy > summary').click();
  const opened = await visibleNames();
  check('allergy: the ones left out can still be looked through', opened.includes('Creamy Peanut Butter') && opened.includes('Natural Peanut Butter'), (await page.locator('details.allergy > summary').innerText()));
  await page.getByRole('button', { name: 'Leave out my allergens' }).click();
  const names = await visibleNames();
  check('search ranks best first once they are let back in', names[0] === 'Natural Peanut Butter' && await page.locator('details.tucked', { hasText: 'no data' }).count() === 1 && await page.locator('details.allergy').count() === 0, names.join(' > '));
  await page.getByRole('button', { name: 'Leave out my allergens' }).click();
  await shot('08-search-filtered');

  // ---- Protein product ----
  await page.getByRole('searchbox').fill('protein powder');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByText('best first by protein rating').waitFor({ timeout: 8000 });
  await page.locator('.list-item').first().click();
  await page.getByRole('heading', { name: 'Protein rating', exact: true }).waitFor();
  const pbody = await page.locator('.screen').innerText();
  check('protein rating and leucine shown', /estimated leucine/.test(pbody) && /2,640 mg/.test(pbody), (pbody.match(/about [\d,]+ mg/) || [''])[0]);
  check('sweetener penalty applied to protein product', /Artificial sweeteners/.test(pbody));
  check('lactose trigger starred', /★ Lactose/.test(pbody));
  await shot('09-result-protein');

  // ---- Unknown barcode -> label photo -> OCR ----
  await page.goto(BASE + '#/product/099999999999');
  await page.getByText('is not in the food database yet').waitFor({ timeout: 8000 });
  check('unknown barcode offers the label photo', true);
  await shot('10-not-found');
  await page.getByRole('button', { name: 'Add label' }).click();
  await page.getByRole('heading', { name: /^(Edit|Add) label$/ }).waitFor();
  await page.locator('.edit-part').first().locator('input[type=file]').nth(1).setInputFiles(path.join(__dirname, 'label.png'));
    await page.locator('details.app-read, p.app-read').first().waitFor({ timeout: 240000 }); await page.waitForTimeout(600);
  const ocr = await page.locator('textarea[aria-label="Ingredients"]').inputValue();
  check('label photo is read on the device', /ROASTED PEANUTS/i.test(ocr) && /MAY CONTAIN WHEAT/i.test(ocr) && !/DISTRIBUTED/i.test(ocr), ocr.slice(0, 220));
  await shot('11-label-text');
  await page.getByPlaceholder('Brand and product').fill('Store Brand Peanut Butter');
  await page.getByLabel('Serving size (g)').fill('32');
  await page.getByLabel('Total sugars (g)').fill('3');
  await page.getByLabel('Sodium (mg)').fill('140');
  await page.getByLabel('Saturated fat (g)').fill('3.5');
  await page.getByLabel('Fiber (g)').fill('2');
  await shot('12-label-numbers');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForFunction(() => location.hash.startsWith('#/product/') || /once more, then tap Save/.test(document.body.innerText), null, { timeout: 30000 });
  if (!page.url().includes('#/product/')) await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('.product-name', { hasText: 'Store Brand Peanut Butter' }).waitFor();
  const lbody = await page.locator('.screen').innerText();
  check('label product is scored and marked estimated', /Estimated/.test(lbody) && /CONTAINS PEANUT/.test(lbody));
  check('strict gluten warns on "may contain wheat"', /May contain gluten/.test(lbody));
  await shot('13-result-from-label');

  // ---- History, settings, theme, about ----
  await page.goto(BASE + '#/history');
  await page.getByRole('heading', { name: 'History' }).waitFor();
  const hist = await page.locator('.list-item .product-name').allInnerTexts();
  check('history lists scans, newest first', hist[0] === 'Store Brand Peanut Butter' && hist.length === 3, hist.join(' > '));
  await shot('14-history');
  await page.goto(BASE + '#/settings');
  await page.locator('details.more-settings > summary').click();
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'purple' }).click();
  await page.waitForTimeout(300);
  check('theme applied', (await page.evaluate(() => document.documentElement.dataset.theme + '/' + document.documentElement.dataset.accent)) === 'dark/purple');
  await shot('15-settings-dark');
  await page.goto(BASE + '#/product/0051500255162');
  await page.getByText('Creamy Peanut Butter').waitFor();
  await shot('16-result-dark');
  await page.goto(BASE + '#/about');
  await page.getByRole('heading', { name: 'How the scores work' }).waitFor();
  await shot('17-about');
  await page.reload();
  check('settings survive a reload', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');

  check('no page errors', errors.length === 0, errors.slice(0, 5).join(' || '));
  console.log(log.join('\n'));
  await browser.close();
})().catch((e) => { console.log(log.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
