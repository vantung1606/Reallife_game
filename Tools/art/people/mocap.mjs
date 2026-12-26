// Brings recorded movements of the Microsoft Rocketbox library (MIT) to the skeleton of the game. They were recorded for these very bodies, so shoulders and backs stand as they do on real people.
// Usage: node Tools/art/people/mocap.mjs <folder with animations> <folder with avatars> [--look]
import { readFileSync, writeFileSync } from 'node:fs';
import { inv, mul, norm, rotate, slerp, sub } from '../lib/quat.mjs';
import { BONES, load, read, stand } from './rocketbox.mjs';
import { MOVES } from './moves.mjs';
const OUT = new URL('../../../WebClient/public/assets/people/', import.meta.url), { bones: LIST, rest: REST } = JSON.parse(readFileSync(new URL('./rest.json', import.meta.url)));
const [folder, avatars, look] = process.argv.slice(2), OF = new Map([...BONES].map(([a, b]) => [b, a])), INDEX = new Map(LIST.map((b, i) => [b.name, i]));
const AVATARS = { m: 'Male_Adult_09', f: 'Female_Adult_08' }, bodies = {};
/** How the bones of an avatar stood when the skin was attached, and how far the game has turned each since. */
const body = sex => bodies[sex] ??= (() => { const a = read(`${avatars}/${AVATARS[sex]}.fbx`), s = stand(a, REST, sex === 'm'); return { bind: new Map(a.bones.map(b => [b.name, b.turn])), turn: s.turns, hip: a.bones.find(b => b.name === 'Bip01_Pelvis').at }; })();
const yawOf = q => { const f = rotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); }, about = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

