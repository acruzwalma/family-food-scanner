// The pencil and the one label editor: the same place and the same page whether adding or editing.
const { chromium, devices } = require('playwright');
const path = require('node:path');
// Two real photos of snack-bar wrappers, which are not kept in the repository: see checks/README.md.
const R = process.env.PHOTOS || require('node:path').join(__dirname, 'photos');
const BAR = `${R}/bar-upright.jpg`; const MAC = `${R}/mac.jpg`;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: { peanut: 'strict' }, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  const shot = (n, full) => page.screenshot({ path: path.join(__dirname, 'shots', `ed-${n}.png`), fullPage: Boolean(full) });
  const product = async (code) => { await page.goto(`${BASE}#/product/${code}`); await page.locator('.product-name, .card').first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600); };
  const pencil = () => page.getByRole('button', { name: 'Edit label', exact: true });
  const parts = () => page.locator('.product-row, .edit-part h2').evaluateAll((els) => els.map((e) => (e.matches('.product-row') ? 'Product' : e.innerText)));
  const final = () => page.getByRole('textbox', { name: 'Ingredients', exact: true });
  const save = () => page.getByRole('button', { name: 'Save', exact: true });
  const score = async () => (await page.locator('.score-tile, .score-ring').first().innerText()).replace(/\s+/g, ' ').match(/\d+/)?.[0];
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('family-food-scanner.v1')));

  // 1. The pencil sits in the same corner of every product page, whatever the data looks like.
  const corners = [];
  for (const code of ['0016000275287', '0003000001020', '0052000135176']) {
    await product(code);
    await page.locator('details.part').first().waitFor({ timeout: 40000 });
    const b = await page.locator('.topbar .edit-corner').boundingBox();
    corners.push(b ? `${Math.round(b.x)},${Math.round(b.y)}` : 'none');
  }
  ok('three different products: the pencil is in the same top corner each time', new Set(corners).size === 1 && corners[0] !== 'none', corners.join(' | '));
  await shot('1-pencil');

  // 2. It opens the same page, with the same three parts, filled with what is saved.
  await product('0016000275287');
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  const before = { name: await page.locator('.product-name').first().innerText(), score: await score(), list: (await page.locator('.card.ingredients').innerText()).slice(0, 40) };
  await page.locator('.topbar .edit-corner').click();
  await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  ok('editing: Product, Ingredients, Nutrition facts, in that order', (await parts()).join() === 'Product,Ingredients,Nutrition facts');
  ok('it opens on what is saved now: the name and the ingredient list', (await page.getByRole('textbox', { name: 'Name' }).inputValue()) === before.name && (await final().inputValue()).slice(0, 30).toLowerCase() === before.list.slice(0, 30).toLowerCase(), (await final().inputValue()).slice(0, 40));
  await shot('2-editor', true);

  // 3. The product's picture: added on its own, saved at once, no other change needed.
  await page.locator('.product-row .add-picture input').setInputFiles(MAC);
  await page.getByText('Picture saved.').waitFor({ timeout: 20000 });
  let st = await stored();
  ok('a picture is saved as soon as it is chosen, without saving the label', Object.keys(st.pictures || {}).length === 1 && Object.keys(st.custom || {}).length === 0);
  await page.goBack();
  await page.locator('.product-head img.thumb').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => /^blob:|^data:/.test(document.querySelector('.product-head img.thumb')?.src || ''), null, { timeout: 15000 }).catch(() => {});
  ok('the product page shows that picture, and its score is untouched', /^blob:|^data:/.test(await page.locator('.product-head img.thumb').getAttribute('src')) && (await score()) === before.score, `score ${await score()}`);

  // 4. Saving with one small change keeps everything else exactly as it was.
  await page.locator('.topbar .edit-corner').click();
  await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  await page.getByRole('textbox', { name: 'Name' }).fill('Cheerios (my copy)');
  await save().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  ok('changing only the name leaves the score as it was', (await page.locator('.product-name').first().innerText()) === 'Cheerios (my copy)' && (await score()) === before.score, `${before.score} -> ${await score()}`);
  await page.locator('.topbar .edit-corner').click();
  await page.getByRole('heading', { name: 'Edit label' }).waitFor();
  ok('your own version offers a way back to the database entry, inside the editor', await page.getByRole('button', { name: 'Undo my changes and use the database entry' }).count() === 1);
  await page.getByRole('button', { name: 'Undo my changes and use the database entry' }).click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  st = await stored();
  ok('undoing brings the database entry back and keeps your picture', (await page.locator('.product-name').first().innerText()) === before.name && Object.keys(st.custom || {}).length === 0 && Object.keys(st.pictures || {}).length === 1);

  // 5. A product that is not in the database: a large pencil, and the very same page.
  await product('0000000009993');
  await page.getByText('is not in the food database yet').waitFor({ timeout: 40000 });
  const big = page.locator('.edit-button');
  ok('not found: a large, labelled pencil button', await big.count() === 1 && /Add label/.test(await big.innerText()) && (await big.boundingBox()).width > 250);
  await shot('3-not-found');
  await big.click();
  await page.getByRole('heading', { name: 'Add label' }).waitFor();
  ok('adding: the same three parts in the same order', (await parts()).join() === 'Product,Ingredients,Nutrition facts');
  ok('nothing to save yet, so Save waits', await save().isDisabled());

  // 6. The whole add: photo, copied text in two parts, combined list, numbers, save.
  await page.locator('.edit-part').first().locator('input[type=file]').nth(1).setInputFiles(BAR);
  await page.locator('details.app-read, p.app-read').first().waitFor({ timeout: 240000 }); await page.waitForTimeout(600);
  ok('a photo is read on the same page, and its unclear places hold Save back', (await final().inputValue()).includes('[?]') && await save().isDisabled());
  const paste = async (text, button) => { await page.evaluate((t) => navigator.clipboard.writeText(t), text); await page.getByRole('button', { name: button, exact: true }).click(); await page.waitForTimeout(700); };
  await paste('INGREDIENTS: PEANUTS, SOLUBLE CORN FIBER, PEANUT FLOUR, MILK PROTEIN ISOLATE, GLYCERIN, MALTITOL, WHEY PROTEIN ISOLATE (MILK), PALM KERNEL OIL, WATER, WHEY PROTEIN CONCENTRATE (MILK),', 'Paste copied text');
  await paste('HYDROLYZED WHEY PROTEIN ISOLATE (MILK), SUGAR, CONTAINS 2% OR LESS OF: PARTIALLY DEFATTED PEANUTS, HYDROGENATED VEGETABLE OIL (PALM KERNEL OIL, SOYBEAN OIL), ISOMALTO-OLIGOSACCHARIDES, SKIM MILK, SALT, LECITHIN (SOY), NATURAL & ARTIFICIAL FLAVOR, CORN SYRUP SOLIDS, TAPIOCA STARCH, SUCRALOSE.', 'Paste the next part');
  const list = await final().inputValue();
  ok('copied text in two parts, combined with the app\'s reading, clears the marks', list.startsWith('PEANUTS, SOLUBLE CORN FIBER') && !list.includes('[?]') && /CONTAINS: PEANUTS, MILK, SOY\./.test(list), list.slice(-70));
  await page.getByRole('textbox', { name: 'Name' }).fill('Test peanut protein bar');
  await page.evaluate(() => navigator.clipboard.writeText('Serving size 1 bar (60g)\nCalories 220\nTotal Fat 11g 14%\nSaturated Fat 4.5g 23%\nSodium 210mg 9%\nTotal Carbohydrate 25g 9%\nDietary Fiber 10g 36%\nTotal Sugars 1g\nIncludes 1g Added Sugars 2%\nProtein 18g'));
  await page.getByRole('button', { name: 'Paste its text' }).click(); await page.waitForTimeout(600);
  ok('the nutrition numbers fill in on the same page', /\d+ numbers filled in/.test(await page.locator('.panel-read').innerText()));
  await save().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  ok('Save goes to the product, scored, with its peanut warning and its label photo', (await page.locator('.product-name').first().innerText()) === 'Test peanut protein bar' && (await page.locator('.banner').allInnerTexts()).some((b) => /CONTAINS PEANUT/.test(b)) && (await page.locator('.own-photos span').allInnerTexts()).includes('Ingredients'), `score ${await score()}`);
  ok('and the pencil is in the same corner there too', (await page.locator('.topbar .edit-corner').boundingBox()) && `${Math.round((await page.locator('.topbar .edit-corner').boundingBox()).x)},${Math.round((await page.locator('.topbar .edit-corner').boundingBox()).y)}` === corners[0]);
  await page.locator('.own-photos').waitFor();
  ok('a product with no picture offers to add one right on its page', await page.locator('.product-head .add-picture').count() === 1);
  await page.locator('.product-head .add-picture input').setInputFiles(BAR);
  await page.waitForFunction(() => /^blob:|^data:/.test(document.querySelector('.product-head img.thumb')?.src || ''), null, { timeout: 20000 }).catch(() => {});
  ok('and takes it there and then', await page.locator('.product-head img.thumb').count() === 1);

  // 7. Typed text is tidied on Save, and waits for a second look.
  await page.goto(`${BASE}#/label/000000000994`); await page.reload();
  await page.getByRole('heading', { name: 'Add label' }).waitFor();
  await final().fill('Nutrition Facts\nCalories 260\n\nINGREDIENTS: ORGANIC ROLLED OATS, MACADAMIA NUTS, MALTODEXTRlN, SALT.\n\nCONTAINS: SOY.\n\nDISTRIBUTED BY EXAMPLE FOODS');
  await save().click(); await page.waitForTimeout(600);
  ok('Save trims typed text to the list, corrects it, and waits for a second look', (await final().inputValue()) === 'ORGANIC ROLLED OATS, MACADAMIA NUTS, MALTODEXTRIN, SALT. CONTAINS: SOY.' && /Kept only the ingredient list/.test(await page.locator('.screen').innerText()));
  await save().click();
  await page.locator('details.part').first().waitFor({ timeout: 40000 });
  ok('a second tap saves it', /#\/product\/000000000994/.test(page.url()));

  // 8. A flagged product: the same pencil, large, in the warning.
  st = await stored();
  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
