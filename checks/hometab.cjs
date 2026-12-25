// Getting back to the categories: the bigger button, and the Search tab tapped while on Search.
const { chromium, devices } = require('playwright');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const tiles = () => page.locator('.cat-tile').count();
  const tab = () => page.locator('nav.nav a', { hasText: 'Search' });
  const list = async () => { await page.locator('.list-item').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(500); };

  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor();
  const total = await tiles();
  await page.locator('.cat-tile', { hasText: /^Pizza$/ }).click();
  await list();
  const btn = page.getByRole('button', { name: 'All categories' });
  const box = await btn.boundingBox();
  ok('the way back to the categories is a full-size button', box.height >= 44 && box.width >= 140, `${Math.round(box.width)} x ${Math.round(box.height)} px`);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'back-home.png') });
  await btn.click();
  await page.waitForTimeout(300);
  ok('it goes back to the categories', await tiles() === total && await page.locator('.list-item').count() === 0);

  // The Search tab, tapped while on a list.
  await page.locator('.cat-tile', { hasText: /^Soda$/ }).click();
  await list();
  await page.evaluate(() => window.scrollTo(0, 900));
  await tab().click();
  await page.waitForTimeout(300);
  ok('tapping the Search tab on a list goes back to the categories, at the top', await tiles() === total && await page.locator('.list-item').count() === 0 && await page.evaluate(() => scrollY) === 0);

  // After a typed search, and after opening a product and coming back.
  await page.getByRole('searchbox').fill('granola');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await list();
  await page.locator('.list-item').first().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  await tab().click();
  await list();
  ok('from a product, the Search tab returns to the list that was open', await page.getByRole('heading', { name: '"granola"' }).isVisible());
  await tab().click();
  await page.waitForTimeout(300);
  ok('a second tap then goes to the categories and empties the search box', await tiles() === total && await page.getByRole('searchbox').inputValue() === '');

  // Coming and going keeps it reset: nothing old reappears.
  await page.locator('nav.nav a', { hasText: 'History' }).click();
  await tab().click();
  await page.waitForTimeout(300);
  ok('leaving and returning still shows the categories', await tiles() === total && await page.locator('.list-item').count() === 0);

  // Reached through a link with a search in the address ("See healthier options").
  await page.goto(BASE + '#/search?q=peanut%20butters');
  await list();
  await tab().click();
  await page.waitForTimeout(400);
  ok('a search opened from a product is reset too, and the address is cleaned', await tiles() === total && /#\/search$/.test(page.url()), page.url());
  console.log(`\n${pass} passed, ${fail} failed`); console.log('page errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('CRASH', e.message.slice(0, 600)); process.exit(1); });
