import { Group, type PerspectiveCamera, type Texture, Vector3, type WebGLRenderer } from 'three';
import type { ServerMessage } from '../net/socket';
import type { Claim, OwnPet, PetState, Wanted } from '../net/street';
import { KIND } from '../pets/breeds';
import { PetStage, PetsView } from '../pets/view';
import type { TrafficView } from '../world/traffic';
import type { WorldMap } from '../world/types';
import { Wrecks } from '../world/wreck';
import type { Actors } from './actors';
import type { Sound } from './audio';
import { StreetSound } from './street-sound';

/** Seconds between two punches, and metres within which the fist turns to somebody by itself; the reach itself is decided by the server (Fists.cs). */
const REST = 0.65, AIM = 1.7;
export type PetOrder = 'follow' | 'sit' | 'stand' | 'wait' | 'come' | 'stroll';
export interface StreetNews { wanted: Wanted | null; jailed: { law: string; reason: string; amount: number } | null; released: string; serving: { left: number; whole: number } | null; claim: Claim; pet: OwnPet | null; repaired: void }
interface World { labels: HTMLElement; sound: Sound; map: WorldMap; actors: Actors; traffic: TrafficView; ground: (x: number, z: number) => number; earshot: (x: number, z: number) => { distance: number; pan: number }; selfId: () => number; send: (m: object) => void; shoulder: (out: Vector3) => boolean; say: (text: string) => void; tell: <K extends keyof StreetNews>(what: K, value: StreetNews[K]) => void; hurt: () => void; struck: () => void; woman: () => boolean; shake: (hard: number) => void; tune: (top: number, pull: number, drift: number) => void }

