import type { Planting } from '../world/sites';
import type { Rect } from '../world/types';

/** A piece of land that is bought as a whole. estate: the farmstead it belongs to, or -1 for an open field. */
export interface FarmPlot { id: number; estate: number; kind: string; zone: string; area: Rect }
export interface FarmEstate { number: number; area: Rect; front: 1 | -1; gateX: number; sign: [number, number] }
/** The farm land as the server describes it in FarmGround.View. */
export interface FarmMap {
  name: string; bounds: Rect; gate: [number, number]; cell: number; reach: number; lanes: Rect[]; houses: { kind: string; sign: string; area: Rect; front: 1 | -1 }[]; reserves: { kind: string; sign: string; area: Rect }[]; parking: Rect;
  stations: { action: string; x: number; z: number; yaw: number; label: string }[]; zones: { code: string; name: string }[]; estates: FarmEstate[]; plots: FarmPlot[]; trees: [number, number][]; lamps: [number, number, number][];
}
/** Height of the farm ground over the streets of the city; the way in rises to it. */
export const BASE = 0.1;
export const farmHeight = (f: FarmMap, x: number) => BASE * Math.min(1, Math.max(0, (f.bounds.x1 - x) / 3));
export const farmPlanting = (f: FarmMap): Planting => ({ trees: f.trees.map(([x, z], k) => ({ x, z, kind: [0, 2, 1][k % 3] })), benches: [], lamps: f.lamps.map(([x, z, turn]) => ({ x, z, turn })) });
export const away = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
export const holds = (r: Rect, x: number, z: number) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;
export const columnsOf = (p: FarmPlot, cell: number) => Math.round((p.area.x1 - p.area.x0) / cell);
export const rowsOf = (p: FarmPlot, cell: number) => Math.round((p.area.z1 - p.area.z0) / cell);
/** The middle of a square. */
export const middleOf = (p: FarmPlot, k: number, cell: number) => { const c = columnsOf(p, cell); return { x: p.area.x0 + (k % c + 0.5) * cell, z: p.area.z0 + (Math.floor(k / c) + 0.5) * cell }; };
export const cellAt = (p: FarmPlot, x: number, z: number, cell: number) => holds(p.area, x, z) ? Math.floor((z - p.area.z0) / cell) * columnsOf(p, cell) + Math.floor((x - p.area.x0) / cell) : null;
/** The squares of a building whose first corner is this square, or null when it does not fit. The same rule as FarmPlot.Block. */
export function blockOf(p: FarmPlot, k: number, wide: number, deep: number, cell: number): number[] | null {
  const n = columnsOf(p, cell), rows = rowsOf(p, cell), c = k % n, r = Math.floor(k / n); if (k < 0 || k >= n * rows || c + wide > n || r + deep > rows) return null;
  return Array.from({ length: wide * deep }, (_, i) => (r + Math.floor(i / wide)) * n + c + i % wide);
}
/** Finds plots by place without looking at all of them. */
export class Land {
  private readonly tiles = new Map<string, FarmPlot[]>(); readonly byId = new Map<number, FarmPlot>();
  constructor(readonly map: FarmMap) { for (const p of map.plots) { this.byId.set(p.id, p); for (let x = Math.floor(p.area.x0 / 32); x <= Math.floor(p.area.x1 / 32); x++) for (let z = Math.floor(p.area.z0 / 32); z <= Math.floor(p.area.z1 / 32); z++) { const k = `${x},${z}`; this.tiles.set(k, [...(this.tiles.get(k) ?? []), p]); } } }
  at(x: number, z: number): FarmPlot | null { return this.tiles.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`)?.find(p => holds(p.area, x, z)) ?? null; }
  /** The square somebody looks at, or else the one they stand on. The same rule as FarmGround.Before. */
  before(x: number, z: number, yaw: number): { plot: FarmPlot; cell: number } | null {
    const { cell, reach } = this.map, ax = x + Math.sin(yaw) * reach, az = z + Math.cos(yaw) * reach, p = this.at(ax, az); if (p) return { plot: p, cell: cellAt(p, ax, az, cell)! }; const q = this.at(x, z); return q ? { plot: q, cell: cellAt(q, x, z, cell)! } : null;
  }
}