/** All poses of a recording as rotations of the bones of the game, each relative to the bone above it. */
function retarget(name, sex, fps) {
  const { THREE, scene, clip } = load(`${folder}/${name}.max.fbx`), { bind, turn, hip } = body(sex), mixer = new THREE.AnimationMixer(scene), bones = new Map(), q = new THREE.Quaternion(), v = new THREE.Vector3(); scene.traverse(o => { if (BONES.has(o.name) && !bones.has(o.name)) bones.set(o.name, o); });
  mixer.clipAction(clip).play(); const frames = Math.round(clip.duration * fps), poses = [];
  for (let f = 0; f <= frames; f++) {
    mixer.setTime(Math.min(clip.duration - 1e-4, clip.duration * f / frames)); scene.updateMatrixWorld(true); const world = new Map();
    for (const [bip, bone] of BONES) { const o = bones.get(bip); if (o) world.set(bone, norm(mul(mul(o.getWorldQuaternion(q).toArray(), inv(bind.get(bip))), inv(turn.get(bip))))); }
    poses.push({ world, hip: sub(bones.get('Bip01_Pelvis').getWorldPosition(v).multiplyScalar(0.01).toArray(), hip).map(n => n / hip[1]) });
  }
  return { poses, seconds: clip.duration, speed: Math.hypot(poses.at(-1).hip[0] - poses[0].hip[0], poses.at(-1).hip[2] - poses[0].hip[2]) * hip[1] / clip.duration };
}
/** Everybody looks ahead: the way the hips face on average becomes straight on. A drift over the ground is taken out. */
function straighten(poses, inPlace) {
  let x = 0, z = 0; for (const p of poses) { const a = yawOf(p.world.get('root')); x += Math.sin(a); z += Math.cos(a); } const back = about(-Math.atan2(x, z)), n = poses.length - 1;
  const hips = poses.map(p => rotate(back, p.hip)), mean = k => hips.reduce((s, h) => s + h[k], 0) / hips.length, first = hips[0], last = hips[n];
  return poses.map((p, i) => ({ world: new Map([...p.world].map(([b, q]) => [b, norm(mul(back, q))])), hip: hips[i].map((h, k) => k === 1 ? h : h - mean(k) - (inPlace ? (last[k] - first[k]) * (i / n - 0.5) : 0)) }));
}
/** The performers were broader than the people of the game: arms hang this many degrees closer to the body. */
const CLOSER = { m: 6, f: 3 };
function closer(poses, degrees) { const turn = way => { const a = degrees * way * Math.PI / 360; return [0, 0, Math.sin(a), Math.cos(a)]; }, by = { L: turn(-1), R: turn(1) }; return poses.map(p => ({ ...p, world: new Map([...p.world].map(([b, q]) => /^(upperarm|lowerarm|wrist|finger)/.test(b) ? [b, norm(mul(by[b.slice(-1)], q))] : [b, q])) })); }
const apart = (a, b) => { let s = 0; for (const [name, q] of a.world) if (/leg|arm|spine|root/.test(name)) { const p = b.world.get(name); s += 1 - Math.abs(q.reduce((t, v, i) => t + v * p[i], 0)); } return s; };
/** The stretch that repeats best, at least so many seconds long, with its end blended into its beginning. */
function loop(poses, fps, [least, most]) {
  let best = { cost: Infinity }; const n = poses.length; for (let s = 0; s < Math.min(n * 0.4, fps * 2); s++) for (let e = s + Math.round(least * fps); e < Math.min(n, s + Math.round(most * fps) + 1); e++) { const cost = apart(poses[s], poses[e]) + (e + 1 < n ? apart(poses[s + 1], poses[e + 1]) : 0.02) + (s + 2 < n && e + 2 < n ? apart(poses[s + 2], poses[e + 2]) : 0.02); if (cost < best.cost) best = { cost, s, e }; }
  const { s, e } = best, cut = poses.slice(s, e + 1), soft = Math.min(Math.round(fps * 0.35), Math.floor(cut.length / 3));
  return { cost: best.cost, poses: cut.map((p, i) => { const k = i - (cut.length - 1 - soft); if (k <= 0) return p; const t = k / soft, w = t * t * (3 - 2 * t), from = poses[Math.max(0, s - soft + k)], to = s - soft + k < 0 ? cut[0] : from; return { world: new Map([...p.world].map(([b, q]) => [b, slerp(q, to.world.get(b), w)])), hip: p.hip.map((h, j) => h + (to.hip[j] - h) * w) }; }) };
}
/** Rotations of the bones of the game. The forearm passes half of the turn of the hand on. */
function local(p) {
  const all = LIST.map(() => null), above = i => i < 0 ? [0, 0, 0, 1] : all[i], out = [];
  LIST.forEach((b, i) => { all[i] = p.world.get(b.name) ?? above(b.parent); if (/^lowerarm02/.test(b.name)) { const s = b.name.slice(-1), axis = norm(sub(REST[`wrist.${s}`], REST[`lowerarm01.${s}`])), hand = mul(inv(above(b.parent)), p.world.get(`wrist.${s}`)), d = hand[0] * axis[0] + hand[1] * axis[1] + hand[2] * axis[2]; all[i] = mul(above(b.parent), norm([axis[0] * d, axis[1] * d, axis[2] * d, hand[3]])); } });
  LIST.forEach((b, i) => out.push(norm(mul(inv(above(b.parent)), all[i])))); return out;
}
const info = JSON.parse(readFileSync(new URL('motion.json', OUT))), bin = readFileSync(new URL('motion.bin', OUT)), old = new Map(info.clips.map(c => [c.name, c])), made = new Map();
for (const [name, m] of Object.entries(MOVES)) {
  const fps = m.fps ?? 24, { poses: raw, seconds, speed } = retarget(m.from, m.from[0], fps), straight = closer(straighten(raw, m.pace), m.wide ? 0 : CLOSER[m.from[0]]), cut = m.whole ? { cost: apart(straight[0], straight.at(-1)), poses: straight } : m.loop ? loop(straight, fps, m.loop) : { cost: 0, poses: straight.slice(...(m.cut ?? [0]).map(t => Math.round(t * (fps)))) }, n = cut.poses.length;
  const rotations = new Int16Array(n * LIST.length * 4), hips = new Float32Array(n * 3); let before = null; cut.poses.forEach((p, f) => { const l = local(p); l.forEach((q, i) => { const s = before && before[i].reduce((t, v, k) => t + v * q[k], 0) < 0 ? -1 : 1; l[i] = q.map(v => v * s); for (let k = 0; k < 4; k++) rotations[(f * LIST.length + i) * 4 + k] = Math.round(l[i][k] * 32767); }); before = l; hips.set(p.hip, f * 3); });
  made.set(name, { loop: !!(m.loop || m.whole), duration: +((n - 1) / fps).toFixed(4), frames: n, rotations, hips, speed }); console.log(name.padEnd(10), m.from.padEnd(28), `${seconds.toFixed(1)}s -> ${((n - 1) / (fps)).toFixed(2)}s`, 'join', cut.cost.toFixed(4), m.pace ? `${speed.toFixed(2)} m/s` : '');
}
if (!look) {
  const parts = []; let size = 0; const put = (bytes, n, type) => { const start = size, pad = (4 - bytes.length % 4) % 4; parts.push(Buffer.from(bytes), Buffer.alloc(pad)); size += bytes.length + pad; return [start, n, type]; }, raw = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength), kept = ([at, n, type]) => put(bin.subarray(at, at + n * (type === 'i16' ? 2 : 4)), n, type);
  const clips = [...new Set([...old.keys(), ...made.keys()])].map(name => { const m = made.get(name); if (!m) { const c = old.get(name); return { ...c, rotations: kept(c.rotations), hips: kept(c.hips) }; } return { name, loop: m.loop, duration: m.duration, frames: m.frames, ...(MOVES[name].pace && { speed: +m.speed.toFixed(2) }), rotations: put(raw(m.rotations), m.rotations.length, 'i16'), hips: put(raw(m.hips), m.hips.length, 'f32') }; });
  writeFileSync(new URL('motion.json', OUT), JSON.stringify({ clips })); writeFileSync(new URL('motion.bin', OUT), Buffer.concat(parts)); console.log(clips.length, 'animations', size);
}
