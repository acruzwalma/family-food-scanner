// The row of stores along the top of a category, and the database's label photos on a product page.
const { chromium, devices } = require('playwright');
const path = require('node:path');
const f = (n) => path.join(__dirname, n);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const asked = []; page.on('request', (r) => { if (r.url().includes('search.openfoodfacts.org')) asked.push(new URL(r.url()).searchParams.get('q')); });
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const row = page.locator('.store-row');
  const chip = (name) => row.getByRole('button', { name, exact: true });
  const listed = async () => { await page.locator('.list-item, .card:has-text("No products found")').first().waitFor({ timeout: 45000 }); return page.locator('.list-item').count(); };
  const names = () => page.locator('.list-item .product-name').allInnerTexts();
  // A new list has arrived once the names on screen are no longer the old ones.
  const replaced = (old) => page.waitForFunction((was) => { const now = [...document.querySelectorAll('.list-item .product-name')].map((n) => n.innerText).join('|'); return now && now !== was; }, old.join('|'), { timeout: 45000 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  // The stores sit under a category's heading, and nowhere else.
  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor({ timeout: 15000 });
  ok('no store row on the home screen', (await row.count()) === 0);
  await page.locator('.cat-tile', { hasText: /^Breakfast cereals$/ }).click();
  const all = await listed();
  const allNames = await names();
  const chips = (await row.getByRole('button').allInnerTexts()).map((t) => t.trim());
  ok('a category shows the stores, "All stores" first', chips.join(' | ') === "All stores | Trader Joe's | Walmart | Target | Whole Foods | Costco | Kroger", chips.join(' | '));
  ok('"All stores" is the one switched on', (await chip('All stores').getAttribute('aria-pressed')) === 'true' && (await chip('Walmart').getAttribute('aria-pressed')) === 'false');
  ok('the category itself is asked for as before', /^categories:"en:breakfast-cereals" popularity_tags:\(/.test(asked[0] || ''), asked[0]);
  ok('the row slides sideways without widening the screen', await fits());
  await page.waitForTimeout(2500);

  // One store.
  await chip('Walmart').click();
  await replaced(allNames);
  ok('the store tapped is the one switched on', (await chip('Walmart').getAttribute('aria-pressed')) === 'true' && (await chip('All stores').getAttribute('aria-pressed')) === 'false');
  const walmart = await listed();
  const walmartNames = await names();
  ok('Walmart asks the database for its own brand or anything sold there', asked.at(-1) === 'categories:"en:breakfast-cereals" countries:"en:united-states" (brands:("xx:great-value") OR stores:("walmart"))', asked.at(-1));
  ok('the Walmart list is a different, shorter list', walmart > 0 && walmart <= all && walmartNames.join('|') !== allNames.join('|'), `${walmart} of ${all}`);
  ok('the heading is still the category', (await page.getByRole('heading', { name: 'Breakfast cereals' }).count()) === 1);
  await page.locator('.list-count button').click();
  const about = await page.locator('.list-count').innerText();
  ok('the "?" says what a store list is', /lists for Walmart: its own brand, and others recorded as sold there/.test(about) && /does not know everything a store sells/.test(about), about.replace(/\s+/g, ' ').slice(0, 220));
  await page.locator('.list-count button').click();
  ok('nothing runs off the side of the screen', await fits());
  await page.screenshot({ path: f('shots/stores-walmart.png') });

  // Into a product and back: the store list is still there.
  await page.locator('.list-item').first().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  await page.goBack();
  await page.locator('.list-item').first().waitFor({ timeout: 20000 });
  ok('coming back from a product returns to the store list', (await chip('Walmart').getAttribute('aria-pressed')) === 'true' && (await names()).join('|') === walmartNames.join('|'));
  await page.waitForTimeout(2500);

  // Back to every store: the same list as at the start.
  await chip('All stores').click();
  await replaced(walmartNames);
  ok('"All stores" brings the category list back', (await names()).join('|') === allNames.join('|') && asked.at(-1).startsWith('categories:"en:breakfast-cereals" popularity_tags:(') && (await chip('All stores').getAttribute('aria-pressed')) === 'true');

  // A typed search has no store row.
  await page.locator('input[type="search"]').fill('granola');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await listed();
  ok('a typed search has no store row', (await row.count()) === 0);
  await page.waitForTimeout(2500);

  // Label photos. Trader Joe's rolled tortilla chips have both; Great Value peanut butter has the Nutrition Facts only.
  const open = async (code) => { await page.goto(BASE + `#/product/${code}`); await page.reload(); await page.locator('details.part').first().waitFor({ timeout: 40000 }); };
  const card = page.locator('.card', { hasText: 'Label photos' });
  await open(process.env.BOTH || '00614207');
  const captions = (await card.locator('button span').allInnerTexts()).join(' | ');
  ok('a product with both photos shows both', captions === 'Ingredients | Nutrition Facts', captions);
  ok('they come under the ingredient list', await page.evaluate(() => { const list = document.querySelector('.card.ingredients'); const photos = [...document.querySelectorAll('.card')].find((c) => /Label photos/.test(c.textContent)); return Boolean(list && photos && (list.compareDocumentPosition(photos) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  ok('and say where they are from', /From the food database\. Tap one to check it against the details above\.\s*$/.test((await card.locator('p').innerText()).trim()), (await card.locator('p').innerText()).trim());
  await card.scrollIntoViewIfNeeded();
  await card.locator('button').first().click();
  ok('tapping one opens it in the photo viewer', await page.locator('.photo-viewer img').first().waitFor({ timeout: 10000 }).then(() => true, () => false));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: f('shots/stores-label-photo.png') });
  await page.locator('.photo-viewer button').first().click();
  ok('and closing it returns to the product', (await page.locator('.photo-viewer').count()) === 0 && (await card.count()) === 1);
  ok('nothing runs off the side of the product page', await fits());
  await page.waitForTimeout(2500);
  await open(process.env.ONE || '0078742369990');
  const one = (await card.locator('button span').allInnerTexts()).join(' | ');
  const note = (await card.locator('p').innerText()).trim();
  ok('a product with one photo shows it and names the missing one', one === 'Nutrition Facts' && /It has no photo of the ingredient list\.$/.test(note), `${one} — ${note}`);
  ok('no errors in the page', errors.length === 0, errors.join(' ; '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
})();
