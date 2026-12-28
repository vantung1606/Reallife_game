// Tools for cutting clothes: every garment is a distance around the body, cut at its openings, with folds, seams and turned edges.
import { alongArm, ARM, armSide, ARMHOLE, boneIndex, BONES, joint, sleeveReach } from './body.mjs';
import { both, box, clamp, curve, cut, egg, join, mix, noise, rod, smooth, V } from './field.mjs';
import { mesh } from './nets.mjs';
import { KIND, Part, shade } from './part.mjs';

export { ARM, armSide };
const A = joint('armL'), E = joint('foreL'), W = joint('handL'), F = joint('fingersL'), half = p => [Math.abs(p[0]), p[1], p[2]];
const upper = rod(A, E, 0), lower = rod(E, V.add(W, V.mul(V.sub(W, E), 0.4)), 0);
/** How far a place is from the line of the closer arm. */
export const fromArm = p => { const q = half(p); return Math.min(upper(q), lower(q)); };
/** 0 at the armpit, 1 on the sleeve itself. */
export const onSleeve = p => smooth(0.002, -0.024, armSide(p));
/** Sideways round the leg on this side. */
export const legAt = y => [mix(0.12, 0.084, smooth(0.1, 0.45, y)), mix(-0.016, 0.014, smooth(0.2, 0.45, y))];
/** A real armhole: below it a sleeve and the side of a garment are two surfaces with air between them, however thick the cloth is. Without it both grow into one web from the armpit to the hip. */
export const armhole = (f, p) => { const y = p[1]; if (y > ARMHOLE + 0.02 || y < 0.5) return f; const side = armSide(p), a = Math.abs(side); if (side < 0 && y < ARMHOLE) f = Math.max(f, fromArm(p) - sleeveReach(alongArm(p)) + 0.006 - 0.05 * smooth(ARMHOLE - 0.02, ARMHOLE, y)); if (a > 0.03) return f; const gap = 0.0025 + 0.0065 * smooth(ARMHOLE, ARMHOLE - 0.09, y); return both(f, Math.min(gap - a, ARMHOLE - y), 0.005); };
/** The same between the legs: two tubes that part below the crotch, wider apart than one cell of the mesh. */
export const crotch = (f, p) => (p[1] < 0.545 ? both(f, 0.0024 + 0.0022 * smooth(0.5, 0.44, p[1]) - Math.abs(p[0]) - 0.04 * smooth(0.502, 0.535, p[1]), 0.003) : f);
export const LEG = { crotch: 0.515, knee: 0.325, ankle: 0.1 };

