// People answer from where they stand: an officer at the station and somebody in the street are asked different things.
// Usage: node Tools/tests/talk.mjs <output prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const [prefix = 'talk-', channel = 'chrome', screen = 'desktop'] = process.argv.slice(2);
const { p, check, shot, walk, visit, run } = await play(prefix, channel, screen);
const read = () => p.locator('.talk').evaluate(e => ({ role: e.querySelector('h3 small').textContent, text: e.querySelector('p').textContent, topics: [...e.querySelectorAll('.topics button')].map(b => b.textContent) }));
const ask = async label => { const before = (await read()).text; { const more = p.locator('.topics .more'); if (await more.count()) await more.click(); } await p.locator('.topics button', { hasText: label }).click(); await p.waitForFunction(t => document.querySelector('.talk p')?.textContent !== t, before, { timeout: 6000 }); await p.waitForTimeout(250); return read(); };
await run(async () => {
  await visit('police'); const post = await p.evaluate(() => { const g = window.realm, r = g.room, a = g.actors.resident(g.player.x, g.player.z, 40); return a && [a.x, a.z]; }); await walk(...post, 2.4); await p.locator('.greet').waitFor({ timeout: 8000 }); await p.locator('.greet').click(); await p.locator('.talk').waitFor();
  const officer = await read(); check('the officer is introduced as one', /Công an/.test(officer.role), JSON.stringify(officer)); await shot('1-police'); const safe = await ask('Khu này có an toàn không?'); check('and knows how safe the city is', /113/.test(safe.text), safe.text); await shot('2-safe');
  await p.locator('.talk .row button', { hasText: 'Mở Khẩn cấp' }).click(); await p.locator('.numbers').waitFor(); check('the answer opens the page it speaks of', true); await p.waitForTimeout(500); await shot('3-page');
}, 'police');
