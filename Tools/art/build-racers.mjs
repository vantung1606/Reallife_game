// Builds WebClient/public/assets/world/racers.bin from src/racing/shapes.ts: racing cars, wings, wheels and brakes in two levels of detail.
// Usage: node Tools/art/build-racers.mjs
import { lighter, source, Store } from './mesh.mjs';
const server = await source(), { RACERS, wing, charm, racingWheel, brake } = await server.ssrLoadModule('/src/racing/shapes.ts'), { LOOK } = await server.ssrLoadModule('/src/world/cars/shell.ts');
const KEPT = new Set(['led', 'glow', 'number', 'gloss', 'head', 'chrome'].map(k => LOOK[k].id)), FAR = new Set([LOOK.led.id, LOOK.glow.id]), out = new Store(), cars = [], two = (p, near, far, error = 0.02) => { const m = p.weld(); return [lighter(m, near, 0.0012, KEPT), lighter(m, far, error, FAR)]; }, count = m => m.index.length / 3;
for (const [name, make] of Object.entries(RACERS)) {
  const r = make(), parts = { paint: two(r.paint, 0.5, 0.15), trim: two(r.trim, 0.5, 0.13), glass: two(r.glass, 0.5, 0.2) }; console.log(name.padEnd(8), Object.entries(parts).map(([k, [a, b]]) => `${k} ${count(a)}/${count(b)}`).join('  '));
  cars.push({ name, axles: r.axles, radius: r.radius, track: r.track, driver: r.driver, lean: r.lean, wing: r.wing, charm: r.charm, line: r.line, pipes: r.pipes, eye: r.eye, hood: r.hood, levels: [0, 1].map(l => Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, out.store(p[l])]))) });
}
const pair = (p, near, far) => two(p, near, far, 0.03).map(m => out.store(m)), wings = [1, 2, 3].map(k => pair(wing(k), 1, 0.5))  , charms = [1, 2, 3, 4, 5].map(k => pair(charm(k), 1, 0.4)), wheels = [0, 1, 2, 3].map(k => pair(racingWheel(k), 0.5, 0.12)), brakes = pair(brake(), 0.8, 0.3); await server.close(); out.write('racers.bin', { cars, wings, charms, wheels, brakes });
