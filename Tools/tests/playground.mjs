// The playground of the city park: down the slide, on the seesaw and on the roundabout.
// Usage: node Tools/tests/playground.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const [prefix, channel, screen] = process.argv.slice(2), { p, check, shot, leave, enter, run } = await play(prefix, channel, screen), wait = ms => p.waitForTimeout(ms), until = (f, arg = null, ms = 14000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
await p.addInitScript(() => { localStorage.setItem('realm.quality', 'low'); localStorage.setItem('realm.relief', '0'); });
await run(async name => {
  const spots = await p.evaluate(() => window.realm.map.park.stations.filter(s => s.action === 'move' && s.item > 5).map(s => ({ x: s.x, z: s.z, yaw: s.yaw, label: s.label, item: s.item }))); check('five places on the playground', spots.length === 5);
  for (const [k, s] of [spots[0], spots[1], spots[3]].entries()) {
    await leave(); place(name, s.x, s.z); await enter(); await wait(1500); const skip = p.getByRole('button', { name: 'Để sau' }); if (await skip.count()) await skip.first().click(); check(s.label, await until(l => window.realm.prompt === l, s.label, 6000), await p.evaluate(() => window.realm.prompt)); const from = await p.evaluate(() => [window.realm.player.x, window.realm.player.z]);
    await p.evaluate(yaw => { window.realm.use(); const v = window.realm.view; v.yaw = yaw + 1.2; v.distance = 5; }, s.yaw); for (const n of [1, 2, 3]) { await wait(n === 1 ? 1300 : 900); await shot(`p${k}${n}`); }
    const moved = await p.evaluate(a => { const g = window.realm, b = g.self.object; return Math.hypot(g.player.x - a[0], g.player.z - a[1]); }, from); check('one stands where one began', moved < 1.2, moved.toFixed(2)); await until(() => !window.realm.emote || window.realm.emote === 'idle', null, 16000);
  }
});
