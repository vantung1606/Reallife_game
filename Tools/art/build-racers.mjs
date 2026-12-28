// Builds WebClient/public/assets/world/racers.bin from src/racing/shapes.ts: racing cars, wings, wheels and brakes in two levels of detail.
// Usage: node Tools/art/build-racers.mjs
import { lighter, source, Store } from './mesh.mjs';
const server = await source(), { RACERS, wing, racingWheel, brake } = await server.ssrLoadModule('/src/racing/shapes.ts'), { LOOK } = await server.ssrLoadModule('/src/world/cars/shell.ts');
const KEPT = new Set(['led', 'glow', 'number'].map(k => LOOK[k].id)), out = new Store(), cars = [], two = (p, near, far, error = 0.02) => { const m = p.weld(); return [lighter(m, near, 0.0012, KEPT), lighter(m, far, error, KEPT)]; }, count = m => m.index.length / 3;
for (const [name, make] of Object.entries(RACERS)) {
  const r = make(), parts = { paint: two(r.paint, 0.8, 0.22), trim: two(r.trim, 0.7, 0.2), glass: two(r.glass, 0.8, 0.3) }; console.log(name.padEnd(8), Object.entries(parts).map(([k, [a, b]]) => `${k} ${count(a)}/${count(b)}`).join('  '));
  cars.push({ name, axles: r.axles, radius: r.radius, track: r.track, driver: r.driver, lean: r.lean, wing: r.wing, pipes: r.pipes, eye: r.eye, hood: r.hood, levels: [0, 1].map(l => Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, out.store(p[l])]))) });
}
const pair = (p, near, far) => two(p, near, far, 0.03).map(m => out.store(m)), wings = [1, 2, 3].map(k => pair(wing(k), 1, 0.5)), wheels = [0, 1, 2, 3].map(k => pair(racingWheel(k), 0.9, 0.3)), brakes = pair(brake(), 0.8, 0.3); await server.close(); out.write('racers.bin', { cars, wings, wheels, brakes });
