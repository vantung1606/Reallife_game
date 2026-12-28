import { BufferAttribute, BufferGeometry, Color, Sphere, Vector3 } from 'three';
import type { Part, Shape } from './parts';

/** A color of a piece and, for cloth, a second one in a pattern. */
export interface Paint { color: string; second?: string; pattern?: number }
export interface Piece { part: Part; /** One for each colored part of the thing. */ paints: Paint[]; /** Moves corners before they are joined, such as hair under a hat; null leaves a corner out with all its triangles. */ fit?: (p: Vector3) => boolean }
/** Moves every corner of body, hair and clothes in the same way, so that nothing shows through. */
export type Build = (p: Vector3, joints: Uint8Array, weights: Uint8Array, at: number) => void;

const bytes = (hex: string) => { const c = new Color().setStyle(hex); c.convertLinearToSRGB(); return [c.r, c.g, c.b].map(v => Math.round(v * 255)); };
/** One mesh out of all the pieces of a person. hidden: parts of the skin that clothes cover. */
export function assemble(pieces: Piece[], level: number, hidden: ReadonlySet<string>, build: Build | null): BufferGeometry {
  const own = pieces.map(p => ({ ...p, shape: p.part.levels[Math.min(level, p.part.levels.length - 1)] })).filter(p => p.shape?.points), points = own.reduce((n, p) => n + p.shape.points, 0);
  const position = new Float32Array(points * 3), rest = new Float32Array(points * 3), normal = new Int8Array(points * 4), paint = new Uint8Array(points * 4), paint2 = new Uint8Array(points * 4), stuff = new Uint8Array(points * 2), place = new Float32Array(points * 2), joints = new Uint8Array(points * 4), weights = new Uint8Array(points * 4), index: number[] = [], v = new Vector3(); let at = 0;
  for (const { shape: s, paints, fit } of own) {
    const first = paints.map(p => bytes(p.color)), second = paints.map(p => bytes(p.second ?? p.color)), gone = fit ? new Uint8Array(s.points) : null;
    for (let i = 0; i < s.points; i++) {
      const o = at + i, slot = Math.min(s.what[i * 2 + 1], paints.length - 1); v.fromArray(s.position, i * 3); v.toArray(rest, o * 3); if (fit && !fit(v)) gone![i] = 1; build?.(v, s.joints, s.weights, i * 4); v.toArray(position, o * 3);
      paint.set(first[slot], o * 4); paint[o * 4 + 3] = 255; paint2.set(second[slot], o * 4); paint2[o * 4 + 3] = paints[slot].pattern ?? 0; stuff[o * 2] = s.what[i * 2]; stuff[o * 2 + 1] = Math.min(255, s.normal[i * 4 + 3] * 2 + 1);
    }
    normal.set(s.normal, at * 4); place.set(s.uv, at * 2); joints.set(s.joints, at * 4); weights.set(s.weights, at * 4); triangles(s, hidden, gone, at, index); at += s.points;
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('rest', new BufferAttribute(rest, 3)); g.setAttribute('normal', new BufferAttribute(normal, 4, true)); g.setAttribute('paint', new BufferAttribute(paint, 4, true)); g.setAttribute('paint2', new BufferAttribute(paint2, 4, true)); g.setAttribute('stuff', new BufferAttribute(new Float32Array(stuff.length).map((_, i) => (i % 2 ? stuff[i] / 255 : stuff[i])), 2)); g.setAttribute('place', new BufferAttribute(place, 2)); g.setAttribute('skinIndex', new BufferAttribute(joints, 4)); g.setAttribute('skinWeight', new BufferAttribute(weights, 4, true));
  g.setIndex(points > 65535 ? new BufferAttribute(Uint32Array.from(index), 1) : new BufferAttribute(Uint16Array.from(index), 1)); g.boundingSphere = new Sphere(new Vector3(0, 0.75, 0), 1.3); return g;
}
function triangles(s: Shape, hidden: ReadonlySet<string>, gone: Uint8Array | null, at: number, out: number[]) {
  const take = (from: number, n: number) => { for (let i = from; i < from + n; i += 3) { const a = s.index[i], b = s.index[i + 1], c = s.index[i + 2]; if (gone && gone[a] && gone[b] && gone[c]) continue; /* a triangle across the line stays, or a hole would open under the edge of a shirt */ out.push(at + a, at + b, at + c); } };
  if (s.regions) for (const [name, from, n] of s.regions) { if (!hidden.has(name)) take(from, n); } else take(0, s.index.length);
}
