import { Group, type PerspectiveCamera, Vector3 } from 'three';
import { Character, type CharacterLook } from '../character/character';
import type { Mood } from '../character/face';
import type { CharacterPack } from '../character/pack';
import { sitInCar, type Rider } from '../world/cars/drivers';
import { Umbrellas } from '../world/umbrellas';
import type { ActorState, ServerMessage } from '../net/socket';

const DRY = new Set(['walk', 'idle', 'idle2', 'talk']);   // what people do with an umbrella in their hand
const DELAY = 0.18;   // others are drawn slightly in the past, between two known positions
export const animate = (c: Character, gender: string, motion: string, speed: number) => {
  const clip = motion === 'ride' ? 'sit' : motion === 'walk' && gender !== 'male' ? 'walkF' : motion; c.play(clip);
  const natural: Record<string, number> = { walk: 1.35, walkF: 1.35, jog: 3.1, sprint: 5.6 }; c.setRate(natural[clip] ? Math.min(1.35, Math.max(0.75, speed / natural[clip])) : 1);
};
/** The face a resident has when nothing special happens. */
const USUAL: Mood[] = ['calm', 'happy', 'calm', 'focused', 'calm', 'shy', 'calm', 'tired', 'calm'];
interface Sample { at: number; x: number; z: number; yaw: number; motion: string }
const entitle = (label: HTMLElement, title: string | null) => { label.querySelector('i')?.remove(); if (title) { const i = document.createElement('i'); i.textContent = title; label.append(i); } };
interface Actor { id: number; busy?: boolean; name: string; npc: boolean; key?: string; look: CharacterLook; body: Character; ready: boolean; samples: Sample[]; label: HTMLDivElement; bubble: HTMLSpanElement; until: number; x: number; z: number; yaw: number; skipped: number; mood: Mood; usual: Mood }

