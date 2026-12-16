// Drive the app in headless Chromium at a phone viewport and save screenshots.
// Usage: node scripts/screenshots.mjs <url> <outDir>
import { chromium, devices } from 'playwright';

const [base = 'http://localhost:4173/ear-trainer/', out = 'screenshots'] = process.argv.slice(2);
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('requestfailed', (r) => errors.push('request failed: ' + r.url()));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: true });

const LETTERS = 'CDEFGAB';
const parse = (s) => { const m = /^([A-G])([#b]?)(-?\d+)$/.exec(s); return { d: Number(m[3]) * 7 + LETTERS.indexOf(m[1]), acc: m[2] }; };

/** Press on the staff at a column and diatonic position (viewBox geometry from staff.ts). */
async function press(column, d) {
  const svg = page.locator('svg.staff');
  await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  const [, , w, h] = (await svg.getAttribute('viewBox')).split(' ').map(Number);
  const top = Number(await svg.getAttribute('data-top'));
  const x = [165, 285][column] * (box.width / w);
  const y = (40 + (top - d) * 13) * (box.height / h);
  await page.mouse.move(box.x + x, box.y + y);
  await page.mouse.down();
}
async function place(column, note) {
  const { d, acc } = parse(note);
  await press(column, d);
  await page.mouse.up();
  // A re-placed note keeps its accidental: always set it explicitly.
  await page.getByRole('button', { name: acc === '#' ? 'Dièse' : acc === 'b' ? 'Bémol' : 'Bécarre' }).tap();
}

await page.goto(base + '?e2e');
await shot('1-settings');
// Reference toggle: default on; turn it off, it must survive a reload.
const refSwitch = page.getByRole('switch');
console.log('nearest reference default:', await refSwitch.isChecked());
await page.locator('label.switch').tap();
await page.reload();
console.log('nearest reference after off + reload:', await page.getByRole('switch').isChecked());
await page.locator('label.switch').scrollIntoViewIfNeeded();
await shot('1b-reference-off');
const info = () => page.locator('.range-info').textContent();
// Range on the staff: too narrow for fifths/octaves -> French error, then fix it.
await page.getByRole('button', { name: 'Quinte juste et octave' }).tap();
await place(0, 'C4');
await place(1, 'F4');
console.log('range', await info(), '| error:', await page.getByRole('alert').textContent());
await shot('2-range-too-narrow');
await place(1, 'Bb4');
console.log('range', await info(), '| warning:', await page.locator('.warning').textContent());
await shot('2b-range-warning');
await place(0, 'A4');
await place(1, 'G4');
console.log('range', await info(), '| error:', await page.getByRole('alert').textContent());
// Valid range C4 .. G5, seconds and thirds.
await place(0, 'C4');
await place(1, 'G5');
await page.getByRole('button', { name: 'Secondes et tierces' }).tap();
console.log('range', await info(), '| error:', JSON.stringify(await page.getByRole('alert').textContent()));
await page.getByRole('button', { name: 'Commencer' }).tap();
await page.waitForSelector('svg.staff');
await shot('3-question');
console.log('replay buttons:', (await page.locator('.listen button').allTextContents()).join(' | '));

// Question 1: answer correctly.
let [a, b] = (await page.locator('#app').getAttribute('data-answer')).split(' ');
console.log('question 1:', a, b, '| reference button:', await page.locator('.listen button').nth(1).textContent());
await place(0, a);
const { d } = parse(b);
await press(1, d + 2);                 // press too high, then slide down to the right line
await page.mouse.move((await page.locator('svg.staff').boundingBox()).x + 300, (await page.locator('svg.staff').boundingBox()).y + 10);
await press(1, d);
await shot('4-dragging');
await page.mouse.up();
if (parse(b).acc) await page.getByRole('button', { name: parse(b).acc === '#' ? 'Dièse' : 'Bémol' }).tap();
await shot('5-placed');
await page.getByRole('button', { name: 'Valider' }).tap();
await shot('6-correct');
console.log('verdict 1:', await page.locator('.verdict').textContent());

// Question 2: answer wrongly (one step too high for both notes).
await page.getByRole('button', { name: 'Question suivante' }).tap();
[a, b] = (await page.locator('#app').getAttribute('data-answer')).split(' ');
console.log('question 2:', a, b, '| reference button:', await page.locator('.listen button').nth(1).textContent());
await press(0, parse(a).d + 1); await page.mouse.up();
await press(1, parse(b).d - 1); await page.mouse.up();
await page.getByRole('button', { name: 'Valider' }).tap();
await shot('7-wrong');
console.log('verdict 2:', await page.locator('.verdict').textContent(), '|', await page.locator('.score').textContent());

// One-note mode: back to settings, choose "1 note", answer one right and one wrong.
await page.getByRole('button', { name: '← Réglages' }).tap();
await page.getByRole('button', { name: '1 note', exact: true }).tap();
console.log('one-note: level section visible?', await page.getByRole('heading', { name: 'Niveau' }).isVisible());
await shot('9-settings-one-note');
await page.getByRole('button', { name: 'Commencer' }).tap();
await page.waitForSelector('svg.staff');
let [single] = (await page.locator('#app').getAttribute('data-answer')).split(' ');
console.log('one-note question 1:', single, '| buttons:', (await page.locator('.listen button').allTextContents()).join(' | '));
await shot('10-one-note-question');
await place(0, single);
await page.getByRole('button', { name: 'Valider' }).tap();
console.log('one-note verdict 1:', await page.locator('.verdict').textContent());
await shot('11-one-note-correct');
await page.getByRole('button', { name: 'Question suivante' }).tap();
[single] = (await page.locator('#app').getAttribute('data-answer')).split(' ');
await press(0, parse(single).d + 2); await page.mouse.up();
await page.getByRole('button', { name: 'Valider' }).tap();
console.log('one-note question 2:', single, '| verdict:', await page.locator('.verdict').textContent(), '|', await page.locator('.score').textContent());
await shot('12-one-note-wrong');
await page.getByRole('button', { name: '← Réglages' }).tap();
await page.reload();
console.log('one-note mode kept after reload:', await page.getByRole('button', { name: '1 note', exact: true }).getAttribute('aria-pressed'));

// Offline: reload with the network cut, the service worker must serve the app.
if (!base.includes('localhost:5173')) {
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // controlled by the worker now
  await ctx.setOffline(true);
  await page.reload();
  console.log('offline reload title:', await page.locator('h1').textContent(),
    '| buttons:', await page.getByRole('button', { name: 'Commencer' }).count());
  await shot('8-offline');
  await ctx.setOffline(false);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  console.log('manifest start_url/scope:', manifest.start_url, manifest.scope, manifest.display);
}

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
