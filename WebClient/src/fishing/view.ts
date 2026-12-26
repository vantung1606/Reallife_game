import { type BufferGeometry, Group, Mesh, MeshBasicMaterial, type PerspectiveCamera, RingGeometry, type Sprite, Vector3 } from 'three';
import type { Character } from '../people/character';
import type { WorldMap } from '../world/types';
import { callSign, Drops, halo, Ripples, Thread } from './effects';
import { fishMaterial, type FishMaterial, fishShape, hasModel, type Species, speciesOf } from './fish';
import type { LineNews, LinePhase } from './protocol';
import { Shoal } from './shoal';
import { floatShape, rodMaterial, type RodMaterial, rodOf, rodShape, tackleMaterial } from './tackle';
import { levelAt } from './water';

/** The person who holds a rod. */
export interface Holder { body: Character; yaw: number }
export type Noise = 'whoosh' | 'plop' | 'nibble' | 'bite' | 'splash' | 'snap' | 'land';
const RELEASE = 0.52, FLIGHT = 1, EDGE = 0.2;
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How steep the rod stands while it is swung: over the shoulder, and down towards the water. */
export const swing = (t: number) => 0.62 + 1.62 * ease(0, 0.34, t) * (1 - ease(0.38, 0.56, t)) - 0.34 * ease(0.38, 0.56, t) * (1 - ease(0.65, 1.1, t));
/** Metres that a fish is shown long: small ones a little larger than life, and none larger than one can hold. */
export const shownLength = (cm: number) => Math.min(1.2, Math.max(0.36, 0.2 + cm / 100 * 1.15));

interface Cast { id: number; code: string; long: number; soft: number; group: Group; rod: Mesh<BufferGeometry, RodMaterial>; thread: Thread; float: Mesh; sign: Sprite; phase: LinePhase; at: number; goal: Vector3; pos: Vector3; from: Vector3; tip: Vector3; level: number; steep: number; before: number; grown: number; pull: number; tension: number; dip: number; next: number; landed: boolean; stand: Group; kind: Species | null; fish: Mesh | null; skin: FishMaterial | null; glow: Sprite | null; size: number; gone: number; cut: boolean }

