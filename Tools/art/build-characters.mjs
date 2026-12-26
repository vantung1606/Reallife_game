// Turns CC0 source art into the compact character pack the web client loads.
// Input: .runtime/sources (see Documentation/Assets.csv). Output: WebClient/public/assets/characters.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readObj, toRenderMesh, readTarget, readClothing, fitClothing, islands, readRig } from './lib/makehuman.mjs';
import { skeleton, foldMap } from './lib/skeleton.mjs';
import { retarget } from './lib/animations.mjs';
import { dye, DYE } from './lib/dye.mjs';
import { WARDROBE, PACK_HAIR } from './wardrobe.mjs';
import { panels, HATS, leafSheet, creases } from './lib/made.mjs';
import { scalp, grow, strandSheet, STYLES } from './lib/hair.mjs';
import { normals, openness, skinRelief, rasterise, poreTile, weaveTile, blur } from './lib/detail.mjs';
import { CLOTHES, HAIR, MORPHS, CLIPS, EXPRESSIONS, FACE_TYPES } from './catalog.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = path.join(root, '.runtime/sources'), data = path.join(src, 'mh/makehuman/data'), sys = path.join(src, 'mhsys');
const out = path.join(root, 'WebClient/public/assets/characters');
const sharp = createRequire(path.join(root, 'WebClient/package.json'))('sharp');
const { MeshoptSimplifier } = await import(new URL('../../WebClient/node_modules/meshoptimizer/index.js', import.meta.url));
await MeshoptSimplifier.ready;
mkdirSync(out, { recursive: true });

/** What everybody needs goes into pack.bin; each garment and hair style has a file of its own, fetched when somebody wears it. */
const files = new Map([['', { chunks: [], offset: 0 }]]); let into = files.get('');
const view = array => { const at = into.offset, bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = (4 - bytes.length % 4) % 4; into.chunks.push(bytes, Buffer.alloc(pad)); into.offset += bytes.length + pad; return [at, array.length, array.constructor.name]; };
/** Numbers of a garment as 16-bit steps: half the download, and finer than a tenth of a millimetre. */
const small = array => { if (into === files.get('')) return view(Float32Array.from(array)); let max = 1e-6; for (const v of array) max = Math.max(max, Math.abs(v)); return [...view(Int16Array.from(array, v => Math.round(v / max * 32767))), max / 32767]; };
/** Which body points a garment point follows. Most made things follow a single one. */
const tied = (refs, bind) => { let single = into !== files.get(''); for (let i = 0; i < bind.length && single; i += 3) single = bind[i] === 1; return single ? { refs: view(Uint16Array.from({ length: refs.length / 3 }, (_, i) => refs[i * 3])), bind: null } : { refs: view(Uint16Array.from(refs)), bind: small(bind) }; };
const apart = (code, make) => { const before = into; files.set(code, into = { chunks: [], offset: 0 }); try { return make(); } finally { into = before; } };
const CORE = new Set(['eyes', 'brows', 'brows_male', 'lashes', 'teeth', 'tongue']);

// --- body and morphs
const bodyObj = readObj(path.join(data, '3dobjs/base.obj'), g => g === 'body');
const N = bodyObj.positions.length / 3;
const dense = list => { const d = new Float32Array(N * 3); for (const [file, w] of list) { const t = readTarget(path.join(data, 'targets', file + '.target')); t.index.forEach((v, i) => { for (let k = 0; k < 3; k++) d[v * 3 + k] += t.delta[i * 3 + k] * w; }); } return d; };
const minus = (a, b) => a.map((v, i) => v - b[i]);
const packMorph = d => { const idx = []; let max = 0; for (let v = 0; v < N; v++) { const m = Math.max(Math.abs(d[v*3]), Math.abs(d[v*3+1]), Math.abs(d[v*3+2])); if (m > 0.0008) { idx.push(v); max = Math.max(max, m); } }
  const q = new Int16Array(idx.length * 3); idx.forEach((v, i) => { for (let k = 0; k < 3; k++) q[i*3+k] = Math.round(d[v*3+k] / max * 32767); }); return { index: view(Uint16Array.from(idx)), delta: view(q), scale: max / 32767 }; };
