// What build-vehicles.mjs and build-racers.mjs share: lighter forms of a mesh, and the file the game loads (a JSON header, then positions, normals, indices and looks of every mesh).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
export const root = fileURLToPath(new URL('../../WebClient/', import.meta.url)); const require = createRequire(root + 'package.json'), load = n => import(pathToFileURL(require.resolve(n)));
const { MeshoptSimplifier } = await import(new URL('../../WebClient/node_modules/meshoptimizer/index.js', import.meta.url)); await MeshoptSimplifier.ready;
/** The game's own modules, read through Vite. */
export async function source() { const { createServer } = await load('vite'); return createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } }); }
/** kept: looks whose corners do not move. whole: looks that are too small for the simplifier and taken over as they are. */
export function lighter(m, share, error, kept, whole = -1) {
  const lock = Uint8Array.from(m.look, l => kept.has(l) ? 1 : 0), n = new Float32Array(m.look.length * 3); for (let i = 0; i < n.length; i++) n[i] = m.normal[i] / 127;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(m.index, m.position, 3, n, 3, [0.5, 0.5, 0.5], lock, Math.floor(m.index.length * share / 3) * 3, error, ['Prune']), dots = m.index.filter(i => m.look[i] === whole), rest = index.filter(i => m.look[i] !== whole); return pack({ ...m, index: Uint32Array.from([...rest, ...dots]) });
}
/** Drops vertices nobody uses and puts the others in the order of use. */
export function pack(m) {
  const to = new Map(), index = Uint16Array.from(m.index, i => { let k = to.get(i); if (k === undefined) to.set(i, k = to.size); return k; }); if (to.size > 65535) throw new Error('Too many vertices for one mesh');
  const position = new Float32Array(to.size * 3), normal = new Int8Array(to.size * 4), look = new Uint8Array(to.size); for (const [from, k] of to) { position.set(m.position.subarray(from * 3, from * 3 + 3), k * 3); normal.set(m.normal.subarray(from * 3, from * 3 + 3), k * 4); look[k] = m.look[from]; } return { position, normal, look, index };
}
/** Collects meshes; store gives the entry for the header. */
export class Store {
  chunks = []; at = 0;
  store(m) { const parts = [m.position, m.normal, m.index, m.look].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)), size = parts.reduce((s, p) => s + p.length, 0), pad = (4 - size % 4) % 4, entry = { vertices: m.look.length, indices: m.index.length, at: this.at }; this.chunks.push(...parts, Buffer.alloc(pad)); this.at += size + pad; return entry; }
  write(name, head) { let header = Buffer.from(JSON.stringify(head)); header = Buffer.concat([header, Buffer.alloc((4 - header.length % 4) % 4, 32)]); const size = Buffer.alloc(4); size.writeUInt32LE(header.length); const file = Buffer.concat([size, header, ...this.chunks]); writeFileSync(root + 'public/assets/world/' + name, file); console.log((file.length / 1e6).toFixed(2), 'MB'); }
}
