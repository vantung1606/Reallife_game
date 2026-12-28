import type { Glow } from '../world/night';
import type { Planting } from '../world/sites';
import type { Lawns } from '../world/streets';
import { randomFrom, type Lake, type Rect } from '../world/types';

export interface ParkStation { action: 'map' | 'gear' | 'court' | 'move' | 'wash' | 'drink'; x: number; z: number; yaw: number; label: string; item: number }
export interface ParkThing { kind: string; x: number; z: number; yaw: number; w: number; d: number }
/** The city park as the server lays it out (Realm.Domain/ParkGround.cs). */
export interface ParkPlan {
  name: string; bounds: Rect; x: number; z: number; gate: number; back: number; pond: [number, number, number, number]; bridge: Rect; shelter: [number, number]; courts: [number, number][]; courtGround: Rect; gym: Rect; playground: [number, number, number, number]; track: Rect; /** Metres once round. */ lap: number;
  things: ParkThing[]; benches: ParkThing[]; lamps: ParkThing[]; stations: ParkStation[];
}
/** The same numbers as in ParkGround; a test compares what can be compared. */
export const PARK = { fountain: 3.2, plaza: 11, track: 1.2, corner: 8, courtX: 3.05, courtZ: 6.7, net: 1.55, post: 1.55, middle: 1.524, single: 2.59, short: 1.98, long: 0.76 } as const;
/** How far the lawn lies over the pavement of the city; everything else in the park counts from there. */
export const TURF = 0.05;

export const pondOf = (p: ParkPlan): Lake => ({ name: 'Hồ Cổng Bắc', x: p.pond[0], z: p.pond[1], rx: p.pond[2], rz: p.pond[3], kind: 'pond' });
export const inPark = (p: ParkPlan | undefined, x: number, z: number, spare = 0): p is ParkPlan => !!p && x > p.bounds.x0 - spare && x < p.bounds.x1 + spare && z > p.bounds.z0 - spare && z < p.bounds.z1 + spare;
/** Height of the planks over the lawn: a low arch. */
export const bridgeHeight = (p: ParkPlan, z: number) => { const t = (z - p.bridge.z0) / (p.bridge.z1 - p.bridge.z0); return 0.05 + 0.85 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.8; };
/** Height of the ground over the pavement, or null outside. */
export function parkHeight(p: ParkPlan | undefined, x: number, z: number): number | null { if (!inPark(p, x, z)) return null; const b = p.bridge; return TURF + (x > b.x0 - 0.1 && x < b.x1 + 0.1 && z > b.z0 && z < b.z1 ? bridgeHeight(p, z) : 0.03); }

