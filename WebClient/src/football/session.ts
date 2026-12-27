import { type Material, type PerspectiveCamera, Vector3 } from 'three';
import type { People } from '../people/people';
import type { Sound } from '../game/audio';
import { Effects } from './effects';
import { BALL, LIFT, PITCH } from './field';
import { Folk } from './folk';
import { TEAM_HUES, teamColor } from './kit';
import { type LensMode, MatchLens } from './lens';
import type { Court, CourtMode, SportsPlace } from './place';
import { ACT, type FootballMessage, type Frame, type Happening, type LineUp, type Order, PHASE, RESTART, type RoomView, type Strike, TOUCH } from './protocol';
import type { Rolling, Swing } from './feet';
import { OwnRunner, type Runner, STEP, turnTo } from './running';
import { MatchView, type Steered } from './view';

/** Seconds a button is held for the hardest kick, and up to which a pass stays short. */
const FULL = 0.85, SHORT = 0.28, AUTO = 'realm.football.auto';
/** When the goal is shown again after it fell, and how much of what led to it. */
const REPLAY = { from: 1.25, before: 2.2, after: 0.5 };
export type Button = 'shoot' | 'pass' | 'skill' | 'switch';
export interface Dot { x: number; z: number; team: 0 | 1; own: boolean }
/** Everything the picture over a match shows, ten times a second. */
export interface MatchHud {
  pitch: number; mode: LineUp['mode']; free: boolean; hues: [number, number]; score: [number, number]; left: number; phase: number; restart: (typeof RESTART)[number]; side: number; taker: boolean; takerName: string; team: 0 | 1; keeper: boolean; name: string; number: number;
  /** Has the ball; holds it in the hands; the own team has it. */ carrying: boolean; held: boolean; attacking: boolean; breath: number; rest: number; charge: { what: 'shoot' | 'pass'; power: number } | null; spots: Frame['o']; dots: Dot[]; ball: { x: number; z: number }; replay: boolean; lens: LensMode; /** Seen with the own goal at the bottom or left. */ way: 1 | -1; /** The camera looks along the pitch, from the own goal to the other. */ along: boolean;
}
/** Something large and short in the middle of the picture. */
export interface Shout { text: string; sub: string; color: string; big: boolean; at: number }
export interface Ended { match: string; xp: number }
export interface Invite { pitch: number; from: string; mode: CourtMode; at: number }
interface Links { send(m: object): void; number(): number; people: People; labels: HTMLElement; surface: Material; place: SportsPlace; sound: Sound; earshot(x: number, z: number): { distance: number; pan: number }; /** Where players and passers-by are. */ around(): readonly { x: number; z: number }[]; changed(): void; hud(h: MatchHud | null): void; left(): void }
interface Due { i: number; at: number; pitch: number; news: Happening[]; strikes: Strike[] }

/** Football as the player meets it: rooms, both pitches as they are seen, the own footballer, the buttons and the camera. The server decides everything that counts. */
export class Football {
  courts: Court[] = []; room: RoomView | null = null; invite: Invite | null = null; me: { pitch: number; index: number } | null = null; shout: Shout | null = null; ended: Ended | null = null; readonly lens = new MatchLens();
  private readonly views: (MatchView | null)[] = [null, null]; private readonly effects: (Effects | null)[] = [null, null]; private readonly runner = new OwnRunner(); private due: Due[] = []; private told = 0; private charge: { what: 'shoot' | 'pass'; at: number; yaw: number | null } | null = null; private wish = { x: 0, z: 0, pace: 0 }; private deed: { act: number; until: number } | null = null; private goalAt: number[] = [0, 0]; private roar = 0; private readonly at = new Vector3(); private now = 0;
  private readonly folk: Folk;
  constructor(private readonly links: Links) { this.folk = new Folk(links.people, links.place.sports, links.place.base); links.place.object.parent?.add(this.folk.object); this.runner.launch = (s, aim, ball, r) => this.launch(s, aim, ball, r); }

