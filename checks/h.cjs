// The new scoring on the real screens.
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
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const open = async (code) => { await page.goto(BASE + `#/product/${code}`); await page.reload(); await page.locator('details.part').first().waitFor({ timeout: 30000 }); };
  const part = (title) => page.locator('details.part', { has: page.locator('summary', { hasText: title }) });
  const score = async () => Number((await page.locator('.screen').innerText()).match(/\n(\d{1,3})\n+Health score/)?.[1] ?? (await page.locator('.ring, .score-ring, .score').first().innerText()).match(/\d+/)?.[0]);

  // Red Baron pepperoni pizza (live entry) and Amy's Margherita.
  await open('0072180501356');
  const titles = await page.locator('details.part > summary').allInnerTexts();
  ok('the parts are Nutrition, Processing and Additives, in that order', titles.length >= 3 && /Nutrition/.test(titles[0]) && /Processing/.test(titles[1]) && /Additives/.test(titles[2]) && !titles.some((t) => /Simplicity/.test(t)), titles.map((t) => t.replace(/\s+/g, ' ')).join(' | '));
  ok('points are out of 45, 40 and 15', /\/ 45/.test(titles[0]) && /\/ 40/.test(titles[1]) && /\/ 15/.test(titles[2]));
  await part('Processing').locator('summary').click();
  const proc = await part('Processing').innerText();
  ok('processing is shown as a sum', /Starts as a (whole|processed) (food|drink)/.test(proc) && /Left\s+\d+ of 40/.test(proc), proc.replace(/\s+/g, ' ').slice(0, 200));
  ok('each part shows a verdict before it is opened', (await page.locator('details.part summary.ps .part-verdict').allInnerTexts()).every((t) => t.trim().length > 2), (await page.locator('details.part summary.ps .part-verdict').allInnerTexts()).join(' | '));
  ok('the rules are not spelled out on the product page', !/NOVA|How many there are|A whole food starts at|Amounts are per/.test(await page.locator('.card.flush').first().innerText()));
  await part('Nutrition').locator('summary').click();
  const nut = await part('Nutrition').innerText();
  ok('nutrition has its two sides with points', /TO LIMIT · per 100 g\s*\d+ \/ 30/i.test(nut.replace(/\n/g, ' ')) && /WHAT IT GIVES\s*\d+ \/ 15/i.test(nut.replace(/\n/g, ' ')), nut.replace(/\s+/g, ' ').slice(0, 260));
  ok('every nutrition row shows its points', /Protein for its calories/.test(nut) && (nut.match(/\d+ \/ \d+/g) || []).length >= 8);
  const why = await page.locator('.card.why').innerText();
  const sumOfParts = titles.reduce((t, x) => t + Number((x.match(/(\d+) \//) || [0, 0])[1]), 0);
  ok('the reasons come first, with the score in the heading', new RegExp('WHY IT SCORES ' + sumOfParts, 'i').test(why) && /industrial ingredient|High in|Low in|No /.test(why), why.replace(/\s+/g, ' ').slice(0, 200));
  ok('nothing runs off the side of the screen', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  await part('Processing').scrollIntoViewIfNeeded();
  await page.screenshot({ path: f('shots/h-processing.png'), fullPage: true });

  // A diet cola.
  await open('04904500');
  const colaText = await page.locator('.screen').innerText();
  await part('Nutrition').locator('summary').click();
  const cola = await part('Nutrition').innerText();
  ok('a diet cola earns no value points and says why', /nothing gained over water/.test(cola) && /WHAT IT GIVES\s*0 \/ 15/i.test(cola.replace(/\n/g, ' ')), cola.replace(/\s+/g, ' ').slice(0, 300));
  ok('it earns half the sugar points at most', /half the points at most/.test(cola) && /10 \/ 20/.test(cola));
  ok('the reasons say it once: sweetened without sugar', ((await page.locator('.card.why').innerText()).match(/Sweetened/g) || []).length === 1);
  await part('Nutrition').scrollIntoViewIfNeeded();
  await page.screenshot({ path: f('shots/h-diet-cola.png') });

  // Oats (whole food) from the live database: Quaker Old Fashioned.
  await open('0030000010204');
  await part('Processing').locator('summary').click();
  const oats = await part('Processing').innerText();
  ok('plain oats start as a whole food and keep every point', /Whole food/.test(oats) && /Starts as a whole food/.test(oats) && /Left\s+40 of 40/.test(oats), oats.replace(/\s+/g, ' ').slice(0, 160));
  await page.getByRole('button', { name: 'How is this scored?' }).click(); await page.getByRole('button', { name: 'The full explanation' }).click();
  ok('"How is this scored?" opens the explanation page', await page.getByRole('heading', { name: 'Health score (0 to 100)' }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false), page.url());

  // A protein shake: the protein rating gets its own reasons.
  await open('0643843805977');
  const whys = await page.locator('.card.why').allInnerTexts();
  const pw = whys.find((t) => /PROTEIN RATING/i.test(t)) || '';
  ok('the protein rating has its own "why" list', whys.length === 2 && /WHY ITS PROTEIN RATING IS \d+/i.test(pw), pw.replace(/\s+/g, ' ').slice(0, 230));
  ok('it gives the dose and the share of calories in plain words', /g of protein in a serving/.test(pw) && /% of its calories come from protein/.test(pw));
  const ringProtein = (await page.locator('.screen').innerText()).match(/(\d+)\s*\n\s*Protein rating/);
  ok('its number matches the rating shown', Boolean(ringProtein) && pw.toLowerCase().includes('rating is ' + ringProtein[1]), ringProtein ? ringProtein[1] : 'ring not found');

  // About page.
  await page.goto(BASE + '#/about');
  await page.getByRole('heading', { name: 'Health score (0 to 100)' }).waitFor();
  const about = await page.locator('.screen').innerText();
  ok('About explains the three parts and the new band line', /Nutrition\s*45/.test(about.replace(/\n/g, ' ')) && /Processing\s*40/.test(about.replace(/\n/g, ' ')) && /80\+ Excellent/.test(about) && !/Simplicity/.test(about));
  ok('About has the processing and value sections', /Nutrition: what the food gives \(15 points\)/.test(about) && /Industrial ingredient/.test(about) && /refined grain/.test(about));
  ok('About is honest about what is its own choice', /this app's own choice, not a published standard/.test(about));
  await page.getByRole('heading', { name: 'Processing' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: f('shots/h-about.png') });

  // Category list still ranks.
  await page.goto(BASE + '#/search');
  await page.getByRole('button', { name: /Pizza/ }).click();
  await page.locator('.rank, .row-rank, li').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500);
  const list = await page.locator('.screen').innerText();
  ok('the pizza list shows scores', /\b(Excellent|Good|Poor|Bad)\b/.test(list));
  console.log(`\n${pass} passed, ${fail} failed`); console.log('page errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('CRASH', e.message.slice(0, 700)); process.exit(1); });
