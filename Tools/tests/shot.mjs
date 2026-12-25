// Usage: node Tools/tests/shot.mjs <out-prefix> <path> [<path>...]  - screenshots dev pages in the installed Chrome.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../WebClient/package.json', import.meta.url))('playwright-core');
const [prefix, ...paths] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const seen = new Set(); page.on('console', m => { if (seen.has(m.text()) || seen.size > 12) return; seen.add(m.text()); if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300)); }); page.on('pageerror', e => console.log('pageerror', e.message));
for (const [i, p] of paths.entries()) { const search = p.replace(/^[^?]*/, ''); if (i && await page.evaluate(s => typeof window.show === 'function' && (window.show(s), true), search)) ; else await page.goto('http://127.0.0.1:5173/' + p.replace(/^\//, '')); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 25000 }).catch(() => console.log('not ready', p)); await page.screenshot({ path: `${prefix}${i}.png` }); }
await browser.close();
