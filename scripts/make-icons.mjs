// Render the PWA PNG icons from SVG with headless Chromium.
// Usage: node scripts/make-icons.mjs   (writes public/icons/*.png)
import { chromium } from 'playwright';

const staff = (scale) => `
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">
    <g stroke="#f4efe6" stroke-width="2"><line x1="8" y1="20" x2="56" y2="20"/><line x1="8" y1="28" x2="56" y2="28"/><line x1="8" y1="36" x2="56" y2="36"/><line x1="8" y1="44" x2="56" y2="44"/></g>
    <ellipse cx="24" cy="40" rx="6" ry="4.5" transform="rotate(-20 24 40)" fill="#e8a33d"/>
    <ellipse cx="42" cy="28" rx="6" ry="4.5" transform="rotate(-20 42 28)" fill="#e8a33d"/>
  </g>`;
const icons = [
  { file: 'icon-192.png', size: 192, svg: `<rect width="64" height="64" rx="14" fill="#2b3a55"/>${staff(1)}` },
  { file: 'icon-512.png', size: 512, svg: `<rect width="64" height="64" rx="14" fill="#2b3a55"/>${staff(1)}` },
  // Maskable: full-bleed background, content inside the 80% safe zone.
  { file: 'maskable-512.png', size: 512, svg: `<rect width="64" height="64" fill="#2b3a55"/>${staff(0.75)}` },
  { file: 'apple-touch-icon.png', size: 180, svg: `<rect width="64" height="64" fill="#2b3a55"/>${staff(0.85)}` },
];
const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, svg } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" style="display:block">${svg}</svg></body></html>`);
  await page.screenshot({ path: `public/icons/${file}`, omitBackground: true });
}
await browser.close();
