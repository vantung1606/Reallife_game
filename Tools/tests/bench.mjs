// Measures the running game: frame times (average, 1% low, worst), work on the processor per frame, draw calls, triangles, memory and loading time.
// Usage: node Tools/tests/bench.mjs <result.json> [chrome|msedge] [desktop|phone] [preset] [place,place…]
// Start the server with -Weather clear -Festival music -Hour 18 for the evening scene with a crowd.
import { writeFileSync } from 'node:fs';
import { place, play } from './player.mjs';
const [file, channel, screen, preset = 'medium', only] = process.argv.slice(2), { p, join, leave, enter, run } = await play(file.replace(/\.json$/, '-'), channel, screen), out = { preset, screen: screen ?? 'desktop', scenes: {} };
await p.addInitScript(q => { localStorage.setItem('realm.quality', q); performance.mark('begin'); }, preset);
const seconds = Number(process.env.SECONDS_EACH ?? 12);
async function measure(name) {
  await p.waitForTimeout(6000);
  const r = await p.evaluate(async s => {
    const g = window.realm, frame = g.frame; let cpu = 0, n = 0; const calls = []; g.frame = t => { const a = performance.now(); frame.call(g, t); cpu += performance.now() - a; n++; calls.push(g.diagnostics.calls); };
    const times = await new Promise(done => { const list = []; let last = 0; const step = t => { if (last) list.push(t - last); last = t; if (list.reduce((a, b) => a + b, 0) > s * 1000) done(list); else requestAnimationFrame(step); }; requestAnimationFrame(step); }); delete g.frame;
    const sorted = times.toSorted((a, b) => b - a), sum = a => a.reduce((x, y) => x + y, 0), worst = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 100))), d = g.diagnostics;
    return { fps: 1000 * times.length / sum(times), low1: 1000 * worst.length / sum(worst), median: sorted[sorted.length >> 1], worst: sorted[0], hitches: times.filter(t => t > 60).length, cpu: cpu / n, calls: Math.round(sum(calls) / calls.length), triangles: d.triangles ?? g.renderer.info.render.triangles, ratio: d.ratio, heapMb: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null, geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures };
  }, seconds);
  for (const k in r) if (typeof r[k] === 'number') r[k] = Math.round(r[k] * 10) / 10; out.scenes[name] = r; console.log(name.padEnd(9), JSON.stringify(r));
}
const go = async (name, x, z, hour, view) => { await leave(); place(name, x, z); const t = Date.now(); await enter(); out.enterMs ??= Date.now() - t; await p.evaluate(([h, v]) => { const g = window.realm; g.hour = h; Object.assign(g.view, v); }, [hour, view]); };
/** Five against five, with the player in the middle of it. */
const kickOff = async hour => { const s = await p.evaluate(() => window.realm.map.sports.stations.find(q => q.action === 'play' && q.pitch === 0)); await go(who, s.x, s.z + 1, hour, {}); await p.waitForTimeout(1500); await p.evaluate(() => window.realm.football.open(0, 'ai')); await p.waitForFunction(() => window.realm.football.room, null, { timeout: 9000 }); await p.evaluate(() => window.realm.football.start()); await p.waitForFunction(() => window.realm.football.me, null, { timeout: 9000 }); }; let who = '';
await run(async name => {
  who = name; out.gpu = await p.evaluate(() => { const gl = window.realm.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }); console.log(out.gpu);
  const lots = await p.evaluate(() => { const g = window.realm, of = k => { const l = g.map.lots.find(l => l.kind === k && l.building), f = l.building.footprint; return [(f.x0 + f.x1) / 2 + 8, l.building.facing > 0 ? l.bounds.z1 + 2 : l.bounds.z0 - 2]; }; return { mall: of('mall'), fair: g.festival?.now?.place }; });
  const scenes = {
    home: async () => {}, centre: () => go(name, ...lots.mall, 13, { yaw: Math.PI / 2, pitch: 0.12, distance: 5 }), night: () => go(name, ...lots.mall, 20, { yaw: Math.PI / 2, pitch: 0.12, distance: 5 }),
    crowd: () => lots.fair && go(name, lots.fair.x + 4, lots.fair.z + Math.cos(lots.fair.yaw) * 9, 20.5, { yaw: Math.cos(lots.fair.yaw) > 0 ? 0 : Math.PI, pitch: 0.12, distance: 5 }),
    sky: async () => { await go(name, ...lots.mall, 13, {}); await p.evaluate(() => window.realm.watch('sky')); await p.waitForTimeout(3000); },
    ground: () => go(name, 51, -14, 13, { yaw: 0, pitch: 0.12, distance: 5 }), match: () => kickOff(13), floodlit: () => kickOff(20.5)
  };
  for (const [k, scene] of Object.entries(scenes)) if (!only || only.split(',').includes(k)) { await scene(); await measure(k); if (await p.evaluate(() => !!window.realm.football?.me)) { await p.evaluate(() => window.realm.football.leave()); await p.waitForFunction(() => !window.realm.football.me, null, { timeout: 9000 }); await p.waitForTimeout(800); const x = p.locator('.match-end button', { hasText: 'Đóng' }); if (await x.count()) await x.click(); } }
  out.loading = await p.evaluate(() => { const r = performance.getEntriesByType('resource'); return { requests: r.length, megabytes: Math.round(r.reduce((a, e) => a + e.transferSize, 0) / 104857.6) / 10 }; });
  writeFileSync(file, JSON.stringify(out, null, 1));
});
