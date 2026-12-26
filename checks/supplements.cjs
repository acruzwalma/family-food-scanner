// The supplements section: hidden until switched on for a phone, the third entry in the home
// screen switch, which section a scanned barcode goes to, the product page, the write-ups, and
// the label editor reading a drawn Supplement Facts panel (supplement-label.png) on the device,
// the lists by kind, "better options" and search, and the settings with their banners.
// The NIH label database, the food database and the beauty database are all played by canned
// answers, so nothing checked here depends on what those hold today.
const { chromium, devices } = require('playwright');
const path = require('node:path');

const qty = (quantity, unit) => [{ servingSizeOrder: 1, servingSizeQuantity: 1, quantity, unit }];
const label = (id, upcSku, fullName, ingredientRows, more = {}) => ({
  id, upcSku, fullName, brandName: 'Example brand', entryDate: '2025-04-01', offMarket: 0,
  servingSizes: [{ order: 1, minQuantity: 1, maxQuantity: 1, minDailyServings: 1, maxDailyServings: 1, unit: 'Softgel(s)' }],
  targetGroups: ['Adult (18 - 50 Years)'], statements: [], otheringredients: { ingredients: [{ name: 'Gelatin' }, { name: 'Glycerin' }] }, ingredientRows, ...more,
});
// What the NIH database holds, by label id. Barcodes here are made up.
const LABELS = {
  101: label(101, '0 00000 00101 1', 'Vitamin D3 250 mcg (10,000 IU)', [{ name: 'Vitamin D', ingredientGroup: 'Vitamin D', forms: [{ name: 'Cholecalciferol' }], quantity: qty(250, 'mcg') }]),
  // An older version of the same product, no longer sold: the newer one must win.
  100: label(100, '000000001011', 'Vitamin D3 OLD VERSION', [{ name: 'Vitamin D', quantity: qty(25, 'mcg') }], { entryDate: '2015-01-01', offMarket: 1 }),
  102: label(102, '000000001028', 'Pre-Workout Powder Cherry', [
    { name: 'Vitamin B6', ingredientGroup: 'Vitamin B6', quantity: qty(2, 'mg') },
    { name: 'Energy Blend', quantity: qty(1.5, 'Gram(s)'), nestedRows: [{ name: 'Caffeine Anhydrous', quantity: qty(0, 'NP') }, { name: 'Taurine', quantity: qty(0, 'NP') }, { name: 'Creatine Monohydrate', quantity: qty(0, 'NP') }] },
  ], { statements: [{ type: 'General Statements: All Other Content', notes: 'Explosive pre-workout energy' }] }),
  103: label(103, '000000001035', 'Daily Multivitamin', [
    ['Vitamin A', 900, 'mcg'], ['Vitamin C', 90, 'mg'], ['Vitamin D', 25, 'mcg'], ['Vitamin E', 15, 'mg'], ['Vitamin K', 30, 'mcg'], ['Thiamin', 1.2, 'mg'],
    ['Vitamin B6', 2, 'mg'], ['Vitamin B12', 6, 'mcg'], ['Calcium', 200, 'mg'], ['Iron', 18, 'mg'], ['Zinc', 30, 'mg'], ['Selenium', 55, 'mcg'],
  ].map(([name, amount, unit]) => ({ name, ingredientGroup: name, forms: name === 'Vitamin A' ? [{ name: 'Retinyl Palmitate' }] : [], quantity: qty(amount, unit) })),
  { statements: [{ type: 'Seals/Symbols', notes: 'USP Dietary Supplement Verified' }], otheringredients: { ingredients: [{ name: 'Cellulose' }, { name: 'Titanium Dioxide' }] } }),
};
// A record with a slip in it: milligrams typed where the label says micrograms.
LABELS[104] = label(104, '000000001066', 'Senior Multivitamin', [
  { name: 'Vitamin A', ingredientGroup: 'Vitamin A', forms: [{ name: 'Retinyl Acetate' }], quantity: [{ servingSizeOrder: 1, servingSizeQuantity: 1, quantity: 1050, unit: 'mg', dailyValueTargetGroup: [{ percent: 117 }] }] },
  { name: 'Vitamin C', ingredientGroup: 'Vitamin C', quantity: [{ servingSizeOrder: 1, servingSizeQuantity: 1, quantity: 120, unit: 'mg', dailyValueTargetGroup: [{ percent: 133 }] }] },
]);
// A children's product, fine for the age on its label and over the limit for a younger child.
LABELS[105] = label(105, '000000001073', 'Kids Zinc + C Chewable', [
  { name: 'Vitamin C', ingredientGroup: 'Vitamin C', quantity: qty(60, 'mg') },
  { name: 'Zinc', ingredientGroup: 'Zinc', forms: [{ name: 'Zinc Citrate' }], quantity: qty(10, 'mg') },
], { targetGroups: ['Children 4 or More Years of Age'] });
// Preformed vitamin A at the limit set for pregnancy.
LABELS[106] = label(106, '000000001080', 'Vitamin A 10,000 IU', [{ name: 'Vitamin A', ingredientGroup: 'Vitamin A', forms: [{ name: 'Retinyl Palmitate' }], quantity: qty(3000, 'mcg') }]);
const BY_BARCODE = { '000000001011': ['100', '101'], '000000001028': ['102'], '000000001035': ['103'], '000000001066': ['104'], '000000001073': ['105'], '000000001080': ['106'] };

