import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { load } from '../net/files';
import { lampState, trimMaterial, withLamps } from '../world/cars/material';
import type { V3 } from '../world/cars/shell';
import { lampLit } from '../world/night';

interface Entry { vertices: number; indices: number; at: number }
type Piece = 'paint' | 'trim' | 'glass';
export interface CarModel { name: string; axles: [number, number]; radius: number; track: number; driver: V3; lean: number; wing: V3 | null; charm: V3; /** Height of the line where the body is widest. */ line: number; pipes: V3[]; eye: V3; hood: V3 }
interface Header { cars: (CarModel & { levels: Record<Piece, Entry>[] })[]; wings: Entry[][]; charms: Entry[][]; wheels: Entry[][]; brakes: Entry[] }
export interface Pack { cars: (CarModel & { levels: Record<Piece, BufferGeometry>[] })[]; wings: BufferGeometry[][]; charms: BufferGeometry[][]; wheels: BufferGeometry[][]; brakes: BufferGeometry[] }

export function unpack(file: ArrayBuffer): Pack {
  const size = new DataView(file).getUint32(0, true), h: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))), base = 4 + size;
  const mesh = (m: Entry) => { const g = new BufferGeometry(); let at = base + m.at; g.setAttribute('position', new BufferAttribute(new Float32Array(file.slice(at, at += m.vertices * 12)), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(file.slice(at, at += m.vertices * 4)), 4, true)); g.setIndex(new BufferAttribute(new Uint16Array(file.slice(at, at += m.indices * 2)), 1)); g.setAttribute('look', new BufferAttribute(new Uint8Array(file.slice(at, at + m.vertices)), 1)); g.computeBoundingSphere(); return g; };
  return { cars: h.cars.map(c => ({ ...c, levels: c.levels.map(l => ({ paint: mesh(l.paint), trim: mesh(l.trim), glass: mesh(l.glass) })) })), wings: h.wings.map(w => w.map(mesh)), charms: h.charms.map(w => w.map(mesh)), wheels: h.wheels.map(w => w.map(mesh)), brakes: h.brakes.map(mesh) };
}
let pack: Promise<Pack> | null = null;
/** Racing cars are fetched only when somebody comes near them. */
export const loadRacers = () => pack ??= load('/assets/world/racers.bin').then(r => r.arrayBuffer()).then(unpack, e => { pack = null; throw e; });

/** Lacquers to choose from: what the buyer sees and the tone under the clear coat. */
export const LACQUER: readonly [name: string, color: string][] = [['Đỏ anh đào', '#e0414f'], ['Cam san hô', '#ff7f5e'], ['Kem', '#ffeccb'], ['Vàng nắng', '#ffc93f'], ['Xanh bạc hà', '#86dbb4'], ['Xanh pastel', '#7fbdf2'], ['Ngọc lam', '#43c0c4'], ['Tím oải hương', '#b49aee'], ['Trắng sữa', '#fbfaf5'], ['Xám mây', '#aeb9c6'], ['Than chì', '#3a3f4a'], ['Hồng kẹo', '#ff93bd']];
export const RIMS = ['Năm cánh tròn', 'Hoa cúc', 'Ngôi sao', 'Kẹo xoáy'], WINGS = ['Không', 'Cánh lướt', 'Cánh vừa', 'Cánh lớn'], DECALS = ['Không', 'Hai sọc', 'Chấm bi', 'Hai màu', 'Ô cờ', 'Trái tim'], CHARMS = ['Không', 'Tai mèo', 'Vịt vàng', 'Ngôi sao lò xo', 'Nơ', 'Chong chóng'];

