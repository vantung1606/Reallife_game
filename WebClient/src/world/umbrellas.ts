import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { underLamps } from './night';

const MOST = 48, RIBS = 8, RINGS = 4, WIDE = 0.52, TALL = 0.19, STICK = 0.74, COLORS = ['#1c2733', '#27303a', '#7d2430', '#1f4f5c', '#2f4a35', '#c9b27a', '#3a3350', '#8a4b2a'].map(c => new Color(c));
/** Canopy with sagging edges between eight ribs, stick and handle; the origin is the hand. Vertex colour 1 takes the colour of the owner. */
function shape(): BufferGeometry {
  const p: number[] = [], c: number[] = [], index: number[] = [];
  for (let r = 0; r <= RINGS; r++) for (let k = 0; k <= RIBS * 2; k++) { const a = k / (RIBS * 2) * Math.PI * 2, t = r / RINGS, valley = k % 2 ? 1 : 0, w = WIDE * Math.sin(t * Math.PI / 2 * 0.98) * (1 - 0.07 * valley * t); p.push(Math.cos(a) * w, STICK + TALL * Math.cos(t * Math.PI / 2) + 0.025 * valley * t * t, Math.sin(a) * w); const v = valley ? 0.86 : 1; c.push(v, v, v); }
  const row = RIBS * 2 + 1; for (let r = 0; r < RINGS; r++) for (let k = 0; k < RIBS * 2; k++) { const i = r * row + k; index.push(i, i + 1, i + row, i + 1, i + row + 1, i + row); }
  const tube = (y0: number, y1: number, w: number, dark: number) => { const from = p.length / 3; for (const y of [y0, y1]) for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI * 2; p.push(Math.cos(a) * w, y, Math.sin(a) * w); c.push(dark, dark, dark); } for (let k = 0; k < 6; k++) { const i = from + k; index.push(i, i + 7, i + 1, i + 1, i + 7, i + 8); } };
  tube(-0.06, STICK + TALL + 0.05, 0.007, 0.5); tube(-0.11, 0.06, 0.016, 0.25);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** The umbrellas of everybody who walks in the rain: one draw call. Filled anew for each frame. */
export class Umbrellas {
  readonly object = new InstancedMesh(shape(), underLamps(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: DoubleSide })), MOST); private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly up = new Vector3(0, 1, 0); private readonly lean = new Vector3(); private readonly one = new Vector3(1, 1, 1); private n = 0;
  constructor() { this.object.count = 0; this.object.frustumCulled = false; this.object.castShadow = true; for (let i = 0; i < MOST; i++) this.object.setColorAt(i, COLORS[0]); }
  begin() { this.n = 0; }
  /** Tilts a little forwards while walking, against the rain. */
  add(hand: Vector3, yaw: number, color: number, moving: boolean) { if (this.n >= MOST) return; const k = moving ? 0.16 : 0.05; this.lean.set(Math.sin(yaw) * k, 1, Math.cos(yaw) * k).normalize(); this.q.setFromUnitVectors(this.up, this.lean); this.object.setMatrixAt(this.n, this.m.compose(hand, this.q, this.one)); this.object.setColorAt(this.n, COLORS[color % COLORS.length]); this.n++; }
  end() { this.object.count = this.n; this.object.visible = this.n > 0; if (this.n) { this.object.instanceMatrix.needsUpdate = true; this.object.instanceColor!.needsUpdate = true; } }
}