// What the food database holds: a vitamin NIH also has, a vitamin NIH does not have, and a food.
const FOOD = {
  '0000000001011': { product_name: 'Vitamin D3 10,000 IU', brands: 'Example brand', categories_tags: ['en:dietary-supplements', 'en:vitamins'] },
  '0000000001042': { product_name: 'Melatonin 5 mg Tablets', brands: 'Example brand', categories_tags: ['en:dietary-supplements'], ingredients_text: 'Melatonin, cellulose, magnesium stearate.' },
  '0000000001059': { product_name: 'Creamy Peanut Butter', brands: 'Example brand', categories_tags: ['en:spreads', 'en:peanut-butters'], ingredients_text: 'Roasted peanuts, salt.', nutriments: { 'energy-kcal_100g': 590, sugars_100g: 6, 'saturated-fat_100g': 10, proteins_100g: 25, fiber_100g: 6, sodium_100g: 0.4 } },
};

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  const ok = (name, pass, extra = '') => { if (!pass) failed += 1; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => {
    try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {}
    // The beauty section is on for everyone since 26 December 2026. This check starts, as it always has, from a phone where it is turned off.
    try { if (!localStorage.getItem('family-food-scanner.beauty.v1')) localStorage.setItem('family-food-scanner.beauty.v1', JSON.stringify({ on: false, released: 1, section: 'food' })); } catch (e) {}
  });
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  const asked = { nih: [], food: [], beauty: [] };
  let nihDown = false;
  await context.route('https://api.ods.od.nih.gov/**', (route) => {
    const url = decodeURIComponent(route.request().url());
    asked.nih.push(url);
    if (nihDown) return route.abort();
    if (url.includes('search-filter')) {
      const digits = (url.match(/q="(\d+)"/) || [])[1];
      // A search by words, not by barcode: every label still on sale whose name holds the first word.
      const word = digits ? '' : (new URL(route.request().url()).searchParams.get('q') || '').split(' ')[0].toLowerCase();
      const ids = digits ? BY_BARCODE[digits] || [] : Object.keys(LABELS).filter((id) => !LABELS[id].offMarket && LABELS[id].fullName.toLowerCase().includes(word));
      return json(route, 200, { hits: ids.map((id) => ({ _id: id, _source: { entryDate: LABELS[id].entryDate, offMarket: LABELS[id].offMarket } })) });
    }
    const found = LABELS[(url.match(/label\/(\d+)/) || [])[1]];
    return found ? json(route, 200, found) : json(route, 404, {});
  });
  await context.route('https://world.openfoodfacts.org/api/v2/product/**', (route) => {
    const code = (route.request().url().match(/product\/(\d+)/) || [])[1];
    asked.food.push(code);
    const product = FOOD[code];
    return product ? json(route, 200, { status: 1, code, product }) : json(route, 404, { status: 0 });
  });
  await context.route('https://world.openbeautyfacts.org/**', (route) => { asked.beauty.push(route.request().url()); return json(route, 404, { status: 0 }); });

  let page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const text = () => page.locator('.screen').innerText();
  const shot = (name) => page.screenshot({ path: path.join(__dirname, 'shots', `supplements-${name}.png`), fullPage: true });
  // A product page is ready once its score and its write-up card are both up: the write-ups are
  // fetched the first time they are needed.
  const scored = async () => { await page.locator('.score-ring').waitFor({ timeout: 15000 }); await page.locator('.s-use').first().waitFor({ timeout: 8000 }); };
  const pressed = () => page.locator('.b-switch button[aria-pressed="true"]').innerText();
  const switchWords = async () => (await page.locator('.b-switch button').allInnerTexts()).join(' | ');

  // ---- A phone that has saved nothing at all: both newer sections are on, with Food in front ----
  {
    const brandNew = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await brandNew.addInitScript(() => {
      try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {}
    });
    const first = await brandNew.newPage();
    await first.goto(BASE);
    await first.locator('.cat-tile').first().waitFor({ timeout: 15000 });
    const words = (await first.locator('.b-switch button').allInnerTexts()).join(' | ');
    ok('a brand-new phone: Food | Beauty | Supplements, opening on Food with the food home under it', words === 'Food | Beauty | Supplements' && (await first.locator('.b-switch button[aria-pressed="true"]').innerText()) === 'Food' && (await first.locator('.cat-tile').count()) === 32, words);
    // A phone that had Supplements off while it was being built shows it now.
    await first.evaluate(() => localStorage.setItem('family-food-scanner.supplements.v1', JSON.stringify({ on: false, custom: {}, recent: [] })));
    await first.reload();
    await first.locator('.cat-tile').first().waitFor({ timeout: 15000 });
    ok('a phone that had it off before the release gets it too', (await first.locator('.b-switch button', { hasText: 'Supplements' }).count()) === 1);
    await brandNew.close();
  }

  // ---- On for everyone: a phone that has never heard of the section ----
  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor({ timeout: 15000 });
  ok('everyone: the switch is there as Food | Supplements, and the app opens on Food', (await switchWords()) === 'Food | Supplements' && (await pressed()) === 'Food');
  ok('everyone: the food home under the switch is as it was', (await page.locator('.cat-tile').count()) === 32 && (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await page.goto(BASE + '#/scan');
  await page.getByPlaceholder('Numbers under the bars').fill('0000000001059');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.waitForURL(/#\/product\/0000000001059$/, { timeout: 15000 });
  ok('everyone: a food scanned from Food opens as a food, and NIH is not asked', asked.nih.length === 0 && asked.food.includes('0000000001059'));
  await page.goto(BASE + '#/settings');
  await page.getByRole('heading', { name: 'Supplements' }).waitFor({ timeout: 8000 });
  ok('everyone: Settings has the Supplements part', /A child in the household/.test(await text()));
  // A phone can hide the section, in Settings under More.
  await page.locator('details.more-settings > summary').click();
  ok('hiding: the switch under More is on', await page.getByLabel('Supplements section', { exact: true }).isChecked());
  await page.getByLabel('Supplements section', { exact: true }).setChecked(false, { force: true });
  await page.waitForTimeout(300);
  ok('hiding: the Supplements part of Settings goes at once', (await page.getByRole('heading', { name: 'Supplements' }).count()) === 0);

  // ---- Hidden on this phone: the app is exactly the food app ----
  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor({ timeout: 15000 });
  ok('off: no section switch on the home screen', (await page.locator('.b-switch').count()) === 0);
  await page.goto(BASE + '#/supplement/0000000001011');
  await page.waitForTimeout(600);
  ok('off: a supplement address falls back to the search screen', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1 && asked.nih.length === 0);
  await page.goto(BASE + '#/settings');
  await page.getByRole('heading', { name: 'Settings' }).waitFor({ timeout: 8000 });
  ok('off: Settings has no Supplements part', (await page.getByRole('heading', { name: 'Supplements' }).count()) === 0 && !/A child in the household/.test(await text()));
  await page.goto(BASE + '#/supplement-about');
  await page.waitForTimeout(400);
  ok('off: the page on how the score works falls back too', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await page.goto(BASE + '#/supplement-uses');
  await page.waitForTimeout(400);
  ok('off: the write-ups address falls back too', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await page.goto(BASE + '#/scan');
  await page.getByPlaceholder('Numbers under the bars').fill('0000000001042');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.waitForTimeout(1500);
  ok('off: a typed barcode goes to the food page as before, and NIH is not asked', page.url().endsWith('#/product/0000000001042') && asked.nih.length === 0);

  // ---- Beauty on, supplements off: the switch has two entries, as before ----
  await page.goto(BASE + '#/preview/beauty');
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  ok('beauty only: the switch is Food | Beauty', (await switchWords()) === 'Food | Beauty');
  await page.goto(BASE + '#/find/0000000001059');
  await page.waitForURL(/#\/product\/0000000001059$/, { timeout: 15000 });
  ok('beauty only: a food still opens as a food, and NIH is not asked', asked.nih.length === 0);
  await page.goto(BASE + '#/preview/off');
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });

  // ---- On, opened straight at the preview address in a new tab ----
  await page.close();
  page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '#/preview/supplements');
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  ok('on: the switch appears as Food | Supplements, on Supplements', (await switchWords()) === 'Food | Supplements' && (await pressed()) === 'Supplements');
  ok('on: the supplements home says what the section does', /Scan a vitamin/.test(await text()) && /not medical advice/i.test(await text()));
  ok('first time: the household card is at the top, with nothing turned on', (await page.locator('.s-first').count()) === 1 && /Your household/.test(await text()) && (await page.locator('.s-first input:checked').count()) === 0);
  await shot('home');
  await page.locator('.s-first').getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(300);
  ok('first time: Done puts the card away for good', (await page.locator('.s-first').count()) === 0);
  await page.reload();
  await page.getByText('Scan a vitamin').waitFor({ timeout: 8000 });
  ok('first time: it does not come back', (await page.locator('.s-first').count()) === 0);
  await page.locator('.b-switch button', { hasText: 'Food' }).click();
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  ok('on: Food under the switch is the food home, unchanged', (await page.locator('.cat-tile').count()) === 32 && (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await page.locator('.b-switch button', { hasText: 'Supplements' }).click();
  await page.getByText('Scan a vitamin').waitFor({ timeout: 8000 });

  // ---- A supplement scanned in Supplements ----
  await page.goto(BASE + '#/scan');
  await page.getByPlaceholder('Numbers under the bars').fill('0000000001011');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.waitForURL(/#\/supplement\/0000000001011$/, { timeout: 15000 });
  await scored();
  let t = await text();
  ok('in Supplements: the barcode is asked of NIH as one phrase, without the extra zero', asked.nih.some((u) => u.includes('q="000000001011"')));
  ok('the newest label still on sale is used', /Vitamin D3 250 mcg/.test(t) && !/OLD VERSION/.test(t));
  ok('the score and its word are shown', (await page.locator('.score-ring .value').innerText()) === '49' && /Poor/.test(t), (await page.locator('.score-ring .value').innerText()));
  ok('it says what the score rates', /Rates the product in the bottle, not whether you need it/.test(t));
  ok('the "what it is used for" card is under the score, with its date', /WHAT IT IS USED FOR/i.test(t) && /Checked Dec 2026/.test(t) && /Proven to help: preventing rickets/.test(t));
  ok('the card never shows "the idea"', !/it was hoped/.test(t));
  ok('why: the amount over the limit is named', /Vitamin D at 2\.5 times the US limit/.test(t) && /holds the score at 49/.test(t));
  ok('the amount is set beside the Daily Value and the limit', /250 mcg \(10,000 IU\) a day/.test(t) && /1,250% of the Daily Value/.test(t) && /At or above the US upper limit of 100 mcg/.test(t) && (await page.locator('.s-scale').count()) === 1);
  ok('it says where the label came from', /NIH Dietary Supplement Label Database, entered Apr 2025/.test(t) && /Not medical advice/.test(t));
  await shot('product');

  // ---- The write-up ----
  await page.getByRole('button', { name: /Read more about vitamin D/ }).click();
  await page.getByRole('heading', { name: 'About vitamin D' }).waitFor({ timeout: 8000 });
  t = await text();
  ok('write-up: what it is, in your body, the idea with its result, findings, amounts', /IN YOUR BODY/i.test(t) && /it was hoped supplements would prevent cancer and heart disease\. In large trials they did not/.test(t) && /Tested, did not help/.test(t) && /HOW MUCH/i.test(t) && /not a dose for you/.test(t));
  ok('write-up: the sources are links that open outside the app', (await page.locator('.s-sources a[target="_blank"]').count()) >= 4 && /ods\.od\.nih\.gov/.test(await page.locator('.s-sources a').first().getAttribute('href')));
  await shot('write-up');
  await page.goBack();
  await page.locator('.score-ring').waitFor({ timeout: 8000 });
  ok('back from the write-up returns to the product, without asking NIH again', asked.nih.filter((u) => u.includes('search-filter')).length === 1);

  // ---- A risky kind with a hidden blend ----
  await page.goto(BASE + '#/find/0000000001028');
  await page.waitForURL(/#\/supplement\/0000000001028$/, { timeout: 15000 });
  await scored();
  t = await text();
  ok('risky kind: the caution is above the score', /A risky kind of product/.test(t) && /Pre-workout products have the worst record/.test(t) && t.indexOf('A risky kind') < t.indexOf('Supplement score'));
  ok('risky kind: capped at Poor for the blend hiding caffeine', (await page.locator('.score-ring .value').innerText()) === '49' && /Blend hiding a stimulant/.test(t) && /3 ingredients with no amounts/.test(t));
  ok('risky kind: caffeine and creatine have cards', /Caffeine\./.test(t) && /Creatine\./.test(t));
  await page.locator('details.part summary', { hasText: 'Supplement Facts' }).click();
  ok('the label rows can be opened, with the blend shown as it is', /Energy Blend/.test(await text()) && /Caffeine Anhydrous/.test(await text()));
  await shot('risky');

  // ---- A multivitamin with a testing seal ----
  await page.goto(BASE + '#/find/0000000001035');
  await page.waitForURL(/#\/supplement\/0000000001035$/, { timeout: 15000 });
  await scored();
  t = await text();
  ok('multivitamin: one card for the kind, each vitamin and mineral a tap away', /Multivitamins\./.test(t) && (await page.locator('.s-use').count()) === 1 && (await page.locator('.s-chips button').count()) >= 10);
  ok('multivitamin: the seal, the colour and the EU-only amount are shown', /USP Verified seal/.test(t) && /Titanium dioxide/.test(t) && /Zinc above the EU limit/.test(t) && (await page.locator('.score-ring .value').innerText()) === '92', (await page.locator('.score-ring .value').innerText()));
  ok('multivitamin: amounts over a limit are open, the rest folded', /Above the EU limit of 25 mg, within the US limit of 40 mg/.test(t) && /11 more within the limits/.test(t));
  ok('notes for everyone are listed', /Iron pills are a leading cause/.test(t) && /Vitamin K works against/.test(t));
  await shot('multivitamin');

  // ---- Which section a barcode goes to ----
  await page.goto(BASE + '#/search');
  await page.locator('.b-switch button', { hasText: 'Food' }).click();
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  const before = asked.nih.length;
  await page.goto(BASE + '#/find/0000000001059');
  await page.waitForURL(/#\/product\/0000000001059$/, { timeout: 15000 });
  ok('in Food: a food opens as a food, and NIH is not asked', asked.nih.length === before);
  await page.goto(BASE + '#/find/0000000001011');
  await page.waitForURL(/#\/supplement\/0000000001011$/, { timeout: 15000 });
  await page.locator('.score-ring').waitFor({ timeout: 15000 });
  ok('in Food: a vitamin opens in Supplements, with its score', (await page.locator('.score-ring .value').innerText()) === '49');
  await page.goto(BASE + '#/find/0000000001042');
  await page.waitForURL(/#\/supplement\/0000000001042$/, { timeout: 15000 });
  await page.getByText('Not scored yet').waitFor({ timeout: 15000 });
  t = await text();
  ok('not at NIH: the name and ingredients come from the food database, with no score', /Melatonin 5 mg Tablets/.test(t) && /Melatonin, cellulose/.test(t) && (await page.locator('.score-ring').count()) === 0);
  ok('not at NIH: the write-up card still shows', /WHAT IT IS USED FOR/i.test(t) && /Melatonin\./.test(t));
  await shot('not-on-file');

  // ---- The label editor: a product NIH does not hold, added from a photo of its panel ----
  await page.getByRole('button', { name: /Photograph the Supplement Facts panel/ }).click();
  await page.getByRole('heading', { name: 'Add this product' }).waitFor({ timeout: 8000 });
  ok('editor: opens with the name the food database knows', (await page.getByLabel('Product name').inputValue()) === 'Melatonin 5 mg Tablets');
  ok('editor: cannot be saved without a line of the panel', await page.getByRole('button', { name: 'Save and score' }).isDisabled());
  await page.locator('label.linkish', { hasText: 'Choose a photo' }).locator('input').setInputFiles(path.join(__dirname, 'supplement-label.png'));
  await page.getByRole('heading', { name: 'Mark the part to read' }).waitFor({ timeout: 8000 });
  ok('editor: the photo is shown for marking the Supplement Facts box', /Drag a box over the Supplement Facts box/.test(await text()));
  await page.getByRole('button', { name: 'Read the whole photo' }).click();
  await page.locator('.s-row-edit').first().waitFor({ timeout: 120000 });
  const names = await page.locator('.s-row-edit input[type="text"]').evaluateAll((els) => els.map((el) => el.value));
  ok('editor: the photo is read on the phone into one line for each ingredient', names.length === 8 && names[0] === 'Vitamin C (as Ascorbic Acid)' && names[1] === 'Vitamin D3 (as Cholecalciferol)' && names[3] === 'Zinc (as Zinc Citrate)', names.join(' | '));
  const amounts = await page.locator('.s-row-edit .s-figures input[type="number"]').evaluateAll((els) => els.map((el) => el.value));
  const units = await page.locator('.s-row-edit select').evaluateAll((els) => els.map((el) => el.value));
  ok('editor: amounts, units and percents are read', amounts.slice(0, 8).join(',') === '250,278,50,250,667,167,30,273' && units.slice(0, 5).join(',') === 'mg,mcg,mcg DFE,mg,mg', `${amounts.join(',')} / ${units.join(',')}`);
  ok('editor: what is inside the blend is indented, with no amounts', (await page.locator('.s-row-edit.s-inside-row').count()) === 3 && names[5] === 'Lemon Balm Leaf Extract' && names[7] === 'L-Theanine');
  ok('editor: the serving, the times a day and the other ingredients are filled in', (await page.getByLabel('Servings a day, at most').inputValue()) === '2' && /1 Softgel/.test(await page.locator('.s-taken input[type="text"]').inputValue()) && /Titanium Dioxide/.test(await page.getByRole('textbox', { name: 'Other ingredients' }).inputValue()));
  ok('editor: the seal named in the photo is ticked, and only that one', (await page.locator('.s-seals input:checked').count()) === 1 && await page.locator('.s-seals label', { hasText: 'USP Verified' }).locator('input').isChecked());
  ok('editor: it says how many lines were read, and to check them', /The app read 8 lines/.test(await text()) && /Check each one against the bottle/.test(await text()));
  await shot('editor');
  // A unit a thousand times out is queried, not silently accepted or changed.
  await page.getByLabel('Unit of ingredient 1', { exact: true }).selectOption('mcg');
  await page.locator('.s-row-edit .field-doubt').first().waitFor({ timeout: 4000 });
  ok('editor: a unit that does not go with the percent is queried', /Please check\./.test(await text()) && /works out at about 0% of the Daily Value, and this line says 278%/.test(await text()), (await page.locator('.s-row-edit .field-doubt').first().innerText()));
  await page.getByLabel('Unit of ingredient 1', { exact: true }).selectOption('mg');
  ok('editor: the query goes once the line is put right', (await page.locator('.s-row-edit .field-doubt').count()) === 0);
  await page.getByLabel('Product name').fill('Calm Daily Softgels');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.waitForURL(/#\/supplement\/0000000001042$/, { timeout: 8000 });
  await scored();
  t = await text();
  ok('saved: the product is scored from its label', (await page.locator('.score-ring .value').innerText()) === '52' && /Calm Daily Softgels/.test(t) && /1 softgel, 2 times a day/.test(t), (await page.locator('.score-ring .value').innerText()));
  ok('saved: twice a day is counted, the blend and the colour are named', /Vitamin D at or above the US limit/.test(t) && /100 mcg a day/.test(t) && /Main ingredients hidden in a blend/.test(t) && /Titanium dioxide/.test(t) && /USP Verified seal/.test(t));
  ok('saved: the page says it is your own version', /Your own version of this product, from its label/.test(t));
  await shot('from-label');
  // Correct one line with the pencil: zinc 30 mg becomes 10 mg.
  await page.getByRole('button', { name: 'Edit label' }).click();
  await page.getByRole('heading', { name: 'Edit this product' }).waitFor({ timeout: 8000 });
  ok('pencil: the saved lines come back as they were', (await page.locator('.s-row-edit').count()) === 8 && (await page.getByLabel('Amount of ingredient 4', { exact: true }).inputValue()) === '30' && (await page.locator('.s-row-edit.s-inside-row').count()) === 3);
  await page.getByLabel('Amount of ingredient 4', { exact: true }).fill('10');
  await page.getByLabel('Percent of the Daily Value for ingredient 4', { exact: true }).fill('91');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await scored();
  ok('pencil: a corrected amount changes the score', (await page.locator('.score-ring .value').innerText()) === '62', (await page.locator('.score-ring .value').innerText()));
  // The person's version of a product NIH holds wins over the record, and can be removed again.
  await page.goto(BASE + '#/supplement-label/0000000001011');
  await page.locator('.s-row-edit').first().waitFor({ timeout: 8000 });
  ok('a product NIH holds opens with the record\'s lines to correct', /These lines are from the NIH record/.test(await text()) && (await page.getByLabel('Amount of ingredient 1', { exact: true }).inputValue()) === '250');
  await page.getByLabel('Amount of ingredient 1', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await scored();
  ok('your version wins over the record', (await page.locator('.score-ring .value').innerText()) === '100' && /Your own version/.test(await text()));
  await page.getByRole('button', { name: 'Edit label' }).click();
  await page.getByRole('button', { name: 'Remove my version' }).click();
  await scored();
  ok('removing your version brings the record back', (await page.locator('.score-ring .value').innerText()) === '49' && !/Your own version/.test(await text()));
  // No barcode: typed by hand.
  await page.goto(BASE + '#/search');
  await page.locator('.b-switch button', { hasText: 'Supplements' }).click();
  await page.getByRole('button', { name: /No barcode\? Add a label/ }).click();
  await page.getByRole('heading', { name: 'Add this product' }).waitFor({ timeout: 8000 });
  await page.getByLabel('Product name').fill('Kids Zinc Drops');
  await page.locator('.s-seg button', { hasText: 'Children' }).click();
  await page.locator('.s-seg button', { hasText: '1 to 3' }).click();
  await page.getByRole('button', { name: '+ Add a line', exact: true }).click();
  await page.getByLabel('Ingredient 1', { exact: true }).fill('Zinc');
  await page.getByLabel('Amount of ingredient 1', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await scored();
  t = await text();
  ok('typed by hand: scored against the limits for the age chosen', /Kids Zinc Drops/.test(t) && /Made for children aged 1 to 3/.test(t) && /Zinc at or above the US limit/.test(t) && /US limit of 7 mg/.test(t) && (await page.locator('.score-ring .value').innerText()) === '79', (await page.locator('.score-ring .value').innerText()));

  // ---- The NIH database not answering ----
  await page.goto(BASE + '#/search');
  await page.locator('.b-switch button', { hasText: 'Food' }).click();
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  nihDown = true;
  await page.goto(BASE + '#/find/0000000009993');
  await page.getByRole('heading', { name: 'Not in the database' }).waitFor({ timeout: 15000 });
  ok('NIH down, in Food: an unknown barcode still ends at the food page', page.url().endsWith('#/product/0000000009993'));
  await page.goto(BASE + '#/supplement/0000000001028');
  // Opened afresh, so that the page has to ask the database again.
  await page.reload();
  await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 15000 });
  ok('NIH down: the page says so and offers to try again', /supplement database could not be reached/.test(await text()));
  nihDown = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('.score-ring').waitFor({ timeout: 15000 });
  ok('trying again works once it answers', (await page.locator('.score-ring .value').innerText()) === '49');

  // ---- Home: recently opened, and the list of write-ups ----
  await page.goto(BASE + '#/search');
  await page.locator('.b-switch button', { hasText: 'Supplements' }).click();
  await page.getByText('Recently opened').waitFor({ timeout: 8000 });
  const recent = await page.locator('.list-item .product-name').allInnerTexts();
  ok('home: products opened are listed, newest first, each once', recent[0] === 'Pre-Workout Powder Cherry' && recent.length === 5 && new Set(recent).size === 5 && recent.includes('Calm Daily Softgels') && recent.includes('Kids Zinc Drops'), recent.join(' > '));
  // ---- A record with a figure that cannot be right ----
  await page.goto(BASE + '#/supplement/0000000001066');
  await page.getByText('Not scored: a figure in the record cannot be right').waitFor({ timeout: 15000 });
  t = await text();
  ok('a slip in the record: not scored, and the figure in doubt is named', (await page.locator('.score-ring').count()) === 0 && /1,050,000 mcg a day, 350 times the upper limit/.test(t) && /The app does not guess/.test(t), (t.match(/The record gives[^.]*\./) || [''])[0]);
  await page.getByRole('button', { name: /Check it against your bottle/ }).click();
  await page.locator('.s-row-edit .field-doubt').first().waitFor({ timeout: 8000 });
  ok('a slip in the record: the editor opens on the record with that line queried', /works out at about 116,667% of the Daily Value, and this line says 117%/.test(await text()) && (await page.locator('.s-row-edit.s-queried').count()) === 1, (await page.locator('.s-row-edit .field-doubt').first().innerText()).slice(0, 120));
  await page.getByLabel('Unit of ingredient 1', { exact: true }).selectOption('mcg');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await scored();
  ok('a slip in the record: put right from the bottle, it is scored', (await page.locator('.score-ring .value').innerText()) === '100' && /Your own version/.test(await text()), (await page.locator('.score-ring .value').innerText()));
  await page.getByRole('button', { name: 'Edit label' }).click();
  await page.getByRole('button', { name: 'Remove my version' }).click();
  await page.getByText('Not scored: a figure in the record cannot be right').waitFor({ timeout: 8000 });
  await page.goto(BASE + '#/search');

  // ---- Lists by kind, better options, and search ----
  ok('home: a search box and a tile for each of the 12 kinds', (await page.locator('.s-tile').count()) === 12 && (await page.getByLabel('Supplement to search for').count()) === 1);
  await shot('home-tiles');
  const nihBefore = asked.nih.length;
  await page.locator('.s-tile', { hasText: 'Vitamin D' }).click();
  await page.getByRole('heading', { name: 'Vitamin D', exact: true }).waitFor({ timeout: 8000 });
  await page.locator('.list-item').first().waitFor({ timeout: 8000 });
  const chips = (await page.locator('.list-item .chip.score').allInnerTexts()).map(Number);
  ok('a kind: its list opens from the catalogue in the app, without asking any database', chips.length >= 8 && asked.nih.length === nihBefore, `${chips.length} products`);
  ok('a kind: highest score first', chips.every((s, i) => i === 0 || chips[i - 1] >= s) && chips[0] > chips[chips.length - 1], chips.join(','));
  ok('a kind: it says what the list is and what a score means', /highest score first/.test(await text()) && /Well-known products the NIH label database holds/.test(await text()) && /does not mean the product works better/.test(await text()));
  ok('a kind: the product scanned earlier has joined its list', (await page.locator('.list-item', { hasText: 'Vitamin D3 250 mcg (10,000 IU)' }).count()) === 1);
  await shot('list');
  const firstName = await page.locator('.list-item .product-name').first().innerText();
  await page.locator('.list-item').first().click();
  await scored();
  ok('a kind: a product opens at once with the score its row showed', (await page.locator('.score-ring .value').innerText()) === String(chips[0]) && (await text()).includes(firstName) && asked.nih.length === nihBefore, `${firstName}: ${await page.locator('.score-ring .value').innerText()}`);
  await page.goto(BASE + '#/supplement/0000000001011');
  await scored();
  await page.getByRole('button', { name: /See better options/ }).click();
  await page.getByRole('heading', { name: 'Better options' }).waitFor({ timeout: 8000 });
  await page.locator('.list-item.s-mine').waitFor({ timeout: 8000 });
  t = await text();
  const higher = Number((t.match(/(\d+) of the \d+ others here scores? higher/) || [])[1]);
  ok('better options: says how the product stands among its kind', /The one you were looking at scores 49/.test(t) && higher >= 5, (t.match(/The one you were.*?\./) || [''])[0] + ' ' + higher);
  ok('better options: the product itself is marked in the list', (await page.locator('.list-item.s-mine').count()) === 1 && /the one you were looking at/.test(await page.locator('.list-item.s-mine').innerText()));
  await shot('better-options');
  await page.goto(BASE + '#/supplement/0000000001028');
  await scored();
  await page.getByRole('button', { name: /See better options/ }).click();
  await page.locator('.list-item.s-mine').waitFor({ timeout: 8000 });
  ok('better options: a risky product is compared with sports and weight-loss products', /Sports and weight loss/.test(await text()) && /Pre-workout/.test(await page.locator('.list-item.s-mine').innerText()));
  await page.goto(BASE + '#/search');
  await page.getByLabel('Supplement to search for').fill('vitamin');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByText('Results for "vitamin"').waitFor({ timeout: 15000 });
  await page.locator('.list-item').first().waitFor({ timeout: 15000 });
  const found = await page.locator('.list-item .product-name').allInnerTexts();
  const foundScores = (await page.locator('.list-item .chip.score').allInnerTexts()).map(Number);
  ok('search: asks NIH for the words, reads each label, and ranks what it finds', asked.nih.some((u) => /q=vitamin&/.test(u) && /status=1/.test(u)) && found.includes('Daily Multivitamin') && found.filter((n) => /Vitamin D3 250/.test(n)).length === 1 && foundScores.every((s, i) => i === 0 || foundScores[i - 1] >= s), `${found.join(' > ')} / ${foundScores.join(',')}`);
  await page.goto(BASE + '#/search');
  await page.getByText('Recently opened').waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: /What each ingredient is used for/ }).click();
  await page.getByRole('heading', { name: 'Ingredients', exact: true }).waitFor({ timeout: 8000 });
  // The heading is up while the write-ups are still being fetched, so wait for the rows themselves.
  await page.locator('.s-row').first().waitFor({ timeout: 8000 });
  ok('the list of write-ups has all 57', (await page.locator('.s-row').count()) === 57);
  await page.locator('.s-row', { hasText: 'Beta-alanine' }).click();
  await page.getByRole('heading', { name: 'About beta-alanine' }).waitFor({ timeout: 8000 });
  ok('a one-line NIH summary gives the idea together with what testing showed', /THE IDEA/i.test(await text()) && /WHAT TESTING SHOWED/i.test(await text()));

  // ---- Settings: a child in the household, and pregnancy ----
  const ringOf = async (code) => { await page.goto(BASE + '#/supplement/' + code); await scored(); return page.locator('.score-ring .value').innerText(); };
  const scoresBefore = { kids: await ringOf('0000000001073'), a: await ringOf('0000000001080'), multi: await ringOf('0000000001035') };
  ok('nothing set: no personal banner on any page', (await page.locator('.s-personal').count()) === 0 && scoresBefore.kids === '100' && scoresBefore.a === '79', JSON.stringify(scoresBefore));
  await page.goto(BASE + '#/settings');
  await page.getByRole('heading', { name: 'Supplements' }).waitFor({ timeout: 8000 });
  ok('settings: a Supplements part, with five ages and the pregnancy switch', (await page.locator('.s-ages input').count()) === 5 && (await page.getByLabel('Pregnant or could become pregnant', { exact: true }).count()) === 1 && /keeps no list of anyone's medicines/.test(await text()));
  await page.locator('.s-ages label', { hasText: '1 to 3' }).locator('input').check();
  await page.getByLabel('Pregnant or could become pregnant', { exact: true }).setChecked(true, { force: true });
  await shot('settings');
  await page.reload();
  await page.getByRole('heading', { name: 'Supplements' }).waitFor({ timeout: 8000 });
  ok('settings: they are kept on the phone', await page.locator('.s-ages label', { hasText: '1 to 3' }).locator('input').isChecked() && await page.getByLabel('Pregnant or could become pregnant', { exact: true }).isChecked());
  ok('settings: pregnancy is the one switch shared with beauty', await page.evaluate(() => JSON.parse(localStorage.getItem('family-food-scanner.beauty.v1')).settings.pregnancy === true));
  const scoresAfter = { kids: await ringOf('0000000001073') };
  t = await text();
  ok("a child of 1 to 3: a children's product over that age's limit says so, in red", /ABOVE THE UPPER LIMIT FOR A CHILD OF 1 TO 3/.test(t) && /zinc 10 mg a day \(limit 7 mg\)/.test(t) && (await page.locator('.banner.danger.s-personal').count()) === 1);
  scoresAfter.a = await ringOf('0000000001080');
  t = await text();
  ok('pregnancy: preformed vitamin A at the limit says so, in red', /PREFORMED VITAMIN A AT OR ABOVE THE PREGNANCY LIMIT/.test(t) && /should not take more than 3,000 mcg/.test(t));
  ok('an adult product gets no banner about children', !/Not made for children/i.test(t) && (await page.locator('.banner.quiet.s-personal').count()) === 0);
  scoresAfter.multi = await ringOf('0000000001035');
  t = await text();
  ok('iron comes to the top with a small child in the household', /Iron, with a small child in the household/.test(t) && /leading cause of fatal poisoning in children under 6/.test(t));
  ok('banners sit above the score and do not change it', scoresAfter.kids === scoresBefore.kids && scoresAfter.a === scoresBefore.a && scoresAfter.multi === scoresBefore.multi && t.indexOf('Iron, with a small child') < t.indexOf('Supplement score'), JSON.stringify(scoresAfter));
  await page.goto(BASE + '#/supplement/0000000001042');
  await scored();
  ok('pregnancy: herbal ingredients are named, as a note', /Herbal ingredients: Lemon Balm Leaf Extract, Chamomile Flower Extract/.test(await text()) && /only ginger had evidence of no harm/.test(await text()) && (await page.locator('.banner.note.s-personal').count()) === 1);
  await shot('banners');
  await page.goto(BASE + '#/settings');
  await page.getByRole('button', { name: 'How the supplement score works' }).click();
  await page.getByRole('heading', { name: 'The supplement score' }).waitFor({ timeout: 8000 });
  t = await text();
  ok('how the score works: the rules and their points, and what a score is not', /Every supplement starts at 100/.test(t) && /fixed at 10/.test(t) && /Four times a US limit or more/.test(t) && /It does not say whether anyone should take it/.test(t) && /USP Verified/.test(t));
  await page.getByRole('button', { name: 'How current is this?' }).click();
  await page.getByRole('heading', { name: 'How current is this?' }).waitFor({ timeout: 8000 });
  await page.getByText('products behind the lists').waitFor({ timeout: 8000 });
  t = await text();
  ok('how current: each part with the month it was checked', /Upper limits/.test(t) && /Daily Values/.test(t) && /The 57 write-ups/.test(t) && (await page.locator('.s-current-row .s-checked').count()) === 6 && (await page.locator('.s-current-row .s-checked.s-stale').count()) === 0);
  ok('how current: what the monthly look at the source pages found', /THE SOURCE PAGES/i.test(t) && /Looked at \d+ \w+ \d{4}/.test(t) && /looks at the \d+ pages at NIH, FDA/.test(t) && (/None of them has changed/.test(t) || /changed since/.test(t)) && /cannot notice a new study/.test(t));
  await shot('current');
  // Turned off again, so that the rest of the walk is as it was.
  await page.goto(BASE + '#/settings');
  await page.locator('.s-ages label', { hasText: '1 to 3' }).locator('input').uncheck();
  await page.getByLabel('Pregnant or could become pregnant', { exact: true }).setChecked(false, { force: true });

  // ---- All three sections ----
  await page.goto(BASE + '#/preview/beauty');
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  ok('with beauty on too: Food | Beauty | Supplements', (await switchWords()) === 'Food | Beauty | Supplements');
  await shot('three-sections');

  // ---- Off again ----
  await page.goto(BASE + '#/preview/supplements-off');
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  ok('supplements off alone: Food | Beauty remains', (await switchWords()) === 'Food | Beauty');
  await page.goto(BASE + '#/preview/supplements');
  await page.getByText('Scan a vitamin').waitFor({ timeout: 8000 });
  await page.goto(BASE + '#/preview/off');
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  ok('off: the switch is gone and the food home is back', (await page.locator('.b-switch').count()) === 0 && (await page.locator('.cat-tile').count()) === 32);
  await page.goto(BASE + '#/supplement/0000000001011');
  await page.waitForTimeout(500);
  ok('off: supplement addresses fall back to the search screen again', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  ok('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
  console.log(`\n${failed ? failed + ' FAILED' : 'all passed'}`);
  await browser.close();
})();
