// The beauty section: hidden until switched on for a phone, the home screen switch, which section
// a scanned barcode goes to, the product page and the label editor. The beauty database is played by canned
// answers, so the scores checked here do not depend on what volunteers have typed in.
const { chromium, devices } = require('playwright');
const path = require('node:path');

const FILLER = 'Water, glycerin, mineral oil, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide';
const BEAUTY = {
  '0000000000017': { product_name: 'Daily Moisture Body Lotion', brands: 'Example brand', quantity: '18 fl oz', ingredients_text: `${FILLER}, fragrance, methylparaben, propylparaben, methylisothiazolinone.` },
  '0000000000024': { product_name: 'Everyday Moisture Shampoo', brands: 'Example brand', ingredients_text: 'Water, sodium laureth sulfate, cocamidopropyl betaine, sodium chloride, fragrance, citric acid, sodium benzoate, methylparaben, methylchloroisothiazolinone, methylisothiazolinone.' },
  '0000000000031': { product_name: 'Hydra Care Formula', brands: 'Example brand', ingredients_text: `${FILLER}, fragrance.` },
  '0000000000048': { product_name: 'Sport Sunscreen Lotion SPF 50', brands: 'Example brand', ingredients_text: `${FILLER}, fragrance.` },
};

(async () => {
  const browser = await chromium.launch();
  const ok = (name, pass, extra = '') => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => {
    try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {}
  });
  const asked = { beauty: [], food: [] };
  await context.route('https://world.openbeautyfacts.org/**', (route) => {
    const code = (route.request().url().match(/product\/(\d+)/) || [])[1];
    asked.beauty.push(code);
    const product = BEAUTY[code];
    route.fulfill({ status: product ? 200 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(product ? { status: 1, code, product: { code, ...product } } : { status: 0, code }) });
  });
  // Barcodes made up for this check are not in the food database either.
  await context.route('https://world.openfoodfacts.org/api/v2/product/00000000000**', (route) => {
    asked.food.push((route.request().url().match(/product\/(\d+)/) || [])[1]);
    route.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 0 }) });
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const text = () => page.locator('.screen').innerText();
  const shot = (name) => page.screenshot({ path: path.join(__dirname, 'shots', `beauty-${name}.png`), fullPage: true });

  // ---- Off: the app is exactly the food app ----
  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor({ timeout: 15000 });
  ok('off: no section switch on the home screen', (await page.locator('.b-switch').count()) === 0);
  ok('off: all the food tiles are there', (await page.locator('.cat-tile').count()) === 32);
  await page.goto(BASE + '#/beauty/0000000000017');
  await page.waitForTimeout(600);
  ok('off: a beauty address falls back to the search screen', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1 && asked.beauty.length === 0);
  await page.goto(BASE + '#/beauty-label/0000000000017');
  await page.waitForTimeout(400);
  ok('off: the beauty editor address falls back too', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await page.goto(BASE + '#/scan');
  await page.getByPlaceholder('Numbers under the bars').fill('0000000000017');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.getByRole('heading', { name: 'Not in the database' }).waitFor({ timeout: 15000 });
  ok('off: a typed barcode goes to the food page as before', page.url().endsWith('#/product/0000000000017') && asked.beauty.length === 0 && /food database/.test(await text()));

  // ---- On, for this phone ----
  await page.goto(BASE + '#/preview/beauty');
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  const pressed = () => page.locator('.b-switch button[aria-pressed="true"]').innerText();
  ok('on: the switch appears with Food chosen', (await pressed()) === 'Food' && (await page.locator('.b-switch button').count()) === 2);
  ok('on: the food home screen under it is unchanged', (await page.locator('.cat-tile').count()) === 32 && (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  await shot('home-food');
  await page.locator('.b-switch button', { hasText: 'Beauty' }).click();
  await page.getByRole('heading', { name: 'Beauty', level: 1 }).waitFor();
  ok('on: Beauty shows the beauty home', (await pressed()) === 'Beauty' && (await page.locator('.cat-tile').count()) === 0);
  await page.reload();
  await page.locator('.b-switch').waitFor();
  ok('on: the switch remembers where it was left', (await pressed()) === 'Beauty');
  await shot('home-beauty');

  // ---- A scan in the Beauty section ----
  const lookUp = async (code) => {
    await page.goto(BASE + '#/scan');
    await page.getByPlaceholder('Numbers under the bars').fill(code);
    await page.getByRole('button', { name: 'Look up' }).click();
  };
  await lookUp('0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const lotion = await text();
  ok('a lotion: opens on the beauty page', page.url().endsWith('#/beauty/0000000000017'));
  ok('a lotion: scores 44, Poor', /\b44\b/.test(lotion) && /Poor/.test(lotion), (lotion.match(/Safety score\s+\S+/) || [''])[0].replace(/\s+/g, ' '));
  ok('a lotion: names the rule book', /Not allowed in leave-on products in the EU/.test(lotion));
  ok('a lotion: says how it is used', /How it is used\s*Left on the skin/.test(lotion));
  ok('a lotion: the three kinds of ingredient are marked', (await page.locator('.b-mark.b-flag').first().innerText()).toLowerCase() === 'methylisothiazolinone' && (await page.locator('.b-list .b-mark.b-allergen').count()) === 1 && (await page.locator('.b-list .b-mark.b-debated').count()) === 2);
  ok('a lotion: says a high score is not a promise', /not a promise that the product is safe for you/.test(lotion));
  await shot('lotion');
  await page.goBack();
  ok('Back from the product returns to the scanner', page.url().endsWith('#/scan'));

  await lookUp('0000000000024');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const shampoo = await text();
  ok('a shampoo with the same kind of ingredients scores 88, Excellent', /\b88\b/.test(shampoo) && /Excellent/.test(shampoo) && /Rinsed off/.test(shampoo) && /No rule-book flags/.test(shampoo));
  await page.getByRole('button', { name: 'Change' }).click();
  await page.getByRole('button', { name: 'Left on the skin or hair' }).click();
  await page.getByText('Safety score').waitFor();
  const asLotion = await text();
  ok('changing it to "left on" changes the score to 24, Bad', /\b24\b/.test(asLotion) && /Bad/.test(asLotion) && /the EU, Korea and Japan/.test(asLotion));

  await lookUp('0000000000031');
  await page.getByRole('heading', { name: 'How is this used?' }).waitFor({ timeout: 15000 });
  ok('a name that does not say how it is used: the page asks before scoring', !/Safety score/.test(await text()));
  await shot('ask');
  await page.getByRole('button', { name: 'Rinsed off' }).click();
  await page.getByText('Safety score').waitFor();
  ok('the answer gives a score', /\b97\b/.test(await text()));
  await page.reload();
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  ok('the answer is remembered for that product', /Rinsed off/.test(await text()));

  await lookUp('0000000000048');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const sunscreen = await text();
  ok('a sunscreen without active ingredients is marked not complete', /SCORE NOT COMPLETE/.test(sunscreen) && /Drug Facts/.test(sunscreen));
  await shot('incomplete');

  asked.beauty.length = 0; asked.food.length = 0;
  await lookUp('0000000000055');
  await page.getByRole('heading', { name: 'Not in the database' }).waitFor({ timeout: 15000 });
  ok('in neither database: both were asked, beauty first, and the beauty page says so', asked.beauty[0] === '0000000000055' && asked.food.includes('0000000000055') && /beauty database or the food database/.test(await text()));

  // ---- The label editor ----
  await page.getByRole('button', { name: 'Add label' }).click();
  await page.getByRole('heading', { name: 'Add this product' }).waitFor({ timeout: 8000 });
  const usePressed = () => page.locator('.b-use button[aria-pressed="true"]').allInnerTexts();
  ok('the editor has no nutrition section and nothing chosen yet', !/nutrition/i.test(await text()) && (await usePressed()).length === 0 && (await page.getByRole('button', { name: 'Save and score' }).isDisabled()));
  await page.getByLabel('Product name').fill('Daily Hand Cream');
  await page.getByLabel('Brand').fill('Example brand');
  ok('how it is used is read from the name', (await usePressed()).join() === 'Left on');
  await page.locator('label', { hasText: 'Photograph the ingredients' }).locator('input[type=file]').setInputFiles(path.join(__dirname, 'beauty-label.png'));
  const list = page.getByLabel('Ingredients', { exact: true });
  await page.waitForFunction(() => /glycerin/i.test(document.querySelector('textarea[aria-label="Ingredients"]').value), null, { timeout: 90000 }).catch(() => {});
  const read = await list.inputValue();
  ok('a photo of the label is read on the device', /WATER/i.test(read) && /PHENOXYETHANOL/i.test(read) && /TOCOPHERYL ACETATE/i.test(read) && !/DISTRIBUTED/i.test(read), read.slice(0, 200));
  await shot('editor');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  const own = await text();
  ok('saving scores it: fragrance left on, 92', page.url().endsWith('#/beauty/0000000000055') && /\b92\b/.test(own) && /Your own version of this product/.test(own));
  await page.reload();
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  ok('the product is kept on the phone', /Daily Hand Cream/.test(await text()));
  await page.getByRole('button', { name: 'Edit label' }).click();
  await page.getByRole('heading', { name: 'Edit this product' }).waitFor();
  ok('the pencil opens the editor with what was saved', (await page.getByLabel('Product name').inputValue()) === 'Daily Hand Cream' && /GLYCERIN/i.test(await list.inputValue()));
  await page.locator('.b-use button', { hasText: 'Rinsed off' }).click();
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('changing how it is used in the editor changes the score', /\b97\b/.test(await text()) && /Rinsed off/.test(await text()));

  await lookUp('0000000000048');
  await page.getByRole('button', { name: 'Add the active ingredients' }).click();
  await page.getByText('Active ingredients, from the Drug Facts panel').waitFor({ timeout: 8000 });
  ok('a sunscreen opens the editor at its active ingredients, filled in from the database', (await page.getByLabel('Product name').inputValue()) === 'Sport Sunscreen Lotion SPF 50' && /glycerin/i.test(await list.inputValue()));
  await page.getByRole('button', { name: '+ Add one' }).click();
  await page.getByLabel('Active ingredient 1', { exact: true }).fill('Homosalate');
  await page.getByLabel('Percent of active ingredient 1').fill('15');
  await page.getByRole('button', { name: '+ Add another' }).click();
  await page.getByLabel('Active ingredient 2', { exact: true }).fill('Avobenzone');
  await page.getByLabel('Percent of active ingredient 2').fill('3');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  const complete = await text();
  ok('with its active ingredients the sunscreen is complete, and the printed amount is checked', !/SCORE NOT COMPLETE/.test(complete) && /homosalate 15%: above the limit in the EU and Japan/.test(complete) && /Good/.test(complete));

  await page.goto(BASE);
  await page.locator('.b-switch button', { hasText: 'Beauty' }).click();
  await page.getByRole('button', { name: /No barcode\? Add a label/ }).click();
  await page.getByRole('heading', { name: 'Add this product' }).waitFor();
  await page.getByLabel('Product name').fill('Hydra Care Formula');
  await list.fill('Water, glycerin, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide, lanolin');
  ok('a product with no barcode: saving waits for how it is used', await page.getByRole('button', { name: 'Save and score' }).isDisabled());
  await page.locator('.b-use button', { hasText: 'Left on' }).click();
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('a product with no barcode is saved and scored', /#\/beauty\/new-\d+$/.test(page.url()) && /\b95\b/.test(await text()));

  // ---- A scan in the Food section still finds a cosmetic ----
  await page.goto(BASE);
  await page.locator('.b-switch button', { hasText: 'Food' }).click();
  asked.beauty.length = 0; asked.food.length = 0;
  await lookUp('0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  ok('in the Food section: food is asked first, then the cosmetic is found', asked.food[0] === '0000000000017' && page.url().endsWith('#/beauty/0000000000017'));

  // ---- Off again ----
  await page.goto(BASE + '#/preview/off');
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  ok('off again: the switch is gone and the food home is back', (await page.locator('.b-switch').count()) === 0 && (await page.locator('.cat-tile').count()) === 32);
  ok('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close();
})();
