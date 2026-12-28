import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Way } from './planner';

/** Metres of the line that are laid out at once, and how far they are seen. */
const REACH = 280, SEEN = 210, STEP = 1.5, LIFT = 0.05;
/** The way on the ground: a narrow band with arrows that move forward. Laid once, and again only after the player has used up most of it. */
export class Ribbon {
  private readonly paint = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { from: { value: 0 }, time: { value: 0 }, seen: { value: SEEN }, color: { value: new Color('#f0602a') } },
    vertexShader: 'attribute vec2 way; varying vec2 v; void main() { v = way; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float from; uniform float time; uniform float seen; uniform vec3 color; varying vec2 v; void main() { float d = v.x - from; if (d < 0.0) discard; float side = abs(v.y), arrow = fract((v.x + side * 0.9 - time * 2.2) / 5.0), lit = smoothstep(0.0, 0.03, arrow) * (1.0 - smoothstep(0.2, 0.24, arrow)) * step(side, 0.7); vec3 c = mix(color, vec3(1.0), max(lit * 0.9, smoothstep(0.78, 0.84, side))); float a = smoothstep(0.0, 1.5, d) * (1.0 - smoothstep(seen * 0.75, seen, d)) * 0.92; gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }` });
  readonly object = new Mesh(new BufferGeometry(), this.paint); private way: Way | null = null; private laid = 0; /** How often the band was laid, for looking at. */ builds = 0;
  constructor(private readonly height: (x: number, z: number) => number) { this.object.frustumCulled = false; this.object.renderOrder = 1; this.object.visible = false; }
  show(way: Way | null) { this.way = way; this.object.visible = !!way; if (way) this.lay(0); }
  update(progress: number, now: number, visible: boolean) { this.object.visible = visible && !!this.way; if (!this.object.visible) return; if (progress - this.laid > REACH - SEEN || progress < this.laid) this.lay(progress); this.paint.uniforms.from.value = progress + 0.4; this.paint.uniforms.time.value = now % 1000; }
  private lay(from: number) {
    const w = this.way!, half = w.mode === 'car' ? 0.75 : 0.38, start = Math.max(0, from - 4), stop = Math.min(w.length, start + REACH), at: number[] = []; this.laid = from; this.builds++;
    for (let d = start; d < stop; d += STEP) at.push(d); at.push(stop); for (const d of w.along) if (d > start && d < stop) at.push(d); at.sort((a, b) => a - b); const spots = at.filter((d, i) => !i || d - at[i - 1] > 0.02), n = spots.length, pos = new Float32Array(n * 6), way = new Float32Array(n * 4), index: number[] = []; let k = 1;
    spots.forEach((d, i) => {
      while (k < w.points.length - 1 && w.along[k] < d - 1e-6) k++; const a = w.points[k - 1], b = w.points[k], l = w.along[k] - w.along[k - 1] || 1, t = (d - w.along[k - 1]) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; let nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      // At a corner both stretches share one edge, longer than the band is wide.
      if (Math.abs(d - w.along[k]) < 0.01 && k + 1 < w.points.length) { const c = w.points[k + 1], m = w.along[k + 1] - w.along[k] || 1, ox = -(c.z - b.z) / m, oz = (c.x - b.x) / m, sx = nx + ox, sz = nz + oz, s = sx * nx + sz * nz; if (s > 0.4) { nx = sx / s; nz = sz / s; } }
      // As high as the higher edge, so that a kerb does not cut through it.
      const y = Math.max(this.height(x, z), this.height(x + nx * half, z + nz * half), this.height(x - nx * half, z - nz * half)) + LIFT; pos.set([x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half], i * 6); way.set([d, -1, d, 1], i * 4); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    this.object.geometry.dispose(); const g = this.object.geometry = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('way', new BufferAttribute(way, 2)); g.setIndex(index);
  }
}
