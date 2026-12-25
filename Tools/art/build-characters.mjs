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
import { openness, skinRelief, rasterise, poreTile, weaveTile, blur } from './lib/detail.mjs';
import { CLOTHES, HAIR, MORPHS, CLIPS, EXPRESSIONS } from './catalog.mjs';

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
/** A pleasant, rested starting face; players change every part of it. */
const pair = (f, w) => ['l', 'r'].map(s => [f.replace('*', s), w]);
const SOFTER = { female: [...pair('eyes/*-eye-scale-incr', 0.4), ...pair('eyes/*-eye-height2-incr', 0.25), ['chin/chin-bones-decr', 0.5], ['chin/chin-width-decr', 0.35], ['nose/nose-scale-horiz-decr', 0.35], ['nose/nose-hump-decr', 0.5], ['nose/nose-point-up', 0.25], ['mouth/mouth-upperlip-volume-incr', 0.3], ['mouth/mouth-lowerlip-volume-incr', 0.3], ['head/head-oval', 0.45], ['eyebrows/eyebrows-trans-up', 0.25], ...pair('cheek/*-cheek-volume-incr', 0.3)], male: [...pair('eyes/*-eye-scale-incr', 0.15), ['nose/nose-hump-decr', 0.25]] };
const morphs = {}, genders = {};
let reference;
for (const g of ['female', 'male']) {
  const m = s => `macrodetails/universal-${g}-${s}`, h = s => `macrodetails/height/${g}-young-averagemuscle-averageweight-${s}height`;
  const average = dense([[m('young-averagemuscle-averageweight'), 1]]), race = age => dense(RACES.map(([r, w]) => [`macrodetails/${r}-${g}-${age}`, w]));
  const base = bodyObj.positions.slice(), young = race('young'), ideal = dense([[`macrodetails/proportions/${g}-young-averagemuscle-averageweight-idealproportions`, 0.6], ['mouth/mouth-angles-up', 0.35], ...SOFTER[g]]);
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
const expressions = Object.fromEntries(Object.entries(EXPRESSIONS).map(([key, parts]) => [key, packMorph(dense(RACES.flatMap(([race, r]) => parts.map(([file, w]) => [`expression/units/${race}/${file}`, w * r]))))]));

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
const garments = {}; const jobs = []; const bodyVertex = new Set(bodyObj.triangles.flat().map(c => c[0]));
const texture = (file, name, size, opt = {}) => jobs.push((async () => { let img = sharp(opt.prepare ? await opt.prepare(file) : file).resize(size, size, { fit: 'fill', withoutEnlargement: true }); if (opt.ao) img = sharp(await img.removeAlpha().composite([{ input: await sharp(opt.ao).resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toBuffer(), blend: 'multiply' }]).png().toBuffer()); await img.webp({ quality: opt.q ?? 82, alphaQuality: 90 }).toFile(path.join(out, name + '.webp')); })());

function addGarment(code, dir, choose, ratios, deleteFilter, lengthen = 0) {
  const c = readClothing(dir), fitted = fitClothing(c, reference), all = islands(c.obj);
  const span = tris => { let lo = 1e9, hi = -1e9; for (const t of tris) for (const [v] of t) { lo = Math.min(lo, fitted[v*3+1]); hi = Math.max(hi, fitted[v*3+1]); } return { lo, hi }; };
  const kept = choose ? all.filter(t => choose(span(t), t, c.obj.uvs)) : all;
  if (!kept.length) throw new Error(`${code}: no geometry selected from ${dir}: ${all.map(t => JSON.stringify(span(t)))}`);
  // Keep only the vertices these pieces use.
  const used = [...new Set(kept.flat().flat().map(k => k[0]))].sort((a, b) => a - b), remap = new Map(used.map((v, i) => [v, i])), pick = (a, n) => used.flatMap(v => Array.from(a.slice(v * n, v * n + n)));
  const local = { positions: Float32Array.from(pick(fitted, 3)), uvs: c.obj.uvs, triangles: kept.flat().map(t => t.map(([v, uv]) => [remap.get(v), uv])) };
  const refs = pick(c.refs, 3), weights = pick(c.weights, 3);
  const perVertex = used.map((_, i) => { const m = new Map(); for (let k = 0; k < 3; k++) for (const [b, w] of bodyWeights[refs[i*3+k]]) m.set(b, (m.get(b) ?? 0) + w * Math.max(0, weights[i*3+k])); return m; });
  // Some shirts end above the waistband; their lowest edge is let down a little.
  const offsets = pick(c.offsets, 3), y = span(kept.flat()); if (lengthen) used.forEach((v, i) => { const t = 1 - (fitted[v*3+1] - y.lo) / 0.9; if (t <= 0) return; const x = fitted[v*3], z = fitted[v*3+2] + 0.1, l = Math.hypot(x, z) || 1; offsets[i*3+1] -= lengthen * t; offsets[i*3] += x / l * 0.1 * Math.sqrt(t); offsets[i*3+2] += z / l * 0.1 * Math.sqrt(t); });
  const hidden = [...c.deleted].filter(v => v < N && (!deleteFilter || deleteFilter(reference[v*3+1], y)));
  // Trousers cover the whole leg, including the inner thighs that the source files leave visible.
  if (/^bottom_(?!skirt)/.test(code)) { const known = new Set(hidden); for (const v of bodyVertex) { const h = reference[v*3+1]; if (h < y.lo + 0.6 || h > y.hi - 0.45 || known.has(v)) continue; let leg = 0; for (const [b, w] of bodyWeights[v]) if (/^(upperleg|lowerleg|root|spine05)/.test(bones[b].name)) leg += w; if (leg > 0.5) hidden.push(v); } }
  garments[code] = { ...pack(toRenderMesh(local), local.positions, ratios), ...skin(perVertex), refs: view(Uint16Array.from(refs)), bind: view(Float32Array.from(weights)), offsets: view(Float32Array.from(offsets)), scale: c.scale, hides: view(Uint16Array.from(hidden)) };
  return garments[code];
}
const CLOTH_LOD = [[0.4, 0.03], [0.12, 0.1]], HAIR_LOD = [[0.5, 0.05], [0.2, 0.2]], texDone = new Set();
const find = (dir, re) => { const f = readdirSync(dir).find(x => re.test(x)); return f && path.join(dir, f); };
const LONGER = { top_blouse: 0.4, top_tee_f: 0.4 };
const catalog = [];
/** Average brightness of the strands, so any texture can be dyed to the wanted colour. */
const tone = async file => { const { data } = await sharp(file).ensureAlpha().resize(128, 128).raw().toBuffer({ resolveWithObject: true }); let s = 0, n = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) continue; const c = [0, 1, 2].map(k => (data[i + k] / 255) ** 2.2); s += c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; n++; } return Math.max(0.006, +(s / n).toFixed(4)); };
/** Body vertices that lie right under the hair: the scalp there is painted in the hair's colour. */
const scalpUnder = h => { const c = readClothing(path.join(sys, 'hair', h)), hair = fitClothing(c, reference), out = []; for (let v = 0; v < N; v++) { if (!bodyVertex.has(v) || reference[v*3+1] < 6.6) continue; let under = false, ahead = false; for (let i = 0; i < hair.length; i += 3) { const dx = hair[i] - reference[v*3], dy = hair[i+1] - reference[v*3+1], dz = hair[i+2] - reference[v*3+2], far = Math.hypot(dx, dy, dz); if (far < 0.12) under = true; if (far < 0.5 && dz * 0.75 - dy * 0.65 > 0.14) ahead = true; } if (under && ahead) out.push(v); } return out; };
for (const item of CLOTHES) {
  const dir = path.join(sys, 'clothes', item.from), lower = s => s.hi < 2.4;
  const choose = item.part === 'top' ? s => !lower(s) : item.part === 'bottom' ? lower : null;
  const cut = item.part === 'top' ? (y, s) => y > s.lo + 0.25 - (LONGER[item.code] ?? 0) : item.part === 'bottom' ? (y, s) => y < s.hi - 0.35 : null;
  const g = addGarment(item.code, dir, choose, CLOTH_LOD, cut, LONGER[item.code]);
  g.map = item.from; const normal = find(dir, /normal\.png$/); g.normalMap = normal ? `${item.from}_n` : null;
  if (!texDone.has(item.from)) { texDone.add(item.from); texture(find(dir, /diffuse\.png$/), item.from, 1024, { ao: find(dir, /_ao\.png$/), prepare: DYE[item.from] && (file => dye(sharp, file, DYE[item.from], n => find(path.join(sys, 'clothes', n), /diffuse\.png$/))) }); if (normal) texture(normal, `${item.from}_n`, 1024, { q: 88 }); }
  catalog.push({ code: item.code, slot: item.slot, name: item.name });
}
for (const h of HAIR) { const dir = path.join(sys, 'hair', h), g = addGarment(`hair_${h}`, dir, null, HAIR_LOD); g.map = `hair_${h}`; g.mean = await tone(find(dir, /diffuse\.png$/)); g.scalp = view(Uint16Array.from(scalpUnder(h))); texture(find(dir, /diffuse\.png$/), `hair_${h}`, 1024, { q: 85 }); }
// The art has a separate clear cornea whose texture patch is fully transparent; the glossy eyeball alone reads correctly.
const eyeball = (_, triangles, uvs) => triangles[0].every(([, uv]) => uvs[uv * 2] < 0.86 || uvs[uv * 2 + 1] > 0.2);
addGarment('eyes', path.join(data, 'eyes/high-poly'), eyeball, [[0.3, 0.2], [0.1, 0.5]]).map = 'eyes'; texture(path.join(data, 'eyes/materials/brown_eye.png'), 'eyes', 512, { q: 88 });
for (const [name, brow] of [['brows', 'eyebrow001'], ['brows_male', 'eyebrow008']]) { const dir = path.join(sys, 'eyebrows', brow); addGarment(name, dir, null, [[1, 0], [1, 0]]).map = name; texture(find(dir, /\.png$/), name, 512, { q: 88 }); }
addGarment('lashes', path.join(sys, 'eyelashes/eyelashes01'), null, [[1, 0], [1, 0]]).map = 'lashes'; texture(find(path.join(sys, 'eyelashes/eyelashes01'), /\.png$/), 'lashes', 256, { q: 88 });
for (const g of ['female', 'male']) for (const age of ['young', 'middleage', 'old']) for (const r of ['caucasian', 'asian', 'african']) { const dir = path.join(sys, 'skins', `${age}_${r}_${g}`); texture(find(dir, /\.png$/), `skin_${g}_${age}_${r}`, 2048, { q: 78 }); }
addGarment('teeth', path.join(sys, 'teeth/teeth_base'), null, [[0.3, 0.2], [0.1, 0.5]]).map = 'teeth'; texture(path.join(sys, 'teeth/teeth_base/teeth.png'), 'teeth', 512, { q: 85 });
addGarment('tongue', path.join(sys, 'tongue/tongue01'), null, [[0.3, 0.2], [0.1, 0.5]]).map = 'tongue'; texture(find(path.join(sys, 'tongue/tongue01'), /diffuse\.png$|\.png$/), 'tongue', 256, { q: 85 });

