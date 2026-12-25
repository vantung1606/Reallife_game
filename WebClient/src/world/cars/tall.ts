import { cockpit, seat } from './parts';
import type { Body } from './saloon';
import { curve, grid, LOOK, Part, Ring, skin, smooth, type Look, type V3 } from './shell';

const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
type Dress = (y: number, z: number, x: number, end: 'front' | 'back' | 'side') => 'pane' | Look | null;
interface Shell { ring: Ring; z: number; sill: number; top: number; crown: number; side: (y: number) => number; front: (y: number) => number; back: (y: number) => number; arches: readonly number[]; radius: number; at: (u: number, v: number) => V3; whole: (u: number, v: number) => V3 }
/** An upright body, given by its plan and by how far the walls lean in at every height. */
function shell(o: Omit<Shell, 'at' | 'whole'>): Shell {
  const R = o.radius + 0.07, arch = (z: number) => { let y = 0; for (const a of o.arches) { const d = Math.abs(z - a); if (d < R) y = o.radius + Math.sqrt(R * R - d * d); } return y; };
  // Above the top edge v counts from 1 to 2 over the roof.
  const surface = (u: number, v: number, cut: boolean): V3 => { const [x, z] = o.ring.point(u), [nx, nz] = o.ring.out(u), f = smooth(0.35, 0.9, nz), b = smooth(0.35, 0.9, -nz); let y = o.sill + (o.top - o.sill) * Math.min(1, v); if (cut && f + b < 0.5) y = Math.max(y, arch(z + o.z)); const inset = o.side(y) * (1 - f - b) + o.front(y) * f + o.back(y) * b, px = Math.max(0, x - nx * inset), pz = z - nz * inset + o.z; if (v <= 1) return [px, y, pz]; const t = v - 1; return [px * (1 - t), o.top + o.crown * (1 - Math.pow(1 - t, 2.6)), pz]; };
  return { ...o, at: (u, v) => surface(u, v, true), whole: (u, v) => surface(u, v, false) };
}
/** Skin with windows: the panes go to the glass, everything else to body or trim. */
function clothe(s: Shell, us: number[], ys: number[], paint: Part, trim: Part, glass: Part, dress: Dress) {
  const vs = grid(...ys.map(y => (y - s.sill) / (s.top - s.sill)), 0, 1, 1.02, 1.06, 1.15, 1.35, 1.6, 2), kind = (u: number, v: number) => { const [x, z] = s.ring.point(u), n = s.ring.out(u)[1]; return dress(v > 1 ? s.top + v : s.sill + (s.top - s.sill) * v, z + s.z, x, n > 0.6 ? 'front' : n < -0.6 ? 'back' : 'side'); };
  skin(us, vs, s.at, (u, v) => { const k = kind(u, v); return k === 'pane' || k === null ? null : [k === LOOK.paint ? paint : trim, k]; }, 0, s.whole); skin(us, vs.filter(v => v <= 1), s.at, (u, v) => kind(u, v) === 'pane' ? [glass, LOOK.glass] : null, -0.006);
}
function linings(trim: Part, half: number, axles: readonly number[], r: number, deep = 0.5) {
  const R = r + 0.07, n = 18; for (const a of axles) for (let k = 0; k < n; k++) { const p = [k, k + 1].map(i => [half, r + Math.sin(i / n * Math.PI) * R, a + Math.cos(i / n * Math.PI) * R] as V3), d = [k, k + 1].map(i => [0, -Math.sin(i / n * Math.PI), -Math.cos(i / n * Math.PI)] as V3), [i0, i1] = p.map(q => [half - deep, q[1], q[2]] as unknown as V3); trim.pair([p[0], i0, i1, p[1]], LOOK.under, [d[0], d[0], d[1], d[1]]); trim.pair([[half - deep, r, a], i1, i0], LOOK.under); }
}
/** A lamp unit: dark housing, bright pieces, clear cover. */
function lamp(trim: Part, glass: Part, x: number, y: number, z: number, w: number, h: number, s: number, bits: readonly (readonly [number, number, Look | ((side: number) => Look)])[]) {
  const f = s, total = bits.reduce((a, b) => a + b[1], 0); for (const side of [-1, 1]) { trim.box([side * x, y, z - f * 0.03], [w, h, 0.06], LOOK.gloss, 0.018); let at = -h / 2; for (const [wide, tall, k] of bits) { const t = tall / total * h; trim.box([side * x, y + at + t / 2, z + f * 0.002], [w * wide, t * 0.72, 0.012], typeof k === 'function' ? k(side) : k, 0.005); at += t; } glass.box([side * x, y, z + f * 0.012], [w, h, 0.012], LOOK.glass, 0.005); }
}
const turnLook = (s: number) => s > 0 ? LOOK.left : LOOK.right;

