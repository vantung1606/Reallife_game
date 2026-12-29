import type { Sports } from '../football/field';
import { fences } from '../world/yard';
import { PORCH } from '../world/cottage';
import type { Lot, WorldMap } from '../world/types';

/** Something slim that stands in the open: everything closer than r to the line from a to b is taken. */
export interface Post { ax: number; az: number; bx: number; bz: number; r: number; of?: string }
/** A place to sit: where the body is, and where it looks. */
export interface Seat { x: number; z: number; yaw: number }
interface Spot { x: number; z: number }
const CELL = 8, BODY = 0.32, /** Metres between two looks along the way of a car. */ LOOK = 0.25;

const dot = (x: number, z: number, r: number, of?: string): Post => ({ ax: x, az: z, bx: x, bz: z, r, of });
/** A line in the frame of a thing that is turned: u to its side, v to its front. */
function line(x: number, z: number, turn: number, [u0, v0]: [number, number], [u1, v1]: [number, number], r: number, of?: string): Post {
  const s = Math.sin(turn), c = Math.cos(turn), at = (u: number, v: number) => [x + u * c + v * s, z - u * s + v * c]; const [ax, az] = at(u0, v0), [bx, bz] = at(u1, v1); return { ax, az, bx, bz, r, of };
}
export type Thing = 'tree' | 'lamp' | 'bench' | 'bin' | 'pot' | 'signal' | 'shelter';
/** What of a piece of street furniture is in the way. */
export function postsOf(kind: Thing, p: { x: number; z: number; turn: number; scale: number; of?: string }): Post[] {
  switch (kind) {
    case 'tree': return [dot(p.x, p.z, 0.3 * p.scale, p.of)];
    case 'lamp': case 'signal': return [dot(p.x, p.z, 0.13, p.of)];
    case 'bin': return [dot(p.x, p.z, 0.3, p.of)];
    case 'pot': return [dot(p.x, p.z, 0.42, p.of)];
    case 'bench': return [line(p.x, p.z, p.turn, [-0.72, -0.05], [0.72, -0.05], 0.26, p.of)];
    default: return [line(p.x, p.z, p.turn, [-1.75, -0.45], [1.75, -0.45], 0.22), line(p.x, p.z, p.turn, [-1.85, 0.72], [-1.85, 0.72], 0.12), line(p.x, p.z, p.turn, [1.85, 0.72], [1.85, 0.72], 0.12)];
  }
}
/** The bushes of a front garden: behind the fence along the street, and the bed at the veranda. The fence itself is a wall of the city. */
export function gardenPosts(lot: Lot): Post[] {
  const b = lot.building; if (b?.style !== 'cottage' || lot.site) return []; const f = b.footprint, out = b.facing > 0 ? 1 : -1, middle = (f.x0 + f.x1) / 2, half = (f.x1 - f.x0) / 2, front = out > 0 ? f.z1 : f.z0, list: Post[] = [];
  const street = out > 0 ? lot.bounds.z1 : lot.bounds.z0, row = street - out * 0.97, bed = front + out * (PORCH + 0.42);
  for (const r of fences(lot)) if (Math.abs((r.z0 + r.z1) / 2 - street) < 0.8 && r.x1 - r.x0 > 1.4) list.push({ ax: r.x0 + 0.6, bx: r.x1 - 0.6, az: row, bz: row, r: 0.2, of: lot.code });
  for (const s of [-1, 1]) if (half > 2.2) list.push({ ax: middle + s * 1.75, bx: middle + s * (half - 0.35), az: bed, bz: bed, r: 0.17, of: lot.code });
  return list;
}
/** The thick hedge outside the wire of the football ground, where it looks towards the town. */
export function groundHedges(s: Sports): Post[] {
  const { x0, z1 } = s.bounds, x1 = s.bounds.x1, x = x0 + 0.12 - 0.62, z = z1 - 0.12 + 0.62; return [{ ax: x, bx: x, az: s.west[1] + 0.9, bz: z1 - 1, r: 0.5 }, { ax: x0 + 1, bx: s.south[0] - 0.9, az: z, bz: z, r: 0.5 }, { ax: s.south[1] + 0.9, bx: x1 - 1, az: z, bz: z, r: 0.5 }].filter(p => p.bx >= p.ax && p.bz >= p.az);
}

/** Nearest place on a post to somebody, and the way from there. */
function from(p: Post, x: number, z: number) {
  const ux = p.bx - p.ax, uz = p.bz - p.az, l = ux * ux + uz * uz, t = l ? Math.min(1, Math.max(0, ((x - p.ax) * ux + (z - p.az) * uz) / l)) : 0, dx = x - p.ax - ux * t, dz = z - p.az - uz * t; return { dx, dz, d: Math.hypot(dx, dz) };
}

/**
 * Trees, lamps, benches and bushes. The browser places them, so the browser also keeps the player from walking into them:
 * the wish to move is bent before it becomes a step. The server then simply sees somebody who walks around things.
 */
