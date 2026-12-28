import { Box3, type BufferGeometry, Color, DirectionalLight, HemisphereLight, type Material, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, type Texture, Vector3, type WebGLRenderer } from 'three';
import { snapshot } from '../game/portraits';
import { fishMaterial, fishShape, hasModel, speciesOf } from './fish';
import { Builder } from '../world/builder';
import { hasCrop, produce } from '../world/crops';
import { harvestShape, hasFarmCrop } from '../farm/models';
import { workShape } from '../farm/works';
import { randomFrom } from '../world/types';
import { baitShape, hasTackle, RODS, rodMaterial, rodShape, tackleMaterial } from './tackle';

/** How much larger the picture is than what it shows. */
const MARGIN = 1.16;
interface Job { code: string; dark: boolean; size: number; give: (url: string) => void }
const harvest = (code: string): BufferGeometry => { const b = new Builder(); produce({ b, random: randomFrom(5), s: 1, fine: true }, code); return b.build(); };
/** Pictures of the real models of animals, rods, baits and what a garden gives. One is drawn per frame, in a corner of the screen just before the frame itself covers it. */
export class FishPictures {
  private readonly scene = new Scene(); private readonly camera = new PerspectiveCamera(22, 1, 0.1, 40); private readonly done = new Map<string, Promise<string>>(); private readonly waiting: Job[] = []; private readonly skin = fishMaterial(); private readonly plain = tackleMaterial(); private readonly shade = new MeshBasicMaterial({ color: '#8fb9b6' });
  /** town: the material of the houses and gardens. */
  constructor(light: Texture, private readonly town: Material) { this.scene.environment = light; this.scene.environmentIntensity = 0.75; const sun = new DirectionalLight('#fff2e0', 2.2); sun.position.set(1.5, 4, 3); this.scene.add(sun, new HemisphereLight('#ffffff', '#c9d8d0', 0.9)); this.skin.live.clock.value = 0.3; }
  /** dark: only its outline, for something nobody has seen yet. */
  of(code: string, dark = false, size = 144): Promise<string> { const key = `${code} ${dark} ${size}`, old = this.done.get(key); if (old) return old; const p = new Promise<string>(give => this.waiting.push({ code, dark, size, give })); this.done.set(key, p); return p; }
  /** Moves something to the middle and the camera to where all of it is in the picture. */
  private fit(m: Mesh) { m.updateMatrixWorld(); const box = new Box3().setFromObject(m, true), size = box.getSize(new Vector3()); m.position.sub(box.getCenter(new Vector3())); this.camera.position.set(0, 0, Math.max(size.x, size.y) * MARGIN / 2 / Math.tan(this.camera.fov / 2 * Math.PI / 180) + size.z / 2); }
  draw(renderer: WebGLRenderer) {
    const job = this.waiting.shift(); if (!job) return; const { code, dark } = job, animal = hasModel(code), rod = code in RODS, field = code.startsWith('farm:') && hasFarmCrop(code.slice(5)), built = code.startsWith('work:') ? workShape(code.slice(5), 1) : null, grown = !!built || field || hasCrop(code); if (!animal && !grown && !hasTackle(code)) { job.give(''); return; }
    const own = rod ? rodMaterial(RODS[code].long) : null, m = new Mesh(animal ? fishShape(code) : built ?? (field ? harvestShape(code.slice(5)) : grown ? harvest(code) : rod ? rodShape(code) : baitShape(code)), dark ? this.shade : animal ? this.skin : grown ? this.town : own ?? this.plain), [turn, tilt] = animal ? speciesOf(code).show ?? [1.15, 0.12] : built ? [0.55, 0.32] : grown ? [0, 0.3] : [0.7, 0.35]; this.scene.background = new Color(animal ? '#dff1ec' : grown ? '#e9f3d3' : '#fff0cf');
    // A rod is long and thin: the picture shows its grip and reel, leaning across.
    if (rod) { m.rotation.set(0, 1.1, 0); m.position.set(0.12, -0.12, 0); const lean = new Mesh(); lean.rotation.z = -0.62; lean.add(m); this.scene.add(lean); this.camera.position.set(0, 0, 2.6); } else { m.rotation.set(tilt, turn, 0); this.scene.add(m); this.fit(m); }
    this.camera.lookAt(0, 0, 0); const url = snapshot(renderer, this.scene, this.camera, job.size); (rod ? m.parent! : m).removeFromParent(); own?.dispose(); if (grown) m.geometry.dispose(); job.give(url);
  }
}