export function coach(): Body {
  const paint = new Part(), trim = new Part(), glass = new Part(), axles = [3.05, -2.75] as const, r = 0.48, ring = new Ring(1.25, 5.18, -5.18, 6, 9), flat = curve([[0.3, 0.05], [0.4, 0.015], [0.7, 0], [1.25, 0], [1.4, 0.012], [2.4, 0.05], [2.7, 0.08], [2.84, 0.15]]);
  const s = shell({ ring, z: 0, sill: 0.3, top: 2.84, crown: 0.16, side: flat, front: curve([[0.3, 0.12], [0.45, 0.02], [0.9, 0], [1.2, 0.02], [2.4, 0.16], [2.84, 0.3]]), back: curve([[0.3, 0.1], [0.5, 0.01], [1.3, 0], [2.6, 0.06], [2.84, 0.14]]), arches: axles, radius: r }), posts = span(-4.65, 4.1, 6), post = (z: number) => posts.some(p => Math.abs(p - z) < 0.045), R = r + 0.07;
  const us = grid(...[0, 0.02, 0.3, 0.6, 0.85, 0.98, 1.06, 1.13, 1.19].flatMap(x => [ring.whereX(x, true), ring.whereX(x, false)]), ...[...posts.flatMap(p => [p - 0.045, p + 0.045]), ...span(-4.8, 4.75, 14), ...axles.flatMap(a => span(0, 14, 14).map(g => a + Math.cos(g / 14 * Math.PI) * (R - 0.0005))), ...axles.flatMap(a => [a + R + 0.004, a - R - 0.004])].map(z => ring.whereZ(z)));
  clothe(s, us, [0.34, 0.42, 0.55, 0.75, 0.95, 1.02, 1.05, 1.15, 1.28, 1.34, 1.4, 1.6, 1.9, 2.2, 2.36, 2.42, 2.55, 2.72], paint, trim, glass, (y, z, x, end) => {
    if (y > s.top) return LOOK.cream; if (y < 0.36) return LOOK.rubber;
    if (end === 'front') return y > 1.05 && y < 2.36 && x < 1.13 ? 'pane' : y > 0.95 && y < 2.72 ? LOOK.gloss : LOOK.paint; if (end === 'back') return y > 1.4 && y < 2.36 && x < 1.06 ? 'pane' : y > 1.34 && y < 2.42 ? LOOK.gloss : y < 1.34 ? LOOK.paint : LOOK.cream;
    if (y > 1.28 && y < 2.42 && z > -4.8 && z < 4.75) return y > 1.34 && y < 2.36 && !post(z) ? 'pane' : LOOK.gloss; return y < 1.02 ? LOOK.paint : y < 1.05 ? LOOK.chrome : LOOK.cream;
  });
  linings(trim, 1.245, axles, r, 0.55);
  // Doors stand on the kerb side: right, which is -x when facing +z.
  for (const z of [4.35, -0.35]) { trim.box([-1.24, 1.36, z], [0.045, 2.1, 1.3], LOOK.gloss, 0.012); for (const q of [-1, 1]) { trim.box([-1.262, 1.36, z + q * 0.315], [0.02, 2.0, 0.57], LOOK.black, 0.01); trim.box([-1.272, 1.36, z + q * 0.315], [0.012, 1.82, 0.45], LOOK.gloss, 0.006); trim.tube([[-1.3, 0.95, z + q * 0.09], [-1.3, 1.6, z + q * 0.09]], 0.012, 6, LOOK.pole); } }
  const nose = s.at(0, (0.62 - s.sill) / (s.top - s.sill))[2], tail = -5.18; lamp(trim, glass, 0.86, 0.72, nose - 0.02, 0.44, 0.2, 1, [[0.92, 0.5, LOOK.head], [0.92, 0.22, turnLook]]); lamp(trim, glass, 1.0, 1.0, tail + 0.03, 0.18, 0.55, -1, [[0.8, 0.5, LOOK.tail], [0.8, 0.25, turnLook], [0.8, 0.22, LOOK.reverse]]);
  trim.box([0, 0.46, nose + 0.0], [1.62, 0.16, 0.06], LOOK.black, 0.02); trim.box([0, 0.5, nose + 0.035], [0.5, 0.125, 0.012], LOOK.black, 0.005); trim.box([0, 0.62, tail - 0.012], [0.5, 0.14, 0.012], LOOK.black, 0.005); for (let k = 0; k < 7; k++) trim.box([0, 0.88 + k * 0.055, tail - 0.004], [1.3, 0.022, 0.014], LOOK.black, 0.004); trim.box([0, 0.42, tail], [1.8, 0.12, 0.07], LOOK.rubber, 0.025);
  const board = s.at(0, (2.5 - s.sill) / (s.top - s.sill)); trim.box([0, board[1], board[2] + 0.0], [1.7, 0.26, 0.03], LOOK.gloss, 0.01, -0.32);
  // "NOVA 07" in dots on the destination board.
  const glyphs = ['10001110011010110001', '01110100011000101110', '10001100010101000100', '01110100011111110001', '00000000000000000000', '01110100011000101110', '11111000100010000100'];
  glyphs.forEach((g, i) => { for (let p = 0; p < 20; p++) if (g[p] === '1') { const col = p % 5, row = Math.floor(p / 5); trim.box([-0.68 + i * 0.2 + col * 0.032, board[1] + 0.06 - row * 0.042, board[2] + 0.02 + row * 0.014 - 0.0], [0.022, 0.03, 0.006], LOOK.sign, 0); } });
  for (const q of [-1, 1]) { trim.tube([[q * 1.12, 2.6, 4.98], [q * 1.36, 2.58, 5.2], [q * 1.37, 2.4, 5.22]], 0.02, 8, LOOK.black); trim.cushion([q * 1.37, 2.16, 5.2], [0.22, 0.46, 0.12], LOOK.gloss, 0, 0.4, 12); trim.box([q * 1.37, 2.16, 5.138], [0.18, 0.4, 0.006], LOOK.mirror, 0.002); trim.tube([[q * 0.05 + (q > 0 ? 0.5 : -0.1), 1.09, nose - 0.005], [q * 0.05 + (q > 0 ? 0.1 : -0.75), 1.42, nose - 0.02]], 0.011, 5, LOOK.black); }
  trim.cushion([0, 3.07, -1.2], [1.7, 0.26, 2.5], LOOK.cream, 0, 0.25, 16); trim.box([0, 3.03, 2.2], [0.7, 0.07, 0.7], LOOK.cream, 0.03);
  trim.box([0, 0.6, 0], [2.2, 0.06, 9.3], LOOK.cloth, 0); trim.box([0, 2.78, 0], [2.0, 0.03, 9.6], LOOK.pale, 0); trim.box([0, 0.36, 0.15], [2.2, 0.06, 4.5], LOOK.under, 0); for (const a of axles) trim.tube([[-1, r, a], [1, r, a]], 0.06, 6, LOOK.dark);
  for (let z = -4.02; z < 2.6; z += 0.86) for (const x of [-0.83, 0.83]) { if ((x < 0 && Math.abs(z + 0.35) < 1) || axles.some(a => Math.abs(a - z) < 0.72)) continue; seat(trim, x, 0.66, z, 0.78, LOOK.blue, [-0.19, 0.19]); } for (const x of [-0.42, 0.42]) { trim.tube([[x, 2.3, -4.6], [x, 2.3, 3.1]], 0.016, 6, LOOK.pole); for (let z = -3.9; z < 3.4; z += 1.72) trim.tube([[x, 0.63, z], [x, 2.76, z]], 0.017, 6, LOOK.pole); }
  for (const a of axles) for (const x of [-0.93, 0.93]) { trim.box([x, 1.08, a], [0.56, 0.05, 1.24], LOOK.panel, 0.02); trim.box([x * 0.69, 0.86, a], [0.04, 0.44, 1.24], LOOK.panel, 0.01); }
  cockpit(trim, 1.12, 0.66, 4.42, 0.62, true); seat(trim, 0.62, 0.72, 3.62, 0.5, LOOK.cloth); trim.box([0.62, 1.2, 3.12], [0.95, 1.1, 0.04], LOOK.panel, 0.01);
  return { paint, trim, glass, axles, radius: r, track: 1.08, driver: [0.62, 1.05, 3.52], lean: 0, plates: { front: [0, 0.5, nose + 0.043], back: [0, 0.62, tail - 0.02] } };
}

