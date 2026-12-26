import { Group, type Material, Mesh } from 'three';
import { Builder, type V3 } from './builder';
import { shoreline } from './coast';
import { SURFACE } from './material';
import { WATER } from './river';
import { ball, COCOA, CREAM, hatRoof, HONEY } from './story';
import { mix, randomFrom, rgb, type Rgb, type WorldMap } from './types';

type Random = () => number;

const SAND = rgb(0xffe9bd), WET = rgb(0xdcb988), GRASS = rgb(0xa9d873), MEADOW = rgb(0x86c25c), CORAL = rgb(0xff7f6e), TEAL = rgb(0x58b7b4), TRUNK = rgb(0xb98a5e), LEAF = rgb(0x6dbb5a), LIGHT = rgb(0xa6dc6e);
/** Far from the sea nobody sees any of this. */
const SEEN = 900;

/** A round hill in a ring of sand. Returns how high its ground is. */
function island(b: Builder, x: number, z: number, r: number, tall: number, seed: number) {
  const wobble = (q: number) => 1 + 0.13 * Math.sin(q * 3 + seed) + 0.07 * Math.sin(q * 5 + seed * 2), rings: [number, number, Rgb][] = [[1.06, WATER - 1.4, WET], [0.99, WATER + 0.05, WET], [0.9, WATER + 0.75, SAND], [0.78, WATER + 1.35, SAND], [0.7, WATER + 2.1, GRASS], [0.5, WATER + 2 + tall * 0.55, GRASS], [0.26, WATER + 2 + tall * 0.9, MEADOW], [0.02, WATER + 2 + tall, MEADOW]], n = 30;
  b.patch(rings.map(([k, y]) => Array.from({ length: n + 1 }, (_, j) => { const q = j / n * 6.283, d = r * k * wobble(q); return [x + Math.sin(q) * d, y, z + Math.cos(q) * d] as V3; })), SURFACE.plain, i => rings[i][2]);
  return (px: number, pz: number) => { const k = Math.hypot(px - x, pz - z) / (r * wobble(Math.atan2(px - x, pz - z))); for (let i = rings.length - 2; i >= 0; i--) if (k <= rings[i][0]) { const [a, p] = rings[i], [c, s] = rings[i + 1]; return p + (s - p) * (a - k) / (a - c); } return WATER; };
}
/** A leaning palm with thick leaves. */
function palm(b: Builder, x: number, y: number, z: number, h: number, random: Random) {
  const turn = random() * 6.283, lean = h * (0.12 + random() * 0.2), at = (t: number): V3 => [x + Math.sin(turn) * lean * t * t, y - 0.3 + h * t, z + Math.cos(turn) * lean * t * t], top = at(1); b.tube([0, 0.3, 0.65, 1].map(at), [h * 0.06, h * 0.045, h * 0.036, h * 0.03], 7, SURFACE.plain, TRUNK);
  for (let k = 0; k < 9; k++) { const q = turn + k / 9 * 6.283 + random() * 0.3, l = h * (0.5 + random() * 0.12), s = Math.sin(q), c = Math.cos(q), rows = [0, 0.3, 0.65, 1].map((t, i) => { const w = l * [0.05, 0.17, 0.15, 0.01][i], o = l * t, rise = top[1] + l * (0.55 * t - 0.95 * t * t); return [-1, 0, 1].map(e => [top[0] + s * o + c * w * e, rise - Math.abs(e) * w * 0.45, top[2] + c * o - s * w * e] as V3); }), tone = mix(LEAF, LIGHT, random()); b.patch(rows.map(r => [...r].reverse()), SURFACE.plain, tone); b.patch(rows, SURFACE.plain, mix(tone, COCOA, 0.2)); }
  for (let k = 0; k < 3; k++) ball(b, top[0] + Math.sin(k * 2.1) * h * 0.05, top[1] - h * 0.03, top[2] + Math.cos(k * 2.1) * h * 0.05, h * 0.035, HONEY, SURFACE.plain, 6);
}
/** Red and white, with a lamp that shines at night. */
function lighthouse(b: Builder, x: number, y: number, z: number) {
  const bands = 5, h = 17, radius = (t: number) => 2.7 - 1.15 * t; for (let k = 0; k < bands; k++) { const a = k / bands, c = (k + 1) / bands; b.lathe(x, z, [[radius(a), y - (k ? 0 : 1) + h * a], [radius(c), y + h * c]], 18, SURFACE.plain, k % 2 ? CORAL : CREAM); }
  const top = y + h; b.lathe(x, z, [[1.6, top - 0.1], [2.3, top + 0.1], [2.35, top + 0.4], [1.2, top + 0.45]], 18, SURFACE.plain, TEAL); b.lathe(x, z, [[1.15, top + 0.4], [1.2, top + 1.2], [1.1, top + 2.3]], 14, SURFACE.lamp, rgb(0xfff0c4)); b.lathe(x, z, [[1.75, top + 2.25], [1.5, top + 2.7], [0.8, top + 3.5], [0.12, top + 3.95]], 16, SURFACE.plain, CORAL); ball(b, x, top + 4.1, z, 0.28, CREAM);
  for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283; b.tube([[x + Math.sin(q) * 2.2, top + 0.4, z + Math.cos(q) * 2.2], [x + Math.sin(q) * 2.2, top + 1.15, z + Math.cos(q) * 2.2]], [0.06, 0.06], 5, SURFACE.plain, CREAM); } b.lathe(x, z, [[2.24, top + 1.1], [2.28, top + 1.2], [2.18, top + 1.22]], 18, SURFACE.plain, CREAM);
  for (const [t, q] of [[0.3, 3.5], [0.62, 2.9]]) ball(b, x + Math.sin(q) * radius(t) * 0.93, y + h * t, z + Math.cos(q) * radius(t) * 0.93, 0.42, rgb(0x7cc4d8), SURFACE.plain, 10); b.patch([0, 1.3, 1.9, 2.2].map((dy, i) => [-1, -0.5, 0, 0.5, 1].map(e => { const w = [0.75, 0.75, 0.55, 0.05][i] * e, r = radius(dy / h) + 0.06; return [x - w, y + dy, z - Math.sqrt(r * r - w * w)] as V3; })), SURFACE.plain, HONEY);
}
/** A sailing boat that looks towards +x. */
function sailor(bright: Rgb): Builder {
  const b = new Builder(), n = 20, ring = (k: number, y: number) => Array.from({ length: n + 1 }, (_, j): V3 => { const q = j / n * 6.283, s = Math.sin(q), c = Math.cos(q), bow = Math.max(0, s); return [s * 3.1 * k + bow * bow * 0.7 * k, y + 0.42 * bow * bow * k + 0.12 * (1 - bow), Math.sign(c) * Math.abs(c) ** 0.7 * 1.12 * k * (1 - 0.25 * bow * bow)]; }), hull: [number, number, Rgb][] = [[0.5, -0.7, COCOA], [0.82, -0.15, bright], [0.94, 0.3, bright], [1, 0.62, CREAM], [1.03, 0.82, CREAM]]; for (let i = 0; i + 1 < hull.length; i++) b.patch([ring(hull[i][0], hull[i][1]), ring(hull[i + 1][0], hull[i + 1][1])], SURFACE.plain, hull[i + 1][2]);
  b.face(Array.from({ length: 14 }, (_, k): V3 => { const q = k / 14 * 6.283; return [Math.sin(q) * 2.9, 0.7, Math.cos(q) * 1]; }), SURFACE.plain, HONEY); b.tube([[0.3, 0.5, 0], [0.3, 7.4, 0]], [0.1, 0.06], 7, SURFACE.plain, TRUNK, true); b.tube([[0.3, 1.5, 0], [-2.7, 1.45, 0.35]], [0.07, 0.05], 6, SURFACE.plain, TRUNK, true);
  const sail = (foot: number, y0: number, y1: number, mastX: number, tone: (i: number) => Rgb) => { const rows = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map(t => [0, 0.33, 0.67, 1].map(u => { const w = foot * (1 - t) ** 0.85; return [mastX + w * u, y0 + (y1 - y0) * t, 0.42 * Math.sin(u * Math.PI) * (1 - t * 0.6) + 0.35 * u * (1 - t)] as V3; })), out = foot > 0 ? rows : rows.map(r => [...r].reverse()); b.patch(out, SURFACE.plain, tone); b.patch(out.map(r => [...r].reverse()), SURFACE.plain, i => mix(tone(i), COCOA, 0.08)); };
  sail(-2.8, 1.7, 7.1, 0.2, i => (i % 3 === 2 ? bright : CREAM)); sail(2.6, 1.3, 6.3, 0.45, () => CREAM); for (const s of [1, -1]) { const flag: V3[] = [[0.3, 7.75, 0.01 * s], [0.3, 7.3, 0.01 * s], [-0.6, 7.52, 0.01 * s]]; b.face(s > 0 ? [flag[0], flag[2], flag[1]] : flag, SURFACE.plain, bright); } return b;
}

