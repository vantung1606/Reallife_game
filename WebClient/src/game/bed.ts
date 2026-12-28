import type { Object3D } from 'three';
import type { Room } from '../world/interior';

/** Beds, and how high somebody lies on them. */
const BEDS: Readonly<Record<string, number>> = { bed: 0.64, singlebed: 0.61, hospitalbed: 0.72 };
/** The closest bed somebody at x, z can lie on. */
export function bedNear(room: Room | null, x: number, z: number): Room['items'][number] | null {
  let best: Room['items'][number] | null = null, near = 2.8;
  for (const i of room?.items ?? []) { const d = Math.hypot(i[1] - x, i[2] - z); if (BEDS[i[0]] && d < near) { near = d; best = i; } }
  return best;
}
/** Lays somebody of a certain height on the closest bed, on their back with the head on the pillow. False when there is none. */
export function lieDown(body: Object3D, room: Room | null, x: number, y: number, z: number, tall: number): boolean {
  const best = bedNear(room, x, z); if (!best) return false;
  const [kind, bx, bz, turn] = best, yaw = turn * Math.PI / 2, feet = tall - 0.95;
  body.position.set(bx + Math.sin(yaw) * feet, y + BEDS[kind], bz + Math.cos(yaw) * feet); body.rotation.set(0.12 - Math.PI / 2, yaw, 0, 'YXZ'); return true;
}
