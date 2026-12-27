import { type Bone, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Rig } from './rig';

export type Triple = [x: number, y: number, z: number];
/** How every bone is turned, and how far the hips are from where they stand. */
export class Pose {
  readonly turns: Float32Array; readonly hips = new Vector3();
  constructor(private readonly count: number) { this.turns = new Float32Array(count * 4); this.reset(); }
  reset() { this.turns.fill(0); for (let i = 3; i < this.turns.length; i += 4) this.turns[i] = 1; this.hips.set(0, 0, 0); }
  copy(p: Pose) { this.turns.set(p.turns); this.hips.copy(p.hips); }
  /** Goes a part of the way to another pose. */
  mix(p: Pose, k: number) { for (let i = 0; i < this.turns.length; i += 4) Quaternion.slerpFlat(this.turns as unknown as number[], i, this.turns as unknown as number[], i, p.turns as unknown as number[], i, k); this.hips.lerp(p.hips, k); }
  /** The same for some of the bones only, and for the place of the hips. */
  mixSome(p: Pose, bones: readonly number[], k: number) { for (const b of bones) Quaternion.slerpFlat(this.turns as unknown as number[], b * 4, this.turns as unknown as number[], b * 4, p.turns as unknown as number[], b * 4, k); this.hips.lerp(p.hips, k); }
  get(i: number, out: Quaternion) { return out.fromArray(this.turns, i * 4); }
  set(i: number, q: Quaternion) { q.toArray(this.turns, i * 4); }
  /** Turns a bone further, on top of what the motion does. */
  lean(i: number, x: number, y: number, z: number) { this.set(i, this.get(i, SCRATCH).multiply(STEP.setFromEuler(ANGLES.set(x, y, z)))); }
  show(bones: readonly Bone[], stand: Vector3) { for (let i = 0; i < this.count; i++) bones[i].quaternion.fromArray(this.turns, i * 4); bones[0].position.copy(stand).add(this.hips); }
}
const SCRATCH = new Quaternion(), STEP = new Quaternion(), ANGLES = new Euler();

export interface HandWay { /** Where the coordinates are measured: with the chest as it leans, or with the ground. */ on?: 'chest' | 'ground'; /** Where the elbow points. */ elbow?: Triple; /** Where the fingers point, and where the palm faces; without them the hand follows the arm. */ fingers?: Triple; palm?: Triple; /** 0 flat, 1 a fist. */ curl?: number; wrist?: Triple }
export interface FootWay { /** Toes down is positive. */ pitch?: number; yaw?: number; /** How far the knee turns outwards. */ knee?: number; toes?: number }

/**
 * Poses a body for one moment. Coordinates are metres in the space of the person, who looks along +z and has their left at +x;
 * for a side, 1 is left and -1 is right, and x always counts outwards. Call hips, spine and head before hands and feet.
 */
