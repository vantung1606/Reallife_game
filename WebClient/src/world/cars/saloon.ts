import { cockpit, seat } from './parts';
import { curve, grid, LOOK, Part, Ring, skin, smooth, type Look, type V3 } from './shell';

/** The three pieces of a vehicle: tinted body, everything opaque, and clear glass. */
export interface Body { paint: Part; trim: Part; glass: Part; axles: readonly [number, number]; radius: number; track: number; plates: { front: V3; back: V3 }; /** Where the driver's hips are. */ driver: V3; /** How far the backrest leans, in radians. */ lean: number }
type Knots = readonly (readonly [number, number])[];
/** The numbers that make one car different from another. z runs forward, heights are in metres. */
export interface CarShape {
  half: number; front: number; back: number; noseBend: number; tailBend: number; sill: number; radius: number; axles: readonly [number, number];
  shoulder: Knots; crown: Knots;
  cabin: { front: number; back: number; half: number; roofFront: number; roofBack: number; roofHalf: number; roof: number; post: number };
  /** Third side window, a wagon-like back, roof rails, plastic arches. */
  estate: boolean; rugged: boolean; doors: readonly number[]; seats: Look;
}

export const SEDAN: CarShape = {
  half: 0.9, front: 2.25, back: -2.25, noseBend: 3.4, tailBend: 4.2, sill: 0.19, radius: 0.335, axles: [1.38, -1.37],
  shoulder: [[-2.25, 0.93], [-1.9, 0.965], [-1.2, 0.95], [0, 0.915], [0.9, 0.87], [1.5, 0.81], [2, 0.735], [2.25, 0.67]], crown: [[-2.25, 0.05], [-1.7, 0.075], [0, 0.1], [0.9, 0.115], [1.6, 0.1], [2.1, 0.05], [2.25, 0.02]],
  cabin: { front: 1.13, back: -1.9, half: 0.835, roofFront: 0.24, roofBack: -0.95, roofHalf: 0.6, roof: 1.445, post: -0.17 }, estate: false, rugged: false, doors: [0.83, -0.17, -1.03], seats: LOOK.cloth
};
export const HATCH: CarShape = {
  ...SEDAN, noseBend: 3.1, tailBend: 5, shoulder: [[-2.25, 0.95], [-1.8, 0.985], [-1, 0.965], [0, 0.93], [0.95, 0.885], [1.6, 0.815], [2.05, 0.735], [2.25, 0.67]],
  cabin: { front: 1.2, back: -2.14, half: 0.835, roofFront: 0.26, roofBack: -1.72, roofHalf: 0.6, roof: 1.49, post: -0.13 }, estate: true, doors: [0.86, -0.13, -1.0], seats: LOOK.pale
};
export const SUV: CarShape = {
  half: 0.94, front: 2.3, back: -2.3, noseBend: 3.8, tailBend: 5.5, sill: 0.27, radius: 0.375, axles: [1.42, -1.4],
  shoulder: [[-2.3, 1.05], [-1.8, 1.085], [0, 1.045], [0.95, 1.01], [1.6, 0.96], [2.1, 0.89], [2.3, 0.82]], crown: [[-2.3, 0.04], [0, 0.09], [1, 0.115], [1.8, 0.1], [2.15, 0.05], [2.3, 0.02]],
  cabin: { front: 1.17, back: -2.2, half: 0.875, roofFront: 0.32, roofBack: -1.86, roofHalf: 0.655, roof: 1.69, post: -0.13 }, estate: true, rugged: true, doors: [0.87, -0.13, -1.05], seats: LOOK.leather
};

/** How far the skin lies inside the outline at height v (0 sill, 1 shoulder), for the side, the nose and the tail. */
const SIDE = curve([[0, 0.07], [0.05, 0.035], [0.14, 0.012], [0.4, 0], [0.62, 0.004], [0.72, -0.004], [0.755, 0.004], [0.8, 0.02], [0.92, 0.036], [0.97, 0.05], [1, 0.075]]);
const NOSE = curve([[0, 0.14], [0.06, 0.05], [0.2, 0.0], [0.42, 0.005], [0.6, 0.03], [0.8, 0.07], [0.93, 0.115], [1, 0.17]]), TAIL = curve([[0, 0.12], [0.08, 0.03], [0.25, 0], [0.48, 0.004], [0.54, 0.035], [0.75, 0.05], [0.9, 0.035], [0.97, 0.05], [1, 0.09]]);

