import { type BatchedMesh, type BufferGeometry, type DirectionalLight, type InstancedMesh, type Light, type Mesh, type Object3D, type PerspectiveCamera, type Scene, UnsignedIntType, DepthFormat, DepthTexture, MeshDepthMaterial, type WebGLRenderer, WebGLRenderTarget } from 'three';

/** Pictures in a row in which a thing must not have changed before it counts as standing still, and pictures between two takes that only add things. */
const STILL = 10, GATHER = 45;
type Caster = Mesh & Partial<InstancedMesh> & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
interface Known { /** What it looked like last. */ mark: number; matrix: Float32Array; calm: number; /** The picture in which it was seen last. */ seen: number; kept: boolean; mesh: Caster }
interface Batch { _instanceInfo?: { visible: boolean; active: boolean; geometryIndex: number }[]; _matricesTexture?: { version: number } | null }

/** Anything about a mesh, besides its place, that changes its shadow, as one number. */
function markOf(m: Caster): number {
  const g = m.geometry, mix = (h: number, v: number) => Math.imul(h ^ v, 16777619); let h = mix(mix(mix(2166136261, g.id), g.drawRange.count === Infinity ? -1 : g.drawRange.count), g.drawRange.start); for (const k of [g.attributes.position as { version?: number } | undefined, g.index]) h = mix(h, k?.version ?? 0);
  const one = Array.isArray(m.material) ? m.material[0] : m.material; h = mix(mix(h, one.id), one.side + (one.visible ? 8 : 0)); if (m.isInstancedMesh) h = mix(mix(h, m.count!), m.instanceMatrix!.version);
  if (m.isBatchedMesh) { const b = m as unknown as BatchedMesh & Batch; h = mix(h, b._matricesTexture?.version ?? 0); for (const i of b._instanceInfo ?? []) h = mix(h, i.active && i.visible ? i.geometryIndex + 1 : 0); } return h;
}

/**
 * Shadows of things that stand still are drawn once and kept; only what moves is drawn anew in every picture, on top of a copy of them. The shadow map is
 * the same, dot for dot, as if everything had been drawn. What stands still is found by watching, so nothing has to be told to anybody: a house that is
 * built, a tree that is taken away or a sun that wanders on has the kept part drawn again.
 */
