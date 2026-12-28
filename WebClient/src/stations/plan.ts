import type { ParkStation, ParkThing } from '../park/plan';
import type { Glow } from '../world/night';
import type { Planting } from '../world/sites';
import type { Lawns } from '../world/streets';
import type { Rect } from '../world/types';

export interface Stand { name: string; bounds: Rect; /** The middles of the ways for cars, half their width and the kerb they lead to. */ drives: number[]; driveHalf: number; kerb: number; things: ParkThing[]; stations: ParkStation[] }
/** The petrol station as the server lays it out (Realm.Domain/PetrolGround.cs). */
export interface PetrolPlan extends Stand { shop: Rect; roof: Rect; planter: Rect; /** Half the length and depth of the island round a pump. */ island: [number, number]; pumps: [number, number][]; parking: number[]; parkingZ: number; /** Cents. */ perLitre: number; low: number }
export interface BusLine { code: string; name: string; about: string; fare: number; offset: number; paint: number; x: number; z: number; bay: number }
/** The bus station (Realm.Domain/BusGround.cs). */
export interface BusPlan extends Stand { hall: Rect; counter: Rect; lane: Rect; every: number; near: number; lines: BusLine[]; bayZ: number; benches: ParkThing[]; pillars: [number, number][] }

/** How far the paving of both lies over the pavement of the city. */
export const PAVED = 0.04;
/** The ways for cars over the pavement. */
export const driveways = (s: Stand): Rect[] => { const south = s.kerb < s.bounds.z0; return s.drives.map(x => ({ x0: x - s.driveHalf, x1: x + s.driveHalf, z0: south ? s.kerb : s.bounds.z1, z1: south ? s.bounds.z0 : s.kerb })); };
const holds = (r: Rect, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
/** Height over the pavement, or null outside. */
export const stationHeight = (stands: readonly (Stand | undefined)[], x: number, z: number): number | null => { for (const s of stands) if (s && holds(s.bounds, x, z)) return PAVED; return null; };
export const stationLawns = (s: Stand, lawns: Lawns) => { lawns.cover(s.bounds); for (const d of driveways(s)) lawns.cover(d); };
/** Where the city plants nothing: the ways in, and the signs of the far stops. */
export const keepClear = (petrol?: PetrolPlan, bus?: BusPlan): Rect[] => [petrol, bus].flatMap(s => s ? [s.bounds, ...driveways(s).map(d => ({ x0: d.x0 - 0.8, x1: d.x1 + 0.8, z0: d.z0 - 1, z1: d.z1 + 1 }))] : []).concat((bus?.lines ?? []).map(l => ({ x0: l.x - 2.2, x1: l.x + 2.2, z0: l.z - 2.2, z1: l.z + 2.2 })));
/** Whether a car stands beside a pump; the same rule as PetrolGround.AtPump. */
export const atPump = (p: PetrolPlan | undefined, x: number, z: number) => !!p?.pumps.some(([px, pz]) => { const d = Math.abs(pz - z); return Math.abs(px - x) < 3.4 && d > 0.6 && d < 4.2; });
/** The counter, the bay or the shop somebody stands at. */
export const stationAt = (s: Stand | undefined, x: number, z: number) => s?.stations.find(q => Math.hypot(q.x - x, q.z - z) < 1.3);
/** The line whose far stop is within reach. */
export const farStop = (b: BusPlan | undefined, x: number, z: number, reach = 2.4) => b?.lines.find(l => Math.hypot(l.x - x, l.z - z) < reach);
/** Seconds until the next bus of a line leaves; the same rule as BusGround.Wait. */
export const waitFor = (l: BusLine, every: number, unixSeconds: number) => { const w = (l.offset - unixSeconds) % every; return w <= 0 ? w + every : w; };

export const petrolPlanting = (p: PetrolPlan): Planting => ({ trees: [[482, 53.4], [482.4, 60.5], [482.2, 68], [552, 62], [551.8, 70], [552, 78]].filter(([x, z]) => holds(p.bounds, x, z)).map(([x, z], i) => ({ x, z, kind: [1, 0, 2][i % 3] })), benches: [{ x: 509, z: 61.6, turn: 0 }], lamps: [{ x: 483, z: 75, turn: Math.PI / 2 }, { x: 551, z: 86, turn: -Math.PI / 2 }, { x: 534, z: 60.4, turn: 0 }] });
export const busPlanting = (b: BusPlan): Planting => ({ trees: [[480, 153], [480.2, 160], [554, 153], [554, 160], [489.6, 150], [545, 150]].map(([x, z], i) => ({ x, z, kind: [0, 2, 1][i % 3] })), benches: b.benches.map(t => ({ x: t.x, z: t.z, turn: t.yaw })), lamps: [{ x: 487.6, z: 154.6, turn: Math.PI / 2 }, { x: 546.4, z: 154.6, turn: -Math.PI / 2 }, { x: 502, z: 182, turn: Math.PI }, { x: 532, z: 182, turn: Math.PI }] });
/** Light under both roofs after dark. */
export const stationGlow = (petrol?: PetrolPlan, bus?: BusPlan): Glow[] => [...(petrol ? [...petrol.pumps.flatMap(([x, z]) => [-1, 1].map(s => ({ x, z: z + s * 2.2, radius: 8, power: 0.6 }))), ...[-9, 0, 9].map(d => ({ x: 517 + d, z: petrol.shop.z1 + 1.8, radius: 6, power: 0.5 }))] : []), ...(bus ? [...[497, 507, 517, 527, 537].flatMap(x => [{ x, z: 146.5, radius: 8, power: 0.5 }, { x, z: 154.5, radius: 6, power: 0.4 }])] : [])];
/** The buses at the bays, for the vehicles that only stand there: place, direction, kind (4: bus) and colour. */
export const waitingBuses = (b?: BusPlan): [number, number, number, number, number][] => (b?.lines ?? []).map(l => [l.bay, b!.bayZ, Math.PI, 4, l.paint]);
