import { CircleGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2 } from 'three';
import type { Builder, V3 } from './builder';
import { DARK, STONE } from './facade';
import { SURFACE } from './material';
import { lampLit } from './night';
import { breeze } from './weather';
import { band, middle, turns } from './water';
import { mix, randomFrom, rgb, type Bridge, type Lake, type Rect, type Stack, type Waterway, type WorldMap } from './types';

/** Height of the water, and of the ground people walk on at its banks. */
export const WATER = -1.5; const BANK = 0.15, FAR = 5000, GOLD = rgb(0xf7bd45), DEEP = -3;

/** Shader code: soft noise, and waves made of three layers of it. Needs flow, wind and vPlace. */
export const WAVES = `
      float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float wave(vec2 p) { return wNoise(p * 0.55 + flow) * 0.6 + wNoise(p.yx * 1.5 - flow * 1.7) * 0.28 + wNoise(p * 3.6 + flow.yx * 2.4) * 0.12; }
      /** Bright bands of light that wander over the water, as in a picture book, and small stars where the sun meets a ripple. */
      vec2 shine(vec2 p, float away) { float a = wNoise(p * 0.62 + flow * 0.9), b = wNoise(p * 0.62 - flow.yx * 0.8 + 7.3), c = wNoise(p * 1.35 - flow * 1.3 + 3.1), net = (1.0 - smoothstep(0.0, 0.055, abs(a - b))) * 0.8 + (1.0 - smoothstep(0.0, 0.04, abs(b - c))) * 0.35, near = 1.0 / (1.0 + away * away * 0.0011); vec2 cell = floor(p * 2.2); float star = step(0.955, wHash(cell + floor(flow.x * 9.0 + wHash(cell) * 7.0))) * smoothstep(0.26, 0.0, length(fract(p * 2.2) - 0.5)); return vec2(net, star) * near; }`;
/** Turns the surface with those waves; far away it is calmer. */
export const RELIEF = `{ float calm = 1.0 / (1.0 + length(vViewPosition) * 0.018), e = 0.12, h = wave(vPlace); vec2 slope = vec2(wave(vPlace + vec2(e, 0.0)) - h, wave(vPlace + vec2(0.0, e)) - h) / e * (0.10 + 0.16 * wind) * calm;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz); }`;
/** Water with moving ripples. */
function rippling(color: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color, roughness: 0.2, metalness: 0, envMapIntensity: 0.62 });
  material.onBeforeCompile = s => {
    lampLit(s, 0.3); Object.assign(s.uniforms, { flow: water.flow, wind: breeze.force });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec2 flow; uniform float wind; varying vec2 vPlace;${WAVES}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.78 + 0.4 * wNoise(vPlace * vec2(0.021, 0.06)) + 0.08 * wNoise(vPlace * 0.4 + flow);\n{ vec2 sh = shine(vPlace, length(vViewPosition)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.99, 0.98), clamp(sh.x * 0.34 + sh.y, 0.0, 0.9)); }')
      .replace('#include <normal_fragment_maps>', RELIEF);
  };
  return material;
}
/** Height of the water in a lake above the ground around it. */
export const lakeLevel = (l: Lake) => BANK + (l.kind === 'pond' ? 0.13 : 0.09);
/** The surface of all water inland. Rivers lie below the ground so that the banks cut their edge; the stream ends in the sea. */
export function waterMesh(map: WorldMap): Mesh[] {
  const material = rippling('#5cc7d4'), still = (map.lakes ?? []).map((l): Mesh => { const m = new Mesh(new CircleGeometry(1, 72).rotateX(-Math.PI / 2), rippling(l.kind === 'pond' ? '#7fd0b2' : '#66cbd8')); m.scale.set(l.rx + 0.12, 1, l.rz + 0.12); m.position.set(l.x, lakeLevel(l), l.z); m.receiveShadow = true; return m; });
  return still.concat((map.waters ?? []).map((w, i) => {
    const [a, b] = band(w), from = i ? middle(map.waters![0], w.line[0][1]) : -FAR, to = i && map.sea ? middle(map.sea, w.line[w.line.length - 1][1]) - map.sea.half + 0.6 : FAR, along = to - from, g = new PlaneGeometry(w.eastWest ? along : b - a, w.eastWest ? b - a : along); g.rotateX(-Math.PI / 2);
    const m = new Mesh(g, material); m.position.set(w.eastWest ? from + along / 2 : (a + b) / 2, WATER + (i ? 0.01 : 0), w.eastWest ? (a + b) / 2 : from + along / 2); m.receiveShadow = true; return m;
  }));
}
export const water = { flow: { value: new Vector2() }, time: { value: 0 }, tick(time: number) { this.time.value = time; this.flow.value.set(time * 0.22, time * 0.05); } };

