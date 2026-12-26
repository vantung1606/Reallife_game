// Trees of the city: node Tools/art/chibi/trees.mjs [part of a name …]. Drawn in metres and written at a quarter of that size, because the files keep places within two metres. Read by WebClient/src/world/trees.ts.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ball, clamp, egg, join, noise, rod, V } from './field.mjs';
import { lumps, Prop } from './prop.mjs';

/** Metres in a unit of the files; as in trees.ts. */
const SCALE = 4, LEAF = 0, BARK = 1, BLOSSOM = 2, FRUIT = 3;
const out = fileURLToPath(new URL('../../../WebClient/public/assets/chibi/trees', import.meta.url)), wanted = process.argv.slice(2), TURN = Math.PI * 2; mkdirSync(out, { recursive: true });
const quarter = v => v.map(q => q / SCALE), small = (o, f, from, to, { size, reach = 1, error = 0.05, ...more }) => o.add(p => f([p[0] * SCALE, p[1] * SCALE, p[2] * SCALE]) / SCALE, quarter(from), quarter(to), { size: size / SCALE, reach: reach / SCALE, error, ...more });

/** Cushions of leaves that grow into each other. */
const cushions = (list, k) => { const f = list.map(([x, y, z, r, h = r * 0.88]) => egg([x, y, z], [r, h, r])); return p => f.reduce((d, g) => join(d, g(p), k), 1e3); };
/** The same with rounded tufts on it, thickest where light falls and flat underneath. */
const tufted = (f, size, deep, seed = 0) => p => { const d = f(p); return d > deep * 2 ? d - deep * 0.9 : (d - deep * lumps(p, size, seed)) * 0.72; };
/** A trunk with toes that hold on to the ground, bending a little; branches go up into the crown. */
function trunk({ tall, wide, bend = 0.12, toes = 5, branches = [] }) {
  const arms = branches.map(([y, to, r]) => rod([bend * Math.sin(y * 1.1), y, 0], to, wide * r, wide * r * 0.62));
  return p => { const y = p[1], a = Math.atan2(p[0], p[2]), foot = Math.pow(clamp(1 - y / 0.85), 2.2), R = wide * (1 - 0.3 * clamp(y / tall)) * (1 + foot * (0.75 + 0.5 * Math.cos(a * toes + 0.6))) + wide * 0.05 * Math.cos(a * 8 + 2.4 * noise(0, y * 1.4, 0)); let d = Math.max(Math.hypot(p[0] - bend * Math.sin(y * 1.1), p[2]) - R, y - tall) * 0.8; for (const f of arms) d = join(d, f(p), wide * 0.6); return d; };
}