  // ---- What the server tells -------------------------------------------------------------------------------------------
  receive(m: FootballMessage, now: number) {
    switch (m.t) {
      case 'courts': this.courts = m.courts; this.links.place.show(m.courts); break;
      case 'froom': this.room = m.room; if (m.room) this.invite = null; break;
      case 'finvite': this.invite = { pitch: m.pitch, from: m.from, mode: m.mode, at: now }; this.links.sound.chat(); break;
      case 'fin': this.seat(m.p, m.i); break;
      case 'fl': this.lineUp(m); return;
      case 'f': { const v = this.views[m.p]; if (!v) return; const was = v.last; v.receive(m, now, this.me?.pitch === m.p); if (m.g === PHASE.Goal && was && was.g !== PHASE.Goal) this.goalAt[m.p] = v.stamp(m.i); return; }
      case 'fm': if (this.me) { const v = this.views[this.me.pitch], f = v?.last; this.runner.open = !!v?.line?.free; this.runner.carrying = f?.c === this.me.index && !f.h; this.runner.held = f?.c === this.me.index && !!f.h; this.runner.confirm(m.q, m.s, m.a, m.r, m.free, m.b); } return;
      case 'fe': this.due.push({ i: m.i, at: now, pitch: m.p, news: m.e, strikes: m.h }); return;
      case 'fend': this.ended = { match: m.match, xp: m.xp }; break;
    }
    this.links.changed();
  }
  private seat(pitch: number, index: number) {
    const was = this.me; this.charge = null; this.deed = null; this.me = pitch < 0 ? null : { pitch, index }; if (!this.me) { this.shout = null; this.links.place.playing = false; this.links.hud(null); if (was) this.links.left(); return; }
    this.runner.begin(); if (was?.pitch !== pitch) { this.ended = null; this.lens.cut(); this.links.place.playing = true; this.send({ a: 'auto', n: this.follows ? 1 : 0 }); }
  }
  private lineUp(l: LineUp) {
    let v = this.views[l.p]; if (!l.k) { v?.dispose(); this.effects[l.p]?.dispose(); this.views[l.p] = this.effects[l.p] = null; return; }
    if (!v) { const { place, people, labels, surface } = this.links, [x, z] = place.sports.pitches[l.p], y = place.base + LIFT, p = l.p; v = this.views[p] = new MatchView(people, place.goals[p], { x, z }, y, labels, surface, (sx, sz, own, fast) => this.step(p, sx, sz, own, fast)); const e = this.effects[p] = new Effects(); e.object.position.copy(v.object.position); place.object.parent?.add(v.object, e.object); }
    v.setLine(l);
  }
  /** The connection is gone or the player leaves: nothing of the match may stay. */
  clear() { for (const k of [0, 1]) { this.views[k]?.dispose(); this.effects[k]?.dispose(); this.views[k] = this.effects[k] = null; } const played = !!this.me; this.me = null; this.room = null; this.invite = null; this.shout = null; this.charge = null; this.due = []; this.links.place.playing = false; this.links.sound.crowd(0); if (played) { this.links.hud(null); this.links.left(); } this.links.changed(); }