export function van(): Body {
  const paint = new Part(), trim = new Part(), glass = new Part(), axles = [2.02, -1.75] as const, r = 0.37, z0 = 2.05, ring = new Ring(0.98, 0.83, -0.85, 3.6, 12), R = r + 0.07;
  const s = shell({ ring, z: z0, sill: 0.34, top: 2.02, crown: 0.13, side: curve([[0.34, 0.04], [0.5, 0.01], [0.9, 0], [1.05, -0.004], [1.12, 0.012], [1.2, 0.02], [1.85, 0.1], [2.02, 0.17]]), front: curve([[0.34, 0.06], [0.45, 0.005], [0.7, 0], [0.95, 0.03], [1.15, 0.09], [1.95, 0.5], [2.02, 0.58]]), back: () => 0.01, arches: [axles[0]], radius: r });
  const us = grid(...[0, 0.2, 0.4, 0.55, 0.68, 0.78, 0.84, 0.9].map(x => ring.whereX(x, true)), ...[0, 0.4, 0.8, 0.95].map(x => ring.whereX(x, false)), ...[2.5, 2.44, 2.4, 2.0, 1.6, 1.5, 1.46, 1.42, 1.38, 1.375, 1.366, ...span(0, 16, 16).map(g => axles[0] + Math.cos(g / 16 * Math.PI) * (R - 0.0005)), axles[0] + R + 0.004].map(z => ring.whereZ(z - z0)));
  clothe(s, us, [0.4, 0.5, 0.62, 0.75, 0.9, 1.0, 1.05, 1.1, 1.16, 1.21, 1.3, 1.5, 1.7, 1.82, 1.88, 1.95], paint, trim, glass, (y, z, x, end) => {
    if (y > s.top) return LOOK.paint; if (y < 0.4) return LOOK.rubber; if (end === 'back') return LOOK.paint; const corner = z > 2.5;
    if (end === 'front' || corner) return y > 1.21 && y < 1.88 && x < 0.84 ? 'pane' : y > 1.16 && y < 1.95 && x < 0.9 ? LOOK.gloss : y < 0.62 ? LOOK.rubber : LOOK.paint;
    if (y > 1.16 && y < 1.88 && z > 1.46 && z < 2.44) return y > 1.21 && y < 1.82 && z > 1.5 && z < 2.4 ? 'pane' : LOOK.gloss; return z > 1.366 && z < 1.375 && y > 0.5 ? LOOK.black : LOOK.paint;
  });
  linings(trim, 0.975, [axles[0]], r, 0.42);
  // Load body: ribbed panels in an aluminium frame, two rear doors with lock rods.
  const back = -2.88, front = 1.12, low = 0.72, high = 2.56, w = 1.0; trim.box([0, (low + high) / 2, (back + front) / 2], [w * 2 - 0.02, high - low, front - back - 0.02], LOOK.box, 0.02); for (const y of [low + 0.03, high - 0.03]) for (const q of [-1, 1]) trim.box([q * (w - 0.02), y, (back + front) / 2], [0.055, 0.07, front - back], LOOK.alloy, 0.012); for (const z of [front - 0.02, back + 0.02]) for (const q of [-1, 1]) trim.box([q * (w - 0.02), (low + high) / 2, z], [0.055, high - low, 0.055], LOOK.alloy, 0.012); for (const z of [front - 0.02, back + 0.02]) trim.box([0, high - 0.03, z], [w * 2, 0.07, 0.05], LOOK.alloy, 0.012);
  for (let z = back + 0.3; z < front - 0.2; z += 0.3) for (const q of [-1, 1]) trim.box([q * (w - 0.006), (low + high) / 2, z], [0.014, high - low - 0.16, 0.035], LOOK.box, 0.006); trim.box([0, (low + high) / 2, back + 0.004], [0.014, high - low - 0.1, 0.02], LOOK.black, 0); for (const x of [-0.62, -0.18, 0.18, 0.62]) { trim.tube([[x, low + 0.06, back - 0.02], [x, high - 0.08, back - 0.02]], 0.013, 6, LOOK.chrome); trim.box([x, low + 0.5, back - 0.026], [0.05, 0.09, 0.03], LOOK.dark, 0.008); } for (const q of [-1, 1]) for (const y of [0.95, 1.6, 2.25]) trim.box([q * (w - 0.06), y, back - 0.004], [0.12, 0.05, 0.02], LOOK.dark, 0.006);
  trim.box([0, 2.2, 1.02], [1.5, 0.5, 0.4], LOOK.box, 0.12); trim.box([0, 0.6, -0.75], [0.7, 0.16, 4.2], LOOK.under, 0.02); trim.box([0, 0.68, -0.85], [1.9, 0.05, 3.9], LOOK.dark, 0.01); trim.box([0.72, 0.5, 0.35], [0.4, 0.34, 0.8], LOOK.alloy, 0.08); trim.box([-0.74, 0.5, 0.35], [0.34, 0.3, 0.6], LOOK.black, 0.03); for (const q of [-1, 1]) { trim.tube([[q * 0.95, 0.46, 0.75], [q * 0.95, 0.46, -1.1]], 0.02, 6, LOOK.alloy); trim.box([q * 0.83, 0.79, axles[1]], [0.3, 0.03, 0.9], LOOK.rubber, 0.01); trim.box([q * 0.83, 0.45, axles[1] - 0.5], [0.28, 0.42, 0.012], LOOK.rubber, 0.004); } for (const a of axles) trim.tube([[-0.8, r, a], [0.8, r, a]], 0.05, 6, LOOK.dark);
  const nose = s.at(0, (0.8 - s.sill) / (s.top - s.sill))[2]; lamp(trim, glass, 0.62, 0.86, nose - 0.085, 0.34, 0.2, 1, [[0.9, 0.5, LOOK.head], [0.9, 0.24, turnLook]]); lamp(trim, glass, 0.8, 0.6, back + 0.02, 0.32, 0.12, -1, [[0.9, 0.45, LOOK.tail], [0.9, 0.3, turnLook], [0.9, 0.25, LOOK.reverse]]);
  trim.box([0, 0.94, nose - 0.012], [0.8, 0.09, 0.03], LOOK.black, 0.015); for (let k = 0; k < 3; k++) trim.box([0, 0.72 + k * 0.045, nose - 0.002], [0.82, 0.016, 0.02], LOOK.dark, 0.005); trim.box([0, 0.5, nose + 0.006], [0.5, 0.125, 0.014], LOOK.black, 0.005); trim.box([0, 0.5, back - 0.01], [1.7, 0.1, 0.08], LOOK.rubber, 0.02); trim.box([0, 0.6, back - 0.03], [0.5, 0.14, 0.014], LOOK.black, 0.005);
  for (const q of [-1, 1]) { trim.tube([[q * 0.9, 1.3, 2.46], [q * 1.08, 1.32, 2.5], [q * 1.1, 1.75, 2.5], [q * 0.86, 1.78, 2.4]], 0.013, 6, LOOK.black); trim.cushion([q * 1.1, 1.53, 2.5], [0.2, 0.36, 0.09], LOOK.black, 0, 0.4, 12); trim.box([q * 1.1, 1.53, 2.453], [0.165, 0.31, 0.005], LOOK.mirror, 0.002); paint.tube([[q * 0.965, 1.02, 1.62], [q * 1.0, 1.02, 1.6], [q * 1.0, 1.02, 1.47], [q * 0.965, 1.02, 1.45]], 0.011, 8, LOOK.paint); trim.tube([[q * 0.05 + 0.35 * q, 1.2, nose - 0.06], [q * 0.05, 1.42, nose - 0.17]], 0.009, 5, LOOK.black); }
  trim.box([0, 0.72, 1.9], [1.75, 0.04, 1.2], LOOK.cloth, 0); trim.box([0, 1.4, 1.24], [1.6, 1.3, 0.03], LOOK.panel, 0); cockpit(trim, 0.74, 0.62, 2.36, 0.42); seat(trim, 0.42, 0.74, 1.72, 0.5, LOOK.cloth); seat(trim, -0.38, 0.74, 1.72, 0.8, LOOK.cloth, [-0.18, 0.2]);
  return { paint, trim, glass, axles, radius: r, track: 0.86, driver: [0.42, 1.07, 1.62], lean: 0, plates: { front: [0, 0.5, nose + 0.015], back: [0, 0.6, back - 0.039] } };
}
