// Turns CC0 source art into the compact character pack the web client loads.
// Input: .runtime/sources (see Documentation/Assets.csv). Output: WebClient/public/assets/characters.
import { writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readObj, toRenderMesh, readTarget, readClothing, fitClothing, islands, readRig } from './lib/makehuman.mjs';
import { skeleton, foldMap } from './lib/skeleton.mjs';
import { retarget } from './lib/animations.mjs';
import { dye, DYE } from './lib/dye.mjs';
import { CLOTHES, HAIR, MORPHS, CLIPS } from './catalog.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = path.join(root, '.runtime/sources'), data = path.join(src, 'mh/makehuman/data'), sys = path.join(src, 'mhsys');
const out = path.join(root, 'WebClient/public/assets/characters');
const sharp = createRequire(path.join(root, 'WebClient/package.json'))('sharp');
const { MeshoptSimplifier } = await import(new URL('../../WebClient/node_modules/meshoptimizer/index.js', import.meta.url));
await MeshoptSimplifier.ready;
mkdirSync(out, { recursive: true });

const chunks = []; let offset = 0;
const view = array => { const at = offset, bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = (4 - bytes.length % 4) % 4; chunks.push(bytes, Buffer.alloc(pad)); offset += bytes.length + pad; return [at, array.length, array.constructor.name]; };

// --- body and morphs
const bodyObj = readObj(path.join(data, '3dobjs/base.obj'), g => g === 'body');
const N = bodyObj.positions.length / 3;
const dense = list => { const d = new Float32Array(N * 3); for (const [file, w] of list) { const t = readTarget(path.join(data, 'targets', file + '.target')); t.index.forEach((v, i) => { for (let k = 0; k < 3; k++) d[v * 3 + k] += t.delta[i * 3 + k] * w; }); } return d; };
const minus = (a, b) => a.map((v, i) => v - b[i]);
const packMorph = d => { const idx = []; let max = 0; for (let v = 0; v < N; v++) { const m = Math.max(Math.abs(d[v*3]), Math.abs(d[v*3+1]), Math.abs(d[v*3+2])); if (m > 0.0008) { idx.push(v); max = Math.max(max, m); } }
  const q = new Int16Array(idx.length * 3); idx.forEach((v, i) => { for (let k = 0; k < 3; k++) q[i*3+k] = Math.round(d[v*3+k] / max * 32767); }); return { index: view(Uint16Array.from(idx)), delta: view(q), scale: max / 32767 }; };
const RACES = [['asian', 0.55], ['caucasian', 0.35], ['african', 0.1]];
const morphs = {}, genders = {};
let reference;
for (const g of ['female', 'male']) {
  const m = s => `macrodetails/universal-${g}-${s}`, h = s => `macrodetails/height/${g}-young-averagemuscle-averageweight-${s}height`;
  const average = dense([[m('young-averagemuscle-averageweight'), 1]]), race = age => dense(RACES.map(([r, w]) => [`macrodetails/${r}-${g}-${age}`, w]));
  const base = bodyObj.positions.slice(), young = race('young'), ideal = dense([[`macrodetails/proportions/${g}-young-averagemuscle-averageweight-idealproportions`, 0.6], ['mouth/mouth-angles-up', 0.45]]);
  base.forEach((v, i) => { base[i] = v + average[i] + young[i] + ideal[i]; });
  const oldRace = race('old');
  genders[g] = { base: view(base) };
  morphs[`${g}.thin`] = packMorph(minus(dense([[m('young-averagemuscle-minweight'), 1]]), average));
  morphs[`${g}.heavy`] = packMorph(minus(dense([[m('young-averagemuscle-maxweight'), 1]]), average));
  morphs[`${g}.soft`] = packMorph(minus(dense([[m('young-minmuscle-averageweight'), 1]]), average));
  morphs[`${g}.strong`] = packMorph(minus(dense([[m('young-maxmuscle-averageweight'), 1]]), average));
  morphs[`${g}.old`] = packMorph(minus(dense([[m('old-averagemuscle-averageweight'), 1]]), average).map((v, i) => v + oldRace[i] - young[i]));
  morphs[`${g}.short`] = packMorph(dense([[h('min'), 1]]));
  morphs[`${g}.tall`] = packMorph(dense([[h('max'), 1]]));
  if (g === 'female') reference = base;
}
for (const [key, [neg, pos]] of Object.entries(MORPHS)) { morphs[`${key}-`] = packMorph(dense(neg)); morphs[`${key}+`] = packMorph(dense(pos)); }

