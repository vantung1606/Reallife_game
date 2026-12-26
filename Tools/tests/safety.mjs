// Trouble in the street: seeing it, calling the right number, help on foot, the thanks; the page of the three numbers; an officer who answers like one.
// The server has to run with: Tools\dev.ps1 start -IncidentSeconds 12 [-Incident fire|theft|quarrel|faint]
// Usage: node Tools/tests/safety.mjs <output prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const [prefix = 'safety-', channel = 'chrome', screen = 'desktop'] = process.argv.slice(2), phone = screen === 'phone';
const { p, check, shot, walk, visit, run } = await play(prefix, channel, screen);
const state = () => p.evaluate(() => { const g = window.realm, l = g.incidents.map(i => ({ ...i, away: Math.hypot(i.x - g.player.x, i.z - g.player.z) })).sort((a, b) => a.away - b.away); return l[0] ?? null; });
const until = (want, timeout) => p.waitForFunction(w => window.realm.incidents.some(i => i.state === w), want, { timeout, polling: 200 });
await run(async () => {
  // Close to where it happens, looking at it.
  await until('open', 60000); const i = await state(); await walk(i.x, i.z, 9); await p.evaluate(i => { const g = window.realm; g.view.yaw = Math.atan2(i.x - g.player.x, i.z - g.player.z) + Math.PI; }, i); await p.waitForTimeout(900);
  const card = p.locator('.alarm'); await card.waitFor({ timeout: 8000 }); await p.locator('#labels .tag span:visible').first().waitFor({ timeout: 14000 }).catch(() => {}); await shot('1-trouble'); check('the player is told what happens and whom to call', /Gọi 11[345]/.test(await card.innerText()), (await card.innerText()).replaceAll('\n', ' | '));
  check('there are people in trouble, and they are not for talking', await p.evaluate(i => [...window.realm.actors.all.values()].filter(a => a.busy && Math.hypot(a.x - i.x, a.z - i.z) < 4).length, i) > 0);
  await card.locator('.call').click(); await until('coming', 6000); await p.waitForTimeout(1200); await shot('2-coming'); check('help is on the way', /đang tới/.test(await card.innerText()), (await card.innerText()).replaceAll('\n', ' | '));
  await until('helping', 90000); await p.waitForTimeout(2500); await shot('3-helping'); await until('over', 20000); await p.locator('.reward').waitFor({ timeout: 6000 }); await p.waitForTimeout(500); check('and the caller is thanked', /60/.test(await p.locator('.reward').innerText()), await p.locator('.reward').innerText()); await shot('4-over');
  await p.waitForTimeout(9000); if (phone) await p.locator('.dock button').nth(1).click(); else await p.keyboard.press('KeyP'); await p.locator('.app', { hasText: 'Khẩn cấp' }).click(); await p.locator('.numbers .dial').first().waitFor(); await p.waitForTimeout(700); check('three numbers, and what happened today', await p.locator('.numbers .dial').count() === 3 && /bạn đã gọi giúp/.test(await p.locator('.sos').innerText())); await shot('5-numbers');
  const now = await state(), idle = ['fire', 'ambulance', 'police'].find(s => s !== now?.service); await p.locator(`.numbers .${idle} .dial`).click(); await p.locator('.reply').waitFor(); check('a call for nothing is answered with a warning', /Quanh bạn không có|phải gọi|Đã có người/.test(await p.locator('.reply').innerText()), await p.locator('.reply').innerText()); await shot('6-warning');
}, null);
