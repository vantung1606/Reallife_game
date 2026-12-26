import { shoreline } from '../world/coast';
import { lakeLevel, WATER } from '../world/river';
import type { Rect, WaterKind, WorldMap } from '../world/types';
import { middle } from '../world/water';

const holds = (r: Rect, x: number, z: number, spare: number) => x > r.x0 - spare && x < r.x1 + spare && z > r.z0 - spare && z < r.z1 + spare;
/** The water at a place, or null on land, on planks and bridges, and closer to a shore than spare. The same rule as WorldMap.WaterAt on the server. */
export function waterAt(map: WorldMap, x: number, z: number, spare = 0): WaterKind | null {
  if (map.piers?.some(p => p.decks.some(d => holds(d, x, z, spare))) || map.bridges?.some(b => holds(b.deck, x, z, spare))) return null;
  for (const l of map.lakes) if (((x - l.x) / (l.rx - spare)) ** 2 + ((z - l.z) / (l.rz - spare)) ** 2 < 1) return l.kind ?? 'lake';
  if (map.sea && z > shoreline(map.sea, x) + spare) return 'sea'; const [river, stream] = map.waters ?? []; if (!river) return null;
  if (Math.abs(z - middle(river, x)) < river.half - spare) return 'river';
  return stream && z > stream.line[0][0] && z < stream.line[stream.line.length - 1][0] && Math.abs(x - middle(stream, z)) < stream.half - spare ? 'stream' : null;
}
/** Metres of ground a line may pass before it reaches the water. */
const OVER_LAND = 4.5;
/** Where a float comes down that is thrown in a direction, or in the nearest direction with water. The same rule as WorldMap.CastAt on the server. */
export function castAt(map: WorldMap, x: number, z: number, yaw: number, reach: number): { x: number; z: number; yaw: number; kind: WaterKind } | null {
  for (let k = 0; k < 24; k++) {
    const turn = yaw + (k % 2 ? -1 : 1) * Math.floor((k + 1) / 2) * Math.PI / 12, sin = Math.sin(turn), cos = Math.cos(turn); let first = 0; while (first < OVER_LAND + 0.1 && !waterAt(map, x + sin * first, z + cos * first)) first += 0.4;
    if (first > OVER_LAND) continue; for (let d = reach; d >= Math.max(1.6, first + 0.4); d -= 0.4) { const kind = waterAt(map, x + sin * d, z + cos * d, 0.5); if (kind) return { x: x + sin * d, z: z + cos * d, yaw: turn, kind }; }
  }
  return null;
}
/** Height of the surface. */
export function levelAt(map: WorldMap, x: number, z: number): number { const l = map.lakes.find(q => ((x - q.x) / q.rx) ** 2 + ((z - q.z) / q.rz) ** 2 < 1.05); return l ? lakeLevel(l) : WATER; }
/** The nearest place with a stall, and how far it is. */
export function nearestPier(map: WorldMap, x: number, z: number) { let best = null as { pier: NonNullable<WorldMap['piers']>[number]; far: number } | null; for (const pier of map.piers ?? []) { const far = Math.hypot(pier.x - x, pier.z - z); if (!best || far < best.far) best = { pier, far }; } return best; }
/** Metres from a stall within which it serves. The same number as Fishing.AtStall on the server. */
export const AT_STALL = 45;
/** How loud waves and running water are at a place, each from 0 to 1. Ponds and lakes lie still. */
export function watersNear(map: WorldMap, x: number, z: number): { sea: number; stream: number } {
  const close = (far: number, reach: number) => Math.min(1, Math.max(0, 1 - far / reach)) ** 1.5, sea = map.sea ? close(map.sea.line.length ? middle(map.sea, x) - map.sea.half - z : Infinity, 85) : 0;
  return { sea, stream: Math.max(0, ...(map.waters ?? []).map(w => close(Math.abs((w.eastWest ? z : x) - middle(w, w.eastWest ? x : z)) - w.half, w.eastWest ? 26 : 20) * (w.eastWest ? 0.6 : 1))) };
}