  // ---- What the player wants -------------------------------------------------------------------------------------------
  private send(m: { a: string; n?: number; text?: string; power?: number; x?: number; z?: number; curl?: number; q?: number }) { this.links.send({ t: 'fb', ...m }); }
  open(pitch: number, mode: CourtMode) { this.send({ a: 'open', n: pitch, text: mode }); }
  join(pitch: number) { this.send({ a: 'join', n: pitch }); this.invite = null; this.links.changed(); }
  decline() { this.invite = null; this.links.changed(); }
  leave() { this.send({ a: 'leave' }); }
  take(place: number) { this.send({ a: 'place', n: place }); }
  ready(on: boolean) { this.send({ a: 'ready', n: on ? 1 : 0 }); }
  set(what: string, n = 0) { this.send({ a: 'set', text: what, n }); }
  out(place: number) { this.send({ a: 'out', n: place }); }
  ask(character: string) { this.send({ a: 'invite', text: character }); }
  start() { this.ended = null; this.send({ a: 'start' }); }
  dressed() { if (this.room) this.send({ a: 'kit' }); }
  seen() { this.ended = null; this.links.changed(); }
  /** Whether the controls go over to a team-mate who gets the ball. */
  get follows() { return localStorage.getItem(AUTO) !== '0'; }
  set follows(on: boolean) { localStorage.setItem(AUTO, on ? '1' : '0'); this.send({ a: 'auto', n: on ? 1 : 0 }); this.links.changed(); }

  private get view() { return this.me ? this.views[this.me.pitch] : null; }
  /** Whether the own footballer has the ball or is about to play it in. */
  private get onBall() { const f = this.view?.last; return !!f && !!this.me && (f.c === this.me.index || f.g === PHASE.Ready && f.w === this.me.index); }
  press(b: Button) {
    if (!this.me) return; navigator.vibrate?.(8); if (b === 'switch') { this.send({ a: 'switch' }); return; } if (b === 'skill') { this.kick('skill', 0.5, 0); return; }
    // Away from the ball a button acts at once: a tackle, a call for the ball or a shot at one that comes along.
    if (!this.onBall) { this.kick(b, 0.6, 0); return; } this.charge = { what: b, at: this.now, yaw: this.wish.pace ? Math.atan2(this.wish.x, this.wish.z) : null };
  }
  release(b: Button) {
    const c = this.charge; if (!c || c.what !== b) return; this.charge = null; const held = this.now - c.at, power = Math.min(1, 0.22 + 0.78 * held / FULL), end = this.wish.pace ? Math.atan2(this.wish.x, this.wish.z) : null, bend = c.yaw !== null && end !== null ? turnTo(c.yaw, end) : 0;
    this.kick(b === 'pass' ? held < SHORT ? 'pass' : 'long' : 'shoot', power, b === 'shoot' && Math.abs(bend) > 0.2 ? Math.max(-1, Math.min(1, bend)) : 0);
  }
  private kick(what: Order, power: number, curl: number) {
    const w = this.wish, on = w.pace ? 1 : 0, f = this.view?.last, mine = f?.c === this.me?.index; this.send({ a: what, power: Math.round(power * 100) / 100, x: Math.round(w.x * on * 100) / 100, z: Math.round(w.z * on * 100) / 100, curl: Math.round(curl * 100) / 100, q: this.runner.next });
    // The leg swings at once, and the ball leaves when the foot is there; how exactly, the server says.
    if (what === 'skill') return; if (mine && f?.h) { this.deed = { act: ACT.Throw, until: this.now + 0.3 }; return; } if (f?.g === PHASE.Play) this.runner.kick({ what: what === 'shoot' ? 2 : what === 'long' ? 1 : 0, power, aim: [w.x * on, w.z * on], curl });
  }
  /** How a kick sends the ball, as Match.Pass and Match.Shoot do it, only without the small mistakes that the server adds. */
  private launch(s: Swing, aim: readonly [number, number], b: Rolling, r: Runner): { v: [number, number, number]; spin: [number, number, number] } {
    const v = this.view, me = v?.men[this.me?.index ?? -1], team = me?.of.team ?? 0, keep = (n: number, m: number) => Math.min(m, Math.max(-m, n));
    if (s.what === 2) {
      const gx = (team ? -1 : 1) * PITCH.Length, dx = gx - b.x, dz = -b.z, l = Math.hypot(dx, dz) || 1, uz = dz / l; if ((aim[0] * dx + aim[1] * dz) / l < 0.35 || l > 26) { const p = 9 + 15 * s.power, up = 0.12 + 0.4 * s.power; return { v: [aim[0] * p * Math.cos(up), p * Math.sin(up), aim[1] * p * Math.cos(up)], spin: [0, 0, 0] }; }
      const stick = Math.hypot(...s.aim) < 0.2 ? 0 : s.aim[1], z = Math.max(-0.92, Math.min(0.92, stick ? (aim[1] - uz) * 2.6 + Math.sign(stick) * Math.min(0.75, Math.abs(stick)) : 0)) * (PITCH.Goal - 0.2), y = 0.25 + 2.05 * s.power ** 2.1, wz = z - b.z, far = Math.hypot(dx, wz), speed = 12.5 + 13.5 * s.power, t = far / speed * (1 + far * 0.0068), spin = s.curl * 42, bend = 0.5 * 0.0055 * spin * speed * t * t, nx = dx / far, nz = wz / far, ax = dx - nz * bend, az = wz + nx * bend, k = Math.hypot(ax, az);
      return { v: [ax / k * speed, (y - b.y) / t + 9.81 / 2 * t, az / k * speed], spin: [az / k * 6, spin, -ax / k * 6] };
    }
    const high = s.what === 1; let to: { x: number; z: number; vx: number; vz: number } | null = null, best = 9; v?.men.forEach((m, i) => { if (i === this.me!.index || m.of.team !== team) return; const dx = m.x - r.x, dz = m.z - r.z, l = Math.hypot(dx, dz); if (l < 1.2) return; const angle = Math.acos(Math.max(-1, Math.min(1, (dx * aim[0] + dz * aim[1]) / l))), q = angle + (high ? Math.max(0, 9 - l) * 0.05 : l * 0.012); if (angle < 0.75 && q < best) { best = q; to = m; } });
    const mate = to as { x: number; z: number; vx: number; vz: number } | null, reach = high ? 10 + 14 * s.power : 5 + 11 * s.power; let gx = mate ? mate.x : b.x + aim[0] * reach, gz = mate ? mate.z : b.z + aim[1] * reach; if (mate) for (let i = 0; i < 2; i++) { const t = Math.min(1.1, Math.hypot(gx - b.x, gz - b.z) / (high ? 9 : 9.5)); gx = mate.x + mate.vx * t; gz = mate.z + mate.vz * t; }
    gx = keep(gx, PITCH.Length - 0.6) - b.x; gz = keep(gz, PITCH.Width - 0.6) - b.z; const l = Math.hypot(gx, gz) || 1, far = Math.max(1.5, l), nx = gx / l, nz = gz / l; if (high) { const up = 0.72, p = Math.sqrt(far * 9.81 / Math.sin(2 * up)) * (1 + far * 0.0042); return { v: [nx * p * Math.cos(up), p * Math.sin(up), nz * p * Math.cos(up)], spin: [nz * -9, 0, nx * 9] }; }
    const p = Math.sqrt(30 + 6.5 * far) + 2.2 * s.power, q = p / BALL * 0.6; return { v: [nx * p, 0.35, nz * p], spin: [nz * q, 0, -nx * q] };
  }

