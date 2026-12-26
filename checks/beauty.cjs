// The beauty section: on for everyone, and hidden on a phone that turns it off, the home screen switch, which section
// a scanned barcode goes to, the product page, the label editor, the lists, the personal warnings in Settings, History, and
// the switch under Settings, More. The beauty database is played by canned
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

// What a search of the beauty database brings back, whatever the words: products of several kinds.
const SEARCH = {
  ...BEAUTY,
  '0000000000062': { product_name: 'Fragrance-Free Daily Lotion', brands: 'Brand A', ingredients_text: `${FILLER}.` },
  '0000000000079': { product_name: 'Shea Body Cream', brands: 'Brand B', ingredients_text: `${FILLER}, fragrance.` },
  '0000000000086': { product_name: 'Wool Wax Hand Cream', brands: 'Brand C', ingredients_text: `${FILLER}, lanolin.` },
  '0000000000093': { product_name: 'Sunscreen Lotion SPF 30', brands: 'Brand D', ingredients_text: `Active ingredients: Zinc Oxide 20%. Inactive ingredients: ${FILLER}.` },
  '0000000000109': { product_name: 'Night Lotion', brands: 'Brand E', ingredients_text: '' },
};

(async () => {
  const browser = await chromium.launch();
  const ok = (name, pass, extra = '') => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(() => {
    // The Supplements section is on for everyone. This check is about beauty alone, so it runs on a
    // phone that has hidden Supplements; the three sections together are checked in supplements.cjs.
    try { if (!localStorage.getItem('family-food-scanner.supplements.v1')) localStorage.setItem('family-food-scanner.supplements.v1', JSON.stringify({ hidden: true })); } catch (e) {}
    try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {}
  });
  const asked = { beauty: [], food: [], searches: [] };
  await context.route('https://world.openbeautyfacts.org/**', (route) => {
    const url = route.request().url();
    if (url.includes('search.pl')) {
      asked.searches.push(new URL(url).searchParams.get('search_terms'));
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ products: Object.entries(SEARCH).map(([code, p]) => ({ code, ...p })) }) });
    }
    const code = (url.match(/product\/(\d+)/) || [])[1];
    asked.beauty.push(code);
    const product = BEAUTY[code];
    route.fulfill({ status: product ? 200 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(product ? { status: 1, code, product: { code, ...product } } : { status: 0, code }) });
  });
  // Barcodes made up for this check are not in the food database either.
  await context.route('https://world.openfoodfacts.org/api/v2/product/00000000000**', (route) => {
    asked.food.push((route.request().url().match(/product\/(\d+)/) || [])[1]);
    route.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 0 }) });
  });
  // ---- A phone that has never seen the section: it is on, with Food in front ----
  {
    const fresh = await context.newPage();
    await fresh.goto(BASE);
    await fresh.locator('.b-switch').waitFor({ timeout: 15000 });
    ok('on for everyone: a new phone has the switch, on Food, with the food home under it', (await fresh.locator('.b-switch button[aria-pressed="true"]').innerText()) === 'Food' && (await fresh.locator('.b-switch button', { hasText: 'Beauty' }).count()) === 1 && (await fresh.locator('.cat-tile').count()) === 32);
    // A phone that saved its state while the section was still hidden is switched on once.
    await fresh.evaluate(() => localStorage.setItem('family-food-scanner.beauty.v1', JSON.stringify({ on: false, section: 'food' })));
    await fresh.reload();
    await fresh.locator('.cat-tile').first().waitFor({ timeout: 15000 });
    ok('on for everyone: a phone that had it hidden before the release gets it too', (await fresh.locator('.b-switch').count()) === 1);
    // The rest of this check starts from a phone where the person has turned the section off.
    await fresh.goto(BASE + '#/preview/off');
    await fresh.locator('.cat-tile').first().waitFor({ timeout: 15000 });
    await fresh.waitForFunction(() => JSON.parse(localStorage.getItem('family-food-scanner.beauty.v1')).on === false);
    await fresh.close();
  }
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
  await page.goto(BASE + '#/settings');
  await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor();
  ok('off: Settings has no beauty part', !/Known contact allergies|Fragrance sensitivity/.test(await text()));
  await page.locator('details.more-settings summary').click();
  const trySwitch = () => page.getByRole('checkbox', { name: 'Beauty section', exact: true });
  ok('off: under More there is a switch for the beauty section, turned off', (await trySwitch().count()) === 1 && !(await trySwitch().isChecked()));
  await page.goto(BASE + '#/beauty-list/lotions');
  await page.waitForTimeout(400);
  ok('off: a beauty list address falls back to the search screen', (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1 && (await page.locator('.cat-tile').count()) === 32);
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
  await page.getByRole('heading', { name: 'Beauty', level: 2 }).waitFor();
  ok('on: Beauty shows the beauty home, with its ten kinds of product', (await pressed()) === 'Beauty' && (await page.locator('.b-tile').count()) === 10 && (await page.locator('.cat-tile', { hasText: /^Yogurt$/ }).count()) === 0);
  await page.reload();
  await page.locator('.b-switch').waitFor();
  ok('on: the switch remembers where it was left', (await pressed()) === 'Beauty');
  ok('the first time: the Beauty home has one line offering the personal warnings', (await page.locator('.b-first').count()) === 1 && (await page.locator('.b-first input').count()) === 0 && /Set your warnings/.test(await page.locator('.b-first').innerText()));
  await shot('first-time');
  await page.locator('.b-first-go').click();
  await page.waitForURL(/#\/settings/, { timeout: 8000 });
  await page.getByRole('checkbox', { name: 'Fragrance sensitivity', exact: true }).waitFor({ state: 'attached', timeout: 8000 });
  await page.waitForTimeout(300);
  const inView = await page.getByRole('heading', { name: 'Beauty', level: 2 }).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
  ok('it opens Settings at the beauty part, with everything off', inView && !(await page.getByRole('checkbox', { name: 'Fragrance sensitivity', exact: true }).isChecked()) && !(await page.getByRole('checkbox', { name: 'Baby warnings', exact: true }).isChecked()));
  await page.getByRole('link', { name: 'Search' }).click();
  await page.locator('.b-tile').first().waitFor({ timeout: 8000 });
  await page.reload();
  await page.locator('.b-tile').first().waitFor({ timeout: 8000 });
  ok('after that the line does not come back', (await page.locator('.b-first').count()) === 0 && (await page.locator('.b-tile').count()) === 10);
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
  ok('a lotion: each reason shows its points once, with no second list of them', (await page.locator('#why-safety .b-points').allInnerTexts()).join(' ') === '−25 −20 −8 −3' && (await page.locator('details.part').count()) === 0);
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
  await page.getByRole('heading', { name: 'Add label' }).waitFor({ timeout: 8000 });
  const usePressed = () => page.locator('.b-use button[aria-pressed="true"]').allInnerTexts();
  const nameBox = page.getByLabel('Name', { exact: true });
  ok('the editor has no nutrition section and nothing chosen yet', !/nutrition/i.test(await text()) && (await usePressed()).length === 0 && (await page.getByRole('button', { name: 'Save and score' }).isDisabled()));
  await nameBox.fill('Daily Hand Cream');
  await page.getByLabel('Brand').fill('Example brand');
  ok('how it is used is read from the name', (await usePressed()).join() === 'Left on');
  await page.locator('label', { hasText: 'Take a photo of the ingredients' }).locator('input[type=file]').setInputFiles(path.join(__dirname, 'beauty-label.png'));
  const list = page.getByLabel('Ingredients', { exact: true });
  await page.waitForFunction(() => /glycerin/i.test(document.querySelector('textarea[aria-label="Ingredients"]').value), null, { timeout: 90000 }).catch(() => {});
  const read = await list.inputValue();
  ok('a photo of the label is read on the device', /WATER/i.test(read) && /PHENOXYETHANOL/i.test(read) && /TOCOPHERYL ACETATE/i.test(read) && !/DISTRIBUTED/i.test(read), read.slice(0, 200));
  ok('the photo stays on show to copy text from, as in the food editor', (await page.locator('.photo-copy img').count()) === 1 && /Pinch to zoom · hold text to copy/.test(await text()) && /App's reading/.test(await text()));
  await page.evaluate(() => navigator.clipboard.writeText('INGREDIENTS: WATER, GLYCERIN, CETEARYL ALCOHOL, DIMETHlCONE, BUTYROSPERMUM PARKII (SHEA) BUTTER, PHENOXYETHANOL, FRAGRANCE, TOCOPHERYL ACETATE, XANTHAN GUM, DISODIUM EDTA.'));
  await page.getByRole('button', { name: 'Paste copied text' }).click();
  await page.getByText(/Built from both readings/).waitFor({ timeout: 15000 });
  const both = await text();
  ok('text copied from the photo is pasted in and the list is built from both', /Copied text\s*· 18 words/.test(both) && /DIMETHICONE/.test(await list.inputValue()) && !/DIMETHlCONE/.test(await list.inputValue()), `${(both.match(/Copied text[^\n]*\n?[^\n]*/) || [''])[0].replace(/\s+/g, ' ')} | ${(await list.inputValue()).slice(0, 90)}`);
  ok('the button then offers to paste the next part', (await page.getByRole('button', { name: 'Paste the next part' }).count()) === 1);
  await page.locator('.product-row .add-picture input[type=file]').setInputFiles(path.join(__dirname, 'beauty-label.png'));
  await page.getByText('Picture saved.').waitFor({ timeout: 15000 });
  ok('a picture of the product is added in the editor', (await page.locator('.product-row .add-picture img').count()) === 1);
  await shot('editor');
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const own = await text();
  ok('saving scores it: fragrance left on, 92', page.url().endsWith('#/beauty/0000000000055') && /\b92\b/.test(own) && /Your own version of this product/.test(own));
  await page.reload();
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  await page.locator('.own-photos img').first().waitFor({ timeout: 8000 }).catch(() => {});
  ok('the product, its picture and its label photo are kept on the phone', /Daily Hand Cream/.test(await text()) && (await page.locator('.product-head img.thumb').count()) === 1 && /Your photos/.test(await text()) && (await page.locator('.own-photos img').count()) === 1);
  await shot('own');
  await page.getByRole('button', { name: 'Edit label' }).click();
  await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  await page.locator('.photo-copy img').waitFor({ timeout: 8000 }).catch(() => {});
  ok('the pencil opens the editor with what was saved, photo included', (await nameBox.inputValue()) === 'Daily Hand Cream' && /GLYCERIN/i.test(await list.inputValue()) && (await page.locator('.photo-copy img').count()) === 1);
  await page.locator('details.fold summary', { hasText: 'Left on' }).click();
  await page.locator('.b-use button', { hasText: 'Rinsed off' }).click();
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('changing how it is used in the editor changes the score', /\b97\b/.test(await text()) && /Rinsed off/.test(await text()));

  await lookUp('0000000000048');
  await page.getByRole('button', { name: 'Add the active ingredients' }).click();
  await page.getByRole('heading', { name: 'Active ingredients' }).waitFor({ timeout: 8000 });
  ok('a sunscreen opens the editor at its active ingredients, filled in from the database', (await nameBox.inputValue()) === 'Sport Sunscreen Lotion SPF 50' && /glycerin/i.test(await list.inputValue()));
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
  await page.getByRole('heading', { name: 'Add label' }).waitFor();
  await nameBox.fill('Hydra Care Formula');
  await list.fill('Water, glycerin, cetearyl alcohol, dimethicone, carbomer, sodium hydroxide, lanolin');
  ok('a product with no barcode: saving waits for how it is used', await page.getByRole('button', { name: 'Save and score' }).isDisabled());
  await page.locator('.b-use button', { hasText: 'Left on' }).click();
  await page.getByRole('button', { name: 'Save and score' }).click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('a product with no barcode is saved and scored', /#\/beauty\/new-\d+$/.test(page.url()) && /\b95\b/.test(await text()));
  const ownNew = page.url().split('#')[1];

  // ---- Lists by kind of product, and better options ----
  const names = () => page.locator('.list-item .product-name').allInnerTexts();
  await page.goto(BASE);
  await page.locator('.b-tile', { hasText: 'Body lotions and creams' }).click();
  await page.locator('.list-item').first().waitFor({ timeout: 15000 });
  const lotions = await names();
  ok('a kind of product: searched for by its words', asked.searches.includes('lotion') && asked.searches.includes('body cream'), asked.searches.join(', '));
  ok('a kind of product: best first, with the person\'s own product among them', lotions.join(' > ') === 'Fragrance-Free Daily Lotion > Daily Hand Cream > Wool Wax Hand Cream > Shea Body Cream > Daily Moisture Body Lotion', lotions.join(' > '));
  const listText = await text();
  ok('a kind of product: other kinds are kept out, and what cannot be ranked is counted', !/Sunscreen Lotion/.test(listText) && !/Night Lotion/.test(listText) && /1 had none/.test(listText));
  ok('a kind of product: a rule-book flag shows in the list', /Flag: EU/.test(await page.locator('.list-item').last().innerText()));
  await shot('list');
  asked.beauty.length = 0;
  await page.locator('.list-item').first().click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('opening a product from the list does not ask the database again', asked.beauty.length === 0 && /Fragrance-Free Daily Lotion/.test(await text()) && /\b100\b/.test(await text()));
  await page.goBack();
  await page.locator('.list-item').first().waitFor({ timeout: 8000 });

  await page.evaluate(() => { const k = 'family-food-scanner.beauty.v1'; const s = JSON.parse(localStorage.getItem(k)); s.settings = { ...s.settings, allergies: ['lanolin'] }; localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload();
  await page.locator('.list-item').first().waitFor({ timeout: 15000 });
  const kept = await page.locator('.card.flush').first().locator('.product-name').allInnerTexts();
  ok('with a known allergy: products that list it are left out, counted and still there to look through', !kept.includes('Wool Wax Hand Cream') && /1 left out for your allergies/.test(await text()) && (await page.locator('.left-out .list-item').count()) === 1);

  await lookUp('0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /See better options/ }).click();
  await page.getByRole('heading', { name: 'Better options' }).waitFor({ timeout: 8000 });
  await page.locator('.list-item').first().waitFor({ timeout: 15000 });
  const better = await text();
  ok('better options: the same kind of product, best first, saying where this one stands', /Body lotions and creams/.test(better) && /number 4 of 4/.test(better) && (await names())[0] === 'Fragrance-Free Daily Lotion', (better.match(/number \d+ of \d+/) || [''])[0]);
  await shot('better');

  await page.goto(BASE);
  await page.getByLabel('Beauty product to search for').fill('sunscreen');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.locator('.list-item').first().waitFor({ timeout: 15000 });
  ok('searching for words lists what was found, of any kind, best first', asked.searches.includes('sunscreen') && /Results for "sunscreen"/.test(await text()) && (await names()).includes('Sunscreen Lotion SPF 30'));
  await page.evaluate(() => { const k = 'family-food-scanner.beauty.v1'; const s = JSON.parse(localStorage.getItem(k)); s.settings = { ...s.settings, allergies: [] }; localStorage.setItem(k, JSON.stringify(s)); });

  // ---- Settings: the personal warnings ----
  const banners = () => page.locator('.banner').allInnerTexts();
  await page.goto(BASE + '#/beauty/0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  ok('with nothing switched on a product page has no personal banners', (await banners()).length === 0);
  await page.goto(BASE + '#/settings');
  await page.getByRole('heading', { name: 'Beauty', level: 2 }).waitFor({ timeout: 8000 });
  ok('Settings has the beauty part under the food settings, which are all still there', /Allergies[\s\S]*Optional score penalties[\s\S]*Add-ons[\s\S]*Beauty[\s\S]*Known contact allergies/.test(await text()));
  ok('baby warnings are off until switched on', !(await page.getByRole('checkbox', { name: 'Baby warnings', exact: true }).isChecked()));
  await shot('settings');
  await page.getByRole('checkbox', { name: 'Fragrance sensitivity', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Lanolin', exact: true }).check();
  await page.goto(BASE + '#/beauty/0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const mine = (await banners()).join(' | ');
  ok('fragrance sensitivity: an amber banner, and the label\'s silence is said', /CONTAINS FRAGRANCE/.test(mine) && /does not say which substances/.test(mine) && (await page.locator('.banner.warn').count()) === 1);
  ok('a known allergy that is not listed gets a quiet "none listed" line', /No lanolin listed\. Always check the label\./.test(mine));
  ok('the banners do not change the score', /\b44\b/.test(await text()));
  await shot('banners');
  await page.goto(BASE + '#' + ownNew);
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  ok('a known allergy that is listed gets a red banner', (await page.locator('.banner.danger').innerText()).replace(/\s+/g, ' ').includes('CONTAINS LANOLIN') && /Listed: lanolin/.test((await banners()).join(' ')));
  await page.goto(BASE + '#/settings');
  await page.getByRole('checkbox', { name: 'Baby warnings', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Pregnancy', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Sensitive or eczema-prone skin', exact: true }).check();
  await page.reload();
  await page.getByRole('heading', { name: 'Beauty', level: 2 }).waitFor({ timeout: 8000 });
  ok('the settings are kept on the phone', (await page.getByRole('checkbox', { name: 'Baby warnings', exact: true }).isChecked()) && (await page.getByRole('checkbox', { name: 'Lanolin', exact: true }).isChecked()) && (await page.getByRole('checkbox', { name: 'Fragrance sensitivity', exact: true }).isChecked()));
  await page.goto(BASE + '#/beauty/0000000000017');
  await page.getByText('Safety score').waitFor({ timeout: 15000 });
  const all = (await banners()).join(' | ');
  ok('baby and sensitive-skin warnings show once switched on', /FOR A CHILD UNDER 3/.test(all) && /fragrance left on the skin/.test(all) && /FOR SENSITIVE SKIN/.test(all) && !/IN PREGNANCY/.test(all));
  // Back to nothing switched on, for the steps that follow.
  await page.evaluate(() => { const k = 'family-food-scanner.beauty.v1'; const s = JSON.parse(localStorage.getItem(k)); s.settings = { fragrance: false, sensitive: false, baby: false, pregnancy: false, allergies: [] }; localStorage.setItem(k, JSON.stringify(s)); });

  // ---- Taking the person's own version away again ----
  await page.goto(BASE + '#/beauty-label/0000000000055');
  await page.getByRole('heading', { name: 'Edit label' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: /Remove my version/ }).click();
  await page.getByRole('heading', { name: 'Not in the database' }).waitFor({ timeout: 15000 });
  ok('removing the person\'s version goes back to what the database has', page.url().endsWith('#/beauty/0000000000055'));

  // ---- History ----
  // A product is noted a moment after its page is drawn; the check waits for that, as a person would not leave that fast.
  const noted = (code) => page.waitForFunction((c) => (JSON.parse(localStorage.getItem('family-food-scanner.beauty.v1')).history || [])[0]?.code === c, code, { timeout: 15000 });
  await page.goto(BASE + '#/beauty/0000000000024');
  await noted('0000000000024');
  await page.goto(BASE + '#/beauty/0000000000017');
  await noted('0000000000017');
  await page.getByRole('link', { name: 'History' }).click();
  await page.locator('.list-item').first().waitFor({ timeout: 8000 });
  const seen = await page.locator('.list-item').allInnerTexts();
  ok('History lists the beauty products looked at, newest first, each with its safety score', /Daily Moisture Body Lotion/.test(seen[0]) && /\b44\b/.test(seen[0]) && /Poor/.test(seen[0]) && /Beauty/.test(seen[0]) && /Everyday Moisture Shampoo/.test(seen[1]), seen.slice(0, 2).map((s) => s.replace(/\s+/g, ' ')).join(' // '));
  await shot('history');
  await page.locator('.list-item').first().click();
  await page.getByText('Safety score').waitFor({ timeout: 8000 });
  ok('a beauty product in History opens on its beauty page', page.url().endsWith('#/beauty/0000000000017'));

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
  await page.getByRole('link', { name: 'History' }).click();
  await page.getByRole('heading', { name: 'History', level: 1 }).waitFor();
  ok('off again: History shows no beauty products', !/Beauty/.test(await page.locator('.screen').innerText()) && (await page.locator('.list-item', { hasText: 'Daily Moisture Body Lotion' }).count()) === 0);

  // ---- On and off from inside the app, as from the Home Screen icon ----
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.locator('details.more-settings summary').click();
  await trySwitch().check();
  await page.getByRole('heading', { name: 'Beauty', level: 2 }).waitFor({ timeout: 8000 });
  await page.getByRole('link', { name: 'Search' }).click();
  await page.locator('.b-switch').waitFor({ timeout: 8000 });
  ok('the switch under More turns the section on: the home screen switch appears, on Food', (await pressed()) === 'Food' && (await page.locator('.cat-tile').count()) === 32);
  await page.locator('.b-switch button', { hasText: 'Beauty' }).click();
  await page.locator('.b-tile').first().waitFor({ timeout: 8000 });
  await page.getByRole('link', { name: 'History' }).click();
  await page.locator('.list-item').first().waitFor({ timeout: 8000 });
  ok('what was saved before is still there', (await page.locator('.list-item', { hasText: 'Daily Moisture Body Lotion' }).count()) === 1);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.locator('details.more-settings summary').click();
  await trySwitch().uncheck();
  await page.getByRole('link', { name: 'Search' }).click();
  await page.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  ok('and off again: no switch, and the food home is back', (await page.locator('.b-switch').count()) === 0 && (await page.locator('.cat-tile').count()) === 32);
  ok('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close();
})();
