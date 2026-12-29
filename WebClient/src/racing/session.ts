import { Color, Group, Matrix4, type PerspectiveCamera, Vector3 } from 'three';
import type { Sound } from '../game/audio';
import { Character } from '../people/character';
import type { CharacterLook } from '../people/look';
import type { People } from '../people/people';
import { type Rider, sitInCar } from '../world/cars/drivers';
import { Cockpit } from './controls';
import { RaceEffects } from './effects';
import { BASE } from './ground';
import { RaceLens } from './lens';
import { type CarModel, LACQUER, type Pose, Racers } from './models';
import { OwnRacer } from './own';
import type { CarSpec } from './physics';
import { loadRacing, type RacingPlace, type World } from './place';
import { Follower, RaceClock, TICK } from './follow';
import { BIT, type Entrant, type Frame, type LineUp, type Listed, type OwnState, type Paper, PHASE, type RaceMode, type RacingMessage, type RoomView } from './protocol';
import type { Track } from './track';
import { RaceVoice } from './voice';

export interface Dot { x: number; z: number; own: boolean; color: string }
/** Everything the picture over a race shows, ten times a second. */
export interface RaceHud { mode: RaceMode; track: Track; phase: number; clock: number; lap: number; laps: number; place: number; cars: number; speed: number; gear: number; rpm: number; redline: number; lapStart: number; best: number | null; score: number; chain: number; wrong: boolean; done: boolean; rest: number; boost: number; tank: number; damage: number[]; order: { place: number; name: string; own: boolean; gap: number; home: boolean }[]; dots: Dot[]; view: number; manual: boolean; drift: number; hint: string }
export interface Invite { room: number; from: string; track: string; at: number }
export interface Shout { text: string; sub: string; at: number; tone: 'go' | 'count' | 'lap' | 'end' }
interface Links { send(m: object): void; people: People; place: RacingPlace; sound: Sound; earshot(x: number, z: number): { distance: number; pan: number }; look(): CharacterLook | null; changed(): void; hud(h: RaceHud | null): void; /** The player sits in a car, or has left it. */ seated(on: boolean): void; labels: HTMLElement; touch: boolean }
interface Sample { at: number; x: number; z: number; y: number; yaw: number; vx: number; vz: number; steer: number; slip: number; rpm: number; flags: number; way: number; place: number; lap: number; damage: number[] }
interface Car { of: Entrant; model: CarModel; spec: CarSpec; color: Color; last: Sample | null; path: Follower; /** The time of its own driver, whose messages come unevenly. */ time: RaceClock; ax: number; /** What is still to be made good after a correction. */ off: { x: number; z: number; yaw: number }; rise: number; pose: Pose; turned: number[]; pitch: number; roll: number; pv: number; rv: number; lx: number; lz: number; gear: number; tag: HTMLElement; driver: Character | null; travel: number[]; bump: number; lat: number }

