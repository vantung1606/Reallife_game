// Turns avatars of the Microsoft Rocketbox library (MIT) into the people of the game: one file with shapes and pictures per head and per outfit.
// Heads and bodies of one sex share a skeleton, so every face can wear every outfit.
// Usage: node Tools/art/build-people.mjs <folder with avatars> <name>...   then   node Tools/art/build-people.mjs --list
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { read, stand } from './people/rocketbox.mjs';
import { EXPRESSIONS, PEOPLE } from './people/catalog.mjs';
import { bareOf, hairTone, neckTone, picture, skinTone, toWebp, uncovered } from './people/pictures.mjs';
const web = new URL('../../WebClient/', import.meta.url), require = createRequire(new URL('package.json', web)), sharp = require('sharp'); sharp.concurrency(2);
const { MeshoptSimplifier } = await import(new URL('node_modules/meshoptimizer/index.js', web)); await MeshoptSimplifier.ready;
const OUT = new URL('public/assets/people/', web), PARTS = new URL('./people/parts/', import.meta.url), LEVELS = [1, 0.42, 0.13]; mkdirSync(OUT, { recursive: true }); mkdirSync(PARTS, { recursive: true });
const { bones: BONE_LIST, rest: REST } = JSON.parse(readFileSync(new URL('./people/rest.json', import.meta.url)));

/** The end of the forearm turns with the hand, its beginning with the elbow. */
const along = (a, i, from, to) => { const A = a.places[from], B = a.places[to]; let up = 0, all = 0; for (let k = 0; k < 3; k++) { up += (a.position[i * 3 + k] - A[k]) * (B[k] - A[k]); all += (B[k] - A[k]) ** 2; } const t = Math.min(1, Math.max(0, (up / all - 0.2) / 0.75)); return t * t * (3 - 2 * t); };
/** Corners that agree in everything become one point. */
function weld(a, corners, uvOf, wet) {
  const seen = new Map(), index = [], from = [];
  for (const i of corners) { const uv = uvOf(i), key = [...[0, 1, 2].map(k => Math.round(a.position[i * 3 + k] * 8000)), ...uv.map(v => Math.round(v * 8192)), ...[0, 1, 2].map(k => Math.round(a.normal[i * 3 + k] * 12))].join(); let at = seen.get(key); if (at === undefined) { seen.set(key, at = from.length); from.push([i, uv]); } index.push(at); }
  const n = from.length, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2), joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), shine = new Uint8Array(n);
  from.forEach(([i, t], v) => {
    for (let k = 0; k < 3; k++) { position[v * 3 + k] = a.position[i * 3 + k]; normal[v * 3 + k] = a.normal[i * 3 + k]; } uv.set(t, v * 2); shine[v] = wet(i) ? 255 : 0;
    const sum = new Map(); for (let j = 0; j < 4; j++) { const w = a.weights[i * 4 + j]; if (w) { const name = a.above(a.names[a.joints[i * 4 + j]]), arm = /^lowerarm01\.(.)$/.exec(name), add = (n, w) => { const b = BONE_LIST.findIndex(b => b.name === n); if (w > 0.002) sum.set(b, (sum.get(b) ?? 0) + w); }; if (arm) { const far = along(a, i, `lowerarm01.${arm[1]}`, `wrist.${arm[1]}`); add(name, w * (1 - far)); add(`lowerarm02.${arm[1]}`, w * far); } else add(name, w); } }
    const best = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), all = best.reduce((s, b) => s + b[1], 0) || 1; let left = 255; best.forEach(([b, w], j) => { const q = j === best.length - 1 ? left : Math.min(left, Math.round(w / all * 255)); joints[v * 4 + j] = b; weights[v * 4 + j] = q; left -= q; });
  });
  return { position, normal, uv, joints, weights, shine, index: Uint32Array.from(index), from: from.map(f => f[0]) };
}
/** Loose strands take the light as one round head of hair. */
function round(m, eye) { for (let i = 0; i < m.position.length; i += 3) { const d = [m.position[i], (m.position[i + 1] - eye[1]) * 0.8, m.position[i + 2] - eye[2] + 0.09], l = Math.hypot(...d) || 1, way = Math.sign(d[0] * m.normal[i] + d[1] * m.normal[i + 1] + d[2] * m.normal[i + 2]) || 1, n = d.map((v, k) => v / l + m.normal[i + k] * way * 0.35), s = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) m.normal[i + k] = n[k] / s; } return m; }
/** Fewer and fewer triangles over the same points. */
const levels = m => LEVELS.map(share => share === 1 ? m.index : MeshoptSimplifier.simplifyWithAttributes(m.index, m.position, 3, m.uv, 2, [0.5, 0.5], null, Math.floor(m.index.length * share / 3) * 3, 0.05, share < 0.2 ? ['Prune', 'Permissive'] : ['Prune'])[0]);