const TREES = {
  // The shade tree of the pavements: a cloud on a sturdy trunk.
  cay_xanh(o) {
    const crown = cushions([[0, 5.2, 0, 2.05, 2.0], [1.75, 4.2, 0.55, 1.45], [-1.7, 4.45, 0.7, 1.45], [-0.65, 4.05, -1.75, 1.4], [1.0, 4.7, -1.45, 1.25], [0.25, 3.95, 1.85, 1.35], [-0.75, 5.75, 0.95, 1.15], [0.95, 5.85, 0.75, 1.1]], 0.16);
    small(o, tufted(crown, 0.86, 0.3), [-3.6, 2.4, -3.6], [3.7, 7.7, 3.7], { size: 0.105, faces: [3000, 760, 120], reach: 1.1 });
    small(o, trunk({ tall: 3.9, wide: 0.3, branches: [[2.1, [1.25, 3.7, 0.35], 0.6], [2.4, [-1.2, 3.9, 0.45], 0.52], [2.3, [-0.35, 3.8, -1.1], 0.5]] }), [-1, -0.08, -1.4], [1.6, 4, 1], { size: 0.06, slot: BARK, faces: [900, 210, 26] });
  },
  // Tall and slender, three cushions on top of each other.
  cay_cao(o) {
    const crown = cushions([[0, 3.75, 0, 1.75, 1.25], [1.0, 3.55, 0.65, 1.0], [-1.0, 3.6, -0.5, 1.0], [-0.35, 3.5, 1.05, 0.95], [0.1, 5.15, 0.05, 1.5, 1.25], [-0.75, 4.95, 0.75, 0.9], [0.85, 5.05, -0.65, 0.9], [0.05, 6.5, 0, 1.12, 1.25]], 0.14);
    small(o, tufted(crown, 0.8, 0.27, 5), [-2.5, 2.2, -2.5], [2.5, 8.1, 2.5], { size: 0.1, faces: [2900, 740, 120], reach: 1.1 });
    small(o, trunk({ tall: 3.4, wide: 0.25, bend: 0.08, toes: 4, branches: [[2.1, [0.7, 3.3, 0.4], 0.55], [2.25, [-0.7, 3.4, -0.35], 0.5]] }), [-1, -0.08, -1], [1.1, 3.6, 1], { size: 0.055, slot: BARK, faces: [760, 180, 24] });
  },
  // Flamboyant: a wide flat umbrella, flowers on top and green beneath.
  cay_phuong(o) {
    const list = [[0, 5.05, 0, 1.8, 1.3], [2.15, 4.35, 0.6, 1.4, 1.02], [-2.1, 4.6, 0.7, 1.4, 1.05], [-0.8, 4.35, -2.1, 1.4, 1.0], [1.35, 4.75, -1.75, 1.3, 1.0], [0.3, 4.25, 2.15, 1.4, 1.0], [-1.9, 4.2, -1.0, 1.1, 0.85]], crown = cushions(list, 0.14), under = tufted(crown, 0.8, 0.22, 9);
    small(o, under, [-4, 3, -4], [4, 6.9, 4.1], { size: 0.1, faces: [1700, 460, 70], reach: 0.9 });
    // Sheets of blossom lie on the cushions with a wavy edge.
    const top = tufted(p => crown(p) - 0.13, 0.62, 0.24, 21), edge = p => { const h = list.reduce((s, [x, y, z, r]) => { const w = Math.exp(-((p[0] - x) ** 2 + (p[2] - z) ** 2) / (r * r * 0.6)); return [s[0] + w * y, s[1] + w]; }, [0, 1e-6]); return h[0] / h[1] - 0.12 + 0.62 * noise(p[0] * 1.25, 3, p[2] * 1.25) + 0.2 * noise(p[0] * 3.1, 8, p[2] * 3.1); };
    small(o, p => -join(-top(p), -(edge(p) - p[1]) * 0.7, 0.14), [-4.1, 3.2, -4.1], [4.1, 7.1, 4.2], { size: 0.1, slot: BLOSSOM, faces: [2300, 560, 84], reach: 0.8 });
    small(o, trunk({ tall: 2.7, wide: 0.3, bend: 0.2, branches: [[1.7, [1.75, 4.0, 0.45], 0.68], [1.9, [-1.6, 4.1, 0.5], 0.62], [1.8, [-0.5, 4.0, -1.55], 0.6], [2.1, [0.3, 4.0, 1.5], 0.52]] }), [-2, -0.08, -2], [2.1, 4.3, 1.9], { size: 0.06, slot: BARK, faces: [1050, 250, 34] });
  },
  // Coconut palm: a ringed stem that leans, broad fronds cut into fingers, nuts between them.
  cay_dua(o) {
    const lean = y => [0.42 * Math.sin(y * 0.26), 0.14 * Math.sin(y * 0.42)], top = 6.3, [hx, hz] = lean(top);
    small(o, p => { const y = p[1], [x, z] = lean(y), step = y / 0.44, ring = 0.03 * (1 - Math.abs((step - Math.floor(step)) * 2 - 1)); return Math.max(Math.hypot(p[0] - x, p[2] - z) - (0.2 - 0.05 * clamp(y / top) + 0.17 * Math.pow(clamp(1 - y / 0.7), 2) + ring), y - top) * 0.8; }, [-0.5, -0.08, -0.5], [0.9, 6.4, 0.6], { size: 0.05, slot: BARK, faces: [1300, 260, 34] });
    small(o, p => [0, 1, 2, 3].reduce((d, k) => Math.min(d, egg([hx + 0.27 * Math.sin(k * 1.7 + 0.4), top - 0.28 - 0.05 * (k % 2), hz + 0.27 * Math.cos(k * 1.7 + 0.4)], [0.17, 0.21, 0.17])(p)), ball([hx, top - 0.02, hz], 0.24)(p)), [-0.4, 5.6, -0.7], [1, 6.7, 0.9], { size: 0.035, slot: FRUIT, faces: [420, 120, 14] });
    o.direct([[12, 9, 2], [10, 5, 1], [8, 0, 0]].map(([count, fingers, fold]) => fronds(count, fingers, fold, [hx, top, hz])), { slot: LEAF });
  }
};

