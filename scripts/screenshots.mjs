// Drive the app in headless Chromium at a phone viewport and save screenshots.
// Usage: node scripts/screenshots.mjs <url> <outDir>
import { chromium, devices } from 'playwright';

const [url = 'http://localhost:4173/ear-trainer/', out = 'screenshots'] = process.argv.slice(2);
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(url);
await page.screenshot({ path: `${out}/1-settings.png`, fullPage: true });
await page.getByRole('button', { name: 'Personnalisé…' }).tap();
await page.screenshot({ path: `${out}/2-settings-custom.png`, fullPage: true });
await page.getByRole('button', { name: 'Secondes et tierces' }).tap();
await page.getByRole('button', { name: 'Commencer' }).tap();
await page.waitForSelector('svg.staff');
await page.screenshot({ path: `${out}/3-question.png`, fullPage: true });

// Read the expected answer from the app's state is not exposed: just tap two positions.
const box = await page.locator('svg.staff').boundingBox();
const tap = async (fx, fy) => {
  await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
  await page.mouse.down();
};
await tap(0.45, 0.55);
await page.screenshot({ path: `${out}/4-dragging.png`, fullPage: true });
await page.mouse.up();
await page.getByRole('button', { name: 'Dièse' }).tap();
await tap(0.8, 0.45);
await page.mouse.up();
await page.screenshot({ path: `${out}/5-placed.png`, fullPage: true });
await page.getByRole('button', { name: 'Valider' }).tap();
await page.screenshot({ path: `${out}/6-feedback.png`, fullPage: true });

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