export class Tailor {
  constructor(b, skull) { this.body = b; this.skull = skull; this.near = b.grid; this.soft = b.grid.soft(9); this.smooth = b.grid.soft(26); }
  skin(p) { return this.near.at(p); }
  /** Distance to a body without small dents, as cloth sees it. */
  under(p) { return this.soft.at(p); }
  /** The same without the arms. */
  trunk(p) { const a = armSide(p); return Math.max(this.soft.at(p), a < 0 ? a * -7 : -a); }
  /** Cloth of some thickness on the trunk that stops before the arm. */
  vest(p, loose) { return Math.max(this.trunk(p) - loose, p[1] < 0.84 ? 0.004 - armSide(p) : -1); }
  /** Even smoother: for thick and loose things. */
  wide(p) { return this.smooth.at(p); }
  /** Distance to the head without ears. */
  head(p) { return this.skull.distance(p); }
  start(name) { this.long = null; this.flat = false; return new Garment(this, name); }
}
/** Soft folds: ridges that run along a direction, stronger where asked. */
export const folds = (p, dir, size, seed = 0) => { const a = V.dot(p, dir) / size + 1.3 * noise(p[0] * 11 + seed, p[1] * 11, p[2] * 11 + seed); return Math.sin(a * 6.2832); };
/** Creases of a sleeve near elbow and cuff, metres. */
export const sleeveFolds = (p, amount = 0.0032) => { const a = armSide(p) < 0 ? alongArm(p) : -1; if (a < 0) return 0; amount *= onSleeve(p); const n = noise(p[0] * 30, p[1] * 18, p[2] * 30); return amount * (Math.sin(a * 190 + n * 2.6 + p[2] * 30) * (0.35 + 0.65 * Math.exp(-(((a - ARM.elbow) / 0.05) ** 2)))) * smooth(0.02, 0.07, a); };
/** Creases around the waist and hem of a top. */
export const bodyFolds = (p, amount = 0.003, waist = 0.68) => { const n = noise(p[0] * 9 + 3, p[1] * 16, p[2] * 9), side = smooth(0.02, 0.1, Math.abs(p[0])); return amount * Math.sin(p[1] * 95 + n * 3.4 + Math.abs(p[0]) * 26) * Math.exp(-(((p[1] - waist) / 0.09) ** 2)) * (0.4 + 0.6 * side); };
/** Creases of trousers: at the crotch, behind the knee and above the shoe. */
export const legFolds = (p, amount = 0.0032) => { const n = noise(p[0] * 13, p[1] * 13, p[2] * 13 + 5), y = p[1]; return amount * (Math.sin(y * 150 + n * 3 + Math.abs(p[0]) * 30) * (Math.exp(-(((y - 0.31) / 0.05) ** 2)) + 0.9 * Math.exp(-(((y - 0.115) / 0.045) ** 2))) + 0.8 * Math.sin((y * 0.8 - Math.abs(Math.abs(p[0]) - 0.02) * 1.2) * 130 + n * 2) * Math.exp(-(((y - 0.5) / 0.05) ** 2))); };

const B = BONES.length, bone = (w, name, k) => { w[boneIndex(name)] += k; };
/** Weights of things that hang from the hips, such as skirts and coat tails. hold: how much they follow the thighs at their end. */
export const hanging = (body, { top = 0.58, end = 0.32, hold = 0.75, shin = 0, long = 0 } = {}) => p => {
  const w = new Float32Array(B), lap = smooth(-0.03, 0.09, p[2]), t = smooth(top + 0.03 * lap, mix(end, top - 0.07, lap), p[1]) * mix(hold * 0.75, 0.97, lap), side = smooth(-0.075, 0.075, p[0]), s = shin * smooth(0.36, 0.16, p[1]); const give = r => { const near = smooth(0.0, 0.05, p[2]), l = r * t; bone(w, 'thighL', l * side * (1 - s) * (1 - near)); bone(w, 'thighR', l * (1 - side) * (1 - s) * (1 - near)); bone(w, 'lapL', l * side * (1 - s) * near); bone(w, 'lapR', l * (1 - side) * (1 - s) * near); bone(w, 'shinL', l * side * s); bone(w, 'shinR', l * (1 - side) * s); }; if (p[1] > top - 0.02) { const skin = body.clothAt(p, long), k = smooth(top - 0.02, top + 0.05, p[1]); for (let i = 0; i < B; i++) w[i] += skin[i] * k; const r = 1 - k; bone(w, 'hips', r * (1 - t)); give(r); return w; }
  bone(w, 'hips', 1 - t); give(1); return w;
};
export const only = name => () => { const w = new Float32Array(B); w[boneIndex(name)] = 1; return w; };
/** Follows whichever of two bones is on this side: 'foot' becomes footL or footR. */
export const onSide = name => p => { const w = new Float32Array(B); w[boneIndex(name + (p[0] < 0 ? 'R' : 'L'))] = 1; return w; };

