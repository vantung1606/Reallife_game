/** A rectangle on a floor: x0, z0, x1, z1. */
export type Span = readonly [x0: number, z0: number, x1: number, z1: number];
/** One room: the rectangles it consists of. */
export type Region = Span[];
const NEAR = 0.1;

/**
 * Finds the rooms between inner walls. Walls and the openings in them divide alike, so a kitchen with a doorway is a room of its own.
 * Everything is cut along the lines of the walls; neighbours without a wall between them belong together.
 */
export function regions(bounds: Span, walls: readonly Span[]): Region[] {
  const lines = walls.map(([x0, z0, x1, z1]) => (x1 - x0 > z1 - z0 ? { along: true, at: (z0 + z1) / 2, from: x0, to: x1 } : { along: false, at: (x0 + x1) / 2, from: z0, to: z1 }));
  /** Where walls run, then where they end; an end next to a wall line is the same place. */
  const cuts = (along: boolean, a: number, b: number) => [...lines.filter(l => l.along === along).map(l => l.at), ...lines.filter(l => l.along !== along).flatMap(l => [l.from, l.to])].reduce<number[]>((all, v) => (all.some(q => Math.abs(q - v) < NEAR) ? all : [...all, v]), [a, b]).sort((p, q) => p - q);
  const xs = cuts(false, bounds[0], bounds[2]), zs = cuts(true, bounds[1], bounds[3]), nx = xs.length - 1, nz = zs.length - 1, parent = Array.from({ length: nx * nz }, (_, k) => k), root = (k: number): number => (parent[k] === k ? k : (parent[k] = root(parent[k])));
  const blocked = (along: boolean, at: number, a: number, b: number) => lines.some(l => l.along === along && Math.abs(l.at - at) < NEAR && l.from < (a + b) / 2 && l.to > (a + b) / 2);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { if (i + 1 < nx && !blocked(false, xs[i + 1], zs[k], zs[k + 1])) parent[root(i * nz + k)] = root((i + 1) * nz + k); if (k + 1 < nz && !blocked(true, zs[k + 1], xs[i], xs[i + 1])) parent[root(i * nz + k)] = root(i * nz + k + 1); }
  const found = new Map<number, Region>(); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const r = root(i * nz + k); found.set(r, [...(found.get(r) ?? []), [xs[i], zs[k], xs[i + 1], zs[k + 1]]]); } return [...found.values()];
}
export const holds = (r: Region, x: number, z: number) => r.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
export const size = ([x0, z0, x1, z1]: Span) => (x1 - x0) * (z1 - z0);
/** The middle of the largest part of a room. */
export function middle(r: Region): [number, number] { const [x0, z0, x1, z1] = r.reduce((a, b) => (size(b) > size(a) ? b : a)); return [(x0 + x1) / 2, (z0 + z1) / 2]; }
/** The parts of a wall from 0 to length that remain between the walls that meet it. */
export function between(length: number, meets: readonly number[]): [number, number][] { const at = [0, ...meets.filter(v => v > 0.2 && v < length - 0.2).sort((a, b) => a - b), length]; return at.slice(1).map((v, k) => [at[k], v] as [number, number]); }
