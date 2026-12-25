// Usage: node Tools/tests/showcase.mjs <out.jpg> <columns> <query> [<query>...]  - one contact sheet from the character showcase.
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../WebClient/package.json', import.meta.url)), { chromium } = require('playwright-core'), sharp = require('sharp');
const [out, columns, ...queries] = process.argv.slice(2), base = process.env.SHOWCASE ?? 'http://127.0.0.1:5173', W = +(process.env.W ?? 640), H = +(process.env.H ?? 640);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: W, height: H } }), said = new Set();
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/404|favicon/.test(m.text()) && !said.has(m.text().slice(0, 80)) && said.size < 6) { said.add(m.text().slice(0, 80)); console.log(m.type(), m.text().slice(0, 900)); } }); page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(`${base}/showcase.html?bare&still&${queries[0]}`); const shots = [];
const dbg = async () => console.log(await page.title(), await page.locator("#stats").textContent());
for (const [i, q] of queries.entries()) { if (i) void page.evaluate(s => window.show(s), `?bare&p=0&v=full&m=idle&e=calm&l=studio&${q}`); await page.waitForTimeout(i ? 150 : 0); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 20000 }).catch(async e => { await dbg(); throw e; }); shots.push(await page.screenshot()); }
await browser.close(); const n = +columns, rows = Math.ceil(shots.length / n); await sharp({ create: { width: W * n, height: H * rows, channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: i % n * W, top: Math.floor(i / n) * H }))).jpeg({ quality: 88 }).toFile(out); console.log(shots.length, 'views');
