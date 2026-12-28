import { Box3, Color, DirectionalLight, HemisphereLight, type Material, Mesh, PerspectiveCamera, Scene, type Texture, Vector3, type WebGLRenderer } from 'three';
import { Builder } from '../world/builder';
import { addFurniture } from '../world/furniture';
import { HOME_SHAPES, home } from '../world/homes';
import { nightLight } from '../world/night';
import { randomFrom } from '../world/types';

const SIZE = 144;
/** Draws something else into a corner of the screen, just before the frame itself covers it, and gives it as a picture. */
export function snapshot(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, wish = SIZE): string {
  const SIZE = Math.min(wish, renderer.domElement.width, renderer.domElement.height);
  const indoors = nightLight.indoors.value, night = nightLight.night.value; nightLight.indoors.value = nightLight.night.value = 0;
  const ratio = renderer.getPixelRatio(), out = renderer.domElement; renderer.setViewport(0, 0, SIZE / ratio, SIZE / ratio); renderer.setScissor(0, 0, SIZE / ratio, SIZE / ratio); renderer.setScissorTest(true); renderer.render(scene, camera); renderer.setScissorTest(false); nightLight.indoors.value = indoors; nightLight.night.value = night;
  const c = document.createElement('canvas'); c.width = c.height = SIZE; c.getContext('2d')!.drawImage(out, 0, out.height - SIZE, SIZE, SIZE, 0, 0, SIZE, SIZE); renderer.setViewport(0, 0, out.width / ratio, out.height / ratio); renderer.setScissor(0, 0, out.width / ratio, out.height / ratio); return c.toDataURL('image/webp', 0.85);
}
/** house:<style>:<level>:<wall>:<roof>:<door>:<model>, as Game.housePicture writes it. */
function house(b: Builder, kind: string) { const [build, level, wall, roof, door, model] = kind.split(':').slice(1).map(Number), depth = (8 + HOME_SHAPES[level - 1].back) / 2; home(b, { style: 'cottage', footprint: { x0: -4.5, x1: 4.5, z0: -depth, z1: depth }, floors: HOME_SHAPES[level - 1].floors, seed: 7919, facing: 1, level, build, wall, roof, door, house: model }, true, randomFrom(5)); }
/** Small pictures of the real models for lists. One is drawn per frame, in a corner of the screen just before the frame itself covers it. */
export class Portraits {
  private readonly scene = new Scene(); private readonly camera = new PerspectiveCamera(24, 1, 0.1, 160); private readonly done = new Map<string, Promise<string>>(); private readonly waiting: { kind: string; color: number; give: (url: string) => void }[] = [];
  constructor(private readonly material: Material, light: Texture) { this.scene.background = new Color('#fffdf7'); this.scene.environment = light; this.scene.environmentIntensity = 0.6; const sun = new DirectionalLight('#fff2e0', 2.4); sun.position.set(2, 4, 3); this.scene.add(sun, new HemisphereLight('#ffffff', '#b8b0a0', 0.8)); }
  of(kind: string, color: number): Promise<string> { const key = `${kind} ${color}`, old = this.done.get(key); if (old) return old; const p = new Promise<string>(give => this.waiting.push({ kind, color, give })); this.done.set(key, p); return p; }
  draw(renderer: WebGLRenderer) {
    const job = this.waiting.shift(); if (!job) return;
    const b = new Builder(), whole = job.kind.startsWith('house:'); if (whole) house(b, job.kind); else addFurniture(b, job.kind, 0, 0, 0, 0, job.color); const mesh = new Mesh(b.build(), this.material), box = new Box3().setFromObject(mesh), middle = box.getCenter(new Vector3()), size = box.getSize(new Vector3()).length(); this.scene.add(mesh);
    this.camera.position.copy(middle).add(new Vector3(0.55, 0.5, 1).normalize().multiplyScalar(size * (whole ? 2.2 : 2.55))); this.camera.lookAt(middle);
    const url = snapshot(renderer, this.scene, this.camera);
    mesh.removeFromParent(); mesh.geometry.dispose(); job.give(url);
  }
}
