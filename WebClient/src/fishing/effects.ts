import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type PerspectiveCamera, Quaternion, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';

const NIGHT = new Color('#7f97c9'), WHITE = new Color('#ffffff');
/** The colour of white things that have no light of their own, by the hour. */
const pale = (night: number, out: Color) => out.copy(WHITE).lerp(NIGHT, night * 0.75);

interface Ring { x: number; y: number; z: number; at: number; long: number; size: number; power: number }
/** Rings that run over the water and fade. */
export class Ripples {
  readonly mesh: InstancedMesh<BufferGeometry, MeshBasicMaterial>; private readonly age: InstancedBufferAttribute; private rings: Ring[] = []; private readonly matrix = new Matrix4();
  constructor(private readonly most = 56) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.age = new InstancedBufferAttribute(new Float32Array(most * 2), 2); g.setAttribute('ring', this.age);
    const m = new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 ring; varying vec2 vRing; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRing = ring; vAt = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRing; varying vec2 vAt; float hoop(float r, float at, float wide) { return smoothstep(at - wide, at, r) * (1.0 - smoothstep(at, at + wide, r)); }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ float r = length(vAt), soft = 0.05 + 0.07 * vRing.x; diffuseColor.a *= (hoop(r, 0.86, soft) + 0.6 * hoop(r, 0.55, soft) * step(0.12, vRing.x)) * (1.0 - vRing.x) * vRing.y; if (diffuseColor.a < 0.01) discard; }');
    };
    this.mesh = new InstancedMesh(g, m, most); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  add(now: number, x: number, y: number, z: number, size = 0.8, long = 1.5, power = 0.8, after = 0) { if (this.rings.length >= this.most) this.rings.shift(); this.rings.push({ x, y, z, at: now + after, long, size, power }); }
  update(now: number, night: number) {
    this.rings = this.rings.filter(r => now < r.at + r.long); let n = 0;
    for (const r of this.rings) { const t = (now - r.at) / r.long; if (t < 0) continue; const s = r.size * (0.18 + 0.82 * Math.sqrt(t)); this.matrix.makeScale(s, 1, s).setPosition(r.x, r.y + 0.014 + n * 0.0002, r.z); this.mesh.setMatrixAt(n, this.matrix); this.age.setXY(n++, t, r.power); }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.age.needsUpdate = true; pale(night, this.mesh.material.color); }
  }
}

interface Drop { p: Vector3; v: Vector3; r: number; level: number }
/** Drops that fly up from the water and fall back. */
export class Drops {
  readonly mesh: InstancedMesh<BufferGeometry, MeshBasicMaterial>; private drops: Drop[] = []; private readonly matrix = new Matrix4(); private readonly turn = new Quaternion(); private readonly size = new Vector3();
  constructor(private readonly most = 90) { this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.88 }), most); this.mesh.count = 0; this.mesh.frustumCulled = false; }
  splash(x: number, y: number, z: number, count: number, force: number) { for (let k = 0; k < count && this.drops.length < this.most; k++) { const a = Math.random() * 6.283, out = (0.25 + Math.random() * 0.75) * force * 0.5; this.drops.push({ p: new Vector3(x + Math.sin(a) * 0.06, y + 0.02, z + Math.cos(a) * 0.06), v: new Vector3(Math.sin(a) * out, force * (0.7 + Math.random() * 0.9), Math.cos(a) * out), r: 0.014 + Math.random() * 0.022, level: y }); } }
  /** A little water that leaves a spout forwards, towards sin, cos. level: where it falls on the ground. */
  pour(x: number, y: number, z: number, sin: number, cos: number, level: number) { for (let k = 0; k < 2 && this.drops.length < this.most; k++) { const side = (Math.random() - 0.5) * 0.5, out = 0.5 + Math.random() * 0.4; this.drops.push({ p: new Vector3(x + cos * side * 0.1, y, z - sin * side * 0.1), v: new Vector3(sin * out + cos * side, 0.1 + Math.random() * 0.25, cos * out - sin * side), r: 0.011 + Math.random() * 0.012, level }); } }
  update(dt: number, night: number) {
    let n = 0; this.drops = this.drops.filter(d => { d.v.y -= 9.2 * dt; d.p.addScaledVector(d.v, dt); return d.p.y > d.level; });
    for (const d of this.drops) { const long = 1 + Math.min(0.9, Math.abs(d.v.y) * 0.22); this.matrix.compose(d.p, this.turn, this.size.set(d.r, d.r * long, d.r)); this.mesh.setMatrixAt(n++, this.matrix); }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; pale(night, this.mesh.material.color).lerp(new Color('#bfe9f2'), 0.35); }
  }
}

