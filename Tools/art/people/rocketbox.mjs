// Reads an avatar of the Microsoft Rocketbox library (MIT) and stands it the way the bones of the game stand at rest.
import { readFileSync } from 'node:fs';
import { arc, frameTo, mul, rotate, sub } from '../lib/quat.mjs';
const three = new URL('../../../WebClient/node_modules/three/', import.meta.url);
// The loader asks for a browser only to load pictures, which are handled apart from the shape.
const quiet = { addEventListener() {}, removeEventListener() {} };
globalThis.document ??= { createElementNS: () => quiet, createElement: () => ({ ...quiet, getContext: () => null }) }; globalThis.window ??= globalThis; globalThis.self ??= globalThis;
const THREE = await import(new URL('build/three.module.js', three)), { FBXLoader } = await import(new URL('examples/jsm/loaders/FBXLoader.js', three));

const SIDES = [['L', 'L'], ['R', 'R']], IDENTITY = [0, 0, 0, 1];
/** Which bone of the game each bone of an avatar becomes. Everything else follows the closest of these above it. */
export const BONES = new Map([['Bip01_Pelvis', 'root'], ['Bip01_Spine', 'spine04'], ['Bip01_Spine1', 'spine03'], ['Bip01_Spine2', 'spine02'], ['Bip01_Neck', 'neck01'], ['Bip01_Head', 'head'], ['Bip01_LEye', 'eye.L'], ['Bip01_REye', 'eye.R'],
  ...SIDES.flatMap(([a, b]) => [['Clavicle', 'clavicle'], ['UpperArm', 'upperarm01'], ['Forearm', 'lowerarm01'], ['Hand', 'wrist'], ['Thigh', 'upperleg01'], ['Calf', 'lowerleg01'], ['Foot', 'foot'], ['Toe0', 'toe1-1'], ...[0, 1, 2, 3, 4].flatMap(f => ['', '1', '2'].map((j, i) => [`Finger${f}${j}`, `finger${f + 1}-${i + 1}`]))].map(([x, y]) => [`Bip01_${a}_${x}`, `${y}.${b}`]))]);

/** A recording: the bones, and how they move. */
export function load(file) { const bytes = readFileSync(file), scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ''); return { THREE, scene, clip: scene.animations[0] }; }

/** Every corner of every triangle, with its part, place, texture position, bones and facial movements. Centimetres become metres. */
export function read(file) {
  const bytes = readFileSync(file), scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ''); scene.updateMatrixWorld(true);
  let mesh; scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; }); const g = mesh.geometry, n = g.attributes.position.count, slot = new Uint8Array(n);
  for (const { start, count, materialIndex } of g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]) slot.fill(materialIndex, start, start + count);
  const place = mesh.matrixWorld, turn = new THREE.Matrix3().getNormalMatrix(place), v = new THREE.Vector3(), position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(place).multiplyScalar(0.01).toArray(position, i * 3); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(turn).normalize().toArray(normal, i * 3); }
  const straight = new THREE.Matrix3().setFromMatrix4(place), morphs = {}; for (const [name, k] of Object.entries(mesh.morphTargetDictionary ?? {})) { const from = g.morphAttributes.position[k], to = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.fromBufferAttribute(from, i).applyMatrix3(straight).multiplyScalar(0.01).toArray(to, i * 3); morphs[name.replace(/^.*\./, '')] = to; }
  // The bones where they stood when the skin was attached to them.
  const bones = mesh.skeleton.bones.map((b, i) => ({ name: b.name, parent: b.parent?.isBone ? b.parent.name : null, at: new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).multiplyScalar(0.01).toArray(), turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(mesh.skeleton.boneInverses[i].clone().invert())).toArray() }));
  return { materials: [mesh.material].flat().map(m => m.name), count: n, slot, position, normal, uv: Float32Array.from(g.attributes.uv.array), joints: Uint16Array.from(g.attributes.skinIndex.array), weights: Float32Array.from(g.attributes.skinWeight.array), morphs, bones };
}

/** Arms that are taken to stand closer to the body at rest stay that much closer to it in every animation. */
function closer(rest, degrees) {
  const out = { ...rest }; for (const [s, way] of [['L', -1], ['R', 1]]) { const [x, y] = rest[`upperarm01.${s}`], c = Math.cos(degrees * Math.PI / 180), n = Math.sin(degrees * Math.PI / 180) * way; for (const b of Object.keys(rest)) if (new RegExp(`^(lowerarm|wrist|finger).*\\.${s}$`).test(b)) { const u = rest[b][0] - x, v = rest[b][1] - y; out[b] = [x + u * c - v * n, y + u * n + v * c, rest[b][2]]; } } return out;
}
/**
 * Turns every limb of an avatar into the direction it has in the skeleton of the game, so that the same animations fit.
 * rest: place of each bone of the game by name. Returns the new places of the bones and how to move points.
 */