  // ---- Every frame -----------------------------------------------------------------------------------------------------
  /** Steers the own footballer. Returns where they are in the world. */
  steer(dt: number, wish: { x: number; z: number; pace: number }, linked: boolean) { this.wish = wish; if (linked) this.runner.update(dt, wish, this.links.number, i => this.links.send({ t: 'i', ...i })); const r = this.runner.view, m = this.links.place.sports.pitches[this.me!.pitch]; return { x: m[0] + r.x, z: m[1] + r.z, yaw: r.yaw }; }
  update(now: number, dt: number, camera: PerspectiveCamera, big: number) {
    this.now = now; for (let k = this.due.length - 1; k >= 0; k--) if (this.ripe(this.due[k], now)) { const [d] = this.due.splice(k, 1); this.happen(d, now); } if (this.invite && now - this.invite.at > 30) { this.invite = null; this.links.changed(); }
    if (this.charge && !this.onBall) this.charge = null; if (this.deed && now > this.deed.until) this.deed = null; if (this.shout && now - this.shout.at > (this.shout.big ? 3.2 : 1.6)) { this.shout = null; this.links.changed(); } let busy = 0;
    // The nearer pitch comes last, for the soft shadows on the turf belong to one of them.
    const order = [0, 1].sort((a, b) => this.away(b, camera) - this.away(a, camera)); for (const p of order) {
      const v = this.views[p], e = this.effects[p]; if (!v || !e || v.empty) continue; v.settle(dt); const plays = this.me?.pitch === p, since = v.phase === PHASE.Goal ? now - v.delay(plays) - this.goalAt[p] : 0, replay = plays && since > REPLAY.from, r = this.runner.view, own: Steered | null = plays && this.runner.ready && !replay ? { index: this.me!.index, x: r.x, z: r.z, yaw: r.yaw, vx: r.vx, vz: r.vz, act: this.deed?.act ?? this.runner.act, steps: this.runner.steps, ball: this.runner.ball, shot: this.runner.shot, has: (this.runner.play?.has ?? 0) > 0 } : null;
      const at = replay ? Math.min(this.goalAt[p] - REPLAY.before + (since - REPLAY.from) * 0.95, this.goalAt[p] + REPLAY.after) : now - v.delay(plays); v.update(at, dt, camera, own, big, replay); e.update(dt, v.ball.position, v.ballSpeed); busy = Math.max(busy, plays ? 1 : Math.max(0, 1 - this.away(p, camera) / 60));
      if (plays) { this.signs(v, e, own, now); this.film(v, camera, dt, replay); this.links.place.lookInto(p, camera.position); if (now - this.told > 0.095) { this.told = now; this.links.hud(this.hud(v, now, replay)); } } else e.signs(null, null, null, '#fff', now);
    }
    this.folk.update(now, dt, camera, big, this.links.around(), p => { const v = this.views[p]; return v && !v.empty ? { x: v.middle.x + v.ball.position.x, z: v.middle.z + v.ball.position.z } : null; }); this.roar = Math.max(0, this.roar - dt * 0.35); this.links.sound.crowd(busy * (0.35 + 0.65 * this.roar));
  }
  private away(p: number, camera: PerspectiveCamera) { const [x, z] = this.links.place.sports.pitches[p]; return Math.max(0, Math.hypot(camera.position.x - x, camera.position.z - z) - 18); }
  private film(v: MatchView, camera: PerspectiveCamera, dt: number, replay: boolean) { const m = v.men[this.me!.index]; if (!m) return; const side = m.of.team === 0 ? 1 : -1; this.lens.update(dt, camera, { ball: v.ball.position, own: { x: m.x, z: m.z }, way: side, phase: v.phase, replay: replay ? (v.last!.b[0] > 0 ? 1 : -1) : null, over: v.phase === PHASE.Over }, { x: v.middle.x, y: v.y, z: v.middle.z }); }
  /** Who would be steered next: the team-mate nearest to the ball. */
  private signs(v: MatchView, e: Effects, own: Steered | null, now: number) {
    const f = v.last!, me = v.men[this.me!.index]; if (!own || !me || v.phase === PHASE.Over || v.phase === PHASE.Goal) { e.signs(null, null, null, '#fff', now); return; } const b = v.ball.position, pale = v.line!.hues[me.of.team] === 6;
    let next: { x: number; z: number } | null = null; if (!v.line!.free && f.c !== own.index) { let near = 99; v.men.forEach((m, i) => { const d = Math.hypot(m.x - b.x, m.z - b.z); if (i !== own.index && m.of.team === me.of.team && m.of.role !== 0 && !f.k[i * 5 + 4] && d < near) { near = d; next = m; } }); }
    const aims = this.onBall, power = this.charge ? Math.min(1, (now - this.charge.at) / FULL) : 0; e.signs({ x: own.x, z: own.z, tall: me.body.height }, next, aims ? { yaw: this.wish.pace ? Math.atan2(this.wish.x, this.wish.z) : own.yaw, power } : null, pale ? '#ffd66b' : '#ffffff', now);
  }
  private hud(v: MatchView, now: number, replay: boolean): MatchHud {
    const f = v.last!, l = v.line!, i = this.me!.index, me = l.k![i] ?? l.k![0], c = f.c >= 0 ? l.k![f.c] : null; return { pitch: this.me!.pitch, mode: l.mode, free: l.free, hues: l.hues, score: f.s, left: f.l, phase: f.g, restart: RESTART[f.n], side: f.d, taker: f.w === i, takerName: f.w >= 0 ? l.k![f.w]?.name ?? '' : '', team: me.team, keeper: me.role === 0, name: me.name, number: me.number, carrying: f.c === i, held: f.c === i && !!f.h, attacking: !!c && c.team === me.team, breath: this.runner.view.breath, rest: this.runner.rest, charge: this.charge && { what: this.charge.what, power: Math.min(1, (now - this.charge.at) / FULL) }, spots: f.o, dots: v.men.map((m, k) => ({ x: m.x, z: m.z, team: m.of.team, own: k === i })), ball: { x: v.ball.position.x, z: v.ball.position.z }, replay, lens: this.lens.mode, way: me.team === 0 ? 1 : -1, along: this.lens.along };
  }

