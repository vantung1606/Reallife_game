// The body of everybody: the shape by monymensss (CC BY 4.0, see credits.html), brought to size, with a skeleton and weights of its own.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGlb, weld } from './glb.mjs';
import { clamp, curve, Grid, mix, smooth, V } from './field.mjs';

export const TALL = 1.45;
const root = fileURLToPath(new URL('../../../', import.meta.url)), SOURCE = root + 'Tools/art/chibi/source/chibi_base_body.glb', CACHE = root + '.runtime/chibi/';

/** Joints in the pose of the shape: arms hang aslant. The left of the person is +x. */
const HALF = { shoulder: [0.108, 0.866, -0.012], elbow: [0.183, 0.744, -0.012], wrist: [0.262, 0.648, -0.01], palm: [0.32, 0.621, -0.016], thumb: [0.288, 0.614, 0.02], hip: [0.08, 0.55, 0.004], knee: [0.098, 0.325, 0.0], ankle: [0.118, 0.085, -0.018], toe: [0.122, 0.028, 0.045] };
export const BONES = (() => {
  const list = [['hips', null, [0, 0.58, 0.008]], ['spine', 'hips', [0, 0.665, 0.012]], ['chest', 'spine', [0, 0.765, 0.008]], ['neck', 'chest', [0, 0.925, -0.018]], ['head', 'neck', [0, 0.99, -0.02]], ['tail', 'head', [0, 1.16, -0.17]], ['tail2', 'tail', [0, 0.98, -0.2]]];
  for (const [s, k] of [['L', 1], ['R', -1]]) { const at = n => [HALF[n][0] * k, HALF[n][1], HALF[n][2]]; list.push([`arm${s}`, 'chest', at('shoulder')], [`fore${s}`, `arm${s}`, at('elbow')], [`hand${s}`, `fore${s}`, at('wrist')], [`fingers${s}`, `hand${s}`, at('palm')], [`thumb${s}`, `hand${s}`, at('thumb')], [`thigh${s}`, 'hips', at('hip')], [`shin${s}`, `thigh${s}`, at('knee')], [`foot${s}`, `shin${s}`, at('ankle')], [`toes${s}`, `foot${s}`, at('toe')]); }
  list.push(['lapL', 'thighL', [0.08, 0.565, 0.085]], ['lapR', 'thighR', [-0.08, 0.565, 0.085]]);   // the front of a skirt, which lies down on the legs of somebody who sits
  return list.map(([name, parent, at]) => ({ name, parent, at }));
})();
export const boneIndex = name => BONES.findIndex(b => b.name === name), joint = name => BONES[boneIndex(name)].at;

/** Along the arm: metres from the shoulder, and how far beside the line. */
export function alongArm(p) {
  const k = p[0] < 0 ? -1 : 1, q = [p[0] * k, p[1], p[2]], a = HALF.shoulder, b = HALF.elbow, c = HALF.wrist, ab = V.sub(b, a), bc = V.sub(c, b), l1 = V.len(ab), l2 = V.len(bc), t1 = V.dot(V.sub(q, a), ab) / l1, t2 = V.dot(V.sub(q, b), bc) / l2;
  return t2 > 0 && t1 > l1 * 0.6 ? l1 + t2 : Math.min(t1, l1 + Math.max(0, t2));
}
/** Metres from the line of the arm on this side. */
const offArm = p => { const q = [Math.abs(p[0]), p[1], p[2]], to = (a, b) => { const d = V.sub(b, a), t = clamp(V.dot(V.sub(q, a), d) / V.dot(d, d)); return V.len(V.sub(q, V.add(a, V.mul(d, t)))); }; return Math.min(to(HALF.shoulder, HALF.elbow), to(HALF.elbow, HALF.wrist), to(HALF.wrist, HALF.palm)); };
export const ARM = { elbow: V.len(V.sub(HALF.elbow, HALF.shoulder)), wrist: V.len(V.sub(HALF.elbow, HALF.shoulder)) + V.len(V.sub(HALF.wrist, HALF.elbow)) };

const between = curve([[0.5, 0.26], [0.6, 0.2], [0.65, 0.17], [0.714, 0.129], [0.76, 0.105], [0.8, 0.1]]);
/** Below zero where a place belongs to an arm and not to the side of the body. */
/** Height of the armhole of clothes. The skin parts at 0.825; cloth hangs a little lower. */
export const ARMHOLE = 0.8;
export const armSide = p => (between(p[1]) - Math.abs(p[0])) * 0.85;

