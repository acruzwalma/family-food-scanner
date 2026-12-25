// The simplified screens: help behind "?", the scan button, the product page order, the pinch-zoom photo, the compact editor and settings.
const { chromium, devices } = require('playwright'); const path = require('node:path');
let pass = 0, fail = 0; const ok = (name, good, note = '') => { console.log(`${good ? 'PASS' : 'FAIL'}  ${name}${note ? `  — ${note}` : ''}`); good ? pass++ : fail++; };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: { peanut: 'strict' }, penalties: {}, gut: { enabled: true, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage(); global.thePage = page; const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const words = () => page.evaluate(() => document.querySelector('.screen').innerText.split(/\s+/).length);
  const tall = () => page.evaluate(() => Math.round(document.querySelector('.screen').scrollHeight / innerHeight * 10) / 10);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('family-food-scanner.v1')));

  // Home
  await page.goto(BASE); await page.locator('.cat-tile').first().waitFor();
  const scan = page.getByRole('button', { name: 'Scan a barcode' }); const sb = await scan.boundingBox();
  ok('home: a large Scan button is the first thing on the screen', sb && sb.y < 120 && sb.width > 300 && sb.height >= 56, sb && `${Math.round(sb.width)}×${Math.round(sb.height)} at y ${Math.round(sb.y)}`);
  ok('home: the explanation is out of sight until asked for', !/most-scanned/.test(await page.locator('.screen').innerText()));
  await page.getByRole('button', { name: 'How search works' }).click();
  ok('home: "?" opens it', /most-scanned US products/.test(await page.locator('.help-note').innerText()));
  await page.locator('h2').first().click();
  ok('home: a tap anywhere else closes it', await page.locator('.help-note').count() === 0);
  await page.getByRole('button', { name: 'How search works' }).click(); await page.getByRole('button', { name: 'How search works' }).click();
  ok('home: so does a second tap on the "?"', await page.locator('.help-note').count() === 0);
  await scan.click(); await page.waitForTimeout(400);
  ok('home: the Scan button opens the scanner', /#\/scan/.test(page.url()));

  // List
  await page.goto(BASE); await page.locator('.cat-tile', { hasText: /^Breakfast cereals$/ }).click(); await page.locator('.list-item').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(800);
  ok('list: one short line above the ranking', /^\d+ ranked, best first$/.test((await page.locator('.list-count > span').innerText()).trim()), await page.locator('.list-count > span').innerText());
  ok('list: no Scan button here, the list comes first', await page.getByRole('button', { name: 'Scan a barcode' }).count() === 0);
  ok('list: the allergy note stays in full view', /left out for peanut/.test(await page.locator('.screen').innerText()));
  await page.getByRole('button', { name: 'About this list' }).click();
  ok('list: the detail is behind "?"', /most-scanned US products in this category/.test(await page.locator('.help-note').innerText()));

  // Product page
  await page.goto(BASE + '#/product/0016000275287'); await page.locator('details.part').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
  const hb = await page.getByRole('button', { name: /See healthier options/ }).boundingBox();
  const vh = page.viewportSize().height;
  ok('product: "See healthier options" is on the first screen, under the score', hb && hb.y + hb.height < vh - 60 && hb.y > (await page.locator('.score-tile, .score-pair').first().boundingBox()).y, hb && `y ${Math.round(hb.y)} of ${vh}`);
  ok('product: the allergy line and "Always check the label" are still in view', /No peanut listed/.test(await page.locator('.screen').innerText()) && /Always check the label\./.test(await page.locator('.source-line').innerText()));
  ok('product: the protein link and the entry date are off the page', !/This is a protein drink/.test(await page.locator('.screen').innerText()) && !/Entry last edited/.test(await page.locator('.screen').innerText()));
  await page.getByRole('button', { name: 'Where this information comes from' }).click();
  ok('product: source and date are behind "?"', /Open Food Facts/.test(await page.locator('.source-line .help-note').innerText()) && /Entry last edited/.test(await page.locator('.source-line .help-note').innerText()));
  await page.getByRole('button', { name: 'How is this scored?' }).click();
  ok('product: "How is this scored?" is a "?" with a link to the full explanation', /nutrition 45, processing 40, additives 15/.test(await page.locator('.how-scored-row .help-note').innerText()));
  const gut = page.locator('details.gut-fold');
  ok('product: gut comfort is one line, with its rating showing', await gut.count() === 1 && !(await gut.evaluate((d) => d.open)) && /Gut comfort\s*Low/.test((await gut.locator('summary').innerText()).replace(/\n/g, ' ')));
  await gut.locator('summary').click();
  ok('product: and opens to the detail', /No common triggers found/.test(await gut.innerText()));
  await page.getByRole('button', { name: 'The full explanation' }).click().catch(async () => { await page.getByRole('button', { name: 'How is this scored?' }).click(); await page.getByRole('button', { name: 'The full explanation' }).click(); });
  await page.getByRole('heading', { name: 'How the scores work' }).waitFor({ timeout: 8000 });
  ok('product: the link reaches "How the scores work"', true);

  // Editor
  await page.goto(BASE + '#/label/0016000275287'); await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  ok('editor: opens at about one screen, with few words', (await tall()) <= 1.4 && (await words()) < 120, `${await tall()} screens, ${await words()} words`);
  const saveBox = await page.getByRole('button', { name: 'Save', exact: true }).boundingBox();
  ok('editor: Save is in view without scrolling', saveBox && saveBox.y + saveBox.height <= vh);
  ok('editor: saved numbers are one line', /Per \d+ g: \d+ kcal/.test(await page.locator('.fold-line').innerText()), (await page.locator('.fold-line').innerText()).replace(/\n/g, ' '));
  await page.getByRole('button', { name: 'Edit the nutrition numbers' }).click();
  ok('editor: which opens to the ten boxes', await page.locator('input[type=number]').count() === 10);
  await page.getByRole('button', { name: 'Fold the numbers away' }).click();
  await page.getByRole('button', { name: 'How to add the ingredients' }).click();
  ok('editor: the instructions are behind "?"', /press and hold on the print/.test(await page.locator('.help-note').innerText()));
  // the protein choice lives here now, and is saved with Save
  await page.locator('.editor details.fold').first().locator('summary').click();
  const tick = page.getByRole('checkbox', { name: /protein drink, powder, bar or snack/ });
  ok('editor: the protein choice is on the line under the name', await tick.count() === 1 && !(await tick.isChecked()));
  await tick.check();
  ok('editor: nothing is stored until Save', Object.keys((await stored()).proteinOverride || {}).length === 0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(500);
  ok('editor: after Save the product carries a protein rating', /Protein rating/.test(await page.locator('.screen').innerText()));
  await page.locator('.topbar .edit-corner').click(); await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  await page.locator('.editor details.fold').first().locator('summary').click();
  ok('editor: and opens with the choice ticked', await page.getByRole('checkbox', { name: /protein drink, powder, bar or snack/ }).isChecked());
  await page.getByRole('checkbox', { name: /protein drink, powder, bar or snack/ }).uncheck();
  await page.getByRole('button', { name: 'Undo my changes and use the database entry' }).click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });

  // The photo: fitted first, pinched bigger
  await page.goto(BASE + '#/label/0000000009981'); await page.getByRole('heading', { name: 'Add label' }).waitFor();
  ok('editor, new product: the number boxes are open, and stay open while typing', await page.locator('input[type=number]').count() === 10);
  await page.getByLabel('Calories').fill('120'); await page.getByLabel('Total fat (g)').fill('3');
  ok('editor, new product: typing does not fold them away', await page.locator('input[type=number]').count() === 10 && (await page.getByLabel('Total fat (g)').inputValue()) === '3');
  await page.locator('.edit-part').first().locator('input[type=file]').nth(1).setInputFiles(path.join(process.env.PHOTOS || path.join(__dirname, 'photos'), 'mac.jpg'));
  await page.locator('details.app-read, p.app-read').first().waitFor({ timeout: 240000 }); await page.waitForTimeout(500);
  const frame = page.locator('.photo-text'); await frame.scrollIntoViewIfNeeded(); const b = await frame.boundingBox();
  const size = () => page.evaluate(() => { const f = document.querySelector('.photo-text'); const i = f.querySelector('img').getBoundingClientRect(); return { img: Math.round(i.width), frame: f.clientWidth, left: Math.round(f.scrollLeft), top: Math.round(f.scrollTop), h: Math.round(i.height), fh: f.clientHeight }; });
  let z = await size();
  ok('photo: opens fitted to the screen, the whole label in view', z.img === z.frame && z.h <= z.fh + 2, JSON.stringify(z));
  ok('photo: the size buttons are gone', await page.getByRole('button', { name: /× bigger$|^Whole photo$/ }).count() === 0);
  const cdp = await context.newCDPSession(page); const cx = b.x + b.width * 0.7, cy = b.y + b.height * 0.6;
  const pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  const pageY = await page.evaluate(() => scrollY);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(30) });
  for (let d = 40; d <= 90; d += 10) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
  z = await size();
  const under = (z.left + b.width * 0.7) / z.img;
  ok('photo: two fingers moving apart enlarge it threefold', Math.abs(z.img / z.frame - 3) < 0.1, JSON.stringify(z));
  ok('photo: the spot between the fingers stays under them', Math.abs(under - 0.7) < 0.03, `at ${under.toFixed(2)} of the width, was 0.70`);
  ok('photo: the page itself does not move or zoom', (await page.evaluate(() => scrollY)) === pageY && (await page.evaluate(() => visualViewport.scale)) === 1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(90) });
  for (let d = 80; d >= 10; d -= 10) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
  z = await size();
  ok('photo: pinching in brings it back, never smaller than the screen', z.img === z.frame, JSON.stringify(z));
  await page.getByRole('button', { name: 'Make the photo bigger' }).click(); await page.waitForTimeout(200);
  ok('photo: the + button works too', Math.abs((await size()).img / z.frame - 1.5) < 0.05);
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Make the photo bigger' }).click({ force: true }).catch(() => {});
  ok('photo: it stops at six times', Math.abs((await size()).img / z.frame - 6) < 0.05 && await page.getByRole('button', { name: 'Make the photo bigger' }).isDisabled(), `${((await size()).img / z.frame).toFixed(2)}×`);
  ok('photo: it is still an ordinary picture, so the phone can select its print', await page.locator('.photo-text img').evaluate((i) => i.tagName === 'IMG' && getComputedStyle(i).pointerEvents !== 'none' && getComputedStyle(i).userSelect !== 'none'));
  ok('editor with photo, new product with the number boxes open: under three screens, was four', (await tall()) < 3, `${await tall()} screens`);
  ok('editor: the unclear-places warning stays in full view', /places? unclear/.test(await page.locator('.word-gap').innerText()));
  await page.evaluate(() => navigator.clipboard.writeText('INGREDIENTS: ORGANIC ROLLED OATS, ORGANIC BROWN RICE SYRUP.'));
  await page.getByRole('button', { name: 'Paste copied text', exact: true }).click(); await page.waitForTimeout(700);
  ok('editor: pasting shows on the "Copied text" line, and the button offers the next part', /Copied text\s*· \d+ words/.test((await page.locator('details.fold', { hasText: 'Copied text' }).first().locator('summary').innerText()).replace(/\n/g, ' ')) && await page.getByRole('button', { name: 'Paste the next part' }).count() === 1);

  // Settings
  await page.goto(BASE + '#/settings'); await page.waitForTimeout(500);
  ok('settings: about half the words', (await words()) < 170, `${await words()} words, ${await tall()} screens`);
  ok('settings: the allergy choices are unchanged', await page.getByRole('group', { name: 'Peanut' }).getByRole('button', { name: 'Strict' }).getAttribute('aria-pressed') === 'true');
  await page.getByRole('button', { name: 'What counts as tree nuts' }).click();
  ok('settings: what counts as a tree nut is behind "?"', /Almond.*Coconut is not counted/.test(await page.locator('.help-note').innerText()));
  await page.getByRole('button', { name: 'Examples of lactose' }).click();
  ok('settings: a "?" beside a trigger does not tick it', /milk, whey, cream/.test(await page.locator('.help-note').innerText()) && !(await page.getByRole('checkbox', { name: 'Lactose' }).isChecked()));
  await page.getByRole('checkbox', { name: 'Lactose' }).check();
  await page.waitForTimeout(400);
  ok('settings: the box shows as ticked', await page.getByRole('checkbox', { name: 'Lactose' }).isChecked());
  ok('settings: ticking still works', (await stored()).settings.gut.triggers.includes('lactose') || (await stored()).settings.gut.triggers.length === 1);
  const more = page.locator('details.more-settings');
  ok('settings: theme, corrections and history are under one "More" line', !(await more.evaluate((d) => d.open)) && !(await page.getByRole('button', { name: 'Dark' }).isVisible()));
  await more.locator('summary').click();
  ok('settings: which opens to them', await page.getByRole('button', { name: 'Dark' }).isVisible() && await page.getByRole('button', { name: /Clear history|History is empty/ }).isVisible() && await page.getByRole('button', { name: 'How the scores work' }).isVisible());

  // First-time setup keeps its explanations in view
  await page.evaluate(() => localStorage.clear()); await page.addInitScript(() => {}); 
  const fresh = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); const p2 = await fresh.newPage();
  await p2.goto(BASE); await p2.getByRole('button', { name: /Get started|Next|Start/ }).first().waitFor({ timeout: 15000 });
  for (let i = 0; i < 3 && !(await p2.getByRole('group', { name: 'Peanut' }).count()); i++) await p2.getByRole('button', { name: /Next|Start|Get started/ }).first().click();
  ok('first-time setup: the allergy explanation stays in view', /Relaxed warns when it is a listed ingredient/.test((await p2.locator('.screen').innerText()).replace(/\s+/g, ' ')) && /Coconut is not counted/.test(await p2.locator('.screen').innerText()));
  await fresh.close();

  ok('no errors on any page', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error('CRASH', e.message.slice(0, 700)); try { console.error(global.thePage.url(), '::', (await global.thePage.locator('body').innerText()).slice(0, 500).replace(/\n/g, ' | ')); } catch {} process.exit(1); });
