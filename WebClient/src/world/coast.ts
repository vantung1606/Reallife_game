import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { Builder, type V3 } from './builder';
import { SURFACE } from './material';
import { lampLit } from './night';
import { RELIEF, water, WATER, WAVES } from './river';
import { ball, COCOA, CREAM } from './story';
import { band, middle, turns } from './water';
import { breeze } from './weather';
import { builtArea, mix, randomFrom, rgb, type Waterway, type WorldMap } from './types';

type Ground = Pick<WorldMap, 'sea' | 'waters' | 'town' | 'limits'>;
const FAR = 5000, LOW = -1.42, DRY = rgb(0xffeec8), GOLDEN = rgb(0xfbdfa6), WET = rgb(0xdcb988), UNDER = rgb(0xe9d9a8);
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Runs through points [place, value] in straight lines. */
const along = (line: readonly (readonly [number, number])[], v: number) => { if (v <= line[0][0]) return line[0][1]; for (let i = 1; i < line.length; i++) if (v <= line[i][0]) { const [a, p] = line[i - 1], [b, q] = line[i]; return p + (q - p) * (v - a) / (b - a); } return line[line.length - 1][1]; };

/** Where the sand ends and the sea begins. */
export const shoreline = (sea: Waterway, x: number) => middle(sea, x) - sea.half;
/** Height of the sand south of the town, also under the sea, with the bed of the stream cut into it. */
export function sandHeight(map: Ground, x: number, z: number): number {
  const top = builtArea(map).z1, s = shoreline(map.sea!, x), t = (z - top) / (s - top), dune = 0.1 * Math.sin(x * 0.11) * Math.sin(z * 0.19 + x * 0.03) * soft(0.06, 0.25, t) * (1 - soft(0.7, 0.95, t));
  const y = t <= 0 ? -0.05 + 0.03 * soft(top - 4, top, z) : t < 1 ? -0.02 + (LOW + 0.02) * (0.35 * t + 0.65 * t * t) + dune : Math.max(-4.5, LOW - 0.1 * (z - s)), stream = map.waters?.[1]; if (!stream) return y;
  // At the edge of the town the stream still runs between steep banks; farther down it has worn the sand flat.
  const off = Math.abs(x - middle(stream, z)), h = stream.half; if (off > h + 2.5) return y;
  const steep = along([[0, -2.3], [h - 1.5, WATER - 0.3], [h - 0.93, WATER + 0.28], [h, y]], off), worn = along([[0, -2.3], [h - 1.5, -1.95], [h, Math.min(y, WATER + 0.04)], [h + 1.1, Math.min(y, WATER + 0.04) * 0.55 + y * 0.45], [h + 2.2, y]], off); return steep + (worn - steep) * soft(top, top + 9, z);
}
/** Places from west to east where the shore or the banks of the stream turn. */
function columns(map: Ground, step: number): number[] {
  const sea = map.sea!, a = sea.line[0][0], b = sea.line[sea.line.length - 1][0], stream = map.waters?.[1], at = turns(sea, a, b, step), far = [120, 400, 900, 1800, 3200, FAR];
  if (stream) { const m = middle(stream, FAR), h = stream.half; for (const o of [0, h - 1.5, h - 0.93, h, h + 1.1, h + 2.2]) at.push(m - o, m + o); }
  return [...far.map(d => a - d).reverse(), ...[...new Set(at.map(v => Math.round(v * 100) / 100))].sort((p, q) => p - q), ...far.map(d => b + d)];
}
/** The beach in pieces, so that what is out of sight can be skipped. */
export function beach(map: Ground): Builder[] {
  const sea = map.sea!, top = builtArea(map).z1, xs = columns(map, 11), out: Builder[] = [], inland = [-0.065, 0, 0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.81, 0.87, 0.92, 0.96, 1], under = [1.5, 4, 9, 20, 45], rows = inland.length + under.length;
  const at = (x: number, i: number): V3 => { const s = shoreline(sea, x), z = i < inland.length ? top + (s - top) * inland[i] : s + under[i - inland.length]; return [x, sandHeight(map, x, z), z]; };
  for (let from = 0; from + 1 < xs.length; from += 40) {
    const some = xs.slice(from, from + 41), b = new Builder(), sheet = Array.from({ length: rows }, (_, i) => some.map(x => at(x, rows - 1 - i))), random = randomFrom(from + 5), blot = sheet.map(r => r.map(() => random()));
    b.patch(sheet, SURFACE.concrete, (i, j) => { const [x, , z] = sheet[i][j], d = z - shoreline(sea, x), dry = mix(DRY, GOLDEN, blot[i][j] * 0.7), wet = soft(-7, -0.5, d); return d > 0 ? mix(WET, UNDER, soft(0, 5, d)) : mix(dry, WET, wet); }, (i, j) => [sheet[i][j][0], sheet[i][j][2]]); out.push(b);
  }
  return out;
}