export class Puppet {
  /** Where the ankles were last put and how the soles lie, to lead a foot on to something from there: the right one first. */ private readonly ankles = [new Vector3(), new Vector3()]; private readonly soles = [[0, 0], [0, 0]];
  /** Size of the person: lengths of furniture have to be divided by it. */ scale = 1; /** 0 moves like a boy, 1 like a girl. */ girl = 0; /** A number of the person, for small differences. */ seed = 0;
  private pose!: Pose; private readonly id: Record<string, number> = {}; private readonly rest: Vector3[];
  private readonly low = new Quaternion(); private readonly spineQ = new Quaternion(); private readonly chestQ = new Quaternion(); private readonly hipsQ = new Quaternion(); private readonly chestAt = new Vector3(); private readonly hipsAt = new Vector3();
  constructor(rig: Rig) { rig.names.forEach((n, i) => { this.id[n] = i; }); this.rest = rig.at; }
  begin(pose: Pose) { this.pose = pose; pose.reset(); this.hips(0, 0, 0); this.spine(0, 0, 0); return this; }
  private turn(name: string, x: number, y: number, z: number) { this.pose.set(this.id[name], q0.setFromEuler(e0.set(x, y, z))); return q0; }
  hips(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { this.pose.hips.set(x, y, z); this.hipsQ.copy(this.turn('hips', rx, ry, rz)); this.hipsAt.copy(this.rest[0]).add(this.pose.hips); }
  /** Bends the back, shared between its two joints. */
  spine(rx: number, ry: number, rz: number) {
    const { rest, id } = this; this.spineQ.copy(this.hipsQ).multiply(this.turn('spine', rx * 0.45, ry * 0.45, rz * 0.45)); this.chestQ.copy(this.spineQ).multiply(this.turn('chest', rx * 0.55, ry * 0.55, rz * 0.55));
    this.chestAt.copy(rest[id.chest]).sub(rest[id.spine]).applyQuaternion(this.spineQ).add(v0.copy(rest[id.spine]).sub(rest[id.hips]).applyQuaternion(this.hipsQ)).add(this.hipsAt);
  }
  head(rx: number, ry: number, rz: number) { this.turn('neck', rx * 0.35, ry * 0.35, rz * 0.35); this.turn('head', rx * 0.65, ry * 0.65, rz * 0.65); }
  /** The foot, as a way from where it stands. */
  foot(side: number, x: number, y: number, z: number, { pitch = 0, yaw = 0, knee = 0.12, toes = 0 }: FootWay = {}) {
    const s = side > 0 ? 'L' : 'R', at = this.rest[this.id[`foot${s}`]]; this.note(side, t0.set(at.x + x * side, at.y + y, at.z + z), pitch, yaw); this.reach('thigh' + s, 'shin' + s, 'foot' + s, this.hipsQ, this.hipsAt, 'hips', t0, p0.set(knee * side, 0, 1), FORWARD); this.drape(s); this.sole(side, pitch, yaw, toes);
  }
  /** The leg by angles: forward and outward from hanging down, and how far the knee is bent. */
  leg(side: number, forward: number, out: number, knee: number, { pitch = 0, toes = 0 }: FootWay = {}) {
    const s = side > 0 ? 'L' : 'R', a = this.rest[this.id['thigh' + s]], b = this.rest[this.id['shin' + s]], c = this.rest[this.id['foot' + s]], l1 = a.distanceTo(b), l2 = b.distanceTo(c), o = Math.cos(out);
    d0.set(Math.sin(out) * side, -Math.cos(forward) * o, Math.sin(forward) * o); p0.set(0, Math.sin(forward), Math.cos(forward)); t0.copy(d0).multiplyScalar(l1 + l2 * Math.cos(knee)).addScaledVector(p0, -l2 * Math.sin(knee)).applyQuaternion(this.hipsQ).add(this.from('hips', 'thigh' + s, this.hipsQ, this.hipsAt)); p0.applyQuaternion(this.hipsQ); this.note(side, t0, pitch, 0);
    this.reach('thigh' + s, 'shin' + s, 'foot' + s, this.hipsQ, this.hipsAt, 'hips', t0, p0, FORWARD); this.drape(s); this.turn('foot' + s, pitch, 0, 0); this.turn('toes' + s, toes, 0, 0);
  }
  private note(side: number, at: Vector3, pitch: number, yaw: number) { const i = side > 0 ? 1 : 0; this.ankles[i].copy(at); this.soles[i][0] = pitch; this.soles[i][1] = yaw; }
  /** Leads a foot from where the movement has it to a place, w: 0 not at all, 1 all the way. The hips give way a little when the leg is too short. Call it last. */
  meet(side: number, x: number, y: number, z: number, w: number, pitch: number, yaw: number) {
    const s = side > 0 ? 'L' : 'R', i = side > 0 ? 1 : 0, k = this.id['thigh' + s], long = this.rest[k].distanceTo(this.rest[this.id['shin' + s]]) + this.rest[this.id['shin' + s]].distanceTo(this.rest[this.id['foot' + s]]); t0.set(x, y, z).sub(this.ankles[i]).multiplyScalar(w).add(this.ankles[i]);
    const from = this.from('hips', 'thigh' + s, this.hipsQ, this.hipsAt), over = Math.min(0.18, from.distanceTo(t0) - long * 0.985); if (over > 0) { d0.copy(t0).sub(from).normalize().multiplyScalar(over); this.pose.hips.add(d0); this.hipsAt.add(d0); const o = side > 0 ? 'R' : 'L', j = 1 - i; t1.copy(t0); this.reach('thigh' + o, 'shin' + o, 'foot' + o, this.hipsQ, this.hipsAt, 'hips', t0.copy(this.ankles[j]), p0.set(-0.15 * side, 0, 1), FORWARD); this.sole(-side, this.soles[j][0], this.soles[j][1], -Math.max(0, this.soles[j][0])); t0.copy(t1); }
    this.reach('thigh' + s, 'shin' + s, 'foot' + s, this.hipsQ, this.hipsAt, 'hips', t0, p0.set(0.2 * side, 0, 1), FORWARD); this.drape(s); this.sole(side, this.soles[i][0] + (pitch - this.soles[i][0]) * w, this.soles[i][1] + (yaw - this.soles[i][1]) * w, 0);
  }
  /** The front of a skirt lies down on a leg that is raised. */
  private drape(s: string) { this.pose.get(this.id['thigh' + s], q0); d0.set(0, -1, 0).applyQuaternion(q0); const a = Math.atan2(d0.z, -d0.y), t = Math.min(1, Math.max(0, (a - 0.35) / 0.95)); this.turn('lap' + s, 0.5 * t * t * (3 - 2 * t), 0, 0); }
  private sole(side: number, pitch: number, yaw: number, toes: number) { const s = side > 0 ? 'L' : 'R'; q1.copy(this.low).invert().multiply(q0.setFromEuler(e0.set(pitch, yaw * side, 0, 'YXZ'))); e0.order = 'XYZ'; this.pose.set(this.id['foot' + s], q1); this.turn('toes' + s, toes, 0, 0); }
  /** The hand at a place. */
  hand(side: number, x: number, y: number, z: number, { on = 'chest', elbow = [0.35, -0.25, -1], fingers, palm, curl = 0.25, wrist }: HandWay = {}) {
    const s = side > 0 ? 'L' : 'R'; t0.set(x * side, y, z); p0.set(elbow[0] * side, elbow[1], elbow[2]); if (on === 'chest') { t0.sub(this.rest[this.id.chest]).applyQuaternion(this.chestQ).add(this.chestAt); p0.applyQuaternion(this.chestQ); }
    this.reach('arm' + s, 'fore' + s, 'hand' + s, this.chestQ, this.chestAt, 'chest', t0, p0, BACK);
    if (fingers && palm) { f0.set(fingers[0] * side, fingers[1], fingers[2]); n0.set(palm[0] * side, palm[1], palm[2]); if (on === 'chest') { f0.applyQuaternion(this.chestQ); n0.applyQuaternion(this.chestQ); } f1.set(0.9 * side, -0.42, -0.09); n1.set(-0.42 * side, -0.907, 0); q1.copy(this.low).invert().multiply(between(f1, n1, f0, n0, q2)); this.pose.set(this.id['hand' + s], q1); }
    else if (wrist) this.turn('hand' + s, wrist[0], wrist[1] * side, wrist[2] * side); this.grip(side, curl);
  }
  /** The arm by angles: forward and outward from hanging down, and how far the elbow is bent. inward: turns the forearm in front of the body. */
  arm(side: number, forward: number, out: number, bend: number, { inward = 0.15, curl = 0.25, wrist }: { inward?: number; curl?: number; wrist?: Triple } = {}) {
    const s = side > 0 ? 'L' : 'R', a = this.rest[this.id['arm' + s]], b = this.rest[this.id['fore' + s]], c = this.rest[this.id['hand' + s]], l1 = a.distanceTo(b), l2 = b.distanceTo(c), o = Math.cos(out);
    d0.set(Math.sin(out) * side, -Math.cos(forward) * o, Math.sin(forward) * o); p0.set(inward * side, -Math.sin(forward), -Math.cos(forward)); p0.addScaledVector(d0, -p0.dot(d0)).normalize(); t0.copy(d0).multiplyScalar(l1 + l2 * Math.cos(bend)).addScaledVector(p0, -l2 * Math.sin(bend)).applyQuaternion(this.chestQ).add(this.from('chest', 'arm' + s, this.chestQ, this.chestAt)); p0.applyQuaternion(this.chestQ);
    this.reach('arm' + s, 'fore' + s, 'hand' + s, this.chestQ, this.chestAt, 'chest', t0, p0, BACK); if (wrist) this.turn('hand' + s, wrist[0], wrist[1] * side, wrist[2] * side); this.grip(side, curl);
  }
  private grip(side: number, curl: number) { const s = side > 0 ? 'L' : 'R'; this.turn('fingers' + s, 0, 0, -curl * 1.5 * side); this.turn('thumb' + s, 0, curl * 0.5 * side, -curl * 0.6 * side); }
  private from(parent: string, name: string, q: Quaternion, at: Vector3) { return o0.copy(this.rest[this.id[name]]).sub(this.rest[this.id[parent]]).applyQuaternion(q).add(at); }
  /** Two bones that bring their end to a place, with the joint between them towards a pole. */
  private reach(upper: string, lower: string, end: string, parentQ: Quaternion, parentAt: Vector3, parent: string, target: Vector3, pole: Vector3, restPole: Vector3) {
    const { rest, id } = this, a = rest[id[upper]], b = rest[id[lower]], c = rest[id[end]], l1 = a.distanceTo(b), l2 = b.distanceTo(c), from = this.from(parent, upper, parentQ, parentAt);
    d1.copy(target).sub(from); const far = Math.min((l1 + l2) * 0.9995, Math.max(Math.abs(l1 - l2) + 0.01, d1.length())); d1.normalize(); pole.addScaledVector(d1, -pole.dot(d1)); if (pole.lengthSq() < 1e-8) pole.set(0, 1, 0).addScaledVector(d1, -d1.y); pole.normalize();
    const cos = Math.min(1, Math.max(-1, (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far))), sin = Math.sqrt(1 - cos * cos); u1.copy(d1).multiplyScalar(cos).addScaledVector(pole, sin); u2.copy(d1).multiplyScalar(far).addScaledVector(u1, -l1).normalize(); m1.crossVectors(d1, pole);
    r1.copy(b).sub(a).normalize(); r2.copy(c).sub(b).normalize(); m0.crossVectors(r1, restPole).normalize(); between(r1, m0, u1, m1, q1); between(r2, m0, u2, m1, this.low); this.pose.set(id[upper], q2.copy(parentQ).invert().multiply(q1)); this.pose.set(id[lower], q2.copy(q1).invert().multiply(this.low));
  }
}
const q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), e0 = new Euler(), v0 = new Vector3(), t0 = new Vector3(), t1 = new Vector3(), p0 = new Vector3(), d0 = new Vector3(), d1 = new Vector3(), o0 = new Vector3(), u1 = new Vector3(), u2 = new Vector3(), m0 = new Vector3(), m1 = new Vector3(), r1 = new Vector3(), r2 = new Vector3(), f0 = new Vector3(), f1 = new Vector3(), n0 = new Vector3(), n1 = new Vector3(), FORWARD = new Vector3(0, 0, 1), BACK = new Vector3(0, 0, -1);
const A = new Matrix4(), C = new Matrix4(), bx = new Vector3(), by = new Vector3(), bz = new Vector3();
/** The turn that brings one pair of directions (the second roughly across the first) onto another. */
function between(a: Vector3, aSide: Vector3, b: Vector3, bSide: Vector3, out: Quaternion) {
  const frame = (m: Matrix4, d: Vector3, n: Vector3) => { bx.copy(d).normalize(); by.copy(n).addScaledVector(bx, -n.dot(bx)).normalize(); bz.crossVectors(bx, by); return m.makeBasis(bx, by, bz); };
  frame(A, a, aSide).transpose(); frame(C, b, bSide).multiply(A); return out.setFromRotationMatrix(C);
}
