import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, type Material, Mesh, MeshStandardMaterial } from 'three';
import { Builder, type V3 } from '../world/builder';
import { SURFACE } from '../world/material';
import { lampLit } from '../world/night';
import { rgb } from '../world/types';
import { PITCH } from './field';

const { Length: L, Goal: G, High: H, Depth: D, Post: P } = PITCH, WHITE = rgb(0xfdfbf4), GREY = rgb(0xcfd3d6), TOP = 0.55;
/** Threads of a net that are drawn where they are seen: thin close by, and a veil from afar. Also used for the wire of the fence. */
export function meshMaterial({ cell, thread, color, diamond = false, veil = 1 }: { cell: number; thread: number; color: string; diamond?: boolean; veil?: number }): MeshStandardMaterial & { clear: { value: number } } {
  const m = new MeshStandardMaterial({ color, roughness: 0.6, side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true }), clear = { value: 0 };
  m.onBeforeCompile = s => {
    lampLit(s); s.uniforms.clearing = clear; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 woven; varying vec2 vWoven;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWoven = woven;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWoven; uniform float clearing;').replace('#include <map_fragment>', `{
      vec2 u = vWoven / ${cell.toFixed(3)}; ${diamond ? 'u = vec2(u.x + u.y, u.x - u.y);' : ''} vec2 w = max(fwidth(u), vec2(1e-4)), d = abs(fract(u - 0.5) - 0.5), half2 = vec2(${(thread / cell / 2).toFixed(4)}), wide = max(half2, w * 0.5);
      vec2 on = (1.0 - smoothstep(wide - w * 0.5, wide + w * 0.5, d)) * min(vec2(1.0), half2 / wide * 1.25); float a = 1.0 - (1.0 - on.x) * (1.0 - on.y), far = clamp(max(w.x, w.y) * 1.4 - 0.25, 0.0, 1.0); a = mix(a, ${(Math.min(1, thread / cell * 2.6) * veil).toFixed(3)}, far);
      float close = length(vViewPosition); a *= mix(1.0, smoothstep(6.0, 15.0, close) * 0.55, clearing); if (a < 0.012) discard; diffuseColor.a *= a; }`);
  };
  m.customProgramCacheKey = () => `net ${cell} ${thread} ${diamond} ${veil}`; return Object.assign(m, { clear });
}
/** Runs of cloth laid between corners; woven holds metres along the threads. */
export class Sheet {
  private readonly p: number[] = []; private readonly w: number[] = []; private readonly i: number[] = [];
  add(rows: readonly (readonly V3[])[], metres: (i: number, j: number) => readonly [number, number]) { const first = this.p.length / 3, m = rows[0].length; rows.forEach((r, i) => r.forEach((q, j) => { this.p.push(...q); this.w.push(...metres(i, j)); })); for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < m; j++) { const a = first + i * m + j, d = a + m; this.i.push(a, a + 1, d + 1, a, d + 1, d); } }
  flat(a: V3, b: V3, y0: number, y1: number) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]); this.add([[[a[0], y0, a[2]], [b[0], y0, b[2]]], [[a[0], y1, a[2]], [b[0], y1, b[2]]]], (i, j) => [j * l, i * (y1 - y0)]); }
  build(): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('woven', new BufferAttribute(new Float32Array(this.w), 2)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}

/** The frame of a goal at +x: round posts of painted metal, stays that hold the net and a bar on the ground. */
export function goalFrame(b: Builder) {
  const r = P, bend = 0.14, across: V3[] = [[L, 0, -G - r], [L, H - bend, -G - r]]; for (let k = 1; k <= 5; k++) { const q = k / 5 * Math.PI / 2; across.push([L, H - bend + Math.sin(q) * (bend + r), -G - r + (1 - Math.cos(q)) * bend]); } for (let k = 0; k <= 5; k++) { const q = (1 - k / 5) * Math.PI / 2; across.push([L, H - bend + Math.sin(q) * (bend + r), G + r - (1 - Math.cos(q)) * bend]); } across.push([L, 0, G + r]);
  b.tube(across, across.map(() => r), 14, SURFACE.paint, WHITE, true);
  for (const s of [-1, 1]) { const z = s * (G + r), back: V3[] = [[L, H + r * 0.6, z], [L + TOP * 0.55, H + 0.03, z], [L + TOP, H - 0.1, z], [L + D * 0.8, H * 0.55, z], [L + D, 0.03, z]]; b.tube(back, back.map(() => 0.03), 9, SURFACE.paint, GREY, true); b.tube([[L, 0.03, z], [L + D, 0.03, z]], [0.03, 0.03], 9, SURFACE.paint, GREY, true); b.lathe(L, z, [[0.1, 0], [0.1, 0.02], [0.065, 0.05]], 14, SURFACE.metal, GREY); }
  b.tube([[L + D, 0.03, -G - r], [L + D, 0.03, G + r]], [0.03, 0.03], 9, SURFACE.paint, GREY, true); b.tube([[L + TOP, H - 0.1, -G - r], [L + TOP, H - 0.1, G + r]], [0.02, 0.02], 8, SURFACE.paint, GREY, true);
}

const ACROSS = 24, DOWN = 14, SIDE = 8;
/** A net that hangs a little between its stays and gives way where the ball strikes it. */
class Net {
  readonly mesh: Mesh<BufferGeometry, Material>; private readonly rest: Float32Array; private readonly free: Float32Array; private readonly at: Float32Array; private readonly speed: Float32Array; private awake = 0; private readonly attribute: BufferAttribute;
  constructor(material: Material) {
    const sheet = new Sheet(), free: number[] = [], sag = (u: number, v: number) => Math.sin(u * Math.PI) * Math.sin(v * Math.PI), line = [[0, H], [TOP, H - 0.08], [D * 0.8, H * 0.55], [D, 0.02]] as const, long = [TOP, Math.hypot(D * 0.8 - TOP, H * 0.45 - 0.08), Math.hypot(D * 0.2, H * 0.55)], total = long[0] + long[1] + long[2];
    const along = (t: number): [number, number] => { let s = t * total, k = 0; while (k < 2 && s > long[k]) s -= long[k++]; const q = s / long[k], a = line[k], b = line[k + 1]; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; };
    // Roof and back are one piece, the sides close it.
    sheet.add(Array.from({ length: DOWN + 1 }, (_, i) => Array.from({ length: ACROSS + 1 }, (_, j) => { const t = i / DOWN, u = j / ACROSS, [x, y] = along(t), hang = sag(u, t); free.push(Math.min(1, hang * 2.2)); const scallop = Math.abs(Math.sin(u * Math.PI * 6)) * 0.03; return [L + x + hang * 0.1 * t, y - hang * 0.13 * (1 - t) - scallop * (1 - t) - 0.02, -G + u * 2 * G] as V3; })), (i, j) => [j / ACROSS * 2 * G, i / DOWN * total]);
    for (const s of [-1, 1]) sheet.add(Array.from({ length: SIDE + 1 }, (_, i) => Array.from({ length: SIDE + 1 }, (_, j) => { const v = i / SIDE, u = j / SIDE, y = v * (H - 0.03), deep = y < H * 0.55 ? D - (D * 0.2) * y / (H * 0.55) : D * 0.8 - (D * 0.8 - TOP) * Math.min(1, (y - H * 0.55) / (H * 0.45 - 0.08)), hang = sag(u, v); free.push(hang); return [L + u * deep, y + 0.01, s * (G + P * 0.6 + hang * 0.06)] as V3; })), (i, j) => [j / SIDE * D, i / SIDE * H]);
    const g = sheet.build(); this.attribute = g.getAttribute('position') as BufferAttribute; this.attribute.setUsage(DynamicDrawUsage); this.at = this.attribute.array as Float32Array; this.rest = this.at.slice(); this.speed = new Float32Array(this.at.length); this.free = new Float32Array(free); this.mesh = new Mesh(g, material); this.mesh.renderOrder = 3; this.mesh.frustumCulled = false;
  }
  /** Something flies into the net; all in the goal's own directions. */
  strike(x: number, y: number, z: number, vx: number, vy: number, vz: number) { for (let k = 0; k < this.free.length; k++) { const i = k * 3, d = Math.hypot(this.at[i] - x, this.at[i + 1] - y, this.at[i + 2] - z), f = Math.exp(-d * d / 0.16) * this.free[k] * 0.9; this.speed[i] += vx * f; this.speed[i + 1] += vy * f; this.speed[i + 2] += vz * f; } this.awake = 2.4; }
  tick(dt: number) {
    if (this.awake <= 0) return; this.awake -= dt; const { at, rest, speed, free } = this, steps = Math.max(1, Math.ceil(dt / 0.012)), h = dt / steps, row = ACROSS + 1, main = row * (DOWN + 1);
    for (let n = 0; n < steps; n++) for (let k = 0; k < free.length; k++) { if (free[k] < 0.02) continue; const i = k * 3, inner = k < main ? row : SIDE + 1; for (let c = 0; c < 3; c++) { const here = at[i + c] - rest[i + c]; let pull = 0; for (const o of [k - 1, k + 1, k - inner, k + inner]) if (o >= 0 && o < free.length) pull += at[o * 3 + c] - rest[o * 3 + c] - here; speed[i + c] += (pull * 520 - here * 90 - speed[i + c] * 5.5) * h; at[i + c] = rest[i + c] + here + Math.max(-9, Math.min(9, speed[i + c])) * h; } }
    if (this.awake <= 0) { at.set(rest); speed.fill(0); } this.attribute.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
/** Two goals of one pitch; the group stands in its middle. */
export class Goals {
  readonly object = new Group(); private readonly nets: [Net, Net];
  constructor(frame: BufferGeometry, city: Material, net: Material) {
    this.nets = [new Net(net), new Net(net)]; for (const [k, n] of this.nets.entries()) { const side = new Group(), f = new Mesh(frame, city); f.castShadow = f.receiveShadow = true; side.add(f, n.mesh); if (k) side.rotation.y = Math.PI; this.object.add(side); }
  }
  /** Place and speed as seen from the middle of the pitch. */
  strike(x: number, y: number, z: number, vx: number, vy: number, vz: number) { if (x > 0) this.nets[0].strike(x, y, z, vx, vy, vz); else this.nets[1].strike(-x, y, -z, -vx, vy, -vz); }
  tick(dt: number) { for (const n of this.nets) n.tick(dt); }
}
