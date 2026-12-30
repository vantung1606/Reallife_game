import type { Builder } from './builder';
import { SURFACE } from './material';
import { rgb } from './types';

/** The flag of Vietnam on its pole. */
export function flagpole(b: Builder, x: number, z: number, y: number) {
  b.tube([[x, y, z], [x, y + 9, z]], [0.07, 0.04], 8, SURFACE.metal, rgb(0xd8dbdd)); b.lathe(x, z, [[0.03, y + 9], [0.1, y + 9.08], [0.02, y + 9.18]], 8, SURFACE.metal, rgb(0xd9b45a));
  const red = rgb(0xd0231f), n = 8; for (let k = 0; k < n; k++) { const u = (i: number) => [x + 0.05 + i / n * 2, z + Math.sin(i * 0.9) * 0.1] as const, [ax, az] = u(k), [cx, cz] = u(k + 1); const q = [[ax, y + 7.5, az], [cx, y + 7.45, cz], [cx, y + 8.78, cz], [ax, y + 8.83, az]] as const; b.face(q, SURFACE.plain, red); b.face([...q].reverse(), SURFACE.plain, red); }
  const star = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 0.13 : 0.34, q = Math.PI / 2 + k * Math.PI / 5; return [x + 1.05 + Math.cos(q) * r, y + 8.15 + Math.sin(q) * r] as const; }); for (const side of [0.13, -0.13]) for (let k = 0; k < 10; k++) { const p = star[k], q = star[(k + 1) % 10], t = [[x + 1.05, y + 8.15, z + side], [p[0], p[1], z + side], [q[0], q[1], z + side]] as const; b.face(side > 0 ? t : [t[0], t[2], t[1]], SURFACE.plain, rgb(0xf6d02f)); }
}