// --- how skin reflects light: red = oily, green = rosy and thin, blue = pores
{
  const felt = (...files) => { const d = dense(files.map(f => [f, 1])), m = new Float32Array(N); let max = 0; for (let v = 0; v < N; v++) max = Math.max(max, m[v] = Math.hypot(d[v*3], d[v*3+1], d[v*3+2])); return m.map(x => Math.min(1, x / max * 1.6)); };
  const nose = felt('nose/nose-volume-incr', 'nose/nose-point-width-incr'), lips = felt('mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr'), ears = felt('ears/l-ear-scale-incr', 'ears/r-ear-scale-incr'), brow = felt('forehead/forehead-trans-forward'), cheek = felt('cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr'), chin = felt('chin/chin-prominent-incr'), lid = felt('eyes/l-eye-eyefold-up', 'eyes/r-eye-eyefold-up');
  const share = test => Float32Array.from({ length: N }, (_, v) => { let s = 0, all = 0; for (const [b, w] of bodyWeights[v]) { all += w; if (test(bones[b].name)) s += w; } return all ? s / all : 0; }), finger = share(b => /^finger\d-[23]/.test(b)), hand = share(b => /^wrist|^finger/.test(b)), foot = share(b => /^toe|^foot/.test(b)), head = share(b => /^head/.test(b)), fold = (a, b) => { const p = share(n => n.startsWith(a)), q = share(n => n.startsWith(b)); return p.map((x, i) => Math.min(1, 4 * x * q[i])); }, knee = fold('upperleg', 'lowerleg'), elbow = fold('upperarm', 'lowerarm');
  const values = new Float32Array(N * 3); for (let v = 0; v < N; v++) {
    values[v*3] = Math.min(1, 0.22 + 0.1 * head[v] + 0.62 * nose[v] + 0.42 * brow[v] + 0.34 * lips[v] + 0.18 * chin[v] + 0.12 * cheek[v] + 0.2 * lid[v]);
    values[v*3+1] = Math.min(1, 0.75 * ears[v] + 0.55 * nose[v] + 0.5 * cheek[v] + 0.35 * lips[v] + 0.18 * chin[v] + 0.45 * finger[v] + 0.12 * hand[v] + 0.25 * foot[v] + 0.3 * knee[v] + 0.3 * elbow[v]);
    values[v*3+2] = Math.max(0, Math.min(1, 0.4 + 0.25 * head[v] + 0.35 * nose[v] + 0.25 * cheek[v] + 0.15 * hand[v] - 0.75 * lips[v] - 0.45 * lid[v]));
  }
  const size = 512, map = rasterise(toRenderMesh(bodyObj), values, 3, size), channel = k => blur(Float32Array.from({ length: size * size }, (_, i) => map[i*3+k]), size, size, 3), soft = [0, 1, 2].map(channel), bytes = Buffer.alloc(size * size * 3); for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) bytes[i*3+k] = soft[k][i] * 255;
  jobs.push(sharp(bytes, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(out, 'skin_mask.webp')));
  // The shaved-head stubble in the skin paintings must not turn into relief, so the scalp is left smooth.
  const scalp = new Float32Array(N); for (let v = 0; v < N; v++) { const y = reference[v*3+1], z = reference[v*3+2]; scalp[v] = head[v] > 0.5 && (y > 7.75 || z < 0.35) && ears[v] < 0.1 ? 0 : 1; }
  const reliefSize = 1024, open = blur(rasterise(toRenderMesh(bodyObj), openness(reference, toRenderMesh(bodyObj), 1.1), 1, reliefSize), reliefSize, reliefSize, 2), keep = blur(rasterise(toRenderMesh(bodyObj), scalp, 1, reliefSize), reliefSize, reliefSize, 8);
  for (const g of ['female', 'male']) for (const age of ['young', 'middleage', 'old']) { const dir = path.join(sys, 'skins', `${age}_asian_${g}`); jobs.push(skinRelief(sharp, find(dir, /\.png$/), reliefSize, keep, open).then(b => sharp(b, { raw: { width: reliefSize, height: reliefSize, channels: 3 } }).webp({ quality: 82 }).toFile(path.join(out, `relief_${g}_${age}.webp`)))); }
  const tile = (bytes, size, name) => jobs.push(sharp(bytes, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(out, name + '.webp')));
  tile(poreTile(512, 40), 512, 'tile_pores'); tile(weaveTile(384, 48), 384, 'tile_weave');
}

