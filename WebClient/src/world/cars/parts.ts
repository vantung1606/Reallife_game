import { LOOK, Part, type Look, type V3 } from './shell';

/** Alloy wheel of radius 1 and half width 0.33 around x, its face towards +x. The disc and caliper stay behind it. */
export function wheel(style: 'alloy' | 'steel' = 'alloy'): Part {
  const w = new Part(), n = 40, W = 0.33;
  // Tyre: tread with grooves, rounded shoulder, side wall.
  w.turn([[-W + 0.05, 0.72], [-W, 0.8], [-W + 0.01, 0.9], [-W + 0.06, 0.975], [-W + 0.13, 1], [-0.105, 1], [-0.1, 0.978], [-0.08, 0.978], [-0.075, 1.003], [0.075, 1.003], [0.08, 0.978], [0.1, 0.978], [0.105, 1], [W - 0.13, 1], [W - 0.06, 0.975], [W - 0.01, 0.9], [W, 0.8], [W - 0.05, 0.72]], n, LOOK.tyre);
  w.turn([[W - 0.05, 0.72], [W - 0.015, 0.715], [W - 0.02, 0.69], [W - 0.07, 0.665], [-W + 0.05, 0.64]], n, LOOK.alloy); w.turn([[-W + 0.05, 0.64], [-W + 0.05, 0.72]], n, LOOK.dark);
  if (style === 'steel') { w.turn([[W - 0.07, 0.665], [W - 0.16, 0.6], [W - 0.17, 0.42], [W - 0.08, 0.3], [W - 0.08, 0.17], [W - 0.05, 0.15], [W - 0.05, 0]], n, j => j > 3 ? LOOK.chrome : LOOK.alloy); for (let k = 0; k < 8; k++) { const g = k / 8 * Math.PI * 2; w.tube([[W - 0.175, Math.cos(g) * 0.5, Math.sin(g) * 0.5], [W - 0.155, Math.cos(g) * 0.5, Math.sin(g) * 0.5]], 0.055, 8, LOOK.black); } }
  else {
    w.turn([[W - 0.1, 0.2], [W - 0.055, 0.17], [W - 0.05, 0.1], [W - 0.045, 0]], 20, LOOK.alloy);
    // Five split spokes: each a bar that is deep at the hub and thin at the rim.
    for (let k = 0; k < 10; k++) {
      const g = (Math.floor(k / 2) + (k % 2 ? 0.5 : -0.5) * 0.36) / 5 * Math.PI * 2, h = Math.floor(k / 2) / 5 * Math.PI * 2 + (k % 2 ? 0.1 : -0.1) * 1.2, at = (r: number, side: number, x: number, a: number): V3 => [x, Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side];
      const ring = (r: number, half: number, x0: number, x1: number, a: number) => [at(r, -half, x0, a), at(r, -half * 0.75, x1, a), at(r, half * 0.75, x1, a), at(r, half, x0, a)], rows = [ring(0.12, 0.075, W - 0.22, W - 0.06, h), ring(0.4, 0.062, W - 0.2, W - 0.06, (g + h) / 2), ring(0.69, 0.085, W - 0.16, W - 0.03, g)];
      for (let j = 0; j < 2; j++) for (let e = 0; e < 3; e++) w.face([rows[j][e], rows[j + 1][e], rows[j + 1][e + 1], rows[j][e + 1]], e === 1 ? LOOK.alloy : LOOK.dark);
    }
    for (let k = 0; k < 5; k++) { const g = k / 5 * Math.PI * 2 + 0.6; w.tube([[W - 0.08, Math.cos(g) * 0.115, Math.sin(g) * 0.115], [W - 0.045, Math.cos(g) * 0.115, Math.sin(g) * 0.115]], 0.018, 6, LOOK.dark); }
  }
  w.turn([[-0.02, 0.56], [0.03, 0.56], [0.03, 0.2], [0.06, 0.18], [0.06, 0]], 32, LOOK.disc);
  return w;
}

