import type { Rect } from '../world/types';

/** Measures of a pitch in metres. X runs along it, Z across it, the middle is (0, 0). The same numbers as Realm.Domain.Football.Pitch; a test compares them. */
export const PITCH = { Length: 20, Width: 10, Goal: 1.8, High: 2, Depth: 1.15, Post: 0.06, Area: 6, Spot: 6, Circle: 3, Corner: 0.6, FenceX: 23, FenceZ: 12.5, Roof: 6 } as const;
/** Radius of the ball. */
export const BALL = 0.15;
/** How far the paving of the football ground lies over the pavement of the city. */
export const LIFT = 0.06;

export interface Station { action: 'play' | 'rent' | 'kit' | 'wash' | 'shop' | 'drink' | 'board'; x: number; z: number; yaw: number; label: string; pitch: number }
export interface Seat { x: number; y: number; z: number; yaw: number; fromX: number; fromZ: number }
export type UnitKind = 'wc' | 'lockers' | 'desk' | 'shop' | 'fitting' | 'drinks';
/** The football ground as the server describes it. */
export interface Sports {
  name: string; bounds: Rect; pitches: [number, number][]; units: { kind: UnitKind; x0: number; x1: number }[]; back: number; counter: number; front: number; stands: Rect[]; stepHigh: number; stepDeep: number;
  masts: [number, number][]; parking: Rect; west: [number, number]; south: [number, number]; statue: [number, number]; trees: [number, number][]; tables: [number, number][]; benches: [number, number, number][]; parked: [number, number, number, number, number][]; lamps: [number, number, number][]; machines: [number, number, number][]; stations: Station[]; seats: Seat[];
}
const within = (r: Rect, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
/** Which pitch a place is on, fence included, or -1. */
export const pitchAt = (s: Sports, x: number, z: number) => s.pitches.findIndex(([px, pz]) => Math.abs(x - px) <= PITCH.FenceX && Math.abs(z - pz) <= PITCH.FenceZ);
/** How far the ground of the football place lies over the pavement, steps of the stands included, or null outside of it. */
export function sportsHeight(s: Sports | undefined, x: number, z: number): number | null {
  if (!s || !within(s.bounds, x, z)) return null;
  for (const r of s.stands) if (within(r, x, z)) return LIFT + (Math.min(2, Math.floor((z - r.z0) / s.stepDeep)) + 1) * s.stepHigh;
  return LIFT;
}