/** A file of numbers and a list of where each begins. */
function pack() {
  const parts = []; let size = 0; const put = (a, type) => { const pad = (4 - size % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); size += pad; } const at = size; parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); size += a.byteLength; return [at, a.length, type]; };
  return { put, bytes: () => Buffer.concat(parts) };
}
/** Whole numbers take half the room: places in tenths of a millimetre, directions in 1/127. */
const small = (a, by, Type = Int16Array) => Type.from(a, v => Math.round(v * by));
function store(file, m) {
  const p = pack(), vertices = m.position.length / 3, Index = vertices < 65536 ? Uint16Array : Uint32Array;
  return { file, vertices, position: p.put(small(m.position, 10000), 'i16'), normal: p.put(small(m.normal, 127, Int8Array), 'i8'), uv: p.put(small(m.uv, 16384), 'i16'), joints: p.put(m.joints, 'u8'), weights: p.put(m.weights, 'u8'), shine: p.put(m.shine, 'u8'), lods: levels(m).map(l => p.put(Index.from(l), 'u16')), pack: p };
}
const finish = async (made, kind) => { const { pack: p, ...info } = made, name = `${made.file}_${kind}`; writeFileSync(new URL(`${name}.bin`, OUT), p.bytes()); return info; };

async function person(folder, name) {
  const spec = PEOPLE[name], dir = `${folder}/${name}/`, files = readdirSync(dir), a = stand(read(dir + files.find(f => /facial\.fbx$/i.test(f))), REST, !/Female/.test(name)), find = (what, kind) => { const f = files.find(f => new RegExp(`_${what}_${kind}(_a)?\\.tga$`).test(f)); return f && dir + f; };
  const of = i => a.materials[a.slot[i]].replace(/^.*_/, ''), head = [], hair = [], body = [], extra = new Map(), onHead = i => { let s = 0; for (let j = 0; j < 4; j++) if (a.weights[i * 4 + j] && /^(head|neck01|eye)/.test(a.above(a.names[a.joints[i * 4 + j]]))) s += a.weights[i * 4 + j]; return s > 0.4; };
  for (let i = 0; i < a.count; i += 3) { const what = of(i), three = [i, i + 1, i + 2]; if (what === 'head') head.push(...three); else if (what === 'body') body.push(...three); else if (what === 'opacity') (three.some(onHead) || spec.fringe !== 'body' ? hair : body).push(...three); else if (!/pistol/.test(what)) extra.set(what, [...(extra.get(what) ?? []), ...three]); }
  // Strips beside the main picture: hair beside the face, a helmet or tools beside the clothes.
  const strip = (at, wide) => i => { const u = Math.min(1, Math.max(0, a.uv[i * 2])), v = Math.min(1, Math.max(0, a.uv[i * 2 + 1])); return at === null ? [u * wide, v] : [2 / 3 + (u * 0.98 + 0.01) / 3, at.y + (v * 0.98 + 0.01) * at.h]; };
  const eye = i => { for (let j = 0; j < 4; j++) if (a.weights[i * 4 + j] > 0.3 && /^eye/.test(a.above(a.names[a.joints[i * 4 + j]]))) return true; return false; }, dry = () => false;
  const join = (...m) => { const n = m.reduce((s, x) => s + x.position.length / 3, 0), out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), joints: new Uint8Array(n * 4), weights: new Uint8Array(n * 4), shine: new Uint8Array(n), index: new Uint32Array(m.reduce((s, x) => s + x.index.length, 0)), from: m.flatMap(x => x.from) }; let v = 0, t = 0; for (const x of m) { for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['joints', 4], ['weights', 4], ['shine', 1]]) out[k].set(x[k], v * s); out.index.set(x.index.map(i => i + v), t); v += x.position.length / 3; t += x.index.length; } return out; };
  const wideHead = hair.length ? 2 / 3 : 1, H = join(weld(a, head, strip(null, wideHead), eye), ...(hair.length ? [round(weld(a, hair, strip({ y: 0, h: 1 }), dry), a.places['eye.L'])] : []));
  const things = [...extra].filter(([what]) => find(what, 'color')), wideBody = things.length ? 2 / 3 : 1, B = join(weld(a, body, strip(null, wideBody), dry), ...things.map(([, corners], k) => weld(a, corners, strip({ y: 1 - (k + 1) / things.length, h: 1 / things.length }), dry)));
  // The edge where the neck meets the collar, for joining any head to any body.
  const key = p => [0, 1, 2].map(k => Math.round(p[k] * 2000)).join(), at = (m, v) => [m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]], necks = new Set(); for (let v = 0; v < H.position.length / 3; v++) necks.add(key(at(H, v))); const ring = new Map(); for (let v = 0; v < B.position.length / 3; v++) { const p = at(B, v); if (necks.has(key(p))) ring.set(key(p), p.map(n => +n.toFixed(4))); }
  const sex = /Female/.test(name) ? 'f' : 'm', id = spec.id, shared = { sex, ring: [...ring.values()], bones: BONE_LIST.map(b => a.places[b.name]?.map(n => +n.toFixed(4)) ?? null) }, info = { id, name, ...shared };
  const face = store(id, H), names = Object.keys(EXPRESSIONS), moves = names.map(e => { const d = new Float32Array(H.position.length); for (const [k, w] of Object.entries(EXPRESSIONS[e])) { const m = Object.entries(a.morphs).find(([n]) => n.startsWith(`${k}_`) || n === k)?.[1]; if (!m) throw new Error(`${name}: no ${k}`); H.from.forEach((i, v) => { for (let c = 0; c < 3; c++) d[v * 3 + c] += m[i * 3 + c] * w; }); } return d; });
  // Only points that move are kept.
  face.moves = Object.fromEntries(names.map((e, k) => { const list = []; for (let v = 0; v < moves[k].length / 3; v++) if (Math.hypot(moves[k][v * 3], moves[k][v * 3 + 1], moves[k][v * 3 + 2]) > 0.00015) list.push(v); return [e, [face.pack.put(Uint16Array.from(list), 'u16'), face.pack.put(small(Float32Array.from(list.flatMap(v => [...moves[k].subarray(v * 3, v * 3 + 3)])), 10000), 'i16')]]; }));
  const color = { head: await picture(find('head', 'color')), body: await picture(find('body', 'color')) }, tone = skinTone(color.head, a, i => of(i) === 'head');
  info.skin = tone.mean; info.neck = neckTone(color.head, a, i => of(i) === 'head', tone, Math.min(...[...ring.values()].map(p => p[1]))); info.head = { ...await finish(face, 'head'), aspect: wideHead < 1 ? 1.5 : 1 };
  await toWebp(sharp, OUT, `${id}_head`, color.head, hair.length ? [await picture(find('opacity', 'color'))] : [], tone, { edge: 1024, far: 256, clear: true, hair: hairTone(color.head, a, i => of(i) === 'head', tone) }); await toWebp(sharp, OUT, `${id}_head_n`, await picture(find('head', 'normal')), hair.length ? [null] : [], null, { edge: 1024 });
  const { skin: bodySkin, dye } = await toWebp(sharp, OUT, `${id}_body`, color.body, await Promise.all(things.map(([what]) => picture(find(what, 'color')))), tone, { edge: 1024, far: 512, bare: uncovered(a, body, bareOf(name), 1024), dye: spec.wear.dye && [uncovered(a, body, 'spine|clavicle|arm', 1024), uncovered(a, body, 'root', 1024)] }); await toWebp(sharp, OUT, `${id}_body_n`, await picture(find('body', 'normal')), await Promise.all(things.map(([what]) => { const f = find(what, 'normal'); return f ? picture(f) : null; })), null, { edge: 1024 });
  info.body = { ...await finish(store(id, B), 'body'), skin: bodySkin, dye }; writeFileSync(new URL(`${id}.json`, PARTS), JSON.stringify(info)); console.log(name, id, 'head', H.position.length / 3, 'body', B.position.length / 3, info.head.lods.map((l, k) => (l[1] + info.body.lods[k][1]) / 3).join('/'), 'ring', ring.size, 'skin', tone.mean.map(v => v.toFixed(3)).join(' '), bodySkin?.map(v => v.toFixed(3)).join(' '));
}
const [folder, ...names] = process.argv.slice(2);
if (folder === '--list') {
  const people = Object.values(PEOPLE).map(p => p.id).filter(id => existsSync(new URL(`${id}.json`, PARTS))).map(id => { const { name, ...p } = JSON.parse(readFileSync(new URL(`${id}.json`, PARTS))), spec = PEOPLE[name]; return { ...p, face: spec.face ?? null, wear: spec.wear ?? null }; });
  const motion = JSON.parse(readFileSync(new URL('motion.json', OUT))); writeFileSync(new URL('people.json', OUT), JSON.stringify({ bones: BONE_LIST, expressions: Object.keys(EXPRESSIONS), people, ...motion })); console.log(people.length, 'people');
} else for (const name of names) try { await person(folder, name); } catch (e) { console.error(name, 'failed:', e.message); process.exitCode = 1; }