/** Races that are only watched are shown this much later, so that there is always a report on both sides of the moment. */
const DELAY = 0.2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const HELMET = 5;
/** A race as it is seen: every car of it. */
class RaceView {
  cars: Car[] = []; frame: Frame | null = null; at = 0; phase = 0; clock = 0; private readonly server = new RaceClock(); private ahead: number | null = null; readonly seats = new Group();
  constructor(readonly line: LineUp, readonly track: Track, world: World, readonly racers: Racers, labels: HTMLElement) {
    this.cars = line.cars!.map(of => { const tag = document.createElement('div'); tag.className = 'tag racer'; tag.textContent = of.name; tag.hidden = true; labels.append(tag); const color = new Color(LACQUER[of.color][1]); return { of, model: world.pack.cars[of.model], spec: world.cars[of.model], color, last: null, path: new Follower(), time: new RaceClock(), ax: 0, off: { x: 0, z: 0, yaw: 0 }, rise: 0, turned: [0, 0, 0, 0], pitch: 0, roll: 0, pv: 0, rv: 0, lx: 0, lz: 0, gear: 1, tag, driver: null, travel: [0, 0, 0, 0], bump: 0, lat: 0, pose: { model: of.model, color, rim: of.rim, wing: of.wing, decal: of.decal, charm: of.charm, x: 0, y: -50, z: 0, yaw: 0, pitch: 0, roll: 0, lift: 0, slopeF: 0, slopeR: 0, steer: 0, turned: [0, 0, 0, 0], travel: [0, 0, 0, 0], brake: 0, reverse: 0, hurt: [0, 0, 0, 0], level: 1, flap: 0 } } satisfies Car; });
  }
  /** The moment of a car that belongs on the screen: evenly running, for a driver as far ahead as the own car is. */
  when(c: Car, now: number) { return c.time.time(now) + (this.ahead ?? -DELAY); }
  /** The own car stands this many seconds after the last report. */
  drives(lead: number, now: number) { if (!this.frame) return; const a = clamp(this.frame.i * TICK + lead - this.server.time(now), -0.1, 0.42); this.ahead = this.ahead === null || Math.abs(a - this.ahead) > 0.25 ? a : this.ahead + (a - this.ahead) * 0.05; }
  /** Where the own car is drawn: between its last two steps, so the others belong there too. */
  shown(c: Car, now: number) { return this.when(c, now) - (this.ahead === null ? 0 : TICK); }
  receive(f: Frame, now: number) {
    this.server.hear(f.i, now); this.frame = f; this.at = now; this.phase = f.p; this.clock = f.c; const k = f.k, N = 12; this.cars.forEach((c, i) => {
      const step = f.n?.[i] ?? f.i, at = step * TICK, before = this.shown(c, now); if (!c.last || at > c.last.at + 1e-6) c.time.hear(step, now); const after = this.shown(c, now), o = i * N, b = Math.trunc(k[o + 6] / 1000), s: Sample = { at, x: k[o] / 100, z: k[o + 1] / 100, yaw: k[o + 2] / 1000, y: k[o + 3] / 100, vx: k[o + 4] / 20, vz: k[o + 5] / 20, steer: (k[o + 6] % 1000 - 100) / 100, slip: b / 9, rpm: k[o + 7] * 20, flags: k[o + 8], way: k[o + 9] / 10, place: Math.trunc(k[o + 10] / 100), lap: k[o + 10] % 100, damage: [0, 1, 2, 3].map(n => Math.trunc(k[o + 11] / 10 ** n) % 10 / 9) };
      // The car does not leave the place where it is drawn; what the report puts right is made good little by little.
      const old = c.last && c.path.at(before); c.last = s; c.path.add(s); if (!old) return; const g = c.path.at(after), dx = old.x - g.x + c.off.x, dz = old.z - g.z + c.off.z; if (Math.hypot(dx, dz) < 6) c.off = { x: dx, z: dz, yaw: wrap(old.yaw - g.yaw + c.off.yaw) }; else c.off = { x: 0, z: 0, yaw: 0 };
    });
  }
  dispose() { for (const c of this.cars) { c.tag.remove(); c.driver?.dispose(); c.driver?.object.removeFromParent(); } this.seats.removeFromParent(); }
}

/** Racing as the player meets it: rooms, the races that are seen, the own car, the cameras. The server decides everything that counts. */
export class Racing {
  rooms: Listed[] = []; room: RoomView | null = null; invite: Invite | null = null; paper: Paper | null = null; shout: Shout | null = null; me: { id: number; index: number } | null = null; readonly cockpit = new Cockpit(); readonly lens = new RaceLens(); readonly effects = new RaceEffects(); busy = false;
  private world: World | null = null; private readonly views = new Map<number, RaceView>(); private readonly waiting = new Map<number, LineUp>(); private racers: Racers | null = null; private own: OwnRacer | null = null; private spec: CarSpec | null = null; private state: OwnState | null = null; private told = 0; private counted = 9; private readonly voice: RaceVoice; private body: Character | null = null; private lastBlow = 0; private stuck = 0; private readonly group = new Group();
  constructor(private readonly links: Links) { this.cockpit.onView = () => { if (this.me) this.nextView(); }; this.voice = new RaceVoice(links.sound); links.place.object.add(this.effects.object, this.group); this.lens.mode = this.cockpit.taste.view; this.lens.shake = this.cockpit.taste.shake; }