/** What lies out at sea: small islands, a lighthouse, and boats that sail past. Nobody can go there. */
export class Offing {
  readonly object = new Group(); private readonly boats: { mesh: Mesh; from: number; to: number; z: number; pace: number; start: number }[] = []; private readonly top: number;
  constructor(map: WorldMap, city: Material) {
    const sea = map.sea!, { x0, x1 } = map.limits; this.top = shoreline(sea, (x0 + x1) / 2);
    ([[60, 330, 33, 7], [440, 285, 25, 5], [664, 330, 36, 9], [1185, 270, 28, 6], [1690, 350, 38, 10], [2210, 260, 27, 5]] as const).forEach(([x, out, r, tall], i) => {
      const b = new Builder(), z = shoreline(sea, x) + out, random = randomFrom(500 + i), ground = island(b, x, z, r, tall, i * 1.7), trees = i === 2 ? 4 : 5; if (i === 2) lighthouse(b, x + 6, ground(x + 6, z + 4), z + 4); if (i === 4) hut(b, x - 4, ground(x - 4, z - 9), z - 9);
      for (let k = 0; k < trees; k++) { const q = k / trees * 6.283 + random(), d = r * (0.42 + random() * 0.3), px = x + Math.sin(q) * d, pz = z + Math.cos(q) * d; palm(b, px, ground(px, pz), pz, 6.5 + random() * 3.5, random); } for (let k = 0; k < 5; k++) { const q = random() * 6.283, px = x + Math.sin(q) * r * 0.93, pz = z + Math.cos(q) * r * 0.93; ball(b, px, WATER + 0.4, pz, 0.8 + random() * 1.3, mix(rgb(0xcdb9a2), CREAM, random() * 0.5), SURFACE.plain, 9); }
      this.object.add(new Mesh(b.build(), city));
    });
    [CORAL, TEAL, rgb(0xffc24d)].forEach((tone, i) => { const mesh = new Mesh(sailor(tone).build(), city); mesh.scale.setScalar(1.25); this.object.add(mesh); this.boats.push({ mesh, from: x0 - 700, to: x1 + 700, z: this.top + [95, 150, 205][i], pace: [1.5, -1.9, 1.2][i], start: [0.4, 0.66, 0.52][i] }); });
  }
  /** z: how far south the camera is. wide: seen from high above. */
  tick(time: number, z: number, wide: boolean) {
    this.object.visible = wide || z > this.top - SEEN; if (!this.object.visible) return;
    for (const { mesh, from, to, z: line, pace, start } of this.boats) { const span = to - from, t = ((start * span + pace * time) % span + span) % span, rock = time * 0.9 + start * 9; mesh.position.set(from + t, WATER + 0.18 + 0.12 * Math.sin(rock), line + 14 * Math.sin(t * 0.006)); mesh.rotation.set(0.05 * Math.sin(rock * 0.8), pace < 0 ? Math.PI : 0, 0.035 * Math.sin(rock + 1)); }
  }
}
/** Somebody's hideaway under the palms. */
function hut(b: Builder, x: number, y: number, z: number) { b.box(x - 2.2, x + 2.2, y - 1.2, y + 2.3, z - 1.8, z + 1.8, SURFACE.plain, CREAM); hatRoof(b, x - 2.8, x + 2.8, z - 2.4, z + 2.4, y + 2.2, 2.2, TEAL, CREAM); b.box(x - 0.55, x + 0.55, y - 0.2, y + 1.7, z - 1.86, z - 1.79, SURFACE.plain, CORAL, 'k'); }
