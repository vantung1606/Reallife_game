import type { Planting } from '../world/sites';
import type { Rect } from '../world/types';

/** Racing World as the server describes it in RacingGround.View. */
export interface RacingMap {
  name: string; bounds: Rect; gate: [number, number]; boulevard: Rect; houses: { kind: 'show' | 'garage' | 'tune' | 'pit' | 'desk' | 'cafe' | 'club'; sign: string; area: Rect; front: 1 | -1 }[]; stands: { area: Rect; look: 1 | -1 }[]; stepHigh: number; stepDeep: number; parking: Rect; board: [number, number]; tracks: Rect[];
  stations: { action: string; x: number; z: number; yaw: number; label: string }[]; seats: { x: number; y: number; z: number; yaw: number; fromX: number; fromZ: number }[]; trees: [number, number][]; lamps: [number, number, number][]; parked: [number, number, number, number, number][];
}
/** Height of the ground of Racing World over the streets of the city; and which part of the map every track lies in. */
export const BASE = 0.1; export const AREA: Record<string, number> = { ring: 0, strip: 0, arena: 1, street: 2, dune: 3 };
export const racingHeight = (r: RacingMap, x: number, _z: number) => BASE * Math.min(1, Math.max(0, (r.bounds.x1 - x) / 3));
export const racingPlanting = (r: RacingMap): Planting => ({ trees: r.trees.map(([x, z], k) => ({ x, z, kind: [1, 0, 2][k % 3] })), benches: [], lamps: r.lamps.map(([x, z, turn]) => ({ x, z, turn })) });
export const away = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