export class Standing {
  private readonly cells = new Map<string, Post[]>(); private benches: { x: number; z: number; turn: number }[] = [];
  fill(posts: Iterable<Post>, benches: readonly { x: number; z: number; turn: number }[]) {
    this.cells.clear(); this.benches = [...benches];
    for (const p of posts) { const e = p.r + 2.2; for (let i = Math.floor((Math.min(p.ax, p.bx) - e) / CELL); i <= Math.floor((Math.max(p.ax, p.bx) + e) / CELL); i++) for (let k = Math.floor((Math.min(p.az, p.bz) - e) / CELL); k <= Math.floor((Math.max(p.az, p.bz) + e) / CELL); k++) { const key = `${i},${k}`, list = this.cells.get(key); if (list) list.push(p); else this.cells.set(key, [p]); } }
  }
  private near(x: number, z: number) { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []; }
  hits(x: number, z: number, body = BODY) { return this.near(x, z).some(p => from(p, x, z).d < p.r + body); }
  /** Bends a wish to move so that it leads around what stands there. step: metres until the next look. Whoever stands inside something may always walk out. */
  bend<T extends { x: number; z: number; pace: number }>(at: Spot, go: T, step: number): T {
    const long = Math.hypot(go.x, go.z); if (!go.pace || long < 0.01) return go; let x = go.x / long, z = go.z / long; const list = this.near(at.x, at.z); if (!list.length) return go; let bent = false;
    for (let pass = 0; pass < 3; pass++) {
      let clear = true; const l = Math.hypot(x, z) || 1;
      for (const p of list) { const next = from(p, at.x + x / l * step, at.z + z / l * step), now = from(p, at.x, at.z); if (next.d >= p.r + BODY || now.d < 1e-6) continue; const nx = now.dx / now.d, nz = now.dz / now.d, into = x * nx + z * nz; if (into >= -1e-6) continue; x -= nx * into; z -= nz * into; clear = false; bent = true; }
      if (clear) break; if (Math.hypot(x, z) < 0.05 || pass === 2) return { ...go, x: 0, z: 0, pace: 0 };
    }
    if (!bent) return go; const l = Math.hypot(x, z); return { ...go, x: x / l * long, z: z / l * long };
  }
  /** Free metres on the way a car takes with its wheels as they are, or backwards when it reverses; far: how many of them matter. Whoever steers past a tree is not stopped by it. */
  room(c: { x: number; z: number; yaw: number; steer: number }, long: number, wide: number, reversing: boolean, far = 8) {
    const way = reversing ? -1 : 1, bend = Math.tan(c.steer) / (long * 0.6), arm = long / 2 - wide / 2; let { x, z, yaw } = c; const before = new Map<Post, number>();
    for (let d = 0; d <= far; d += LOOK) {
      const sin = Math.sin(yaw), cos = Math.cos(yaw), gaps = new Map<Post, number>();
      for (const at of [arm, 0, -arm]) { const px = x + sin * at, pz = z + cos * at; for (const p of this.near(px, pz)) gaps.set(p, Math.min(gaps.get(p) ?? 99, from(p, px, pz).d - p.r - wide / 2)); }
      if (d === 0) for (const [p, gap] of gaps) if (gap < 0) before.set(p, gap);
      for (const [p, gap] of gaps) if (gap < (before.get(p) ?? 0) - 0.001) return Math.max(0, d - LOOK);
      yaw -= bend * LOOK * way; x += Math.sin(yaw) * LOOK * way; z += Math.cos(yaw) * LOOK * way;
    }
    return 1000;
  }
  /** A free place on a bench within reach. taken: where others sit or stand. */
  seat(x: number, z: number, taken: readonly Spot[]): Seat | null {
    let best: Seat | null = null, near = 1.35; for (const b of this.benches) { if (Math.abs(b.x - x) > 3 || Math.abs(b.z - z) > 3) continue; const s = Math.sin(b.turn), c = Math.cos(b.turn); for (const u of [-0.4, 0.4]) { const q = { x: b.x + u * c, z: b.z - u * s, yaw: b.turn }, d = Math.hypot(q.x - x, q.z - z); if (d < near && !taken.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 0.45)) { near = d; best = q; } } } return best;
  }
}
/** The brake a car puts on by itself before a tree or a lamp, like the one for people. */
export function careful(p: { steer: number; pedal: number; hand: boolean }, speed: number, grip: number, room: (reversing: boolean, far: number) => number) {
  const back = speed < -0.05 || (Math.abs(speed) <= 0.05 && p.pedal < 0); if (Math.abs(speed) <= 0.05 && !p.pedal) return p; const stop = speed * speed / (15 * grip) + Math.abs(speed) * 0.12 + 0.3; if (room(back, stop) >= stop) return p; return Math.abs(speed) > 0.05 ? { ...p, pedal: 0, hand: true } : { ...p, pedal: 0 };
}
/** Everything of the map that is no street furniture. */
export const mapPosts = (map: WorldMap): Post[] => [...map.lots.filter(l => !l.starter || l.building?.owner).flatMap(gardenPosts), ...(map.sports ? groundHedges(map.sports) : [])];