/** The city lies in Vietnam: faces start from the East and South-East Asian skull. */
const RACES = [['asian', 0.92], ['caucasian', 0.08]];
/** A rested starting face, not a flawless one; players change every part of it. */
const pair = (f, w) => ['l', 'r'].map(s => [f.replace('*', s), w]);
const SOFTER = { female: [...pair('eyes/*-eye-scale-incr', 0.12), ['chin/chin-bones-decr', 0.35], ['chin/chin-width-decr', 0.35], ['nose/nose-scale-horiz-decr', 0.32], ['nose/nose-hump-decr', 0.4], ['mouth/mouth-upperlip-volume-incr', 0.15], ['mouth/mouth-lowerlip-volume-incr', 0.1], ['head/head-oval', 0.45], ['eyebrows/eyebrows-trans-up', 0.15]], male: [['nose/nose-hump-decr', 0.25], ['chin/chin-width-incr', 0.15]] };
/** Real adults stand 7.4 to 7.7 heads tall. The source's ideal figure has more than eight, like a fashion doll. */
const IDEAL = 0.05;
const morphs = {}, genders = {};
let reference, maleCrown = -1e9;
for (const g of ['female', 'male']) {
  const m = s => `macrodetails/universal-${g}-${s}`, h = s => `macrodetails/height/${g}-young-averagemuscle-averageweight-${s}height`;
  const average = dense([[m('young-averagemuscle-averageweight'), 1]]), race = age => dense(RACES.map(([r, w]) => [`macrodetails/${r}-${g}-${age}`, w]));
  const base = bodyObj.positions.slice(), young = race('young'), ideal = dense([[`macrodetails/proportions/${g}-young-averagemuscle-averageweight-idealproportions`, IDEAL], ['mouth/mouth-angles-up', 0.2], ...SOFTER[g]]);
  base.forEach((v, i) => { base[i] = v + average[i] + young[i] + ideal[i]; });
  const oldRace = race('old');
  genders[g] = { base: view(base) };
  morphs[`${g}.thin`] = packMorph(minus(dense([[m('young-averagemuscle-minweight'), 1]]), average));
  // The source keeps even heavy people trim around the middle; the belly comes from a target of its own.
  morphs[`${g}.heavy`] = packMorph(minus(dense([[m('young-averagemuscle-maxweight'), 1], ['stomach/stomach-pregnant-incr', g === 'male' ? 0.3 : 0.16], ['stomach/stomach-tone-decr', 0.35]]), average));
  morphs[`${g}.soft`] = packMorph(minus(dense([[m('young-minmuscle-averageweight'), 1]]), average));
  morphs[`${g}.strong`] = packMorph(minus(dense([[m('young-maxmuscle-averageweight'), 1]]), average));
  morphs[`${g}.old`] = packMorph(minus(dense([[m('old-averagemuscle-averageweight'), 1]]), average).map((v, i) => v + oldRace[i] - young[i]));
  morphs[`${g}.short`] = packMorph(dense([[h('min'), 1]]));
  morphs[`${g}.tall`] = packMorph(dense([[h('max'), 1]]));
  if (g === 'female') reference = base; else for (const [a] of bodyObj.triangles.flat()) maleCrown = Math.max(maleCrown, base[a * 3 + 1]);
}
FACE_TYPES.forEach((list, i) => { if (list.length) morphs[`type.${i}`] = packMorph(dense(list)); });
for (const [key, [neg, pos]] of Object.entries(MORPHS)) { morphs[`${key}-`] = packMorph(dense(neg)); morphs[`${key}+`] = packMorph(dense(pos)); }
const expressions = Object.fromEntries(Object.entries(EXPRESSIONS).map(([key, parts]) => [key, packMorph(dense(RACES.flatMap(([race, r]) => parts.map(([file, w]) => [`expression/units/${race}/${file}`, w * r]))))]));

