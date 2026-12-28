import { Color, DirectionalLight, Group, HemisphereLight, type Material, MeshBasicMaterial, Mesh, PerspectiveCamera, PlaneGeometry, Scene, type Texture, Vector3, type WebGLRenderer } from 'three';
import type { PetState } from '../net/street';
import { nightLight } from '../world/night';
import { BREEDS, type BreedCode, KIND } from './breeds';
import { furMaterial, loadPets, type PetModel } from './model';
import { Pet, type PetMotion } from './pet';

const DELAY = 0.18, MOST = 14, SEEN = 60, CLOSE = 9, FULL = 3;
interface Shown { id: number; pet: Pet | null; breed: BreedCode; name: string; owner: number; samples: { at: number; x: number; z: number; yaw: number; motion: string }[]; x: number; z: number; yaw: number; seen: number; strode: number; skipped: number; label: HTMLDivElement }

/** All pets in sight, as the server sends them. */
export class PetsView {
  readonly object = new Group(); private readonly all = new Map<number, Shown>(); private models: Map<BreedCode, PetModel> | null = null; private asked = false; readonly coat: Material = furMaterial(); private readonly at = new Vector3();
  /** ground: height at a place; shoulder: where the owner's shoulder is, or null when they are out of sight. */
  constructor(private readonly labels: HTMLElement, private readonly ground: (x: number, z: number) => number, private readonly shoulder: (owner: number, out: Vector3) => boolean, private readonly onStep: (x: number, z: number, heavy: number) => void) {}
  get list() { return [...this.all.values()]; }
  where(id: number) { const s = this.all.get(id); return s && { x: s.x, z: s.z, breed: s.breed }; }
  of(owner: number) { return this.list.find(s => s.owner === owner) ?? null; }
  receive(states: PetState[], now: number) {
    if (states.length && !this.models && !this.asked) { this.asked = true; loadPets().then(m => { this.models = m; }, () => { setTimeout(() => { this.asked = false; }, 4000); }); }
    for (const [id, breed, x, z, yaw, motion, owner, name] of states) {
      let s = this.all.get(id); if (!s) { const label = document.createElement('div'); label.className = 'tag pet'; label.hidden = true; this.labels.append(label); s = { id, pet: null, breed: BREEDS[breed], name, owner, samples: [], x, z, yaw, seen: now, strode: 0, skipped: 0, label }; this.all.set(id, s); }
      s.name = name; s.seen = now; const last = s.samples.at(-1); if (last && Math.hypot(last.x - x, last.z - z) > 4) { s.samples = []; s.x = x; s.z = z; } s.samples.push({ at: now, x, z, yaw, motion }); if (s.samples.length > 10) s.samples.shift();
    }
  }
  clear() { for (const s of [...this.all.values()]) this.drop(s); }
  private drop(s: Shown) { s.pet?.dispose(); s.label.remove(); this.all.delete(s.id); }
  update(now: number, dt: number, camera: PerspectiveCamera, wide: boolean) {
    const at = now - DELAY, eye = camera.position; let near = 0, shown = 0;
    for (const s of [...this.all.values()].sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))) {
      if (now - s.seen > 1.2) { this.drop(s); continue; } if (!s.pet && this.models) { s.pet = new Pet(s.breed, this.models.get(s.breed)!, this.coat); this.object.add(s.pet.object); } const p = s.pet; if (!p) continue;
      const q = s.samples; let i = q.length - 1; while (i > 0 && q[i].at > at) i--; const a = q[i], b = q[i + 1] ?? a, t = a === b ? 0 : Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, moved = Math.hypot(x - s.x, z - s.z), speed = a === b ? 0 : Math.hypot(b.x - a.x, b.z - a.z) / Math.max(0.03, b.at - a.at); s.yaw += Math.atan2(Math.sin(b.yaw - s.yaw), Math.cos(b.yaw - s.yaw)) * (1 - Math.exp(-dt * 12)); s.x = x; s.z = z;
      const far = Math.hypot(x - eye.x, z - eye.z), o = p.object; o.visible = !wide && far < SEEN && shown < MOST; s.label.hidden = true; if (!o.visible) continue; shown++; p.detail = far < CLOSE && near++ < FULL ? 0 : 1; p.motion = (speed > 0.15 && a.motion === 'play' ? 'run' : a.motion) as PetMotion; let y = this.ground(x, z);
      if (a.motion === 'perch') { if (!this.shoulder(s.owner, this.at)) { o.visible = false; continue; } o.position.set(this.at.x, this.at.y + 0.035, this.at.z); } else { if (a.motion === 'fly') y += 1.55 + 0.18 * Math.sin(now * 2.3); o.position.set(x, a.motion === 'fly' ? o.position.y + (y - o.position.y) * (1 - Math.exp(-dt * 5)) : y, z); } o.rotation.y = s.yaw;
      s.skipped += dt; if (far < 22 || s.skipped > 0.05) { p.update(s.skipped, a.motion === 'perch' || a.motion === 'fly' ? 0 : speed); s.skipped = 0; }
      if (speed > 0.4 && KIND[s.breed] !== 'bird') { s.strode += moved; if (s.strode > (KIND[s.breed] === 'rabbit' ? 0.5 : 0.34)) { s.strode = 0; this.onStep(x, z, KIND[s.breed] === 'dog' ? 1 : 0.4); } }
      if (far < 7 && a.motion !== 'perch') { this.at.set(x, o.position.y + p.tall + 0.12, z).project(camera); if (this.at.z < 1 && Math.abs(this.at.x) < 1.05 && Math.abs(this.at.y) < 1.05) { s.label.hidden = false; if (s.label.textContent !== s.name) s.label.textContent = s.name; s.label.style.transform = `translate(${((this.at.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - this.at.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; } }
    }
  }
}

/** One pet on a small round stage, drawn live into a canvas of the page: to turn it round and look at it before taking it home. */
export class PetStage {
  private readonly scene = new Scene(); private readonly camera = new PerspectiveCamera(24, 1, 0.05, 20); private readonly wanted = new Map<HTMLCanvasElement, { breed: BreedCode; yaw: number; spin: boolean; motion: PetMotion; once: boolean; wait: number }>(); private readonly pets = new Map<BreedCode, Pet>(); private models: Map<BreedCode, PetModel> | null = null; private asked = false; private turn = 0;
  constructor(light: Texture, private readonly coat: Material) { this.scene.environment = light; this.scene.environmentIntensity = 0.7; this.scene.background = new Color('#fdf3da'); const sun = new DirectionalLight('#fff2e0', 2.3); sun.position.set(1.5, 4, 3); const shade = new Mesh(new PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#efdfb8' })); shade.position.y = -0.002; this.scene.add(sun, new HemisphereLight('#ffffff', '#d8d0b8', 1), shade); }
  /** once: a still picture for a list. */
  show(canvas: HTMLCanvasElement, breed: BreedCode, { yaw = 0.6, spin = false, motion = 'stand' as PetMotion, once = false } = {}) { this.wanted.set(canvas, { breed, yaw, spin, motion, once, wait: 0 }); }
  /** Turned by the finger. */
  rotate(canvas: HTMLCanvasElement, by: number) { const w = this.wanted.get(canvas); if (w) { w.yaw += by; w.spin = false; } }
  hide(canvas: HTMLCanvasElement) { this.wanted.delete(canvas); }
  /** Draws one of the canvases, just before the frame itself covers the corner of the screen that is used for it. */
  draw(renderer: WebGLRenderer, dt: number) {
    if (!this.wanted.size) return; if (!this.models) { if (!this.asked) { this.asked = true; loadPets().then(m => { this.models = m; }, () => { setTimeout(() => { this.asked = false; }, 3000); }); } return; }
    for (const w of this.wanted.values()) w.wait += dt; const list = [...this.wanted], [canvas, w] = list[this.turn++ % list.length]; let p = this.pets.get(w.breed); if (!p) { p = new Pet(w.breed, this.models.get(w.breed)!, this.coat); p.detail = 0; this.pets.set(w.breed, p); this.scene.add(p.object); for (let k = 0; k < 40; k++) p.update(0.03, 0); }
    if (w.spin) w.yaw += w.wait * 0.55; for (const [b, o] of this.pets) o.object.visible = b === w.breed; p.motion = KIND[w.breed] === 'bird' ? 'perch' : w.motion; p.update(Math.min(0.1, w.wait), 0); w.wait = 0; p.object.rotation.y = w.yaw; const wide = p.reach, tall = p.tall, far = Math.max(tall * 3.15 + 0.32, wide * 7.4); this.camera.position.set(0, tall * 0.48 + far * 0.16, far); this.camera.lookAt(0, tall * 0.48, 0);
    const size = Math.min(canvas.width, renderer.domElement.width, renderer.domElement.height), ratio = renderer.getPixelRatio(), out = renderer.domElement, indoors = nightLight.indoors.value, night = nightLight.night.value; nightLight.indoors.value = nightLight.night.value = 0; renderer.setViewport(0, 0, size / ratio, size / ratio); renderer.setScissor(0, 0, size / ratio, size / ratio); renderer.setScissorTest(true); renderer.render(this.scene, this.camera); renderer.setScissorTest(false); nightLight.indoors.value = indoors; nightLight.night.value = night;
    canvas.getContext('2d')!.drawImage(out, 0, out.height - size, size, size, 0, 0, canvas.width, canvas.height); renderer.setViewport(0, 0, out.width / ratio, out.height / ratio); renderer.setScissor(0, 0, out.width / ratio, out.height / ratio); if (w.once || !canvas.isConnected) this.wanted.delete(canvas);
  }
}
