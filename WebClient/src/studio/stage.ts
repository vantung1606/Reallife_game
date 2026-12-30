import { PerspectiveCamera, Scene, type Texture, Vector3, type WebGLRenderer } from 'three';
import type { Mood } from '../people/face';
import { Character, type CharacterLook } from '../people/character';
import type { People } from '../people/people';
import { nightLight } from '../world/night';
import { Auras, auraOf } from '../people/effects';
import { Garden } from './garden';
import { lightStudio } from './light';

/** Edges of the screen that panels cover, in pixels. */
export interface Cover { left: number; right: number; top: number; bottom: number }
const FEET = new Vector3(), LENS = 24, near = (from: number, to: number, dt: number, quick: number) => from + (to - from) * (1 - Math.exp(-dt * quick)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** From the front a little to the side, where a face looks best. */
export const USUAL_TURN = 0.46;
/** What people do by themselves while somebody chooses their clothes. */
const FIDGETS = ['idle2', 'wave', 'idle2', 'nod'];

/** The dressing room: one person on a turning floor in a garden, seen by a camera that keeps clear of the panels. */
export class Stage {
  readonly scene = new Scene(); readonly camera = new PerspectiveCamera(LENS, 1, 0.1, 60); readonly person: Character; readonly cover: Cover = { left: 0, right: 0, top: 0, bottom: 0 };
  private readonly garden: Garden; private readonly auras = new Auras(); private turn = USUAL_TURN; private tilt = 0.07; private close = 0; private readonly shown = { turn: USUAL_TURN + 0.9, tilt: 0.07, close: 0, x: 0, y: 0, w: 1, h: 1, known: false };
  private motion = 'idle'; private once = ''; private left = 6; private wanted: CharacterLook | null = null; private busy = false; private pointer = { x: 0, y: 0, at: -9 }; private time = 0;
  constructor(people: People, around: Texture | null, rich: boolean) { this.garden = new Garden(this.scene, rich); lightStudio(this.scene, around, rich ? 2048 : 1024); this.person = new Character(people, 'high'); this.garden.floor.add(this.person.object); this.scene.add(this.auras.object); addEventListener('pointermove', this.follow); }
  private readonly follow = (e: PointerEvent) => { if (e.pointerType !== 'touch') this.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight, at: this.time }; };

  /** What the person has on at this moment. */ look: CharacterLook | null = null;
  /** Dresses the person. While one look is being fetched, only the newest of the next ones is kept. */
  async dress(look: CharacterLook): Promise<void> { this.wanted = look; if (this.busy) return; this.busy = true; try { while (this.wanted) { const next = this.wanted; this.wanted = null; await this.person.setLook(next); this.look = next; } } finally { this.busy = false; } }
  rotate(dx: number, dy: number) { this.turn += dx * 0.0105; this.tilt = clamp(this.tilt + dy * 0.0035, -0.08, 0.62); }
  /** Turns to an angle by the shortest way. */
  face(angle: number) { const d = angle - this.turn; this.turn += Math.atan2(Math.sin(d), Math.cos(d)); this.tilt = 0.07; }
  zoom(steps: number) { this.close = clamp(this.close - steps * 0.12, -0.25, 1.15); }
  /** The whole person or the face. */
  frame(face: boolean) { this.close = face ? 1 : 0; this.tilt = 0.07; }
  get closeUp() { return this.close > 0.55; }
  set mood(m: Mood) { this.person.mood = m; }
  /** Keeps doing something, or, when once, does it a single time and stands again. */
  play(name: string, once = false) { if (once) { this.once = name; this.left = this.person.duration(name); if (this.person.playing === name) this.person.again(); else this.person.play(name); } else { this.once = ''; this.motion = name; this.left = 7; this.person.play(name); } }

  draw(renderer: WebGLRenderer, dt: number) {
    this.time += dt; const { person, shown, cover } = this, W = innerWidth, H = innerHeight; if ((this.left -= dt) <= 0) { if (this.once) { this.once = ''; person.play(this.motion); this.left = 6; } else if (this.motion === 'idle') { const f = /* nobody turns away while their eyes are being chosen */ this.closeUp ? 'nod' : FIDGETS[Math.floor(this.time * 7) % FIDGETS.length]; this.once = f; this.left = person.duration(f); person.play(f); } else this.left = 7; }
    shown.turn = near(shown.turn, this.turn, dt, 9); shown.tilt = near(shown.tilt, this.tilt, dt, 9); shown.close = near(shown.close, this.close, dt, 6); const f = this.garden.floor; f.rotation.y = shown.turn; person.look = this.gaze(); person.update(dt); this.garden.update(dt); { const a = this.look && auraOf(this.look.items); this.auras.begin(); if (a) this.auras.add(a, FEET, person.height, this.time, 1); this.auras.end(); }
    // The middle of the free part of the screen, and the height of it that a person may fill.
    const w = Math.max(80, W - cover.left - cover.right), h = Math.max(80, H - cover.top - cover.bottom), x = cover.left + w / 2 - W / 2, y = cover.top + h / 2 - H / 2, quick = shown.known ? 8 : 1e3; shown.known = true; shown.x = near(shown.x, x, dt, quick); shown.y = near(shown.y, y, dt, quick); shown.w = near(shown.w, w, dt, quick); shown.h = near(shown.h, h, dt, quick);
    const t = shown.close, tall = person.height, high = tall * 1.3 + (0.74 - tall * 1.3) * t, wide = 1.12 + (0.68 - 1.12) * t, at = tall * 0.535 + (tall * 0.815 - tall * 0.535) * t, span = 2 * Math.tan(LENS * Math.PI / 360), away = Math.max(high * H / shown.h, wide * H / shown.w) / span, c = this.camera;
    c.aspect = W / H; c.setViewOffset(W, H, -shown.x, -shown.y, W, H); c.position.set(0, Math.max(0.12, at + Math.sin(shown.tilt) * away), Math.cos(shown.tilt) * away); c.lookAt(0, at, 0); c.updateProjectionMatrix(); const { indoors, night } = nightLight, was = [indoors.value, night.value]; indoors.value = night.value = 0; renderer.render(this.scene, c); [indoors.value, night.value] = was;
  }
  /** Eyes on whoever looks at them, or on the mouse. */
  private gaze() { const back = -Math.atan2(Math.sin(this.shown.turn), Math.cos(this.shown.turn)); if (Math.abs(back) > 1.35 || this.motion !== 'idle' || this.once) return null; const p = this.pointer, live = this.time - p.at < 4; return { yaw: back * 0.75 + (live ? (p.x - 0.5) * 0.7 : 0), pitch: live ? (p.y - 0.45) * 0.45 : 0 }; }
  dispose() { removeEventListener('pointermove', this.follow); this.person.dispose(); this.garden.dispose(); }
}
