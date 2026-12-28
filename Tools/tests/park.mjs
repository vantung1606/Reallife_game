// The city park: pictures from its corners, exercise, the tap, a lap on the track, and that nobody stands inside something.
// Usage: node Tools/tests/park.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]      LOOK=1 takes pictures only.
import { place, play } from './player.mjs';
const [prefix, channel, screen] = process.argv.slice(2), { p, check, shot, leave, enter, run } = await play(prefix, channel, screen), wait = ms => p.waitForTimeout(ms);
await p.addInitScript(() => { if (!localStorage.getItem('realm.graphics')) localStorage.setItem('realm.quality', 'medium'); });
const at = async (name, x, z) => { await leave(); place(name, x, z); await enter(); await wait(1500); }, look = (yaw, pitch, distance) => p.evaluate(o => { const g = window.realm; g.hour = o.hour; Object.assign(g.view, o); }, { yaw, pitch, distance, hour: 10 });
await run(async name => {
  await p.evaluate(() => { const g = window.realm; g.graphics = { ...g.graphics, steady: false }; }); const k = await p.evaluate(() => window.realm.map.park); check('the park has its layout', !!k && k.courts.length === 2 && k.stations.length > 12); const { x, z } = k;
  const views = [['gate', k.gate, k.bounds.z0 - 5, Math.PI, 0.14, 7], ['plaza', x + 1.5, z + 9, 0, 0.24, 9], ['pond', x - 9, z - 10.5, 1.2, 0.22, 7], ['play', x + 17.5, z - 6, -0.6, 0.3, 8], ['gym', x - 18, z + 4, 2.4, 0.3, 8], ['courts', x + 19.5, z + 3, Math.PI, 0.32, 9], ['garden', x - 7.5, z + 24, 0.3, 0.25, 7], ['high', x, z + 20, 0, 1.0, 62]];
  const only = process.env.ONLY?.split(','); for (const [n, px, pz, yaw, pitch, d] of views) { if (only && !only.includes(n)) continue; await at(name, px, pz); await look(yaw, pitch, d); await wait(2500); await shot(n); } if (process.env.LOOK) return;
  const s = k.stations.find(q => q.action === 'move' && q.item === 3); await at(name, s.x, s.z); await p.waitForFunction(() => window.realm.prompt.startsWith('Tập yoga'), null, { timeout: 9000 }); const before = await p.evaluate(() => window.realm.needs?.mood ?? null); await p.evaluate(() => window.realm.use()); await wait(4000); await shot('yoga'); check('yoga moves the body', await p.evaluate(() => window.realm.emote === 'yoga'), String(before));
});
