// Retargets Mesh2Motion clips (CC0) onto the REALM skeleton, whose bones all have identity rest rotation.
import path from 'node:path';
import { createRequire } from 'node:module';
import { mul, inv, norm, sub, slerp, arc, frameTo, rotate } from './quat.mjs';
const require = createRequire(new URL('../../../WebClient/package.json', import.meta.url));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { MeshoptDecoder } = await import(new URL('../../../WebClient/node_modules/meshoptimizer/index.js', import.meta.url));

const FPS = 20;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

function scene(doc) {
  const nodes = doc.getRoot().listNodes(), parent = new Map();
  nodes.forEach(n => n.listChildren().forEach(c => parent.set(c, n)));
  const byName = new Map(nodes.map(n => [n.getName(), n]));
  const world = (node, pose) => {
    const p = pose?.get(node), r = p?.r ?? node.getRotation(), t = p?.t ?? node.getTranslation(), s = node.getScale();
    if (!parent.has(node)) return { r, t, s: s[0] };
    const w = world(parent.get(node), pose), o = rotate(w.r, t.map(v => v * w.s));
    return { r: mul(w.r, r), t: [w.t[0]+o[0], w.t[1]+o[1], w.t[2]+o[2]], s: w.s * s[0] };
  };
  return { byName, world };
}

function sample(times, values, size, t) {
  let i = 0; while (i < times.length - 2 && times[i + 1] < t) i++;
  const j = Math.min(i + 1, times.length - 1), span = times[j] - times[i], k = span > 0 ? Math.min(1, Math.max(0, (t - times[i]) / span)) : 0;
  const a = Array.from(values.slice(i * size, i * size + size)), b = Array.from(values.slice(j * size, j * size + size));
  return size === 4 ? slerp(a, b, k) : a.map((v, n) => v + (b[n] - v) * k);
}

/**
 * The source clips stand with bent knees, like a game fighter. For everyday standing the knees are straightened, feet stay
 * where they were, and the hips rise by the length gained.
 */
function straighten(world, index, head, amount) {
  const length = v => Math.hypot(...v), rises = [];
  for (const S of ['L', 'R']) {
    const [thigh, calf, foot] = ['upperleg01', 'lowerleg01', 'foot'].map(n => index.get(`${n}.${S}`)), upper = sub(head[calf], head[thigh]), lower = sub(head[foot], head[calf]), before = [0, 1, 2].map(k => rotate(world[thigh], upper)[k] + rotate(world[calf], lower)[k]);
    const bend = slerp(mul(inv(world[thigh]), world[calf]), [0, 0, 0, 1], amount), reach = [0, 1, 2].map(k => upper[k] + rotate(bend, lower)[k]), swing = arc(rotate(world[thigh], reach), before);
    world[thigh] = norm(mul(swing, world[thigh])); world[calf] = norm(mul(world[thigh], bend)); rises.push(-before[1] * (length(reach) / length(before) - 1));
  }
  return Math.min(...rises);
}