/** Fists, police, accidents and pets as the player sees and hears them. The server decides; this only shows it. */
export class Street {
  readonly object = new Group(); readonly pets: PetsView; readonly wrecks: Wrecks; private readonly noises: StreetSound; private stage: PetStage | null = null; private struck = -9; private readonly spot = new Vector3();
  wanted: Wanted | null = null; jailed: StreetNews['jailed'] = null; serving: StreetNews['serving'] = null; pet: OwnPet | null = null; damage: readonly number[] = []; level = 0; private bad = new Map<number, readonly number[]>();
  constructor(private readonly w: World) {
    this.pets = new PetsView(w.labels, w.ground, (owner, out) => { if (owner === w.selfId()) return w.shoulder(out); const h = w.actors.holder(owner); if (!h) return false; h.body.shoulder(out); return true; }, (x, z, heavy) => this.noises.paw(w.earshot(x, z), heavy)); this.wrecks = new Wrecks(w.ground); this.noises = new StreetSound(w.sound); this.object.add(this.pets.object, this.wrecks.object);
  }
  /** In the hands of the police: no step is taken. */
  get caught() { return this.wanted?.state === 'arrest'; }
  get held() { return !!this.jailed; }
  /** Swings a fist. True when it did; where: turns to somebody who stands right there. */
  punch(now: number, at: { x: number; z: number; yaw: number }): { yaw: number } | null {
    if (now - this.struck < REST || this.caught || this.held) return null; this.struck = now; const near = this.w.actors.before(at.x, at.z, at.yaw, AIM), yaw = near && near.away > 0.05 ? Math.atan2(near.x - at.x, near.z - at.z) : at.yaw; this.noises.swing({ distance: 0, pan: 0 }); this.w.send({ t: 'p', yaw: Math.round(yaw * 1e3) / 1e3 }); return { yaw };
  }
  yield() { this.w.send({ t: 'yield' }); }
  order(a: PetOrder) { this.w.send({ t: 'pet', a }); }
  private want(w: Wanted | null) { this.wanted = w; this.w.tell('wanted', w); }
  /** True when the message was about something here. */
  receive(m: ServerMessage, now: number): boolean {
    const { w } = this, ear = (x: number, z: number) => w.earshot(x, z); switch (m.t) {
      case 'punch': { w.actors.strike(m.id, now); const a = w.actors.where(m.id); if (a) this.noises.swing(ear(a.x, a.z)); return true; }
      case 'hit': { const e = ear(m.x, m.z), own = m.id === w.selfId(); this.noises.punch(e, m.fell); this.noises.ouch(e, own ? w.woman() : m.id % 2 === 0); if (m.fell) setTimeout(() => this.wrecks.dust(m.x, m.z), 300); if (own) { w.hurt(); w.shake(5); navigator.vibrate?.(45); } else if (m.by === w.selfId()) { w.struck(); navigator.vibrate?.(22); } return true; }
      case 'dial': { const a = w.actors.where(m.id); if (a) this.noises.dial(ear(a.x, a.z)); return true; }
      case 'wanted': if (m.state === 'none') { this.want(null); if (m.text) w.say(m.text); return true; } if (m.state !== this.wanted?.state) { this.noises.alert(); if (m.state === 'arrest') setTimeout(() => this.noises.cuffs(), 900); if (m.state === 'called' || m.state === 'coming') w.say(m.text); } this.want({ state: m.state, text: m.text, seconds: m.seconds }); return true;
      case 'jailed': this.want(null); this.serving = null; this.jailed = { law: m.law, reason: m.reason, amount: m.amount }; w.tell('jailed', this.jailed); return true;
      case 'released': this.jailed = this.serving = null; w.tell('jailed', null); w.tell('released', m.text); w.say(m.text); return true;
      case 'serving': this.serving = { left: m.left, whole: m.whole }; w.tell('serving', this.serving); return true;
      case 'fined': return true;
      case 'crash': { this.noises.crash(ear(m.x, m.z), m.hard, m.glass); this.wrecks.burst(m.x, m.z, m.hard, m.glass); if (ear(m.x, m.z).distance < 5) { w.shake(m.hard); navigator.vibrate?.(Math.min(220, 30 + m.hard * 12)); } return true; }
      case 'dent': this.bad.set(m.id, m.d); w.traffic.dent(m.id, m.d); return true;
      case 'tune': this.damage = m.d; this.level = m.level; w.tune(m.top, m.pull, m.drift); return true;
      case 'claim': this.damage = m.d; this.level = m.level; w.tell('claim', m); return true;
      case 'mended': this.damage = []; this.level = 0; w.sound.success(); w.say('Xe đã sửa xong, chạy êm như mới.'); w.tell('repaired', undefined); return true;
      case 'pet': this.pet = m.id ? { id: m.id, key: m.key, breed: m.breed, name: m.name, order: m.order, state: m.state } : null; w.tell('pet', this.pet); return true;
      case 'voice': { const p = this.pets.where(m.id); if (p) this.noises.animal(m.what, p.breed === 'golden' || p.breed === 'husky' ? 1 : KIND[p.breed] === 'dog' ? 0.45 : 0.2, ear(p.x, p.z)); return true; }
      default: return false;
    }
  }
  /** A new connection: the server tells everything anew. */
  begin(dents: readonly { id: number; d: number[] }[] = []) { this.pets.clear(); this.noises.silence(); this.bad = new Map(dents.map(d => [d.id, d.d])); for (const [id, d] of this.bad) this.w.traffic.dent(id, d); if (this.wanted) this.want(null); if (this.pet) { this.pet = null; this.w.tell('pet', null); } if (this.jailed) { this.jailed = null; this.w.tell('jailed', null); } }
  seen(states: PetState[] | undefined, now: number) { if (states) this.pets.receive(states, now); }
  update(now: number, dt: number, camera: PerspectiveCamera, wide: boolean, inside: boolean, wind: number) {
    this.pets.update(now, dt, camera, wide); this.wrecks.object.visible = !inside; const wrecks = [...this.w.traffic.wrecks()].filter(c => Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 70); if (!inside) this.wrecks.update(dt, wrecks, wind); for (const c of wrecks) if (c.repair) { const e = this.w.earshot(c.x, c.z); if (e.distance < 24) this.noises.tools(dt, inside ? { ...e, distance: e.distance + 8 } : e); } this.noises.patrol(dt, this.w.traffic.patrols, this.w.earshot, inside); void this.spot;
  }
  /** Pictures of pets in windows. */
  booth(light: Texture) { return this.stage ??= new PetStage(light, this.pets.coat); }
  draw(renderer: WebGLRenderer, dt: number) { this.stage?.draw(renderer, dt); }
  leave() { this.pets.clear(); this.noises.silence(); this.wanted = this.jailed = this.serving = this.pet = null; }
}
