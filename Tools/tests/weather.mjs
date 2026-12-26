// The weather in the real game: rain from the server, umbrellas, wet streets, empty parks, then every other sky for the record.
// Start the server with -Weather rain -Hour 17. Usage: node Tools/tests/weather.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const { p, check, shot, leave, enter, run } = await play(...process.argv.slice(2)), fps = async () => { await p.waitForTimeout(2500); return p.evaluate(() => { const d = window.realm.diagnostics; return `${d.fps} fps, ${d.calls} calls, ratio ${d.ratio.toFixed(2)}`; }); };
await run(async name => {
  const at = await p.evaluate(() => { const g = window.realm, l = g.map.lots.find(l => l.kind === 'mall'), f = l.building.footprint; return [(f.x0 + f.x1) / 2 + 8, l.building.facing > 0 ? l.bounds.z1 + 2 : l.bounds.z0 - 2]; });
  await leave(); place(name, ...at); await enter(); await p.waitForTimeout(3500); await p.evaluate(() => { const g = window.realm; g.view.yaw = Math.PI / 2; g.view.pitch = 0.12; g.view.distance = 5; });
  check('the server says rain and the clock shows it', await p.evaluate(() => window.realm.weather.kind) === 'rain' && /Mưa/.test(await p.locator('.sky').getAttribute('title')));
  await p.waitForFunction(() => window.realm.actors.umbrellas.object.count > 1, null, { timeout: 40000 }).catch(() => {}); const n = await p.evaluate(() => window.realm.actors.umbrellas.object.count); check('people outside carry umbrellas', n > 0, `${n}`); console.log('     rain:', await fps()); await shot('rain');
  await p.waitForTimeout(2000); const lazy = await p.evaluate(() => [...window.realm.actors.all.values()].filter(a => a.npc && a.samples.at(-1)?.motion === 'sit').length); check('nobody sits on a bench in the rain', lazy === 0, String(lazy));
  await p.evaluate(() => { const g = window.realm; g.view.distance = 3; g.view.pitch = 0.05; g.view.yaw = Math.PI * 0.85; }); await p.waitForTimeout(700); await shot('umbrella');
  for (const [kind, hour] of [['storm', 16], ['fog', 7], ['cloudy', 13], ['wind', 13], ['clear', 13], ['rain', 21]]) { await p.evaluate(([k, h]) => { const g = window.realm; g.view.yaw = Math.PI / 2; g.view.pitch = 0.12; g.view.distance = 5; g.hour = h; g.weather.set(k, true); if (k === 'storm') g.weather.next = 1e9; }, [kind, hour]); console.log(`     ${kind}:`, await fps()); await shot(kind + hour); }
  await p.evaluate(() => { window.realm.weather.set('storm', true); window.realm.weather.next = 0; }); await p.waitForFunction(() => window.realm.weather.flash > 0.3, null, { timeout: 3000 }); check('lightning lights the sky', true); await shot('flash');
}, null);