/** Quays and earth banks between two places along the water. stone: which side is a built quay: -1 north or west, 1 the other, 0 neither. */
export function banks(b: Builder, w: Waterway, from: number, to: number, stone: number, top: number, skip: readonly [number, number][] = []) {
  const at = turns(w, from, to, 12), put = (along: number, across: number, y: number): V3 => (w.eastWest ? [along, y, across] : [across, y, along]);
  for (let i = 1; i < at.length; i++) for (const side of [-1, 1]) {
    const u = at[i - 1], v = at[i]; if (side > 0 && skip.some(([a, c]) => u >= a - 0.01 && v <= c + 0.01)) continue; const mu = middle(w, u) + side * w.half, mv = middle(w, v) + side * w.half, turned = (side > 0) === w.eastWest;
    const face = (p: V3, q: V3, r: V3, s: V3, surface: Parameters<Builder['face']>[1], color: Parameters<Builder['face']>[2]) => b.face(turned ? [q, p, s, r] : [p, q, r, s], surface, color);
    if (side === stone) {
      face(put(u, mu, DEEP), put(v, mv, DEEP), put(v, mv, top), put(u, mu, top), SURFACE.sidewalk, rgb(0xf4e2c6)); const o = -side * 0.12, inner = side * 0.55;   // the coping stands out a little over the water
      face(put(u, mu + o, top), put(v, mv + o, top), put(v, mv + o, top + 0.16), put(u, mu + o, top + 0.16), SURFACE.concrete, STONE); face(put(u, mu + o, top + 0.16), put(v, mv + o, top + 0.16), put(v, mv + inner, top + 0.16), put(u, mu + inner, top + 0.16), SURFACE.concrete, STONE); face(put(v, mv + inner, top), put(u, mu + inner, top), put(u, mu + inner, top + 0.16), put(v, mv + inner, top + 0.16), SURFACE.concrete, STONE);
    } else {
      const wide = w.half > 10 ? 3.4 : 1.5, foot = -side * wide; face(put(u, mu + foot, WATER - 0.3), put(v, mv + foot, WATER - 0.3), put(v, mv + foot * 0.62, WATER + 0.28), put(u, mu + foot * 0.62, WATER + 0.28), SURFACE.ground, rgb(0xf0d6ac)); face(put(u, mu + foot * 0.62, WATER + 0.28), put(v, mv + foot * 0.62, WATER + 0.28), put(v, mv, top), put(u, mu, top), SURFACE.grass, rgb(0xe6f0d8));
    }
  }
}
/** Posts and rails from one point to another. */
export function railing(b: Builder, p: readonly [number, number], q: readonly [number, number], y: number, color = rgb(0xfff1d8)) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 2)), at = (t: number): readonly [number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  for (let k = 0; k <= n; k++) { const [x, z] = at(k / n); b.lathe(x, z, [[0.11, y], [0.1, y + 0.12], [0.075, y + 0.2], [0.075, y + 0.96], [0.12, y + 1.05], [0.02, y + 1.17]], 8, SURFACE.plain, color); }
  for (const h of [0.35, 0.65, 0.95]) b.tube([[p[0], y + h, p[1]], [q[0], y + h, q[1]]], [h > 0.9 ? 0.065 : 0.04, h > 0.9 ? 0.065 : 0.04], 6, SURFACE.plain, color);
}
/** The deck of a bridge under its road: pavements, sides, railings and piers. */
export function bridge(b: Builder, g: Bridge, road: number) {
  const { x0, x1, z0, z1 } = g.deck, across = !g.eastWest, middleX = (x0 + x1) / 2, middleZ = (z0 + z1) / 2, half = across ? (x1 - x0) / 2 : (z1 - z0) / 2, end: [number, number] = across ? [z0, z1] : [x0, x1], deep = across ? 1.1 : 0.55, steel = rgb(0xfff1d8);
  const box = (a: number, c: number, u: number, v: number, y0: number, y1: number, surface: Parameters<Builder['box']>[6], color: Parameters<Builder['box']>[7], sides = 'ftblrk') => (across ? b.box(middleX + a, middleX + c, y0, y1, u, v, surface, color, sides) : b.box(u, v, y0, y1, middleZ + a, middleZ + c, surface, color, sides));
  for (const s of [-1, 1]) {
    const inner = s * road, outer = s * half, a = Math.min(inner, outer), c = Math.max(inner, outer); box(a, c, end[0], end[1], 0, BANK, SURFACE.sidewalk, rgb(0xffffff), 'ftlrk'); box(Math.min(outer, outer - s * 0.3), Math.max(outer, outer - s * 0.3), end[0], end[1], -deep, BANK + 0.02, SURFACE.concrete, steel);
    const e = s * (half - 0.15); railing(b, across ? [middleX + e, end[0]] : [end[0], middleZ + e], across ? [middleX + e, end[1]] : [end[1], middleZ + e], BANK, g.dragon ? GOLD : rgb(0xfff1d8));
  }
  box(-half + 0.3, half - 0.3, end[0], end[1], -deep, -0.02, SURFACE.concrete, rgb(0xe9d6b8), 'bflrk');
  if (across) for (let z = z0 + 14; z < z1 - 8; z += 14) { b.box(middleX - half + 1.5, middleX + half - 1.5, -1.7, -deep, z - 0.9, z + 0.9, SURFACE.concrete, rgb(0xf0dfc4), 'ftblrk'); for (const x of [-half + 4, 0, half - 4]) b.column(middleX + x, z, DEEP, -1.6, 0.8, SURFACE.concrete, rgb(0xf0dfc4), 14); }
  if (g.dragon) dragon(b, middleX, z0 - 16, z1 + 16);
}
/** A golden dragon of steel that swims over the middle of the road, carried by arches on both sides of it. */
function dragon(b: Builder, x: number, north: number, south: number) {
  const n = 96, length = south - north, body = (t: number): V3 => [x + Math.sin(t * Math.PI * 4) * 0.6, 8.4 + Math.sin(t * Math.PI * 5 - 0.6) * 2.1 + t * 1.6, north + t * length], thick = (t: number) => 0.18 + 0.95 * Math.min(1, t * 4) * (1 - 0.25 * Math.max(0, t - 0.85) / 0.15);
  b.tube(Array.from({ length: n + 1 }, (_, k) => body(k / n)), Array.from({ length: n + 1 }, (_, k) => thick(k / n)), 16, SURFACE.metal, GOLD, true);
  for (let k = 3; k < n; k += 2) { const p = body(k / n), q = body((k + 1.6) / n), r = thick(k / n), h = 0.55 + 0.35 * r, red = rgb(0xc24a22); for (const s of [-0.05, 0.05]) { const t: V3[] = [[p[0] + s, p[1] + r * 0.9, p[2]], [q[0] + s, q[1] + r * 0.9, q[2]], [q[0] + s, q[1] + r + h, q[2] + 0.35]]; b.face(s > 0 ? [t[1], t[0], t[2]] : t, SURFACE.metal, red); } }   // the comb along its back
  for (let k = 8; k < n - 4; k += 8) { const p = body(k / n), side = 9.1; for (const s of [-1, 1]) b.tube([[x + s * side, 0, p[2]], [x + s * side * 0.96, p[1] * 0.45, p[2]], [x + s * side * 0.62, p[1] * 0.86, p[2]], [p[0], p[1] - thick(k / n) * 0.7, p[2]]], [0.24, 0.2, 0.17, 0.15], 8, SURFACE.metal, rgb(0xe9e3d2)); b.box(p[0] - 0.12, p[0] + 0.12, p[1] - thick(k / n) - 0.2, p[1] - thick(k / n) - 0.05, p[2] - 0.5, p[2] + 0.5, SURFACE.lamp, rgb(0xfff0c8), 'ftblrk'); }
  const [hx, hy, hz] = body(1), dark = mix(GOLD, DARK, 0.35);
  b.tube([[hx, hy, hz - 0.4], [hx, hy + 0.35, hz + 0.9], [hx, hy + 0.3, hz + 2.1], [hx, hy - 0.1, hz + 3.6], [hx, hy - 0.25, hz + 4.3]], [0.95, 1.5, 1.35, 0.8, 0.45], 16, SURFACE.metal, GOLD, true); b.tube([[hx, hy - 0.7, hz + 0.8], [hx, hy - 1.15, hz + 2.2], [hx, hy - 1.25, hz + 3.5]], [0.7, 0.62, 0.3], 12, SURFACE.metal, dark, true);
  for (const s of [-1, 1]) {
    b.tube([[hx + s * 0.6, hy + 1.3, hz + 0.9], [hx + s * 1.05, hy + 2.3, hz + 0.1], [hx + s * 1.0, hy + 3.2, hz - 1.3]], [0.26, 0.17, 0.04], 8, SURFACE.metal, dark); b.tube([[hx + s * 0.95, hy + 1.6, hz + 0.6], [hx + s * 1.6, hy + 2.3, hz + 0.5]], [0.13, 0.03], 6, SURFACE.metal, dark);
    b.lathe(hx + s * 0.92, hz + 1.9, [[0.05, hy + 0.5], [0.3, hy + 0.65], [0.32, hy + 0.95], [0.05, hy + 1.15]], 12, SURFACE.plain, rgb(0xfdf6e0)); b.lathe(hx + s * 1.1, hz + 2.05, [[0.03, hy + 0.7], [0.15, hy + 0.76], [0.15, hy + 0.9], [0.03, hy + 0.96]], 10, SURFACE.plain, rgb(0x1a1512));
    b.tube([[hx + s * 0.5, hy + 0.1, hz + 3.7], [hx + s * 1.6, hy + 0.5, hz + 4.6], [hx + s * 2.3, hy - 0.3, hz + 5.2]], [0.09, 0.07, 0.02], 6, SURFACE.metal, GOLD); for (let k = 0; k < 4; k++) b.tube([[hx + s * (0.9 + k * 0.05), hy + 0.9 - k * 0.5, hz + 0.2 - k * 0.1], [hx + s * (1.9 - k * 0.1), hy + 1.3 - k * 0.6, hz - 1.4]], [0.2, 0.03], 6, SURFACE.metal, rgb(0xc24a22));
  }
}
const PAINT = [0x6aa9cf, 0xe98068, 0x86c07c, 0xf3b95a, 0xf3e2c6, 0x7f93cf, 0xe28aa5].map(rgb);
/** Containers on a yard, as the server blocks them. */
export function containers(b: Builder, stacks: readonly Stack[], y: number) {
  for (const { ground: g, layers, seed } of stacks) { const random = randomFrom(seed); for (let k = 0; k < layers; k++) {
    const c = PAINT[Math.floor(random() * PAINT.length)], shade = mix(c, DARK, 0.28), y0 = y + k * 2.6, y1 = y0 + 2.55, x0 = g.x0 + 0.03, x1 = g.x1 - 0.03, z0 = g.z0 + 0.04, z1 = g.z1 - 0.04; b.box(x0, x1, y0, y1, z0, z1, SURFACE.metal, c);
    for (const s of [0, 1]) for (let u = x0 + 0.35; u < x1 - 0.3; u += 0.62) b.box(u, u + 0.28, y0 + 0.16, y1 - 0.14, s ? z1 : z0 - 0.035, s ? z1 + 0.035 : z0, SURFACE.metal, shade, s ? 'flr' : 'klr');
    for (const z of [0.25, 0.42, 0.58, 0.75]) b.box(x1, x1 + 0.04, y0 + 0.1, y1 - 0.1, z0 + (z1 - z0) * z - 0.03, z0 + (z1 - z0) * z + 0.03, SURFACE.metal, rgb(0xd5d8d8), 'frk');
  } }
}
/** A crane on rails that spans a yard from one long side to the other. */
export function gantry(b: Builder, r: Rect, y: number) {
  const x = r.x0 + (r.x1 - r.x0) * 0.62, z0 = r.z0 + 3, z1 = r.z1 - 3, blue = rgb(0x5f9fc4), h = y + 15;
  for (const z of [z0, z1]) { for (const dx of [-3.4, 3.4]) b.tube([[x + dx, y, z], [x + dx * 0.55, h, z]], [0.34, 0.26], 8, SURFACE.metal, blue); b.box(x - 4.2, x + 4.2, y + 0.3, y + 1, z - 0.35, z + 0.35, SURFACE.metal, blue, 'ftblrk'); b.box(r.x0 + 4, r.x1 - 4, y, y + 0.08, z - 0.08, z + 0.08, SURFACE.metal, rgb(0x6d7174), 'ftlrk'); }
  for (const dx of [-1.7, 1.7]) b.box(x + dx - 0.4, x + dx + 0.4, h - 0.2, h + 1.4, z0 - 2, z1 + 2, SURFACE.metal, blue, 'ftblrk'); const m = z0 + (z1 - z0) * 0.4; b.box(x - 2.2, x + 2.2, h + 1.4, h + 2.6, m - 1.6, m + 1.6, SURFACE.metal, rgb(0xe0a72c), 'ftblrk'); b.box(x - 1.1, x + 1.1, h - 2.6, h - 0.2, m + 1.8, m + 3.6, SURFACE.glass, rgb(0x3b4a50), 'ftblrk');
  for (const [dx, dz] of [[-1, -0.9], [1, -0.9], [-1, 0.9], [1, 0.9]]) b.tube([[x + dx, h + 1.4, m + dz], [x + dx, y + 9, m + dz]], [0.03, 0.03], 5, SURFACE.metal, DARK); b.box(x - 6.1, x + 6.1, y + 8.7, y + 9, m - 1.2, m + 1.2, SURFACE.metal, rgb(0xe0a72c), 'ftblrk');
}