/** Every line in the water nearby, with its rod and float, what bites, and what is held up. */
export class Lines {
  readonly object = new Group(); private readonly all = new Map<number, Cast>(); private readonly ripples = new Ripples(); private readonly drops = new Drops(); private readonly shoal: Shoal; private readonly plain = tackleMaterial(); private readonly aim: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly base = new Vector3(); private readonly other = new Vector3(); private readonly x = new Vector3(); private readonly y = new Vector3(); private readonly z = new Vector3(); private readonly way = new Vector3();
  constructor(private readonly map: WorldMap, private readonly who: (id: number) => Holder | null, private readonly heard: (noise: Noise, x: number, z: number, own: boolean) => void, private readonly own: () => number) {
    this.shoal = new Shoal(map, this.ripples, this.drops, (x, z) => heard('plop', x, z, false)); this.aim = new Mesh(new RingGeometry(0.42, 0.56, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#fff3c2', transparent: true, opacity: 0.9, depthWrite: false, fog: false })); this.aim.visible = false; this.aim.renderOrder = 4; this.object.add(this.ripples.mesh, this.drops.mesh, this.shoal.mesh, this.shoal.leaper, this.aim);
  }
  get count() { return this.all.size; }
  /** Shows where the float would come down, or hides it. */
  point(at: { x: number; z: number } | null) { this.aim.visible = !!at; if (at) this.aim.position.set(at.x, levelAt(this.map, at.x, at.z) + 0.05, at.z); }
  /** How tight the own line is. */
  tighten(k: number) { const c = this.all.get(this.own()); if (c) c.tension = k; }
  receive(m: LineNews, now: number) {
    let c = this.all.get(m.id); if (m.p === 'end') { if (c && !c.gone) { c.gone = now; c.cut = m.why === 'snapped'; c.from.copy(c.pos); if (c.cut) { this.splash(now, c, 1.1); this.sound('snap', c); } else if (m.why !== 'stop') this.sound('nibble', c); } return; }
    if (!c || c.gone || m.p === 'cast') { if (c) this.remove(c); c = this.make(m.id, m.rod); } if (m.x !== undefined && m.z !== undefined) { c.goal.set(m.x, 0, m.z); c.level = levelAt(this.map, m.x, m.z); c.goal.y = c.level; }
    if (m.p === 'nibble' || m.p === 'early') { c.dip = m.p === 'early' ? 1.6 : 1; this.ripples.add(now, c.pos.x, c.level, c.pos.z, 0.7, 1.4, 0.9); this.sound('nibble', c); if (c.phase !== 'wait') this.turn(c, 'wait', now); return; }
    if (m.p !== c.phase) { const fresh = c.phase === 'end'; this.turn(c, m.p, now); if (fresh && m.p !== 'cast') { c.pos.copy(c.goal); c.landed = true; } if (m.p === 'bite') { this.splash(now, c, 0.8); this.sound('bite', c); } if (m.p === 'fight') this.splash(now, c, 1); if (m.p === 'show' && m.fish) this.present(c, m.fish, m.cm ?? 30, now); }
  }
  private turn(c: Cast, phase: LinePhase, now: number) { c.phase = phase; c.at = now; }
  private sound(noise: Noise, c: Cast) { this.heard(noise, c.pos.x, c.pos.z, c.id === this.own()); }
  private splash(now: number, c: Cast, size: number) { this.ripples.add(now, c.pos.x, c.level, c.pos.z, 1.1 * size, 1.5, 1); this.ripples.add(now, c.pos.x, c.level, c.pos.z, 1.7 * size, 2, 0.7, 0.16); this.drops.splash(c.pos.x, c.level, c.pos.z, Math.round(11 * size), 1.9 * size); }
  private make(id: number, code: string): Cast {
    const look = rodOf(code), group = new Group(), rod = new Mesh(rodShape(code), rodMaterial(look.long)), float = new Mesh(floatShape(), this.plain), thread = new Thread(), sign = callSign(), stand = new Group(); rod.frustumCulled = false; rod.matrixAutoUpdate = false; sign.visible = false; group.add(rod, float, thread.mesh, sign, stand); this.object.add(group);
    const c: Cast = { id, code, long: look.long, soft: look.soft, group, rod, thread, float, sign, phase: 'end', at: 0, goal: new Vector3(), pos: new Vector3(), from: new Vector3(), tip: new Vector3(), level: 0, steep: 0.62, before: 0.62, grown: 0, pull: 0.06, tension: 0.4, dip: 0, next: 0, landed: false, stand, kind: null, fish: null, skin: null, glow: null, size: 0.5, gone: 0, cut: false }; this.all.set(id, c); return c;
  }
  private present(c: Cast, code: string, cm: number, now: number) {
    if (!hasModel(code)) return; const s = c.kind = speciesOf(code), rare = s.glow ?? 0; c.skin = fishMaterial(); c.fish = new Mesh(fishShape(code), c.skin); c.fish.castShadow = true; c.size = shownLength(cm); c.fish.scale.setScalar(c.size); c.glow = halo(rare ? '#ffd873' : '#fff1c9'); c.glow.material.opacity = 0; c.glow.scale.setScalar(rare ? 3.4 : 2.3); c.stand.add(c.fish); c.group.add(c.glow); c.from.copy(c.pos); if (rare) c.skin.live.shine.value.setRGB(0.5, 0.38, 0.12); this.splash(now, c, 1.5); this.sound('land', c);
  }
  forget(id: number) { const c = this.all.get(id); if (c) this.remove(c); }
  clear() { for (const c of [...this.all.values()]) this.remove(c); this.point(null); }
  private remove(c: Cast) { this.all.delete(c.id); c.group.removeFromParent(); c.rod.material.dispose(); c.thread.dispose(); c.sign.material.dispose(); c.skin?.dispose(); c.glow?.material.dispose(); }

  update(now: number, dt: number, camera: PerspectiveCamera, here: { x: number; z: number }, awake: boolean, night: number) {
    this.object.visible = awake; this.shoal.update(now, dt, here.x, here.z, awake); if (!awake) return;
    for (const c of [...this.all.values()]) this.draw(c, now, dt, camera, night); this.ripples.update(now, night); this.drops.update(dt, night); if (this.aim.visible) { this.aim.scale.setScalar(1 + 0.1 * Math.sin(now * 7)); this.aim.material.opacity = 0.75 + 0.2 * Math.sin(now * 7); }
  }
  private draw(c: Cast, now: number, dt: number, camera: PerspectiveCamera, night: number) {
    const leaving = c.gone ? (now - c.gone) / (c.cut ? 0.9 : 0.35) : 0; if (leaving >= 1) { this.remove(c); return; } const h = this.who(c.id), near = !!h && h.body.object.visible && camera.position.distanceTo(h.body.object.position) < 90; c.group.visible = near; if (!h || !near) return; const t = now - c.at, show = c.phase === 'show', sin = Math.sin(h.yaw), cos = Math.cos(h.yaw);
    this.steer(c, now, dt, t); this.hold(c, h, sin, cos, show, dt, leaving);
    this.swim(c, now, dt, t, leaving); c.float.visible = !show && c.grown > 0.5; const far = camera.position.distanceTo(c.pos); c.float.position.copy(c.pos); c.float.scale.setScalar(Math.min(2, Math.max(1, far / 7))); c.float.rotation.set(c.phase === 'fight' ? 0.7 : 0.12 * Math.sin(now * 1.7 + c.id) + 0.5 * c.dip * Math.sin(now * 17), 0, c.phase === 'bite' ? 0.5 * Math.sin(now * 21) : 0.1 * Math.sin(now * 1.3));
    const slack = c.phase === 'cast' ? (t < RELEASE ? 0.02 : 0.35) : c.phase === 'fight' ? 0.5 * (1 - c.tension) ** 2 : c.phase === 'bite' ? 0.06 : 0.55; c.thread.mesh.visible = !show && !c.cut; if (c.thread.mesh.visible) { this.way.copy(c.pos); this.way.y += 0.02; c.thread.lay(c.tip, this.way, slack * Math.min(1, c.tip.distanceTo(c.pos) / 5), c.level, camera, night); }
    c.sign.visible = c.phase === 'bite' && !c.gone; if (c.sign.visible) { const pop = Math.min(1, t / 0.14), size = Math.max(0.55, far * 0.085) * (pop < 1 ? 0.4 + 0.8 * pop : 1.05 + 0.1 * Math.sin(now * 16)); c.sign.position.set(c.goal.x, c.level + 0.3 + size * 0.62, c.goal.z); c.sign.scale.setScalar(size); }
    if (show && c.fish) this.lift(c, h, now, t, camera, sin, cos);
  }
  /** How steep the rod stands, and how hard something pulls at it. */
  private steer(c: Cast, now: number, dt: number, t: number) {
    const own = c.id === this.own(); if (!own && c.phase === 'fight') c.tension = 0.5 + 0.3 * Math.sin(now * 1.9 + c.id); c.dip = Math.max(0, c.dip - dt * 1.6); const wait = 0.62 + 0.02 * Math.sin(now * 1.1 + c.id);
    const steep = c.phase === 'cast' ? swing(t) : c.phase === 'fight' ? 1.0 + 0.22 * c.tension + 0.04 * Math.sin(now * 4.3) : c.phase === 'bite' ? 0.72 : wait; c.before = c.steep; c.steep = c.phase === 'cast' ? steep : c.steep + (steep - c.steep) * (1 - Math.exp(-dt * 11));
    const pull = c.gone ? 0.05 : c.phase === 'fight' ? 0.3 + 0.7 * c.tension + 0.04 * Math.sin(now * 19) : c.phase === 'bite' ? 0.42 + 0.12 * Math.sin(now * 23) : 0.07 + 0.16 * c.dip * Math.abs(Math.sin(now * 15)); c.pull += (pull - c.pull) * (1 - Math.exp(-dt * 16));
  }
  /** Puts the rod into the hand, or beside the feet of somebody who needs both hands. */
  private hold(c: Cast, h: Holder, sin: number, cos: number, show: boolean, dt: number, leaving: number) {
    const e = show ? 0 : c.steep, lean = c.phase === 'cast' ? 0.12 + 0.2 * Math.max(0, e - 0.9) : 0.07, X = this.x, Y = this.y, Z = this.z, base = this.base; c.grown = Math.min(1, c.grown + dt * 7); h.body.palm(-1, base); if (show) { const o = h.body.object.position; base.set(o.x - cos * 0.42 - sin * 0.35, o.y + 0.06, o.z + sin * 0.42 - cos * 0.35); }
    Y.set(sin * Math.cos(e) - cos * lean, Math.sin(e), cos * Math.cos(e) + sin * lean).normalize(); Z.set(-sin * Math.sin(e), Math.cos(e), -cos * Math.sin(e)); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
    const bend = c.rod.material.bend, L = c.long, reach = c.soft * L * c.pull; this.way.subVectors(c.pos, base).addScaledVector(Y, -L * 0.8).normalize(); const swish = c.phase === 'cast' && dt > 0 ? Math.max(-0.4, Math.min(0.4, (c.steep - c.before) / dt * 0.045)) : 0;
    if (show) { bend.x = bend.z = 0; } else { bend.x += (this.way.dot(X) * reach - bend.x) * (1 - Math.exp(-dt * 24)); bend.z += (this.way.dot(Z) * reach - swish * L * 0.5 - bend.z) * (1 - Math.exp(-dt * 24)); }
    const size = c.grown * (1 - ease(0.4, 1, leaving)); c.rod.matrix.makeBasis(X, Y, Z).scale(this.way.setScalar(Math.max(0.001, size))).setPosition(base); c.rod.matrixWorldNeedsUpdate = true; c.tip.copy(base).addScaledVector(X, bend.x * size).addScaledVector(Y, (L - (bend.x ** 2 + bend.z ** 2) / L * 0.6) * size).addScaledVector(Z, bend.z * size);
  }
  /** Moves the float: through the air, on the waves, under them, or behind a fish. */
  private swim(c: Cast, now: number, dt: number, t: number, leaving: number) {
    const p = c.pos; if (c.gone) { if (c.cut) p.y = c.level - 0.25 * leaving; else { p.lerpVectors(c.from, c.tip, leaving); p.y += 0.7 * 4 * leaving * (1 - leaving) * 0.5; } return; }
    if (c.phase === 'cast' && !c.landed) {
      if (t < RELEASE) { p.set(c.tip.x, c.tip.y - 0.3, c.tip.z); c.from.copy(p); if (t > RELEASE - 0.12 && !c.next) { c.next = 1; this.sound('whoosh', c); } return; }
      const u = Math.min(1, (t - RELEASE) / (FLIGHT - RELEASE)); p.lerpVectors(c.from, c.goal, u); p.y += 4 * 0.9 * u * (1 - u); if (u >= 1) { c.landed = true; p.copy(c.goal); this.splash(now, c, 0.6); this.sound('plop', c); } return;
    }
    const float = c.level + 0.012 * Math.sin(now * 2.1 + c.id) - 0.012; if (c.phase === 'bite') { const s = 0.09; p.set(c.goal.x + s * Math.sin(now * 13), c.level - 0.13 - 0.07 * Math.sin(now * 9), c.goal.z + s * Math.cos(now * 11)); }
    else if (c.phase === 'fight') { const k = 1 - Math.exp(-dt * 5), side = 0.75 * Math.sin(now * 1.55 + c.id) * Math.min(1, c.goal.distanceTo(this.base) / 6), dx = c.goal.x - this.base.x, dz = c.goal.z - this.base.z, l = Math.hypot(dx, dz) || 1; p.x += (c.goal.x - dz / l * side - p.x) * k; p.z += (c.goal.z + dx / l * side - p.z) * k; p.y = c.level - 0.05 + 0.05 * Math.sin(now * 12); }
    else { p.x += (c.goal.x - p.x) * (1 - Math.exp(-dt * 8)); p.z += (c.goal.z - p.z) * (1 - Math.exp(-dt * 8)); p.y = float - 0.085 * c.dip * Math.abs(Math.sin(now * 10)); }
    if (now > c.next && c.phase !== 'cast') { if (c.phase === 'fight') { const wild = Math.random() < 0.35; c.next = now + 0.26 + Math.random() * 0.3; this.ripples.add(now, p.x, c.level, p.z, 0.9, 1.1, 0.9); if (wild) { this.drops.splash(p.x, c.level, p.z, 7, 1.7); this.sound('splash', c); } } else if (c.phase === 'bite') { c.next = now + 0.2; this.ripples.add(now, p.x, c.level, p.z, 0.8, 0.9, 1); } else { c.next = now + 1.9 + Math.random(); this.ripples.add(now, p.x, c.level, p.z, 0.42, 1.7, 0.45); } }
  }
  /** The catch flies out of the water into both hands and is held up. */
  private lift(c: Cast, h: Holder, now: number, t: number, camera: PerspectiveCamera, sin: number, cos: number) {
    const fish = c.fish!, u = ease(0, 0.45, t), s = c.kind!, [turn, tilt] = s.show ?? [1.3, 0.1]; h.body.palm(1, this.other); h.body.palm(-1, this.base); this.base.add(this.other).multiplyScalar(0.5); const out = 0.06 + 0.1 * c.size; this.base.x += sin * out; this.base.z += cos * out; this.base.y += EDGE * c.size + 0.02 + 0.012 * Math.sin(now * 5);
    c.stand.position.lerpVectors(c.from, this.base, u); c.stand.position.y += 1.1 * 4 * u * (1 - u) * 0.6; c.stand.rotation.y = h.yaw; const spin = (1 - u) * 5, flap = Math.max(0, 1 - t / 3); fish.rotation.set(tilt + 0.05 * Math.sin(now * 9) * flap, turn + spin + 0.05 * Math.sin(now * 1.6), 0.1 * Math.sin(now * 13) * flap); c.skin!.live.clock.value = now * (1 + 0.6 * flap); c.skin!.live.vigour.value = 0.35 + 0.8 * flap;
    const g = c.glow!; this.way.subVectors(this.base, camera.position).normalize(); g.position.copy(this.base).addScaledVector(this.way, 0.75); g.material.opacity = (s.glow ? 0.85 : 0.5) * ease(0.35, 0.9, t) * (0.9 + 0.1 * Math.sin(now * 3)); g.material.rotation = now * 0.25;
  }
}
