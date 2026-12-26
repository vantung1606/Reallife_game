// Residents in the real game, by day, at dusk and at night, from two metres to twenty. For looking, and to see that nobody fails to load.
// Usage: node Tools/tests/people.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const { p, check, shot, leave, enter, run } = await play(...process.argv.slice(2));
await run(async name => {
  const at = await p.evaluate(() => { const g = window.realm, l = g.map.lots.find(l => l.kind === 'mall'), f = l.building.footprint; return [(f.x0 + f.x1) / 2 + 8, l.building.facing > 0 ? l.bounds.z1 + 2 : l.bounds.z0 - 2]; });
  await leave(); place(name, ...at); await enter(); await p.waitForTimeout(6000);
  // The camera looks at one resident after another, from in front of them.
  await p.evaluate(() => { const g = window.realm, r = g.renderer, draw = r.render.bind(r); r.render = (s, c) => { const a = window.aim, who = a && g.actors.all.get(a.id); if (who && c === g.view.camera) { const y = who.y ?? 0, t = who.yaw + a.turn; c.position.set(who.x + Math.sin(t) * a.far, y + a.high, who.z + Math.cos(t) * a.far); c.lookAt(who.x, y + a.at, who.z); c.updateMatrixWorld(); } draw(s, c); }; });
  const near = () => p.evaluate(() => { const g = window.realm; return [...g.actors.all.entries()].filter(([, a]) => a.npc).map(([id, a]) => ({ id, d: Math.hypot(a.x - g.player.x, a.z - g.player.z) })).sort((a, b) => a.d - b.d).slice(0, 12); });
  let n = 0; for (const [hour, looks] of [[9, 5], [17.6, 2], [21, 2]]) {
    await p.evaluate(h => { window.realm.hour = h; }, hour); await p.waitForTimeout(1500); const them = await near(); check(`residents around at ${hour}`, them.length > 3, `${them.length}, nearest ${them[0]?.d.toFixed(0)} m`);
    for (const t of them.slice(0, looks)) { await p.evaluate(id => { window.aim = { id, turn: 0.35, far: 4.2, high: 1.45, at: 0.95 }; }, t.id); await p.waitForTimeout(350); await shot(`p${n++}`); }
    await p.evaluate(id => { window.aim = { id, turn: 0.7, far: 11, high: 2.2, at: 1.1 }; }, them[0].id); await p.waitForTimeout(400); await shot(`far${hour}`); await p.evaluate(() => { window.aim = null; });
  }
  const d = await p.evaluate(() => { const d = window.realm.diagnostics; return { fps: d.fps, calls: d.calls, triangles: d.triangles, ratio: +d.ratio.toFixed(2) }; }); console.log('     ' + JSON.stringify(d));
});
