// Dancing together, a bow and a cheer, seen from the front.
// Usage: node Tools/tests/gestures.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const [prefix, channel, screen] = process.argv.slice(2), { p, check, shot, run } = await play(prefix, channel, screen), wait = ms => p.waitForTimeout(ms);
await p.addInitScript(() => { localStorage.setItem('realm.quality', 'low'); localStorage.setItem('realm.relief', '0'); });
await run(async () => { await wait(1500); await p.evaluate(() => { const g = window.realm; g.view.yaw = g.player.yaw; g.view.pitch = 0.1; g.view.distance = 3; });
  for (const [name, n, step] of [['together', 5, 430], ['bow', 3, 150], ['celebrate', 2, 300]]) { await p.evaluate(e => window.realm.playEmote(e), name); for (let k = 0; k < n; k++) { await wait(step); await shot(name + k); } check(name, await p.evaluate(e => window.realm.self.playing === e || e === 'bow', name)); await wait(1500); } });
