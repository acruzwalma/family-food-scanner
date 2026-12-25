// The app opens on the category search screen and does not touch the camera until Scan is chosen.
const { chromium, devices } = require('playwright');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ok = (name, pass, extra = '') => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['camera'] });
  await context.addInitScript(() => {
    try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) { return; }
    window.__cameraAsks = 0;
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) { const real = md.getUserMedia.bind(md); md.getUserMedia = (...a) => { window.__cameraAsks++; return real(...a); }; }
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const asks = () => page.evaluate(() => window.__cameraAsks);
  const tab = () => page.locator('nav a[aria-current="page"]').innerText();

  await page.goto(BASE);
  await page.locator('.cat-tile').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  ok('opens on the category screen', (await page.locator('.cat-tile').count()) === 32 && (await page.getByRole('heading', { name: 'Search', level: 1 }).count()) === 1);
  ok('Search is the highlighted tab', (await tab()).trim() === 'Search');
  ok('the camera is not asked for at launch', (await asks()) === 0, `${await asks()} requests`);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'home.png') });
  await page.locator('.cat-tile', { hasText: /^Yogurt$/ }).click();
  await page.locator('.list-item').first().waitFor({ timeout: 40000 });
  await page.getByRole('link', { name: 'History' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.waitForTimeout(500);
  ok('browsing, history and settings never ask for the camera', (await asks()) === 0);
  await page.getByRole('link', { name: 'Scan' }).click();
  await page.getByRole('heading', { name: 'Scan a barcode' }).waitFor();
  await page.waitForTimeout(1500);
  ok('choosing Scan starts the camera', (await asks()) >= 1 && (await tab()).trim() === 'Scan', `${await asks()} request(s)`);
  // Old links and odd addresses still land somewhere sensible.
  const onSearch = () => page.getByRole('heading', { name: 'Search', level: 1 }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  await page.goto(BASE + '#/');
  ok('the bare address is the search screen, still showing the list just browsed', (await onSearch()) && (await page.getByRole('heading', { name: 'Yogurt' }).count()) === 1);
  await page.getByRole('button', { name: /All categories/ }).click();
  await page.locator('.cat-tile').first().waitFor({ timeout: 5000 }).catch(() => {});
  ok('"All categories" brings the tiles back', (await page.locator('.cat-tile').count()) === 32);
  await page.goto(BASE + '#/nonsense');
  ok('an unknown address falls back to the search screen', await onSearch());
  await page.goto(BASE + '#/scan');
  ok('the scanner still has its own address', await page.getByRole('heading', { name: 'Scan a barcode' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  console.log('page errors:', errors.length ? errors : 'none');
  await context.close();

  // First run: setup ends on the category screen, not the camera.
  const fresh = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['camera'] });
  await fresh.addInitScript(() => { window.__cameraAsks = 0; const md = navigator.mediaDevices; if (md && md.getUserMedia) { const real = md.getUserMedia.bind(md); md.getUserMedia = (...a) => { window.__cameraAsks++; return real(...a); }; } });
  const p2 = await fresh.newPage();
  await p2.goto(BASE);
  for (let i = 0; i < 4; i++) await p2.getByRole('button', { name: /^(Next|Get started)$/ }).click();
  const lastStep = await p2.locator('.screen').innerText();
  await p2.getByRole('button', { name: 'Get started' }).click();
  await p2.locator('.cat-tile').first().waitFor({ timeout: 8000 });
  await p2.waitForTimeout(800);
  ok('setup finishes on the category screen without asking for the camera', (await p2.evaluate(() => window.__cameraAsks)) === 0, lastStep.replace(/\n+/g, ' ').slice(0, 150));
  await browser.close();
})().catch((e) => { console.error('CRASH', e.message.slice(0, 500)); process.exit(1); });
