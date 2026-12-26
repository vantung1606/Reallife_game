import type { Point } from './facade';
import type { Rect, Waterway, WorldMap } from './types';

/** Where the middle of the water is. The same rule as Waterway.Middle on the server. */
export function middle(w: Waterway, along: number): number {
  const l = w.line; if (along <= l[0][0]) return l[0][1];
  for (let i = 1; i < l.length; i++) if (along <= l[i][0]) { const a = l[i - 1], b = l[i]; return a[1] + (b[1] - a[1]) * (along - a[0]) / (b[0] - a[0]); }
  return l[l.length - 1][1];
}
/** The straight strip that holds all bends of the water, with some ground on both sides. */
export function band(w: Waterway): [number, number] { const at = w.line.map(p => p[1]); return [Math.min(...at) - w.half - 3, Math.max(...at) + w.half + 3]; }
/** Places along the water where its banks turn, between two ends, never farther apart than step. */
export function turns(w: Waterway, from: number, to: number, step = 40): number[] {
  const own = [from, ...w.line.map(p => p[0]).filter(v => v > from + 0.01 && v < to - 0.01), to], out: number[] = [];
  own.forEach((v, i) => { if (i) { const a = own[i - 1], n = Math.max(1, Math.ceil((v - a) / step)); if (v - a > 400) { out.push(v); return; } for (let k = 1; k <= n; k++) out.push(a + (v - a) * k / n); } else out.push(v); }); return out;
}
/** Whether a place is in the water, or closer to it than spare. */
export function inWater(map: Pick<WorldMap, 'waters'>, x: number, z: number, spare = 0): boolean {
  return (map.waters ?? []).some((w, i) => { const [along, across] = w.eastWest ? [x, z] : [z, x]; return (i === 0 || along > w.line[0][0]) && Math.abs(across - middle(w, along)) < w.half + spare; });
}

export type Quad = readonly [Point, Point, Point, Point];
/** A piece of ground after the water was cut out. whole: a rectangle that keeps its corners on the sides that are open; strip: the bent rest along a bank. Quads run counter-clockwise seen from above. */
export interface Cut { whole: { r: Rect; /** Sides that lie at the water, and need no kerb. */ wet: { n?: boolean; s?: boolean; e?: boolean; w?: boolean } }[]; strips: { quad: Quad; /** North bank of the river, or any other. */ north: boolean }[] }
const quad = (xa: number, xb: number, na: number, nb: number, sa: number, sb: number): Quad => [[xa, sa], [xb, sb], [xb, nb], [xa, na]];

/** Cuts the river and the stream out of a rectangle of ground. */
export function cut(r: Rect, map: Pick<WorldMap, 'waters'>): Cut {
  const [river, stream] = map.waters ?? [], out: Cut = { whole: [], strips: [] }; if (!river) return { whole: [{ r, wet: {} }], strips: [] };
  const [north, south] = band(river), mouth: [number, number] | null = stream ? [middle(stream, south) - stream.half, middle(stream, south) + stream.half] : null; let rest = r, wetNorth = false;
  if (r.z1 > south && r.z0 < north || r.z0 < south && r.z1 > south || r.z0 < north && r.z1 > north) {
    if (r.z0 < north) out.whole.push({ r: { ...r, z1: north }, wet: { s: true } });
    const at = [...turns(river, r.x0, r.x1), ...(mouth ?? []).filter(x => x > r.x0 && x < r.x1)].sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i], ma = middle(river, a), mb = middle(river, b); if (b - a < 0.001) continue;
      if (r.z0 <= north) out.strips.push({ quad: quad(a, b, north, north, ma - river.half, mb - river.half), north: true });
      if (r.z1 >= south && !(mouth && a >= mouth[0] - 0.001 && b <= mouth[1] + 0.001)) out.strips.push({ quad: quad(a, b, ma + river.half, mb + river.half, south, south), north: false });
    }
    if (r.z1 <= south) return out; rest = { ...r, z0: south }; wetNorth = true;
  }
  const side = stream && band(stream); if (!stream || !side || rest.z1 <= south || rest.x1 <= side[0] || rest.x0 >= side[1]) { out.whole.push({ r: rest, wet: wetNorth ? { n: true } : {} }); return out; }
  out.whole.push({ r: { ...rest, x1: side[0] }, wet: { n: wetNorth, e: true } }, { r: { ...rest, x0: side[1] }, wet: { n: wetNorth, w: true } }); const at = turns(stream, rest.z0, rest.z1);
  for (let i = 1; i < at.length; i++) { const a = at[i - 1], b = at[i], ma = middle(stream, a), mb = middle(stream, b), h = stream.half; out.strips.push({ quad: [[side[0], b], [mb - h, b], [ma - h, a], [side[0], a]], north: false }, { quad: [[mb + h, b], [side[1], b], [side[1], a], [ma + h, a]], north: false }); }
  return out;
}
/** A rectangle with round corners where no side is at the water. Same order as rounded in facade.ts. */
export function outline(r: Rect, wet: Cut['whole'][number]['wet'], radius: number, steps: number, inset = 0): Point[] {
  const x0 = r.x0 + (wet.w ? 0 : inset), x1 = r.x1 - (wet.e ? 0 : inset), z0 = r.z0 + (wet.n ? 0 : inset), z1 = r.z1 - (wet.s ? 0 : inset), q = Math.max(0.1, radius - inset), out: Point[] = [];
  const corner = (x: number, z: number, sx: number, sz: number, from: number, dry: boolean) => { if (!dry) { out.push([x, z]); return; } for (let k = 0; k <= steps; k++) { const a = from + k / steps * Math.PI / 2; out.push([x - sx * q + Math.sin(a) * q, z - sz * q + Math.cos(a) * q]); } };
  corner(x1, z1, 1, 1, 0, !wet.e && !wet.s); corner(x1, z0, 1, -1, Math.PI / 2, !wet.e && !wet.n); corner(x0, z0, -1, -1, Math.PI, !wet.w && !wet.n); corner(x0, z1, -1, 1, Math.PI * 1.5, !wet.w && !wet.s); return out;
}
