// One piece of a person (body, hair, a garment) in three grades of detail, packed small. Read by WebClient/src/people/parts.ts.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BONES } from './body.mjs';
import { clamp } from './field.mjs';
const { MeshoptSimplifier, MeshoptEncoder } = await import(new URL('index.js', 'file:///' + createRequire(new URL('../../../WebClient/package.json', import.meta.url)).resolve('meshoptimizer').replaceAll('\\', '/')).href).catch(() => import('file:///' + createRequire(new URL('../../../WebClient/package.json', import.meta.url)).resolve('meshoptimizer').replaceAll('\\', '/')));
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
/** What something is made of; the shader draws each kind in its own way. */
export const KIND = { skin: 0, face: 1, hair: 2, cotton: 3, knit: 4, denim: 5, leather: 6, rubber: 7, metal: 8, straw: 9, glass: 10, plush: 11, satin: 12, wood: 13, wool: 14, velvet: 15, silk: 16, sequin: 17 };
export const LEVELS = 3, POINT = 16000, PLACE = 4096;

/** Fewer triangles with the same outline; corners stay where they are. */
export function simplify({ position, normal, index }, target, error = 0.02, weight = 0.35) {
  if (index.length / 3 <= target) return index; const [out] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, normal, 3, [weight, weight, weight], null, Math.floor(target) * 3, error, []); return out;
}
/** Keeps only the corners a list of triangles needs, in the order in which they are drawn. */
export function compact(m, index) {
  const order = Uint32Array.from(index), [remap, unique] = MeshoptEncoder.reorderMesh(order, true, true), out = { index: order };
  for (const [key, a] of Object.entries(m)) { if (key === 'index' || !a?.length) continue; const k = a.length / (m.position.length / 3), b = new a.constructor(unique * k); for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < k; c++) b[remap[i] * k + c] = a[i * k + c]; out[key] = b; } return out;
}
/** Four strongest bones per corner. */
export function strongest(w, bones = BONES.length) {
  const n = w.length / bones, joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const l = []; for (let b = 0; b < bones; b++) if (w[i * bones + b] > 0.004) l.push([w[i * bones + b], b]); l.sort((a, b) => b[0] - a[0]); l.length = Math.min(4, l.length); const sum = l.reduce((s, q) => s + q[0], 0) || 1; let left = 255; l.forEach(([v, b], k) => { const q = k === l.length - 1 ? left : Math.min(left, Math.round(v / sum * 255)); joints[i * 4 + k] = b; weights[i * 4 + k] = q; left -= q; }); if (left > 0) weights[i * 4] += left; } return { joints, weights };
}
/** How much light reaches a corner: looks a little way out along the normal. */
export function shade(m, distance, { reach = 0.09, power = 1.1 } = {}) {
  const n = m.position.length / 3, out = new Uint8Array(n); for (let i = 0; i < n; i++) { let s = 0, k = 1, all = 0; for (let q = 1; q <= 5; q++) { const l = reach * q / 5, d = distance([0, 1, 2].map(c => m.position[i * 3 + c] + m.normal[i * 3 + c] * l)); s += k * clamp((l - d) / l, 0, 1.4); all += k; k *= 0.72; } out[i] = Math.round(255 * clamp(1 - s / all * power, 0.12, 1)); } return out;
}

