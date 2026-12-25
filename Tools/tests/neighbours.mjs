// The people of the city in the running game: in a park, at a crossing, in a lane, and fences that stop everybody.
// Best in the afternoon: dev.ps1 start -Hour 17.   Usage: node Tools/tests/neighbours.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const { p, check, shot, walk, leave, enter, run } = await play(...process.argv.slice(2));
const go = async (name, x, z, yaw, tilt = 0.12) => { await leave(); place(name, x, z); await enter(); await p.waitForTimeout(6500); await p.evaluate(([y, t]) => { const v = window.realm.view; v.yaw = y; v.tilt = t; }, [yaw, tilt]); await p.waitForTimeout(1200); };
/** Everybody drawn right now, followed for some seconds: the longest step, how close two came, and how they move. */
const watch = seconds => p.evaluate(s => new Promise(done => {
  const g = window.realm, was = new Map(), kinds = {}; let jump = 0, close = 9, frames = 0, most = 0; const t0 = performance.now(); let last = t0;
  const step = now => {
    const list = [...g.actors.all.values()].filter(a => a.ready && a.samples.length), dt = Math.max(0.016, (now - last) / 1000); last = now; frames++; most = Math.max(most, list.length);
    for (const a of list) { const m = a.samples.at(-1).motion; kinds[m] = (kinds[m] ?? 0) + 1; const w = was.get(a.id); if (!a.x && !a.z) continue; if (w) jump = Math.max(jump, Math.hypot(a.x - w[0], a.z - w[1]) - 2.6 * dt); was.set(a.id, [a.x, a.z]); }
    const out = list.filter(a => a.samples.at(-1).motion !== 'sit'); for (let i = 0; i < out.length; i++) for (let k = i + 1; k < out.length; k++) close = Math.min(close, Math.hypot(out[i].x - out[k].x, out[i].z - out[k].z));
    if (now - t0 < s * 1000) requestAnimationFrame(step); else done({ most, jump: +jump.toFixed(2), close: +close.toFixed(2), kinds: Object.keys(kinds).sort().join(' '), fps: Math.round(frames / s), ratio: +g.diagnostics.ratio.toFixed(2), calls: g.diagnostics.calls });
  }; requestAnimationFrame(step);
}), seconds);
/** Turns to the people nearest to eight metres away and takes a picture. */
const face = async n => { await p.evaluate(() => { const g = window.realm, me = g.player, a = [...g.actors.all.values()].filter(a => a.ready && a.x).sort((a, b) => Math.abs(Math.hypot(a.x - me.x, a.z - me.z) - 8) - Math.abs(Math.hypot(b.x - me.x, b.z - me.z) - 8))[0]; if (a) g.view.yaw = Math.atan2(me.x - a.x, me.z - a.z) + 0.25; }); await p.waitForTimeout(900); await shot(n); };
await run(async who => {
  const lake = await p.evaluate(() => window.realm.map.lakes[0]);
  await go(who, lake.x - 4, lake.z - lake.rz - 9, Math.PI); const park = await watch(6); await p.evaluate(() => { const g = window.realm, b = window.realm.map.lakes[0]; g.view.yaw = Math.atan2(g.player.x - b.x, g.player.z - (b.z - b.rz - 5)); }); await p.waitForTimeout(900); await shot('lake'); await face('park'); check('people spend the afternoon by the lake', park.most >= 3 && /sit|talk|phone|idle/.test(park.kinds), JSON.stringify(park)); check('nobody jumps', park.jump < 0.6, String(park.jump));
  const green = await p.evaluate(() => { const b = window.realm.map.lots.filter(l => l.kind === 'park').sort((a, b) => (a.bounds.x1 - a.bounds.x0) - (b.bounds.x1 - b.bounds.x0))[1].bounds; return [(b.x0 + b.x1) / 2 - 2, (b.z0 + b.z1) / 2 - 4]; }); await go(who, ...green, Math.PI); await shot('bench'); check('people meet in the small park', (await watch(3)).most >= 2);
  const corner = await p.evaluate(() => { const r = window.realm.map.roads.find(r => r.name === 'Đại lộ Nova'); return [r.x1 - 34, r.z0 + r.width / 2 + 4.6]; }); await go(who, ...corner, Math.PI * 0.5); const street = await watch(12); await face('corner'); check('the centre is busy', street.most >= 4, JSON.stringify(street)); check('nobody jumps in the street', street.jump < 0.6, String(street.jump));
  // A fence stops the player; the gate lets her in.
  const yard = await p.evaluate(() => { const g = window.realm, l = g.map.lots.find(l => l.building?.style === 'cottage' && !l.starter && l.building.facing > 0 && l.bounds.z1 < -200), f = l.building.footprint; return { gate: (f.x0 + f.x1) / 2, z: l.bounds.z1, x: (f.x0 + f.x1) / 2 + ((f.x0 + f.x1) / 2 - l.bounds.x0 > l.bounds.x1 - (f.x0 + f.x1) / 2 ? 2.6 : -2.6) }; });
  await go(who, yard.x, yard.z + 1.2, 0); const push = async () => { await p.evaluate(() => { window.realm.view.yaw = 0; }); await p.keyboard.down('KeyW'); await p.waitForTimeout(1600); await p.keyboard.up('KeyW'); await p.waitForTimeout(500); return p.evaluate(() => window.realm.player.z); };
  const stopped = await push(); await shot('fence'); check('a fence stops the player', stopped > yard.z - 0.36, (yard.z - stopped).toFixed(2)); await walk(yard.gate, yard.z + 1, 0.3); const inside = await push(); check('the gate lets her in', inside < yard.z - 1, (yard.z - inside).toFixed(2));
  check('no corrections at the fence', await p.evaluate(() => window.realm.motion.corrections) <= 2, String(await p.evaluate(() => window.realm.motion.corrections)));
});
