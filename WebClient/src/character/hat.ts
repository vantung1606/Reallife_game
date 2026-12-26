import { Matrix3, Vector3 } from 'three';

/** Share of the hat's height that belongs to the brim, and how far under it the hair ends, in metres. */
const LOW = 0.22, BELOW = 0.006;
/** Hair under a hat: everything above the opening is folded flat into it, where the hat hides it, and the hair below keeps its shape. Positions are in metres. */
export function pressHair(hair: Float32Array, hat: Float32Array): void {
  let x = 0, z = 0, top = -1e9, base = 1e9; const n = hat.length / 3; for (let i = 0; i < hat.length; i += 3) { x += hat[i] / n; z += hat[i + 2] / n; top = Math.max(top, hat[i + 1]); base = Math.min(base, hat[i + 1]); }
  // The opening is a tilted plane, the one closest to all points of the brim: y = a·dx + b·dz + c.
  let xx = 0, xz = 0, zz = 0, sx = 0, sz = 0, count = 0, xy = 0, zy = 0, sy = 0, wide = 0;
  for (let i = 0; i < hat.length; i += 3) { const y = hat[i + 1], dx = hat[i] - x, dz = hat[i + 2] - z; wide = Math.max(wide, Math.hypot(dx, dz)); if (y > base + (top - base) * LOW) continue; xx += dx * dx; xz += dx * dz; zz += dz * dz; sx += dx; sz += dz; count++; xy += dx * y; zy += dz * y; sy += y; }
  const m = new Matrix3().set(xx, xz, sx, xz, zz, sz, sx, sz, count); if (Math.abs(m.determinant()) < 1e-12) return; const plane = new Vector3(xy, zy, sy).applyMatrix3(m.invert()), most = wide * 0.8;
  for (let i = 0; i < hair.length; i += 3) {
    let dx = hair[i] - x, dz = hair[i + 2] - z; const over = hair[i + 1] - (plane.x * dx + plane.y * dz + plane.z - BELOW); if (over <= 0) continue;
    // The higher a strand was, the further in it goes.
    const r = Math.hypot(dx, dz), k = Math.min(1, most / r) * Math.max(0.3, 1 - over * 6); dx *= k; dz *= k; hair[i] = x + dx; hair[i + 2] = z + dz; hair[i + 1] = plane.x * dx + plane.y * dz + plane.z - BELOW;
  }
}