// --- skeleton and weights
const rig = readRig(data), bones = skeleton(), fold = foldMap(bones, rig.bones);
const bodyWeights = Array.from({ length: N }, () => new Map());
for (const [name, list] of Object.entries(rig.weights)) for (const [v, w] of list) { const b = fold.get(name) ?? 0; bodyWeights[v].set(b, (bodyWeights[v].get(b) ?? 0) + w); }
const jointIndices = n => rig.joints[n], centre = (list, p) => [0, 1, 2].map(k => list.reduce((s, v) => s + p[v * 3 + k], 0) / list.length);
const joints = bones.map(b => ({ head: jointIndices(rig.bones[b.name].head), tail: jointIndices(rig.bones[b.name === 'lowerleg01.L' || b.name === 'lowerleg01.R' ? b.name.replace('01', '02') : b.name === 'upperleg01.L' || b.name === 'upperleg01.R' ? b.name.replace('01', '02') : b.name.startsWith('upperarm01') ? b.name.replace('01', '02') : b.name].tail) }));
const skin = perVertex => { const si = new Uint8Array(perVertex.length * 4), sw = new Uint8Array(perVertex.length * 4);
  perVertex.forEach((m, v) => { const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1; let left = 255;
    top.forEach(([b, w], i) => { const q = i === top.length - 1 ? left : Math.min(left, Math.round(w / sum * 255)); si[v*4+i] = b; sw[v*4+i] = q; left -= q; }); if (!top.length) sw[v*4] = 255; }); return { joints: view(si), weights: view(sw) }; };

// --- meshes
const lods = (mesh, positions, ratios) => { const p = new Float32Array(mesh.source.length * 3); mesh.source.forEach((v, i) => p.set(positions.subarray(v*3, v*3+3), i*3));
  return [mesh.index, ...ratios.map(([r, e]) => MeshoptSimplifier.simplify(mesh.index, p, 3, Math.floor(mesh.index.length * r / 3) * 3, e)[0])].map(i => view(Uint16Array.from(i))); };
const pack = (mesh, positions, ratios) => ({ source: view(mesh.source), uv: view(mesh.uv), lods: lods(mesh, positions, ratios), triangles: mesh.index.length / 3 });
const body = { ...pack(toRenderMesh(bodyObj), reference, [[0.3, 0.02], [0.07, 0.08]]), ...skin(bodyWeights) };
const garments = {}; const jobs = [];
const texture = (file, name, size, opt = {}) => jobs.push((async () => { let img = sharp(opt.prepare ? await opt.prepare(file) : file).resize(size, size, { fit: 'fill', withoutEnlargement: true }); if (opt.ao) img = sharp(await img.removeAlpha().composite([{ input: await sharp(opt.ao).resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toBuffer(), blend: 'multiply' }]).png().toBuffer()); await img.webp({ quality: opt.q ?? 82, alphaQuality: 90 }).toFile(path.join(out, name + '.webp')); })());

