// Tries clothes on in every extreme pose of the real skeleton and measures what the cloth does.
//   node Tools/art/chibi/fit.mjs [part of a name …] [--json file]
// Web: cloth that joins an arm to the side of the body below the armpit; it must not exist. Stretch: how much longer an edge becomes.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { alongArm, ARM, armSide, sleeveReach } from './body.mjs';
import { fromArm } from './tailor.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url)), web = `${root}WebClient`, dir = `${web}/public/assets/chibi`;
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href);
const vite = await createServer({ root: web, configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true } });
const { Pose, Puppet } = await vite.ssrLoadModule('/src/people/pose.ts'), { MOTIONS } = await vite.ssrLoadModule('/src/people/motions.ts'), { EXTREMES } = await vite.ssrLoadModule('/src/showcase/poses.ts'), { GARMENTS } = await vite.ssrLoadModule('/src/people/wardrobe.ts'), { Quaternion, Vector3, Matrix4 } = await vite.ssrLoadModule('/node_modules/three/build/three.module.js');
const info = JSON.parse(readFileSync(`${dir}/rig.json`)), names = info.bones.map(b => b[0]), up = info.bones.map(b => names.indexOf(b[1])), at = info.bones.map(b => new Vector3(...b[2]));

const motions = ['idle', 'walk', 'jog', 'sprint', 'jump', 'land', 'sit', 'drive', 'groundSit', 'wave', 'celebrate', 'dance', 'fix', 'pick', 'refuse'];
export const POSES = [...Object.entries(EXTREMES).map(([n, q]) => [n, q]), ...motions.flatMap(m => [0.12, 0.37, 0.62, 0.87].map(u => [`${m} ${u}`, p => MOTIONS[m].play(p, u, u * MOTIONS[m].long)]))];

/** The matrices of every bone in a pose. */
const rig = { names, at, count: names.length }, puppet = new Puppet(rig); puppet.girl = 0;
export function bones(play) {
  const pose = new Pose(names.length); puppet.begin(pose); play(puppet); const world = [], q = new Quaternion(), one = new Vector3(1, 1, 1);
  names.forEach((_, i) => { pose.get(i, q); const local = new Matrix4().compose(up[i] < 0 ? at[i].clone().add(pose.hips) : at[i].clone().sub(at[up[i]]), q.clone(), one); world.push(up[i] < 0 ? local : world[up[i]].clone().multiply(local)); });
  return world.map((m, i) => m.clone().multiply(new Matrix4().makeTranslation(-at[i].x, -at[i].y, -at[i].z)).elements);
}
export function readPart(name, grade = 'near.') {
  const b = readFileSync(`${dir}/${name}.${grade}bin`), size = b.readUInt32LE(0), head = JSON.parse(b.toString('utf8', 4, 4 + size)), l = head.levels[0], a = b.buffer.slice(b.byteOffset + 4 + size, b.byteOffset + b.length), raw = new Int16Array(a, l.position, l.points * 3), position = Float32Array.from(raw, v => v / 16000);
  return { head, n: l.points, position, normal: new Int8Array(a, l.normal, l.points * 4), what: new Uint8Array(a, l.what, l.points * 2), joints: new Uint8Array(a, l.joints, l.points * 4), weights: new Uint8Array(a, l.weights, l.points * 4), index: new Uint16Array(a, l.index, l.faces), regions: l.regions };
}
export function skinned(s, m) {
  const out = new Float32Array(s.n * 3); for (let i = 0; i < s.n; i++) { const x = s.position[i * 3], y = s.position[i * 3 + 1], z = s.position[i * 3 + 2]; for (let k = 0; k < 4; k++) { const w = s.weights[i * 4 + k] / 255; if (!w) continue; const e = m[s.joints[i * 4 + k]]; out[i * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); out[i * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); out[i * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); } } return out;
}
const LIMB = new Set(['armL', 'foreL', 'handL', 'fingersL', 'thumbL', 'armR', 'foreR', 'handR', 'fingersR', 'thumbR'].map(n => names.indexOf(n)));
/** What a garment does in all poses. */
export function measure(name, matrices) {
  const s = readPart(name), limb = new Float32Array(s.n); for (let i = 0; i < s.n; i++) for (let k = 0; k < 4; k++) if (LIMB.has(s.joints[i * 4 + k])) limb[i] += s.weights[i * 4 + k] / 255;
  // Cloth around an arm has to go along with it. What hangs beside the hand belongs to a skirt or a coat.
  let left = 0; for (let i = 0; i < s.n; i++) { const p = [0, 1, 2].map(c => s.position[i * 3 + c]), a = alongArm(p); if (armSide(p) < -0.03 && a > 0.11 && a < ARM.wrist - 0.03 && p[1] < 0.78 && fromArm(p) < sleeveReach(a) - 0.03 && limb[i] < 0.5) left++; }
  const len = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); let web = 0, webArea = 0; const area = (p, a, b, c) => { const u = [0, 1, 2].map(i => p[b * 3 + i] - p[a * 3 + i]), v = [0, 1, 2].map(i => p[c * 3 + i] - p[a * 3 + i]); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; };
  // Below the armpit nothing may lead from the arm to the trunk.
  const joined = []; for (let i = 0; i < s.index.length; i += 3) { const t = [s.index[i], s.index[i + 1], s.index[i + 2]], y = (s.position[t[0] * 3 + 1] + s.position[t[1] * 3 + 1] + s.position[t[2] * 3 + 1]) / 3, l = t.map(q => limb[q]); if (y < 0.79 && y > 0.5 && Math.max(...l) - Math.min(...l) > 0.5) { web++; joined.push(t); } }
  let worst = 0, where = '', p99 = 0; const up_ = matrices.find(m => m[0] === 'raise'); for (const [pose, m] of matrices) { const p = skinned(s, m), r = []; for (let i = 0; i < s.index.length; i += 3) for (let k = 0; k < 3; k++) { const a = s.index[i + k], b = s.index[i + (k + 1) % 3], l0 = len(s.position, a, b); if (l0 > 0.004) r.push(len(p, a, b) / l0); } r.sort((a, b) => a - b); const w = r[Math.floor(r.length * 0.995)]; if (w > worst) { worst = w; where = pose; p99 = r[Math.floor(r.length * 0.97)]; } if (m === up_[1]) for (const t of joined) webArea += area(p, ...t); }
  return { name, triangles: s.index.length / 3, web, left, webArea: +(webArea * 1e4).toFixed(1), stretch: +worst.toFixed(2), p97: +p99.toFixed(2), pose: where };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), j = args.indexOf('--json'), file = j >= 0 ? args.splice(j, 2)[1] : null, matrices = POSES.map(([n, f]) => [n, bones(f)]), made = new Set(readdirSync(dir)), rows = GARMENTS.filter(g => (args.length ? args.some(a => g.code.includes(a)) : ['top', 'dress', 'bottom'].includes(g.slot)) && made.has(`${g.code}.near.bin`)).map(g => measure(g.code, matrices));
  console.table(rows); console.log(`${POSES.length} poses, ${rows.length} garments, ${rows.filter(r => r.web).length} with cloth between arm and body, ${rows.filter(r => r.left).length} with a sleeve that stays behind`); if (rows.some(r => r.web || r.left || r.stretch > 9)) process.exitCode = 1; /* such a garment must not go on sale */ if (file) writeFileSync(file, JSON.stringify(rows, null, 1));
}
await vite.close();