export function saloon(c: CarShape): Body {
  const paint = new Part(), trim = new Part(), glass = new Part(), ring = new Ring(c.half, c.front, c.back, c.noseBend, c.tailBend), shoulder = curve(c.shoulder), crown = curve(c.crown), R = c.radius + 0.062;
  const arch = (z: number) => { let y = 0; for (const a of c.axles) { const d = Math.abs(z - a); if (d < R) y = c.radius + Math.sqrt(R * R - d * d); } return y; };
  const flare = (z: number, y: number) => { let f = 0; for (const a of c.axles) { const d = Math.hypot(z - a, y - c.radius) - R; f = Math.max(f, 1 - smooth(0, 0.11, d)); } return f * (c.rugged ? 0.03 : 0.022); };
  const ends = (u: number) => { const [, n] = ring.out(u); return [smooth(0.35, 0.9, n), smooth(0.35, 0.9, -n)]; };
  // v: 0..1 up the side, 1..2 over the bonnet, roof line and boot to the middle.
  const surface = (u: number, v: number, cutOut: boolean): V3 => {
    const [x, z] = ring.point(u), top = shoulder(z), side = Math.min(1, v), [nx, nz] = ring.out(u), [f, b] = ends(u); let y = c.sill + (top - c.sill) * side; const cut = cutOut && Math.abs(nz) < 0.6 ? arch(z) : 0; if (y < cut) y = Math.min(cut, top - 0.06);
    const w = (y - c.sill) / (top - c.sill), inset = SIDE(w) * (1 - f - b) + NOSE(w) * f + TAIL(w) * b - flare(z, y) * (1 - f - b) * (1 - smooth(0.8, 1, w)), px = Math.max(0, x - nx * inset), pz = z - nz * inset;
    if (v <= 1) return [px, y, pz]; const t = v - 1; return [px * (1 - t), top + crown(pz) * (1 - Math.pow(1 - t, 2.4)), pz];
  };
  const at = (u: number, v: number) => surface(u, v, true), whole = (u: number, v: number) => surface(u, v, false);
  const uz = (z: number) => ring.whereZ(z), gap = 0.0045, zs: number[] = []; for (let z = c.front - 0.32; z > c.back + 0.3; z -= 0.14) zs.push(z);
  for (const a of c.axles) for (let g = 0; g <= 18; g++) zs.push(a + Math.cos(g / 18 * Math.PI) * (R - 0.0005)); for (const a of c.axles) zs.push(a + R + 0.003, a - R - 0.003, a + R + 0.05, a - R - 0.05);
  const seams = [...c.doors, c.cabin.back + (c.estate ? 0.0 : 0.05)]; const cuts = seams.flatMap(z => [z + gap, z - gap]);
  const nose = [0, 0.09, 0.18, 0.3, 0.42, 0.52, 0.58, 0.64, 0.7, 0.76].map(x => ring.whereX(x * c.half / 0.9, true)), tail = [0, 0.1, 0.2, 0.3, 0.31, 0.45, 0.6, 0.7, 0.78, 0.83].map(x => ring.whereX(x * c.half / 0.9, false));
  const u0 = nose[nose.length - 1], u1 = tail[tail.length - 1], us = grid(...nose, ...tail, ...Array.from({ length: 5 }, (_, i) => u0 + (uz(c.front - 0.32) - u0) * i / 5), ...Array.from({ length: 5 }, (_, i) => u1 + (uz(c.back + 0.3) - u1) * i / 5), ...[...zs, ...cuts].map(uz));
  const vs = [0, 0.03, 0.07, 0.13, 0.22, 0.32, 0.42, 0.48, 0.54, 0.6, 0.66, 0.71, 0.74, 0.77, 0.81, 0.86, 0.91, 0.95, 0.98, 1, 1.02, 1.05, 1.09, 1.1, 1.12, 1.2, 1.33, 1.5, 1.7, 2];
  const isNose = (u: number) => ring.point(u)[1] > 0, near = (z: number, q: number) => Math.abs(z - q) < gap;
  const lampU = [ring.whereX(0.5 * c.half / 0.9, true), uz(c.front - 0.5)], tailU = [uz(c.back + 0.36), ring.whereX(0.3 * c.half / 0.9, false)], lampV = c.rugged ? [0.74, 0.91] : [0.71, 0.95], tailV = [0.66, 0.91];
  const covered = (z: number) => z < c.cabin.front - 0.22 && z > c.cabin.back + 0.2;
  skin(us, vs, at, (u, v) => {
    const z = ring.point(u)[1], front = isNose(u), end = ends(u)[front ? 0 : 1] > 0.4;
    if (v < 1) {
      if (end && !front && v < 0.22) return [trim, LOOK.rubber];
      if (v < (c.rugged ? 0.13 : 0.05)) return [trim, LOOK.rubber];
      if (v > 0.07 && c.doors.some(d => near(z, d)) && arch(z) < c.sill + (shoulder(z) - c.sill) * v) return [trim, LOOK.black];
      if (!front && end && v > 0.6 && Math.abs(v - 0.625) < 0.02 && !c.estate) return [paint, LOOK.paint];
      return [paint, LOOK.paint];
    }
    if (covered(z)) return null; if (v > 1.09 && v < 1.1) return [trim, LOOK.black]; if (!c.estate && v > 1.09 && near(z, c.cabin.back + 0.05)) return [trim, LOOK.black];
    return [paint, LOOK.paint];
  }, 0, whole);
  // Openings and lamps are pieces of the same surface, laid over the lacquer, so their outlines are smooth.
  const over = (u0: number, u1: number, low: (t: number) => number, high: (t: number) => number, k: Look, lift = 0.003, n = 14) => skin(span(u0, u1, n), [0, 0.25, 0.5, 0.75, 1], (u, v) => { const t = (u - u0) / (u1 - u0), a = low(t); return at(u, a + (high(t) - a) * v); }, () => [trim, k], lift), nx = (x: number) => ring.whereX(x * c.half / 0.9, true);
  over(lampU[0], lampU[1], t => lampV[0] + t * 0.1, t => lampV[1] - (1 - t) * 0.02, LOOK.gloss, 0.006); over(tailU[0], tailU[1], t => tailV[0] + (1 - t) * 0.05, () => tailV[1], LOOK.smoke, 0.006);
  const mouth = c.rugged ? [0.47, 0.5, 0.91] : [0.4, 0.6, 0.86], low = c.rugged ? [0.6, 0.13, 0.32] : [0.62, 0.13, 0.42]; over(0, nx(mouth[0]), t => mouth[1] + t ** 6 * 0.03, t => mouth[2] - t ** 6 * 0.02, LOOK.black); over(0, nx(low[0]), () => low[1], t => low[2] - t ** 3 * 0.06, LOOK.black);
  if (c.rugged) for (const a of c.axles) for (let g = 0; g < 24; g++) { const edge = (q: number, r: number): V3 => { const w = -0.08 + q / 24 * (Math.PI + 0.16), z = a + Math.cos(w) * r, y = Math.max(c.sill, c.radius + Math.sin(w) * r), p = whole(uz(z), (y - c.sill) / (shoulder(z) - c.sill)); return [p[0] + 0.012, y, z]; }, q = [edge(g, R - 0.002), edge(g, R + 0.07), edge(g + 1, R + 0.07), edge(g + 1, R - 0.002)]; trim.pair([...q].reverse(), LOOK.rubber); const inward = (p: V3): V3 => [p[0] - 0.03, p[1], p[2]]; trim.pair([q[1], inward(q[1]), inward(q[2]), q[2]].reverse(), LOOK.rubber); }
  lights(c, trim, glass, at, ring, lampU, lampV, tailU, tailV); nosePieces(c, trim, at, ring); wells(c, trim, R, at, ring); cabin(c, paint, trim, glass, ring, shoulder, crown);
  // Handles, mirrors, plates, sill, underside.
  for (const d of c.doors.slice(1)) { const z = d + 0.26, p = at(uz(z), 0.83), q = at(uz(z - 0.19), 0.83); for (const s of [-1, 1]) { paint.tube([[s * (p[0] - 0.01), p[1], p[2]], [s * (p[0] + 0.028), p[1] + 0.004, p[2] - 0.03], [s * (q[0] + 0.03), q[1] + 0.004, q[2] + 0.03], [s * (q[0] - 0.01), q[1], q[2]]], [0.008, 0.013, 0.013, 0.008], 8, LOOK.paint); } }
  const m = c.cabin.front - 0.42, my = shoulder(m) + 0.115, mx = c.half + 0.015; for (const s of [-1, 1]) { trim.tube([[s * (mx - 0.24), my - 0.1, m + 0.02], [s * (mx - 0.13), my - 0.07, m + 0.02], [s * (mx - 0.04), my - 0.02, m + 0.02]], [0.032, 0.026, 0.022], 10, LOOK.gloss); paint.cushion([s * mx, my + 0.03, m + 0.025], [0.23, 0.15, 0.13], LOOK.paint, 0, 0.55, 16); trim.box([s * mx, my + 0.03, m - 0.04], [0.165, 0.095, 0.006], LOOK.mirror, 0.002); trim.box([s * (mx + 0.1), my + 0.03, m + 0.045], [0.026, 0.012, 0.06], s > 0 ? LOOK.left : LOOK.right, 0.006); }
  trim.box([0, c.sill + 0.03, (c.axles[0] + c.axles[1]) / 2], [c.half * 2 - 0.2, 0.05, c.axles[0] - c.axles[1] - R * 2], LOOK.under, 0); trim.box([0, c.sill + 0.05, (c.front + c.axles[0] + R) / 2 - 0.14], [c.half * 1.2, 0.04, c.front - c.axles[0] - R - 0.12], LOOK.under, 0); trim.box([0, c.sill + 0.05, (c.back + c.axles[1] - R) / 2 + 0.08], [c.half * 1.1, 0.04, c.axles[1] - R - c.back - 0.05], LOOK.under, 0);
  for (const a of c.axles) trim.tube([[-c.half + 0.2, c.radius, a], [c.half - 0.2, c.radius, a]], 0.04, 6, LOOK.dark); trim.tube([[0.45, c.sill + 0.02, c.back + 0.35], [0.45, c.sill + 0.02, c.back + 0.06]], 0.032, 10, LOOK.chrome);
  return { paint, trim, glass, axles: c.axles, radius: c.radius, track: c.half - 0.115, driver: [0.37, c.sill + 0.08 + (c.rugged ? 0.08 + 0.33 : 0.27), c.cabin.post + (c.rugged ? 0.02 : 0.06)], lean: c.rugged ? 0.1 : 0.34, plates: { front: [0, at(0, c.rugged ? 0.41 : 0.51)[1], at(0, c.rugged ? 0.41 : 0.51)[2] + 0.02], back: [0, at(1, c.estate ? 0.7 : 0.72)[1], at(1, c.estate ? 0.7 : 0.72)[2] - 0.018] } };
}