/** Leaves of a palm as a mesh of their own. fingers: on each side of a frond, or 0 for a plain blade; fold: points across a finger. */
function fronds(count, fingers, fold, [hx, hy, hz]) {
  const position = [], normal = [], index = [], light = [], put = (q, n, l) => { position.push(q[0] / SCALE, q[1] / SCALE, q[2] / SCALE); normal.push(...V.unit(n)); light.push(Math.round(255 * clamp(l, 0.2, 1))); return position.length / 3 - 1; };
  for (let k = 0; k < count; k++) {
    const age = (k * 7 % count) / count, turn = k * TURN / count + 0.25 * Math.sin(k * 5.1), long = 2.75 + 0.35 * Math.sin(k * 2.3), d = [Math.sin(turn), 0, Math.cos(turn)], side = [d[2], 0, -d[0]], rise = 0.95 - age * 0.95, spine = [], up = []; let r = 0.1, y = hy + 0.08, a = rise;
    const steps = 14; for (let i = 0; i <= steps; i++) { spine.push([hx + d[0] * r, y, hz + d[2] * r]); up.push(V.unit([-d[0] * Math.sin(a), Math.cos(a), -d[2] * Math.sin(a)])); r += Math.cos(a) * long / steps; y += Math.sin(a) * long / steps; a -= (1.55 + age * 0.35) / steps; }
    const at = t => { const q = clamp(t) * steps, i = Math.min(steps - 1, Math.floor(q)), f = q - i; return { c: [0, 1, 2].map(c => spine[i][c] + (spine[i + 1][c] - spine[i][c]) * f), u: up[i], ahead: V.unit(V.sub(spine[i + 1], spine[i])) }; }, bright = t => (0.62 + 0.38 * t) * (1 - 0.18 * age), wide = t => 0.78 * Math.pow(Math.sin(Math.PI * clamp(0.1 + t * 0.86)), 0.8);
    if (!fingers) { const n = 5, row = []; for (let i = 0; i <= n; i++) { const t = i / n, { c, u } = at(t), w = wide(t) * 0.8; row.push([-1, 0, 1].map(s => put(V.add(V.add(c, V.mul(side, s * w)), V.mul(u, -Math.abs(s) * w * 0.42)), V.add(u, V.mul(side, s * 0.35)), bright(t) * (s ? 1 : 0.86)))); } for (let i = 0; i < n; i++) for (const s of [0, 1]) index.push(row[i][s], row[i][s + 1], row[i + 1][s + 1], row[i][s], row[i + 1][s + 1], row[i + 1][s]); continue; }
    for (const s of [-1, 1]) for (let f = 0; f < fingers; f++) {
      const t0 = 0.05 + f / fingers * 0.93, t1 = Math.min(1, t0 + 1.12 / fingers), a0 = at(t0), a1 = at(t1), mid = at((t0 + t1) / 2), w = wide((t0 + t1) / 2), forward = 0.42 + 0.3 * t0, tip = V.add(V.add(V.add(mid.c, V.mul(side, s * w)), V.mul(mid.ahead, forward)), V.mul(mid.u, -w * 0.5)), n = V.add(mid.u, V.mul(side, s * 0.35)), l = bright(t0);
      const p0 = put(a0.c, V.add(a0.u, V.mul(side, s * 0.1)), l * 0.8), p1 = put(a1.c, V.add(a1.u, V.mul(side, s * 0.1)), l * 0.86), pt = put(tip, n, l * 1.05); if (!fold) { index.push(p0, p1, pt); continue; }
      // The belly of the finger: broad in the middle, a little higher along its own rib.
      const b0 = put(V.add(V.add(V.add(a0.c, V.mul(side, s * w * 0.55)), V.mul(mid.ahead, forward * 0.32)), V.mul(mid.u, -w * 0.18)), V.add(n, V.mul(mid.ahead, -0.5)), l * 0.93), b1 = put(V.add(V.add(V.add(a1.c, V.mul(side, s * w * 0.55)), V.mul(mid.ahead, forward * 0.5)), V.mul(mid.u, -w * 0.2)), V.add(n, V.mul(mid.ahead, 0.4)), l), rib = put(V.add(V.add(V.add(mid.c, V.mul(side, s * w * 0.55)), V.mul(mid.ahead, forward * 0.45)), V.mul(mid.u, -w * 0.08)), n, l * 1.04);
      const faces = fold > 1 ? [[p0, b0, rib], [p0, rib, p1], [p1, rib, b1], [b0, pt, rib], [rib, pt, b1]] : [[p0, b0, p1], [p1, b0, b1], [b0, pt, b1]]; for (const q of faces) index.push(...q);
    }
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), light: Uint8Array.from(light), index: Uint32Array.from(index) };
}

for (const [name, make] of Object.entries(TREES)) if (!wanted.length || wanted.some(w => name.includes(w))) { const o = new Prop(name, out); make(o); o.write(); }
