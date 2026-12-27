import { Group, type Material, Mesh, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { Character } from '../people/character';
import { MOTIONS } from '../people/motions';
import type { People } from '../people/people';
import { Ball } from './ball';
import { BALL, PITCH } from './field';
import type { Goals } from './goal';
import { thing } from './goods';
import { KICK } from './motions';
import { ACT, CONTACT, type Frame, type LineUp, type Listed, PHASE } from './protocol';
import { turnTo } from './running';
import { shades } from './turf';

/** Height of the turf over the paving, seconds that are kept for a replay, and how far away footballers are drawn. */
const TURF = 0.012, KEPT = 8, GONE = 95;
/** How far in the past a match is drawn: a little more than the time between two frames. */
const DELAY = { play: 0.1, watch: 0.21 }, BEAT = { play: 0.05, watch: 0.1 };
interface Shot { at: number; f: Frame }
/** The way of the ball: where it was, and every moment a foot changed it. */
interface Place { at: number; x: number; y: number; z: number; spin: readonly [number, number, number] }
/** How long a ball flies on without news. */
const LATE = 0.12;
interface Meeting { at: number; who: number; foot: 1 | -1; kind: number; x: number; z: number }
/** One kick as it is drawn. t: second of the movement; hit: when the foot is at the ball, once that is known. */
interface Kick { t: number; foot: 1 | -1; shot: boolean; hit: number | null; x: number; y: number; z: number }
interface Man { body: Character; look: string; of: Listed; ready: boolean; x: number; z: number; yaw: number; vx: number; vz: number; motion: string; act: number; skipped: number; stride: number; kick: Kick | null; push: 1 | -1 | 0; label: HTMLElement | null; bench: Mesh[] }
/** What the player steers, already where the own keys have moved it. */
export interface Steered { index: number; x: number; z: number; yaw: number; vx: number; vz: number; act: number; /** The ball at the feet, or null, and when a foot meets it: seconds from now. */ ball: { x: number; z: number } | null; steps: { in: number; foot: number }[] }
/** Told of every step on the turf. */
export type MatchEar = (x: number, z: number, own: boolean, fast: boolean) => void;

/** Shows one pitch: ten footballers and a ball between the last two moments that the server has told. */
export class MatchView {
  readonly object = new Group(); readonly ball: Ball; readonly men: Man[] = []; line: LineUp | null = null; last: Frame | null = null;
  private shots: Shot[] = []; private way: Place[] = []; private meetings: Meeting[] = []; private met = -1; private readonly off = new Vector3(); private ledBefore = false; private kicked = false; private clock = 0; private readonly roll = new Quaternion(); private readonly axis = new Vector3(); private readonly was = new Vector3(); private readonly to = new Vector3(); private readonly hand = [new Vector3(), new Vector3()]; private queue: (() => Promise<void>)[] = []; private busy = false; private gone = false; /** Metres per second. */ ballSpeed = 0;
  constructor(private readonly people: People, readonly goals: Goals, readonly middle: { x: number; z: number }, readonly y: number, private readonly labels: HTMLElement, private readonly surface: Material, private readonly ear: MatchEar) { this.object.position.set(middle.x, y + TURF, middle.z); this.ball = new Ball('bong_tieu_chuan'); this.ball.visible = false; this.object.add(this.ball); }

  /** Who plays. Those who look the same as before stay. */
  setLine(l: LineUp) {
    this.line = l; this.shots = []; this.way = []; this.meetings = []; this.met = -1; this.last = null; this.ball.code = l.ball; const list = l.k ?? []; while (this.men.length > list.length) this.drop(this.men.pop()!); if (!l.k) { this.ball.visible = false; for (const s of shades.value) s.z = 0; return; }
    list.forEach((k, i) => {
      const look = JSON.stringify(k.look), old = this.men[i]; if (old && old.look === look) { old.of = k; old.body.number = k.number; this.name(old); this.lay(old, i); return; } if (old) this.drop(old);
      const m: Man = this.men[i] = { body: new Character(this.people, 'low'), look, of: k, ready: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, motion: 'idle', act: 0, skipped: 0, stride: 0, kick: null, push: 0, label: null, bench: [] }; m.body.object.visible = false; this.name(m); this.lay(m, i);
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
    // Moments come unevenly through the network; they are laid out evenly and only slowly follow the clock.
    const beat = plays ? BEAT.play : BEAT.watch, late = now - (this.clock + beat); this.clock = Math.abs(late) > 0.35 ? now : this.clock + beat + late * 0.12; this.shots.push({ at: this.clock, f }); while (this.shots.length > 2 && this.shots[0].at < now - KEPT) this.shots.shift(); this.last = f; this.follow(f);
  }
  /** Puts the moment of a touch between the two frames around it, so that the ball sets off exactly then and there. */
  private follow(f: Frame) {
    const at = this.clock, [count, who, foot, kind, ago, x, y, z] = f.u, spin = [f.b[3] / 10, f.b[4] / 10, f.b[5] / 10] as const, before = this.way.at(-1)?.at ?? -1;
    if (count !== this.met) { const known = this.met >= 0; this.met = count; if (known && ago < 300) { const then = Math.max(before, at - ago / 1000); this.meetings.push({ at: then, who, foot: foot > 0 ? 1 : -1, kind, x: x / 100, z: z / 100 }); if (then > before + 0.004 && then < at - 0.004) this.way.push({ at: then, x: x / 100, y: y / 100, z: z / 100, spin }); } }
    this.way.push({ at, x: f.b[0] / 100, y: f.b[1] / 100, z: f.b[2] / 100, spin }); while (this.way.length > 2 && this.way[0].at < at - KEPT) this.way.shift(); while (this.meetings.length && this.meetings[0].at < at - KEPT) this.meetings.shift();
  }
  delay(plays: boolean) { return plays ? DELAY.play : DELAY.watch; }
  get empty() { return !this.last || !this.line?.k; }
  /** The two moments around a point in time. */
  private around(at: number): [Frame, Frame, number, number] | null { const s = this.shots; if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const a = s[i], b = s[i + 1] ?? a, span = b.at - a.at; return [a.f, b.f, span > 0 ? Math.min(1, Math.max(0, (at - a.at) / span)) : 0, span]; }

  /** at: which moment to show. own: who is steered here, or null. eye: decides how much detail is worth it. */
  update(at: number, dt: number, camera: PerspectiveCamera, own: Steered | null, big: number, replay: boolean) {
    const far = Math.hypot(camera.position.x - this.middle.x, camera.position.z - this.middle.z); this.object.visible = far < GONE + 20; const q = this.around(at); if (!q || !this.line?.k || !this.object.visible) { this.ball.visible = false; for (const m of this.men) if (m.label) m.label.hidden = true; return; } const [a, b, t, span] = q, still = dt <= 0, held = a.h === 1 && b.h === 1; if (!held) this.moveBall(a, b, at, dt, own);
    this.men.forEach((m, i) => {
      if (!m.ready || a.k.length <= i * 5 || b.k.length <= i * 5) return; const k = i * 5, mine = own?.index === i ? own : null, ax = a.k[k] / 100, az = a.k[k + 1] / 100, bx = b.k[k] / 100, bz = b.k[k + 1] / 100, leap = Math.hypot(bx - ax, bz - az) > 1.6;
      const x = mine ? mine.x : leap ? bx : ax + (bx - ax) * t, z = mine ? mine.z : leap ? bz : az + (bz - az) * t, want = mine ? mine.yaw : a.k[k + 2] / 100 + turnTo(a.k[k + 2] / 100, b.k[k + 2] / 100) * t, vx = mine ? mine.vx : span > 0 && !leap ? (bx - ax) / span : 0, vz = mine ? mine.vz : span > 0 && !leap ? (bz - az) / span : 0;
      const soft = 1 - Math.exp(-dt * 12); m.vx += (vx - m.vx) * soft; m.vz += (vz - m.vz) * soft; m.x = x; m.z = z; m.yaw += turnTo(m.yaw, want) * (mine ? 1 : 1 - Math.exp(-dt * 18)); const speed = Math.hypot(m.vx, m.vz), code = a.k[k + 3], act = mine ? mine.act : code >> 1, holds = a.h === 1 && a.c === i;
      const o = m.body.object; o.visible = true; o.position.set(x, 0, z); o.rotation.set(0, m.yaw, 0); this.move(m, act, (code & 1) === 1, speed, holds, this.kicking(m, i, act, at, dt)); this.dribble(m, i, at, dt, mine); const away = Math.hypot(camera.position.x - this.middle.x - x, camera.position.y - this.y, camera.position.z - this.middle.z - z);
      m.body.setLod(away < 7 * big ? 0 : away < 34 * big ? 1 : 2, false, away < 45); const bp = this.ball.position, toBall = turnTo(m.yaw, Math.atan2(bp.x - x, bp.z - z)); m.body.look = Math.abs(toBall) < 1.7 && !holds ? { yaw: toBall, pitch: 0.08 } : null;
      m.skipped += dt; if (still || away < 30 || m.skipped > 0.045) { m.body.update(m.skipped); m.skipped = 0; }
      if (speed > 1.2 && !replay && act === ACT.Run) { m.stride += dt * speed / (speed > 5 ? 1.35 : 0.95); if (m.stride >= 1) { m.stride %= 1; this.ear(x, z, !!mine, speed > 5.2); } }
    });
    if (held) this.moveBall(a, b, at, dt, own); this.shade(); this.tag(camera, replay, own?.index ?? -1);
  }
  /** The ball as somebody sees it: to the left, up, ahead. */
  private seen(m: Man) { const p = this.ball.position, dx = p.x - m.x, dz = p.z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw); return { x: dx * c - dz * s, y: p.y, z: dx * s + dz * c }; }
  /** Puts the foot behind the ball. The ankle stays a foot and half a ball away from its middle. */
  private reach(m: Man, side: 1 | -1, b: { x: number; y: number; z: number }, share: number, pitch: number) {
    const hip = side * 0.06, dx = b.x - hip, dz = Math.max(0.05, b.z), l = Math.hypot(dx, dz), back = BALL + 0.07; m.body.foot = { side, x: b.x - dx / l * back, y: Math.min(0.7, Math.max(0.09, b.y - BALL + 0.1)), z: b.z - dz / l * back, share, pitch, yaw: Math.max(-0.7, Math.min(0.7, Math.atan2(dx, dz) * side)) };
  }
  /** Runs the clock of a kick: back at once, then waiting, then forward so that the foot is there when the ball sets off. */
  private kicking(m: Man, i: number, act: number, at: number, dt: number): Kick | null {
    m.body.foot = null; let hit: Meeting | null = null; for (const q of this.meetings) if (q.who === i && (q.kind === CONTACT.Pass || q.kind === CONTACT.Shot) && q.at < at + 0.13 && q.at > at - 0.34) hit = q;
    const swings = act === ACT.Pass || act === ACT.Shoot; if (!hit && !swings || act === ACT.Slide || act === ACT.Dive || act === ACT.Fallen || act === ACT.Header) return m.kick = null; const b = this.seen(m);
    let k = m.kick; if (!k || k.hit !== null && !hit && k.hit > at || k.hit !== null && hit && Math.abs(k.hit - hit.at) > 0.01) k = m.kick = { t: 0, foot: b.x > 0.05 ? 1 : -1, shot: hit ? hit.kind === CONTACT.Shot : act === ACT.Shoot, hit: null, ...b };
    if (hit) { k.hit = hit.at; if (hit.at > at) k.foot = hit.foot; k.shot = hit.kind === CONTACT.Shot; } if (k.hit === null) { k.t = Math.min(KICK.back, k.t + dt); return k; }
    const until = k.hit - at; k.t = until > 0 ? Math.max(Math.min(k.t, KICK.back), KICK.hit - until) : KICK.hit - until; if (until > -0.004) Object.assign(k, b);
    const share = until > 0 ? 1 - until / 0.085 : 1 + until / 0.07; if (share > 0) this.reach(m, k.foot, k, share * share * (3 - 2 * share), k.shot ? 0.55 : 0.1); return k;
  }
  /** Little touches on the run: the foot that is on its way forward goes to the ball. */
  private dribble(m: Man, i: number, at: number, dt: number, mine: Steered | null) {
    if (m.kick) { m.push = 0; return; } let near = 9, foot = 0; if (mine?.ball) { for (const s of mine.steps) if (Math.abs(s.in) < Math.abs(near)) { near = s.in; foot = s.foot; } } else for (const q of this.meetings) if (q.who === i && q.kind <= CONTACT.Trap && Math.abs(q.at - at) < Math.abs(near)) { near = q.at - at; foot = q.foot; }
    if (near > 0.13 || near < -0.1) { m.push = 0; return; } const b = this.seen(m), u = m.body.stride; if (Math.hypot(b.x, b.z) > 1.15 || b.y > 0.75) return;
    // One foot after the other, unless the ball lies well to one side. The left foot lands at 0 and the right one at a half; the steps hurry or wait a little for it.
    if (!m.push) m.push = Math.abs(b.x) > 0.17 ? b.x > 0 ? 1 : -1 : foot > 0 ? 1 : -1;
    if (u !== null && near > 0) { const want = (m.push > 0 ? 0.95 : 0.45) - near * 2.4, gap = ((want - u) % 1 + 1.5) % 1 - 0.5; m.body.nudge(Math.max(-1.6, Math.min(2.6, gap / Math.max(near, dt))) * dt); }
    const share = near > 0 ? 1 - near / 0.12 : 1 + near / 0.09; if (share > 0) this.reach(m, m.push, b, share * share * (3 - 2 * share), 0.25);
  }
  /** Chooses the movement of the body for what somebody does. */
  private move(m: Man, act: number, right: boolean, speed: number, holds: boolean, kick: Kick | null) {
    const b = m.body, keeper = m.of.role === 0; let name: string; if (kick) { name = (kick.shot ? 'shoot' : 'pass') + (kick.foot > 0 ? 'L' : ''); if (name !== m.motion) { b.play(name, 0.08); m.motion = name; } m.act = act; b.seek(kick.t); return; }
    switch (act) {
      case ACT.Header: name = 'header'; break; case ACT.Slide: name = 'slide'; break; case ACT.Tackle: name = 'tackle'; break; case ACT.Feint: name = 'feint'; break; case ACT.Throw: name = 'throwBall'; break;
      // Left and right of the diver, seen from the way they face.
      case ACT.Dive: name = (right ? 1 : -1) * -Math.sin(m.yaw) > 0 ? 'diveLeft' : 'diveRight'; break;
      case ACT.Fallen: name = m.act === ACT.Slide || m.act === ACT.Dive ? 'getup' : m.motion === 'getup' ? 'getup' : 'fallen'; break;
      case ACT.Cheer: name = speed > 1 ? 'cheerRun' : (m.of.number + m.of.role) % 2 ? 'cheerJump' : 'celebrate'; break; case ACT.Sad: name = 'dismay'; break;
      default: name = holds ? speed > 0.5 ? 'holdRun' : 'holdBall' : speed > 5.1 ? 'sprint' : speed > 2.3 ? 'jog' : speed > 0.35 ? 'walk' : keeper ? 'guard' : 'idle';
    }
    if (!MOTIONS[name]) name = 'idle'; if (name !== m.motion) { b.play(name, act === ACT.Run ? 0.14 : 0.07); m.motion = name; } else if (act !== m.act && act !== ACT.Run) b.again(); m.act = act; const natural = b.natural(name); b.setRate(natural ? Math.min(1.7, Math.max(0.6, speed / natural)) : 1);
  }
  /** The ball rolls and flies by itself; at the own feet it is shown where the own keys have already brought it. */
  private moveBall(a: Frame, b: Frame, at: number, dt: number, own: Steered | null) {
    const p = this.ball.position, to = this.to, w = this.way; this.was.copy(p); const fresh = !this.ball.visible; this.ball.visible = true; let i = w.length - 1; while (i > 0 && w[i].at > at) i--; const c = w[i], d = w[i + 1] ?? c; if (!c) return; const span = d.at - c.at, t = span > 0 && Math.hypot(d.x - c.x, d.z - c.z) < 3.2 ? Math.min(1, Math.max(0, (at - c.at) / span)) : 1; to.set(c.x + (d.x - c.x) * t, Math.max(BALL, c.y + (d.y - c.y) * t), c.z + (d.z - c.z) * t);
    // When the next message is late a free ball flies on as it did, for a moment.
    const e = w[i - 1], late = Math.min(LATE, at - c.at); if (d === c && e && late > 0 && c.at - e.at > 0.02 && Math.hypot(c.x - e.x, c.z - e.z) < 3.2) { const on = late / (c.at - e.at); to.set(c.x + (c.x - e.x) * on, Math.max(BALL, c.y + (c.y - e.y) * on), c.z + (c.z - e.z) * on); }
    const holder = a.h === 1 && b.h === 1 && a.c >= 0 ? this.men[a.c] : null; if (holder?.ready) { holder.body.object.updateMatrixWorld(true); holder.body.palm(1, this.hand[0]); holder.body.palm(-1, this.hand[1]); to.copy(this.hand[0]).add(this.hand[1]).multiplyScalar(0.5).sub(this.object.position); to.x += Math.sin(holder.yaw) * 0.04; to.z += Math.cos(holder.yaw) * 0.04; }
    const led = !!own?.ball && a.c === own.index && !a.h && !this.meetings.some(q => q.who === own.index && q.kind >= CONTACT.Pass && q.at <= at && q.at > at - 0.3) || !!holder; if (own?.ball && led && !holder) to.set(own.ball.x, to.y, own.ball.z);
    // What is shown changes between the past of the others and the present of the own player: the difference fades while the ball moves on.
    if (dt > 0) this.off.multiplyScalar(Math.exp(-dt * (this.kicked ? 3 : 8)));
    if (led !== this.ledBefore) {
      // A ball that was kicked leaves from the foot as it is drawn, with its whole speed: only the place of the contact is moved.
      this.ledBefore = led; const hit = !led && own?.ball ? this.meetings.findLast(q => q.who === own.index && q.kind >= CONTACT.Pass && q.at <= at && q.at > at - 0.3) : null; this.kicked = !!hit; if (hit && own?.ball) this.off.set(own.ball.x - hit.x, 0, own.ball.z - hit.z); else this.off.copy(p).sub(to); if (this.off.length() > 2.5) this.off.set(0, 0, 0);
    } if (fresh || dt <= 0 || p.distanceTo(to) > 5) this.off.set(0, 0, 0); p.copy(to).add(this.off); p.y = Math.max(BALL, p.y);
    if (dt <= 0) return; const dx = p.x - this.was.x, dz = p.z - this.was.z, way = Math.hypot(dx, dz); this.ballSpeed = way > 3 ? 0 : p.distanceTo(this.was) / dt; if (holder) return;
    if (p.y < BALL + 0.05) { if (way > 1e-4 && way < 3) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.set(dz / way, 0, -dx / way), way / BALL)); } else { this.axis.set(...c.spin); const spin = this.axis.length(); if (spin > 0.1) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.divideScalar(spin), Math.min(0.9, spin * dt))); } this.ball.quaternion.normalize();
  }
  /** Soft darkness under everybody, drawn by the turf itself. */
  private shade() { const list = shades.value, o = this.object.position; let n = 0; const b = this.ball.position; list[n++].set(o.x + b.x, o.z + b.z, BALL * 1.1, b.y - BALL); for (const m of this.men) if (n < list.length && m.ready) list[n++].set(o.x + m.x, o.z + m.z, 0.3, 0); for (; n < list.length; n++) list[n].z = 0; }
  private tag(camera: PerspectiveCamera, hide: boolean, own: number) { this.men.forEach((m, i) => { const l = m.label; if (!l) return; const p = this.axis.set(m.x, m.body.height + 0.2, m.z).add(this.object.position), far = camera.position.distanceTo(p); p.project(camera); l.hidden = hide || i === own || !m.ready || far > 45 || p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05; if (!l.hidden) l.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; }); }
  get phase() { return this.last?.g ?? PHASE.Ready; }
  dispose() { this.gone = true; for (const m of this.men) this.drop(m); this.men.length = 0; this.ball.dispose(); for (const s of shades.value) s.z = 0; this.object.removeFromParent(); }
}
