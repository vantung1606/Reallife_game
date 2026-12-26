// Reading a plain model file: triangles of all meshes in the space of the scene, y up.
import { readFileSync } from 'node:fs';
const SIZE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
export function readGlb(path) {
  const b = readFileSync(path), n = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
  const read = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = SIZE[a.componentType], k = PARTS[a.type], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? T.BYTES_PER_ELEMENT * k, out = new Float32Array(a.count * k), big = a.componentType === 5125 ? new Uint32Array(a.count * k) : out; for (let q = 0; q < a.count; q++) { const s = bin.buffer.slice(bin.byteOffset + at + q * step, bin.byteOffset + at + q * step + T.BYTES_PER_ELEMENT * k), t = new T(s); for (let c = 0; c < k; c++) big[q * k + c] = t[c]; } return big; };
  const mul = (a, c) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * c[j * 4 + k]; return o; }, one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const local = d => { if (d.matrix) return d.matrix; const [x, y, z, w] = d.rotation ?? [0, 0, 0, 1], s = d.scale ?? [1, 1, 1], t = d.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };
  const parts = [], visit = (i, m) => {
    const d = json.nodes[i], w = mul(m, local(d)); if (d.mesh !== undefined) for (const p of json.meshes[d.mesh].primitives) {
      const pos = read(p.attributes.POSITION), out = new Float32Array(pos.length); for (let q = 0; q < pos.length; q += 3) for (let c = 0; c < 3; c++) out[q + c] = w[c] * pos[q] + w[4 + c] * pos[q + 1] + w[8 + c] * pos[q + 2] + w[12 + c];
      parts.push({ name: d.name ?? json.meshes[d.mesh].name, position: out, index: p.indices === undefined ? Uint32Array.from({ length: pos.length / 3 }, (_, k) => k) : Uint32Array.from(read(p.indices)), uv: p.attributes.TEXCOORD_0 === undefined ? null : read(p.attributes.TEXCOORD_0), material: p.material });
    }
    for (const c of d.children ?? []) visit(c, w);
  };
  for (const r of json.scenes[json.scene ?? 0].nodes) visit(r, one); return { json, parts, image: i => { const v = json.bufferViews[json.images[i].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); } };
}
/** Joins corners that lie in the same place. */
export function weld(position, index, eps = 1e-5) {
  const seen = new Map(), map = new Uint32Array(position.length / 3), out = []; for (let i = 0; i < map.length; i++) { const k = `${Math.round(position[i * 3] / eps)},${Math.round(position[i * 3 + 1] / eps)},${Math.round(position[i * 3 + 2] / eps)}`; let j = seen.get(k); if (j === undefined) { seen.set(k, j = out.length / 3); out.push(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]); } map[i] = j; }
  const faces = []; for (let i = 0; i < index.length; i += 3) { const a = map[index[i]], b = map[index[i + 1]], c = map[index[i + 2]]; if (a !== b && b !== c && a !== c) faces.push(a, b, c); } return { position: Float32Array.from(out), index: Uint32Array.from(faces) };
}