// --- animations
const ref = joints.map(j => ({ h: centre(j.head, reference), t: centre(j.tail, reference) }));
const clips = (await retarget(path.join(src, 'm2m/static/assets/human'), CLIPS, bones, ref.map(r => r.h), ref.map(r => r.t))).map(c => ({ name: c.name, loop: c.loop, duration: c.duration, frames: c.frames, rotations: view(c.rotations), hips: view(c.hips) }));
await Promise.all(jobs);

const manifest = { version: 1, vertexCount: N, genders, morphs, expressions, bones: bones.map((b, i) => ({ name: b.name, parent: b.parent ? bones.findIndex(x => x.name === b.parent) : -1, head: joints[i].head, tail: joints[i].tail })), body, garments, clothes: catalog, hair: HAIR, clips };
writeFileSync(path.join(out, 'pack.json'), JSON.stringify(manifest)); writeFileSync(path.join(out, 'pack.bin'), Buffer.concat(chunks));
const files = readdirSync(out), size = f => statSync(path.join(out, f)).size;
console.log(`bones ${bones.length}, body ${body.triangles} tris, LODs ${body.lods.map(l => l[1] / 3)}, garments ${Object.keys(garments).length}, morphs ${Object.keys(morphs).length}`);
console.log(`pack.bin ${(size('pack.bin') / 1e6).toFixed(1)} MB, all files ${(files.reduce((s, f) => s + size(f), 0) / 1e6).toFixed(1)} MB in ${files.length} files`);
clips.forEach(c => process.stdout.write(`${c.name}:${c.duration.toFixed(1)}s `)); console.log();