/** A front or back seat, middle of the cushion at x, z; y is the floor. */
export function seat(b: Part, x: number, y: number, z: number, width: number, cover: Look, heads = [0]) {
  b.cushion([x, y + 0.17, z], [width, 0.17, 0.52], cover, -0.08, 0.3); b.cushion([x, y + 0.5, z - 0.27], [width * 0.94, 0.64, 0.14], cover, -0.28, 0.3);
  for (const s of [-1, 1]) { b.cushion([x + s * (width / 2 - 0.045), y + 0.215, z + 0.01], [0.1, 0.14, 0.48], cover, -0.08, 0.5, 8); b.cushion([x + s * (width / 2 - 0.06), y + 0.47, z - 0.225], [0.1, 0.48, 0.14], cover, -0.28, 0.5, 8); }
  for (const h of heads) { b.cushion([x + h, y + 0.88, z - 0.365], [0.26, 0.18, 0.1], cover, -0.2, 0.55, 14); for (const s of [-1, 1]) b.tube([[x + h + s * 0.06, y + 0.74, z - 0.335], [x + h + s * 0.06, y + 0.84, z - 0.36]], 0.007, 5, LOOK.chrome); }
  b.box([x, y + 0.05, z], [width * 0.8, 0.09, 0.42], LOOK.black, 0.02);
}
/** Dashboard, wheel, screens and console; z is the front edge of the driver's space, side the x of the driver. */
export function cockpit(b: Part, half: number, y: number, z: number, driver: number, bus = false) {
  b.box([0, y + 0.5, z + 0.12], [half * 2 - 0.06, 0.24, 0.42], LOOK.panel, 0.07, 0.12); b.box([0, y + 0.3, z + 0.16], [half * 2 - 0.1, 0.3, 0.3], LOOK.black, 0.05);
  b.box([driver, y + 0.665, z + 0.02], [0.34, 0.1, 0.16], LOOK.panel, 0.04); b.box([driver, y + 0.655, z - 0.065], [0.28, 0.07, 0.012], LOOK.screen, 0.004, -0.2); if (!bus) { b.box([0, y + 0.67, z - 0.06], [0.27, 0.16, 0.014], LOOK.gloss, 0.006, -0.12); b.box([0, y + 0.67, z - 0.068], [0.25, 0.14, 0.004], LOOK.screen, 0, -0.12); b.box([0, y + 0.2, z - 0.42], [0.2, 0.22, 0.85], LOOK.panel, 0.04); b.tube([[0, y + 0.3, z - 0.3], [0, y + 0.4, z - 0.32]], [0.014, 0.024], 8, LOOK.leather); }
  for (const s of [-1, 1]) b.box([s * (half - 0.16), y + 0.56, z - 0.075], [0.14, 0.06, 0.02], LOOK.black, 0.01);
  const r = bus ? 0.235 : 0.185, tilt = bus ? 1.0 : 0.42, c: V3 = [driver, y + (bus ? 0.72 : 0.6), z - (bus ? 0.2 : 0.24)], on = (g: number, q: number): V3 => [c[0] + Math.cos(g) * q, c[1] + Math.sin(g) * q * Math.cos(tilt), c[2] + Math.sin(g) * q * Math.sin(tilt)];
  b.tube(Array.from({ length: 24 }, (_, i) => on(i / 24 * Math.PI * 2, r)), 0.015, 7, LOOK.black, true); for (const g of [0, Math.PI, -Math.PI / 2]) b.tube([on(g, 0.04), on(g, r)], [0.022, 0.012], 6, LOOK.panel); b.box(c, [0.12, 0.1, 0.04], LOOK.panel, 0.018, tilt); b.tube([c, [driver, y + 0.5, z + 0.04]], 0.028, 7, LOOK.black);
  for (const s of [-1, 1]) b.tube([[driver + s * 0.03, c[1] - 0.02, c[2] + 0.06], [driver + s * 0.16, c[1] + 0.01, c[2] + 0.05]], 0.007, 5, LOOK.black);
}
