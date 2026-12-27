import { Group, type Material, Mesh, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { Character } from '../people/character';
import { MOTIONS } from '../people/motions';
import type { People } from '../people/people';
import { Ball } from './ball';
import { BALL, PITCH } from './field';
import type { Goals } from './goal';
import { thing } from './goods';
import { CONTACT } from './motions';
import { ACT, type Frame, type LineUp, type Listed, PHASE } from './protocol';
import { roll, type Rolling, TOUCHED } from './feet';
import { type Meeting, STEP, type Steps, turnTo } from './running';
import { shades } from './turf';

/** Height of the turf over the paving, seconds that are kept for a replay, and how far away footballers are drawn. */
const SLOWER = 0.24, SHINS = 0.27, TURF = 0.012, KEPT = 8, GONE = 95;
/** How far in the past a match is drawn: a little more than the time between two frames. */
const MEMORY = 6, SPARE = 0.012, MOST = 0.4, DELAY = { play: 0.1, watch: 0.21 }, BEAT = { play: 0.05, watch: 0.1 };
interface Shot { at: number; f: Frame }
interface Man { body: Character; look: string; of: Listed; ready: boolean; x: number; z: number; yaw: number; vx: number; vz: number; motion: string; act: number; skipped: number; stride: number; label: HTMLElement | null; bench: Mesh[]; /** A kick that is shown: seconds of the backswing, how far it has come, and since when the ball has gone. */ kick: { long: number; at: number; foot: number; what: number } | null; /** Where the ball was when the foot met it, seen from the player. */ spot: { x: number; y: number; z: number; way: number } }
/** What the player steers, already where the own keys have moved it. */
export interface Steered { index: number; x: number; z: number; yaw: number; vx: number; vz: number; act: number; /** What the feet do with the ball, and the ball itself: w says how much of the picture follows it. */ steps: Steps | null; ball: { x: number; y: number; z: number; w: number } | null; /** The own last kick, and whether the ball is at the own feet. */ shot: { n: number; ball: Rolling } | null; has: boolean }
/** Told of every step on the turf. */
export type MatchEar = (x: number, z: number, own: boolean, fast: boolean) => void;

/** Shows one pitch: ten footballers and a ball between the last two moments that the server has told. */
export class MatchView {
  readonly object = new Group(); readonly ball: Ball; readonly men: Man[] = []; line: LineUp | null = null; last: Frame | null = null;
  private shots: Shot[] = []; /** Every touch of the ball, and when it was made. */ private hits: { at: number; who: number; foot: number; what: number }[] = []; private free = 0; private readonly roll = new Quaternion(); private readonly axis = new Vector3(); private readonly was = new Vector3(); private readonly to = new Vector3(); private readonly hand = [new Vector3(), new Vector3()]; private queue: (() => Promise<void>)[] = []; private busy = false; private gone = false; /** Metres per second. */ ballSpeed = 0;
  constructor(private readonly people: People, readonly goals: Goals, readonly middle: { x: number; z: number }, readonly y: number, private readonly labels: HTMLElement, private readonly surface: Material, private readonly ear: MatchEar) { this.object.position.set(middle.x, y + TURF, middle.z); this.ball = new Ball('bong_tieu_chuan'); this.ball.visible = false; this.object.add(this.ball); }

  /** Who plays. Those who look the same as before stay. */
  setLine(l: LineUp) {
    this.line = l; this.shots = []; this.hits = []; this.last = null; this.ball.code = l.ball; const list = l.k ?? []; while (this.men.length > list.length) this.drop(this.men.pop()!); if (!l.k) { this.ball.visible = false; for (const s of shades.value) s.z = 0; return; }
    list.forEach((k, i) => {
      const look = JSON.stringify(k.look), old = this.men[i]; if (old && old.look === look) { old.of = k; old.body.number = k.number; this.name(old); this.lay(old, i); return; } if (old) this.drop(old);
      const m: Man = this.men[i] = { body: new Character(this.people, 'low'), look, of: k, ready: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, motion: 'idle', act: 0, skipped: 0, stride: 0, label: null, bench: [], kick: null, spot: { x: 0, y: BALL, z: 0.45, way: 0 } }; m.body.object.visible = false; this.name(m); this.lay(m, i);
      this.queue.push(async () => { if (this.men[i] !== m) return; m.body.number = k.number; await m.body.setLook(k.look); if (this.men[i] !== m) return; m.ready = true; this.object.add(m.body.object); });
    }); void this.work();
  }
  private async work() { if (this.busy) return; this.busy = true; for (let next; (next = this.queue.shift()) && !this.gone;) { try { await next(); } catch (e) { console.error('Could not show a footballer', e); } } this.busy = false; }
  private drop(m: Man) { m.body.dispose(); m.label?.remove(); for (const b of m.bench) b.removeFromParent(); }
  /** Only people have their name over their head; who the computer plays is known by the number. */
  private name(m: Man) { if (!m.of.key) { m.label?.remove(); m.label = null; return; } if (!m.label) { m.label = document.createElement('div'); m.label.className = 'tag'; m.label.append(document.createElement('b')); m.label.hidden = true; this.labels.append(m.label); } m.label.firstChild!.textContent = m.of.name; }
  /** Bottles and bags that people brought stand beside the pitch. */
  private lay(m: Man, i: number) { for (const b of m.bench) b.removeFromParent(); m.bench = m.of.bench.flatMap((code, k) => { const g = thing(code); if (!g) return []; const b = new Mesh(g, this.surface); b.castShadow = true; b.position.set((m.of.team ? 1 : -1) * (3 + (i % 5) * 1.3 + k * 0.45), 0, -PITCH.Width - 1.7); b.rotation.y = i * 1.7; this.object.add(b); return [b]; }); }

  receive(f: Frame, now: number, plays: boolean) {
    // Every moment belongs where the match has put it, however unevenly the network brings them. How late they come decides how far behind the picture stays.
    if (this.last && f.i <= this.last.i && this.last.i - f.i < 40) return; const known = this.last && f.i > this.last.i && f.i - this.last.i < 40; if (!known) { this.start = now - f.i * STEP; this.late = []; this.behind = NaN; if (this.last) { this.shots = []; this.hits = []; } }
    const at = this.stamp(f.i), late = this.late; late.push({ now, by: now - at }); while (late[0].now < now - MEMORY) late.shift();
    const p = this.shots.at(-1); if (p?.f.u && f.u && p.f.u[0] !== f.u[0]) { this.hits.push({ at: Math.max(p.at, at - STEP), who: f.u[1], foot: f.u[2], what: f.u[3] }); while (this.hits[0].at < at - KEPT) this.hits.shift(); }
    this.shots.push({ at, f }); while (this.shots.length > 2 && this.shots[0].at < at - KEPT) this.shots.shift(); this.last = f; const least = plays ? BEAT.play : BEAT.watch, by = late.map(l => l.by).sort((x, y) => x - y); this.goal = by[Math.min(by.length - 1, Math.floor(by.length * 0.99))] + least + SPARE; if (this.goal - by[0] > MOST) this.goal = by[0] + MOST; if (Number.isNaN(this.behind)) this.behind = this.goal + 0.06;
  }
  private start = 0; private late: { now: number; by: number }[] = []; private behind = NaN; private goal = 0;
  /** When a step of the match was, on the clock of the page. */
  stamp(i: number) { return this.start + i * STEP; }
  /** Lets the picture fall back or catch up when the network changes, so slowly that nobody sees it. */
  settle(dt: number) { const off = this.goal - this.behind; this.behind += Math.abs(off) > 1 ? off : Math.max(-0.04 * dt, Math.min(off, dt * Math.max(0.12, Math.min(0.9, off * 2 - 0.1)))); }
  /** How far in the past the match is drawn. */
  delay(plays: boolean) { return Number.isNaN(this.behind) ? DELAY[plays ? 'play' : 'watch'] : this.behind; }
  get empty() { return !this.last || !this.line?.k; }
  /** The two moments around a point in time. */
  private around(at: number): [Frame, Frame, number, number] | null { const s = this.shots; if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i].at > at) i--;
    // A moment that is overdue: everything goes on for a little as it went, instead of standing still.
    if (i === s.length - 1 && i > 0 && at > s[i].at) { const a = s[i - 1], b = s[i], span = b.at - a.at, calm = a.f.u?.[0] === b.f.u?.[0] && a.f.g === b.f.g && !b.f.h; if (calm && span < 0.16) return [a.f, b.f, 1 + Math.min(0.15, at - b.at) / span, span]; }
    const a = s[i], b = s[i + 1] ?? a, span = b.at - a.at; return [a.f, b.f, span > 0 ? Math.min(1, Math.max(0, (at - a.at) / span)) : 0, span]; }

  /** What the feet of somebody do around a moment. The next moments are known already, so a foot can be on its way before the ball is touched. */
  private steps(i: number, at: number, a: Frame, from: number): Steps | null {
    let next: Meeting | null = null, last: Meeting | null = null; for (const h of this.hits) { if (h.who !== i) continue; const t = h.at - at; if (t > 0) { if (t < 0.3) next = { t, foot: h.foot, what: h.what }; break; } if (t > -0.5) last = { t: -t, foot: h.foot, what: h.what }; }
    const v = a.v; if (v && v[0] === i) { const yaw = v[3] ? Math.atan2(v[4], v[5]) : undefined; if (!next) next = { t: Math.max(0.01, v[1] / 100 - (at - from)), foot: v[2], what: v[3], yaw }; else if (next.what && v[3]) next.yaw = yaw; } return next || last ? { next, last } : null;
  }
  /** Leads the feet to the ball. A kick is shown so that its foot is at the ball in the very moment in which the ball leaves. */
  private feet(m: Man, s: Steps | null, dt: number, act: number, speed: number): boolean {
    const b = m.body, f = b.foot, next = s?.next ?? null, last = s?.last ?? null, size = b.size, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), p = this.ball.position; f.w = 0; b.pin = null; const kicks = (e: Meeting | null) => !!e && (e.what === TOUCHED.Pass || e.what === TOUCHED.Shoot);
    if (act !== ACT.Run && act !== ACT.Pass && act !== ACT.Shoot && act !== ACT.Trap && act !== ACT.Feint || !s) { m.kick = null; return false; }
    // The place of the ball seen from the player: x to the own left, z ahead.
    const look = () => { const dx = p.x - m.x, dz = p.z - m.z; m.spot.x = dx * cos - dz * sin; m.spot.z = dx * sin + dz * cos; m.spot.y = p.y; };
    if (kicks(next)) { const e = next!, tc = CONTACT[e.what === TOUCHED.Shoot ? 'shoot' : 'pass'], k = m.kick; if (!k || k.at > tc) m.kick = { long: Math.max(0.05, Math.min(tc, e.t)), at: 0, foot: e.foot, what: e.what }; const n = m.kick!; n.at = Math.max(n.at, tc * Math.max(0, 1 - e.t / n.long)); look(); if (e.yaw !== undefined) m.spot.way = turnTo(m.yaw, e.yaw); this.lead(m, e.foot, 1 - Math.min(1, e.t / 0.075), e.what, size); }
    else if (last && kicks(last) && last.t < 0.5 && !(next && next.t < 0.1)) { const tc = CONTACT[last.what === TOUCHED.Shoot ? 'shoot' : 'pass']; m.kick ??= { long: tc, at: tc, foot: last.foot, what: last.what }; m.kick.at = tc + last.t; if (last.yaw !== undefined && last.t < 0.05) m.spot.way = turnTo(m.yaw, last.yaw); this.lead(m, last.foot, 1 - (last.t - 0.02) / 0.07, last.what, size); }
    else {
      m.kick = null; const near = next && next.what === TOUCHED.Lead && next.t < 0.13 ? 1 - next.t / 0.13 : 0, after = last && last.what === TOUCHED.Lead && last.t < 0.1 ? 1 - (last.t - 0.02) / 0.08 : 0;
      if (near >= after && near > 0) { look(); m.spot.way = Math.atan2(m.spot.x - 0.06 * next!.foot, m.spot.z); this.lead(m, next!.foot, near, 0, size); } else if (after > 0) this.lead(m, last!.foot, after, 0, size);
      // The stride is stretched or shortened a little so that this foot comes forward when it is needed.
      if (next && next.t < 0.6 && speed > 0.6) { const long = speed > 5.1 ? 2.07 : speed > 2.3 ? 1.39 : 0.71, turns = speed / long / size.y * next.t, want = next.foot > 0 ? 0 : 0.5; let off = want - (b.cycle + turns); off -= Math.round(off); this.hurry = Math.max(0.65, Math.min(1.5, 1 + off / Math.max(0.12, turns))); }
    }
    if (m.kick && m.kick.at > CONTACT.long[m.kick.what === TOUCHED.Shoot ? 'shoot' : 'pass']) m.kick = null; void dt; return !!m.kick;
  }
  private hurry = 1;
  /** Puts the ankle behind the ball: the toes for a touch in running, the inside of the foot for a pass, the instep for a shot. */
  private lead(m: Man, foot: number, w: number, what: number, size: { y: number }) {
    const f = m.body.foot, { x, y, z, way } = m.spot, tall = size.y, gap = BALL + (what === TOUCHED.Shoot ? 0.075 : what === TOUCHED.Pass ? 0.05 : 0.1) * tall, e = Math.max(0, Math.min(1, w)), out = what === TOUCHED.Pass ? 0.95 : 0; f.side = foot > 0 ? 1 : -1; f.w = e * e * (3 - 2 * e);
    f.x = x - Math.sin(way) * gap; f.z = z - Math.cos(way) * gap; f.y = Math.max(0.085 * tall, y - BALL + (what === TOUCHED.Shoot ? 0.13 : 0.1) * tall); f.pitch = what === TOUCHED.Shoot ? 0.55 : 0.05; f.yaw = Math.max(-1.1, Math.min(1.3, way * f.side + out));
  }

  /** at: which moment to show. own: who is steered here, or null. eye: decides how much detail is worth it. */
  update(at: number, dt: number, camera: PerspectiveCamera, own: Steered | null, big: number, replay: boolean) {
    const far = Math.hypot(camera.position.x - this.middle.x, camera.position.z - this.middle.z); this.object.visible = far < GONE + 20; const q = this.around(at); if (!q || !this.line?.k || !this.object.visible) { this.ball.visible = false; for (const m of this.men) if (m.label) m.label.hidden = true; return; } const [a, b, t, span] = q, still = dt <= 0, from = at - t * span; if (a.h !== 1) this.moveBall(a, b, dt < 0.04 && this.hits.some(h => h.what > 0 && h.at <= at && h.at > at - dt && Math.abs(h.at - from) < 0.01) ? 0 : t, dt, own, at);   // the picture of a kick shows the touch itself
   
    this.men.forEach((m, i) => {
      if (!m.ready || a.k.length <= i * 5 || b.k.length <= i * 5) return; const k = i * 5, mine = own?.index === i ? own : null, ax = a.k[k] / 100, az = a.k[k + 1] / 100, bx = b.k[k] / 100, bz = b.k[k + 1] / 100, leap = Math.hypot(bx - ax, bz - az) > 1.6;
      const x = mine ? mine.x : leap ? bx : ax + (bx - ax) * t, z = mine ? mine.z : leap ? bz : az + (bz - az) * t, want = mine ? mine.yaw : a.k[k + 2] / 100 + turnTo(a.k[k + 2] / 100, b.k[k + 2] / 100) * t, vx = mine ? mine.vx : span > 0 && !leap ? (bx - ax) / span : 0, vz = mine ? mine.vz : span > 0 && !leap ? (bz - az) / span : 0;
      const soft = 1 - Math.exp(-dt * 12); m.vx += (vx - m.vx) * soft; m.vz += (vz - m.vz) * soft; m.x = x; m.z = z; m.yaw += turnTo(m.yaw, want) * (mine ? 1 : 1 - Math.exp(-dt * 18)); const speed = Math.hypot(m.vx, m.vz), code = a.k[k + 3], act = mine ? mine.act : code >> 1, holds = a.h === 1 && a.c === i;
      const o = m.body.object; o.visible = true; o.position.set(x, 0, z); o.rotation.set(0, m.yaw, 0); const kicked = this.feet(m, mine ? mine.steps : this.steps(i, at, a, from), dt, act, speed); this.move(m, act, (code & 1) === 1, speed, holds, kicked); const away = Math.hypot(camera.position.x - this.middle.x - x, camera.position.y - this.y, camera.position.z - this.middle.z - z);
      m.body.setLod(away < 7 * big ? 0 : away < 34 * big ? 1 : 2, false, away < 45); const bp = this.ball.position, toBall = turnTo(m.yaw, Math.atan2(bp.x - x, bp.z - z)); m.body.look = Math.abs(toBall) < 1.7 && !holds ? { yaw: toBall, pitch: 0.08 } : null;
      m.skipped += dt; if (still || away < 30 || m.skipped > 0.045) { m.body.update(m.skipped); m.skipped = 0; }
      if (speed > 1.2 && !replay && act === ACT.Run) { m.stride += dt * speed / (speed > 5 ? 1.35 : 0.95); if (m.stride >= 1) { m.stride %= 1; this.ear(x, z, !!mine, speed > 5.2); } }
    });
    if (a.h === 1) this.moveBall(a, b, t, dt, own, at); this.shade(); this.tag(camera, replay, own?.index ?? -1);
  }
  /** Chooses the movement of the body for what somebody does. */
  private move(m: Man, act: number, right: boolean, speed: number, holds: boolean, kicked: boolean) {
    const b = m.body, keeper = m.of.role === 0; let name: string; const hurry = this.hurry; this.hurry = 1;
    // A kick is over when the leg is down again, whatever the server still calls it; a ball is stopped by the foot that is led to it.
    if (act === ACT.Pass || act === ACT.Shoot || act === ACT.Trap) act = ACT.Run; if (kicked) { const k = m.kick!; name = (k.what === TOUCHED.Shoot ? 'shoot' : 'pass') + (k.foot > 0 ? 'Left' : ''); b.pin = k.at; act = ACT.Shoot; } else
    switch (act) {
      case ACT.Header: name = 'header'; break; case ACT.Slide: name = 'slide'; break; case ACT.Tackle: name = 'tackle'; break; case ACT.Feint: name = 'feint'; break; case ACT.Throw: name = 'throwBall'; break;
      // Left and right of the diver, seen from the way they face.
      case ACT.Dive: name = (right ? 1 : -1) * -Math.sin(m.yaw) > 0 ? 'diveLeft' : 'diveRight'; break;
      case ACT.Fallen: name = m.act === ACT.Slide || m.act === ACT.Dive ? 'getup' : m.motion === 'getup' ? 'getup' : 'fallen'; break;
      case ACT.Cheer: name = speed > 1 ? 'cheerRun' : (m.of.number + m.of.role) % 2 ? 'cheerJump' : 'celebrate'; break; case ACT.Sad: name = 'dismay'; break;
      default: name = holds ? speed > 0.5 ? 'holdRun' : 'holdBall' : speed > 5.1 ? 'sprint' : speed > 2.3 ? 'jog' : speed > 0.35 ? 'walk' : keeper ? 'guard' : 'idle';
    }
    if (!MOTIONS[name]) name = 'idle'; if (name !== m.motion) { b.play(name, act === ACT.Run ? 0.14 : 0.07); m.motion = name; } else if (act !== m.act && act !== ACT.Run && !kicked) b.again(); m.act = act; const natural = b.natural(name); b.setRate(natural ? Math.min(1.7, Math.max(0.6, speed / natural)) * hurry : 1);
  }
  private moveBall(a: Frame, b: Frame, t: number, dt: number, own: Steered | null, at: number) {
    const p = this.ball.position, to = this.to; this.was.copy(p); const fresh = !this.ball.visible; this.ball.visible = true; const leap = Math.hypot(b.b[0] - a.b[0], b.b[2] - a.b[2]) > 320; if (leap) to.set(b.b[0], b.b[1], b.b[2]).divideScalar(100); else to.set(a.b[0] + (b.b[0] - a.b[0]) * t, a.b[1] + (b.b[1] - a.b[1]) * t, a.b[2] + (b.b[2] - a.b[2]) * t).divideScalar(100); to.y = Math.max(BALL, to.y);
    const holder = a.h === 1 && b.h === 1 && a.c >= 0 ? this.men[a.c] : null;
    if (holder?.ready) { holder.body.object.updateMatrixWorld(true); holder.body.palm(1, this.hand[0]); holder.body.palm(-1, this.hand[1]); to.copy(this.hand[0]).add(this.hand[1]).multiplyScalar(0.5).sub(this.object.position); to.x += Math.sin(holder.yaw) * 0.04; to.z += Math.cos(holder.yaw) * 0.04; this.free = 0; }
    else if (this.fly(at, dt, own, to)) { /* on its way after the own kick */ }
    // At the own feet the ball is where the own keys have brought it. It is an object of its own: nothing here pulls it towards anybody.
    else if (own?.ball) { const { x, y, z, w } = own.ball; to.x += (x - to.x) * w; to.y += (y - to.y) * w; to.z += (z - to.z) * w; to.y = Math.max(BALL, to.y); const ox = to.x - own.x, oz = to.z - own.z, l = Math.hypot(ox, oz); if (l < SHINS && l > 1e-4 && to.y < 0.6) { to.x = own.x + ox / l * SHINS; to.z = own.z + oz / l * SHINS; } /* a correction does not take it through the legs */ }
    this.free += dt; if (dt <= 0 || fresh || p.distanceTo(to) > 5 || this.free > 0.25) p.copy(to); else p.lerp(to, 1 - Math.exp(-dt * (holder ? 24 : 40)));
    if (dt <= 0) return; const dx = p.x - this.was.x, dz = p.z - this.was.z, way = Math.hypot(dx, dz); this.ballSpeed = way > 3 ? 0 : p.distanceTo(this.was) / dt; if (holder) return;
    if (p.y < BALL + 0.05) { if (way > 1e-4 && way < 3) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.set(dz / way, 0, -dx / way), way / BALL)); } else { this.axis.set(a.b[3], a.b[4], a.b[5]).divideScalar(10); const spin = this.axis.length(); if (spin > 0.1) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.divideScalar(spin), Math.min(0.9, spin * dt))); } this.ball.quaternion.normalize();
  }
  /**
   * The own kick is seen at once, but the server's moments of it come a little later. Until they have caught up the ball flies along one and the same way, a little
   * slower than it really is and always equally so: it must never be seen to hang in the air. u: seconds of the flight that are shown.
   */
  private flight: { n: number; u: number; at: number; way: Rolling[]; hit: number; off: Vector3; since: number; set: boolean } | null = null; private flown = 0;
  private fly(at: number, dt: number, own: Steered | null, to: Vector3): boolean {
    const shot = own?.shot; if (!own || !shot) { this.flight = null; this.flown = 0; return false; }
    if (shot.n !== this.flown) { this.flown = shot.n; const way = [shot.ball]; for (let k = 0; k < 40; k++) way.push(roll(way[k], STEP)); this.flight = { n: shot.n, u: -dt, at, way, hit: NaN, off: new Vector3(), since: 0, set: false }; }
    const f = this.flight; if (!f) return false; f.since += dt; if (own.has) { this.flight = null; return false; }
    if (Number.isNaN(f.hit)) for (const h of this.hits) if (h.who === own.index && h.what > 0 && h.at > f.at - 0.25) { f.hit = h.at; break; }
    // How far the picture is ahead of the server's moments; as long as nothing is known, about as far as usual.
    const known = !Number.isNaN(f.hit), ahead = known ? f.u + dt - (at - f.hit) : 1; f.u += dt * (1 - Math.min(SLOWER, Math.max(0, ahead) / 0.25)); if (known && ahead < 0.002 || !known && f.since > 1) { this.flight = null; return false; }
    const i = Math.min(f.way.length - 2, Math.floor(Math.max(0, f.u) / STEP)), t = Math.min(1, Math.max(0, f.u) / STEP - i), a = f.way[i], b = f.way[i + 1]; to.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    // The server's way is the true one: the difference at the same moment of the flight is taken over softly, a post or a pair of hands at once.
    if (known) { const last = this.shots.at(-1)!.at - f.hit, u = Math.min(f.u, last); if (u >= 0) { const q = this.around(f.hit + u)!, [c, d, w] = q, j = Math.min(f.way.length - 2, Math.floor(u / STEP)), e = Math.min(1, u / STEP - j), g = f.way[j], h = f.way[j + 1]; this.axis.set((c.b[0] + (d.b[0] - c.b[0]) * w) / 100 - g.x - (h.x - g.x) * e, (c.b[1] + (d.b[1] - c.b[1]) * w) / 100 - g.y - (h.y - g.y) * e, (c.b[2] + (d.b[2] - c.b[2]) * w) / 100 - g.z - (h.z - g.z) * e); 
      // A ball that is only further along the same way left a moment earlier or later than was thought: that is put right in the time and not in the place.
      const vx = (h.x - g.x) / STEP, vz = (h.z - g.z) / STEP, v = Math.hypot(vx, vz), along = v > 2 ? (this.axis.x * vx + this.axis.z * vz) / v : 0; if (!f.set && u > 0.02 && Math.abs(along) < 2.5) { f.set = true; f.hit -= along / v; } else if (f.set) { if (f.u <= last && f.off.distanceTo(this.axis) > 0.9) f.off.copy(this.axis); else f.off.lerp(this.axis, 1 - Math.exp(-dt * 6)); } } }
    to.add(f.off); to.y = Math.max(BALL, to.y); return true;
  }
  /** Soft darkness under everybody, drawn by the turf itself. */
  private shade() { const list = shades.value, o = this.object.position; let n = 0; const b = this.ball.position; list[n++].set(o.x + b.x, o.z + b.z, BALL * 1.1, b.y - BALL); for (const m of this.men) if (n < list.length && m.ready) list[n++].set(o.x + m.x, o.z + m.z, 0.3, 0); for (; n < list.length; n++) list[n].z = 0; }
  private tag(camera: PerspectiveCamera, hide: boolean, own: number) { this.men.forEach((m, i) => { const l = m.label; if (!l) return; const p = this.axis.set(m.x, m.body.height + 0.2, m.z).add(this.object.position), far = camera.position.distanceTo(p); p.project(camera); l.hidden = hide || i === own || !m.ready || far > 45 || p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05; if (!l.hidden) l.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; }); }
  get phase() { return this.last?.g ?? PHASE.Ready; }
  dispose() { this.gone = true; for (const m of this.men) this.drop(m); this.men.length = 0; this.ball.dispose(); for (const s of shades.value) s.z = 0; this.object.removeFromParent(); }
}
