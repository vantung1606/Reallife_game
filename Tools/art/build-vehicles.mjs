// Builds WebClient/public/assets/world/vehicles.bin from src/world/cars: every vehicle in two levels of detail.
// Usage: node Tools/art/build-vehicles.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../WebClient/', import.meta.url)), require = createRequire(root + 'package.json'), load = n => import(pathToFileURL(require.resolve(n)));
const { createServer } = await load('vite'), { MeshoptSimplifier } = await import(new URL('../../WebClient/node_modules/meshoptimizer/index.js', import.meta.url)); await MeshoptSimplifier.ready;
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } }), { BODIES } = await server.ssrLoadModule('/src/world/cars/bodies.ts'), { LOOK } = await server.ssrLoadModule('/src/world/cars/shell.ts');
/** Lamps lie millimetres above the lacquer; moving their corners would sink them. */
const KEPT = new Set(['head', 'tail', 'left', 'right', 'reverse'].map(k => LOOK[k].id));
/** Share of the triangles kept on the street level. */
const KEEP = { paint: 0.24, trim: 0.27, glass: 0.4, wheel: 0.3 };

function lighter(m, share, error = 0.02) {
  const lock = Uint8Array.from(m.look, l => KEPT.has(l) ? 1 : 0);
  const n = new Float32Array(m.look.length * 3); for (let i = 0; i < n.length; i++) n[i] = m.normal[i] / 127;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(m.index, m.position, 3, n, 3, [0.5, 0.5, 0.5], lock, Math.floor(m.index.length * share / 3) * 3, error, ['Prune']);
  // The dots of the bus's sign are too small for the simplifier, so they are taken over as they are.
  const dots = m.index.filter(i => m.look[i] === LOOK.sign.id), rest = index.filter(i => m.look[i] !== LOOK.sign.id); return pack({ ...m, index: Uint32Array.from([...rest, ...dots]) });
}
/** Drops vertices nobody uses and puts the others in the order of use. */
function pack(m) {
  const to = new Map(), index = Uint16Array.from(m.index, i => { let k = to.get(i); if (k === undefined) to.set(i, k = to.size); return k; }); if (to.size > 65535) throw new Error('Too many vertices for one mesh');
  const position = new Float32Array(to.size * 3), normal = new Int8Array(to.size * 4), look = new Uint8Array(to.size); for (const [from, k] of to) { position.set(m.position.subarray(from * 3, from * 3 + 3), k * 3); normal.set(m.normal.subarray(from * 3, from * 3 + 3), k * 4); look[k] = m.look[from]; } return { position, normal, look, index };
}
const models = [], chunks = []; let at = 0;
const store = m => { const parts = [m.position, m.normal, m.index, m.look].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)), size = parts.reduce((s, p) => s + p.length, 0), entry = { vertices: m.look.length, indices: m.index.length, at }; chunks.push(...parts, Buffer.alloc((4 - size % 4) % 4)); at += size + (4 - size % 4) % 4; return entry; };
for (const [name, make] of Object.entries(BODIES)) {
  const { body, wheel } = make(), whole = Object.fromEntries(Object.entries({ paint: body.paint, trim: body.trim, glass: body.glass, wheel }).map(([k, p]) => [k, p.weld()])), near = Object.fromEntries(Object.entries(whole).map(([k, m]) => [k, lighter(m, 0.5, 0.0015)])), far = Object.fromEntries(Object.entries(whole).map(([k, m]) => [k, lighter(m, KEEP[k] * (name === 'bus' ? 0.8 : 1))]));
  const total = l => Object.entries(l).reduce((s, [k, m]) => s + m.index.length / 3 * (k === 'wheel' ? 4 : 1), 0); console.log(name.padEnd(6), total(near), '->', total(far), 'triangles');
  models.push({ name, wheels: body.axles.flatMap(z => [-1, 1].map(s => ({ x: s * body.track, z, radius: body.radius }))), plates: body.plates, driver: body.driver, lean: body.lean, levels: [near, far].map(l => Object.fromEntries(Object.entries(l).map(([k, m]) => [k, store(m)]))) });
}
await server.close(); let header = Buffer.from(JSON.stringify({ models })); header = Buffer.concat([header, Buffer.alloc((4 - header.length % 4) % 4, 32)]); const size = Buffer.alloc(4); size.writeUInt32LE(header.length); const file = Buffer.concat([size, header, ...chunks]); writeFileSync(root + 'public/assets/world/vehicles.bin', file); console.log((file.length / 1e6).toFixed(2), 'MB');