const POINTS = 18;
/** A line from the tip of a rod to the float: a narrow band that always faces the camera, and never gets thinner than the eye can see. */
export class Thread {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>; private readonly at = new Float32Array(POINTS * 6); private readonly points = Array.from({ length: POINTS }, () => new Vector3()); private readonly side = new Vector3(); private readonly way = new Vector3(); private readonly eye = new Vector3();
  constructor() { const g = new BufferGeometry(), index: number[] = []; for (let i = 0; i + 1 < POINTS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new BufferAttribute(this.at, 3)); g.setIndex(index); this.mesh = new Mesh(g, new MeshBasicMaterial({ transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; }
  /** sag: how far its middle hangs down; level: the water it lies on. */
  lay(a: Vector3, b: Vector3, sag: number, level: number, camera: PerspectiveCamera, night: number) {
    const p = this.points, pixel = Math.tan(camera.fov * Math.PI / 360) * 2 / innerHeight; for (let i = 0; i < POINTS; i++) { const t = i / (POINTS - 1); p[i].lerpVectors(a, b, t); p[i].y -= sag * 4 * t * (1 - t) * (0.75 + 0.5 * t); if (i < POINTS - 1) p[i].y = Math.max(p[i].y, level + 0.008); }
    for (let i = 0; i < POINTS; i++) { this.way.subVectors(p[Math.min(POINTS - 1, i + 1)], p[Math.max(0, i - 1)]); this.eye.subVectors(camera.position, p[i]); const far = this.eye.length(), half = Math.max(0.0028, far * pixel * 0.62); this.side.crossVectors(this.way, this.eye).normalize().multiplyScalar(half); this.at.set([p[i].x - this.side.x, p[i].y - this.side.y, p[i].z - this.side.z, p[i].x + this.side.x, p[i].y + this.side.y, p[i].z + this.side.z], i * 6); }
    this.mesh.geometry.attributes.position.needsUpdate = true; pale(night, this.mesh.material.color);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

function drawn(paint: (o: CanvasRenderingContext2D) => void): CanvasTexture { const c = document.createElement('canvas'); c.width = c.height = 128; paint(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; }
let call: CanvasTexture | null = null, light: CanvasTexture | null = null;
/** The sign over a float that a fish has taken. */
export function callSign(): Sprite {
  call ??= drawn(o => { o.lineJoin = o.lineCap = 'round'; const mark = () => { o.beginPath(); o.moveTo(54, 18); o.lineTo(74, 18); o.lineTo(69, 74); o.lineTo(59, 74); o.closePath(); o.moveTo(74, 99); o.arc(64, 99, 10, 0, 7); }; mark(); o.lineWidth = 26; o.strokeStyle = '#fff8e9'; o.stroke(); mark(); o.lineWidth = 6; o.strokeStyle = o.fillStyle = '#f0503f'; o.fill(); o.stroke(); });
  const s = new Sprite(new SpriteMaterial({ map: call, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.renderOrder = 9; return s;
}
/** Light with rays behind a catch. */
export function halo(color: string): Sprite {
  light ??= drawn(o => { const g = o.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); o.fillStyle = g; o.fillRect(0, 0, 128, 128); o.translate(64, 64); for (let k = 0; k < 10; k++) { o.rotate(Math.PI / 5); const r = o.createLinearGradient(0, 0, 0, -62); r.addColorStop(0.1, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); o.fillStyle = r; o.beginPath(); o.moveTo(-2.5, 0); o.lineTo(-7, -62); o.lineTo(7, -62); o.lineTo(2.5, 0); o.fill(); } });
  return new Sprite(new SpriteMaterial({ map: light, color, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }));
}
