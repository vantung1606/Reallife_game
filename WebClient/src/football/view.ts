import { Group, type Material, Mesh, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { Character } from '../people/character';
import { MOTIONS } from '../people/motions';
import type { People } from '../people/people';
import { Ball } from './ball';
import { BALL, PITCH } from './field';
import type { Goals } from './goal';
import { thing } from './goods';
import './motions';
import { ACT, type Frame, type LineUp, type Listed, PHASE } from './protocol';
import { turnTo } from './running';
import { shades } from './turf';

/** Height of the turf over the paving, seconds that are kept for a replay, and how far away footballers are drawn. */
const TURF = 0.012, KEPT = 8, GONE = 95;
/** How far in the past a match is drawn: a little more than the time between two frames. */
const DELAY = { play: 0.1, watch: 0.21 }, BEAT = { play: 0.05, watch: 0.1 };
interface Shot { at: number; f: Frame }
interface Man { body: Character; look: string; of: Listed; ready: boolean; x: number; z: number; yaw: number; vx: number; vz: number; motion: string; act: number; skipped: number; stride: number; label: HTMLElement | null; bench: Mesh[] }
/** What the player steers, already where the own keys have moved it. */
export interface Steered { index: number; x: number; z: number; yaw: number; vx: number; vz: number; act: number; carrying: boolean }
/** Told of every step on the turf. */
export type MatchEar = (x: number, z: number, own: boolean, fast: boolean) => void;

/** Shows one pitch: ten footballers and a ball between the last two moments that the server has told. */
export class MatchView {
  readonly object = new Group(); readonly ball: Ball; readonly men: Man[] = []; line: LineUp | null = null; last: Frame | null = null;
  private shots: Shot[] = []; private clock = 0; private readonly roll = new Quaternion(); private readonly axis = new Vector3(); private readonly was = new Vector3(); private readonly to = new Vector3(); private readonly hand = [new Vector3(), new Vector3()]; private queue: (() => Promise<void>)[] = []; private busy = false; private gone = false; /** Metres per second. */ ballSpeed = 0;
  constructor(private readonly people: People, readonly goals: Goals, readonly middle: { x: number; z: number }, readonly y: number, private readonly labels: HTMLElement, private readonly surface: Material, private readonly ear: MatchEar) { this.object.position.set(middle.x, y + TURF, middle.z); this.ball = new Ball('bong_tieu_chuan'); this.ball.visible = false; this.object.add(this.ball); }

  /** Who plays. Those who look the same as before stay. */
  setLine(l: LineUp) {
    this.line = l; this.shots = []; this.last = null; this.ball.code = l.ball; const list = l.k ?? []; while (this.men.length > list.length) this.drop(this.men.pop()!); if (!l.k) { this.ball.visible = false; for (const s of shades.value) s.z = 0; return; }
    list.forEach((k, i) => {
      const look = JSON.stringify(k.look), old = this.men[i]; if (old && old.look === look) { old.of = k; old.body.number = k.number; this.name(old); this.lay(old, i); return; } if (old) this.drop(old);
      const m: Man = this.men[i] = { body: new Character(this.people, 'low'), look, of: k, ready: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, motion: 'idle', act: 0, skipped: 0, stride: 0, label: null, bench: [] }; m.body.object.visible = false; this.name(m); this.lay(m, i);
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
    const beat = plays ? BEAT.play : BEAT.watch, late = now - (this.clock + beat); this.clock = Math.abs(late) > 0.35 ? now : this.clock + beat + late * 0.12; this.shots.push({ at: this.clock, f }); while (this.shots.length > 2 && this.shots[0].at < now - KEPT) this.shots.shift(); this.last = f;
  }
  delay(plays: boolean) { return plays ? DELAY.play : DELAY.watch; }
  get empty() { return !this.last || !this.line?.k; }
  /** The two moments around a point in time. */
  private around(at: number): [Frame, Frame, number, number] | null { const s = this.shots; if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const a = s[i], b = s[i + 1] ?? a, span = b.at - a.at; return [a.f, b.f, span > 0 ? Math.min(1, Math.max(0, (at - a.at) / span)) : 0, span]; }

  /** at: which moment to show. own: who is steered here, or null. eye: decides how much detail is worth it. */
  update(at: number, dt: number, camera: PerspectiveCamera, own: Steered | null, big: number, replay: boolean) {
    const far = Math.hypot(camera.position.x - this.middle.x, camera.position.z - this.middle.z); this.object.visible = far < GONE + 20; const q = this.around(at); if (!q || !this.line?.k || !this.object.visible) { this.ball.visible = false; for (const m of this.men) if (m.label) m.label.hidden = true; return; } const [a, b, t, span] = q, still = dt <= 0;
    this.men.forEach((m, i) => {
      if (!m.ready || a.k.length <= i * 5 || b.k.length <= i * 5) return; const k = i * 5, mine = own?.index === i ? own : null, ax = a.k[k] / 100, az = a.k[k + 1] / 100, bx = b.k[k] / 100, bz = b.k[k + 1] / 100, leap = Math.hypot(bx - ax, bz - az) > 1.6;
      const x = mine ? mine.x : leap ? bx : ax + (bx - ax) * t, z = mine ? mine.z : leap ? bz : az + (bz - az) * t, want = mine ? mine.yaw : a.k[k + 2] / 100 + turnTo(a.k[k + 2] / 100, b.k[k + 2] / 100) * t, vx = mine ? mine.vx : span > 0 && !leap ? (bx - ax) / span : 0, vz = mine ? mine.vz : span > 0 && !leap ? (bz - az) / span : 0;
      const soft = 1 - Math.exp(-dt * 12); m.vx += (vx - m.vx) * soft; m.vz += (vz - m.vz) * soft; m.x = x; m.z = z; m.yaw += turnTo(m.yaw, want) * (mine ? 1 : 1 - Math.exp(-dt * 18)); const speed = Math.hypot(m.vx, m.vz), code = a.k[k + 3], act = mine ? mine.act : code >> 1, holds = a.h === 1 && a.c === i;
      const o = m.body.object; o.visible = true; o.position.set(x, 0, z); o.rotation.set(0, m.yaw, 0); this.move(m, act, (code & 1) === 1, speed, holds); const away = Math.hypot(camera.position.x - this.middle.x - x, camera.position.y - this.y, camera.position.z - this.middle.z - z);
      m.body.setLod(away < 7 * big ? 0 : away < 34 * big ? 1 : 2, false, away < 45); const bp = this.ball.position, toBall = turnTo(m.yaw, Math.atan2(bp.x - x, bp.z - z)); m.body.look = Math.abs(toBall) < 1.7 && !holds ? { yaw: toBall, pitch: 0.08 } : null;
      m.skipped += dt; if (still || away < 30 || m.skipped > 0.045) { m.body.update(m.skipped); m.skipped = 0; }
      if (speed > 1.2 && !replay && act === ACT.Run) { m.stride += dt * speed / (speed > 5 ? 1.35 : 0.95); if (m.stride >= 1) { m.stride %= 1; this.ear(x, z, !!mine, speed > 5.2); } }
    });
    this.moveBall(a, b, t, span, dt, own); this.shade(); this.tag(camera, replay, own?.index ?? -1);
  }
  /** Chooses the movement of the body for what somebody does. */
  private move(m: Man, act: number, right: boolean, speed: number, holds: boolean) {
    const b = m.body, keeper = m.of.role === 0; let name: string;
    switch (act) {
      case ACT.Pass: name = 'pass'; break; case ACT.Shoot: name = 'shoot'; break; case ACT.Header: name = 'header'; break; case ACT.Slide: name = 'slide'; break; case ACT.Trap: name = 'trap'; break; case ACT.Tackle: name = 'tackle'; break; case ACT.Feint: name = 'feint'; break; case ACT.Throw: name = 'throwBall'; break;
      // Left and right of the diver, seen from the way they face.
      case ACT.Dive: name = (right ? 1 : -1) * -Math.sin(m.yaw) > 0 ? 'diveLeft' : 'diveRight'; break;
      case ACT.Fallen: name = m.act === ACT.Slide || m.act === ACT.Dive ? 'getup' : m.motion === 'getup' ? 'getup' : 'fallen'; break;
      case ACT.Cheer: name = speed > 1 ? 'cheerRun' : (m.of.number + m.of.role) % 2 ? 'cheerJump' : 'celebrate'; break; case ACT.Sad: name = 'dismay'; break;
      default: name = holds ? speed > 0.5 ? 'holdRun' : 'holdBall' : speed > 5.1 ? 'sprint' : speed > 2.3 ? 'jog' : speed > 0.35 ? 'walk' : keeper ? 'guard' : 'idle';
    }
    if (!MOTIONS[name]) name = 'idle'; if (name !== m.motion) { b.play(name, act === ACT.Run ? 0.14 : 0.07); m.motion = name; } else if (act !== m.act && act !== ACT.Run) b.again(); m.act = act; const natural = b.natural(name); b.setRate(natural ? Math.min(1.7, Math.max(0.6, speed / natural)) : 1);
  }
  private moveBall(a: Frame, b: Frame, t: number, span: number, dt: number, own: Steered | null) {
    const p = this.ball.position, to = this.to; this.was.copy(p); const fresh = !this.ball.visible; this.ball.visible = true; const leap = Math.hypot(b.b[0] - a.b[0], b.b[2] - a.b[2]) > 320; if (leap) to.set(b.b[0], b.b[1], b.b[2]).divideScalar(100); else to.set(a.b[0] + (b.b[0] - a.b[0]) * t, a.b[1] + (b.b[1] - a.b[1]) * t, a.b[2] + (b.b[2] - a.b[2]) * t).divideScalar(100); to.y = Math.max(BALL, to.y);
    const holder = a.h === 1 && b.h === 1 && a.c >= 0 ? this.men[a.c] : null; let quick = 60;
    if (holder?.ready) { holder.body.object.updateMatrixWorld(true); holder.body.palm(1, this.hand[0]); holder.body.palm(-1, this.hand[1]); to.copy(this.hand[0]).add(this.hand[1]).multiplyScalar(0.5).sub(this.object.position); to.x += Math.sin(holder.yaw) * 0.04; to.z += Math.cos(holder.yaw) * 0.04; quick = 24; }
    else if (own?.carrying) { const lead = 0.46 + 0.03 * Math.hypot(own.vx, own.vz); to.set(own.x + Math.sin(own.yaw) * lead, BALL, own.z + Math.cos(own.yaw) * lead); quick = 22; } else if (own && Math.hypot(p.x - own.x, p.z - own.z) < 1.6) quick = 16;
    if (fresh || p.distanceTo(to) > 5 || dt <= 0) p.copy(to); else p.lerp(to, 1 - Math.exp(-dt * quick)); if (dt <= 0) return; const dx = p.x - this.was.x, dz = p.z - this.was.z, way = Math.hypot(dx, dz); this.ballSpeed = way > 3 ? 0 : p.distanceTo(this.was) / dt; if (holder) return;
    if (p.y < BALL + 0.05) { if (way > 1e-4 && way < 3) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.set(dz / way, 0, -dx / way), way / BALL)); } else { this.axis.set(a.b[3], a.b[4], a.b[5]).divideScalar(10); const spin = this.axis.length(); if (spin > 0.1) this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis.divideScalar(spin), Math.min(0.9, spin * dt))); } this.ball.quaternion.normalize(); void span;
  }
  /** Soft darkness under everybody, drawn by the turf itself. */
  private shade() { const list = shades.value, o = this.object.position; let n = 0; const b = this.ball.position; list[n++].set(o.x + b.x, o.z + b.z, BALL * 1.1, b.y - BALL); for (const m of this.men) if (n < list.length && m.ready) list[n++].set(o.x + m.x, o.z + m.z, 0.3, 0); for (; n < list.length; n++) list[n].z = 0; }
  private tag(camera: PerspectiveCamera, hide: boolean, own: number) { this.men.forEach((m, i) => { const l = m.label; if (!l) return; const p = this.axis.set(m.x, m.body.height + 0.2, m.z).add(this.object.position), far = camera.position.distanceTo(p); p.project(camera); l.hidden = hide || i === own || !m.ready || far > 45 || p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05; if (!l.hidden) l.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; }); }
  get phase() { return this.last?.g ?? PHASE.Ready; }
  dispose() { this.gone = true; for (const m of this.men) this.drop(m); this.men.length = 0; this.ball.dispose(); for (const s of shades.value) s.z = 0; this.object.removeFromParent(); }
}
