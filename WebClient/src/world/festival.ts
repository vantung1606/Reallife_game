import { AdditiveBlending, CanvasTexture, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { Builder, type V3 } from './builder';
import { SURFACE } from './material';
import { nightLight } from './night';
import type { Rgb } from './types';

export interface FestivalPlace { x: number; z: number; yaw: number; /** Where visitors should go. */ gx: number; gz: number; address: string }
export interface FestivalInfo { kind: 'music' | 'market' | 'cleanup'; title: string; about: string; /** Real seconds until it ends, or begins. */ seconds: number; place: FestivalPlace | null }
export interface FestivalState { now: FestivalInfo | null; /** It rains. */ paused: boolean; litter: [id: number, x: number, z: number][]; next: FestivalInfo[] }

/** As FestivalGround on the server. */
const RADIUS = 2.3, REACH = 1.5, DECK = 0.3;
/** Nobody walks through the stage. The same rule as FestivalGround.PushOut on the server. */
export function aroundStage(x: number, z: number, stage: { x: number; z: number } | null): [number, number] {
  if (!stage) return [x, z]; const dx = x - stage.x, dz = z - stage.z, d = Math.sqrt(dx * dx + dz * dz); return d >= RADIUS || d < 1e-6 ? [x, z] : [stage.x + dx / d * RADIUS, stage.z + dz / d * RADIUS];
}

const WOOD: Rgb = [0.78, 0.62, 0.46], DARK: Rgb = [0.12, 0.13, 0.15], STEEL: Rgb = [0.62, 0.64, 0.66], POLES = [[-1.62, 1.5], [1.62, 1.5], [1.62, -1.5], [-1.62, -1.5]] as const, TOP = 3.2;
/** A round wooden deck with four poles, two loudspeakers and a microphone; it faces +z. */
function stageShape(): Builder {
  const b = new Builder(), ring: V3[] = Array.from({ length: 28 }, (_, k) => { const a = -k / 28 * Math.PI * 2; return [Math.sin(a) * 2.2, DECK, -Math.cos(a) * 2.2]; });
  // Planks: strips of slightly different wood across the circle.
  for (let k = 0; k < 15; k++) { const x0 = -2.2 + k * 0.2933, x1 = x0 + 0.286, half = (x: number) => Math.sqrt(Math.max(0, 2.2 ** 2 - x * x)), t = 0.88 + (k * 37 % 11) / 45, c: Rgb = [WOOD[0] * t, WOOD[1] * t, WOOD[2] * t]; b.face([[x0, DECK, half(x0)], [x1, DECK, half(x1)], [x1, DECK, -half(x1)], [x0, DECK, -half(x0)]], SURFACE.wood, c); }
  for (let k = 0; k < 28; k++) { const p = ring[k], q = ring[(k + 1) % 28]; b.face([[q[0], 0, q[2]], [p[0], 0, p[2]], p, q], SURFACE.painted, DARK); }
  for (const [x, z] of POLES) { b.column(x, z, DECK, TOP, 0.035, SURFACE.metal, STEEL, 10); b.box(x - 0.14, x + 0.14, DECK, DECK + 0.03, z - 0.14, z + 0.14, SURFACE.metal, DARK, 'ftlrk'); }
  for (const s of [-1, 1]) { const x = s * 1.78; b.box(x - 0.24, x + 0.24, DECK, DECK + 1.02, 0.35, 0.8, SURFACE.painted, DARK, 'ftlrk'); for (const [y, r] of [[0.32, 0.17], [0.7, 0.13], [0.92, 0.05]] as const) b.tube([[x, DECK + y, 0.79], [x, DECK + y, 0.815], [x, DECK + y, 0.8]], [r, r, r * 0.55], 18, SURFACE.metal, [0.3, 0.31, 0.33], true); }
  b.column(0, 1.32, DECK, DECK + 0.03, 0.15, SURFACE.metal, DARK, 18); b.column(0, 1.32, DECK, DECK + 1.42, 0.012, SURFACE.metal, STEEL, 8); b.tube([[0, DECK + 1.42, 1.32], [0, DECK + 1.47, 1.24], [0, DECK + 1.5, 1.18]], [0.016, 0.018, 0.03], 10, SURFACE.metal, DARK, true);
  return b;
}
/** Bulbs on wires that hang between the poles. */
function bulbs(): Vector3[] { const out: Vector3[] = []; for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]]) { const [ax, az] = POLES[i], [bx, bz] = POLES[j]; for (let k = 1; k < 9; k++) { const t = k / 9; out.push(new Vector3(ax + (bx - ax) * t, TOP - 0.05 - Math.sin(t * Math.PI) * 0.42, az + (bz - az) * t)); } } return out; }

