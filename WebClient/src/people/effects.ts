import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, type Object3D, Points, ShaderMaterial, Vector2, Vector3 } from 'three';

/** What floats around somebody who wears a special piece. The main piece of a set decides; wings alone are enough. */
export type Aura = 'snow' | 'blossom' | 'galaxy';
const BY: readonly (readonly [string, Aura])[] = [['le_noel_dam', 'snow'], ['le_noel_ao', 'snow'], ['le_noel_canh', 'snow'], ['le_tet_dai', 'blossom'], ['le_tet_ao', 'blossom'], ['le_tet_canh', 'blossom'], ['vip_sao_ao', 'galaxy'], ['vip_sao_canh', 'galaxy']];
export const auraOf = (items: readonly string[]): Aura | null => BY.find(([code]) => items.some(i => i.startsWith(code + '-')))?.[1] ?? null;
export const hasAura = (code: string) => BY.some(([c]) => code.startsWith(c + '-'));

const EACH = 26, MOST = 7, SHAPE: Record<Aura, number> = { snow: 0, blossom: 1, galaxy: 2 }, TINT: Record<Aura, string[]> = { snow: ['#ffffff', '#cfeeff', '#a9defc'], blossom: ['#ffb3c8', '#ff8fb0', '#ffe08a'], galaxy: ['#ffe58a', '#c9b3ff', '#ffffff'] };
/** Three small pictures side by side: a flake, a petal and a star. */
function sheet(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 192; c.height = 64; const g = c.getContext('2d')!; g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#fff';
  g.save(); g.translate(32, 32); g.lineWidth = 5; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -24); g.moveTo(0, -15); g.lineTo(7, -22); g.moveTo(0, -15); g.lineTo(-7, -22); g.stroke(); } g.restore();
  g.save(); g.translate(96, 34); for (let k = 0; k < 5; k++) { g.rotate(Math.PI * 2 / 5); g.beginPath(); g.ellipse(0, -14, 9.5, 14, 0, 0, 7); g.globalAlpha = 0.92; g.fill(); } g.globalAlpha = 1; g.restore();
  g.save(); g.translate(160, 32); g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 7 : 27, q = k * Math.PI / 4; g.lineTo(Math.sin(q) * r, -Math.cos(q) * r); } g.closePath(); g.shadowColor = '#fff'; g.shadowBlur = 10; g.fill(); g.restore(); return new CanvasTexture(c);
}
/** The particles of everybody close by, in one draw call. */
export class Auras {
  readonly object: Points<BufferGeometry, ShaderMaterial>; private readonly at = new Float32Array(EACH * MOST * 3); private readonly tint = new Float32Array(EACH * MOST * 3); private readonly look = new Float32Array(EACH * MOST * 3); private n = 0; private readonly time = { value: 0 }; private readonly c = new Color(); private readonly size = new Vector2();
  constructor() {
    const high = { value: 700 };
    const g = new BufferGeometry(); for (const [name, list] of [['position', this.at], ['tint', this.tint], ['look', this.look]] as const) g.setAttribute(name, new BufferAttribute(list, 3).setUsage(DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.object = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: sheet() }, time: this.time, high },
      vertexShader: 'attribute vec3 tint, look; uniform float high; varying vec3 vTint, vLook; void main() { vTint = tint; vLook = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(look.x * high / -p.z, 1.0, 90.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vTint, vLook; void main() { vec2 q = gl_PointCoord - 0.5; float s = sin(vLook.z), c = cos(vLook.z); q = mat2(c, -s, s, c) * q; if (max(abs(q.x), abs(q.y)) > 0.5) discard; float shape = floor(vLook.y), a = texture2D(map, vec2((q.x + 0.5 + shape) / 3.0, 0.5 - q.y)).a * fract(vLook.y); gl_FragColor = vec4(vTint, a); if (a < 0.01) discard; }' })); this.object.frustumCulled = false; this.object.renderOrder = 12;
    this.object.onBeforeRender = (r, _, camera) => { high.value = r.getDrawingBufferSize(this.size).y * camera.projectionMatrix.elements[5] / 2; this.object.material.uniformsNeedUpdate = true; };
  }
  begin() { this.n = 0; }
  /** around: the feet of somebody who is so tall and wears this. */
  add(kind: Aura, around: Object3D | Vector3, tall: number, now: number, seed: number) {
    if (this.n >= MOST) return; const base = this.n++ * EACH, p = around instanceof Vector3 ? around : around.position;
    for (let k = 0; k < EACH; k++) {
      const i = (base + k) * 3, r = Math.abs(Math.sin((k + 1) * 91.7 + seed) * 437.5) % 1, r2 = Math.abs(Math.sin((k + 1) * 47.3 + seed * 3) * 913.1) % 1, t = (now * (0.16 + 0.14 * r2) + r) % 1, fade = Math.sin(Math.PI * t); let x: number, y: number, z: number, size: number, turn = now * (r2 - 0.5) * 3 + r * 6;
      if (kind === 'galaxy') { const q = now * (0.7 + 0.5 * r2) + k * 2.4, wide = 0.42 + 0.22 * r; x = Math.cos(q) * wide; z = Math.sin(q) * wide; y = tall * (0.12 + 0.95 * ((r + 0.12 * Math.sin(now * 0.9 + k)) % 1)); size = 0.085 + 0.07 * r2 * (0.6 + 0.4 * Math.sin(now * 5 + k * 1.7)); turn = 0; }
      else { const q = k * 2.4 + now * 0.5 * (r2 - 0.3), wide = 0.28 + 0.45 * r2; x = Math.cos(q) * wide + 0.08 * Math.sin(now * 1.7 + k); z = Math.sin(q) * wide + 0.08 * Math.cos(now * 1.3 + k); y = tall * (1.25 - 1.2 * t); size = kind === 'snow' ? 0.06 + 0.04 * r : 0.075 + 0.045 * r; }
      this.at[i] = p.x + x; this.at[i + 1] = p.y + y; this.at[i + 2] = p.z + z; this.c.set(TINT[kind][k % 3]); this.tint[i] = this.c.r; this.tint[i + 1] = this.c.g; this.tint[i + 2] = this.c.b; this.look[i] = size; this.look[i + 1] = SHAPE[kind] + 0.98 * (kind === 'galaxy' ? 0.72 + 0.28 * Math.sin(now * 4 + k) : Math.min(1, fade * 1.6)); this.look[i + 2] = turn;
    }
  }
  end() { const g = this.object.geometry; g.setDrawRange(0, this.n * EACH); this.object.visible = this.n > 0; if (this.n) for (const a of ['position', 'tint', 'look']) g.attributes[a].needsUpdate = true; }
}