export function stand(avatar, wide, male) {
  const rest = closer(wide, male ? 7 : 3);
  const old = new Map(avatar.bones.map(b => [b.name, b])), was = name => old.get(name).at, to = (a, b) => sub(rest[b], rest[a]), turn = new Map(), at = new Map();
  const wanted = (name, parent) => {
    const side = /^Bip01_([LR])_(.+)$/.exec(name); if (!side) return IDENTITY; const [, s, limb] = side, b = `Bip01_${s}_`, across = [to(`finger5-1.${s}`, `finger2-1.${s}`), () => sub(was(`${b}Finger1`), was(`${b}Finger4`))];
    const swing = (from, target) => mul(arc(rotate(parent, sub(was(b + from), was(name))), target), parent);
    if (limb === 'UpperArm') return swing('Forearm', to(`upperarm01.${s}`, `lowerarm01.${s}`)); if (limb === 'Forearm') return swing('Hand', to(`lowerarm01.${s}`, `wrist.${s}`));
    if (limb === 'Hand') return frameTo(sub(was(`${b}Finger2`), was(name)), across[1](), to(`wrist.${s}`, `finger3-1.${s}`), across[0]);
    const f = /^Finger(\d)([12]?)$/.exec(limb); if (f) { const n = +f[1] + 1, j = +(f[2] || 0) + 1; return j < 3 ? frameTo(sub(was(`${b}Finger${f[1]}${j}`), was(name)), across[1](), to(`finger${n}-${j}.${s}`, `finger${n}-${j + 1}.${s}`), across[0]) : parent; }
    if (limb === 'Thigh') return swing('Calf', to(`upperleg01.${s}`, `lowerleg01.${s}`)); if (limb === 'Calf') return swing('Foot', to(`lowerleg01.${s}`, `foot.${s}`));
    // The sole stays flat on the ground, also in shoes with heels; only the toes point where they do in the game.
    if (limb === 'Foot') { const a = sub(was(`${b}Toe0`), was(name)), c = to(`foot.${s}`, `toe1-1.${s}`); return arc([a[0], 0, a[2]], [c[0], 0, c[2]]); }
    return limb === 'Toe0' ? parent : IDENTITY;
  };
  const visit = name => { if (turn.has(name)) return; const b = old.get(name); if (b.parent && old.has(b.parent)) visit(b.parent); const above = b.parent && old.has(b.parent) ? b.parent : null, q = above ? turn.get(above) : IDENTITY; turn.set(name, BONES.has(name) ? wanted(name, q) : q); at.set(name, above ? sub(b.at, was(above)).map((_, i, d) => at.get(above)[i] + rotate(q, d)[i]) : b.at); };
  avatar.bones.forEach(b => visit(b.name)); const names = avatar.bones.map(b => b.name), n = avatar.count, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), morphs = Object.fromEntries(Object.keys(avatar.morphs).map(k => [k, new Float32Array(n * 3)]));
  const three = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], add = (a, i, v, w) => { for (let k = 0; k < 3; k++) a[i * 3 + k] += v[k] * w; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const w = avatar.weights[i * 4 + j]; if (!w) continue; const name = names[avatar.joints[i * 4 + j]], q = turn.get(name), from = was(name), here = at.get(name), p = rotate(q, sub(three(avatar.position, i), from));
    add(position, i, p.map((v, k) => v + here[k]), w); add(normal, i, rotate(q, three(avatar.normal, i)), w); for (const k in morphs) { const d = three(avatar.morphs[k], i); if (d[0] || d[1] || d[2]) add(morphs[k], i, rotate(q, d), w); }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(...three(normal, i)) || 1; for (let k = 0; k < 3; k++) normal[i * 3 + k] /= l; }
  return { ...avatar, position, normal, morphs, turns: turn, places: Object.fromEntries([...at].filter(([name]) => BONES.has(name)).map(([name, p]) => [BONES.get(name), p])), above: name => { for (let b = name; b; b = old.get(b)?.parent) if (BONES.has(b)) return BONES.get(b); return 'root'; }, names };
}