const LITTER: ((b: Builder) => void)[] = [
  b => b.tube([[-0.13, 0.036, 0], [-0.12, 0.036, 0], [0.04, 0.036, 0], [0.08, 0.036, 0], [0.12, 0.036, 0]], [0.028, 0.036, 0.036, 0.016, 0.014], 12, SURFACE.plain, [0.45, 0.68, 0.72], true),
  b => { const p = (k: number): V3 => { const a = k * 2.4, y = 1 - (k + 0.5) / 7, r = Math.sqrt(1 - y * y), s = 0.075 * (0.78 + (k * 53 % 17) / 40); return [Math.cos(a) * r * s, 0.07 + y * s, Math.sin(a) * r * s]; }; for (let i = 0; i < 14; i++) for (const [q, w] of [[i + 3, i + 5], [i + 5, i + 8]]) if (Math.max(q, w) < 14) { b.face([p(i), p(q), p(w)], SURFACE.plain, [0.93, 0.91, 0.84]); b.face([p(w), p(q), p(i)], SURFACE.plain, [0.86, 0.84, 0.77]); } },
  b => { b.tube([[-0.06, 0.045, 0], [0.05, 0.036, 0]], [0.045, 0.034], 16, SURFACE.plain, [0.82, 0.3, 0.2], true); b.tube([[0.05, 0.036, 0], [0.056, 0.036, 0]], [0.037, 0.037], 16, SURFACE.plain, [0.95, 0.94, 0.9], true); }
];

/** What a festival puts into the city: the stage with its lights, or the litter that is still lying about. */
export class FestivalView {
  readonly object = new Group(); private readonly deck = new Group(); private readonly pieces: InstancedMesh[]; private readonly lights: InstancedMesh; private readonly glow: Mesh; private readonly marker: Mesh; private litter: FestivalState['litter'] = [];
  /** Set while the stage stands. */
  stage: { x: number; z: number } | null = null;
  constructor(surface: Material, private readonly ground: (x: number, z: number) => number) {
    const stage = new Mesh(stageShape().build(), surface); stage.castShadow = stage.receiveShadow = true;
    const at = bulbs(), m = new Matrix4(); this.lights = new InstancedMesh(new SphereGeometry(0.035, 8, 6), new MeshBasicMaterial({ color: '#ffd9a0' }), at.length); at.forEach((p, i) => this.lights.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128; const g = canvas.getContext('2d')!, shade = g.createRadialGradient(64, 64, 4, 64, 64, 64); shade.addColorStop(0, '#ffffff'); shade.addColorStop(0.45, '#8a8a8a'); shade.addColorStop(1, '#000000'); g.fillStyle = shade; g.fillRect(0, 0, 128, 128);
    this.glow = new Mesh(new PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: '#ff9d42', transparent: true, blending: AdditiveBlending, depthWrite: false })); this.glow.position.y = 0.04; this.glow.renderOrder = 2;
    this.deck.add(stage, this.lights, this.glow); this.deck.visible = false;
    this.pieces = LITTER.map(draw => { const b = new Builder(); draw(b); const i = new InstancedMesh(b.build(), surface, 12); i.count = 0; i.frustumCulled = false; i.receiveShadow = true; return i; });
    this.marker = new Mesh(new TorusGeometry(0.11, 0.032, 10, 24), new MeshBasicMaterial({ color: '#ffb238', fog: false })); this.marker.visible = false; this.object.add(this.deck, ...this.pieces, this.marker);
  }
  show(state: FestivalState) {
    const now = state.now, p = now?.kind === 'music' ? now.place : null; this.stage = p && { x: p.x, z: p.z }; this.deck.visible = !!p; nightLight.stageLight.value.set(p?.x ?? 0, p ? this.ground(p.x, p.z) + TOP + 0.4 : 0, p?.z ?? 0, p ? 3.4 : 0); if (p) { this.deck.position.set(p.x, this.ground(p.x, p.z), p.z); this.deck.rotation.y = p.yaw; }
    this.litter = state.paused ? [] : state.litter; this.scatter();
  }
  /** Somebody picked one up. */
  clean(id: number) { this.litter = this.litter.filter(l => l[0] !== id); this.scatter(); }
  private scatter() {
    const m = new Matrix4(), count = [0, 0, 0]; for (const [id, x, z] of this.litter) { const k = id % 3; m.makeRotationY(id * 2.1).scale(LARGER).setPosition(x, this.ground(x, z) + 0.005, z); this.pieces[k].setMatrixAt(count[k]++, m); }
    this.pieces.forEach((p, k) => { p.count = count[k]; p.instanceMatrix.needsUpdate = true; });
  }
  /** Extra height of somebody on the stage. */
  rise(x: number, z: number) { const s = this.stage; return s && Math.hypot(x - s.x, z - s.z) < 2.1 ? DECK : 0; }
  /** Litter close enough to pick up. */
  reach(x: number, z: number) { return this.litter.some(l => Math.hypot(l[1] - x, l[2] - z) < REACH); }
  get left() { return this.litter.length; }
  update(now: number, x: number, z: number) {
    if (this.deck.visible) { const night = nightLight.night.value; (this.lights.material as MeshBasicMaterial).color.copy(OFF).lerp(ON, 0.25 + 0.75 * night); (this.glow.material as MeshBasicMaterial).opacity = night * 0.16; this.glow.visible = night > 0.02; }
    const near = this.litter.map(l => ({ l, d: Math.hypot(l[1] - x, l[2] - z) })).sort((a, b) => a.d - b.d)[0]; this.marker.visible = !!near && near.d < 30; if (near && this.marker.visible) { this.marker.position.set(near.l[1], this.ground(near.l[1], near.l[2]) + 0.6 + Math.sin(now * 2.4) * 0.05, near.l[2]); this.marker.rotation.y = now * 1.2; }
  }
}
/** A little larger than life, or nobody would see it from behind the character. */
const LARGER = new Vector3(1.6, 1.6, 1.6);
const OFF = new Color('#d8cdb8'), ON = new Color('#ffcf87').multiplyScalar(1.6);