  // ---- What the server tells ----------------------------------------------------------------------------------------
  receive(m: RacingMessage, now: number) {
    switch (m.t) {
      case 'races': this.rooms = m.rooms; break;
      case 'rroom': this.room = m.room; if (m.room) this.invite = null; break;
      case 'rinvite': this.invite = { room: m.room, from: m.from, track: m.track, at: now }; this.links.sound.chat(); break;
      case 'rin': void this.sit(m.id, m.i, m.spec); break;
      case 'rl': void this.line(m); return;
      case 'rf': { const v = this.views.get(m.id); if (!v) return; const was = v.phase; v.receive(m, now); if (this.me?.id === m.id) this.count(m, was, now); return; }
      case 'rm': { this.state = m; const v = this.me && this.views.get(this.me.id), held = !v || v.phase < PHASE.Run || m.rest > 0; if (this.own) { this.own.confirm(m, held); v?.drives(this.own.lead, now); } return; }
      case 're': this.happen(m.id, m.e, now); return;
      case 'rend': this.paper = m; this.links.sound.success(); break;
    }
    this.links.changed();
  }
  private async line(l: LineUp) {
    this.views.get(l.id)?.dispose(); this.views.delete(l.id); this.waiting.delete(l.id); if (!l.cars) return; this.waiting.set(l.id, l); this.world ??= await loadRacing(); if (this.waiting.get(l.id) !== l) return; this.waiting.delete(l.id);
    this.racers ??= (() => { const r = new Racers(this.world!.pack); this.group.add(r.object); return r; })(); const v = new RaceView(l, this.world.tracks.find(t => t.of.code === l.track)!, this.world, this.racers, this.links.labels); this.group.add(v.seats); this.views.set(l.id, v); if (this.me?.id === l.id) this.begin();
  }
  private async sit(id: number, index: number, spec: CarSpec | null) {
    const was = this.me; if (index < 0) { this.me = null; this.own = null; this.spec = null; this.state = null; this.shout = null; this.links.place.keep = null; this.cockpit.drop(); this.voice.close(); this.effects.clear(); this.body?.dispose(); this.body?.object.removeFromParent(); this.body = null; this.links.hud(null); if (was) this.links.seated(false); this.links.changed(); return; }
    this.me = { id, index }; this.spec = spec; this.paper = null; this.counted = 9; this.own = null; this.state = null; this.lens.cut(); this.links.seated(true); this.links.changed(); const v = this.views.get(id); if (v) this.begin();
  }
  /** The seat and the race are both known: the car can be driven. */
  private begin() {
    const v = this.views.get(this.me!.id)!; if (!this.spec || this.own) return; v.cars[this.me!.index].spec = this.spec; void this.links.place.prepare(v.line.track); this.voice.start();
    this.own = new OwnRacer(this.spec, v.track, v.line.wet, (x, z, back) => { const now = performance.now() / 1000; return v.cars.flatMap((c, i) => { if (i === this.me?.index || !c.last || Math.abs(c.last.x - x) > 24 || Math.abs(c.last.z - z) > 24) return []; return [{ car: c.spec, ...c.path.at(v.when(c, now) - back) }]; }); });
    const look = this.links.look(); if (look) { this.body = new Character(this.links.people, 'low'); void this.body.setLook(look).catch(() => {}); this.body.play('drive', 0); this.links.place.object.add(this.body.object); }
  }
  /** The word over the car after a blow. */ knock = ''; private bumped = -9;
  private count(f: Frame, was: number, now: number) { if (f.p === PHASE.Countdown) { const n = Math.ceil(-f.c); if (n !== this.counted && n <= 3 && n > 0) { this.counted = n; this.voice.light(false); this.say(String(n), '', now, 'count'); } } if (was === PHASE.Countdown && f.p === PHASE.Run) { this.voice.light(true); this.say('GO!', '', now, 'go'); navigator.vibrate?.(60); } }
  private say(text: string, sub: string, now: number, tone: Shout['tone']) { this.shout = { text, sub, at: now, tone }; this.links.changed(); }
  private happen(id: number, news: [string, number, number][], now: number) {
    const v = this.views.get(id); if (!v) return; const mine = this.me?.id === id ? this.me.index : -1; for (const [what, who, value] of news) {
      const c = v.cars[who], s = c?.last; if (what === 'crash' && s) { const e = this.links.earshot(s.x, s.z), near = who === mine ? 1 : Math.max(0, 1 - e.distance / 90); this.voice.crash(value, near * near); this.effects.crash(s.x, s.y, s.z, value, s.vx, s.vz); if (who === mine) { this.lens.hit(value); if (value > 2.5) navigator.vibrate?.(Math.min(140, 30 + value * 12)); } }
      else if (what === 'lap' && who === mine) this.say(clock(value), value === this.state?.best || !this.state?.best ? 'Vòng nhanh nhất' : `Vòng ${(this.state?.lap ?? 0) + 1}`, now, 'lap'); else if (what === 'finish') { if (who === mine) this.say(v.line.mode === 'drift' ? 'XONG!' : `HẠNG ${s?.place ?? '?'}`, clock(value), now, 'end'); this.links.place.cheer(1); } else if (what === 'over' && mine >= 0) this.links.place.cheer(1);
    }
  }
  /** The connection is gone or the player leaves: nothing of the race may stay. */
  clear() { for (const [, v] of this.views) v.dispose(); this.views.clear(); this.waiting.clear(); this.room = null; this.invite = null; this.paper = null; void this.sit(0, -1, null); }