/** Stickers, painted by place on the body so that they fit every car: 1 two stripes, 2 dots, 3 a pale lower half, 4 chequers, 5 hearts. The part behind the point is the height of the line they follow, in 4 metres. */
const STICKERS = `{ float kind = floor(vDecal + 0.001), line = fract(vDecal + 0.0005) * 4.0, ink = 0.0; if (kind > 0.5) { vec3 b = vBody; vec3 way = abs(vFace); float top = vFace.y > max(way.x, way.z) * 0.9 ? 1.0 : 0.0, px = fwidth(b.x) + fwidth(b.y) + fwidth(b.z) + 0.002;
      if (kind < 1.5) ink = (1.0 - smoothstep(0.075, 0.075 + px, abs(abs(b.x) - 0.15))) * step(line - 0.05, b.y);
      else if (kind < 2.5) { vec2 q = (top > 0.5 ? b.xz : way.z > way.x ? b.xy : b.zy) / 0.27; q.x += 0.5 * mod(floor(q.y), 2.0); ink = 1.0 - smoothstep(0.27, 0.27 + px * 4.0, length(fract(q) - 0.5)); }
      else if (kind < 3.5) ink = 1.0 - smoothstep(-px, px, b.y - line - 0.05 * sin(b.z * 2.2 + 0.6));
      else if (kind < 4.5) { vec2 q = vec2(b.z, b.y - line) / 0.085; ink = step(abs(q.y), 1.0) * mod(floor(q.x) + floor(q.y), 2.0) * (1.0 - top); }
      else { vec2 q = top > 0.5 ? vec2(b.x, 1.02 - b.z) / 0.17 : vec2(b.z - 0.12, b.y - line + 0.02) / 0.15; q.y += 0.18; float d = length(vec2(q.x, q.y * 1.1 - sqrt(abs(q.x) + 0.02) * 0.72)); ink = (1.0 - smoothstep(0.98, 1.04, d)) * (top > 0.5 || way.x > way.z ? 1.0 : 0.0); }
      float bright = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, bright > 0.72 ? vec3(0.86, 0.16, 0.2) : vec3(1.0, 0.95, 0.86), clamp(ink, 0.0, 1.0)); } }`;
