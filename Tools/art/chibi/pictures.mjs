// Small pictures of clothes, hair and faces, drawn from the real models by the running Vite server: node Tools/art/chibi/pictures.mjs [part of a name …]. Needs `npx vite --port 5199` in WebClient.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(new URL('../../../WebClient/package.json', import.meta.url))('playwright-core'), out = fileURLToPath(new URL('../../../WebClient/public/assets/chibi/small', import.meta.url)), wanted = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', `--use-angle=${process.env.REALM_ANGLE ?? 'd3d11'}`, '--enable-unsafe-swiftshader'] }), page = await browser.newPage(); page.on('pageerror', e => console.log(e.message)); page.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 300)));
await page.goto((process.env.REALM_URL ?? 'http://127.0.0.1:5199') + '/pictures.html'); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
const HEADS = { hair: 29, shape: 8, eye: 10, lash: 5, brow: 8, mouth: 8 }, names = [...await page.evaluate(() => window.everything), ...Object.entries(HEADS).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `${k}-${i}`))].filter(n => !wanted.length || wanted.some(w => n.startsWith(w))); let bytes = 0;
for (let i = 0; i < names.length; i += 12) { const some = names.slice(i, i + 12), urls = await page.evaluate(async l => { const out = []; for (const n of l) out.push(await window.shoot(n)); return out; }, some); some.forEach((n, k) => { const b = Buffer.from(urls[k].split(',')[1], 'base64'); bytes += b.length; writeFileSync(`${out}/${n}.webp`, b); }); }
console.log(`${names.length} pictures, ${(bytes / 1024).toFixed(0)} KB`); await browser.close();
