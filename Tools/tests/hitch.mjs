// Finds what makes the picture stop: records the processor while a player arrives somewhere new and walks, and names the longest frames.
// Usage: node Tools/tests/hitch.mjs [chrome|msedge] [desktop|phone]
import { place, play } from './player.mjs';
const { p, leave, enter, run } = await play('hitch-', process.argv[2] ?? 'chrome', process.argv[3]);
await run(async name => {
  const at = await p.evaluate(() => { const g = window.realm, l = g.map.lots.find(l => l.kind === 'mall'), f = l.building.footprint; return [(f.x0 + f.x1) / 2 + 8, l.building.facing > 0 ? l.bounds.z1 + 2 : l.bounds.z0 - 2]; });
  await leave(); place(name, ...at); const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 400 });
  await p.evaluate(() => { window.gaps = []; let last = performance.now(); const step = () => { const now = performance.now(); if (now - last > 45) window.gaps.push([last, now]); last = now; requestAnimationFrame(step); }; requestAnimationFrame(step); });
  const t0 = await p.evaluate(() => performance.now()); await cdp.send('Profiler.start'); await enter(); await p.waitForTimeout(6000); await p.evaluate(() => { window.realm.view.yaw = Math.PI / 2; }); await p.keyboard.down('KeyW'); await p.waitForTimeout(20000); await p.keyboard.up('KeyW');
  const { profile } = await cdp.send('Profiler.stop'), gaps = await p.evaluate(() => window.gaps), node = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const label = n => `${n.callFrame.functionName || '(anonymous)'}@${n.callFrame.url.split('/').pop().replace(/-[\w-]{8}\.js$/, '')}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`;
  let t = 0; const samples = profile.samples.map((id, i) => ({ id, at: t0 + (t += profile.timeDeltas[i]) / 1000, dt: profile.timeDeltas[i] / 1000 })); console.log(`${gaps.length} frames over 45 ms: ${gaps.map(g => `${((g[0] - t0) / 1000).toFixed(1)}s ${Math.round(g[1] - g[0])}ms`).join(', ')}`);
  for (const [a, b] of gaps.toSorted((x, y) => y[1] - y[0] - x[1] + x[0]).slice(0, 9)) {
    const self = new Map(), total = new Map(); for (const s of samples) if (s.at >= a && s.at <= b) { self.set(label(node.get(s.id)), (self.get(label(node.get(s.id))) ?? 0) + s.dt); const seen = new Set(); for (let i = s.id; i; i = parent.get(i)) { const l = label(node.get(i)); if (!seen.has(l)) { seen.add(l); total.set(l, (total.get(l) ?? 0) + s.dt); } } }
    const top = (m, n) => [...m].toSorted((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' | '); console.log(`\n${((a - t0) / 1000).toFixed(1)}s ${Math.round(b - a)} ms\n  self  ${top(self, 6)}\n  total ${top(total, 12)}`);
  }
});