/** Bends the body where it was hit, scratches the lacquer, cracks the glass and puts lamps out. hurt: front, back, left, right, 0 to 1. */
function crumple(s: WebGLProgramParametersWithUniforms, what: 'paint' | 'trim' | 'glass') {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 hurt; attribute float decal; varying vec4 vHurt; varying vec3 vBody; varying float vDecal; varying vec3 vFace;
    float dent(vec3 p) { return 0.5 + 0.25 * sin(p.x * 9.1 + p.y * 6.3) + 0.25 * sin(p.z * 7.7 - p.x * 4.1 + p.y * 11.0); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 p = position; float d = dent(p), nose = smoothstep(0.5, 1.8, p.z) * hurt.x, tail = smoothstep(0.5, 1.8, -p.z) * hurt.y, l = smoothstep(0.35, 0.95, p.x) * hurt.z, r = smoothstep(0.35, 0.95, -p.x) * hurt.w;
      transformed.z += -nose * nose * (0.08 + 0.32 * d) + tail * tail * (0.08 + 0.28 * d); transformed.x += -l * 0.17 * d + r * 0.17 * d; transformed.y += (nose * nose * smoothstep(0.45, 0.85, p.y) * (0.05 + 0.13 * d)) - (nose + tail) * 0.05 * d * (1.0 - smoothstep(0.2, 0.5, p.y));
      transformed.x += (nose - tail) * 0.05 * sin(p.z * 5.0 + p.y * 3.0); vHurt = hurt; vBody = p; vDecal = decal; vFace = normal.xyz; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vHurt; varying vec3 vBody; varying float vDecal; varying vec3 vFace;
    float speck(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float mist(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float harm() { return max(max(smoothstep(0.4, 1.7, vBody.z) * vHurt.x, smoothstep(0.4, 1.7, -vBody.z) * vHurt.y), max(smoothstep(0.3, 0.9, vBody.x) * vHurt.z, smoothstep(0.3, 0.9, -vBody.x) * vHurt.w)); }`);
  if (what === 'paint') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    ${STICKERS}
    float worn = harm(), line = mist(vec3(vBody.x * 26.0, vBody.y * 60.0, vBody.z * 5.0)), scar = smoothstep(0.93 - 0.24 * worn, 0.96 - 0.2 * worn, line) * step(0.03, worn); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.4), scar * 0.7);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + scar * 0.4;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - scar);');
  if (what === 'glass') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.5); diffuseColor.a = mix(diffuseColor.a, 0.82, edge);
    float bad = max(harm(), max(vHurt.x, vHurt.y) * 0.8); if (bad > 0.4) { vec2 q = vec2(vBody.x * 3.2, vBody.z * 2.4 + vBody.y * 3.0); float a = atan(q.y - 0.3, q.x - 0.4), r2 = length(q - vec2(0.4, 0.3)); float crack = smoothstep(0.06, 0.0, abs(sin(a * 7.0 + mist(vBody * 6.0) * 5.0)) * r2) + smoothstep(0.05, 0.0, abs(fract(r2 * 2.6 + mist(vBody * 9.0) * 0.6) - 0.5) - 0.44 + 0.4); crack = clamp(crack, 0.0, 1.0) * smoothstep(0.4, 0.8, bad); outgoingLight = mix(outgoingLight, vec3(0.85), crack * 0.75); diffuseColor.a = max(diffuseColor.a, crack * 0.9); }
    #include <opaque_fragment>`);
  if (what === 'trim') s.fragmentShader = s.fragmentShader.replace('if (lamp == 1) totalEmissiveRadiance += vec3(1.0, 0.95, 0.82) * mix(0.12, 4.0, night);', 'float whole = 1.0 - smoothstep(0.55, 0.75, vHurt.x); if (lamp == 1) totalEmissiveRadiance += vec3(0.86, 0.94, 1.0) * mix(0.9, 4.0, night) * whole;').replace('(0.35 * night + 1.5 * vState.x)', '(0.12 + 0.35 * night + 1.1 * vState.x) * (1.0 - smoothstep(0.55, 0.75, vHurt.y))');
}
export function racingMaterials() {
  const paint = new MeshPhysicalMaterial({ roughness: 0.46, metalness: 0, clearcoat: 0.75, clearcoatRoughness: 0.14, envMapIntensity: 1.15 }); paint.onBeforeCompile = s => { lampLit(s); crumple(s, 'paint'); };
  const trim = trimMaterial(), base = trim.onBeforeCompile; trim.envMapIntensity = 1.2; trim.onBeforeCompile = (s, r) => { base.call(trim, s, r); crumple(s, 'trim'); };
  const glass = new MeshStandardMaterial({ color: '#a9d9ec', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.5 }); glass.onBeforeCompile = s => { lampLit(s); crumple(s, 'glass'); }; paint.customProgramCacheKey = () => 'racer-paint'; trim.customProgramCacheKey = () => 'racer-trim'; glass.customProgramCacheKey = () => 'racer-glass'; return { paint, trim, glass };
}

/** How one racing car stands this moment. */
export interface Pose { model: number; color: Color; rim: number; wing: number; decal: number; charm: number; x: number; y: number; z: number; yaw: number; /** The body on its springs. */ pitch: number; roll: number; lift: number; /** Slope of the ground. */ slopeF: number; slopeR: number; steer: number; /** Radians every wheel has turned: front left, front right, back left, back right. */ turned: readonly number[]; /** How far every wheel hangs down or is pushed in. */ travel: readonly number[]; brake: number; reverse: number; hurt: readonly number[]; /** 0 near, 1 far. */ level: 0 | 1; /** A wing that moves lies flat at 0 and stands at 1. */ flap: number }

const MOST = 20, UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);
/** Draws any number of racing cars with a few calls: one for each kind of piece of each model. */
export class Racers {
  readonly object = new Group(); private readonly sets: { of: Pack['cars'][number]; levels: { paint: InstancedMesh; trim: InstancedMesh; glass: InstancedMesh; lamps: InstancedBufferAttribute; hurt: InstancedBufferAttribute; decal: InstancedBufferAttribute; n: number }[] }[]; private readonly shared: { mesh: InstancedMesh; hurt: InstancedBufferAttribute; lamps: InstancedBufferAttribute }[] = []; private readonly wings: number[][]; private readonly charms: number[][]; private readonly wheels: number[][]; private readonly brakes: number[];
  /** Where the body of every car drawn last is, by its place in the list. */ readonly bodies: Matrix4[] = [];
  constructor(readonly pack: Pack, private readonly materials = racingMaterials(), private readonly most = MOST) {
    const mesh = (g: BufferGeometry, m: Material, n: number, hurt: InstancedBufferAttribute, lamps: InstancedBufferAttribute, shadow: boolean) => { const own = new BufferGeometry(); for (const k of ['position', 'normal', 'look']) own.setAttribute(k, g.getAttribute(k)); own.setIndex(g.index); own.boundingSphere = g.boundingSphere; own.setAttribute('hurt', hurt); const i = withLamps(new InstancedMesh(own, m, n), lamps); i.frustumCulled = false; i.castShadow = shadow; i.receiveShadow = true; i.count = 0; i.visible = false; i.instanceMatrix.setUsage(DynamicDrawUsage); this.object.add(i); return i; };
    const one = (n: number) => { const a = new InstancedBufferAttribute(new Float32Array(n), 1); a.setUsage(DynamicDrawUsage); return a; }, four = (n: number) => { const a = new InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(DynamicDrawUsage); return a; };
    this.sets = pack.cars.map(of => ({ of, levels: of.levels.map(l => { const lamps = lampState(most), hurt = four(most), paint = mesh(l.paint, materials.paint, most, hurt, lamps, true), trim = mesh(l.trim, materials.trim, most, hurt, lamps, of.name === 'dune'), glass = mesh(l.glass, materials.glass, most, hurt, lamps, false), decal = one(most); paint.geometry.setAttribute('decal', decal); paint.setColorAt(0, new Color()); glass.renderOrder = 2; glass.receiveShadow = false; return { paint, trim, glass, lamps, hurt, decal, n: 0 }; }) }));
    const share = (g: BufferGeometry, n: number, shadow = false) => { const hurt = four(n), lamps = lampState(n); this.shared.push({ mesh: mesh(g, materials.trim, n, hurt, lamps, shadow), hurt, lamps }); return this.shared.length - 1; }; this.wings = pack.wings.map(w => w.map(g => share(g, most, true))); this.charms = pack.charms.map(w => w.map(g => share(g, most, true))); this.wheels = pack.wheels.map(w => w.map(g => share(g, most * 4, true))); this.brakes = pack.brakes.map(g => share(g, most * 4));
  }
  private readonly body = new Matrix4(); private readonly ground = new Matrix4(); private readonly w = new Matrix4(); private readonly q = new Quaternion(); private readonly t = new Quaternion(); private readonly e = new Euler(0, 0, 0, 'YXZ'); private readonly p = new Vector3(); private readonly s = new Vector3();
  draw(poses: readonly Pose[]) {
    for (const c of this.sets) for (const l of c.levels) l.n = 0; for (const m of this.shared) m.mesh.count = 0;
    poses.forEach((o, index) => {
      if (index >= this.most) return; const set = this.sets[o.model], c = set.of, l = set.levels[o.level], n = l.n++;
      this.ground.compose(this.p.set(o.x, o.y, o.z), this.q.setFromEuler(this.e.set(-o.slopeF, o.yaw, -o.slopeR)), ONE); this.body.compose(this.p.set(0, o.lift, 0), this.q.setFromEuler(this.e.set(o.pitch, 0, o.roll)), ONE).premultiply(this.ground); (this.bodies[index] ??= new Matrix4()).copy(this.body);
      l.paint.setMatrixAt(n, this.body); l.paint.setColorAt(n, o.color); l.trim.setMatrixAt(n, this.body); l.glass.setMatrixAt(n, this.body); l.lamps.setXYZW(n, o.brake, 0, 0, o.reverse); l.hurt.setXYZW(n, o.hurt[0], o.hurt[1], o.hurt[2], o.hurt[3]); l.decal.setX(n, o.decal ? o.decal + c.line / 4 : 0);
      if (o.wing && c.wing) { const g = this.shared[this.wings[o.wing - 1][o.level]], k = g.mesh.count++, bad = o.hurt[1]; this.w.compose(this.p.set(c.wing[0], c.wing[1] + 0.05 * o.flap, c.wing[2]), this.q.setFromEuler(this.e.set(-0.18 * o.flap - bad * 0.25, 0, bad > 0.5 ? (bad - 0.5) * 0.5 : 0)), ONE).premultiply(this.body); g.mesh.setMatrixAt(k, this.w); g.lamps.setXYZW(k, 0, 0, 0, 0); g.hurt.setXYZW(k, 0, 0, 0, 0); }
      if (o.charm) { const g = this.shared[this.charms[o.charm - 1][o.level]], k = g.mesh.count++; this.w.makeTranslation(c.charm[0], c.charm[1], c.charm[2]).premultiply(this.body); g.mesh.setMatrixAt(k, this.w); g.lamps.setXYZW(k, 0, 0, 0, 0); g.hurt.setXYZW(k, 0, 0, 0, 0); }
      // The wheels stay on the ground while the body moves on its springs.
      const wheel = this.shared[this.wheels[o.rim][o.level]], brake = this.shared[this.brakes[o.level]]; for (let i = 0; i < 4; i++) {
        const left = i % 2 === 0, x = (left ? 1 : -1) * c.track, z = c.axles[i < 2 ? 0 : 1], turn = i < 2 ? -o.steer : 0; this.q.setFromAxisAngle(UP, turn + (left ? 0 : Math.PI)); this.w.compose(this.p.set(x, c.radius + o.travel[i], z), this.q, this.s.set(c.radius, c.radius, c.radius)).premultiply(this.ground); const b = brake.mesh.count++; brake.mesh.setMatrixAt(b, this.w); brake.lamps.setXYZW(b, 0, 0, 0, 0); brake.hurt.setXYZW(b, 0, 0, 0, 0);
        this.w.compose(this.p.set(x, c.radius + o.travel[i], z), this.q.multiply(this.t.setFromAxisAngle(AXLE, (left ? 1 : -1) * o.turned[i])), this.s).premultiply(this.ground); const k = wheel.mesh.count++; wheel.mesh.setMatrixAt(k, this.w); wheel.lamps.setXYZW(k, 0, 0, 0, 0); wheel.hurt.setXYZW(k, 0, 0, 0, 0);
      }
    });
    for (const c of this.sets) for (const l of c.levels) { for (const m of [l.paint, l.trim, l.glass]) { m.count = l.n; m.visible = l.n > 0; if (l.n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } } if (l.n) l.lamps.needsUpdate = l.hurt.needsUpdate = l.decal.needsUpdate = true; }
    for (const { mesh } of this.shared) { mesh.visible = mesh.count > 0; if (mesh.count) mesh.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.object.removeFromParent(); for (const o of this.object.children) { (o as InstancedMesh).geometry.dispose(); (o as InstancedMesh).dispose(); } for (const m of Object.values(this.materials)) m.dispose(); }
}
const AXLE = new Vector3(1, 0, 0);
/** A car that stands still, for the showroom and for pictures. */
export const parkedPose = (model: number, color: string, rim: number, wing: number, x: number, y: number, z: number, yaw: number): Pose => ({ model, color: new Color(color), rim, wing, decal: 0, charm: 0, x, y, z, yaw, pitch: 0, roll: 0, lift: 0, slopeF: 0, slopeR: 0, steer: 0.18, turned: [0.3, 0.9, 1.4, 0.2], travel: [0, 0, 0, 0], brake: 0, reverse: 0, hurt: [0, 0, 0, 0], level: 0, flap: 0 });
