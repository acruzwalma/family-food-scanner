// Tree nut allergy: the setting, the warning on a product, and the category lists.
const { chromium, devices } = require('playwright');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  // Settings as an existing user has them saved: no tree nut entry at all.
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: { gluten: 'off', peanut: 'off' }, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const list = async () => { await page.locator('.list-item').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(800); };
  const product = async (code) => { await page.goto(`${BASE}#/product/${code}`); await page.locator('.product-name').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(500); };
  const banners = () => page.locator('.banner').allInnerTexts();

  // Before it is switched on: nothing about tree nuts on an almond product.
  await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
  await product(process.env.ALMOND);
  ok('off by default for someone who already uses the app: no tree nut banner', !(await banners()).some((b) => /tree nut/i.test(b)));

  // Settings: the new allergen, with what it covers.
  await page.goto(`${BASE}#/settings`);
  const group = page.getByRole('radiogroup', { name: 'Tree nuts' }).or(page.getByRole('group', { name: 'Tree nuts' }));
  await page.getByText('Tree nuts', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'What counts as tree nuts' }).click();
  const settingsText = await page.locator('.screen').innerText();
  await page.getByRole('button', { name: 'What counts as tree nuts' }).click();
  ok('Settings lists Tree nuts under Allergies, after Gluten and Peanut', /Gluten[\s\S]*Peanut[\s\S]*Tree nuts/.test(settingsText));
  ok('it says which nuts are covered and that coconut is not', /Almond, Brazil nut, cashew, hazelnut, macadamia, pecan, pine nut, pistachio and walnut\. Coconut is not counted\./.test(settingsText));
  await (await group.count() ? group.first() : page.locator('.screen')).getByText('Strict', { exact: true }).last().click();
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('family-food-scanner.v1')).settings.allergies);
  ok('choosing Strict saves it, and leaves gluten and peanut as they were', saved.treeNut === 'strict' && saved.gluten === 'off' && saved.peanut === 'off', JSON.stringify(saved));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'treenut-settings.png') });

  // Products.
  await product(process.env.ALMOND);
  let b = await banners();
  ok('an almond product: CONTAINS TREE NUTS, naming the ingredient', b.some((x) => /CONTAINS TREE NUTS/.test(x) && /Listed: .*almond/i.test(x)), b.join(' / ').replace(/\s+/g, ' '));
  ok('the almond is marked in the ingredient list', await page.locator('.ingredients mark.m-allergen').count() > 0, (await page.locator('.ingredients mark.m-allergen').allInnerTexts()).slice(0, 3).join(', '));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'treenut-product.png') });
  await product(process.env.PEANUT);
  b = await banners();
  ok('a plain peanut butter: no tree nut warning that it contains them', !b.some((x) => /CONTAINS TREE NUTS/.test(x)), b.join(' / ').replace(/\s+/g, ' '));
  await product(process.env.COCONUT);
  b = await banners();
  ok('a coconut product is not flagged as containing tree nuts', !b.some((x) => /CONTAINS TREE NUTS/.test(x)), b.join(' / ').replace(/\s+/g, ' '));
  await product(process.env.MAY);
  b = await banners();
  ok('"may contain tree nuts" is a warning in strict mode', b.some((x) => /May contain tree nuts/i.test(x)), b.join(' / ').replace(/\s+/g, ' '));

  // Category lists: nut products left out, and the list still has plenty to rank.
  await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
  await page.locator('.cat-tile', { hasText: /^Granola and snack bars$/ }).click();
  await list();
  await page.waitForFunction(() => !/Looking further down the list/.test(document.body.innerText), null, { timeout: 40000 });
  await page.waitForTimeout(800);
  const note = await page.locator('.allergy-note').innerText();
  ok('snack bars: it says how many were left out for tree nuts, and promises nothing', /\d+ left out for tree nuts\./.test(note) && /not a promise/.test(note), note.replace(/\s+/g, ' ').slice(0, 90));
  const names = await page.locator('.card.flush').first().locator('.list-item').allInnerTexts();
  const nutty = names.filter((n) => /almond|cashew|pecan|walnut|hazelnut|pistachio|macadamia/i.test(n.split('\n')[1] || n));
  ok('snack bars: nothing ranked names a tree nut', nutty.length === 0 && names.length >= 20, `${names.length} ranked; ${nutty.slice(0, 3).join(' | ').replace(/\s+/g, ' ')}`);
  ok('snack bars: no ranked product carries an allergen chip', await page.locator('.card.flush').first().locator('.chip.danger, .chip.warn').count() === 0);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'treenut-list.png') });

  await page.getByRole('button', { name: 'All categories' }).click();
  await page.locator('.cat-tile', { hasText: /^Nuts$/ }).click();
  await page.waitForFunction(() => document.querySelector('.list-item') || /Every product here/.test(document.body.innerText), null, { timeout: 40000 });
  await page.waitForFunction(() => !/Looking further down the list/.test(document.body.innerText), null, { timeout: 40000 });
  await page.waitForTimeout(800);
  const nutsText = await page.locator('.screen').innerText();
  const out = Number((nutsText.match(/Left out for your allergies \((\d+)\)/) || [])[1] || 0);
  ok('the Nuts category: most of it is left out and listed underneath', out >= 40, `${out} left out; ${(nutsText.match(/The \d+ most-scanned[^\n]*/) || [''])[0].slice(0, 150)}`);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'treenut-nuts.png') });

  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
