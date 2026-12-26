// News of the city is one small line: a tap shows the way (tried on the phone), the cross puts it away (tried on the desktop).
// The server has to run with: Tools\dev.ps1 start -BuildSeconds 20
// Usage: node Tools/tests/news.mjs <output prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const [prefix = 'news-', channel = 'chrome', screen = 'desktop'] = process.argv.slice(2);
const { p, check, shot, run } = await play(prefix, channel, screen);
await run(async () => {
  const line = p.locator('.news.brief', { hasText: /Khởi công|Khánh thành/ }); await line.waitFor({ timeout: 60000 }); await p.waitForTimeout(350); await shot('1-line');
  const box = await line.boundingBox(), view = p.viewportSize(), text = await line.locator('span').innerText(); check('the line is small', box.height <= 34 && box.width <= Math.min(400, view.width - 100), `${Math.round(box.width)} x ${Math.round(box.height)}, ${text}`); check('its text is not cut', await line.locator('.go span').evaluate(e => e.scrollWidth <= e.clientWidth));
  const over = await p.evaluate(() => { const a = document.querySelector('.news.brief').getBoundingClientRect(); return [...document.querySelectorAll('.quest, .minimap, .purse, .alarm')].filter(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; }).map(e => e.className); }); check('and covers nothing', over.length === 0, over.join(', '));
  if (screen !== 'phone') { await line.locator('.shut').click(); await line.waitFor({ state: 'detached', timeout: 3000 }); check('the cross puts it away', true); return; }
  await line.locator('.go').click(); await line.waitFor({ state: 'detached', timeout: 3000 }); await p.waitForTimeout(1200); await shot('2-way'); check('a tap shows the way', await p.locator('.minimap button, .guide, .aim', { hasText: /m\b|Dừng/ }).count() > 0 || await p.getByText(/\d+ m\b/).count() > 0);
}, null);
