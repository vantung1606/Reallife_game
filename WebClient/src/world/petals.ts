import { BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial, SRGBColorSpace } from 'three';

/** Height at which a petal starts again. */
const TOP = 12;
/** Petals that drift down around the viewer. */
export class Petals {
  readonly points: Points<BufferGeometry, PointsMaterial>; private readonly at: Float32Array; private readonly fall: Float32Array;
  constructor(count: number, private readonly reach: number) {
    this.at = new Float32Array(count * 3); this.fall = Float32Array.from({ length: count }, () => 0.25 + Math.random() * 0.45); for (let i = 0; i < count; i++) this.place(i, 0.5 + Math.random() * TOP);
    const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(this.at, 3)); const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, light = g.createLinearGradient(4, 4, 28, 28); light.addColorStop(0, '#fff'); light.addColorStop(1, '#ff9fbe'); g.fillStyle = light; g.translate(16, 16); g.rotate(0.7); g.beginPath(); g.moveTo(0, 13); g.bezierCurveTo(-13, 3, -8, -12, 0, -8); g.bezierCurveTo(8, -12, 13, 3, 0, 13); g.fill();
    const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; this.points = new Points(shape, new PointsMaterial({ map, size: 0.15, transparent: true, alphaTest: 0.2, depthWrite: false })); this.points.frustumCulled = false;
  }
  private place(i: number, y: number) { this.at[i * 3] = (Math.random() - 0.5) * this.reach * 2; this.at[i * 3 + 1] = y; this.at[i * 3 + 2] = (Math.random() - 0.5) * this.reach * 2; }
  update(dt: number, time: number) {
    for (let i = 0; i < this.fall.length; i++) { this.at[i * 3] += Math.sin(time * 0.7 + i) * 0.22 * dt; this.at[i * 3 + 1] -= this.fall[i] * dt; this.at[i * 3 + 2] += Math.cos(time * 0.55 + i * 1.3) * 0.16 * dt; if (this.at[i * 3 + 1] < 0.15) this.place(i, TOP); }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
