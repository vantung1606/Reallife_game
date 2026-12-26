// The city's festivals in the real game: whichever is on is found in the phone, reached and taken part in.
// Start the server with -Weather clear and -Festival music -Hour 20, or -Festival cleanup -Hour 9, or -Festival market -Hour 10.
// Usage: node Tools/tests/events.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const { p, check, shot, walk, visit, leave, enter, run } = await play(...process.argv.slice(2)), fps = async () => { await p.waitForTimeout(2500); return p.evaluate(() => { const d = window.realm.diagnostics; return `${d.fps} fps, ${d.calls} calls, ratio ${d.ratio.toFixed(2)}`; }); };
const page = p.locator('.phone .page'), look = view => p.evaluate(v => Object.assign(window.realm.view, v), view);
const app = async name => { if (!await p.locator('.phone').count()) await p.getByRole('button', { name: /^Điện thoại/ }).click(); for (let k = 0; k < 3 && !await p.locator('.launcher').count(); k++) await p.locator('.phone .back').click(); await p.locator('.app', { hasText: name }).click(); };

const scenes = {
  async music(name, now) {
    const { x, z, yaw } = now.place, front = Math.cos(yaw); await leave(); place(name, x + 4, z + front * 9); await enter(); await p.evaluate(() => { window.realm.hour = 20.5; window.told = null; window.realm.on('chat', t => { if (String(t.text).includes('đêm nhạc công viên')) window.told = t; }); }); await p.waitForTimeout(5000);
    await look({ yaw: front > 0 ? 0 : Math.PI, pitch: 0.12, distance: 5 }); console.log('     concert:', await fps()); await shot('stage');
    const players = await p.evaluate(() => [...window.realm.actors.all.values()].filter(a => a.busy).length); check('three people perform', players === 3, `${players}`);
    const crowd = () => p.evaluate(([x, z]) => [...window.realm.actors.all.values()].filter(a => a.npc && !a.busy && Math.hypot(a.x - x, a.z - z) < 9).length, [x, z]);
    let n = 0; for (let k = 0; k < 30 && (n = await crowd()) < 4; k++) await p.waitForTimeout(2000); check('residents have come to listen', n >= 4, `${n}`); await shot('crowd');
    await p.waitForFunction(() => window.told, null, { timeout: 30000 }).then(() => check('listening counts as being there', true), () => check('listening counts as being there', false));
    await walk(x + 0.2, z + front * 1.2, 1.6); const d = await p.evaluate(([x, z]) => Math.hypot(window.realm.player.x - x, window.realm.player.z - z), [x, z]); check('nobody walks through the stage', d >= 2.29, d.toFixed(2)); await look({ distance: 3, pitch: 0.05 }); await p.waitForTimeout(700); await shot('near');
  },
  async cleanup(name, now) {
    await leave(); place(name, now.place.x + 1, now.place.z - 1); await enter(); await p.waitForTimeout(3000); const litter = await p.evaluate(() => window.realm.festival.litter); check('litter lies in the park', litter.length > 0, `${litter.length}`);
    const me = await p.evaluate(() => ({ x: window.realm.player.x, z: window.realm.player.z })), [, x, z] = litter.toSorted((a, b) => Math.hypot(a[1] - me.x, a[2] - me.z) - Math.hypot(b[1] - me.x, b[2] - me.z))[0]; await look({ pitch: 0.3, distance: 4 }); await shot('litter');
    check('walks to a piece of litter', await walk(x, z, 0.9)); await p.locator('.prompt', { hasText: 'Nhặt rác' }).waitFor({ timeout: 4000 }); await shot('prompt'); const left = await p.evaluate(() => window.realm.litterLeft);
    if (process.argv[4] === 'phone') await p.locator('.prompt').tap(); else await p.keyboard.press('KeyE'); await p.waitForTimeout(700); await shot('pick'); await p.waitForFunction(n => window.realm.litterLeft === n - 1, left, { timeout: 6000 }); check('it is gone from the park', true, `${left} -> ${left - 1}`); console.log('     park:', await fps());
  },
  async market() {
    await visit('shop'); await p.locator('.job').getByRole('button', { name: 'Mua đồ' }).click(); await p.locator('.phone .count').first().waitFor(); await shot('prices'); const lower = await p.locator('.phone s').count(); check('the usual price is struck out beside the lower one', lower > 0, `${lower} goods`);
  }
};
await run(async name => {
  await p.waitForFunction(() => window.realm.festival, null, { timeout: 10000 }); const now = await p.evaluate(() => window.realm.festival.now); check('a festival is on', !!now, now?.title ?? '');
  await app('Sự kiện'); await page.locator('.tonight').waitFor({ timeout: 6000 }); await p.waitForTimeout(500); await shot('app'); check('the phone tells what is on', (await page.locator('.tonight h3').textContent()) === now.title);
  if (now.place) { await page.getByRole('button', { name: 'Chỉ đường' }).click(); await p.waitForTimeout(1500); await shot('guide'); check('it shows the way', await p.getByText(now.title + ': còn').count() > 0); } else await p.locator(':is(.bar, .phone .shut)').click();
  await scenes[now.kind](name, now);
}, null);