/** Points of the middle line of the track, clockwise on the map; grow moves them outwards. */
export function trackLine(p: ParkPlan, grow = 0, steps = 10): [number, number][] {
  const t = p.track, r = PARK.corner + grow, out: [number, number][] = []; for (const [cx, cz, from] of [[t.x1 - PARK.corner, t.z0 + PARK.corner, 0], [t.x1 - PARK.corner, t.z1 - PARK.corner, 1], [t.x0 + PARK.corner, t.z1 - PARK.corner, 2], [t.x0 + PARK.corner, t.z0 + PARK.corner, 3]] as const) for (let k = 0; k <= steps; k++) { const a = (from + k / steps) * Math.PI / 2; out.push([cx + Math.sin(a) * r, cz - Math.cos(a) * r]); } return out;
}
/** Metres from the middle line of the track. */
export function offTrack(p: ParkPlan, x: number, z: number) { const t = p.track, dx = Math.abs(x - (t.x0 + t.x1) / 2) - (t.x1 - t.x0) / 2 + PARK.corner, dz = Math.abs(z - (t.z0 + t.z1) / 2) - (t.z1 - t.z0) / 2 + PARK.corner; return Math.abs(Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - PARK.corner); }
/** The paved ways: a line and half its width. */
export function ways(p: ParkPlan): { line: [number, number][]; half: number }[] {
  const { x, z, gate, back, bridge } = p, b = p.bounds, mid = (bridge.x0 + bridge.x1) / 2;
  return [
    { line: curve([[gate, b.z0 - 0.4], [gate, z - 32], [gate - 1.5, z - 24], [x + 8, z - 15], [x + 4.4, z - 9.6]]), half: 1.9 }, { line: [[x, z + 10.4], [x, b.z1 - 9]], half: 1.6 }, { line: [[x + 10.4, z], [p.track.x1, z]], half: 1.5 }, { line: [[p.track.x0, z], [x - 10.4, z]], half: 1.5 },
    { line: curve([[x - 6.8, z - 8.2], [mid + 4, z - 9.3], [mid, bridge.z1 + 0.2]]), half: 1 }, { line: curve([[mid, bridge.z0 - 0.2], [mid - 1, bridge.z0 - 2.6], [p.shelter[0] + 2.6, p.shelter[1]]]), half: 1 }, { line: curve([[p.shelter[0], p.shelter[1] + 2.8], [x - 33.6, z - 20], [x - 33, z - 1]]), half: 0.95 },
    { line: curve([[back, b.z1 + 0.4], [back, z + 28], [back, z + 17], [x - 5, z + 9.4]]), half: 1.25 }, { line: [[x - 26.2, z + 1], [x - 26.2, p.gym.z0 + 0.6]], half: 1.1 }, { line: [[x + 19.5, z + 1], [x + 19.5, p.courtGround.z0 + 0.4]], half: 1.6 }, { line: [[x + 32.2, z + 1], [x + 32.2, z + 5.4]], half: 1.4 },
    { line: curve([[x + 21, z - 1], [x + 21.6, z - 4], [p.playground[0] - 2, p.playground[1] + p.playground[3] - 1]]), half: 1 }
  ];
}
/** A soft line through points. */
function curve(p: [number, number][], n = 7): [number, number][] {
  const out: [number, number][] = [], at = (i: number) => p[Math.min(p.length - 1, Math.max(0, i))]; for (let i = 0; i + 1 < p.length; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([f(0), f(1)]); } out.push(p[p.length - 1]); return out;
}
const beside = (line: [number, number][], x: number, z: number) => { let best = Infinity; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], l = (bx - ax) ** 2 + (bz - az) ** 2, t = l ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)) : 0; best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)); } return best; };
/** Whether something as wide as spare may be planted here. */
export function openLawn(p: ParkPlan, x: number, z: number, spare: number, over = ways(p)): boolean {
  const b = p.bounds, within = (r: Rect, s: number) => x > r.x0 - s && x < r.x1 + s && z > r.z0 - s && z < r.z1 + s;
  if (x < b.x0 + 1.2 + spare || x > b.x1 - 1.2 - spare || z < b.z0 + 1.2 + spare || z > b.z1 - 1.2 - spare || offTrack(p, x, z) < PARK.track + spare || Math.hypot(x - p.x, z - p.z) < PARK.plaza + spare || within(p.courtGround, spare) || within(p.gym, spare)) return false;
  if (Math.hypot((x - p.pond[0]) / (p.pond[2] + 1.9 + spare), (z - p.pond[1]) / (p.pond[3] + 1.9 + spare)) < 1 || Math.hypot((x - p.playground[0]) / (p.playground[2] + spare), (z - p.playground[1]) / (p.playground[3] + spare)) < 1 || Math.hypot(x - p.shelter[0], z - p.shelter[1]) < 3.4 + spare) return false;
  if (Math.abs(x - p.x) < 5 + spare && z > b.z1 - 14) return false;   // the stage and those who listen
  return over.every(w => beside(w.line, x, z) > w.half + spare) && p.things.every(t => Math.hypot(x - t.x, z - t.z) > Math.max(t.w, t.d, 0.8) / 2 + spare + 0.3) && [...p.benches, ...p.lamps].every(t => Math.hypot(x - t.x, z - t.z) > 1 + spare) && p.stations.every(t => Math.hypot(x - t.x, z - t.z) > 1.1 + spare);
}
/** Trees where there is room for them, thickest along the hedges, and what the city plants beside them. */
export function parkPlanting(p: ParkPlan): Planting {
  const random = randomFrom(505), over = ways(p), trees: Planting['trees'] = [], b = p.bounds; for (let k = 0; k < 900 && trees.length < 64; k++) { const edge = k < 380, x = edge && k % 2 ? (k % 4 > 1 ? b.x0 + 1.8 + random() * 2 : b.x1 - 1.8 - random() * 2) : b.x0 + random() * (b.x1 - b.x0), z = edge && !(k % 2) ? (k % 4 ? b.z0 + 1.8 + random() * 3 : b.z1 - 1.8 - random() * 7) : b.z0 + random() * (b.z1 - b.z0); if (openLawn(p, x, z, edge ? 0.35 : 1.3, over) && trees.every(t => Math.hypot(t.x - x, t.z - z) > (edge ? 4.6 : 6))) trees.push({ x, z, kind: [0, 1, 0, 2, 1, 0, 2][trees.length % 7] }); }
  return { trees, benches: p.benches.map(q => ({ x: q.x, z: q.z, turn: q.yaw })), lamps: p.lamps.map(q => ({ x: q.x, z: q.z, turn: q.yaw })) };
}
/** Where grass grows and where it does not. */
export function parkLawns(p: ParkPlan, lawns: Lawns) {
  lawns.pond({ name: '', x: p.x, z: p.z, rx: PARK.plaza - 5, rz: PARK.plaza - 5 }); lawns.pond(pondOf(p)); lawns.cover(p.courtGround); lawns.cover(p.gym); lawns.pond({ name: '', x: p.playground[0], z: p.playground[1], rx: p.playground[2] - 5, rz: p.playground[3] - 5 }); lawns.cover({ x0: p.shelter[0] - 3, x1: p.shelter[0] + 3, z0: p.shelter[1] - 3, z1: p.shelter[1] + 3 });
  const strip = (line: [number, number][], half: number) => { for (let i = 1; i < line.length; i++) { const [a, c] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2.4); if (Math.abs(a[0] - c[0]) < 0.05 || Math.abs(a[1] - c[1]) < 0.05) { lawns.cover({ x0: Math.min(a[0], c[0]) - half, x1: Math.max(a[0], c[0]) + half, z0: Math.min(a[1], c[1]) - half, z1: Math.max(a[1], c[1]) + half }); continue; } for (let k = 0; k <= n; k++) { const x = a[0] + (c[0] - a[0]) * k / n, z = a[1] + (c[1] - a[1]) * k / n; lawns.cover({ x0: x - half, x1: x + half, z0: z - half, z1: z + half }); } } };
  for (const w of ways(p)) strip(w.line, w.half + 0.05); const t = trackLine(p, 0, 5); strip([...t, t[0]], PARK.track + 0.1); for (const q of p.things) if (q.kind === 'toilet' || q.kind === 'kiosk' || q.kind === 'garden') lawns.cover({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, z0: q.z - q.d / 2, z1: q.z + q.d / 2 });
}
/** The lamps over the courts, the light of the kiosk and of the gate, on the map of all lamps. */
export const parkGlow = (p: ParkPlan): Glow[] => [...p.courts.flatMap(([x, z]) => [-4.5, 0, 4.5].map(d => ({ x, z: z + d, radius: 9, power: 0.6 }))), ...p.things.filter(t => t.kind === 'kiosk' || t.kind === 'toilet').map(t => ({ x: t.x, z: t.z + (t.kind === 'kiosk' ? -2.4 : 2.4), radius: 7, power: 0.42 })), { x: p.gate, z: p.bounds.z0 + 1, radius: 8, power: 0.42 }, { x: p.shelter[0], z: p.shelter[1], radius: 6, power: 0.4 }, { x: p.x, z: p.z, radius: 9, power: 0.3 }];