/** The shape in metres, feet on the ground, looking along +z; calves a little slimmer than in the original, whose legs end like boots. */
function shape() {
  const g = readGlb(SOURCE), { position, index } = weld(g.parts[0].position, g.parts[0].index, 1e-4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < position.length; i++) { lo[i % 3] = Math.min(lo[i % 3], position[i]); hi[i % 3] = Math.max(hi[i % 3], position[i]); }
  const s = TALL / (hi[1] - lo[1]), cx = (lo[0] + hi[0]) / 2; for (let i = 0; i < position.length; i += 3) { position[i] = (position[i] - cx) * s; position[i + 1] = (position[i + 1] - lo[1]) * s; position[i + 2] *= s; }
  for (let i = 0; i < position.length; i += 3) {
    const y = position[i + 1]; if (y < 0.36) { const k = position[i] < 0 ? -1 : 1, x = position[i] * k, t = clamp((0.325 - y) / 0.24), ax = mix(HALF.knee[0], HALF.ankle[0], t), az = mix(-0.006, -0.03, t), slim = 1 - 0.2 * smooth(0.36, 0.2, y) * (1 - 0.55 * smooth(0.075, 0.02, y)); position[i] = k * (ax + (x - ax) * slim); position[i + 2] = az + (position[i + 2] - az) * (position[i + 2] > 0.05 ? mix(slim, 1, smooth(0.05, 0.1, position[i + 2])) : slim); }
  }
  return { position, index };
}

const near = (map, x, y, z) => map.get(`${x},${y},${z}`);
/** How far from the line of the arm its sleeve may reach; what lies further out belongs to the body. */
export const sleeveReach = s => mix(0.1, 0.062, smooth(ARM.wrist - 0.05, ARM.wrist, s));
/** Weights by region, then smoothed along the skin, so that joints bend softly. */
function weigh({ position, index }) {
  const n = position.length / 3, B = BONES.length, w = new Float32Array(n * B), of = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
  for (let i = 0; i < n; i++) {
    const p = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], s = p[0] < 0 ? 'R' : 'L', x = Math.abs(p[0]), y = p[1], z = p[2], arm = alongArm(p); let bone;
    if (y > 0.965 - 0.03 * smooth(0, 0.08, z)) bone = 'head'; else if (x > 0.1 - 0.02 * smooth(0.8, 0.9, y) && y > 0.55 && arm > 0.012 && armSide(p) < 0) { const q = [x, y, z], beyond = V.dot(V.sub(q, HALF.palm), V.unit(V.sub(HALF.palm, HALF.wrist))); bone = arm < ARM.elbow ? 'arm' + s : arm < ARM.wrist ? 'fore' + s : z > 0.018 && y < 0.622 && x < 0.328 ? 'thumb' + s : beyond > 0 ? 'fingers' + s : 'hand' + s; }
    else if (y > 0.925) bone = 'neck'; else if (y > 0.765) bone = 'chest'; else if (y > 0.67) bone = 'spine'; else if (y > 0.51 + x * 0.55) bone = 'hips'; else if (y > 0.325) bone = 'thigh' + s; else if (y > 0.085 && !(z > 0.05 && y < 0.1)) bone = 'shin' + s; else bone = z > 0.045 ? 'toes' + s : 'foot' + s;
    w[i * B + of[bone]] = 1;
  }
  const next = Array.from({ length: n }, () => new Set()); for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { next[index[i + k]].add(index[i + (k + 1) % 3]); next[index[i + (k + 1) % 3]].add(index[i + k]); }
  const list = next.map(s => [...s]); let a = w, b = new Float32Array(w.length); const rounds = 26;
  for (let r = 0; r < rounds; r++) { for (let i = 0; i < n; i++) { const l = list[i]; for (let q = 0; q < B; q++) { let s = 0; for (const j of l) s += a[j * B + q]; b[i * B + q] = a[i * B + q] * 0.4 + s / l.length * 0.6; } } [a, b] = [b, a]; }
  return a;
}

