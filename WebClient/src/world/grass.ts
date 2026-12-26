import { BufferAttribute, BufferGeometry, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { lampLit } from './night';
import { breeze } from './weather';
import type { Lawns } from './streets';
import { randomFrom } from './types';

/** Distance between tufts, and how far from the viewer they grow at normal quality. */
const CELL = 0.3, REACH = 10, MOST = 1.4;
/** How the blades of one kind of plant look. */
export interface Blades { cell: number; reach: number; /** Factors of width and height of a tuft of lawn. */ wide: number; tall: number; color: string }
const LAWN: Blades = { cell: CELL, reach: REACH, wide: 1, tall: 1, color: '#7c8f4c' };
/** Blades of grass around the viewer. Farther away the painted ground takes over. */
export class Grass {
  readonly object: InstancedMesh; private readonly time = { value: 0 }; private readonly focus = { value: new Vector3(1e9, 0, 0) }; private readonly reach = { value: 0 }; private x = 1e9; private z = 1e9;
  constructor(private readonly lawns: Pick<Lawns, 'around'>, density: number, private readonly kind: Blades = LAWN) {
    this.density = density; const material = new MeshStandardMaterial({ color: kind.color, roughness: 1, envMapIntensity: 0.4, side: DoubleSide, vertexColors: true });
    material.onBeforeCompile = s => {
      lampLit(s); Object.assign(s.uniforms, { time: this.time, force: breeze.force, focus: this.focus, reach: this.reach });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, reach, force; uniform vec3 focus;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n{ float k = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); vColor.rgb *= mix(vec3(0.72, 0.86, 0.62), vec3(1.18, 1.08, 0.86), k); }')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec2 at = instanceMatrix[3].xz; float away = distance(at, focus.xz); transformed.y *= 1.0 - smoothstep(reach * 0.55, reach, away); transformed.xz += vec2(sin(time * 1.7 + at.x * 0.8), cos(time * 1.3 + at.y * 0.7)) * (0.16 + 0.34 * force) * position.y; transformed.x += 0.4 * force * position.y; }');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.0;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.1; reflectedLight.indirectSpecular *= 0.05;');
    };
    const side = Math.ceil(kind.reach * MOST / kind.cell) * 2 + 1; this.object = new InstancedMesh(tuft(), material, side * side); this.object.count = 0; this.object.frustumCulled = false; this.object.receiveShadow = true;
  }
  /** 0 none, 1 normal. */
  set density(d: number) { this.reach.value = this.kind.reach * Math.min(MOST, d); this.renew(); }
  /** Call after the lawns changed. */
  renew() { this.x = 1e9; }
  update(at: Vector3, time: number, shown: boolean) {
    this.time.value = time; this.object.visible = shown = shown && this.reach.value > 1; if (!shown) return;
    this.focus.value.copy(at); if (Math.hypot(at.x - this.x, at.z - this.z) < 1.2) return;
    const { cell: CELL, wide, tall } = this.kind; this.x = at.x; this.z = at.z; const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3(), r = this.reach.value + 1.2, near = this.lawns.around(at.x, at.z, r); let n = 0;
    if (near) for (let i = Math.ceil((at.x - r) / CELL); i * CELL < at.x + r; i++) for (let j = Math.ceil((at.z - r) / CELL); j * CELL < at.z + r; j++) {
      const a = noise(i, j), b = noise(j + 77, i - 31), x = (i + a) * CELL, z = (j + b) * CELL; if (Math.hypot(x - at.x, z - at.z) > r || a + b < 0.35 || n >= this.object.instanceMatrix.count) continue;
      const y = near(x, z); if (y < 0) continue; const size = 0.7 + a * 0.55; this.object.setMatrixAt(n++, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, b * 6.283), s.set(size * wide, (0.65 + b * 0.75) * tall, size * wide)));
    }
    this.object.count = n; this.object.instanceMatrix.needsUpdate = true;
  }
}
const noise = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
function tuft(): BufferGeometry {
  const random = randomFrom(19), p: number[] = [], n: number[] = [], c: number[] = [], index: number[] = [];
  for (let k = 0; k < 8; k++) {
    const q = random() * 6.283, r = Math.sqrt(random()) * 0.17, x = Math.cos(q) * r, z = Math.sin(q) * r, turn = random() * 6.283, w = 0.005 + random() * 0.004, h = 0.05 + random() * 0.05, bend = 0.015 + random() * 0.035, cx = Math.cos(turn), cz = Math.sin(turn), first = p.length / 3;
    for (const [side, y, out] of [[-1, 0, 0], [1, 0, 0], [-0.7, 0.55, 0.3], [0.7, 0.55, 0.3], [0, 1, 1]]) { p.push(x + cz * w * side + cx * bend * out, y * h, z - cx * w * side + cz * bend * out); n.push(cx * 0.12, 1, cz * 0.12); const v = 0.42 + 0.66 * y; c.push(v, v, v * 0.92); }
    index.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 4);
  }
  const g = new BufferGeometry(); for (const [name, list] of [['position', p], ['normal', n], ['color', c]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), 3)); g.setIndex(index); return g;
}
