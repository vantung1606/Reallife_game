import { fences } from '../world/cottage';
import type { Lake, Lot, Rect, WorldMap } from '../world/types';
const CELL = 32;
/** Water as strips of four metres, exactly as WorldMap.Shore cuts it. */
export function shore(l: Lake): Rect[] { const out: Rect[] = []; for (let z = -l.rz; z < l.rz; z += 4) { const half = l.rx * Math.sqrt(Math.max(0, 1 - ((z + 2) / l.rz) ** 2)); out.push({ x0: l.x - half, z0: l.z + z, x1: l.x + half, z1: l.z + z + 4 }); } return out; }
/** The same rules as WorldMap.Resolve on the server, so a predicted step ends where the server puts it. */
export class Collision {
  private readonly cells = new Map<string, Rect[]>();
  private readonly limit: Rect;
  constructor(map: WorldMap) { this.limit = map.limits; for (const l of map.lots) if (l.building && !l.starter) this.house(l); for (const l of map.lakes) shore(l).forEach(r => this.add(r)); }
  /** A building and the fence around its plot. */
  house(l: Lot) { this.add(l.building!.footprint); if (l.building!.style === 'cottage') fences(l).forEach(r => this.add(r)); }
  add(r: Rect) {
    for (let x = Math.floor(r.x0 / CELL); x <= Math.floor(r.x1 / CELL); x++) for (let z = Math.floor(r.z0 / CELL); z <= Math.floor(r.z1 / CELL); z++) { const k = `${x},${z}`; this.cells.set(k, [...(this.cells.get(k) ?? []), r]); }
  }
  resolve(x: number, z: number, radius = 0.35): [number, number] {
    const l = this.limit; x = Math.min(l.x1, Math.max(l.x0, x)); z = Math.min(l.z1, Math.max(l.z0, z));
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
