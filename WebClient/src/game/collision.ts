import { fences } from '../world/yard';
import { SITE_FENCE } from '../world/sites';
import type { Lot, Rect, WorldMap } from '../world/types';
const CELL = 32;
/** The same rules as WorldMap.Resolve on the server, so a predicted step ends where the server puts it. */
export class Collision {
  private readonly cells = new Map<string, (Rect & { of?: string; wet?: boolean; rail?: boolean })[]>();
  private readonly limit: Rect; /** Racing World, beyond the western edge. */ private readonly west: Rect | null; /** The farm land, south of it. */ private readonly farm: Rect | null;
  constructor(map: WorldMap) { this.limit = map.limits; this.west = map.racing?.bounds ?? null; this.farm = map.farm?.bounds ?? null; for (const l of map.lots) if (!l.starter) this.house(l); for (const r of map.walls) this.add(r); for (const r of map.shores ?? []) this.add({ ...r, wet: true }); for (const r of map.rails ?? []) this.add({ ...r, rail: true }); }
  /** What stands on a plot now: the building with the fence round the plot, or the fence round the work. The same as WorldMap.Solid and WorldMap.Replace. */
  house(l: Lot) {
    for (const [k, list] of this.cells) if (list.some(r => r.of === l.code)) this.cells.set(k, list.filter(r => r.of !== l.code));
    if (l.site) { const f = l.site.plan.footprint, e = SITE_FENCE; this.add({ x0: f.x0 - e, z0: f.z0 - e, x1: f.x1 + e, z1: f.z1 + e, of: l.code }); return; }
    if (!l.building) return; this.add({ ...l.building.footprint, of: l.code }); if (l.building.style === 'cottage') fences(l).forEach(r => this.add({ ...r, of: l.code }));
  }
  /** Walls that come and go, such as those of farm buildings: those of the same name take the place of the ones before. The same as WorldMap.Fill. */
  fill(name: string, walls: Rect[]) { for (const [k, list] of this.cells) if (list.some(r => r.of === name)) this.cells.set(k, list.filter(r => r.of !== name)); for (const r of walls) this.add({ ...r, of: name }); }
  add(r: Rect & { of?: string; wet?: boolean; rail?: boolean }) {
    for (let x = Math.floor(r.x0 / CELL); x <= Math.floor(r.x1 / CELL); x++) for (let z = Math.floor(r.z0 / CELL); z <= Math.floor(r.z1 / CELL); z++) { const k = `${x},${z}`; this.cells.set(k, [...(this.cells.get(k) ?? []), r]); }
  }
  /** swims: water does not stop a player on foot, but the railings of bridges do. */
  resolve(x: number, z: number, radius = 0.35, swims = false): [number, number] {
    const l = this.limit, w = this.farm && z > this.farm.z0 - 2 ? this.farm : this.west; if (w && x < l.x0 && z > w.z0 - 2 && z < w.z1 + 2) { x = Math.max(x, w.x0); z = Math.min(w.z1, Math.max(w.z0, z)); } else { x = Math.min(l.x1, Math.max(l.x0, x)); z = Math.min(l.z1, Math.max(l.z0, z)); }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const r of this.cells.get(`${Math.floor(x / CELL) + dx},${Math.floor(z / CELL) + dz}`) ?? []) {
      if (swims ? r.wet : r.rail) continue;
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
