// Builds WebClient/public/assets/world/vehicles.bin from src/world/cars: every vehicle in two levels of detail.
// Usage: node Tools/art/build-vehicles.mjs
import { lighter, source, Store } from './mesh.mjs';
const server = await source(), { BODIES } = await server.ssrLoadModule('/src/world/cars/bodies.ts'), { LOOK } = await server.ssrLoadModule('/src/world/cars/shell.ts');
/** Lamps lie millimetres above the lacquer; moving their corners would sink them. */
const KEPT = new Set(['head', 'tail', 'left', 'right', 'reverse'].map(k => LOOK[k].id));
/** Share of the triangles kept on the street level. */
const KEEP = { paint: 0.24, trim: 0.27, glass: 0.4, wheel: 0.3 };
const models = [], out = new Store();
for (const [name, make] of Object.entries(BODIES)) {
  // The dots of the bus's sign are too small for the simplifier.
  const { body, wheel } = make(), whole = Object.fromEntries(Object.entries({ paint: body.paint, trim: body.trim, glass: body.glass, wheel }).map(([k, p]) => [k, p.weld()])), near = Object.fromEntries(Object.entries(whole).map(([k, m]) => [k, lighter(m, 0.5, 0.0015, KEPT, LOOK.sign.id)])), far = Object.fromEntries(Object.entries(whole).map(([k, m]) => [k, lighter(m, KEEP[k] * (name === 'bus' ? 0.8 : name === 'apex0' ? 0.85 : 1), 0.02, KEPT, LOOK.sign.id)]));
  const total = l => Object.entries(l).reduce((s, [k, m]) => s + m.index.length / 3 * (k === 'wheel' ? 4 : 1), 0); console.log(name.padEnd(6), total(near), '->', total(far), 'triangles');
  models.push({ name, wheels: body.axles.flatMap(z => [-1, 1].map(s => ({ x: s * body.track, z, radius: body.radius }))), plates: body.plates, driver: body.driver, lean: body.lean, levels: [near, far].map(l => Object.fromEntries(Object.entries(l).map(([k, m]) => [k, out.store(m)]))) });
}
await server.close(); out.write('vehicles.bin', { models });