/** Everything about the body that others need: its mesh, weights and the grid of distances. */
export function body() {
  mkdirSync(CACHE, { recursive: true }); const m = shape(), weights = weigh(m), file = CACHE + 'body.grid'; let grid;
  if (existsSync(file)) { const b = readFileSync(file), h = JSON.parse(b.toString('utf8', 4, 4 + b.readUInt32LE(0))); grid = new Grid(h.lo, h.n, h.h, new Float32Array(b.buffer.slice(b.byteOffset + 4 + h.pad, b.byteOffset + b.length))); }
  else { grid = Grid.from(m.position, m.index); const head = JSON.stringify({ lo: grid.lo, n: grid.n, h: grid.h, pad: 252 }), pre = Buffer.alloc(256); pre.writeUInt32LE(Buffer.byteLength(head)); pre.write(head, 4); writeFileSync(file, Buffer.concat([pre, Buffer.from(grid.data.buffer)])); }
  // Points of the skin by place, for the weights of clothes.
  const C = 0.02, cells = new Map(); for (let i = 0; i < m.position.length / 3; i++) { const k = `${Math.floor(m.position[i * 3] / C)},${Math.floor(m.position[i * 3 + 1] / C)},${Math.floor(m.position[i * 3 + 2] / C)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(i); }
  const B = BONES.length;
  /** Weights at a place near the skin: those of the closest points, mixed. */
  const weightsAt = p => {
    const c = p.map(v => Math.floor(v / C)), found = []; for (let r = 1; r < 9 && found.length < 10; r++) { found.length = 0; for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) for (const i of near(cells, c[0] + x, c[1] + y, c[2] + z) ?? []) found.push([(m.position[i * 3] - p[0]) ** 2 + (m.position[i * 3 + 1] - p[1]) ** 2 + (m.position[i * 3 + 2] - p[2]) ** 2, i]); }
    found.sort((a, b) => a[0] - b[0]); const out = new Float32Array(B); let sum = 0; for (const [d, i] of found.slice(0, 10)) { const k = 1 / (d + 2e-5); sum += k; for (let q = 0; q < B; q++) out[q] += weights[i * B + q] * k; } for (let q = 0; q < B; q++) out[q] /= sum || 1; return out;
  };
  /** The same for cloth: what lies on the trunk never follows an arm that hangs beside it, and a sleeve never stays behind. long: how far the sleeves reach along the arm. */
  const trunk = new Set(['hips', 'spine', 'chest', 'neck', 'thighL', 'thighR'].map(boneIndex)), limb = new Set(['armL', 'foreL', 'handL', 'fingersL', 'thumbL', 'armR', 'foreR', 'handR', 'fingersR', 'thumbR'].map(boneIndex));
  const LEGS = ['thigh', 'shin', 'foot', 'toes'].map(n => [boneIndex(n + 'L'), boneIndex(n + 'R')]);
  const clothAt = (p, long = 9) => {
    const w = weightsAt(p); if (p[1] < 0.545) { const own = p[0] < 0 ? 1 : 0, k = smooth(0.545, 0.48, p[1]); for (const pair of LEGS) { const move = w[pair[1 - own]] * k; w[pair[1 - own]] -= move; w[pair[own]] += move; } } // a trouser leg never follows the other one
    const s = alongArm(p), a = Math.max(armSide(p), offArm(p) - sleeveReach(s), s - long - 0.02), y = p[1], side = p[0] < 0 ? 'R' : 'L'; let have = 0, all = 0; for (let i = 0; i < B; i++) { if (limb.has(i)) have += w[i]; if (limb.has(i) || trunk.has(i)) all += w[i]; } if (all < 1e-4) return w; have /= all;
    // Over the shoulder cloth moves like the skin. Below the armhole each side has its own surface: the side of the body stays, the sleeve goes along, and only close to the armhole both share the way, so that it opens softly.
    const high = mix(mix(have, 0, smooth(-0.004, 0.012, a) * smooth(0.885, 0.83, y)), 1, smooth(0.0, -0.014, a) * smooth(0.02, 0.06, s)), share = 0.5 * smooth(ARMHOLE - 0.065, ARMHOLE + 0.005, y) * smooth(0.055, 0.0, Math.abs(a)), low = a < 0 ? 1 - share : share, want = mix(low, high, smooth(ARMHOLE, ARMHOLE + 0.035, y));
    if (Math.abs(want - have) < 1e-3) return w;
    // What one side gives up the other takes over, spread along its own bones.
    const from = want > have ? trunk : limb, rest = want > have ? 1 - have : have, cut = Math.abs(want - have) / rest; let gone = 0; for (const i of from) { gone += w[i] * cut; w[i] *= 1 - cut; } const give = (name, k) => { w[boneIndex(name)] += gone * k; };
    if (want > have) { const t = smooth(ARM.elbow - 0.03, ARM.elbow + 0.03, s), u = smooth(ARM.wrist - 0.015, ARM.wrist + 0.02, s); give('arm' + side, 1 - t); give('fore' + side, t * (1 - u)); give('hand' + side, t * u); }
    else if (y < 0.68) { const t = smooth(0.58, 0.68, y); give('hips', 1 - t); give('spine', t); } else { const t = smooth(0.68, 0.8, y); give('spine', 1 - t); give('chest', t); } return w;
  };
  return { ...m, weights, grid, weightsAt, clothAt };
}