/** Heights in this file were read off a body whose crown was at 7.44 (and 8.70 for men); other proportions move them. */
const crown = p => { let y = -1e9; for (const [a] of bodyObj.triangles.flat()) y = Math.max(y, p[a * 3 + 1]); return y; }, rise = crown(reference) - 7.44;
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
const pack = (mesh, positions, ratios) => ({ source: view(mesh.source), uv: small(mesh.uv), lods: lods(mesh, positions, ratios), triangles: mesh.index.length / 3 });
const body = { ...pack(toRenderMesh(bodyObj), reference, [[0.3, 0.02], [0.07, 0.08]]), ...skin(bodyWeights) };
const garments = {}; const fast = process.argv.includes('--shapes'), jobs = fast ? { push() {} } : []; const bodyVertex = new Set(bodyObj.triangles.flat().map(c => c[0]));
const texture = (file, name, size, opt = {}) => jobs.push((async () => { let img = sharp(opt.prepare ? await opt.prepare(file) : file).resize(size, size, { fit: 'fill', withoutEnlargement: true }); if (opt.ao) img = sharp(await img.removeAlpha().composite([{ input: await sharp(opt.ao).resize(size, size, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toBuffer(), blend: 'multiply' }]).png().toBuffer()); await img.webp({ quality: opt.q ?? 82, alphaQuality: 90 }).toFile(path.join(out, name + '.webp')); })());

const addGarment = (code, ...rest) => (CORE.has(code) ? shapeGarment(code, ...rest) : Object.assign(apart(code, () => shapeGarment(code, ...rest)), { file: true }));
function shapeGarment(code, dir, choose, ratios, deleteFilter, lengthen = 0, { ease = 0, drop = 0, skirts = false, loose = false, cover = false, most = 1e9 } = {}) {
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
  const armed = i => { let s = 0; for (const [b, w] of perVertex[i]) if (/^(upperarm|lowerarm|wrist|finger|metacarpal|shoulder|clavicle)/.test(bones[b].name)) s += w; return s; };
  if (ease || drop || skirts) relax(local, offsets, perVertex.map((_, i) => armed(i)));
  if (ease || drop) {
    const n = new Float32Array(used.length * 3), p = local.positions; for (const t of local.triangles) { const [a, b, d] = t.map(q => q[0] * 3), u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[d + k] - p[a + k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, d]) for (let k = 0; k < 3; k++) n[q + k] += m[k]; }
    used.forEach((v, i) => { const l = Math.hypot(n[i*3], n[i*3+1], n[i*3+2]) || 1, high = (p[i*3+1] - y.lo) / Math.max(0.1, y.hi - y.lo), arm = armed(i), k = ease * (0.25 + 0.75 * Math.min(1, (1 - high) * 1.6)) * (arm > 0.5 ? 0.7 : 1); for (let j = 0; j < 3; j++) offsets[i*3+j] += n[i*3+j] / l * k;
      if (drop && arm < 0.3) { const t = Math.max(0, 1 - (p[i*3+1] - y.lo) / (0.8 + drop * 0.5)), x = p[i*3], z = p[i*3+2] + 0.1, r = Math.hypot(x, z) || 1; offsets[i*3+1] -= drop * t; offsets[i*3] += x / r * 0.1 * drop * t; offsets[i*3+2] += z / r * 0.1 * drop * t; if (drop > 1 && t > 0) { const left = Math.min(1, Math.max(0, 0.5 + x)), leg = 0.6 * t; perVertex[i] = new Map([...perVertex[i]].map(([b, w]) => [b, w * (1 - leg)])); for (const [side, share] of [['L', left], ['R', 1 - left]]) { const b = bones.findIndex(q => q.name === `upperleg01.${side}`); perVertex[i].set(b, (perVertex[i].get(b) ?? 0) + leg * share); } } } });
  }
  const rim = loose ? hem(local, perVertex.map((_, i) => armed(i))) : null, under = cover ? covered(local, offsets, fitted, used, c) : [];
  if (skirts) hangPanels({ c, local, refs, weights, offsets, perVertex, y });
  const hidden = [...new Set([...c.deleted].filter(v => v < N && (!deleteFilter || deleteFilter(reference[v*3+1], y))).concat(under))];
  // Trousers cover the whole leg, including the inner thighs that the source files leave visible.
  if (/^bottom_(?!skirt|fullskirt)/.test(code)) { const known = new Set(hidden); for (const v of bodyVertex) { const h = reference[v*3+1]; if (h < y.lo + 0.6 || h > y.hi - 0.45 || known.has(v)) continue; let leg = 0; for (const [b, w] of bodyWeights[v]) if (/^(upperleg|lowerleg|root|spine05)/.test(bones[b].name)) leg += w; if (leg > 0.5) hidden.push(v); } }
  const mesh = toRenderMesh(local); if (mesh.index.length / 3 > most) { const flat = new Float32Array(mesh.source.length * 3); mesh.source.forEach((v, i) => flat.set(local.positions.subarray(v*3, v*3+3), i*3)); mesh.index = MeshoptSimplifier.simplify(mesh.index, flat, 3, most * 3, 0.02)[0]; }
  garments[code] = { ...pack(mesh, local.positions, ratios), ...skin(perVertex), ...tied(Uint16Array.from(refs), Float32Array.from(weights)), offsets: small(Float32Array.from(offsets)), scale: c.scale, hides: view(Uint16Array.from(hidden)), ...(rim && { hem: view(Uint16Array.from(rim)) }) };
  return garments[code];
}
const faceNormals = local => { const p = local.positions, n = new Float32Array(p.length); for (const t of local.triangles) { const [a, b, d] = t.map(q => q[0] * 3), u = [0, 1, 2].map(k => p[b+k] - p[a+k]), v = [0, 1, 2].map(k => p[d+k] - p[a+k]), m = [u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0]]; for (const q of [a, b, d]) for (let k = 0; k < 3; k++) n[q+k] += m[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i+1], n[i+2]) || 1; for (let k = 0; k < 3; k++) n[i+k] /= l; } return n; };
/** The points of the lower edge of a top worn outside the trousers. */
function hem(local, arm) {
  const edge = new Map(), n = arm.length; for (const t of local.triangles) for (let k = 0; k < 3; k++) { const a = t[k][0], b = t[(k + 1) % 3][0], key = Math.min(a, b) * n + Math.max(a, b); edge.set(key, (edge.get(key) ?? 0) + 1); }
  const rim = new Set(); for (const [k, c] of edge) if (c === 1) { rim.add(Math.floor(k / n)); rim.add(k % n); } let lo = 1e9, hi = -1e9; for (let i = 1; i < local.positions.length; i += 3) { lo = Math.min(lo, local.positions[i]); hi = Math.max(hi, local.positions[i]); }
  return [...rim].filter(v => arm[v] < 0.2 && local.positions[v*3+1] < lo + (hi - lo) * 0.3);
}
const around = (() => { const near = Array.from({ length: N }, () => new Set()); for (const t of bodyObj.triangles) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) if (j !== k) near[t[k][0]].add(t[j][0]); return near; })(), bodyNormals = faceNormals({ positions: reference, triangles: bodyObj.triangles });
/** Body points with cloth close above them on all sides: they are never seen, and left in they could come through at the joints. */
function covered(local, offsets, fitted, used) {
  const p = Float32Array.from(offsets.length === local.positions.length ? local.positions : local.positions), cell = 0.5, grid = new Map(), key = (x, y, z) => (x + 200) * 160000 + (y + 200) * 400 + z + 200;
  for (const t of local.triangles) { const [a, b, d] = t.map(q => q[0] * 3), r = [0, 1, 2].map(k => [Math.floor((Math.min(p[a+k], p[b+k], p[d+k])) / cell), Math.floor((Math.max(p[a+k], p[b+k], p[d+k])) / cell)]); for (let x = r[0][0]; x <= r[0][1]; x++) for (let y = r[1][0]; y <= r[1][1]; y++) for (let z = r[2][0]; z <= r[2][1]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b, d]); } }
  const hits = (o, dir, far) => { const tried = new Set(); for (let s = 0; s <= far; s += cell / 2) { const k = key(...[0, 1, 2].map(i => Math.floor((o[i] + dir[i] * s) / cell))); if (tried.has(k)) continue; tried.add(k); for (const [a, b, d] of grid.get(k) ?? []) { const e = [0, 1, 2].map(i => p[b+i] - p[a+i]), f = [0, 1, 2].map(i => p[d+i] - p[a+i]), h = [dir[1]*f[2] - dir[2]*f[1], dir[2]*f[0] - dir[0]*f[2], dir[0]*f[1] - dir[1]*f[0]], det = e[0]*h[0] + e[1]*h[1] + e[2]*h[2]; if (Math.abs(det) < 1e-9) continue; const q = [0, 1, 2].map(i => o[i] - p[a+i]), u = (q[0]*h[0] + q[1]*h[1] + q[2]*h[2]) / det; if (u < -0.01 || u > 1.01) continue; const w = [q[1]*e[2] - q[2]*e[1], q[2]*e[0] - q[0]*e[2], q[0]*e[1] - q[1]*e[0]], v = (dir[0]*w[0] + dir[1]*w[1] + dir[2]*w[2]) / det; if (v < -0.01 || u + v > 1.01) continue; const l = (f[0]*w[0] + f[1]*w[1] + f[2]*w[2]) / det; if (l >= 0 && l <= far) return true; } } return false; };
  let inside = new Set([...bodyVertex].filter(v => { const d = [0, 1, 2].map(k => bodyNormals[v*3+k]); return hits([0, 1, 2].map(k => reference[v*3+k] - d[k] * 0.25), d, 0.95); }));
  for (let ring = 0; ring < 1; ring++) inside = new Set([...inside].filter(v => [...around[v]].every(w => inside.has(w)))); return [...inside];
}
/** Cloth spans hollows and does not cling: the trunk of a top is evened out, which bridges the chest and the small of the back. */
function relax(local, offsets, arm) {
  const n = arm.length, p = Float32Array.from(local.positions), next = Array.from({ length: n }, () => new Set()), edge = new Map(); for (const t of local.triangles) for (let k = 0; k < 3; k++) { const a = t[k][0], b = t[(k + 1) % 3][0]; next[a].add(b); next[b].add(a); const key = a < b ? a * n + b : b * n + a; edge.set(key, (edge.get(key) ?? 0) + 1); }
  const rim = new Set(); for (const [k, c] of edge) if (c === 1) { rim.add(Math.floor(k / n)); rim.add(k % n); }
  for (let pass = 0; pass < 14; pass++) { const q = Float32Array.from(p); for (let i = 0; i < n; i++) { if (rim.has(i) || next[i].size < 3) continue; const w = 0.55 * Math.max(0, 1 - arm[i] * 1.6); if (w) for (let k = 0; k < 3; k++) { let s = 0; for (const j of next[i]) s += q[j*3+k]; p[i*3+k] = q[i*3+k] + (s / next[i].size - q[i*3+k]) * w; } } }
  // Only outwards: inwards the body would come through.
  const m = faceNormals(local); for (let i = 0; i < p.length; i += 3) { const out = [0, 1, 2].reduce((s, k) => s + (p[i+k] - local.positions[i+k]) * m[i+k], 0); if (out > 0) for (let k = 0; k < 3; k++) { offsets[i+k] += m[i+k] * out; local.positions[i+k] += m[i+k] * out; } }
}
/** The body without arms, sorted so that its outline at any height is quick to find. */
const trunk = [...bodyVertex].filter(v => { let s = 0; for (const [b, w] of bodyWeights[v]) if (/^(upperarm|lowerarm|wrist|finger|metacarpal|shoulder|clavicle)/.test(bones[b].name)) s += w; return s < 0.2; });
const outline = centre => (angle, y) => { let far = 0; for (const v of trunk) { if (Math.abs(reference[v*3+1] - y) > 0.22) continue; const x = reference[v*3], z = reference[v*3+2] - centre, d = Math.atan2(x, z) - angle; if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.22) far = Math.max(far, Math.hypot(x, z)); } return far; };
const closestTo = (p, list) => { let best = 0, near = 1e9; for (const v of list) { const d = (reference[v*3] - p[0]) ** 2 + (reference[v*3+1] - p[1]) ** 2 + (reference[v*3+2] - p[2]) ** 2; if (d < near) { near = d; best = v; } } return best; };
/** The two long panels of an áo dài, joined to the bodice of a source garment. */
const centreOf = list => list.reduce((s, v) => s + reference[v * 3 + 1], 0) / list.length;
function hangPanels({ c, local, refs, weights, offsets, perVertex, y }) {
  const waist = trunk.filter(v => Math.abs(reference[v*3+1] - y.lo) < 0.5), centre = waist.reduce((s, v) => s + reference[v*3+2], 0) / waist.length, from = y.lo + 0.7, to = from - 6.9, own = perVertex.map((_, i) => i).filter(i => { let s = 0; for (const [b, w] of perVertex[i]) if (/^(upperarm|lowerarm|wrist|finger|metacarpal|shoulder|clavicle)/.test(bones[b].name)) s += w; return s < 0.2 && local.positions[i*3+1] < y.lo + 2; }), skin = outline(centre), body = (angle, h) => { let far = skin(angle, h); for (const i of own) { const p = local.positions, x = p[i*3], z = p[i*3+2] - centre, d = Math.atan2(x, z) - angle; if (Math.abs(p[i*3+1] - h) < 0.3 && Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.2) far = Math.max(far, Math.hypot(x, z)); } return far; }, made = panels(body, from, to, centre, centreOf(joints[bones.findIndex(b => b.name === 'upperleg01.L')].head)), first = local.positions.length / 3, uvs = c.obj.uvs.length / 2;
  const s = ['x', 'y', 'z'].map((axis, k) => { const r = c.scale[axis]; return r ? Math.abs(reference[r[0]*3+k] - reference[r[1]*3+k]) / r[2] : 1; }), index = n => bones.findIndex(b => b.name === n), root = 0, legs = [index('upperleg01.L'), index('upperleg01.R')], shins = [index('lowerleg01.L'), index('lowerleg01.R')], knee = centreOf(joints[shins[0]].head);
  local.positions = Float32Array.from([...local.positions, ...made.positions]); local.uvs = Float32Array.from([...local.uvs, ...made.uvs]); local.triangles.push(...made.triangles.map(t => t.map(v => [v + first, v + uvs])));
  for (let i = 0; i < made.positions.length; i += 3) { const p = made.positions.slice(i, i + 3), v = closestTo([p[0], Math.max(p[1], from - 1.6), p[2]], waist.length ? trunk : trunk), sway = made.sway(p[1]) , left = (t => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, 0.5 + p[0] / 1.5))), low = (t => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (knee + 0.7 - p[1]) / 1.4))); refs.push(v, v, v); weights.push(1, 0, 0); offsets.push(...[0, 1, 2].map(k => (p[k] - reference[v*3+k]) / s[k])); perVertex.push(new Map([[root, 1 - sway], [legs[0], sway * left * (1 - low)], [legs[1], sway * (1 - left) * (1 - low)], [shins[0], sway * left * low], [shins[1], sway * (1 - left) * low]])); }
}
const CLOTH_LOD = [[0.45, 0.008], [0.12, 0.05]], HAIR_LOD = [[0.5, 0.05], [0.2, 0.2]], texDone = new Set();
const packScalp = (code, list) => { const before = into; into = files.get(code); try { return view(Uint16Array.from(list)); } finally { into = before; } };
const find = (dir, re) => { const f = readdirSync(dir).find(x => re.test(x)); return f && path.join(dir, f); };
const LONGER = { top_blouse: 0.4, top_tee_f: 0.4 };
const catalog = [];
/** Average brightness of the strands, so any texture can be dyed to the wanted colour. */
const tone = async file => { const { data } = await sharp(file).ensureAlpha().resize(128, 128).raw().toBuffer({ resolveWithObject: true }); let s = 0, n = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) continue; const c = [0, 1, 2].map(k => (data[i + k] / 255) ** 2.2); s += c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; n++; } return Math.max(0.006, +(s / n).toFixed(4)); };
/** Body vertices that lie right under the hair: the scalp there is painted in the hair's colour. */
const scalpUnder = h => scalpOf(readClothing(path.join(sys, 'hair', h)));
const scalpOf = c => { const hair = fitClothing(c, reference), out = []; for (let v = 0; v < N; v++) { if (!bodyVertex.has(v) || reference[v*3+1] < 6.6 + rise) continue; let under = false, ahead = false; for (let i = 0; i < hair.length; i += 3) { const dx = hair[i] - reference[v*3], dy = hair[i+1] - reference[v*3+1], dz = hair[i+2] - reference[v*3+2], far = Math.hypot(dx, dy, dz); if (far < 0.12) under = true; if (far < 0.5 && dz * 0.75 - dy * 0.65 > 0.14) ahead = true; } if (under && ahead) out.push(v); } return out; };
for (const item of CLOTHES) {
  const dir = path.join(sys, 'clothes', item.from), lower = s => s.hi < 2.4 + rise * 0.5;
  const choose = item.part === 'top' ? s => !lower(s) : item.part === 'bottom' ? lower : null;
  const cut = item.part === 'top' ? (y, s) => y > s.lo + 0.25 - (LONGER[item.code] ?? 0) : item.part === 'bottom' ? (y, s) => y < s.hi - 0.35 : null;
  const g = addGarment(item.code, dir, choose, CLOTH_LOD, cut, LONGER[item.code]);
  g.map = item.from; const normal = find(dir, /normal\.png$/); g.normalMap = normal ? `${item.from}_n` : null;
  if (!texDone.has(item.from)) { texDone.add(item.from); texture(find(dir, /diffuse\.png$/), item.from, 1024, { ao: find(dir, /_ao\.png$/), prepare: DYE[item.from] && (file => dye(sharp, file, DYE[item.from], n => find(path.join(sys, 'clothes', n), /diffuse\.png$/))) }); if (normal) texture(normal, `${item.from}_n`, 1024, { q: 88 }); }
  catalog.push({ code: item.code, slot: item.slot, name: item.name });
}
const earShare = (() => { const d = dense([['ears/l-ear-scale-incr', 1], ['ears/r-ear-scale-incr', 1]]); const far = v => Math.hypot(d[v * 3], d[v * 3 + 1], d[v * 3 + 2]); let most = 0; for (let v = 0; v < N; v++) most = Math.max(most, far(v)); return v => far(v) > most * 0.3; })();
const top = crown(reference), skull = scalp(reference, bodyObj.triangles.map(t => t.map(c => c[0])), v => { let head = 0; for (const [b, w] of bodyWeights[v]) if (/^(head|neck|jaw|special|levator|temporalis|oris|orbicularis|risorius|eye)/.test(bones[b].name)) head += w; return head > 0.5 && reference[v * 3 + 1] > top - 2.6; }, earShare, top);
/** Hair grown here needs no source files: its vertices hang on the scalp point where the lock begins. */
function addGrown(name) {
  const code = `hair_${name}`, h = grow(skull, STYLES[name]), n = h.refs.length / 3;
  garments[code] = Object.assign(apart(code, () => ({ source: view(Uint16Array.from({ length: n }, (_, i) => i)), uv: small(Float32Array.from(h.uv)), lods: h.lods.map(l => view(Uint16Array.from(l))), triangles: h.lods[0].length / 3, ...skin(Array.from({ length: n }, (_, i) => bodyWeights[h.refs[i * 3]])), ...tied(Uint16Array.from(h.refs), Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 ? 0 : 1))), offsets: small(Float32Array.from(h.offsets)), scale: {}, hides: view(new Uint16Array(0)), scalp: view(Uint16Array.from(h.scalp)) })), { file: true, map: 'hair_strands', mean: 0.24, grown: true });
  console.log(code, n, 'vertices', h.lods.map(l => l.length / 3).join(' / '), 'triangles');
}
// --- the wardrobe from the community packs, and what is made here
const PREFIX = { top: 'top', bottom: 'bottom', dress: 'dress', footwear: 'shoes', hat: 'hat' }, packsDir = path.join(src, 'packs'), credits = new Map();
const locate = (kind, name) => { for (const p of readdirSync(packsDir)) { const dir = path.join(packsDir, p, kind, name); if (!existsSync(dir)) continue; const about = readdirSync(path.join(packsDir, p, 'packs')).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(path.join(packsDir, p, 'packs', f), 'utf8'))[name]).find(Boolean) ?? {}; credits.set(name, { author: about.author ?? 'unknown', license: about.license ?? (/cc0/.test(p) ? 'CC0' : 'CC-BY'), from: about.original_source?.trim() || undefined, page: about.source }); return dir; } throw new Error(`${name} is in none of the packs`); };
const pictures = dir => { const mat = readFileSync(find(dir, /\.mhmat$/), 'utf8'), one = k => { const m = mat.match(new RegExp(`^${k}\\s+(.+)$`, 'm')); return m && existsSync(path.join(dir, m[1].trim())) ? path.join(dir, m[1].trim()) : null; }; return { color: one('diffuseTexture'), normal: one('normalmapTexture') }; };
/** Light and shade of the cloth without its colour, so that it can be dyed. */
const undyed = async (file, plain, obj, tie, depth = 0.55) => { const { data, info } = await sharp(file).removeAlpha().greyscale().resize(1024, 1024, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }), n = info.width * info.height, c = info.channels; const { uvs, positions: p } = obj, spot = (v, size) => Math.floor((v % 1 + 1) % 1 * size), seen = obj.triangles.map(t => { const [a, b, d] = t.map(q => q[0] * 3), e = [0, 1, 2].map(k => p[b+k] - p[a+k]), f = [0, 1, 2].map(k => p[d+k] - p[a+k]), at = k => t.reduce((s, q) => s + uvs[q[1] * 2 + k] / 3, 0); return [data[(spot(1 - at(1), info.height) * info.width + spot(at(0), info.width)) * c], Math.hypot(e[1]*f[2] - e[2]*f[1], e[2]*f[0] - e[0]*f[2], e[0]*f[1] - e[1]*f[0])]; }).sort((a, b) => a[0] - b[0]); let left = seen.reduce((s, q) => s + q[1], 0) / 2; const mean = Math.max(6, seen.find(q => (left -= q[1]) <= 0)?.[0] ?? sum / n), out = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) { const v = plain ? 214 : Math.max(60, Math.min(255, 214 * (1 - depth + depth * Math.min(1.9, data[i * c] / mean)))); out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = v; }
  if (tie) for (const t of islands(obj).find(p => p.length === tie)) { const q = t.map(([, u]) => [uvs[u * 2] * info.width, (1 - uvs[u * 2 + 1]) * info.height]), area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]), box = k => [Math.max(0, Math.floor(Math.min(q[0][k], q[1][k], q[2][k])) - 1), Math.ceil(Math.max(q[0][k], q[1][k], q[2][k])) + 1], [x0, x1] = box(0), [y0, y1] = box(1); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w = [0, 1, 2].map(k => { const a = q[(k + 1) % 3], b = q[(k + 2) % 3]; return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area; }), i = (y * info.width + x) * 3; if (Math.min(...w) > -0.05) { out[i] = 34; out[i + 1] = 40; out[i + 2] = 58; } } }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer(); };
