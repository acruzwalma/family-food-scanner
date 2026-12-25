// The camera refused by a slip of the finger: a button asks again, with no need to restart the app.
const { chromium, devices } = require('playwright');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(__dirname, 'barcode.mjpeg')}`] });
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', permissions: ['camera'] });
  // The phone's answer to "allow the camera?": no twice, then yes.
  await context.addInitScript(() => { let refusals = 2; const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => (refusals-- > 0 ? Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) : real(c)); });
  await context.addInitScript(() => { try { if (!localStorage.getItem('family-food-scanner.v1')) localStorage.setItem('family-food-scanner.v1', JSON.stringify({ settings: { setupDone: true, allergies: {}, penalties: {}, gut: { enabled: false, triggers: [] }, theme: { mode: 'dark', accent: 'blue' } } })); } catch (e) {} });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const BASE = process.env.BASE || 'http://localhost:4173/';
  await page.goto(BASE + '#/scan');
  const box = page.locator('.scanner .message');
  await box.getByRole('button').waitFor({ timeout: 30000 });
  let text = (await box.innerText()).replace(/\s+/g, ' ');
  ok('with the camera refused, the scanner says so and offers a button', /The camera was not allowed\./.test(text) && await page.getByRole('button', { name: 'Allow the camera' }).count() === 1, text);
  ok('typing the barcode is still offered', /Or type the barcode below/.test(text) && await page.getByPlaceholder('Numbers under the bars').count() === 1);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'camera-refused.png') });
  // Refused a second time: it says where to allow it.
  await page.getByRole('button', { name: 'Allow the camera' }).click();
  await page.getByText(/still not allowed/).waitFor({ timeout: 15000 });
  ok('refused again, it points to the phone\'s Settings and keeps the button', /allow the camera for this app in the phone's Settings/.test(await box.innerText()) && await page.getByRole('button', { name: 'Allow the camera' }).count() === 1);
  // Allowed this time: the scanner starts, with no reload.
  await page.getByRole('button', { name: 'Allow the camera' }).click();
  await page.waitForFunction(() => document.querySelector('.scanner .frame') || /#\/product\//.test(location.hash), null, { timeout: 30000 });
  ok('allowed on the next try, the scanner starts without reopening the app (and reads the barcode in view)', await box.count() === 0, page.url().split('#')[1]);
  ok('no errors on the page', errors.length === 0, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
