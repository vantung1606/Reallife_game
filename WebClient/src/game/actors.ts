import { type Aura, auraOf } from '../people/effects';
import { Group, type PerspectiveCamera, Vector3 } from 'three';
import { Character, type CharacterLook } from '../people/character';
import type { Mood } from '../people/face';
import type { People } from '../people/people';
import { sitInCar, type Rider } from '../world/cars/drivers';
import { attachRiderToBike, poseBicycleRider } from '../people/bicycle-rider';
import type { BicycleView } from '../world/bicycle-view';
import { Umbrellas } from '../world/umbrellas';
import type { ActorState, ServerMessage } from '../net/socket';
import { MOTIONS } from '../people/motions';
import type { Room } from '../world/interior';
import { bedNear, lieDown } from './bed';
import { Blankets } from '../world/blankets';
import { touches } from './pick';

const DRY = new Set(['walk', 'idle', 'idle2', 'talk']);   // what people do with an umbrella in their hand
/** How many of the nearest people have every detail, and how many throw a shadow; metres after which nobody is drawn. */
const FULL = 5, SHADOWS = 12, GONE = 110;
/** The most people of the city drawn at a time; twice as many or half as many with other settings. Players are always drawn. */
const CROWD = 34;
/** Metres in which footsteps of others are heard. */
const HEARD = 11;
const DELAY = 0.18;   // others are drawn slightly in the past, between two known positions
export const animate = (c: Character, motion: string, speed: number) => {
  const clip = motion === 'ride' ? 'sit' : MOTIONS[motion] ? motion : 'idle', natural = c.natural(clip); c.play(clip);
  c.setRate(natural ? Math.min(1.45, Math.max(0.7, speed / natural)) : 1);
};
/** Seconds a jump lasts, and how high the feet are after so many seconds. */
export const HOP = 0.82, COURT_HOP = 0.62;
export const hopHeight = (t: number, court = false) => { const long = court ? COURT_HOP : HOP; return t > 0 && t < long ? (court ? 2 : 3.5) * (t / long) * (1 - t / long) : 0; };
/** The ways to jump, one after the other: a star, a rabbit, and one with a whole turn. */
export const LEAPS = ['starjump', 'bunny', 'starjump'] as const;
/** How far a jump of the third kind has turned the body, t seconds after the feet left the ground. */
export const hopTurn = (t: number, kind: number) => { if (kind !== 2 || t <= 0 || t >= HOP) return 0; const u = t / HOP; return Math.PI * 2 * u * u * (3 - 2 * u); };
/** Small things people do with their body while they stand about, in turn; seed keeps neighbours from doing the same at once. */
const FIDGETS = ['hum', 'idle2', 'sway', 'idle', 'bounce', 'yawn', 'hum', 'twirl', 'idle2', 'sway', 'idle', 'hum'];
export const fidget = (now: number, seed: number) => FIDGETS[Math.floor(Math.abs(now / 7.3 + seed * 3.7)) % FIDGETS.length];
/** The face a resident has when nothing special happens. */
const USUAL: Mood[] = ['calm', 'happy', 'calm', 'focused', 'calm', 'shy', 'calm', 'tired', 'calm'];
interface Sample { at: number; x: number; z: number; yaw: number; motion: string }
const entitle = (label: HTMLElement, title: string | null) => { label.querySelector('i')?.remove(); if (title) { const i = document.createElement('i'); i.textContent = title; label.append(i); } };
interface Actor { id: number; busy?: boolean; name: string; npc: boolean; key?: string; look: CharacterLook; body: Character; ready: boolean; samples: Sample[]; label: HTMLDivElement; bubble: HTMLSpanElement; until: number; x: number; z: number; yaw: number; skipped: number; mood: Mood; usual: Mood; hopped: number; jumps: number; struck: number; /** Part of the next step. */ strode: number }