/** Something rigid on the head. */
function addHat(code, made) {
  const v = closestTo([0, top, skull.middle[2]], [...bodyVertex]), head = bones.findIndex(b => b.name === 'head'), n = made.positions.length / 3, positions = Float32Array.from(made.positions), mesh = toRenderMesh({ uvs: Float32Array.from(made.uvs), triangles: made.triangles.map(t => t.map(i => [i, i])) });
  garments[code] = Object.assign(apart(code, () => ({ ...pack(mesh, positions, [[0.6, 0.05], [0.3, 0.2]]), ...skin(Array.from({ length: n }, () => new Map([[head, 1]]))), ...tied(new Uint16Array(n * 3).fill(v), Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 ? 0 : 1))), offsets: small(positions.map((x, i) => x - reference[v * 3 + i % 3])), scale: {}, hides: view(new Uint16Array(0)) })), { file: true });
  return garments[code];
}
for (const w of WARDROBE) {
  const item = `${PREFIX[w.slot]}_${w.code}`, shape = `${item}_shape`, dir = w.made ? null : locate('clothes', w.from), pics = dir && pictures(dir);
  const g = w.made ? addHat(shape, HATS[w.made]({ crown: top, middle: skull.middle })) : addGarment(shape, dir, null, CLOTH_LOD, null, 0, { ease: w.ease, drop: w.drop, skirts: w.panels, loose: w.slot === 'top' && !w.tucked, cover: w.slot !== 'footwear' && w.slot !== 'hat', most: 6500 }); delete garments[shape];
  const dyed = Object.values(w.tints).some(t => t[1]), map = w.made === 'helmet' ? 'plain' : w.plain ? 'plain' : `w_${w.code}`, normal = pics?.normal && !w.plain ? `w_${w.code}_n` : null;
  if (w.made === 'conical') jobs.push(sharp(leafSheet(), { raw: { width: 512, height: 512, channels: 3 } }).webp({ quality: 88 }).toFile(path.join(out, 'w_conical.webp')));
  else if (map !== 'plain') texture(pics.color, map, 1024, { q: 80, prepare: dyed && (f => undyed(f, w.plain, readClothing(dir).obj, w.tie, w.depth)) });
  if (normal) texture(pics.normal, normal, 1024, { q: 86 });
  for (const [t, [name, tint]] of Object.entries(w.tints)) { const code = `${item}_${t}`; garments[code] = { ...g, file: shape, map, normalMap: normal, tint: tint ?? undefined, finish: w.finish }; catalog.push({ code, slot: w.slot, name: `${w.name} ${name}`.trim(), shape, kind: w.name, tint: tint ?? undefined, tone: name || undefined }); }
}
jobs.push(sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 214, g: 214, b: 214 } } }).webp({ lossless: true }).toFile(path.join(out, 'plain.webp')));
jobs.push(sharp(strandSheet(), { raw: { width: 1024, height: 1024, channels: 4 } }).webp({ quality: 88, alphaQuality: 92, exact: true }).toFile(path.join(out, 'hair_strands.webp')));
for (const h of HAIR) { if (!h) continue; if (STYLES[h]) { addGrown(h); continue; } const dir = path.join(sys, 'hair', h), g = addGarment(`hair_${h}`, dir, null, HAIR_LOD); g.map = `hair_${h}`; g.mean = await tone(find(dir, /diffuse\.png$/)); g.scalp = packScalp(`hair_${h}`, scalpUnder(h)); texture(find(dir, /diffuse\.png$/), `hair_${h}`, 1024, { q: 85 }); }
for (const h of PACK_HAIR) {
  const dir = locate('hair', h), pics = pictures(dir), g = addGarment(`hair_${h}`, dir, null, HAIR_LOD, null, 0, { most: 9000 }); g.map = `hair_${h}`; g.mean = await tone(pics.color); g.scalp = packScalp(`hair_${h}`, scalpOf(readClothing(dir))); texture(pics.color, `hair_${h}`, 1024, { q: 85 });
}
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
  const scalp = new Float32Array(N); for (let v = 0; v < N; v++) { const y = reference[v*3+1], z = reference[v*3+2]; scalp[v] = head[v] > 0.5 && (y > 7.75 + rise || z < 0.35) && ears[v] < 0.1 ? 0 : 1; }
  const reliefSize = 1024, open = blur(rasterise(toRenderMesh(bodyObj), openness(reference, toRenderMesh(bodyObj), 1.1), 1, reliefSize), reliefSize, reliefSize, 2), keep = blur(rasterise(toRenderMesh(bodyObj), scalp, 1, reliefSize), reliefSize, reliefSize, 8);
  for (const g of ['female', 'male']) for (const age of ['young', 'middleage', 'old']) { const dir = path.join(sys, 'skins', `${age}_asian_${g}`); jobs.push(skinRelief(sharp, find(dir, /\.png$/), reliefSize, keep, open).then(b => sharp(b, { raw: { width: reliefSize, height: reliefSize, channels: 3 } }).webp({ quality: 82 }).toFile(path.join(out, `relief_${g}_${age}.webp`)))); }
  const tile = (bytes, size, name) => jobs.push(sharp(bytes, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(out, name + '.webp')));
  tile(poreTile(512, 40), 512, 'tile_pores'); tile(weaveTile(384, 48), 384, 'tile_weave'); tile(normals(creases(512), 512, 512, 9, true), 512, 'tile_folds');
}