export class Garment {
  constructor(t, name) { this.t = t; this.part = new Part(name); this.fields = []; }
  /**
   * Adds a shape. f: distance; from, to: corners of the space it lies in; size: how fine; kind: what it is made of; slot: which color;
   * weights: how it moves (that of the skin below unless given); faces: triangles in each grade; uv: place on the cloth in metres.
   */
  add(f, from, to, { size = 0.0052, kind = KIND.cotton, slot = 0, weights = null, faces = [2600, 800, 220], uv = null, error = 0.006, mirror = false, tone = 1, reach = 0.05 } = {}) {
    const m = mesh(f, from, to, size); if (!m.index.length) throw Error(`${this.part.name}: nothing between ${from} and ${to}`); const all = mirror ? twice(m) : m; this.fields.push({ f, from, to, mirror });
    this.pieces ??= []; this.pieces.push({ all, kind, slot, weights: weights ?? (long => p => this.t.body.clothAt(p, long))(this.t.flat ? 0 : this.t.long ?? 9), faces: mirror ? faces.map(v => v * 2) : faces, uv: uv ?? cloth, error, tone, reach }); return this;
  }
  /** Shades everything against everything and writes the file. more: what the game has to know about the thing. */
  write(dir, more) {
    this.part.more = more;
    const near = p => { let d = this.t.near.at(p); for (const { f, from, to, mirror } of this.fields) for (const s of mirror ? [1, -1] : [1]) { const q = [p[0] * s, p[1], p[2]]; if (q.every((v, c) => v > from[c] - 0.004 && v < to[c] + 0.004)) d = Math.min(d, f(q)); } return d; };
    for (const q of this.pieces) { const n = q.all.position.length / 3, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv.set(q.uv([0, 1, 2].map(c => q.all.position[i * 3 + c]), [0, 1, 2].map(c => q.all.normal[i * 3 + c])), i * 2); this.part.add(q.all, { kind: q.kind, slot: q.slot, weightsOf: q.weights, targets: q.faces, error: q.error, uv, light: shade(q.all, near, { reach: q.reach, power: 0.9 }).map(v => v * q.tone) }); }
    return this.part.write(dir);
  }
}
/** Place on a cloth laid around the body, in metres: across, up. Arms and legs have their own. */
export const cloth = (p, n) => { if (armSide(p) < -0.008) { const s = alongArm(p), k = p[0] < 0 ? -1 : 1, x = p[0] * k, over = s < ARM.elbow ? (x - A[0]) * 0.852 + (p[1] - A[1]) * 0.524 : (x - E[0]) * 0.772 + (p[1] - E[1]) * 0.635; return [k * Math.atan2(p[2] + 0.012, over) * 0.05, 0.9 - s]; } const r = 0.13, t = Math.atan2(p[0], p[2] - 0.02); return [t * r, p[1]]; };
function twice(m) { const n = m.position.length / 3, position = new Float32Array(n * 6), normal = new Float32Array(n * 6), index = new Uint32Array(m.index.length * 2); position.set(m.position); normal.set(m.normal); index.set(m.index); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const s = c ? 1 : -1; position[(n + i) * 3 + c] = s * m.position[i * 3 + c]; normal[(n + i) * 3 + c] = s * m.normal[i * 3 + c]; } for (let i = 0; i < m.index.length; i += 3) { index[m.index.length + i] = n + m.index[i]; index[m.index.length + i + 1] = n + m.index[i + 2]; index[m.index.length + i + 2] = n + m.index[i + 1]; } return { position, normal, index }; }

/** Removes the sleeve beyond a length along the arm. */
export const sleeve = (f, p, length, k = 0.004) => { const q = fromArm(p); return q > 0.15 ? f : cut(f, Math.max(length - alongArm(p), armSide(p), q - 0.13), k); };
/** Hollows a solid next to an opening, so that one can look a little way in. inner: the inside; open: negative within reach of the opening. */
export const hollow = (f, inner, open) => cut(f, Math.max(inner, open), 0.002);
/** The hole for the neck. */
export const neckHole = (p, { front = 0.898, back = 0.938, r = 0.074, z = -0.016 } = {}) => both(Math.hypot(p[0] / 1.08, p[2] - z) - r, mix(front, back, smooth(0.045, -0.06, p[2])) - p[1], 0.03 * smooth(0.02, -0.03, p[2]));
export { both, box, clamp, curve, cut, egg, join, mix, noise, rod, smooth, V, KIND, A, E, W, F, half };