  // ---- What the player wants ----------------------------------------------------------------------------------------
  private send(a: string, n = 0, text = '') { this.links.send({ t: 'rc', a, n, text }); }
  open(track: string, mode: RaceMode, car: string) { this.send('open', 0, `${track}:${mode}:${car}`); }
  join(room: number, car: string) { this.send('join', room, car); this.invite = null; this.links.changed(); }
  code(text: string, car: string) { this.send('code', 0, `${text}:${car}`); }
  decline() { this.invite = null; this.links.changed(); } pick(car: string) { this.send('car', 0, car); } ready(on: boolean) { this.send('ready', on ? 1 : 0); } set(what: string, n = 0) { this.send('set', n, what); } out(who: string) { this.send('out', 0, who); } ask(who: string) { this.send('invite', 0, who); } start() { this.paper = null; this.send('start'); this.links.changed(); } leave() { this.send('leave'); this.paper = null; } reset() { this.send('reset'); }
  close() { this.paper = null; this.links.changed(); }
  nextView() { this.lens.next(); this.cockpit.save({ view: this.lens.mode }); this.links.changed(); }
  taste(t: Partial<Cockpit['taste']>) { this.cockpit.save(t); this.lens.shake = this.cockpit.taste.shake; this.lens.mode = this.cockpit.taste.view; this.links.changed(); }
  key(code: string, down: boolean): boolean { if (!this.me) return false; if (this.cockpit.key(code, down)) return true; if (!down) return false; if (code === 'KeyR') this.reset(); else return false; return true; }
  /** How many gears the own car has. */ get gears() { return this.spec?.gears.length ?? 6; }
  get track() { return this.me ? this.views.get(this.me.id)?.track ?? null : null; }
  /** Where the player is while driving. */
  get where() { const v = this.me && this.views.get(this.me.id), c = v?.cars[this.me!.index], o = this.own?.ready ? this.own.view : null; return o ?? (c?.last ? { x: c.last.x, y: c.last.y, z: c.last.z, yaw: c.last.yaw } : null); }

