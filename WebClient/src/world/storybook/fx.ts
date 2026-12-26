import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';
import { SB } from './palette';

/** Lightweight ambient falling petals / sunbeam dust particles (Intel UHD friendly). */
export class StorybookAtmosphereFX {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly positions: Float32Array;
  private readonly speeds: Float32Array;
  private readonly radius: number;

  constructor(count = 120, radius = 26) {
    this.radius = radius;
    this.positions = new Float32Array(count * 3);
    this.speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * radius * 2;
      this.positions[i * 3 + 1] = Math.random() * 12 + 0.5;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * radius * 2;
      this.speeds[i] = 0.25 + Math.random() * 0.45;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.positions, 3));
    const mat = new PointsMaterial({
      color: SB.sakuraSoft,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.points = new Points(geo, mat);
    this.points.frustumCulled = false;
  }

  update(dt: number, elapsed: number): void {
    const pos = this.positions;
    for (let i = 0; i < this.speeds.length; i++) {
      pos[i * 3] += Math.sin(elapsed * 0.7 + i) * 0.22 * dt;
      pos[i * 3 + 1] -= this.speeds[i]! * dt;
      pos[i * 3 + 2] += Math.cos(elapsed * 0.55 + i * 1.3) * 0.16 * dt;
      if (pos[i * 3 + 1]! < 0.15) {
        pos[i * 3 + 1] = 12;
        pos[i * 3] = (Math.random() - 0.5) * this.radius * 2;
        pos[i * 3 + 2] = (Math.random() - 0.5) * this.radius * 2;
      }
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points.removeFromParent();
  }
}

