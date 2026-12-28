import { CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, type Texture, type WebGLRenderer } from 'three';
import { snapshot } from '../game/portraits';
import { LACQUER, parkedPose, Racers } from './models';
import { loadRacing } from './place';

/** How a car looks that is to be drawn. */
export interface Dress { model: number; color: number; rim: number; wing: number; decal?: number; charm?: number; damage?: readonly number[]; turn?: number }
/** Pictures of the real cars, one for each frame, drawn in a corner just before the frame itself covers it. */
export class RacerPictures {
  private readonly scene = new Scene(); private readonly camera = new PerspectiveCamera(24, 1, 0.1, 40); private racers: Racers | null = null; private readonly done = new Map<string, Promise<string>>(); private readonly waiting: { d: Dress; give: (url: string) => void }[] = [];
  constructor(light: Texture) { this.scene.environment = light; this.scene.environmentIntensity = 0.9; this.scene.background = new Color('#cfe6f2'); const sun = new DirectionalLight('#fff4e4', 2.6); sun.position.set(3, 5, 4); const floor = new Mesh(new CircleGeometry(9, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#f3e3c3', roughness: 0.8 })); this.scene.add(sun, new HemisphereLight('#ffffff', '#59616c', 1), floor); }
  of(d: Dress): Promise<string> { const key = JSON.stringify(d), old = this.done.get(key); if (old) return old; const p = loadRacing().then(w => { if (!this.racers) { this.racers = new Racers(w.pack, undefined, 1); this.scene.add(this.racers.object); } return new Promise<string>(give => this.waiting.push({ d, give })); }); this.done.set(key, p); p.catch(() => this.done.delete(key)); if (this.done.size > 90) this.done.delete(this.done.keys().next().value!); return p; }
  draw(renderer: WebGLRenderer) { const job = this.waiting.shift(); if (!job || !this.racers) return; const { d } = job; this.racers.draw([{ ...parkedPose(d.model, LACQUER[d.color][1], d.rim, d.wing, 0, 0, 0, 0), decal: d.decal ?? 0, charm: d.charm ?? 0, hurt: (d.damage ?? [0, 0, 0, 0]).map(v => v / 100) }]); const a = d.turn ?? 0.72; this.camera.position.set(Math.sin(a) * 10.4, 3.2, Math.cos(a) * 10.4); this.camera.lookAt(0, 0.68, 0); job.give(snapshot(renderer, this.scene, this.camera, 440)); }
}
