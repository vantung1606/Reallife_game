import { signalAt } from '../world/traffic';
import { MAIN_WIDTH, type Road } from '../world/types';

/** Metres before the kerb in which one stops, how far from a junction its lights count, and metres a second of someone who crosses. */
const KERB_ZONE = 1.5, NEAR = 9, STEP = 2.6;

/** True for someone at the kerb of a crossing with lights who would step out in front of cars that may drive, or could not get across in time. */
export function waitAtLight(roads: readonly Road[], minute: number, at: { x: number; z: number }, way: { x: number; z: number }): boolean {
  const streets = roads.filter(r => r.z0 === r.z1 && r.width >= MAIN_WIDTH), avenues = roads.filter(r => r.x0 === r.x1);
  const stops = (off: number, step: number, road: Road, x: number, z: number, eastWest: boolean) => {
    const out = Math.abs(off) - road.width / 2; if (out < -0.2 || out > KERB_ZONE || step * Math.sign(off) > -0.5) return false;
    // The lights stay as they are for the whole crossing; half a second is half a second of city time.
    for (let s = 0; s <= road.width / STEP; s += 0.5) if (signalAt(minute + s * SECOND, x, z, eastWest) !== 2) return true; return false;
  };
  for (const a of avenues) { if (Math.abs(at.x - a.x0) > a.width / 2 + NEAR + 1) continue; for (const s of streets) if (Math.abs(at.z - s.z0) < s.width / 2 + NEAR && (stops(at.x - a.x0, way.x, a, a.x0, s.z0, false) || stops(at.z - s.z0, way.z, s, a.x0, s.z0, true))) return true; }
  return false;
}
/** City minutes in a second. */
const SECOND = 0.5;