/** Everyone else in view: other players and residents, as sent by the server. */
export class Actors {
  readonly object = new Group(); private readonly all = new Map<number, Actor>(); private readonly waiting: Actor[] = []; private busy = false; private turn = 0; private readonly palm = new Vector3();
  /** The surface of deep water at a place, and what a swimmer does to it. */ level: ((x: number, z: number) => number | null) | null = null; stroke: ((id: number, x: number, level: number, z: number, moving: boolean) => void) | null = null;
  readonly umbrellas = new Umbrellas(); private readonly blankets = new Blankets(); /** Rain falls on those who are outside. */ rains = false; /** The room everybody is in, if it is not the street. */ room: Room | null = null;
  constructor(private readonly pack: People, private readonly labels: HTMLElement, private readonly height: (x: number, z: number) => number) { this.object.add(this.blankets.object); }
  get count() { return this.all.size; }
  /** Factor for the distances at which people lose detail and disappear. */
  reach = 1; /** Metres beyond which nobody is drawn. */ sight = Infinity; private readonly ranks = new Map<number, number>();
  /** Who stands how close, so that only the nearest few of a crowd get every eyelash. */
  private rank(eye: Vector3) { this.ranks.clear(); [...this.all.values()].filter(a => a.ready).map(a => ({ id: a.id, d: (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 })).sort((a, b) => a.d - b.d).forEach((q, i) => this.ranks.set(q.id, i)); }
  add(m: Extract<ServerMessage, { t: 'actor' }>) {
    this.remove(m.id); const label = document.createElement('div'), bubble = document.createElement('span'), name = document.createElement('b'); label.className = m.npc ? 'tag npc' : 'tag'; name.textContent = m.name; bubble.hidden = true; label.append(bubble, name); if (m.title) entitle(label, m.title); label.hidden = true; this.labels.append(label);
    const a: Actor = { id: m.id, busy: m.busy, name: m.name, npc: m.npc, key: m.key, look: m.look, body: new Character(this.pack, 'low'), ready: false, samples: [], label, bubble, until: 0, x: 0, z: 0, yaw: 0, skipped: 0, mood: 'calm', usual: USUAL[m.id % USUAL.length], hopped: -9, jumps: m.id, struck: -9, strode: 0 }; this.all.set(m.id, a); this.waiting.push(a);
  }
  /** A foot of somebody close by comes down. */ onStep: (gain: number, pan: number) => void = () => {};
  /** Only the nearest few are heard, or a crowd would patter like rain. */
  private tread(a: Actor, speed: number, dt: number, player: Vector3, camera: PerspectiveCamera) {
    const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz); if (speed < 0.4 || d > HEARD) { a.strode = 0.6; return; }
    a.strode += Math.min(speed, 7) * dt / (speed > 4.5 ? 1.35 : speed > 2.4 ? 1.05 : 0.72); if (a.strode < 1) return; a.strode %= 1; if ((this.ranks.get(a.id) ?? 99) >= 4) return;
    const e = camera.matrixWorld.elements; this.onStep((speed > 4.5 ? 0.2 : speed > 2.4 ? 0.16 : 0.11) * (1 - d / HEARD) ** 1.6, Math.max(-0.9, Math.min(0.9, (dx * e[0] + dz * e[2]) / Math.max(2, d))));
  }
  /** Those on a badminton court: no umbrella, and quicker feet than anybody in the street. */ onCourt: ReadonlySet<number> = new Set();
  hop(id: number, now: number) { const a = this.all.get(id); if (a) { a.hopped = now; a.jumps++; } }
  /** Somebody swings a fist. */
  strike(id: number, now: number) { const a = this.all.get(id); if (!a) return; a.struck = now; a.body.strike(); if (a.body.playing === 'punch') a.body.again(); }
  title(id: number, title: string | null) { const a = this.all.get(id); if (a) entitle(a.label, title); }
  remove(id: number) { const a = this.all.get(id); if (!a) return; a.body.dispose(); a.label.remove(); this.all.delete(id); }
  clear() { for (const id of [...this.all.keys()]) this.remove(id); this.waiting.length = 0; }
  receive(states: ActorState[], now: number) { for (const [id, x, z, yaw, motion] of states) { const a = this.all.get(id); if (!a) continue; a.samples.push({ at: now, x, z, yaw, motion }); if (a.samples.length > 12) a.samples.shift(); } }
  /** Who stands under a point of the screen, and how far from the camera. */
  at(camera: PerspectiveCamera, x: number, y: number) { let best: Actor | null = null, far = 70; for (const a of this.all.values()) { if (!a.ready || !a.body.object.visible) continue; const o = a.body.object.position, d = touches(camera, x, y, { x: o.x, y: o.y, z: o.z }, a.body.height, 0.28); if (d !== null && d < far) { far = d; best = a; } } return best && { id: best.id, name: best.name, key: best.key, talks: best.npc && !best.busy, x: best.x, z: best.z, far }; }
  /** Everybody in view who is doing this. */
  /** Every motion that is seen now. */ get doings() { const out = new Set<string>(); for (const a of this.all.values()) { const m = a.samples.at(-1)?.motion; if (m) out.add(m); } return out; }
  doing(motion: string) { const out: { body: Character; yaw: number }[] = []; for (const a of this.all.values()) if (a.ready && a.body.object.visible && a.samples.at(-1)?.motion === motion) out.push({ body: a.body, yaw: a.yaw }); return out; }
  /** The body of somebody in view, for what they carry. */
  holder(id: number) { const a = this.all.get(id); return a?.ready ? { body: a.body, yaw: a.yaw } : null; }
  /** The nearest person within reach in front of somebody, to aim at. */
  before(x: number, z: number, yaw: number, reach: number) { let best: Actor | null = null, near = reach; for (const a of this.all.values()) { if (!a.ready || !a.npc) continue; const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz); if (d < near && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(d, 0.01) > 0.25) { near = d; best = a; } } return best && { id: best.id, x: best.x, z: best.z, away: near }; }
  where(id: number) { const a = this.all.get(id); return a?.ready ? { x: a.x, z: a.z } : null; }
  /** The closest other player within talking distance. */
  player(x: number, z: number, reach: number) { let best: Actor | null = null, near = reach; for (const a of this.all.values()) { const d = Math.hypot(a.x - x, a.z - z); if (a.key && a.ready && d < near) { near = d; best = a; } } return best && { id: best.id, name: best.name, key: best.key! }; }
  /** All players in view. */
  /** Where everybody stands who is shown. */
  *spots(): Iterable<{ x: number; z: number }> { for (const a of this.all.values()) if (a.ready) yield a; }
  /** The residents around, by name; in a room only those in it are known. */ present() { return [...this.all.values()].filter(a => a.npc).map(a => ({ id: a.id, name: a.name, sitting: a.samples.at(-1)?.motion === 'sit' })); }
  players() { return [...this.all.values()].filter(a => a.key).map(a => ({ key: a.key!, name: a.name })); }
  /** Nearby players with coordinates for minimap and city map rendering. */
  playerSpots() { return [...this.all.values()].filter(a => a.key && a.ready).map(a => ({ key: a.key!, name: a.name, x: a.x, z: a.z })); }
  /** The closest resident within talking distance. */
  resident(x: number, z: number, reach: number) { let best: Actor | null = null, near = reach; for (const a of this.all.values()) { const d = Math.hypot(a.x - x, a.z - z); if (a.npc && !a.busy && a.ready && d < near) { near = d; best = a; } } return best && { id: best.id, name: best.name, x: best.x, z: best.z }; }
  /** Everyone on foot in the open, for a car that must not touch them. */
  walkers(skip?: ReadonlySet<number>) { const out: { x: number; z: number }[] = []; for (const a of this.all.values()) { if (skip?.has(a.id)) continue; const s = a.samples.at(-1); if (s && s.motion !== 'drive' && s.motion !== 'ride' && s.motion !== 'bike') out.push(s); } return out; }
  say(id: number, text: string, now: number) { const a = this.all.get(id); if (a) { a.bubble.textContent = text; a.bubble.hidden = false; a.until = now + 6; } }
  /** Shapes at most one new person at a time, nearest first, to keep frames even. */
  private async prepare(from: Vector3) {
    if (this.busy || !this.waiting.length) return; this.busy = true;
    this.waiting.sort((a, b) => Math.hypot((b.samples.at(-1)?.x ?? 1e6) - from.x, (b.samples.at(-1)?.z ?? 1e6) - from.z) - Math.hypot((a.samples.at(-1)?.x ?? 1e6) - from.x, (a.samples.at(-1)?.z ?? 1e6) - from.z));
    const a = this.waiting.pop()!;
    try { if (this.all.get(a.id) === a) { await a.body.setLook(a.look); if (this.all.get(a.id) === a) { a.ready = true; this.object.add(a.body.object); } } } catch (e) { console.error('Could not show a character', e); setTimeout(() => { if (this.all.get(a.id) === a) this.waiting.push(a); }, 5000); }
    this.busy = false;
  }
  /** Those in sight who wear something with an effect. */
  dressedUp() { return [...this.all.values()].filter(a => a.body.object.visible && a.look.items).map(a => ({ id: a.id, body: a.body, aura: auraOf(a.look.items) })).filter((a): a is { id: number; body: Character; aura: Aura } => !!a.aura); }
  update(now: number, dt: number, camera: PerspectiveCamera, player: Vector3, wide: boolean, riders: ReadonlyMap<number, Rider>, bicycles?: BicycleView) {
    this.umbrellas.begin(); this.blankets.begin(); void this.prepare(player); if (++this.turn % 10 === 0) this.rank(camera.position); const p = new Vector3(), at = now - DELAY;
    for (const a of this.all.values()) {
      const s = a.samples; if (!a.ready || !s.length) continue;
      let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const from = s[i], to = s[i + 1] ?? from, t = to === from ? 0 : Math.min(1, Math.max(0, (at - from.at) / (to.at - from.at))), x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      const speed = to === from ? 0 : Math.hypot(to.x - from.x, to.z - from.z) / Math.max(0.02, to.at - from.at), turn = Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)); a.x = x; a.z = z; a.yaw += turn * (1 - Math.exp(-dt * 10));
      const far = Math.hypot(x - camera.position.x, z - camera.position.z); const shown = a.body.object.visible; a.body.object.visible = !wide && far < Math.min(this.sight, GONE * this.reach) && (!a.npc || (this.ranks.get(a.id) ?? 0) < CROWD * this.reach + (shown ? 3 : 0)); if (!a.body.object.visible) { a.label.hidden = true; continue; }
      const inCar = from.motion === 'drive' || from.motion === 'ride', seat = inCar ? riders.get(a.id) : undefined; if (inCar && !seat) { a.body.object.visible = false; a.label.hidden = true; continue; }
      const onBike = from.motion === 'bike' ? bicycles?.riderInfo(a.id) ?? null : null; if (from.motion === 'bike' && !onBike) { a.body.object.visible = false; a.label.hidden = true; continue; }
      const plays0 = this.onCourt.has(a.id), lift = hopHeight(now - a.hopped, plays0), wet = from.motion === 'swim' || from.motion === 'float' ? this.level?.(x, z) ?? null : null; if (wet !== null) this.stroke?.(a.id, x, wet, z, from.motion === 'swim'); if (!inCar && !lift && wet === null) this.tread(a, speed, dt, player, camera); const plays = this.onCourt.has(a.id); animate(a.body, lift ? (plays ? 'jump' : speed > 2 ? 'leap' : LEAPS[a.jumps % 3]) : onBike ? 'idle' : now - a.struck < 0.5 && speed < 0.5 ? 'punch' : plays && speed > 5 ? 'sprint' : from.motion === 'idle' && far < 40 && !a.until && !this.rains ? fidget(now, a.id) : from.motion, speed); a.body.postPose = onBike ? p => poseBicycleRider(a.body, p, onBike) : null;
      if (seat) sitInCar(a.body, seat); else if (onBike) attachRiderToBike(a.body, onBike.rig); else if (from.motion !== 'lie' || !lieDown(a.body.object, this.room, x, this.height(x, z), z, a.body.height)) { a.body.object.position.set(x, this.height(x, z) + lift, z); a.body.object.rotation.set(0, a.yaw + (plays ? 0 : hopTurn(now - a.hopped, a.jumps % 3)), 0); }
      if (from.motion === 'lie') { const bed = bedNear(this.room, x, z); if (bed?.[0] === 'hospitalbed') this.blankets.add(bed[1], this.height(x, z), bed[2], bed[3] * Math.PI / 2); }
      const px = player.x - x, pz = player.z - z, close = Math.hypot(px, pz); a.body.look = close < 4.5 && close > 0.4 && from.motion !== 'sit' && from.motion !== 'lie' && !onBike ? { yaw: Math.atan2(Math.sin(Math.atan2(px, pz) - a.yaw), Math.cos(Math.atan2(px, pz) - a.yaw)), pitch: 0 } : null; if (a.body.mood !== a.mood) a.body.mood = a.mood; if (a.npc) a.mood = a.until ? 'happy' : a.usual; { const rank = this.ranks.get(a.id) ?? 99, k = this.reach, level = far < (a.body.level === 0 ? 9.6 : 9) && rank < FULL * k ? 0 : far < 30 * k && rank < 24 * k ? 1 : 2; a.body.setLod(level, false, level < 2 && far < 26 * k && rank < SHADOWS * k); }
      // Distant people are animated less often.
      a.skipped += dt; if (onBike || far < 25 || a.skipped > (far < 60 ? 0.045 : 0.09)) { a.body.update(a.skipped); a.skipped = 0; }
      a.body.hold = this.rains && !inCar && !onBike && DRY.has(from.motion) && !this.onCourt.has(a.id) && (!a.npc || a.id % 8 !== 3); if (a.body.hold && far < 70 && a.body.hand(this.palm)) this.umbrellas.add(this.palm, a.yaw, a.id, speed > 0.3);
      if (a.until && now > a.until) { a.until = 0; a.bubble.hidden = true; }
      p.set(x, a.body.object.position.y + (from.motion === 'lie' ? 0.75 : a.body.height + 0.22), z).project(camera); const show = far < (a.npc ? 9 : 40) || (a.until > 0 && far < 45); a.label.hidden = !show || p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1;
      if (!a.label.hidden) a.label.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }
    this.blankets.end();
  }
}
