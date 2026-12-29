import { Bone, type BufferGeometry, Group, Matrix4, type MeshStandardMaterial, type Skeleton, SkinnedMesh, Vector3 } from 'three';
import { assemble } from './assemble';
import { buildOf } from './build';
import { dress, type Dressed } from './dress';
import { Face, type Mood } from './face';
import { numberIn, numberOf, sizeOf, type CharacterLook } from './look';
import { personMaterial, printNumber } from './material';
import { jab, MOTIONS, rally } from './motions';
import { Pose, Puppet } from './pose';
import type { People } from './people';

export type { CharacterLook } from './look';
/** Seconds a punch takes. */
export const JAB = 0.5;
const FADE = 0.28, GAITS = new Set(['walk', 'stroll', 'jog', 'sprint']), still = (from: number, to: number, dt: number, quick: number) => from + (to - from) * (1 - Math.exp(-dt * quick));

/** One living person: body, hair and clothes as one mesh on the common skeleton. */
export class Character {
  /** The finest shapes for people close by; off for weak devices. */ static fine = true;
  readonly object = new Group(); /** Everything in its own size. */ private readonly figure = new Group(); /** Metres from the ground to the top of the head. */ height = 1.45;
  /** Direction of something worth looking at, relative to the body; null looks straight ahead. */ look: { yaw: number; pitch: number } | null = null; private readonly turned = { yaw: 0, pitch: 0 };
  private readonly bones: Bone[]; private readonly skeleton: Skeleton; private readonly puppet: Puppet; private readonly shown: Pose; private readonly wanted: Pose; private readonly from: Pose;
  private mesh: SkinnedMesh | null = null; private material: MeshStandardMaterial | null = null; private face: Face | null = null; private dressed: Dressed | null = null; private levels: (BufferGeometry | null)[] = []; private person: CharacterLook | null = null;
  private build = 0; private lod = 0; private shadow = true; private hollow = { value: 0 }; private current = 'idle'; private time = Math.random() * 20; private phase = 0; private rate = 1; private fading = 0; private fade = 0.2; private feeling: Mood = 'calm'; private fetching = false;
  private readonly sway = { x: 0, z: 0, vx: 0, vz: 0 }; private readonly last = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, known: false }; private readonly id: { neck: number; head: number; tail: number; tail2: number; hand: number; left: number };

  /** Hips and one leg: the right, the left. */ private readonly legs: number[][]; private readonly upper: number[];
  constructor(private readonly people: People, private readonly detail: 'high' | 'low' = 'low') {
    const { rig } = people, { root, bones, skeleton } = rig.skeleton(); this.bones = bones; this.skeleton = skeleton; this.figure.add(root); this.object.add(this.figure); this.puppet = new Puppet(rig); this.shown = new Pose(bones.length); this.wanted = new Pose(bones.length); this.from = new Pose(bones.length);
    this.id = { neck: rig.index('neck'), head: rig.index('head'), tail: rig.index('tail'), tail2: rig.index('tail2'), hand: rig.index('handR'), left: rig.index('handL') }; this.upper = ['spine', 'chest', 'neck', 'head', ...['R', 'L'].flatMap(s => ['arm' + s, 'fore' + s, 'hand' + s, 'fingers' + s, 'thumb' + s])].map(n => rig.index(n)); this.legs = ['R', 'L'].map(s => ['hips', 'thigh' + s, 'shin' + s, 'foot' + s].map(n => rig.index(n))); if (detail === 'low') this.lod = 1;
  }

  /** Dresses and shapes the person. The old look stays until the new one is there. */
  async setLook(look: CharacterLook): Promise<void> {
    const build = ++this.build, near = this.detail === 'high' && Character.fine, dressed = await dress(look, this.people.rig, near); if (build !== this.build) return;   // a newer look replaced this one while loading
    const first = !this.mesh, { tall, wide } = sizeOf(look.appearance), p = this.puppet; p.girl = look.gender === 'male' ? 0 : 1; p.seed = numberOf(JSON.stringify(look.appearance)); p.scale = tall; this.height = this.people.rig.tall * tall;
    const head = numberIn(look.appearance, 'body.head_ratio'); this.bones[this.id.head].scale.set(head / Math.sqrt(wide), head, head / Math.sqrt(wide)); this.figure.scale.set(tall * wide, tall, tall * wide);
    if (this.face) this.face.draw(look.appearance); else { this.face = new Face(look.appearance); this.material = personMaterial(this.face.uniforms, this.hollow); }
    this.face.uniforms.uUnder.value.set(dressed.under); this.face.uniforms.uBare.value = dressed.bare ? 1 : 0; printNumber(this.face.uniforms, this.shirt, dressed.print); for (const g of this.levels) g?.dispose(); this.levels = []; this.dressed = dressed; this.person = look; const shape = this.shape(near ? this.lod : Math.max(1, this.lod));
    if (this.mesh) this.mesh.geometry = shape; else { const m = this.mesh = new SkinnedMesh(shape, this.material!); m.bind(this.skeleton, new Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = this.shadow; m.userData.shade = () => this.lod === 0 && this.dressed ? this.shape(1) : null; this.figure.add(m); }
    if (first) { this.play(this.current, 0); this.update(0); this.settleFace(); }
  }
  /** The joined mesh for a grade of detail, made when it is first needed. */
  private shape(level: number): BufferGeometry { return this.levels[level] ??= assemble(this.dressed!.pieces, level, this.dressed!.hidden, buildOf(this.person!, this.people.rig)); }

  private shirt = 0;
  /** Number on a football shirt; 0 for none. */
  set number(n: number) { this.shirt = n; if (this.face && this.dressed) printNumber(this.face.uniforms, n, this.dressed.print); }
  get mood() { return this.feeling; }
  set mood(m: Mood) { this.feeling = m; }
  private felt(): Mood { return this.current === 'sleep' ? 'asleep' : this.feeling === 'calm' ? MOTIONS[this.current]?.mood ?? 'calm' : this.feeling; }
  /** Moves the face at once instead of over a few frames. */
  settleFace() { if (this.face) { this.face.mood = this.felt(); this.face.settle(); } }

  /** Changes over to a movement. Repeating the current one does nothing; locomotion gaits preserve stride phase. */
  play(name: string, fade = FADE): void {
    if (name === this.current && fade > 0) return;
    if (!MOTIONS[name]) throw new Error(`Unknown movement ${name}`);
    const keepPhase = GAITS.has(this.current) && GAITS.has(name);
    this.from.copy(this.shown);
    this.current = name;
    if (!keepPhase) this.phase = 0;
    this.rate = 1;
    this.fade = this.fading = fade;
  }
  /** Starts the current movement again. */
  again() { this.from.copy(this.shown); this.phase = 0; this.fade = this.fading = FADE; }
  get playing() { return this.current; }
  get level() { return this.lod; }
  /** Metres per second at which the feet of a movement stand still on the ground, or 0. */
  natural(name: string) { return (MOTIONS[name]?.speed ?? 0) * this.figure.scale.y; }
  /** Matches the speed of the feet to that of the ground. */
  setRate(rate: number) { this.rate = rate; }
  duration(name: string) { return MOTIONS[name]?.long ?? 0; }
  /** Holds something upright in the right hand, such as an umbrella. */ hold = false; private grip = 0;
  /** The hand that holds, in the world. */
  hand(out: Vector3) { this.bones[this.id.hand].getWorldPosition(out); return !!this.mesh && this.grip > 0.6; }

  /** Where a hand is in the world, whatever it does: 1 the left, -1 the right. */
  palm(side: 1 | -1, out: Vector3) { return this.bones[side > 0 ? this.id.left : this.id.hand].getWorldPosition(out); }

  /** Where the left shoulder is in the world, for a bird to sit on. */
  shoulder(out: Vector3) { return this.bones[this.people.rig.index('armL')].getWorldPosition(out); }

  /** Where the hips are, in the space of the object. */
  hips(out: Vector3) { return out.copy(this.bones[0].position).multiply(this.figure.scale); }

  /** Seconds since the movement began. */ get since() { return this.time; }
  /** Seconds into the movement to show instead of letting it run, for one that has to meet something at a moment. */ pin: number | null = null;
  /** Optional procedural pose override (e.g., riding a bicycle with live handlebar/pedal IK). */ postPose: ((p: Puppet, dt: number) => void) | null = null;
  /** A foot on its way to something: the ankle in metres before the body, w how far it is led there. */ readonly foot = { side: 1 as 1 | -1, x: 0, y: 0, z: 0, w: 0, pitch: 0, yaw: 0 };
  /** How far through a step the legs are: 0 the left foot is in front, 0.5 the right one. */ get cycle() { return this.phase % 1; }
  /** Height and width of the person against the common skeleton. */ get size() { return this.figure.scale; }
  /** Where a foot is in the world: the ankle and the ball of the foot. */ ankle(side: 1 | -1, out: Vector3, toes = false) { return this.bones[this.people.rig.index((toes ? 'toes' : 'foot') + (side > 0 ? 'L' : 'R'))].getWorldPosition(out); }

  /** A punch on top of whatever the body does; the hands take turns. Seconds into it, or null. */ private blow: number | null = null; private fist: 1 | -1 = 1;
  strike() { this.blow = 0; this.fist = this.fist > 0 ? -1 : 1; }
  /** A stroke with a racket on top of whatever the body does: which one, how far it has come (0 to 1), and whether the shuttle was met. */ private stroke: { kind: number; back: boolean; low: boolean; u: number; met: boolean; waits: number } | null = null; /** Holds a racket ready between strokes. */ racket = false;
  /** met: the strings meet the shuttle now; otherwise the arm goes back and waits a moment for it. */
  swing(kind: number, back: boolean, low: boolean, met: boolean) { if (met) this.stroke = { kind, back, low, u: 0.38, met: true, waits: 0 }; else if (!this.stroke) this.stroke = { kind, back, low, u: 0, met: false, waits: 0 }; }
  get swinging() { return this.stroke !== null; }
  /** Where an elbow is in the world. */ forearm(side: 1 | -1, out: Vector3) { return this.bones[this.people.rig.index(side > 0 ? 'foreL' : 'foreR')].getWorldPosition(out); }
  get striking() { return this.blow !== null; }
  update(dt: number) {
    if (!this.mesh) return; const m = MOTIONS[this.current], p = this.puppet.begin(this.wanted); this.time += dt; if (this.pin !== null) this.phase = this.pin / m.long; else this.phase += dt * this.rate / m.long; const u = m.loop ? this.phase % 1 : Math.min(1, this.phase); m.play(p, u, m.loop ? this.time : this.phase * m.long);
    if (this.blow !== null) { this.blow += dt; if (this.blow >= JAB) this.blow = null; else jab(p, this.blow / JAB, this.fist); }
    const k = this.stroke; if (k) { if (!k.met && k.u >= 0.24 && k.waits < 0.4) k.waits += dt; else k.u += dt / (k.kind === 2 ? 0.46 : 0.56); if (k.u >= 1) this.stroke = null; else rally(p, k.u, !k.low, k.back, k.kind === 2); } else if (this.racket) { p.hand(-1, 0.15, 0.84, 0.17, { elbow: [0.9, -0.8, -0.5], fingers: [-0.1, 0.7, 0.7], palm: [-0.9, 0, 0.2], curl: 0.95 }); p.hand(1, 0.17, 0.78, 0.15, { elbow: [0.9, -0.8, -0.4], fingers: [-0.1, 0.4, 0.9], palm: [-0.7, -0.4, 0], curl: 0.25 }); }
    this.grip = still(this.grip, this.hold ? 1 : 0, dt, 7); if (this.grip > 0.02) p.hand(-1, 0.15, 0.8, 0.17, { elbow: [0.6, -1, -0.5], fingers: [-0.5, 0.1, 0.85], palm: [-0.85, 0, -0.5], curl: 0.9 });
    const f = this.foot, sc = this.figure.scale; if (f.w > 0.001) p.meet(f.side, f.x / sc.x, f.y / sc.y, f.z / sc.z, f.w, f.pitch, f.yaw);
    if (this.postPose) { this.postPose(p, dt); this.shown.copy(this.wanted); }
    else if (this.fading > 0) { this.fading -= dt; const t = 1 - Math.max(0, this.fading) / this.fade, s = t * t * t * (t * (t * 6 - 15) + 10); this.shown.copy(this.from); this.shown.mix(this.wanted, s); if (f.w > 0.001) this.shown.mixSome(this.wanted, this.legs[f.side > 0 ? 1 : 0], f.w); /* a foot that meets something does not wait for the change of movements */ if (this.blow !== null || this.stroke) this.shown.mixSome(this.wanted, this.upper, 0.85); } else this.shown.copy(this.wanted);
    this.glance(dt); this.trail(dt); this.shown.show(this.bones, this.people.rig.at[0]); if (this.lod < 2 && this.face) { this.face.mood = this.felt(); this.face.talking = !!m.talks; this.face.update(dt); }
  }
  /** Turns the head, and the eyes a little further, towards something. */
  private glance(dt: number) {
    const w = this.look, reach = w && Math.abs(w.yaw) < 1.9 ? 1 : 0, t = this.turned; t.yaw = still(t.yaw, reach * Math.max(-1, Math.min(1, w?.yaw ?? 0)), dt, 6.5); t.pitch = still(t.pitch, reach * Math.max(-0.4, Math.min(0.4, w?.pitch ?? 0)), dt, 6.5);
    if (Math.abs(t.yaw) + Math.abs(t.pitch) > 0.002) { this.shown.lean(this.id.neck, t.pitch * 0.3, t.yaw * 0.3, 0); this.shown.lean(this.id.head, t.pitch * 0.5, t.yaw * 0.5, 0); } if (this.face) this.face.toward = reach ? { x: t.yaw * 0.22, y: -t.pitch * 0.25 } : null;
  }
  /** Loose hair swings behind the movements of the head. */
  private trail(dt: number) {
    const s = this.sway, l = this.last, o = this.object, step = Math.min(dt, 0.05); if (step <= 0) return; const yaw = o.rotation.y, bob = this.shown.hips.y, known = l.known, sin = Math.sin(yaw), cos = Math.cos(yaw), dx = o.position.x - l.x, dz = o.position.z - l.z, jumped = Math.hypot(dx, dz) > 2;
    const ahead = known && !jumped ? (dx * sin + dz * cos) / dt : 0, spin = known ? Math.atan2(Math.sin(yaw - l.yaw), Math.cos(yaw - l.yaw)) / dt : 0, rise = known ? (bob - l.y) / dt : 0; Object.assign(l, { x: o.position.x, z: o.position.z, y: bob, yaw, known: true });
    // A spring towards where the wind of the own speed blows it.
    const goalX = Math.max(-0.1, Math.min(0.62, ahead * 0.1)) - Math.max(-0.4, Math.min(0.4, rise * 0.35)), goalZ = Math.max(-0.5, Math.min(0.5, spin * 0.09)) - this.shown.hips.x * 2; s.vx += ((goalX - s.x) * 82 - s.vx * 10) * step; s.vz += ((goalZ - s.z) * 82 - s.vz * 10) * step; s.x += s.vx * step; s.z += s.vz * step;
    this.shown.lean(this.id.tail, s.x, 0, s.z); this.shown.lean(this.id.tail2, s.x * 0.8, 0, s.z * 0.8);
  }

  /** Hides the head while the player looks out of it. */
  set headless(on: boolean) { this.hollow.value = on ? 1 : 0; }
  /** 0 everything, 1 for people nearby, 2 for people far away. shadow: throws one. */
  setLod(level: number, _close = true, shadow = level < 2) {
    if (this.mesh && shadow !== this.mesh.castShadow) this.mesh.castShadow = shadow; this.shadow = shadow; if (level === this.lod && this.levels[level]) return; const before = this.lod; this.lod = level; if (!this.mesh || !this.dressed) return;
    if (level === 0 && !this.levels[0]) { if (!Character.fine) { this.mesh.geometry = this.shape(1); return; } if (this.dressed.pieces[0].part.levels[0] === this.dressed.pieces[0].part.levels[1]) { this.lod = Math.max(1, before); void this.refine(); return; } }
    this.mesh.geometry = this.shape(level);
  }
  /** Fetches the finest shapes for somebody who came close. */
  private async refine() { if (this.fetching || !this.person) return; this.fetching = true; const build = this.build; try { const d = await dress(this.person, this.people.rig, true); if (build === this.build) this.dressed = d; } catch (e) { console.warn('Could not refine a person', e); } finally { this.fetching = false; } }

  dispose() { this.build++; for (const g of this.levels) g?.dispose(); this.levels = []; this.material?.dispose(); this.skeleton.dispose(); this.mesh = null; this.object.clear(); this.object.removeFromParent(); }
}
