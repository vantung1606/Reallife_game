import { span } from './pod';
import { LOOK, Part, type Look, type V3 } from './shell';

/** A fat little wheel of radius 1 and half width 0.4 around x, its face towards +x: soft tyre, pale rim, a hub cap with five dimples. */
export function wheel(hub: Look = LOOK.honey): Part {
  const w = new Part(), n = 26, W = 0.4;
  w.turn([[-W + 0.04, 0.6], [-W, 0.74], [-W + 0.05, 0.9], [-W + 0.17, 0.985], [0, 1], [W - 0.17, 0.985], [W - 0.05, 0.9], [W, 0.74], [W - 0.04, 0.62]], n, LOOK.tyre); w.turn([[W - 0.04, 0.63], [W + 0.0, 0.6], [W - 0.0, 0.54], [W - 0.05, 0.5]], n, LOOK.cream);
  w.turn([[W - 0.05, 0.52], [W - 0.02, 0.42], [W + 0.02, 0.3], [W + 0.04, 0.2]], n, LOOK.cream); w.turn([[W + 0.03, 0.22], [W + 0.075, 0.17], [W + 0.095, 0.08], [W + 0.1, 0]], 14, hub); w.turn([[-W + 0.05, 0], [-W + 0.05, 0.62]], 12, LOOK.under);
  for (let k = 0; k < 5; k++) { const g = k / 5 * Math.PI * 2; w.cushion([W - 0.012, Math.cos(g) * 0.37, Math.sin(g) * 0.37], [0.05, 0.13, 0.13], LOOK.cocoa, 0, 1, 8); }
  return w;
}
/** A soft seat for whoever has the hips at x, y, z. */
export function seat(b: Part, x: number, y: number, z: number, width: number, cover: Look, heads = [0]) {
  b.cushion([x, y - 0.13, z + 0.1], [width, 0.2, 0.54], cover, -0.06, 0.45, 12); b.cushion([x, y + 0.2, z - 0.2], [width * 0.96, 0.66, 0.17], cover, -0.12, 0.45, 12); for (const h of heads) b.cushion([x + h, y + 0.6, z - 0.25], [0.3, 0.2, 0.13], LOOK.lining, -0.12, 0.6, 10); b.box([x, y - 0.28, z + 0.08], [width * 0.7, 0.16, 0.36], LOOK.floor, 0.03);
}
/** Dashboard across the car and a thick steering wheel within reach of the driver's hands. */
export function cockpit(b: Part, hips: V3, half: number, depth: number) {
  const [x, y, z] = hips, front = z + 0.7; b.cushion([0, y + 0.2, front + depth / 2 - 0.06], [half * 2, 0.32, depth], LOOK.panel, 0, 0.4, 16); b.cushion([x, y + 0.36, front + 0.04], [0.36, 0.14, 0.2], LOOK.lining, 0, 0.6, 12); b.cushion([x, y + 0.36, front - 0.05], [0.26, 0.09, 0.04], LOOK.screen, 0, 0.6, 10); b.box([0, y + 0.05, front + depth / 2], [half * 2 - 0.05, 0.5, depth * 0.7], LOOK.floor, 0.04);
  const c: V3 = [x, y + 0.33, z + 0.47], tilt = 0.45, on = (g: number, r: number): V3 => [c[0] + Math.cos(g) * r, c[1] + Math.sin(g) * r * Math.cos(tilt), c[2] + Math.sin(g) * r * Math.sin(tilt)]; b.tube(span(0, 19 / 20, 19).map(t => on(t * Math.PI * 2, 0.17)), 0.021, 7, LOOK.cream, true); for (const g of [0, Math.PI, -Math.PI / 2]) b.tube([on(g, 0.03), on(g, 0.165)], 0.016, 6, LOOK.cream); b.cushion(c, [0.12, 0.12, 0.06], LOOK.honey, 0, 1, 10); b.tube([c, [x, y + 0.2, front]], 0.026, 6, LOOK.cocoa);
}