/** Everyone else in view: other players and residents, as sent by the server. */
export class Actors {
  readonly object = new Group(); private readonly all = new Map<number, Actor>(); private readonly waiting: Actor[] = []; private busy = false; private readonly palm = new Vector3();
  readonly umbrellas = new Umbrellas(); /** Rain falls on those who are outside. */ rains = false;
  constructor(private readonly pack: CharacterPack, private readonly labels: HTMLElement, private readonly height: (x: number, z: number) => number) {}
  get count() { return this.all.size; }
  add(m: Extract<ServerMessage, { t: 'actor' }>) {
    this.remove(m.id); const label = document.createElement('div'), bubble = document.createElement('span'), name = document.createElement('b'); label.className = m.npc ? 'tag npc' : 'tag'; name.textContent = m.name; bubble.hidden = true; label.append(bubble, name); if (m.title) entitle(label, m.title); label.hidden = true; this.labels.append(label);
    const a: Actor = { id: m.id, busy: m.busy, name: m.name, npc: m.npc, key: m.key, look: m.look, body: new Character(this.pack, 'low'), ready: false, samples: [], label, bubble, until: 0, x: 0, z: 0, yaw: 0, skipped: 0, mood: 'calm', usual: USUAL[m.id % USUAL.length] }; this.all.set(m.id, a); this.waiting.push(a);
  }
  title(id: number, title: string | null) { const a = this.all.get(id); if (a) entitle(a.label, title); }
  remove(id: number) { const a = this.all.get(id); if (!a) return; a.body.dispose(); a.label.remove(); this.all.delete(id); }
  clear() { for (const id of [...this.all.keys()]) this.remove(id); this.waiting.length = 0; }
  receive(states: ActorState[], now: number) { for (const [id, x, z, yaw, motion] of states) { const a = this.all.get(id); if (!a) continue; a.samples.push({ at: now, x, z, yaw, motion }); if (a.samples.length > 12) a.samples.shift(); } }
  /** The closest other player within talking distance. */
  player(x: number, z: number, reach: number) { let best: Actor | null = null, near = reach; for (const a of this.all.values()) { const d = Math.hypot(a.x - x, a.z - z); if (a.key && a.ready && d < near) { near = d; best = a; } } return best && { id: best.id, name: best.name, key: best.key! }; }
  /** The closest resident within talking distance. */
  resident(x: number, z: number, reach: number) { let best: Actor | null = null, near = reach; for (const a of this.all.values()) { const d = Math.hypot(a.x - x, a.z - z); if (a.npc && !a.busy && a.ready && d < near) { near = d; best = a; } } return best && { id: best.id, name: best.name, x: best.x, z: best.z }; }
  /** Everyone on foot in the open, for a car that must not touch them. */
  walkers() { const out: { x: number; z: number }[] = []; for (const a of this.all.values()) { const s = a.samples.at(-1); if (s && s.motion !== 'drive' && s.motion !== 'ride') out.push(s); } return out; }
  say(id: number, text: string, now: number) { const a = this.all.get(id); if (a) { a.bubble.textContent = text; a.bubble.hidden = false; a.until = now + 6; } }
  /** Shapes at most one new person at a time, nearest first, to keep frames even. */
  private async prepare(from: Vector3) {
    if (this.busy || !this.waiting.length) return; this.busy = true;
    this.waiting.sort((a, b) => Math.hypot((b.samples.at(-1)?.x ?? 1e6) - from.x, (b.samples.at(-1)?.z ?? 1e6) - from.z) - Math.hypot((a.samples.at(-1)?.x ?? 1e6) - from.x, (a.samples.at(-1)?.z ?? 1e6) - from.z));
    const a = this.waiting.pop()!;
    try { if (this.all.get(a.id) === a) { await a.body.setLook(a.look); if (this.all.get(a.id) === a) { a.ready = true; this.object.add(a.body.object); } } } catch (e) { console.error('Could not show a character', e); }
    this.busy = false;
  }
  update(now: number, dt: number, camera: PerspectiveCamera, player: Vector3, wide: boolean, riders: ReadonlyMap<number, Rider>) {
    this.umbrellas.begin(); void this.prepare(player); const p = new Vector3(), at = now - DELAY;
    for (const a of this.all.values()) {
      const s = a.samples; if (!a.ready || !s.length) continue;
      let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const from = s[i], to = s[i + 1] ?? from, t = to === from ? 0 : Math.min(1, Math.max(0, (at - from.at) / (to.at - from.at))), x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      const speed = to === from ? 0 : Math.hypot(to.x - from.x, to.z - from.z) / Math.max(0.02, to.at - from.at), turn = Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)); a.x = x; a.z = z; a.yaw += turn * (1 - Math.exp(-dt * 10));
      const far = Math.hypot(x - camera.position.x, z - camera.position.z); a.body.object.visible = !wide; if (wide) { a.label.hidden = true; continue; }
      const inCar = from.motion === 'drive' || from.motion === 'ride', seat = inCar ? riders.get(a.id) : undefined; if (inCar && !seat) { a.body.object.visible = false; a.label.hidden = true; continue; }
      animate(a.body, a.look.gender, from.motion, speed); if (seat) sitInCar(a.body, seat); else { a.body.object.position.set(x, this.height(x, z), z); a.body.object.rotation.set(0, a.yaw, 0); } const px = player.x - x, pz = player.z - z, close = Math.hypot(px, pz); a.body.look = close < 4.5 && close > 0.4 && from.motion !== 'sit' ? { yaw: Math.atan2(Math.sin(Math.atan2(px, pz) - a.yaw), Math.cos(Math.atan2(px, pz) - a.yaw)), pitch: 0 } : null; if (a.body.mood !== a.mood) a.body.mood = a.mood; if (a.npc) a.mood = a.until ? 'happy' : a.usual; a.body.setLod(far < 9 ? 0 : far < 32 ? 1 : 2);
      // Distant people are animated less often.
      a.skipped += dt; if (far < 25 || a.skipped > (far < 60 ? 0.045 : 0.09)) { a.body.update(a.skipped); a.skipped = 0; }
      a.body.hold = this.rains && !inCar && DRY.has(from.motion) && (!a.npc || a.id % 8 !== 3); if (a.body.hold && far < 70 && a.body.hand(this.palm)) this.umbrellas.add(this.palm, a.yaw, a.id, speed > 0.3);
      if (a.until && now > a.until) { a.until = 0; a.bubble.hidden = true; }
      p.set(x, a.body.object.position.y + a.body.height + 0.22, z).project(camera); const show = far < (a.npc ? 9 : 40) || (a.until > 0 && far < 45); a.label.hidden = !show || p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1;
      if (!a.label.hidden) a.label.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
}