/** The open sea: clear and green over the sand, blue farther out, with lines of foam that roll in. */
export function seaMesh(map: Ground): Mesh {
  const sea = map.sea!, xs = columns(map, 22), away = [-2.5, 0, 1.5, 3, 5, 8, 13, 22, 40, 80, 180, 500, 1500, FAR], p: number[] = [], d: number[] = [], index: number[] = [], n = away.length;
  for (const x of xs) for (const a of away) { p.push(x, WATER, shoreline(sea, x) + a); d.push(a); } for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; index.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(p.map((_, k) => (k % 3 === 1 ? 1 : 0))), 3)); g.setAttribute('shore', new BufferAttribute(new Float32Array(d), 1)); g.setIndex(index);
  const material = new MeshStandardMaterial({ roughness: 0.18, metalness: 0, envMapIntensity: 0.6, transparent: true });
  material.onBeforeCompile = s => {
    lampLit(s, 0.3); Object.assign(s.uniforms, { flow: water.flow, clockNow: water.time, wind: breeze.force, clearSea: { value: new Color('#9aeadb') }, midSea: { value: new Color('#48c4cf') }, deepSea: { value: new Color('#2f8fc9') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shore; uniform float clockNow; varying vec2 vPlace; varying float vShore;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz; vShore = shore; transformed.y += 0.05 * sin(clockNow * 0.8 + position.x * 0.05);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec2 flow; uniform float wind, clockNow; uniform vec3 clearSea, midSea, deepSea; varying vec2 vPlace; varying float vShore; float foam = 0.0;${WAVES}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bend = wNoise(vPlace * 0.09) * 2.0 - 1.0, out0 = vShore + bend * 1.3, patchy = wNoise(vPlace * vec2(0.55, 0.9) + flow);
        diffuseColor.rgb = mix(mix(clearSea, midSea, smoothstep(1.0, 15.0, out0)), deepSea, smoothstep(14.0, 80.0, out0)) * (0.9 + 0.2 * wNoise(vPlace * vec2(0.03, 0.09) + flow * 0.4));
        float roll = fract((out0 + clockNow * 0.62) / 6.5), crest = smoothstep(0.74, 0.9, roll) * (1.0 - smoothstep(0.94, 1.0, roll)) * (1.0 - smoothstep(6.0, 21.0, out0)) * smoothstep(0.28, 0.52, patchy);
        float hem = 1.0 - smoothstep(0.55, 1.15, vShore + 0.35 * sin(vPlace.x * 1.3 + 2.0 * bend) - 0.3 * sin(clockNow * 0.8 + vPlace.x * 0.05)); foam = clamp(max(crest * 0.85, hem), 0.0, 1.0);
        { vec2 sh = shine(vPlace, length(vViewPosition)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 1.0, 0.98), clamp(sh.x * 0.32 + sh.y, 0.0, 0.9) * smoothstep(0.5, 4.0, out0)); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam); diffuseColor.a = max(foam, mix(0.55, 1.0, smoothstep(0.5, 9.0, out0)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, foam);').replace('#include <normal_fragment_maps>', RELIEF);
  };
  const m = new Mesh(g, material); m.receiveShadow = true; m.frustumCulled = false; return m;
}

// --- what people bring to the beach
interface Thing { shape: Builder; reach: number; places: { x: number; z: number; turn: number; scale: number }[] }
const SUNNY = [[0xff7f6e, 0xfff6e4], [0x4fbfc0, 0xfff6e4], [0xffc24d, 0xfffaf0]] as const;
/** A parasol with scalloped stripes over a towel. */
function parasol([bright, pale]: readonly [number, number]): Builder {
  const b = new Builder(), stripes = 10, a = rgb(bright), c = rgb(pale), lean = 0.12, at = (q: number, r: number, y: number): V3 => [Math.sin(q) * r + y * lean, y, Math.cos(q) * r]; b.tube([[0, -0.3, 0], [2.3 * lean, 2.3, 0]], [0.04, 0.035], 8, SURFACE.plain, c, true); ball(b, 2.42 * lean, 2.42, 0, 0.075, a);
  for (let k = 0; k < stripes; k++) { const q0 = k / stripes * 6.283, tone = k % 2 ? a : c, rows = [[1.32, 1.72], [1.22, 1.93], [0.88, 2.15], [0.45, 2.3], [0.03, 2.36]].map(([r, y], i) => [0, 1, 2, 3, 4].map(j => at(q0 + j / 4 * 6.283 / stripes, r, y - (i ? 0 : 0.1 * Math.sin(j / 4 * Math.PI))))); b.patch(rows, SURFACE.plain, tone); b.patch([...rows].reverse(), SURFACE.plain, mix(tone, COCOA, 0.25)); }
  const w = 0.42, towel = (z: number, y: number, x: number): V3 => [x, y, z]; for (let k = 0; k < 6; k++) { const z0 = 0.5 + k * 0.28, z1 = z0 + 0.28, y = 0.035; b.face([towel(z1, y, -w - 0.55), towel(z1, y, w - 0.55), towel(z0, y, w - 0.55), towel(z0, y, -w - 0.55)], SURFACE.plain, k % 2 ? c : a); }
  b.tube([[-0.9, 0.08, 0.62], [-0.2, 0.08, 0.62]], [0.09, 0.09], 8, SURFACE.plain, c, true); return b;
}
/** A castle of buckets, with a flag and a spade beside it. */
function castle(): Builder {
  const b = new Builder(), sand = rgb(0xe9c78e), light = rgb(0xf6dba6), tower = (x: number, z: number, r: number, h: number) => { b.lathe(x, z, [[r * 1.12, 0], [r, h * 0.8], [r * 1.06, h], [r * 0.7, h + 0.01]], 12, SURFACE.plain, sand); for (let k = 0; k < 6; k++) { const q = k / 6 * 6.283; ball(b, x + Math.sin(q) * r * 0.86, h + 0.02, z + Math.cos(q) * r * 0.86, r * 0.2, light, SURFACE.plain, 6); } };
  b.lathe(0, 0, [[0.85, -0.1], [0.75, 0.07], [0.62, 0.13], [0.02, 0.14]], 16, SURFACE.plain, light); for (const [x, z] of [[-0.36, 0.3], [0.38, 0.28], [0.36, -0.32], [-0.35, -0.3]]) tower(x, z, 0.14, 0.42); tower(0, 0, 0.23, 0.68); b.tube([[0, 0.66, 0], [0, 1.02, 0]], [0.012, 0.012], 5, SURFACE.plain, CREAM); for (const s of [1, -1]) { const flag: V3[] = [[0, 1.02, 0.004 * s], [0, 0.86, 0.004 * s], [0.22, 0.94, 0.004 * s]]; b.face(s > 0 ? flag : [...flag].reverse(), SURFACE.plain, rgb(0xff7f6e)); }
  b.lathe(1.05, 0.25, [[0.11, 0], [0.16, 0.26], [0.17, 0.27], [0.13, 0.25]], 12, SURFACE.plain, rgb(0x4fbfc0)); b.tube([[0.8, 0.03, 0.62], [1.12, 0.1, 0.7]], [0.02, 0.02], 6, SURFACE.plain, rgb(0xffc24d)); return b;
}
/** A striped ball. */
function beachBall(): Builder { const b = new Builder(), tones = [0xff7f6e, 0xfffaf0, 0x4fbfc0, 0xfffaf0, 0xffc24d, 0xfffaf0].map(rgb), n = 6; for (let k = 0; k < n; k++) b.patch([-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map(e => [0, 1, 2, 3].map(j => { const q = (k + j / 3) / n * 6.283, r = 0.21; return [Math.sin(q) * Math.cos(e) * r, r + Math.sin(e) * r, Math.cos(q) * Math.cos(e) * r] as V3; })), SURFACE.plain, tones[k]); return b; }
/** Shells and a starfish the tide has left. */
function shells(): Builder {
  const b = new Builder(), random = randomFrom(12); for (const [x, z, tone] of [[0, 0, 0xffb7a6], [0.5, 0.3, 0xfff1dc], [-0.35, 0.45, 0xf7c7d8]] as const) b.patch([0, 0.3, 0.65, 1].map((t, i) => Array.from({ length: 9 }, (_, j) => { const q = (j / 8 - 0.5) * 2.2, r = 0.13 * t * (j % 2 ? 1 : 0.88); return [x + Math.sin(q) * r, 0.012 + 0.045 * Math.sin(t * Math.PI) + (i === 0 ? 0.02 : 0), z - Math.cos(q) * r] as V3; })), SURFACE.plain, rgb(tone));
  const star = Array.from({ length: 10 }, (_, k) => { const q = k / 10 * 6.283, r = k % 2 ? 0.07 : 0.18; return [-0.55 + Math.sin(q) * r, 0.03, -0.3 + Math.cos(q) * r] as V3; }); for (let k = 0; k < 10; k++) b.face([[-0.55, 0.075, -0.3], star[k], star[(k + 1) % 10]], SURFACE.plain, rgb(0xff9a5c)); for (let k = 0; k < 7; k++) ball(b, (random() - 0.5) * 1.7, 0.015, (random() - 0.5) * 1.5, 0.03 + random() * 0.03, mix(CREAM, WET, random()), SURFACE.plain, 6); return b;
}
/** Round boulders at the edge of the water. */
function boulders(): Builder { const b = new Builder(); for (const [x, z, r, s] of [[0, 0, 0.9, 0], [1.15, 0.35, 0.55, 2], [-0.95, 0.55, 0.42, 4], [0.45, 0.95, 0.36, 6]]) b.patch([-0.5, 0, 0.5, 1, 1.5].map(e => Array.from({ length: 13 }, (_, j) => { const q = j % 12 / 12 * 6.283, k = r * (1 + 0.1 * Math.sin(q * 3 + s) + 0.06 * Math.cos(q * 5 + e * 3)); return [x + Math.sin(q) * Math.cos(e) * k, Math.sin(e) * k * 0.78, z + Math.cos(q) * Math.cos(e) * k] as V3; })), SURFACE.concrete, i => mix(rgb(0xb9a893), rgb(0xf3e6cf), i / 4)); return b; }

/** Everything that stands on the sand, thicker where an avenue ends. free: whether a place is not needed for anything else. */
export function beachThings(map: WorldMap, free: (x: number, z: number) => boolean): { things: Thing[]; palms: { x: number; z: number }[] } {
  const sea = map.sea!, top = builtArea(map).z1, random = randomFrom(88), umbrellas = SUNNY.map(s => ({ shape: parasol(s), reach: 220, places: [] as Thing['places'] })), rest = [castle(), beachBall(), shells(), boulders()].map((shape, i) => ({ shape, reach: [90, 80, 45, 240][i], places: [] as Thing['places'] })), palms: { x: number; z: number }[] = [];
  const stream = map.waters?.[1], dry = (x: number, z: number) => free(x, z) && !(stream && x > band(stream)[0] - 2 && x < band(stream)[1] + 2), put = (list: Thing['places'], x: number, t: number, scale = 1, turn = random() * 6.283) => { const z = top + (shoreline(sea, x) - top) * t; if (dry(x, z)) list.push({ x, z, turn, scale }); };
  const { x0, x1 } = builtArea(map); for (let x = x0 + 30; x < x1 - 20; x += 13) {
    const lively = map.roads.some(r => r.x0 === r.x1 && Math.abs(r.x0 - x) < 90), at = x + (random() - 0.5) * 6; if (random() < (lively ? 0.75 : 0.3)) { const z = top + 6 + random() * 11; if (dry(at, z)) palms.push({ x: at, z }); }
    if (random() < (lively ? 0.8 : 0.16)) put(umbrellas[Math.floor(random() * 3)].places, at + 3, 0.45 + random() * 0.3, 1, (random() - 0.5) * 0.7); if (random() < (lively ? 0.2 : 0.04)) put(rest[0].places, at - 4, 0.72 + random() * 0.12); if (random() < (lively ? 0.3 : 0.05)) put(rest[1].places, at + 6, 0.5 + random() * 0.3);
    if (random() < 0.5) put(rest[2].places, at + 5, 0.86 + random() * 0.09); if (!lively && random() < 0.16) put(rest[3].places, at, 0.95 + random() * 0.05, 0.8 + random() * 0.7);
  }
  return { things: [...umbrellas, ...rest], palms };
}