function addGarment(code, dir, choose, ratios, deleteFilter) {
  const c = readClothing(dir), fitted = fitClothing(c, reference), all = islands(c.obj);
  const span = tris => { let lo = 1e9, hi = -1e9; for (const t of tris) for (const [v] of t) { lo = Math.min(lo, fitted[v*3+1]); hi = Math.max(hi, fitted[v*3+1]); } return { lo, hi }; };
  const kept = choose ? all.filter(t => choose(span(t), t, c.obj.uvs)) : all;
  if (!kept.length) throw new Error(`${code}: no geometry selected from ${dir}: ${all.map(t => JSON.stringify(span(t)))}`);
  // Keep only the vertices these pieces use.
  const used = [...new Set(kept.flat().flat().map(k => k[0]))].sort((a, b) => a - b), remap = new Map(used.map((v, i) => [v, i])), pick = (a, n) => used.flatMap(v => Array.from(a.slice(v * n, v * n + n)));
  const local = { positions: Float32Array.from(pick(fitted, 3)), uvs: c.obj.uvs, triangles: kept.flat().map(t => t.map(([v, uv]) => [remap.get(v), uv])) };
  const refs = pick(c.refs, 3), weights = pick(c.weights, 3);
  const perVertex = used.map((_, i) => { const m = new Map(); for (let k = 0; k < 3; k++) for (const [b, w] of bodyWeights[refs[i*3+k]]) m.set(b, (m.get(b) ?? 0) + w * Math.max(0, weights[i*3+k])); return m; });
  const y = span(kept.flat());
  const hidden = [...c.deleted].filter(v => v < N && (!deleteFilter || deleteFilter(reference[v*3+1], y)));
  garments[code] = { ...pack(toRenderMesh(local), local.positions, ratios), ...skin(perVertex), refs: view(Uint16Array.from(refs)), bind: view(Float32Array.from(weights)), offsets: view(Float32Array.from(pick(c.offsets, 3))), scale: c.scale, hides: view(Uint16Array.from(hidden)) };
  return garments[code];
}
const CLOTH_LOD = [[0.4, 0.03], [0.12, 0.1]], HAIR_LOD = [[0.5, 0.05], [0.2, 0.2]], texDone = new Set();
const find = (dir, re) => { const f = readdirSync(dir).find(x => re.test(x)); return f && path.join(dir, f); };
const catalog = [];
for (const item of CLOTHES) {
  const dir = path.join(sys, 'clothes', item.from), lower = s => s.hi < 2.4;
  const choose = item.part === 'top' ? s => !lower(s) : item.part === 'bottom' ? lower : null;
  const cut = item.part === 'top' ? (y, s) => y > s.lo + 0.25 : item.part === 'bottom' ? (y, s) => y < s.hi - 0.35 : null;
  const g = addGarment(item.code, dir, choose, CLOTH_LOD, cut);
  g.map = item.from; const normal = find(dir, /normal\.png$/); g.normalMap = normal ? `${item.from}_n` : null;
  if (!texDone.has(item.from)) { texDone.add(item.from); texture(find(dir, /diffuse\.png$/), item.from, 1024, { ao: find(dir, /_ao\.png$/), prepare: DYE[item.from] && (file => dye(sharp, file, DYE[item.from], n => find(path.join(sys, 'clothes', n), /diffuse\.png$/))) }); if (normal) texture(normal, `${item.from}_n`, 1024, { q: 88 }); }
  catalog.push({ code: item.code, slot: item.slot, name: item.name });
}
for (const h of HAIR) { const dir = path.join(sys, 'hair', h), g = addGarment(`hair_${h}`, dir, null, HAIR_LOD); g.map = `hair_${h}`; texture(find(dir, /diffuse\.png$/), `hair_${h}`, 1024, { q: 85 }); }
// The art has a separate clear cornea whose texture patch is fully transparent; the glossy eyeball alone reads correctly.
const eyeball = (_, triangles, uvs) => triangles[0].every(([, uv]) => uvs[uv * 2] < 0.86 || uvs[uv * 2 + 1] > 0.2);
addGarment('eyes', path.join(data, 'eyes/high-poly'), eyeball, [[0.3, 0.2], [0.1, 0.5]]).map = 'eyes'; texture(path.join(data, 'eyes/materials/brown_eye.png'), 'eyes', 512, { q: 88 });
for (const [name, brow] of [['brows', 'eyebrow001'], ['brows_male', 'eyebrow008']]) { const dir = path.join(sys, 'eyebrows', brow); addGarment(name, dir, null, [[1, 0], [1, 0]]).map = name; texture(find(dir, /\.png$/), name, 512, { q: 88 }); }
addGarment('lashes', path.join(sys, 'eyelashes/eyelashes01'), null, [[1, 0], [1, 0]]).map = 'lashes'; texture(find(path.join(sys, 'eyelashes/eyelashes01'), /\.png$/), 'lashes', 256, { q: 88 });
for (const g of ['female', 'male']) for (const age of ['young', 'middleage', 'old']) for (const r of ['caucasian', 'asian', 'african']) { const dir = path.join(sys, 'skins', `${age}_${r}_${g}`); texture(find(dir, /\.png$/), `skin_${g}_${age}_${r}`, 2048, { q: 78 }); }

// --- animations
const ref = joints.map(j => ({ h: centre(j.head, reference), t: centre(j.tail, reference) }));
const clips = (await retarget(path.join(src, 'm2m/static/assets/human'), CLIPS, bones, ref.map(r => r.h), ref.map(r => r.t))).map(c => ({ name: c.name, loop: c.loop, duration: c.duration, frames: c.frames, rotations: view(c.rotations), hips: view(c.hips) }));
await Promise.all(jobs);

const manifest = { version: 1, vertexCount: N, genders, morphs, bones: bones.map((b, i) => ({ name: b.name, parent: b.parent ? bones.findIndex(x => x.name === b.parent) : -1, head: joints[i].head, tail: joints[i].tail })), body, garments, clothes: catalog, hair: HAIR, clips };
writeFileSync(path.join(out, 'pack.json'), JSON.stringify(manifest)); writeFileSync(path.join(out, 'pack.bin'), Buffer.concat(chunks));
const files = readdirSync(out), size = f => statSync(path.join(out, f)).size;
console.log(`bones ${bones.length}, body ${body.triangles} tris, LODs ${body.lods.map(l => l[1] / 3)}, garments ${Object.keys(garments).length}, morphs ${Object.keys(morphs).length}`);
console.log(`pack.bin ${(size('pack.bin') / 1e6).toFixed(1)} MB, all files ${(files.reduce((s, f) => s + size(f), 0) / 1e6).toFixed(1)} MB in ${files.length} files`);
clips.forEach(c => process.stdout.write(`${c.name}:${c.duration.toFixed(1)}s `)); console.log();