// --- animations
const ref = joints.map(j => ({ h: centre(j.head, reference), t: centre(j.tail, reference) }));
const clips = (await retarget(path.join(src, 'm2m/static/assets/human'), CLIPS, bones, ref.map(r => r.h), ref.map(r => r.t))).map(c => ({ name: c.name, loop: c.loop, duration: c.duration, frames: c.frames, rotations: view(c.rotations), hips: view(c.hips) }));
if (!fast) await Promise.all(jobs);

const manifest = { version: 2, vertexCount: N, faceRise: +(maleCrown - 8.70).toFixed(3), genders, morphs, expressions, bones: bones.map((b, i) => ({ name: b.name, parent: b.parent ? bones.findIndex(x => x.name === b.parent) : -1, head: joints[i].head, tail: joints[i].tail })), body, garments, clothes: catalog, hair: [...HAIR, ...PACK_HAIR], clips };
// Who made what: most of it is free of conditions, some asks for the maker's name.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), page = c => (/^https?:\/\//.test(c.page ?? '') ? `<a href="${esc(c.page)}" rel="noopener">${esc(c.name)}</a>` : esc(c.name));
writeFileSync(path.join(root, 'WebClient/public/credits.html'), `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Nguồn mô hình của REALM</title><h1>Nguồn mô hình của REALM</h1><p>Thân người, da, mắt: MakeHuman (CC0). Động tác: Mesh2Motion (CC0). Bề mặt vật liệu: ambientCG (CC0). Quần áo và tóc dưới đây do cộng đồng MakeHuman làm; REALM đã đổi màu, chỉnh độ rộng và giảm số tam giác.</p><ul>${[...credits].map(([name, c]) => `<li>${page({ name, ...c })}: ${esc(c.author)}, ${esc(c.license)}</li>`).join('')}</ul><p>Giấy phép: <a href="https://creativecommons.org/licenses/by/4.0/deed.vi">CC BY 4.0</a>, <a href="https://creativecommons.org/publicdomain/zero/1.0/deed.vi">CC0</a>.</p></html>\n`);
writeFileSync(path.join(out, 'pack.json'), JSON.stringify(manifest)); writeFileSync(path.join(out, 'pack.bin'), Buffer.concat(files.get('').chunks));
mkdirSync(path.join(out, 'worn'), { recursive: true }); for (const [code, f] of files) if (code) writeFileSync(path.join(out, 'worn', `${code}.bin`), Buffer.concat(f.chunks));
const written = readdirSync(out).filter(f => f !== 'worn'), size = f => statSync(path.join(out, f)).size;
console.log(`bones ${bones.length}, body ${body.triangles} tris, LODs ${body.lods.map(l => l[1] / 3)}, garments ${Object.keys(garments).length}, morphs ${Object.keys(morphs).length}`);
console.log(`pack.bin ${(size('pack.bin') / 1e6).toFixed(1)} MB, all files ${(written.reduce((s, f) => s + size(f), 0) / 1e6).toFixed(1)} MB in ${written.length} files, worn ${([...files].reduce((s, [c, f]) => s + (c ? f.offset : 0), 0) / 1e6).toFixed(1)} MB`);
clips.forEach(c => process.stdout.write(`${c.name}:${c.duration.toFixed(1)}s `)); console.log();
