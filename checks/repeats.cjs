// Repeats of one product are shown once, and incomplete entries are tucked under the ranking.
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
  const open = async (label) => {
    await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
    await page.locator('.cat-tile', { hasText: new RegExp(`^${label}$`) }).click();
    await page.locator('.list-item').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(800);
  };
  const ranked = () => page.locator('.card.flush').first().locator('.list-item').evaluateAll((els) => els.map((el) => ({
    name: el.querySelector('.product-name').innerText.trim(), brand: el.querySelectorAll('.grow > span')[1].innerText.trim(),
    score: (el.querySelector('.chip.score, .score-chip') || el.querySelector('.row .chip')).innerText.trim(), more: (el.innerText.match(/\+(\d+) more of the same/) || [])[1] || '',
  })));

  for (const label of ['Breakfast cereals', 'Soda', 'Chips']) {
    await open(label);
    const rows = await ranked();
    const key = (r) => `${r.brand.toLowerCase()}|${r.name.toLowerCase()}|${r.score}`;
    const seen = new Map(); for (const r of rows) seen.set(key(r), (seen.get(key(r)) || 0) + 1);
    const repeats = [...seen].filter(([, n]) => n > 1);
    const folded = rows.filter((r) => r.more);
    ok(`${label}: no brand, name and score appears twice in the ranking`, repeats.length === 0, `${rows.length} ranked; ${repeats.map(([k, n]) => `${k} x${n}`).slice(0, 3).join('; ')}`);
    ok(`${label}: folded lines say how many more there are`, folded.length > 0, folded.slice(0, 4).map((r) => `${r.name} +${r.more}`).join(', '));
    await page.getByRole('button', { name: 'About this list' }).click(); 
    const line = await page.locator('.list-count .help-note').innerText();
    await page.getByRole('button', { name: 'About this list' }).click();
    const said = Number((line.match(/(\d+|One) repeats? of the same product/) || [])[1] === 'One' ? 1 : (line.match(/(\d+) repeats of the same product/) || [])[1] || 0);
    ok(`${label}: the line above the list counts the repeats`, said >= folded.reduce((n, r) => n + Number(r.more), 0) && said > 0, line.replace(/\s+/g, ' ').slice(-110));
    if (label === 'Soda') {
      const sprite = rows.filter((r) => /sprite/i.test(r.brand) && /lemon/i.test(r.name) && !/zero/i.test(r.name));
      ok('Sprite Lemon-Lime: its differently worded entries are one line per score', sprite.length >= 1 && new Set(sprite.map((r) => r.score)).size === sprite.length, sprite.map((r) => `${r.name} ${r.score} +${r.more || 0}`).join(' | '));
      const flavours = rows.filter((r) => /pepsi/i.test(r.brand));
      ok('Pepsi flavors stay separate lines', new Set(flavours.map((r) => r.name.toLowerCase())).size >= 3, flavours.map((r) => r.name).slice(0, 6).join(' | '));
    }
    if (label === 'Breakfast cereals') {
      const cheerios = rows.filter((r) => /^cheerios$/i.test(r.name));
      ok('Cheerios shows once per score, not three times in a row', cheerios.length >= 1 && new Set(cheerios.map((r) => r.score)).size === cheerios.length, cheerios.map((r) => `${r.name} ${r.score} +${r.more || 0}`).join(' | '));
      const grape = rows.filter((r) => /grape.?nuts/i.test(r.name));
      ok('Grape-Nuts shows once per score, under either spelling', grape.length >= 1 && new Set(grape.map((r) => r.score)).size === grape.length && grape.some((r) => r.more), grape.map((r) => `${r.name} ${r.score} +${r.more || 0}`).join(' | '));
      await page.locator('.list-item', { hasText: 'more of the same' }).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(__dirname, 'shots', 'repeats.png') });
    }
  }

  // The button is gone; what it hid is folded away under the ranking and opens on a tap.
  ok('"Complete data only" is gone', await page.getByRole('button', { name: 'Complete data only' }).count() === 0);
  const more = page.locator('details.tucked', { hasText: 'Incomplete or doubtful data' });
  ok('incomplete entries sit under the ranking, closed', await more.count() === 1 && !(await more.evaluate((d) => d.open)) && !(await more.locator('.list-item').first().isVisible()), (await more.locator('summary').innerText()));
  await more.locator('summary').scrollIntoViewIfNeeded();
  await more.locator('summary').click();
  await page.waitForTimeout(300);
  ok('a tap opens them', await more.locator('.list-item').first().isVisible());
  await page.screenshot({ path: path.join(__dirname, 'shots', 'repeats-more.png') });

  // A folded line opens the product as usual.
  await page.locator('.list-item', { hasText: 'more of the same' }).first().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  ok('a folded line opens its product', /#\/product\//.test(page.url()));

  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
