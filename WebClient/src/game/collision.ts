import type { Rect, WorldMap } from '../world/types';
const CELL = 32, LIMIT = { x0: -36, z0: -36, x1: 2396, z1: 996 };
/** The same rules as WorldMap.Resolve on the server, so a predicted step ends where the server puts it. */
export class Collision {
  private readonly cells = new Map<string, Rect[]>();
  constructor(map: WorldMap) {
    for (const l of map.lots) if (l.building) { const r = l.building.footprint; for (let x = Math.floor(r.x0 / CELL); x <= Math.floor(r.x1 / CELL); x++) for (let z = Math.floor(r.z0 / CELL); z <= Math.floor(r.z1 / CELL); z++) { const k = `${x},${z}`; this.cells.set(k, [...(this.cells.get(k) ?? []), r]); } }
  }
  resolve(x: number, z: number, radius = 0.35): [number, number] {
    x = Math.min(LIMIT.x1, Math.max(LIMIT.x0, x)); z = Math.min(LIMIT.z1, Math.max(LIMIT.z0, z));
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const r of this.cells.get(`${Math.floor(x / CELL) + dx},${Math.floor(z / CELL) + dz}`) ?? []) {
      const left = x - (r.x0 - radius), right = r.x1 + radius - x, top = z - (r.z0 - radius), bottom = r.z1 + radius - z;
      if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) continue;
      const least = Math.min(left, right, top, bottom);
      if (least === left) x -= left; else if (least === right) x += right; else if (least === top) z -= top; else z += bottom;
    }
    return [x, z];
  }
}
/** Distance along a ray to an upright box, or Infinity. */
export function rayBox(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, r: Rect, y0: number, y1: number): number {
  let near = 0, far = Infinity;
  for (const [p, v, a, b] of [[o.x, d.x, r.x0, r.x1], [o.y, d.y, y0, y1], [o.z, d.z, r.z0, r.z1]]) { if (Math.abs(v) < 1e-9) { if (p < a || p > b) return Infinity; continue; } const t0 = (a - p) / v, t1 = (b - p) / v; near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1)); }
  return near <= far ? near : Infinity;
}
