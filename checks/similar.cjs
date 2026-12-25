// "See healthier options" on a product: it opens a list of that kind of product, never a dead end.
const { chromium, devices } = require('playwright');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const list = async () => { await page.locator('.list-item').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600); };
  const heading = () => page.locator('.screen h2').first().innerText();
  const count = () => page.locator('.list-item').count();
  const open = async (code) => { await page.goto(`${BASE}#/product/${code}`); await page.getByRole('button', { name: /See healthier options/ }).waitFor({ timeout: 40000 }); };
  const options = () => page.getByRole('button', { name: /See healthier options/ }).click();

  // Two cereals: one whose narrowest database category is "breakfast cereals", one where it is "extruded cereals".
  for (const [what, code] of [['Cheerios', '0016000275287'], ['a cereal filed under "extruded cereals"', process.env.EXTRUDED]]) {
    await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
    await open(code);
    const name = await page.locator('.product-name').first().innerText();
    await options();
    await list();
    ok(`${what}: opens the Breakfast cereals list`, await heading() === 'Breakfast cereals' && await count() >= 20, `"${name}" -> "${await heading()}", ${await count()} products`);
    ok(`${what}: the search box stays empty`, await page.getByRole('searchbox').inputValue() === '');
  }
  await page.screenshot({ path: path.join(__dirname, 'shots', 'similar-cereal.png') });

  // Into a product and back: the same list.
  await page.locator('.list-item').first().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  await page.goBack();
  await list();
  ok('back from a product returns to that list', await heading() === 'Breakfast cereals');

  // Choosing another list afterwards: coming back from a product returns to the new list, not the cereals.
  await page.getByRole('button', { name: 'All categories' }).click();
  await page.waitForTimeout(300);
  ok('All categories goes back to the categories', await page.locator('.cat-tile').count() > 20 && await count() === 0);
  await page.locator('.cat-tile', { hasText: /^Pizza$/ }).click();
  await list();
  await page.locator('.list-item').first().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  await page.goBack();
  await list();
  ok('a list chosen afterwards is the one returned to', await heading() === 'Pizza', await heading());

  // A product with none of the app's categories: the database's own category for it.
  await open(process.env.RICE);
  await options();
  await list();
  const riceHead = await heading();
  ok('rice: opens a list of rice, named after its database category', /rice/i.test(riceHead) && !/"/.test(riceHead) && await count() >= 8, `"${riceHead}", ${await count()} products`);
  await page.getByRole('button', { name: 'About this list' }).click(); 
  ok('rice: the "?" under the heading says where the list comes from', /most-scanned US products in this category/.test(await page.locator('.screen').innerText()));
  await page.screenshot({ path: path.join(__dirname, 'shots', 'similar-rice.png') });
  await page.locator('nav.nav a', { hasText: 'Search' }).click();
  await page.waitForTimeout(300);
  ok('the Search tab still goes back to the categories from there', await page.locator('.cat-tile').count() > 20 && await count() === 0);

  await open(process.env.HUMMUS);
  await options();
  await list();
  ok('hummus: opens a list of hummus', /hummus/i.test(await heading()) && await count() >= 8, `"${await heading()}", ${await count()} products`);

  // A granola-type bar filed only under the wide "bars" group goes to the snack bars.
  await open(process.env.BAR);
  await options();
  await list();
  ok('an energy bar opens the snack bars list', await heading() === 'Granola and snack bars', await heading());

  // A category name the database does not know: the product's name is searched, so there is still a list.
  await open(process.env.OATS);
  await options();
  await list();
  ok('an unknown category falls back to a search by name', /^"/.test(await heading()) && await count() >= 1, `${await heading()}, ${await count()} products`);

  // Only wide groupings (a sports drink filed under "beverages"): searched by name.
  await open(process.env.SPORTS);
  await options();
  await page.waitForFunction(() => document.querySelector('.list-item') || /No products found/.test(document.body.innerText), null, { timeout: 40000 });
  ok('a product with only wide groupings is searched by name', /^"/.test(await heading()), `${await heading()}, ${await count()} products`);

  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
