import { Color, PerspectiveCamera, Scene, type Texture, type WebGLRenderer } from 'three';
import { snapshot } from '../game/portraits';
import { Character, type CharacterLook } from '../people/character';
import type { People } from '../people/people';
import { lightStudio } from './light';

const KEPT = 24;
/** Portraits of people for lists and badges, drawn from the same models that walk through the city. One is drawn per frame. */
export class FacePictures {
  private readonly scene = new Scene(); private readonly camera = new PerspectiveCamera(20, 1, 0.05, 20); private readonly done = new Map<string, Promise<string>>(); private readonly ready: { person: Character; give: (url: string) => void }[] = [];
  constructor(private readonly people: People, around: Texture | null) { this.scene.background = new Color('#cfe9f2'); lightStudio(this.scene, around, 0); }
  of(look: CharacterLook): Promise<string> {
    const key = JSON.stringify([look.gender, look.appearance, [...look.items].sort()]), old = this.done.get(key); if (old) return old;
    const p = (async () => { const person = new Character(this.people, 'low'); await person.setLook(look); person.mood = 'happy'; person.play('idle', 0); person.update(0.2); person.settleFace(); return new Promise<string>(give => this.ready.push({ person, give })); })(); this.done.set(key, p); p.catch(() => this.done.delete(key)); if (this.done.size > KEPT) this.done.delete(this.done.keys().next().value!); return p;
  }
  draw(renderer: WebGLRenderer) {
    const job = this.ready.shift(); if (!job) return; const { object: o, height: h } = job.person, at = h * 0.825; o.rotation.y = 0.36; this.scene.add(o); o.updateMatrixWorld(true); this.camera.position.set(0, at + 0.05, 2.15 * h / 1.45); this.camera.lookAt(0, at, 0); const url = snapshot(renderer, this.scene, this.camera); job.person.dispose(); job.give(url);
  }
}
