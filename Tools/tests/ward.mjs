// Patients lie on the beds of the hospital, on the ground floor and in the wards above.
// Usage: node Tools/tests/ward.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { writeFileSync } from 'node:fs';
import { place, play } from './player.mjs';
const { p, check, walk, leave, enter, run } = await play(process.argv[2], process.argv[3], process.argv[4]), wait = ms => p.waitForTimeout(ms);
await p.addInitScript(() => { localStorage.setItem('realm.quality', 'medium'); localStorage.setItem('realm.relief', '0'); });
await p.setViewportSize({ width: 640, height: 400 });
await run(async name => {
  const d = await p.evaluate(() => { const l = window.realm.map.lots.find(o => o.kind === 'hospital' && o.building), f = l.building.footprint, s = l.building.facing; return { x: (f.x0 + f.x1) / 2, z: (s > 0 ? f.z1 : f.z0) + s * 1.6 }; });
  await leave(); place(name, d.x, d.z); await enter(); await wait(1200); await p.evaluate(() => window.realm.use()); await p.waitForFunction(() => window.realm.room);
  const look = async (where, close) => {
    await p.waitForFunction(() => [...window.realm.actors.all.values()].some(a => a.samples.at(-1)?.motion === 'lie' && a.body.object.position.lengthSq() > 0 && a.body.object.rotation.x < -1), null, { timeout: 60000 }).catch(() => {}); await wait(1500); const seen = await p.evaluate(() => { const g = window.realm, beds = g.room.items.filter(i => i[0] === 'hospitalbed'); return [...g.actors.all.values()].filter(a => a.samples.at(-1)?.motion === 'lie' && a.body.object.visible && a.body.object.position.lengthSq() > 0).map(a => { const o = a.body.object, bed = beds.reduce((m, b) => (Math.hypot(b[1] - a.x, b[2] - a.z) < Math.hypot(m[1] - a.x, m[2] - a.z) ? b : m)); return { name: a.name, flat: o.rotation.x < -1.3, off: Math.hypot(o.position.x - bed[1], o.position.z - bed[2]), up: o.position.y, x: bed[1], z: bed[2], turn: bed[3] }; }); });
    check(`${where}: patients lie flat on their beds`, seen.length > 0 && seen.every(s => s.flat && s.off < 1.1 && s.up > 0.6), JSON.stringify(seen.map(s => [s.name, s.flat, +s.off.toFixed(2), +s.up.toFixed(2)])));
    // Close pictures from beside the first bed; the camera of the game keeps its distance to walls.
    for (const [k, s] of seen.slice(0, 2).entries()) {
      const png = await p.evaluate(s => { const g = window.realm, r = g.renderer, c = g.view.camera.clone(), a = s.turn * Math.PI / 2; r.setAnimationLoop(null); const y = s.up; c.position.set(s.x + Math.sin(a) * 1.5 + Math.cos(a) * 1.6, y + 1.3, s.z + Math.cos(a) * 1.5 - Math.sin(a) * 1.6); c.lookAt(s.x - Math.sin(a) * 0.2, y + 0.1, s.z - Math.cos(a) * 0.2); c.updateMatrixWorld(); r.render(g.world, c); const u = r.domElement.toDataURL('image/png'); r.setAnimationLoop(t => g.frame(t / 1000)); return u; }, s);
      if (process.argv[2]) writeFileSync(`${process.argv[2]}${close}-${k + 1}.png`, Buffer.from(png.split(',')[1], 'base64'));
    }
  };
  await look('ground floor', 'hall'); const lift = await p.evaluate(() => { const s = window.realm.room.stations.find(q => q.action === 'lift'); return s && { x: s.x, z: s.z }; });
  if (lift) { for (let k = 0; k < 15; k++) if (await walk(lift.x, lift.z, 0.3)) break; await p.evaluate(() => window.realm.ride(1)); check('up to a ward', await p.waitForFunction(() => window.realm.room?.floor === 1, null, { timeout: 14000 }).then(() => true, () => false)); await look('ward', 'ward'); }
});
