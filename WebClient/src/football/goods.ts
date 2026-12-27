import type { BufferGeometry } from 'three';
import { Builder, SURFACE } from '../world/builder';
import { rgb } from '../world/types';
import { CORAL, pipe, rounded, SUN, TEAL } from './site';

const CREAM = rgb(0xfff6e4), NAVY = rgb(0x2c3d66), CLEAR = rgb(0xbfe6ee);
/** A bottle with a grip and a sport cap. */
function bottle(b: Builder) {
  b.lathe(0, 0, [[0.001, 0], [0.034, 0.002], [0.038, 0.012], [0.038, 0.07], [0.033, 0.09], [0.033, 0.12], [0.038, 0.14], [0.038, 0.18], [0.03, 0.2], [0.024, 0.206]], 20, SURFACE.plain, CLEAR); for (const y of [0.096, 0.105, 0.114]) b.lathe(0, 0, [[0.0325, y - 0.003], [0.0355, y], [0.0325, y + 0.003]], 20, SURFACE.plain, TEAL);
  b.lathe(0, 0, [[0.0385, 0.03], [0.0392, 0.031], [0.0392, 0.062], [0.0385, 0.063]], 20, SURFACE.plain, TEAL); b.lathe(0, 0, [[0.027, 0.2], [0.028, 0.222], [0.02, 0.23], [0.011, 0.234], [0.011, 0.25], [0.014, 0.253], [0.012, 0.264], [0.001, 0.266]], 18, SURFACE.plain, CORAL);
}
/** A round sports bag with two handles, a pocket and a zip. */
function bag(b: Builder) {
  const ring = (k: number): [number, number, number][] => Array.from({ length: 21 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [k, 0.13 + Math.sin(a) * 0.118, Math.cos(a) * 0.125]; }), rows = [-0.27, -0.262, -0.24, -0.1, 0.1, 0.24, 0.262, 0.27], fat = [0.02, 0.72, 0.96, 1, 1, 0.96, 0.72, 0.02];
  const at = rows.map((x, i) => ring(x).map(([px, y, z]): [number, number, number] => [px, 0.13 + (y - 0.13) * fat[i] - (y < 0.13 ? 0 : 0.01 * Math.cos(x * 9) * fat[i]), z * fat[i]])); for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 20; k++) b.face([at[i][k], at[i][k + 1], at[i + 1][k + 1], at[i + 1][k]], SURFACE.plain, Math.abs(rows[i] + rows[i + 1]) > 0.33 ? TEAL : NAVY);
  pipe(b, [[-0.2, 0.249, 0], [-0.1, 0.252, 0], [0.1, 0.252, 0], [0.2, 0.249, 0]], 0.004, SURFACE.plain, SUN); rounded(b, -0.085, 0.085, 0.06, 0.17, 0.11, 0.142, 0.012, CORAL); pipe(b, [[-0.07, 0.158, 0.144], [0.07, 0.158, 0.144]], 0.003, SURFACE.plain, CREAM);
  for (const s of [1, -1]) pipe(b, Array.from({ length: 13 }, (_, i) => { const t = i / 12, x = -0.12 + 0.24 * t; return [x, 0.2 + Math.sin(Math.PI * t) * 0.14, s * (0.105 - Math.sin(Math.PI * t) * 0.06)] as const; }), 0.0085, SURFACE.plain, CREAM); for (const x of [-0.12, 0.12]) for (const s of [1, -1]) pipe(b, Array.from({ length: 7 }, (_, i) => { const a = -0.5 + i / 6 * 1.12; return [x, 0.13 + Math.sin(a) * 0.12, s * Math.cos(a) * 0.127] as const; }), 0.009, SURFACE.plain, CREAM);
}
const known = new Map<string, BufferGeometry>();
/** What lies on the bench beside the pitch and is no ball and no cloth. */
export function thing(code: string): BufferGeometry | null { const make = code === 'binh_nuoc' ? bottle : code === 'tui_the_thao' ? bag : null; if (!make) return null; let g = known.get(code); if (!g) { const b = new Builder(); make(b); known.set(code, g = b.build()); } return g; }
