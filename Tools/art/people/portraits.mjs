// Photographs every face and every outfit for the pages where they are chosen. Needs the development server of the web client (npm run dev).
// Usage: node Tools/art/people/portraits.mjs [chrome|msedge] [face,fit] [id...]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PEOPLE } from './catalog.mjs';
const web = new URL('../../../WebClient/', import.meta.url), require = createRequire(new URL('package.json', web)), { chromium } = require('playwright-core'), sharp = require('sharp'), out = fileURLToPath(new URL('public/assets/people/small/', web)); mkdirSync(out, { recursive: true });
const [channel = 'chrome', what = 'face,fit', ...only] = process.argv.slice(2), kinds = what.split(','), browser = await chromium.launch({ channel }), page = await browser.newPage({ viewport: { width: 448, height: 448 } }); page.on('pageerror', e => console.error(e.message));
await page.goto('http://127.0.0.1:5173/people.html?booth'); await page.waitForFunction(() => window.pose, null, { timeout: 30000 });
for (const { id, face, wear } of Object.values(PEOPLE)) {
  if (only.length && !only.includes(id)) continue; const save = async (kind, w, h) => sharp(await page.screenshot({ type: 'png' })).resize(w, h).webp({ quality: 82 }).toFile(`${out}${id}_${kind}.webp`);
  if (face && kinds.includes('face')) { await page.setViewportSize({ width: 448, height: 448 }); await page.evaluate(id => window.pose(id, true), id); await save('face', 224, 224); }
  if (wear && kinds.includes('fit')) { await page.setViewportSize({ width: 384, height: 672 }); await page.evaluate(id => window.pose(id, false), id); await save('fit', 192, 336); }
}
await browser.close(); console.log('done');