export class KeptShadows {
  private readonly known = new WeakMap<Mesh, Known>(); private kept: Known[] = []; private frame = 0; private taken = -1e9; private store: WebGLRenderTarget | null = null; private readonly light = new Float64Array(20); private clean = false; private casters: Known[] = [];
  /** One for every way of placing things: a shared one would be looked up anew each time the way changes. */ private readonly depth = { batched: new MeshDepthMaterial(), instanced: new MeshDepthMaterial(), colored: new MeshDepthMaterial(), skinned: new MeshDepthMaterial(), plain: new MeshDepthMaterial() };
  /** For measuring. */ takes = 0;
  on = true;
  constructor(private readonly renderer: WebGLRenderer, private readonly sun: DirectionalLight) {
    const map = renderer.shadowMap, all = map.render as (l: Light[], s: Scene, c: PerspectiveCamera) => void;
    map.render = (lights: Light[], scene: Scene, camera: PerspectiveCamera) => { if (!map.enabled || (!map.autoUpdate && !map.needsUpdate)) return; if (!this.on || lights.length !== 1 || lights[0] !== this.sun) { if (lights.includes(this.sun)) this.clean = false; return all.call(map, lights, scene, camera); }
      // needsUpdate is what a player with a slow machine has: shadows in every other picture. It is used up by each pass.
      this.draw((...a) => { map.needsUpdate = true; all.call(map, ...a); map.needsUpdate = false; }, lights, scene, camera); };
  }
  private look(o: Object3D, camera: PerspectiveCamera) { if (!o.visible) return; const m = o as Caster; if (m.isMesh && m.castShadow && m.layers.test(camera.layers)) this.watch(m); const c = o.children; for (let i = 0; i < c.length; i++) this.look(c[i], camera); }
  private watch(m: Caster) {
    let k = this.known.get(m); const e = m.matrixWorld.elements; if (!k) { k = { mark: NaN, matrix: new Float32Array(16), calm: 0, seen: 0, kept: false, mesh: m }; this.known.set(m, k); const w = Array.isArray(m.material) ? null : m.material as { alphaTest: number; alphaToCoverage: boolean }; if (!m.customDepthMaterial && w && !w.alphaTest && !w.alphaToCoverage) m.customDepthMaterial = this.depth[m.isBatchedMesh ? 'batched' : m.isInstancedMesh ? m.instanceColor ? 'colored' : 'instanced' : m.isSkinnedMesh ? 'skinned' : 'plain']; } let same = !m.isSkinnedMesh && k.seen === this.frame - 1; const mark = m.isSkinnedMesh ? 0 : markOf(m); if (mark !== k.mark) { same = false; k.mark = mark; } const at = k.matrix; for (let i = 0; i < 16; i++) { const v = Math.fround(e[i]); if (at[i] !== v) { at[i] = v; same = false; } }
    k.calm = same ? k.calm + 1 : 0; k.seen = this.frame; this.casters.push(k);
  }
  /** Whether the sun shines from elsewhere, on another place or into another map. */
  private moved(): boolean { const s = this.sun.shadow, a = this.sun.matrixWorld.elements, t = this.sun.target.matrixWorld.elements, c = s.camera; let not = false; [a[12], a[13], a[14], t[12], t[13], t[14], c.left, c.right, c.top, c.near, c.far, s.mapSize.x, s.mapSize.y].forEach((v, i) => { if (this.light[i] !== v) { this.light[i] = v; not = true; } }); return not; }
  private draw(all: (l: Light[], s: Scene, c: PerspectiveCamera) => void, lights: Light[], scene: Scene, camera: PerspectiveCamera) {
    this.frame++; this.casters = []; this.look(scene, camera); const list = this.casters; let anew = this.moved() || !this.store || !this.sun.shadow.map, more = false;
    for (const k of this.kept) if (k.seen !== this.frame || !k.calm) { anew = true; break; }
    if (!anew) for (const k of list) if (!k.kept && k.calm >= STILL) { more = true; break; } if (more && this.frame - this.taken >= GATHER) anew = true;
    const only = (which: (k: Known) => boolean, f: () => void) => { const off: Caster[] = []; for (const k of list) if (!which(k)) { k.mesh.castShadow = false; off.push(k.mesh); } try { f(); } finally { for (const m of off) m.castShadow = true; } };
    if (anew) {
      // The sun moves on every second or so; what is about to stand still may as well join then.
      for (const k of this.kept) k.kept = false; this.kept = list.filter(k => k.calm >= STILL); for (const k of this.kept) k.kept = true; this.taken = this.frame; this.takes++; only(k => k.kept, () => all(lights, scene, camera)); this.copy(true); this.clean = true;
    }
    const moving = list.some(k => !k.kept); if (!moving && this.clean) return;
    // The original clears the map first; instead of clearing it, the kept shadows are put there.
    // Somebody seen from close by has eyelashes and seams, of which nothing shows in a shadow: a mesh may name a simpler shape for it (userData.shade).
    const { renderer } = this, clear = renderer.clear, fresh = this.clean, swapped: [Caster, BufferGeometry][] = []; for (const k of list) { const g = !k.kept && k.mesh.isSkinnedMesh ? (k.mesh.userData.shade as (() => BufferGeometry | null) | undefined)?.() : null; if (g && g !== k.mesh.geometry) { swapped.push([k.mesh, k.mesh.geometry]); k.mesh.geometry = g; } } renderer.clear = () => { if (!fresh) this.copy(false); }; try { only(k => !k.kept, () => all(lights, scene, camera)); } finally { renderer.clear = clear; for (const [m, g] of swapped) m.geometry = g; } this.clean = !moving;
  }
  /** Copies the depths from the map to the store, or back into the map, which is bound for drawing then. */
  private copy(keep: boolean) {
    const r = this.renderer, map = this.sun.shadow.map!, { width, height } = map, gl = r.getContext() as WebGL2RenderingContext; if (this.store && this.store.width !== width) { this.store.depthTexture?.dispose(); this.store.dispose(); this.store = null; }
    if (!this.store) { const d = new DepthTexture(width, height, UnsignedIntType); d.format = DepthFormat; this.store = new WebGLRenderTarget(width, height, { depthTexture: d }); const was = r.getRenderTarget(); r.initRenderTarget(this.store); r.setRenderTarget(was); }
    const buffer = (t: WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer, from = keep ? map as WebGLRenderTarget : this.store, to = keep ? this.store : map as WebGLRenderTarget; r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(from)); r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(to)); r.state.setScissorTest(false); r.state.buffers.depth.setMask(true);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); if (keep) { r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); r.setRenderTarget(r.getRenderTarget()); }
  }
}
