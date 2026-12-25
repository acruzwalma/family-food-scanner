// A lookup that stalls: the waiting screen offers a way on, gives up after its time limit, and can be retried.
const { chromium, devices } = require('playwright');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  // The database never answers: the request is held, neither fulfilled nor failed.
  let hold = true; const held = [];
  await page.route('**/api/v2/product/**', (route) => { if (hold) held.push(route); else route.continue(); });
  await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
  const began = Date.now();
  await page.goto(BASE + '#/product/0016000275287');
  await page.getByText('Checking the food database…').waitFor();
  ok('at first it only says it is checking', await page.getByRole('button', { name: 'Try again' }).count() === 0);
  await page.getByText(/taking longer than usual/).waitFor({ timeout: 9000 });
  const after = (Date.now() - began) / 1000;
  ok('after a few seconds it says so and offers three ways on', after < 8 && await page.getByRole('button', { name: 'Try again' }).count() === 1 && await page.getByRole('button', { name: /Add the label yourself/ }).count() === 1 && await page.getByRole('button', { name: 'Scan something else' }).count() === 1, `${after.toFixed(1)} s`);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'stall-waiting.png') });
  await page.getByText('Something went wrong').waitFor({ timeout: 20000 });
  const gaveUp = (Date.now() - began) / 1000;
  const text = (await page.locator('.screen').innerText()).replace(/\s+/g, ' ');
  ok('it gives up after its time limit instead of waiting for ever', gaveUp < 16 && /took too long to answer\./.test(text) && !/\.\./.test(text), `${gaveUp.toFixed(1)} s`);
  ok('the failed screen keeps the same ways on', await page.getByRole('button', { name: 'Try again' }).count() === 1 && await page.getByRole('button', { name: /Add the label yourself/ }).count() === 1);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'stall-failed.png') });
  // The connection comes back: Try again works without reloading the app.
  hold = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  ok('"Try again" finds the product once the connection is back', (await page.locator('.product-name').first().innerText()).length > 0 && /#\/product\/0016000275287/.test(page.url()));
  // From the waiting screen, the label route is one tap away.
  hold = true;
  await page.goto(BASE + '#/product/0003000001020');
  await page.getByRole('button', { name: /Add the label yourself/ }).click({ timeout: 12000 });
  await page.getByRole('heading', { name: /^(Edit|Add) label$/ }).waitFor();
  ok('"Add the label yourself" opens the label editor for that barcode', /#\/label\/0003000001020/.test(page.url()));
  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