  // ---- Every frame --------------------------------------------------------------------------------------------------
  update(now: number, dt: number, camera: PerspectiveCamera, linked: boolean) {
    if (this.knock && now - this.bumped > 0.8) { this.knock = ''; this.links.changed(); } if (this.shout && now - this.shout.at > (this.shout.tone === 'end' ? 3.4 : this.shout.tone === 'count' ? 0.95 : 1.7)) { this.shout = null; this.links.changed(); } if (this.invite && now - this.invite.at > 30) { this.invite = null; this.links.changed(); }
    const own = this.own, mine = this.me && this.views.get(this.me.id); if (own && linked) { this.cockpit.paused = this.busy; own.update(dt, s => this.cockpit.read(s, own.body.speed, this.links.touch), m => this.links.send(m)); if (own.body.blow > 1.2 && now - this.lastBlow > 0.25) { if (own.body.blow > 2.5 && now - this.bumped > 0.9) { this.bumped = now; this.knock = own.body.blow > 7 ? 'RẦM!' : 'CỘP!'; this.links.changed(); } this.lastBlow = now; this.lens.hit(own.body.blow * 0.5); } own.body.blow = 0; }
    const poses: Pose[] = [], heard: { car: string; rpm: number; load: number; gain: number; pan: number; pitch: number; far: number }[] = []; let loose = 0;
    for (const [id, v] of this.views) { const drives = this.me?.id === id; for (const [i, c] of v.cars.entries()) { if (!c.last) continue; const me = drives && i === this.me!.index && !!own?.ready; this.pose(v, c, me, now, dt, camera, i); poses.push(c.pose); if (me && v.track.of.kind === 'earth') loose = 1; else if (me && v.track.of.kind === 'asphalt' && Math.abs(own!.body.off) > v.track.of.half + 1.2) loose = 1; if (!me) { const e = drives ? { distance: Math.hypot(c.pose.x - own!.body.x, c.pose.z - own!.body.z), pan: this.links.earshot(c.pose.x, c.pose.z).pan } : this.links.earshot(c.pose.x, c.pose.z), g = Math.max(0, 1 - e.distance / 110) ** 2 * (drives ? 0.07 : 0.11); if (g > 0.002) { const dx = c.pose.x - camera.position.x, dz = c.pose.z - camera.position.z, l = Math.hypot(dx, dz) || 1, away = ((c.last.vx - (own?.body.vx ?? 0)) * dx + (c.last.vz - (own?.body.vz ?? 0)) * dz) / l; heard.push({ car: c.model.name, rpm: c.last.rpm, load: 0.7, gain: g, pan: e.pan, pitch: clamp(1 - away / 340, 0.75, 1.3), far: e.distance }); } } } }
    this.racers?.draw(poses); let at = 0; for (const [id, v] of this.views) for (const [i, c] of v.cars.entries()) if (c.last) this.driver(c, this.me?.id === id && i === this.me.index, Math.hypot(camera.position.x - c.pose.x, camera.position.z - c.pose.z), dt, this.racers?.bodies[at++]); this.effects.update(dt, innerHeight); heard.sort((a, b) => a.far - b.far); const b = own?.body; this.voice.update(b && this.me ? { car: b.car.code, rpm: b.rpm, load: b.boosts ? 1 : this.cockpit.taste.auto ? 0.7 : clamp(b.ax / 5 + 0.35, 0.05, 1), gain: 0.105, pan: 0, pitch: 1 } : null, heard, b ? Math.max(b.slip[0], b.slip[1], b.slip[2], b.slip[3]) : 0, b?.speed ?? 0, loose);
    if (own?.ready && mine) { const c = mine.cars[this.me!.index], p = c.pose; this.lens.update(dt, camera, { x: p.x, y: p.y - BASE, z: p.z, yaw: p.yaw, vx: own.body.vx, vz: own.body.vz, ax: own.body.ax, pitch: p.pitch - p.slopeF, roll: p.roll, eye: c.model.eye, hood: c.model.hood, length: c.spec.length, drift: own.body.drift, rough: loose }, mine.track); if (c.gear !== own.body.gear) { if (own.body.gear > c.gear && c.gear > 0) { this.voice.shift(own.body.rpm > own.body.car.redline * 0.8); if (own.body.rpm > own.body.car.redline * 0.8) this.pipes(c, false, own.body.vx, own.body.vz); } c.gear = own.body.gear; } if (now - this.told > 0.095) { this.told = now; this.links.hud(this.hud(mine, now)); } }
  }
  private pipes(c: Car, big: boolean, vx: number, vz: number) { const p = c.pose, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw); for (const [x, y, z] of c.model.pipes) this.effects.flame(p.x + sin * z + cos * x, p.y - BASE + y, p.z + cos * z - sin * x, vx, vz, big); }
  /** Puts one car where it belongs and lets its body move on its springs. */
  private pose(v: RaceView, c: Car, me: boolean, now: number, dt: number, camera: PerspectiveCamera, i: number) {
    const s = c.last!, p = c.pose, b = me ? this.own!.body : null, t = v.track; let g: { x: number; z: number; yaw: number; y: number }, vx: number, vz: number, px = 0, pz = 0; if (b) { g = this.own!.view; vx = b.vx; vz = b.vz; } else { const e = c.path.at(v.shown(c, now)), k = Math.exp(-dt * 6); px = e.ax; pz = e.az; c.off.x *= k; c.off.z *= k; c.off.yaw *= k; g = { x: e.x + c.off.x, z: e.z + c.off.z, yaw: e.yaw + c.off.yaw, y: e.y }; vx = e.vx; vz = e.vz; }
    const sin = Math.sin(g.yaw), cos = Math.cos(g.yaw), u = vx * sin + vz * cos, w = vz * sin - vx * cos, near = this.near(c, t, g.x, g.z), au = clamp(px * sin + pz * cos, -22, 16), aw = clamp(pz * sin - px * cos, -20, 20); c.ax += ((b ? b.ax : au) - c.ax) * Math.min(1, dt * (b ? 30 : 7)); c.lat += ((b ? b.ay : aw) - c.lat) * Math.min(1, dt * (b ? 30 : 7));
    // The slope under the wheels; every wheel finds its own ground.
    const m = c.model, L = m.axles[0] - m.axles[1], tx = t.tx[near.near], tz = t.tz[near.near], soft = m.name === 'dune' ? 2.4 : 1, h = [0, 0, 0, 0]; let mean = 0; if (t.of.hilly) { for (let k = 0; k < 4; k++) { const a = m.axles[k < 2 ? 0 : 1], q = (k % 2 ? 1 : -1) * m.track, ox = sin * a - cos * q, oz = cos * a + sin * q; h[k] = t.height(near.along + ox * tx + oz * tz, near.off - ox * tz + oz * tx); mean += h[k] / 4; } } const flies = b ? b.flies : !!(s.flags & BIT.Flies), y = b ? g.y : mean + (c.rise += ((flies ? Math.max(0, g.y - mean) : 0) - c.rise) * Math.min(1, dt * 18)), sf = (h[0] + h[1] - h[2] - h[3]) / 2 / L, sr = (h[1] + h[3] - h[0] - h[2]) / 2 / (2 * m.track); p.slopeF += ((flies ? p.slopeF * 0.9 : sf) - p.slopeF) * Math.min(1, dt * 14); p.slopeR += ((flies ? p.slopeR * 0.9 : -sr) - p.slopeR) * Math.min(1, dt * 14);
    // Springs and dampers: the nose dips under braking, the body leans out of a bend.
    const stiff = 150 / soft, damp = 15, aim = -clamp(c.ax, -14, 11) * 0.0030 * soft, lean = -clamp(c.lat, -15, 15) * 0.0032 * soft; for (let k = 0; k < 2; k++) { const q = dt / 2; c.pv += ((aim - c.pitch) * stiff - c.pv * damp) * q; c.pitch += c.pv * q; c.rv += ((lean - c.roll) * stiff - c.rv * damp) * q; c.roll += c.rv * q; } const speed = Math.hypot(vx, vz), shiver = speed > 2 ? (Math.sin(near.along * 1.7) + Math.sin(near.along * 2.9 + 1)) * 0.0011 * Math.min(1, speed / 20) * (t.of.kind === 'earth' ? 5 : 1) : 0;
    p.x = g.x; p.z = g.z; p.yaw = g.yaw; p.y = BASE + y + 0.02; p.pitch = c.pitch + shiver; p.roll = c.roll; p.lift = -0.012 * Math.min(1, speed / 60) + shiver * 2; const dir = b ? b.gear < 0 : !!(s.flags & BIT.Back), slip = b ? Math.max(b.slip[2], b.slip[3]) : s.slip, lock = b ? this.cockpitHand : false;
    p.steer = b ? b.steer : p.steer + (s.steer - p.steer) * Math.min(1, dt * 14); for (let k = 0; k < 4; k++) { const spin = k < 2 ? u : lock ? 0 : u * (1 + (c.ax > 0.5 ? Math.min(1.2, slip * 0.6) : 0)) + (c.ax > 1 && speed < 5 ? slip * 9 : 0); c.turned[k] = (c.turned[k] + spin / m.radius * dt) % (Math.PI * 200); const rest = t.of.hilly && !flies ? h[k] - (mean + (k < 2 ? 1 : -1) * p.slopeF * L / 2 + (k % 2 ? 1 : -1) * -p.slopeR * m.track) : 0, travel = flies ? -0.14 * soft * 0.6 : clamp(rest, -0.09 * soft, 0.07 * soft); c.travel[k] += (travel - c.travel[k]) * Math.min(1, dt * 22); }
    p.turned = c.turned; p.travel = c.travel; const braking = b ? this.cockpitBrake : !!(s.flags & BIT.Brake); p.brake += ((braking ? 1 : 0) - p.brake) * Math.min(1, dt * 20); p.reverse = dir ? 1 : 0; p.hurt = b ? b.damage : s.damage; p.flap += (((c.model.name === 'apex0' && (speed > 38 || braking && speed > 12)) ? 1 : 0) - p.flap) * Math.min(1, dt * 5);
    const far = Math.hypot(camera.position.x - g.x, camera.position.z - g.z); p.level = far < 17 ? 0 : 1; const kind = t.of.kind === 'earth' ? 'earth' : t.of.kind === 'asphalt' && Math.abs(near.off) > t.of.half + 1.2 ? 'turf' : 'road'; if (far < 130 && !flies) for (let k = 0; k < 4; k++) { const a = m.axles[k < 2 ? 0 : 1], q = (k % 2 ? 1 : -1) * m.track; const z = b ? b.slip[k] : k > 1 ? s.slip : 0; if (z > 0.2 || (kind !== 'road' && k > 1)) this.effects.tyre(`${i}:${k}:${v.line.id}`, g.x + sin * a - cos * q, y, g.z + cos * a + sin * q, z, vx, vz, kind, dt); else this.effects.tyre(`${i}:${k}:${v.line.id}`, g.x, y, g.z, 0, 0, 0, 'road', dt); }
    if (b ? b.boosts : s.flags & BIT.Boost) this.pipes(c, true, vx, vz); if (p.hurt[0] > 0.6 && far < 90) this.effects.fume(g.x + sin * m.hood[2], y + m.hood[1], g.z + cos * m.hood[2], vx, vz, dt); c.lx = g.x; c.lz = g.z; void w;
    this.name(c, me, camera, far);
  }
  private get cockpitHand() { return !!(this.cockpit.read_.flags & 1); } private get cockpitBrake() { const r = this.cockpit.read_; return this.own!.body.gear < 0 ? r.gas > 0 : r.brake > 0 || !!(r.flags & 1); }
  private near(c: Car, t: Track, x: number, z: number) { const n = Math.abs(c.lx - x) + Math.abs(c.lz - z) > 14 ? t.nearest(x, z) : c.bump, o = t.locate(x, z, n); c.bump = o.near; return { near: o.near, along: o.along, off: o.off }; }
  /** Somebody at the wheel, for the cars close by. */
  private driver(c: Car, me: boolean, far: number, dt: number, body: Matrix4 | undefined) {
    if (!body) return; const who = me ? this.body : c.driver; if (!me && !c.driver && far < 16 && [...this.views.values()].reduce((n, v) => n + v.cars.filter(q => q.driver).length, 0) < HELMET) { const look: CharacterLook = { gender: c.of.model % 2 ? 'male' : 'female', items: ['ao_polo-1', 'quan_jean-1', 'giay_the_thao-1', 'mu_luoi_trai-1'], appearance: { 'hair.style': 4 + c.of.color % 6, 'hair.dye': c.of.rim, 'face.eye_style': c.of.wing, 'skin.tone': 0.2 + c.of.color * 0.03 } }; const d = c.driver = new Character(this.links.people, 'low'); void d.setLook(look).catch(() => {}); d.play('drive', 0); this.links.place.object.add(d.object); }
    if (!who) return; const show = far < 22 && !(me && this.lens.mode > 0 && this.lens.mode < 4); who.object.visible = show; if (!show) return; who.setLod(far < 9 ? 1 : 2); who.update(dt); const [x, y, z] = c.model.driver, r: Rider = { matrix: SMALL.copy(body).multiply(SHRINK.makeTranslation(x, y + 0.02, z).scale(SIZE)), seat: [0, 0, 0], lean: c.model.lean * 0.7 }; sitInCar(who, r);
  }
  private name(c: Car, me: boolean, camera: PerspectiveCamera, far: number) { const tag = c.tag, on = !me && far < 75 && !!this.me; if (!on) { if (!tag.hidden) tag.hidden = true; return; } const q = AT.set(c.pose.x, c.pose.y + 1.75, c.pose.z).project(camera); tag.hidden = q.z > 1; if (!tag.hidden) tag.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px,${(1 - q.y) / 2 * innerHeight}px) translate(-50%,-100%)`; }
  private hud(v: RaceView, now: number): RaceHud {
    const b = this.own!.body, s = this.state!, me = v.cars[this.me!.index].last!, running = v.phase === PHASE.Run, clockNow = running ? v.clock + (now - v.at) : v.clock, order = v.cars.map((c, i) => ({ place: c.last?.place ?? i + 1, name: c.of.name, own: i === this.me!.index, gap: (c.last?.way ?? 0) - me.way, home: !!((c.last?.flags ?? 0) & BIT.Home) })).sort((a, c) => a.place - c.place);
    this.stuck = running && !s.done && b.speed < 1.5 && clockNow > 4 ? this.stuck + 0.1 : 0; const hint = s.wrong ? 'NGƯỢC CHIỀU' : this.stuck > 2.5 ? (this.links.touch ? 'Bấm ↺ để về giữa đường' : 'Bấm R để về giữa đường') : '';
    return { mode: v.line.mode, track: v.track, phase: v.phase, clock: clockNow, lap: s.lap, laps: v.line.laps, place: me.place, cars: v.cars.length, speed: Math.round(b.speed * 3.6), gear: b.gear, rpm: b.rpm, redline: b.car.redline, lapStart: s.at, best: s.best, score: s.score, chain: s.chain, wrong: s.wrong, done: s.done, rest: s.rest, boost: b.boost, tank: b.car.nitro, damage: [...b.damage], order, dots: v.cars.map((c, i) => ({ x: c.pose.x, z: c.pose.z, own: i === this.me!.index, color: LACQUER[c.of.color][1] })), view: this.lens.mode, manual: this.cockpit.taste.manual, drift: b.drift, hint };
  }
  get diagnostics() { return { me: this.me, ready: this.own?.ready ?? false, corrections: this.own?.corrections ?? 0, miss: this.own?.miss ?? 0, lead: this.own?.lead ?? 0, body: this.own ? { x: this.own.body.x, z: this.own.body.z, yaw: this.own.body.yaw, speed: this.own.body.speed, gear: this.own.body.gear, rpm: this.own.body.rpm, near: this.own.body.near, along: this.own.body.along, off: this.own.body.off, drift: this.own.body.drift, damage: [...this.own.body.damage] } : null, views: [...this.views.values()].map(v => ({ id: v.line.id, track: v.line.track, show: v.line.show, phase: v.phase, cars: v.cars.length })), state: this.state }; }
}
const SIZE = new Vector3(0.72, 0.72, 0.72), SMALL = new Matrix4(), SHRINK = new Matrix4(), AT = new Vector3();
/** Minutes, seconds and hundredths. */
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
