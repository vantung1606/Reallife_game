// Street life in the real game: traffic moves and stops for the player, a resident answers questions and shows the way.
// Usage: node Tools/tests/street.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const { p, check, shot, walk, visit, run } = await play(...process.argv.slice(2));
const cars = () => p.evaluate(() => [...window.realm.traffic.live].map(v => ({ id: window.realm.traffic.fleet.indexOf(v), x: v.x, z: v.z, yaw: v.yaw, speed: v.speed, kind: v.kind })));
await run(async () => {
  await p.waitForTimeout(1500); const a = await cars(); await p.waitForTimeout(2500); const b = await cars(), moved = b.filter(v => a.some(u => u.id === v.id && Math.hypot(u.x - v.x, u.z - v.z) > 5)).length; check('vehicles drive past', moved > 0, `${b.length} near, ${moved} moving`);
  // Stand in the lane next to the pavement until something has to stop.
  // The main street of the ward, away from crossings, on the side of the next lane.
  const road = await p.evaluate(() => { const g = window.realm, r = g.map.roads.filter(r => r.z0 === r.z1 && r.width >= 10).sort((a, b) => Math.abs(a.z0 - g.player.z) - Math.abs(b.z0 - g.player.z))[0], w = Math.floor((g.player.x + 20) / 600) * 600; return { x: Math.min(w + 480, Math.max(w + 90, g.player.x)), z: r.z0, side: Math.sign(g.player.z - r.z0) }; }); await p.keyboard.down('Shift');
  check('steps into the road', await walk(road.x, road.z + road.side * 3.4, 0.6)); await p.keyboard.up('Shift'); await p.evaluate(() => { window.realm.view.yaw = -2.2; window.realm.view.distance = 7; }); const at = await p.evaluate(() => ({ ...window.realm.player })); let stopped = null;
  for (let t = 0; t < 110 && !stopped; t++) { await p.waitForTimeout(1000); stopped = (await cars()).find(v => v.speed < 0.3 && Math.hypot(v.x - at.x, v.z - at.z) < 11 && Math.abs(v.z - at.z) < 2.5) ?? null; }
  const now = await p.evaluate(() => window.realm.player); check('a vehicle stops for the player', !!stopped && Math.hypot(now.x - at.x, now.z - at.z) < 0.1, stopped ? `${Math.hypot(stopped.x - at.x, stopped.z - at.z).toFixed(1)} m away` : ''); await shot('stop');
  await p.evaluate(() => { window.realm.hour = 21; }); await p.waitForTimeout(500); await shot('night'); await p.evaluate(() => { window.realm.hour = 10; });
  const speed = await p.evaluate(() => { const d = window.realm.diagnostics; return { fps: d.fps, calls: d.calls, ratio: +d.ratio.toFixed(2), vehicles: d.vehicles }; }); console.log('     in the street: ' + JSON.stringify(speed)); await walk(road.x, road.z + road.side * 11, 0.8);
  await visit('cafe'); const who = { name: '' };
  // Guests come and go, so walk up to whoever is closest and talk to the person the game offers.
  for (let t = 0; t < 5 && !await p.locator('.greet').count(); t++) { const at = await p.evaluate(() => { const r = window.realm.room, me = window.realm.player, far = a => Math.hypot(a.x - me.x, a.z - me.z); return [...window.realm.actors.all.values()].filter(q => q.npc && q.x > r.x0 && q.x < r.x1 && q.z > r.z0 && q.z < r.z1).sort((a, b) => far(a) - far(b)).map(a => ({ x: a.x, z: a.z }))[0]; }); await walk(at.x, at.z, 2.4); await p.waitForTimeout(600); }
  await p.locator('.greet').waitFor({ timeout: 4000 }); who.name = await p.evaluate(() => window.realm.near.name); await p.keyboard.press('KeyT'); await p.locator('.talk p', { hasText: 'chưa gặp nhau' }).waitFor({ timeout: 4000 }); check('a resident greets a stranger', true, who.name); await shot('hello');
  await p.getByRole('button', { name: 'Ở đâu đang tuyển người?' }).click(); await p.locator('.talk p', { hasText: 'RC một ca' }).waitFor({ timeout: 4000 }); await shot('talk'); check('answers with an open job', true, await p.locator('.talk p').textContent());
  await p.getByRole('button', { name: 'Gần đây có đất bán không?' }).click(); await p.locator('.talk p', { hasText: 'người ta rao' }).waitFor({ timeout: 4000 }); check('knows land for sale', true, await p.locator('.talk p').textContent());
  await p.getByRole('button', { name: 'Chỉ đường tới đó' }).click(); await p.locator('.map p', { hasText: 'còn' }).waitFor({ timeout: 3000 }); check('shows the way', !await p.locator('.talk').count(), await p.locator('.map p').textContent());
}, 'cafe');
