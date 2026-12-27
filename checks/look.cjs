// The look: the floating frosted bottom bar on every screen, and the food product page that leads
// with a large score in a soft light of its own color, the name and a small square photo after it.
const { chromium, devices } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const f = (n) => path.join(__dirname, n);
fs.mkdirSync(f('shots'), { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: { peanut: true }, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'light', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const open = async (code) => { await page.goto(BASE + `#/product/${code}`); await page.reload(); await page.locator('details.part').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600); };
  const box = (sel) => page.locator(sel).first().boundingBox();
  const style = (sel, prop, pseudo = null) => page.evaluate(([s, p, ps]) => getComputedStyle(document.querySelector(s), ps)[p], [sel, prop, pseudo]);
  const vh = page.viewportSize().height;

  // Plain rolled oats: an excellent score and a photo.
  await open('0030000010204');
  const ring = await box('.score-card .score-ring svg');
  const head = await box('.product-page .product-head');
  ok('the score leads the page, above the name', ring && head && ring.y + ring.height <= head.y, ring && head && `ring ends ${Math.round(ring.y + ring.height)}, name starts ${Math.round(head.y)}`);
  ok('the ring is large and its number is sized to match', ring && Math.round(ring.width) === 152 && parseFloat(await style('.score-card .score-ring .value', 'fontSize')) >= 44, ring && `${Math.round(ring.width)} px, number ${await style('.score-card .score-ring .value', 'fontSize')}`);
  ok('the band is a solid tag in the band color', (await style('.score-card .band-label', 'backgroundColor')) === 'rgb(30, 158, 83)' && (await page.locator('.score-card .band-label').innerText()) === 'Excellent', await style('.score-card .band-label', 'backgroundColor'));
  ok('the light behind the score takes the score color', (await page.locator('.screen.glow-excellent').count()) === 1 && /30, 158, 83/.test(await style('.score-card', 'backgroundImage', '::before')), await style('.score-card', 'backgroundImage', '::before'));
  const thumb = await box('.product-head img.thumb');
  ok('the photo is one small square, cut the same way for every product', thumb && Math.round(thumb.width) === 60 && Math.round(thumb.height) === 60 && (await style('.product-head img.thumb', 'objectFit')) === 'cover', thumb && `${Math.round(thumb.width)} x ${Math.round(thumb.height)}`);
  const hb = await page.getByRole('button', { name: /See healthier options/ }).boundingBox();
  ok('"See healthier options" is still on the first screen', hb && hb.y + hb.height < vh - 60, hb && `ends ${Math.round(hb.y + hb.height)} of ${vh}`);
  ok('Back and the pencil are in the top corners', (await box('.topbar .back')).x < 40 && (await box('.topbar .edit-corner')).x > 300 && (await page.getByRole('button', { name: 'Edit label', exact: true }).count()) === 1);
  ok('the quiet allergy line stays above the score', /No peanut listed/.test(await page.locator('.banner.quiet').innerText()) && (await box('.banner.quiet')).y < ring.y);
  ok('nothing runs off the side of the screen', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await page.screenshot({ path: f('shots/look-product.png') });

  // The bottom bar floats, and the photo viewer still covers it.
  const bar = await box('nav.nav');
  ok('the bottom bar floats clear of the edges, with its four tabs', bar && bar.x >= 10 && bar.y + bar.height <= vh - 10 && (await page.locator('nav.nav a').count()) === 4, bar && `x ${Math.round(bar.x)}, ends ${Math.round(bar.y + bar.height)} of ${vh}`);
  ok('it is frosted and rounded', /blur/.test(await style('nav.nav', 'backdropFilter')) && parseFloat(await style('nav.nav', 'borderTopLeftRadius')) >= 20, await style('nav.nav', 'backdropFilter'));
  await page.getByRole('button', { name: 'Enlarge the product photo' }).click();
  await page.locator('.photo-viewer img').first().waitFor({ timeout: 10000 });
  ok('the enlarged photo covers the bottom bar', await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.photo-viewer')), [bar.x + bar.width / 2, bar.y + bar.height / 2]));
  await page.locator('.photo-viewer button').first().click();
  ok('closing it returns to the product', (await page.locator('.photo-viewer').count()) === 0 && (await page.locator('.score-card').count()) === 1);
  await page.getByRole('button', { name: /Health score 99 out of 100/ }).click();
  await page.waitForTimeout(900);
  ok('tapping the score still goes to the reasons', (await box('#why-health')).y < 200, `reasons at ${Math.round((await box('#why-health')).y)}`);

  // A product with the allergen: the warning is solid, first, and never tinted by the light.
  await open('0099482482220');
  const danger = await box('.banner.danger');
  ok('an allergy warning is solid red and comes before the score', (await style('.banner.danger', 'backgroundColor')) === 'rgb(217, 38, 38)' && danger.y < (await box('.score-card .score-ring svg')).y && /CONTAINS PEANUT/.test(await page.locator('.banner.danger').innerText()), await style('.banner.danger', 'backgroundColor'));
  await page.screenshot({ path: f('shots/look-warning.png') });

  // A poor score lights the page orange; a bad one gets no light, so red stays the color of warnings.
  await open('04904500');
  ok('a poor score has an orange light and a dark-on-orange tag', (await page.locator('.screen.glow-poor').count()) === 1 && /240, 138, 36/.test(await style('.score-card', 'backgroundImage', '::before')) && (await style('.score-card .band-label', 'color')) === 'rgb(27, 19, 0)');
  await page.evaluate(() => { const s = document.querySelector('.screen'); s.className = s.className.replace('glow-poor', 'glow-bad'); });
  ok('a bad score gets no light at all', !/224, 49, 49|217, 38, 38/.test(await style('.score-card', 'backgroundImage', '::before')), await style('.score-card', 'backgroundImage', '::before'));

  // A protein shake keeps its two ratings side by side.
  await open('0643843805977');
  const rings = await page.locator('.score-card .score-pair .score-ring svg').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  ok('a protein product shows both ratings, the same size', rings.length === 2 && rings[0] === 112 && rings[1] === 112, rings.join(' and '));

  // The other screens only gain the bar.
  await page.goto(BASE + '#/search'); await page.locator('.cat-tile').first().waitFor();
  ok('the home screen keeps its switch, scan button and categories under the floating bar', (await page.getByRole('button', { name: 'Scan a barcode' }).count()) === 1 && (await page.locator('.cat-tile').count()) > 20 && (await page.locator('nav.nav a[aria-current="page"]').innerText()).trim() === 'Search');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
  const last = await page.locator('.cat-tile').last().boundingBox();
  const barNow = await box('nav.nav');
  ok('scrolled to the end, the last category clears the bar', last.y + last.height <= barNow.y, `ends ${Math.round(last.y + last.height)}, bar starts ${Math.round(barNow.y)}`);

  ok('no errors on any of these pages', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
