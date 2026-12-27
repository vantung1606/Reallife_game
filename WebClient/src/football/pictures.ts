import { Box3, Color, DirectionalLight, HemisphereLight, type Material, Mesh, PerspectiveCamera, Scene, type Texture, Vector3, type WebGLRenderer } from 'three';
import { snapshot } from '../game/portraits';
import { assemble } from '../people/assemble';
import { Character, type CharacterLook } from '../people/character';
import { paintOf } from '../people/dress';
import { Face } from '../people/face';
import { personMaterial, printNumber } from '../people/material';
import { part } from '../people/parts';
import type { People } from '../people/people';
import { lightStudio } from '../studio/light';
import { Ball, BALLS } from './ball';
import { thing } from './goods';
import { kitItem } from './kit';

/** What is larger than the thing itself in its picture, and from where it is seen: turned and from above. */
const MARGIN = 1.14, SEEN: Record<string, [number, number]> = { ao_bong_da: [Math.PI + 0.3, 0.05], ao_thu_mon: [0.35, 0.05], ao_tap: [0.35, 0.05], quan_bong_da: [0.4, 0.08], tat_bong_da: [0.6, 0.12], giay_san_co: [1.05, 0.32], giay_futsal: [1.05, 0.32], giay_tap: [1.05, 0.32], gang_thu_mon: [0.3, 0.1], bang_doi_truong: [0.9, 0.25], bang_co_tay: [0.7, 0.25], binh_nuoc: [0.5, 0.14], tui_the_thao: [0.6, 0.3] };
/** Of pairs only one, so that it can be shown large. */
const ONE = new Set(['bang_co_tay', 'gang_thu_mon']);
interface Job { draw(renderer: WebGLRenderer): string; give(url: string): void }

/** Pictures of balls, clothes and footballers from the models of the game. One is drawn per frame. */
export class KitPictures {
  private readonly goods = new Scene(); private readonly stage = new Scene(); private readonly camera = new PerspectiveCamera(22, 1, 0.02, 40); private readonly done = new Map<string, Promise<string>>(); private readonly jobs: Job[] = []; private readonly face = new Face({}); private readonly cloth = personMaterial(this.face.uniforms, { value: 0 });
  constructor(private readonly people: People, light: Texture, private readonly town: Material) {
    this.goods.environment = light; this.goods.environmentIntensity = 0.75; this.goods.background = new Color('#e4f1d3'); const sun = new DirectionalLight('#fff2e0', 2.2); sun.position.set(1.5, 4, 3); this.goods.add(sun, new HemisphereLight('#ffffff', '#c9d8d0', 0.9)); this.stage.background = new Color('#cfe9d8'); lightStudio(this.stage, light, 0);
  }
  private keep(key: string, make: () => Promise<string>, most = 90) { const old = this.done.get(key); if (old) return old; const p = make(); this.done.set(key, p); p.catch(() => this.done.delete(key)); if (this.done.size > most) this.done.delete(this.done.keys().next().value!); return p; }
  private wait(draw: Job['draw']) { return new Promise<string>(give => this.jobs.push({ draw, give })); }
  private fit(m: Mesh) { m.updateMatrixWorld(true); const box = new Box3().setFromObject(m, true), size = box.getSize(new Vector3()); m.position.sub(box.getCenter(new Vector3())); this.camera.fov = 22; this.camera.updateProjectionMatrix(); this.camera.position.set(0, 0, Math.max(size.x, size.y) * MARGIN / 2 / Math.tan(11 * Math.PI / 180) + size.z / 2); this.camera.lookAt(0, 0, 0); }
  /** Something from the shop. team: whose colors it has. */
  of(code: string, team = 0, size = 192): Promise<string> {
    return this.keep(`${code} ${team} ${size}`, async () => {
      const [turn, tilt] = SEEN[code] ?? [0.5, 0.2]; let make: () => { mesh: Mesh; end: () => void };
      if (code in BALLS) make = () => { const b = new Ball(code); return { mesh: b, end: () => b.dispose() }; }; else if (thing(code)) make = () => ({ mesh: new Mesh(thing(code)!, this.town), end: () => {} });
      else { const item = kitItem(`${code}-${team + 1}`); if (!item) return ''; const p = await part(code, true); make = () => { const g = assemble([{ part: p, paints: item.hue.slice(1).map(paintOf), fit: ONE.has(code) ? v => v.x > 0 : undefined }], 0, new Set(), null); return { mesh: new Mesh(g, this.cloth), end: () => g.dispose() }; }; }
      return this.wait(renderer => { const { mesh, end } = make(); if (code === 'ao_bong_da') printNumber(this.face.uniforms, 10, `#${kitItem(`${code}-${team + 1}`)!.hue[2].slice(0, 6)}`); mesh.rotation.set(tilt, turn, 0); this.goods.add(mesh); this.fit(mesh); const url = snapshot(renderer, this.goods, this.camera, size); mesh.removeFromParent(); end(); printNumber(this.face.uniforms, 0, '#ffffff'); return url; });
    });
  }
  /** Somebody from head to foot in what they would wear on the pitch. */
  person(look: CharacterLook, number: number, back: boolean, size = 384): Promise<string> {
    return this.keep(`person ${JSON.stringify([look.gender, look.appearance, look.items])} ${number} ${back} ${size}`, async () => {
      const c = new Character(this.people, 'high'); c.number = number; await c.setLook(look); c.mood = 'happy'; c.play('idle', 0); c.update(0.2); c.settleFace();
      return this.wait(renderer => { const h = c.height; c.object.rotation.y = back ? Math.PI - 0.3 : 0.3; this.stage.add(c.object); c.object.updateMatrixWorld(true); this.camera.fov = 20; this.camera.updateProjectionMatrix(); this.camera.position.set(0, h * 0.62, h * 3.25); this.camera.lookAt(0, h * 0.5, 0); const url = snapshot(renderer, this.stage, this.camera, size); c.dispose(); return url; });
    });
  }
  draw(renderer: WebGLRenderer) { const job = this.jobs.shift(); if (job) job.give(job.draw(renderer)); }
}