type At = (u: number, v: number) => V3;
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
function lights(c: CarShape, trim: Part, glass: Part, at: At, ring: Ring, lampU: number[], lampV: number[], tailU: number[], tailV: number[]) {
  const slope = (u: number) => lampV[0] + (u - lampU[0]) / (lampU[1] - lampU[0]) * 0.1, bar = (a: number, b: number, v0: (u: number) => number, high: number, k: Look | ((s: number) => Look), lift: number) => skin(span(a, b, 9), [0, 1], (u, v) => at(u, v0(u) + v * high), () => [trim, k], lift);
  const L = lampU[1] - lampU[0]; bar(lampU[0] + L * 0.04, lampU[1] - L * 0.05, u => lampV[1] - 0.045 - (u - lampU[0]) / L * 0.0, 0.024, LOOK.head, 0.01); bar(lampU[0] + L * 0.66, lampU[1] - L * 0.06, u => slope(u) + 0.03, 0.045, s => s > 0 ? LOOK.left : LOOK.right, 0.01);
  // Two projector lenses in chrome cups on each side.
  for (const [t, r] of [[0.2, 0.034], [0.45, 0.034]]) { const u = lampU[0] + L * t, p = at(u, (slope(u) + lampV[1]) / 2 - 0.02); for (const s of [-1, 1]) { trim.tube([[s * p[0], p[1], p[2] - 0.03], [s * p[0], p[1], p[2] + 0.006]], [r * 0.9, r * 1.22], 14, LOOK.reflector); trim.tube([[s * p[0], p[1], p[2]], [s * p[0], p[1], p[2] + 0.012], [s * p[0], p[1], p[2] + 0.016]], [r, r * 0.8, r * 0.3], 14, LOOK.head); } }
  skin(span(lampU[0], lampU[1], 10), [0, 0.5, 1], (u, v) => at(u, slope(u) + (lampV[1] - slope(u)) * v), () => [glass, LOOK.glass], 0.02);
  const T = tailU[1] - tailU[0], h = tailV[1] - tailV[0]; bar(tailU[0] + T * 0.03, tailU[1] - T * 0.02, () => tailV[0] + h * 0.66, h * 0.2, LOOK.tail, 0.01); bar(tailU[0] + T * 0.03, tailU[0] + T * 0.62, () => tailV[0] + h * 0.12, h * 0.16, LOOK.tail, 0.01);
  bar(tailU[0] + T * 0.1, tailU[0] + T * 0.6, () => tailV[0] + h * 0.38, h * 0.18, s => s > 0 ? LOOK.left : LOOK.right, 0.01); bar(tailU[0] + T * 0.68, tailU[1] - T * 0.04, () => tailV[0] + h * 0.14, h * 0.3, LOOK.reverse, 0.01);
  for (const s of [-1, 1]) { const p = at(ring.whereX(0.62, false), 0.3); trim.box([s * p[0], p[1], p[2] - 0.004], [0.16, 0.03, 0.012], LOOK.smoke, 0.004); } trim.box([0, c.cabin.roof - 0.135, c.cabin.roofBack - 0.03], [0.3, 0.014, 0.02], LOOK.tail, 0.004);
}
function nosePieces(c: CarShape, trim: Part, at: At, ring: Ring) {
  const along = (v: number, x: number, lift: number): V3[] => span(-1, 1, 14).map(s => { const p = at(ring.whereX(Math.abs(s) * x * c.half / 0.9, true), v); return [Math.sign(s) * p[0], p[1], p[2] + lift]; });
  const [a, b, w] = c.rugged ? [0.53, 0.88, 0.45] : [0.63, 0.835, 0.38]; for (let k = 0; k < 5; k++) trim.tube(along(a + (b - a) * k / 4, w, 0.004), 0.0075, 6, k % 4 ? LOOK.dark : LOOK.chrome); for (const s of [-1, 1]) { const p = at(ring.whereX(w * c.half / 0.9, true), a), q = at(ring.whereX(w * c.half / 0.9, true), b); trim.tube([[s * p[0], p[1], p[2] + 0.004], [s * q[0], q[1], q[2] + 0.004]], 0.0075, 6, LOOK.chrome); }
  for (const v of c.rugged ? [0.18, 0.25] : [0.19, 0.26, 0.33]) trim.tube(along(v, 0.56, 0.0), 0.007, 5, LOOK.dark);
  const m = at(0, (a + b) / 2); trim.tube([[0, m[1], m[2]], [0, m[1], m[2] + 0.02]], [0.052, 0.046], 20, LOOK.chrome); trim.tube([[0, m[1], m[2] + 0.018], [0, m[1], m[2] + 0.024]], 0.034, 16, LOOK.gloss);
  const f = at(0, c.rugged ? 0.41 : 0.51), r = at(1, c.estate ? 0.7 : 0.72); trim.box([0, f[1], f[2] + 0.008], [0.5, 0.125, 0.02], LOOK.black, 0.006); trim.box([0, r[1], r[2] - 0.006], [0.52, 0.14, 0.02], LOOK.black, 0.006); const q = at(1, 0.86); trim.tube([[-0.13, q[1] + 0.02, q[2] - 0.012], [0.13, q[1] + 0.02, q[2] - 0.012]], 0.009, 6, LOOK.chrome);
}
/** Dark linings behind the wheels, open downwards. */
export function wells(c: CarShape, trim: Part, R: number, at: At, ring: Ring) {
  for (const a of c.axles) { const n = 18, outer = (g: number): V3 => { const z = a + Math.cos(g) * R, y = c.radius + Math.sin(g) * R, p = at(ring.whereZ(z), 0.4); return [Math.min(c.half + 0.03, p[0] + 0.004), y, z]; }; for (let k = 0; k < n; k++) { const g0 = k / n * Math.PI, g1 = (k + 1) / n * Math.PI, p = outer(g0), q = outer(g1), dir = (g: number): V3 => [0, -Math.sin(g), -Math.cos(g)]; trim.pair([p, [0.5, p[1], p[2]], [0.5, q[1], q[2]], q], LOOK.under, [dir(g0), dir(g0), dir(g1), dir(g1)]); trim.pair([[0.5, c.radius, a], [0.5, q[1], q[2]], [0.5, p[1], p[2]]], LOOK.under); } }
}
function cabin(c: CarShape, paint: Part, trim: Part, glass: Part, body: Ring, shoulder: (z: number) => number, crown: (z: number) => number) {
  const k = c.cabin, mid = (k.front + k.back) / 2, top = (k.roofFront + k.roofBack) / 2, low = new Ring(k.half, k.front - mid, k.back - mid, 3.6, c.estate ? 6 : 4), high = new Ring(k.roofHalf, k.roofFront - top, k.roofBack - top, 4.5, 5);
  const base = (x: number, z: number) => { const wide = body.point(body.whereZ(z))[0] - 0.06; return shoulder(z) + crown(z) * (1 - Math.pow(Math.min(1, Math.max(0, x / wide)), 2.4)) - 0.012; };
  // t: 0..1 from the belt line to the roof edge, 1..2 over the roof. The corners of both outlines are matched by position, not by length.
  const pair = (u: number) => { const [x, z] = low.point(u); const g = z > 0 ? high.whereX(Math.min(k.roofHalf - 1e-4, x / k.half * k.roofHalf), true) : high.whereX(Math.min(k.roofHalf - 1e-4, x / k.half * k.roofHalf), false), e = (z + mid - k.back) / (k.front - k.back), hz = high.whereZ(k.roofBack - top + (k.roofFront - k.roofBack) * e), side = smooth(0.965, 0.998, x / k.half); return [x, z + mid, g + (hz - g) * side]; };
  const at = (u: number, t: number): V3 => {
    const [x, z, h] = pair(u), [hx, hz0] = high.point(h), hz = hz0 + top, y0 = base(x, z), s = Math.min(1, t), out = Math.sin(s * Math.PI) * 0.022, [nx, nz] = low.out(u), bow = (hz - top) / (k.roofFront - top), roofY = k.roof - 0.045 - bow * bow * 0.05, px = x + (hx - x) * s + nx * out, pz = z + (hz - z) * s + nz * out * 1.2;
    if (t <= 1) return [px, y0 + (roofY - y0) * s, pz]; const w = t - 1; return [hx * (1 - w), roofY + 0.045 * (1 - Math.pow(1 - w, 2.6)), hz];
  };
  const uz = (z: number) => low.whereZ(z - mid), A = [low.whereX(k.half * 0.86, true), uz(k.front - 0.36)], B = [uz(k.post + 0.05), uz(k.post - 0.05)], C = c.estate ? [uz(c.doors[2] + 0.05), uz(c.doors[2] - 0.05)] : null, D = [uz(c.estate ? k.back + 0.42 : k.back + 0.62), low.whereX(k.half * (c.estate ? 0.84 : 0.8), false)], e = 0.004;
  const pane = (u: number, t: number): boolean => t > 0.075 && t < 0.9 && (u < A[0] || (u > A[1] && u < D[0] && !(u > B[0] && u < B[1]) && !(C && u > C[0] && u < C[1])) || (u > D[1] && (!c.estate || t > 0.2)));
  const seal = (u: number, t: number) => t < 0.075 || (t >= 0.9 && t < 0.935) || (u > B[0] - e && u < B[1] + e) || !!(C && u > C[0] - e && u < C[1] + e) || (u > A[0] - e * 4 && u < A[0]) || (u > A[1] - e && u < A[1] + e * 2) || (u > D[0] - e && u < D[0] + e * 2) || (u > D[1] && u < D[1] + e * 4);
  const us = grid(...span(0, A[0] - e * 4, 9), A[0], ...span(A[0], A[1], 4), A[1] + e * 2, A[1] - e, ...span(A[1] + e * 2, B[0], 8), ...B, B[0] - e, B[1] + e, ...(C ? [...span(B[1], C[0], 7), ...C, C[0] - e, C[1] + e, ...span(C[1], D[0], 6)] : span(B[1], D[0], 9)), D[0] - e, D[0] + e * 2, ...span(D[0], D[1], 5), D[1] + e * 4, ...span(D[1] + e * 4, 1, 8));
  const ts = grid(0, 0.035, 0.075, 0.14, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.935, 0.97, 1, 1.03, 1.08, 1.16, 1.3, 1.5, 1.75, 2), roof = (u: number) => u;
  skin(us, ts, at, (u, t) => { if (pane(u, t)) return null; return seal(u, t) && t < 1 ? [trim, LOOK.gloss] : [paint, LOOK.paint]; }); void roof;
  skin(us, ts.filter(t => t <= 0.935), at, (u, t) => pane(u, t) ? [glass, LOOK.glass] : null, -0.006);
  // Inside: the headlining and the posts seen from within.
  const lining = at(low.whereX(0.02, true), 1.9); trim.box([0, lining[1] - 0.105, (k.roofFront + k.roofBack) / 2], [k.roofHalf * 2 - 0.2, 0.02, k.roofFront - k.roofBack - 0.44], LOOK.pale, 0.005);
  const floor = c.sill + 0.08, front = k.front - 0.42, belt = shoulder(0) - 0.02; trim.box([0, floor, (front + k.back) / 2 + 0.35], [c.half * 2 - 0.26, 0.03, front - k.back - 0.3], LOOK.cloth, 0);
  for (const s of [-1, 1]) { trim.box([s * (k.half - 0.045), (floor + belt) / 2, (front + k.back) / 2 + 0.3], [0.07, belt - floor, front - k.back - 0.55], LOOK.panel, 0.02); trim.box([s * (k.half - 0.12), belt - 0.2, 0.2], [0.1, 0.06, 0.5], c.seats, 0.025); trim.box([s * (k.half - 0.12), belt - 0.2, -0.75], [0.1, 0.06, 0.45], c.seats, 0.025); }
  cockpit(trim, k.half - 0.04, floor + (c.rugged ? 0.04 : 0), front - 0.12, 0.37); for (const s of [-1, 1]) seat(trim, s * 0.37, floor + (c.rugged ? 0.08 : 0.02), k.post + 0.12, 0.5, c.seats); seat(trim, 0, floor + (c.rugged ? 0.1 : c.estate ? 0.04 : -0.04), k.post - (c.estate ? 0.76 : 0.64), 1.24, c.seats, [-0.42, 0, 0.42]);
  trim.box([0, belt - 0.06, c.estate ? k.back + 0.5 : k.back + 0.42], [k.half * 2 - 0.14, 0.03, c.estate ? 0.55 : 0.5], LOOK.panel, 0.01); trim.box([0, k.roof - 0.16, k.roofFront - 0.1], [0.24, 0.07, 0.03], LOOK.black, 0.015); trim.box([0, k.roof - 0.16, k.roofFront - 0.118], [0.22, 0.055, 0.004], LOOK.mirror, 0);
  for (const s of [-1, 1]) { const w0 = at(low.whereX(0.1 + (s > 0 ? 0 : 0.42), true), 0.05), w1 = at(low.whereX(0.62, true), 0.14), w2 = at(low.whereX(0.03, true), 0.1); if (s > 0) trim.tube([[w0[0], w0[1] + 0.01, w0[2] + 0.02], [w1[0], w1[1] + 0.012, w1[2] + 0.018]], 0.008, 5, LOOK.black); else trim.tube([[-w0[0], w0[1] + 0.01, w0[2] + 0.02], [w2[0], w2[1] + 0.012, w2[2] + 0.018]], 0.008, 5, LOOK.black); }
  const fin = at(1, 1.9); void fin; paint.box([0, k.roof - 0.018, k.roofBack + 0.24], [0.035, 0.05, 0.14], LOOK.paint, 0.016, -0.18);
  if (c.rugged) for (const s of [-1, 1]) trim.tube([[s * (k.roofHalf - 0.05), k.roof - 0.05, k.roofFront - 0.22], [s * (k.roofHalf - 0.05), k.roof - 0.005, k.roofFront - 0.34], [s * (k.roofHalf - 0.05), k.roof + 0.012, (k.roofFront + k.roofBack) / 2], [s * (k.roofHalf - 0.05), k.roof - 0.005, k.roofBack + 0.32], [s * (k.roofHalf - 0.05), k.roof - 0.05, k.roofBack + 0.2]], 0.015, 8, LOOK.dark);
}
