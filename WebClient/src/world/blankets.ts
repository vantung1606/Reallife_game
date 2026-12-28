import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { underLamps } from './night';

const MOST = 24, ACROSS = 14, ALONG = 14, WIDE = 0.5, FROM = -0.12, TO = 0.99, LIES = 0.69;
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Height of the blanket over the floor: it lies on the bed at the edges and rises over somebody's legs and toes. u across, d towards the foot of the bed. */
export function blanketHeight(u: number, d: number): number {
  const over = (1 - ease(0.13, 0.36, Math.abs(u))) * (1 - ease(0.6, 0.84, d)), toes = Math.exp(-(((d - 0.5) / 0.12) ** 2));
  return LIES + 0.02 + over * (0.215 + 0.075 * toes - 0.02 * ease(0, 0.3, d)) - 0.05 * ease(0.44, WIDE, Math.abs(u));
}
function shape(): BufferGeometry {
  const p: number[] = [], c: number[] = [], index: number[] = [], row = ACROSS + 1, mint = new Color(0x9fd8d0), fold = new Color(0xffffff);
  for (let j = 0; j <= ALONG; j++) for (let i = 0; i <= ACROSS; i++) { const u = (i / ACROSS * 2 - 1) * WIDE, d = FROM + (TO - FROM) * j / ALONG, k = j < 2 ? fold : mint; p.push(u, blanketHeight(u, d) - (j ? 0 : 0.03), d); c.push(k.r, k.g, k.b); }
  for (let j = 0; j < ALONG; j++) for (let i = 0; i < ACROSS; i++) { const a = j * row + i; index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** The blankets over everybody who lies in a hospital bed: one draw call. Filled anew for each frame. */
export class Blankets {
  readonly object = new InstancedMesh(shape(), underLamps(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })), MOST); private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly at = new Vector3(); private readonly up = new Vector3(0, 1, 0); private readonly one = new Vector3(1, 1, 1); private n = 0;
  constructor() { this.object.count = 0; this.object.visible = false; this.object.frustumCulled = false; this.object.receiveShadow = true; }
  begin() { this.n = 0; }
  /** x, z: the middle of the bed; y: the floor under it. */
  add(x: number, y: number, z: number, yaw: number) { if (this.n < MOST) this.object.setMatrixAt(this.n++, this.m.compose(this.at.set(x, y, z), this.q.setFromAxisAngle(this.up, yaw), this.one)); }
  end() { this.object.count = this.n; this.object.visible = this.n > 0; if (this.n) this.object.instanceMatrix.needsUpdate = true; }
}