export async function retarget(sourceDir, clips, bones, head, tail) {
  const rest = scene(await io.read(path.join(sourceDir, 'model.glb')));
  const restWorld = name => rest.world(rest.byName.get(name));
  const at = name => restWorld(name).t;
  const NEXT = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', foot: 'ball', clavicle: 'upperarm' };
  const index = new Map(bones.map((b, i) => [b.name, i]));
  const align = bones.map((b, i) => {
    if (!b.source || /^(pelvis|spine|neck|head|ball)/.test(b.source)) return [0, 0, 0, 1];
    const [, base, side] = /^(.*)_([lr])$/.exec(b.source), S = side.toUpperCase();
    const targetDir = sub(tail[i], head[i]);
    const lateralT = sub(head[index.get(`finger2-1.${S}`)], head[index.get(`finger5-1.${S}`)]), lateralS = sub(at(`index_01_${side}`), at(`pinky_01_${side}`));
    if (base === 'hand') return frameTo(sub(head[index.get(`finger3-1.${S}`)], head[i]), lateralT, sub(at(`middle_01_${side}`), at(`hand_${side}`)), lateralS);
    const f = /^(\w+?)_0(\d)$/.exec(base);
    if (f) { const next = +f[2] < 3 ? `${f[1]}_0${+f[2] + 1}_${side}` : `${f[1]}_04_leaf_${side}`; return frameTo(targetDir, lateralT, sub(at(next), at(b.source)), lateralS); }
    return arc(targetDir, sub(at(`${NEXT[base]}_${side}`), at(b.source)));
  });
  const hip = at('pelvis')[1], out = [], sole = Math.min(...head.map(h => h[1]), ...tail.map(t => t[1]));
  for (const [name, file, loop, upright = 0] of clips) {
    const doc = await io.read(path.join(sourceDir, 'animations', `${file}.glb`)), s = scene(doc), anim = doc.getRoot().listAnimations()[0];
    const channels = anim.listChannels().filter(c => c.getTargetPath() !== 'scale').map(c => ({ node: c.getTargetNode(), kind: c.getTargetPath(), times: c.getSampler().getInput().getArray(), acc: c.getSampler().getOutput() }))
      .map(c => ({ ...c, values: Float32Array.from({ length: c.acc.getCount() * c.acc.getElementSize() }, (_, i) => c.acc.getElement(Math.floor(i / c.acc.getElementSize()), [])[i % c.acc.getElementSize()]) }));
    const duration = Math.max(...channels.map(c => c.times[c.times.length - 1])), frames = Math.max(2, Math.round(duration * FPS) + 1);
    const rotations = new Int16Array(frames * bones.length * 4), hips = new Float32Array(frames * 3), previous = [];
    for (let f = 0; f < frames; f++) {
      const t = duration * f / (frames - 1), pose = new Map();
      for (const c of channels) { const p = pose.get(c.node) ?? {}; if (c.kind === 'rotation') p.r = sample(c.times, c.values, 4, t); else p.t = sample(c.times, c.values, 3, t); pose.set(c.node, p); }
      const world = bones.map((b, i) => b.source ? norm(mul(mul(s.world(s.byName.get(b.source), pose).r, inv(restWorld(b.source).r)), align[i])) : null);
      bones.forEach((b, i) => { if (!world[i]) world[i] = world[index.get(b.parent)]; });
      const rise = upright ? straighten(world, index, head, upright) / (head[0][1] - sole) : 0;
      // Spread hand twist along the forearm so the wrist does not pinch.
      for (const S of ['L', 'R']) { const k = index.get(`lowerarm02.${S}`), dir = norm(sub(tail[k], head[k])), rel = mul(inv(world[k]), world[index.get(`wrist.${S}`)]);
        const p = dir[0]*rel[0]+dir[1]*rel[1]+dir[2]*rel[2], twist = norm([dir[0]*p, dir[1]*p, dir[2]*p, rel[3]]); world[k] = norm(mul(world[k], slerp([0,0,0,1], twist, 0.5))); }
      bones.forEach((b, i) => {
        let q = b.parent ? norm(mul(inv(world[index.get(b.parent)]), world[i])) : world[i];
        if (previous[i] && q[0]*previous[i][0]+q[1]*previous[i][1]+q[2]*previous[i][2]+q[3]*previous[i][3] < 0) q = q.map(v => -v);
        previous[i] = q; q.forEach((v, k) => { rotations[(f * bones.length + i) * 4 + k] = Math.round(v * 32767); });
      });
      const p = s.world(s.byName.get('pelvis'), pose).t, r = at('pelvis');
      hips.set([(p[0]-r[0])/hip, (p[1]-r[1])/hip + rise, (p[2]-r[2])/hip], f * 3);
    }
    out.push({ name, loop, duration, frames, rotations, hips });
  }
  return out;
}