export class Part {
  /** pieces: { mesh, kind, slot, uv, weights, light, region } */
  constructor(name) { this.name = name; this.pieces = []; }
  /** targets: triangles in each grade. slot: which colour of the thing. weightsOf: strength of every bone at a place. */
  add(m, { kind, slot = 0, uv = null, weightsOf = null, w = null, light = null, targets, error, region = null }) {
    const n = m.position.length / 3, full = w ?? (() => { const B = BONES.length, a = new Float32Array(n * B); for (let i = 0; i < n; i++) a.set(weightsOf([m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]]), i * B); return a; })();
    const place = new Float32Array(n * 2); if (uv) { if (typeof uv === 'function') for (let i = 0; i < n; i++) place.set(uv([m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]]), i * 2); else place.set(uv); }
    const whole = { position: m.position, normal: m.normal, uv: place, light: light ?? new Uint8Array(n).fill(255), ...strongest(full) }; let index = m.index; const levels = targets.map((t, l) => { index = t ? simplify({ ...m, index }, t, (error ?? 0.004) * (1 + l * 4)) : new Uint32Array(0); return index.length ? compact(whole, index) : null; });
    this.pieces.push({ kind, slot, region, levels }); return this;
  }
  /** Bytes of a file with some of the grades. */
  pack(from, to) {
    const head = { name: this.name, ...this.more, first: from, levels: [] }, chunks = []; let at = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, from = at; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; return from; };
    for (let l = from; l < to; l++) {
      const own = this.pieces.map(p => ({ ...p, m: p.levels[l] })).filter(p => p.m), points = own.reduce((s, p) => s + p.m.position.length / 3, 0), faces = own.reduce((s, p) => s + p.m.index.length, 0), pos = new Int16Array(points * 3), nor = new Int8Array(points * 4), what = new Uint8Array(points * 2), uv = new Int16Array(points * 2), jo = new Uint8Array(points * 4), we = new Uint8Array(points * 4), idx = new Uint16Array(faces), regions = []; let v = 0, f = 0; if (points > 65535) throw Error(`${this.name}: too many corners`);
      for (const { m, kind, slot, region } of own) {
        const n = m.position.length / 3; for (let i = 0; i < n * 3; i++) pos[v * 3 + i] = Math.round(clamp(m.position[i] * POINT, -32767, 32767)); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) nor[(v + i) * 4 + c] = Math.round(m.normal[i * 3 + c] * 127); nor[(v + i) * 4 + 3] = (m.light[i] >> 1); what[(v + i) * 2] = kind; what[(v + i) * 2 + 1] = slot; uv[(v + i) * 2] = Math.round(clamp(m.uv[i * 2] * PLACE, -32767, 32767)); uv[(v + i) * 2 + 1] = Math.round(clamp(m.uv[i * 2 + 1] * PLACE, -32767, 32767)); } jo.set(m.joints, v * 4); we.set(m.weights, v * 4);
        if (region) { const order = [...new Set(region.names)], by = order.map(() => []); for (let i = 0; i < m.index.length; i += 3) by[order.indexOf(region.of([0, 1, 2].map(c => (m.position[m.index[i] * 3 + c] + m.position[m.index[i + 1] * 3 + c] + m.position[m.index[i + 2] * 3 + c]) / 3)))].push(m.index[i], m.index[i + 1], m.index[i + 2]); order.forEach((name, k) => { regions.push([name, f, by[k].length]); for (const q of by[k]) idx[f++] = v + q; }); } else for (const q of m.index) idx[f++] = v + q; v += n;
      }
      head.levels.push({ points, faces, position: put(pos), normal: put(nor), what: put(what), uv: put(uv), joints: put(jo), weights: put(we), index: put(idx), ...(regions.length && { regions }) });
    }
    const json = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (json.length + 4) % 4) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(json.length + pad.length); return Buffer.concat([size, json, pad, ...chunks]);
  }
  /** Two files: the finest grade by itself, for the creator and for people close by, and the others. */
  write(dir) { const near = this.pack(0, 1), b = this.pack(1, LEVELS); writeFileSync(`${dir}/${this.name}.near.bin`, near); writeFileSync(`${dir}/${this.name}.bin`, b); return `${this.name} ${(near.length / 1024).toFixed(0)} + ${(b.length / 1024).toFixed(0)} KB, ${[0, 1, 2].map(l => this.pieces.reduce((s, p) => s + (p.levels[l]?.index.length ?? 0) / 3, 0)).join(' / ')} triangles`; }
}
