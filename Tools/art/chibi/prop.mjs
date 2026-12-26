// What things that nobody wears have in common: several shapes in one file, written like the pieces of a person.
import { BONES } from './body.mjs';
import { clamp, smooth } from './field.mjs';
import { mesh } from './nets.mjs';
import { compact, KIND, Part, shade, strongest } from './part.mjs';

const none = () => { const w = new Float32Array(BONES.length); w[0] = 1; return w; };
export const spin = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c]; };
export class Prop {
  constructor(name, folder) { this.name = name; this.folder = folder; this.list = []; this.made = []; }
  add(f, from, to, { size = 0.008, kind = KIND.wood, slot = 0, faces = [800, 260, 80], error = 0.004, uv = p => [p[0], p[1]], tone = 1, reach = 0.09 } = {}) { this.list.push({ m: mesh(f, from, to, size), f, from, to, kind, slot, faces, error, uv, tone, reach }); return this; }
  /** A shape that is given corner by corner, once for each grade: { position, normal, light, index }. */
  direct(levels, { kind = KIND.wood, slot = 0 } = {}) { this.made.push({ kind, slot, levels }); return this; }
  write() {
    const part = new Part(this.name), near = p => { let d = Math.max(0, p[1]) + 0.004; for (const { f, from, to } of this.list) if (p.every((v, c) => v > from[c] - 0.01 && v < to[c] + 0.01)) d = Math.min(d, f(p)); return d; };
    for (const q of this.list) { const n = q.m.position.length / 3; if (!n) throw Error(`${this.name}: empty`); const w = new Float32Array(n * BONES.length); for (let i = 0; i < n; i++) w.set(none(), i * BONES.length); part.add(q.m, { kind: q.kind, slot: q.slot, w, targets: q.faces, error: q.error, uv: q.uv, light: shade(q.m, near, { reach: q.reach, power: 0.95 }).map(v => v * q.tone) }); }
    for (const { kind, slot, levels } of this.made) part.pieces.push({ kind, slot, region: null, levels: levels.map(m => { const n = m.position.length / 3, w = new Float32Array(n * BONES.length); for (let i = 0; i < n; i++) w.set(none(), i * BONES.length); return compact({ position: m.position, normal: m.normal, uv: new Float32Array(n * 2), light: m.light, ...strongest(w) }, m.index); }) });
    console.log(part.write(this.folder));
  }
}
/** Rounded lumps, as leaves drawn with a thick brush. size: of one lump. */
export function lumps(p, size, seed = 0) {
  const x = p[0] / size + seed, y = p[1] / size, z = p[2] / size, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9; const h = (u, v, w, s) => { let n = Math.imul(u + s * 57, 374761393) ^ Math.imul(v, 668265263) ^ Math.imul(w, 2147483646); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) { const c = [i + u, j + v, k + w], d = Math.hypot(c[0] + 0.2 + 0.6 * h(...c, 1) - x, c[1] + 0.2 + 0.6 * h(...c, 2) - y, c[2] + 0.2 + 0.6 * h(...c, 3) - z); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(clamp(1 - a * a * 0.95)) * 0.75 + 0.25 * smooth(0, 0.35, b - a);
}