  // ---- What is heard and seen of it ------------------------------------------------------------------------------------
  private ear(p: number, x: number, z: number) { const [mx, mz] = this.links.place.sports.pitches[p]; return this.me?.pitch === p ? { distance: 4 + Math.hypot(x - this.runner.view.x, z - this.runner.view.z) * 0.35, pan: this.links.earshot(mx + x, mz + z).pan } : this.links.earshot(mx + x, mz + z); }
  private step(p: number, x: number, z: number, own: boolean, fast: boolean) { if (own) this.links.sound.turfStep(fast ? 0.12 : 0.08, 0); else { const s = this.ear(p, x, z); if (s.distance < 14) this.links.sound.turfStep(0.05 * (1 - s.distance / 14), s.pan); } if (fast) this.effects[p]?.puff(x, z, own ? 3 : 2); }
  /** What happened is heard when it is seen. */
  private ripe(d: Due, now: number) { const v = this.views[d.pitch]; return !v || v.empty ? now > d.at + 0.1 : now - v.delay(this.me?.pitch === d.pitch) >= v.stamp(d.i) - STEP || now > d.at + 1; }
  private happen({ pitch: p, news, strikes }: Due, now: number) {
    const v = this.views[p], e = this.effects[p]; if (!v || !e) return; const plays = this.me?.pitch === p, sound = this.links.sound;
    for (const [touch, force, x, y, z] of strikes) {
      const s = this.ear(p, x, z), near = Math.max(0, 1 - s.distance / 60) ** 1.4; if (touch === TOUCH.Kick || touch === TOUCH.Header) { sound.kick(near * Math.min(1, 0.25 + force / 22), s.pan); if (touch === TOUCH.Kick && force > 8) e.puff(x, z, force * 0.6); } else if (touch === TOUCH.Turf) { if (force > 1.2) sound.bounce(near * Math.min(1, force / 9), s.pan); if (force > 3) e.puff(x, z, force * 0.7); } else if (touch === TOUCH.Post) { sound.post(near, s.pan); if (plays) { navigator.vibrate?.(40); this.roar = Math.max(this.roar, 0.7); } } else if (touch === TOUCH.Fence) sound.fence(near * Math.min(1, force / 12), s.pan); else if (touch === TOUCH.Net) { sound.net(near, s.pan); v.goals.strike(x, y, z, Math.sign(x) * force, 0.4, (z - v.ball.position.z) * 2); } else sound.bounce(near * 0.7, s.pan);
    }
    const line = v.line, near = Math.max(0, 1 - this.ear(p, 0, 0).distance / 70); if (!line?.k) return; const who = (i: number) => line.k![i]?.name ?? '', color = (team: number) => teamColor(line.hues[team]), say = (text: string, sub = '', team = -1, big = false) => { if (plays) { this.shout = { text, sub, color: team < 0 ? '#ffffff' : color(team), big, at: now }; this.links.changed(); } };
    for (const [what, team, i, by] of news) switch (what) {
      case 'goal': case 'own': { const side = v.last ? Math.sign(v.last.b[0]) || 1 : 1; e.cheer(side * (PITCH.Length - 2), 0, [color(team), `#${TEAM_HUES[line.hues[team]].trim}`, '#ffd66b', '#ffffff']); this.roar = 1; this.folk.cheer(p, now); sound.cheer(near); if (!line.free) sound.whistle(near, 'goal'); if (plays) navigator.vibrate?.([60, 50, 120]); if (line.free) say('VÀO!', who(i), team, true); else say(what === 'own' ? 'PHẢN LƯỚI' : 'VÀO!', what === 'own' ? who(i) : by >= 0 && by !== i ? `${who(i)}, ${who(by)} kiến tạo` : who(i), team, true); break; }
      case 'KickOff': say('Giao bóng', '', team); break; case 'KickIn': sound.whistle(near, 'short'); say('Đá biên', who(i), team); break; case 'Corner': sound.whistle(near, 'short'); say('Phạt góc', who(i), team); break; case 'Clearance': say('Phát bóng', who(i), team); break; case 'FreeKick': say('Đá phạt', who(i), team); break; case 'Penalty': say('PHẠT ĐỀN', who(i), team, true); break;
      case 'play': if (v.last?.n === 0 && !line.free) sound.whistle(near, 'start'); break; case 'foul': sound.whistle(near, 'foul'); if (plays && (i === this.me!.index || by === this.me!.index)) navigator.vibrate?.(80); break;
      case 'save': this.roar = Math.max(this.roar, 0.8); sound.gasp(near); say('Cản phá!', who(i), team); break; case 'shot': this.roar = Math.max(this.roar, 0.45); break;
      case 'slide': { const m = v.men[i]; if (m) e.puff(m.x, m.z, 9, Math.sin(m.yaw) * 6, Math.cos(m.yaw) * 6); sound.slide(near); break; }
      case 'shootout': say('LUÂN LƯU', 'Mỗi đội năm lượt', -1, true); sound.whistle(near, 'end'); break; case 'scored': sound.cheer(near * 0.8); this.roar = 1; say('VÀO!', who(i), team, true); break; case 'missed': sound.gasp(near); say('Hỏng rồi!', who(i), team, true); break;
      case 'over': sound.whistle(near, 'end'); this.roar = 1; this.folk.cheer(p, now, 6); if (team >= 0) { sound.cheer(near); e.cheer(0, 0, [color(team), '#ffd66b', '#ffffff']); } if (plays) { const mine = line.k[this.me!.index]?.team; say(team < 0 ? 'HÒA' : team === mine ? 'CHIẾN THẮNG' : 'HẾT GIỜ', team < 0 ? '' : `Đội áo ${TEAM_HUES[line.hues[team]].name.toLowerCase()} thắng`, team, true); } break;
    }
  }
  /** Where the ball of a pitch is, for tests and helpers. */
  ballAt(p: number) { const v = this.views[p]; return v ? this.at.copy(v.ball.position).setY(v.ball.position.y - BALL) : null; }
  get diagnostics() { const v = this.view; return { me: this.me, own: this.runner.view, frame: v?.last ?? null, men: v?.men.map(m => ({ x: m.x, z: m.z, ready: m.ready, motion: m.motion })) ?? [], ball: v ? { ...v.ball.position } : null, phase: v?.phase ?? null }; }
}
