import { type Bone, type BufferGeometry, Euler, Group, type Material, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { B, type BreedCode, KIND, P, standing } from './breeds';
import { type PetModel, skeletonOf } from './model';

/** What a pet does, as the server names it. */
export type PetMotion = 'stand' | 'walk' | 'trot' | 'run' | 'sit' | 'lie' | 'sniff' | 'wag' | 'greet' | 'watch' | 'groom' | 'play' | 'startle' | 'eat' | 'shake' | 'perch' | 'fly';
/** Everything a movement can ask for; the body glides from one set to the next, so nothing ever jerks. */
interface Want { /** Hips and shoulders against standing height, 1 is standing. */ hips: number; chest: number; neck: number; head: number; turn: number; tilt: number; /** Tail: how high, how fast and how wide it wags. */ tail: number; beat: number; swing: number; /** Ears laid back. */ ears: number; /** Paw raised to the face. */ paw: number; roll: number; hop: number; reach: number }
/** Metres that a round body has to stay higher, sitting and lying, so that belly and elbows rest on the ground and not in it; and how much higher the tail lies when it sits. */
const ROOM: Partial<Record<BreedCode, [number, number, number]>> = { corgi: [0.025, 0.035, 0], shiba: [0, 0.052, 0], golden: [0, 0.074, 0.25], poodle: [0, 0.058, 0], husky: [0, 0.072, 0], british: [0, 0.042, 0.4], tabby: [0, 0.046, 0], persian: [0.04, 0.062, 0.6], rabbit: [0.042, 0.044, 0.2] };
const REST: Want = { hips: 1, chest: 1, neck: 0, head: 0, turn: 0, tilt: 0, tail: 0, beat: 0, swing: 0, ears: 0, paw: 0, roll: 0, hop: 0, reach: 0 };
const STEADY = new Set<keyof Want>(['beat']);
const wants = (m: string, kind: string, t: number, seed: number): Partial<Want> => {
  const dog = kind === 'dog', cat = kind === 'cat', s = Math.sin; switch (m) {
    case 'walk': return { tail: dog ? 0.25 : cat ? 0.75 : 0, beat: dog ? 7 : 1.2, swing: dog ? 0.3 : 0.12, neck: cat ? 0.1 : 0 };
    case 'trot': return { tail: dog ? 0.35 : cat ? 0.6 : 0, beat: dog ? 9 : 2, swing: dog ? 0.35 : 0.1, neck: -0.05 };
    case 'run': return { tail: dog ? 0.1 : cat ? 0.25 : 0, beat: 5, swing: 0.15, neck: 0.22, head: -0.1, ears: 0.5 };
    case 'sit': return { hips: 0.36, chest: 0.99, head: 0.05 + 0.06 * s(t * 0.7 + seed), turn: 0.35 * s(t * 0.43 + seed * 3) * (cat ? 1.3 : 1), tail: dog ? -0.05 : -0.35, beat: dog ? 7 : 0.9, swing: dog ? 0.35 : 0.25 };
    case 'lie': return { hips: 0.36, chest: 0.4, neck: 0.12, head: 0.16 + 0.05 * s(t * 0.5), turn: 0.2 * s(t * 0.3 + seed), tail: -0.3, beat: 0.7, swing: 0.18, reach: 1 };
    case 'sniff': return { chest: 0.86, neck: 0.85 + 0.06 * s(t * 9), head: 0.35 + 0.05 * s(t * 11), turn: 0.35 * s(t * 1.7), tail: dog ? 0.2 : 0, beat: 6, swing: 0.25 };
    case 'wag': return { tail: 0.5, beat: 15, swing: 0.75, roll: 0.05 * s(t * 15), head: -0.12, turn: 0.1 * s(t * 2) };
    case 'greet': return { tail: 0.55, beat: 17, swing: 0.8, hop: Math.max(0, s(t * 9)) * 0.1, head: -0.2, neck: -0.15 };
    case 'watch': return { neck: -0.22, head: 0.02, turn: 0.75 * s(t * 0.8 + seed), tail: cat ? -0.1 : 0.1, beat: 1.4, swing: 0.4 };
    case 'groom': return kind === 'rabbit' ? { hips: 0.62, chest: 1.45, head: 0.4 + 0.12 * s(t * 11), paw: 1, tail: 0 } : { hips: 0.36, chest: 0.97, neck: 0.3, head: 0.3 + 0.16 * s(t * 7), turn: 0.35, paw: 1, tail: -0.35, beat: 0.8, swing: 0.2 };
    case 'play': return { tail: 0.6, beat: 14, swing: 0.6, ears: 0.2, neck: -0.05, roll: 0.06 * s(t * 5) };
    case 'startle': return { hips: 0.8, chest: 0.74, neck: 0.12, head: -0.15, ears: 1, tail: cat ? 0.9 : -0.6, roll: 0.012 * s(t * 46) };
    case 'eat': return { chest: 0.8, neck: 0.95, head: 0.45 + 0.1 * s(t * 10), tail: dog ? 0.35 : -0.05, beat: dog ? 9 : 1, swing: 0.3 };
    case 'shake': return { roll: 0.34 * s(t * 34), head: 0.1, tilt: 0.3 * s(t * 34 + 1), tail: 0.2, beat: 30, swing: 0.4, ears: 0.4 };
    default: return { turn: 0.16 * s(t * 0.6 + seed * 5), tail: dog ? 0.12 : cat ? 0.2 : 0, beat: dog ? 4 : 0.9, swing: dog ? 0.25 : 0.2 };
  }
};
/** Where in its cycle every leg is, how much of it a foot stands, how far a cycle carries, as a share of the height, and how high the foot is lifted. */
interface Step { shift: [number, number, number, number]; duty: number; carry: number; lift: number; bob: number }
const WALK: Step = { shift: [0.25, 0.75, 0, 0.5], duty: 0.64, carry: 1.7, lift: 0.17, bob: 0.02 }, TROT: Step = { shift: [0, 0.5, 0.5, 0], duty: 0.48, carry: 2.7, lift: 0.26, bob: 0.05 }, RUN: Step = { shift: [0.52, 0.62, 0, 0.1], duty: 0.34, carry: 4.4, lift: 0.34, bob: 0.13 }, HOP: Step = { shift: [0.5, 0.56, 0, 0.02], duty: 0.36, carry: 4.2, lift: 0.4, bob: 0.62 };

const q0 = new Quaternion(), e0 = new Euler(), v0 = new Vector3(), v1 = new Vector3();
const between = (a: number, b: number, k: number) => a + (b - a) * k, ease = (t: number) => t * t * (3 - 2 * t);

/** One living pet: a common shape on bones of its own. Feet that stand stay where they are on the ground, whatever the speed. */
export class Pet {
  readonly object = new Group(); readonly kind; private readonly body = new Group(); private readonly mesh: SkinnedMesh; private readonly bones: Bone[]; private readonly rest: Vector3[]; private readonly stand; private readonly now: Want = { ...REST }; private phase = Math.random(); private time = Math.random() * 30; private wagged = 0; private going = 0; private level = 0; private readonly feet: { y: number; z: number; pitch: number }[] = Array.from({ length: 4 }, () => ({ y: 0, z: 0, pitch: 0 })); private flap = 0; private air = 0; private blink = 0;
  motion: PetMotion = 'stand'; readonly seed = Math.random() * 6;
  constructor(readonly breed: BreedCode, private readonly model: PetModel, coat: Material) {
    this.kind = KIND[breed]; const { root, bones, rest, skeleton } = skeletonOf(model); this.bones = bones; this.rest = rest; this.stand = standing(breed); this.mesh = new SkinnedMesh(model.levels[0], coat); this.mesh.add(root); this.mesh.bind(skeleton); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.body.add(this.mesh); this.object.add(this.body); this.update(0, 0);
  }
  set detail(l: number) { if (l === this.level) return; this.level = l; this.mesh.geometry = this.model.levels[l] as BufferGeometry; this.mesh.castShadow = l === 0; }
  /** Half of the length from nose to tail, roughly. */ get reach() { return this.stand ? this.stand.long * 0.5 + this.stand.high * 0.62 : 0.25; }
  get tall() { return this.stand ? this.stand.high * 1.9 : 0.3; }
  private turn(i: number, x: number, y = 0, z = 0) { this.bones[i].quaternion.setFromEuler(e0.set(x, y, z)); }
  /** speed: metres per second over the ground. */
  update(dt: number, speed: number) { this.time += dt; if (this.kind === 'bird') this.fly(dt); else this.walk(dt, speed); }

  private walk(dt: number, speed: number) {
    const st = this.stand!, h = st.high, t = this.time, moving = speed > 0.12, want = { ...REST, ...wants(this.motion, this.kind, t, this.seed) }, k = 1 - Math.exp(-dt * 7), n = this.now; if (dt) for (const key of Object.keys(n) as (keyof Want)[]) n[key] = STEADY.has(key) ? want[key] : between(n[key], want[key], this.motion === 'shake' || this.motion === 'startle' ? 1 - Math.exp(-dt * 24) : k);
    this.going += ((moving ? 1 : 0) - this.going) * (1 - Math.exp(-dt * 9)); const g: Step = this.kind === 'rabbit' ? HOP : speed > 3.2 ? RUN : speed > 1.5 ? TROT : WALK, size = this.kind === 'rabbit' ? h * 1.1 : h; const carry = g.carry * size * (this.kind === 'rabbit' ? 1 : Math.min(1.6, 0.72 + speed * (g === WALK ? 0.24 : g === TROT ? 0.12 : 0.07))); this.phase = (this.phase + speed * dt / carry) % 1;
    const wave = Math.sin(this.phase * Math.PI * (g === WALK || g === TROT ? 4 : 2) + 0.6), up = this.kind === 'rabbit' ? Math.max(0, Math.sin((this.phase - 0.3) * Math.PI * 2)) : 0.5 + 0.5 * wave, lift = this.going * g.bob * size * up + n.hop * h, breath = Math.sin(t * 2.4 + this.seed) * 0.004 * (1 - this.going);
    // The back: hips and shoulders at their heights, the trunk keeps its length between them.
    const spare = ROOM[this.breed] ?? [0, 0, 0], sunk = Math.min(1, Math.max(0, (1 - n.hips) / 0.6)), crouch = Math.min(1, Math.max(0, (1 - n.chest) / 0.6)), hipY = h * n.hips + lift + breath + sunk * (spare[0] + (spare[1] - spare[0]) * crouch), chestY = h * 1.02 * n.chest + lift * (g === RUN || g === HOP ? 1.25 : 1) + breath + crouch * spare[1], rise = Math.max(-0.95, Math.min(0.95, (chestY - hipY) / st.long)), rock = this.going * (g === RUN || g === HOP ? 0.16 * Math.sin(this.phase * Math.PI * 2) : 0), pitch = -Math.asin(rise) + rock, back = Math.cos(pitch) * st.long, sat = 1 - Math.min(1, Math.max(0, (n.hips - 0.36) / 0.5)), hipZ = -st.long / 2 + (st.long - back) * (n.chest > 0.7 ? 1 : 0.5) * 0.9;
    this.bones[B.hips].position.set(0, hipY, hipZ); this.turn(B.hips, pitch); this.turn(B.chest, 0); this.body.rotation.z = n.roll;
    const nod = this.going * (g === WALK ? 0.05 : 0.03) * Math.sin(this.phase * Math.PI * 4); this.turn(B.neck, -pitch * 0.75 + n.neck + nod, n.turn * 0.4, 0); this.turn(B.head, -pitch * 0.25 + n.head - n.neck * 0.45 - nod, n.turn * 0.6, n.tilt + 0.06 * Math.sin(t * 0.37 + this.seed)); this.wagged += dt * n.beat; const wag = Math.sin(this.wagged) * n.swing; this.turn(B.tail1, (n.tail + spare[2] * sunk * (1 - crouch)) * 0.9 - pitch * 0.5, wag * 0.8); this.turn(B.tail2, n.tail * 0.35 * (this.kind === 'cat' ? 1 : 0.4), wag * 0.7 + 0.2 * Math.sin(this.wagged - 0.7) * n.swing); this.turn(B.tail3, 0, wag * 0.5 + 0.35 * Math.sin(this.wagged - 1.2) * n.swing);
    // Ears swing a little behind the steps; now and then one twitches.
    this.blink -= dt; if (this.blink < -0.18) this.blink = 1.5 + Math.random() * 5; const twitch = this.blink < 0 ? 0.3 : 0, loose = this.breed === 'golden' || this.breed === 'poodle' ? 0.35 : this.kind === 'rabbit' ? 0.24 : 0.05, flop = -this.going * loose * wave - n.ears * (loose > 0.2 ? 0.7 : 0.55); this.turn(B.earL, flop, 0, -0.35 * n.ears * (loose > 0.3 ? -0.4 : 1) - twitch); this.turn(B.earR, flop, 0, 0.35 * n.ears * (loose > 0.3 ? -0.4 : 1));
    for (let i = 0; i < 4; i++) {
      const leg = st.legs[i], front = i < 2, f = (this.phase + g.shift[i]) % 1, reach = carry * g.duty, plant = this.feet[i]; let z = 0, y = 0, tip = 0;
      if (f < g.duty) { z = reach * (0.5 - f / g.duty); tip = Math.max(0, f / g.duty - 0.75) * 1.6; } else { const w = (f - g.duty) / (1 - g.duty), e = ease(w); z = reach * (e - 0.5); y = Math.sin(Math.PI * w) * g.lift * size; tip = 0.9 * Math.sin(Math.PI * w) * (1 - w); }
      z *= this.going; y *= this.going; tip *= this.going; const low = front ? 0 : sat; let tz = leg.foot.at(2)! + z + (front ? 0 : low * (hipZ + st.long / 2 + h * 0.42)), ty = leg.foot[1] + y + n.hop * h * 0.9; if (n.reach > 0.02) { tz += n.reach * (front ? h * 0.5 : h * 0.1); } if (front && i === 0 && n.paw > 0.02) { ty += n.paw * h * (this.kind === 'rabbit' ? 0.85 : 0.72); tz += n.paw * h * 0.16; } if (front && i === 1 && n.paw > 0.02 && this.kind === 'rabbit') { ty += n.paw * h * 0.85; tz += n.paw * h * 0.16; }
      plant.y = ty; plant.z = tz; plant.pitch = tip; this.place(i, ty, tz, tip, hipY, hipZ, pitch, front);
    }
  }
  /** Bends a leg so that its paw reaches a place given in the space of the pet. Everything turns about the axis across the body. */
  private place(i: number, y: number, z: number, tip: number, hipY: number, hipZ: number, pitch: number, front: boolean) {
    const leg = this.stand!.legs[i], bone = B.legs + i * 3, root = this.rest[B.hips], cos = Math.cos(pitch), sin = Math.sin(pitch), jy = leg.hip[1] - root.y, jz = leg.hip[2] - root.z, oy = hipY + jy * cos - jz * sin, oz = hipZ + jy * sin + jz * cos, dy = y - oy, dz = z - oz, ly = dy * cos + dz * sin, lz = -dy * sin + dz * cos;
    const u1 = leg.knee[1] - leg.hip[1], u2 = leg.knee[2] - leg.hip[2], w1 = leg.foot[1] - leg.knee[1], w2 = leg.foot[2] - leg.knee[2], a = Math.hypot(u1, u2), b = Math.hypot(w1, w2), far = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-3, Math.hypot(ly, lz))), aim = Math.atan2(lz, -ly), open = Math.acos(Math.min(1, Math.max(-1, (a * a + far * far - b * b) / (2 * a * far)))), bend = Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - far * far) / (2 * a * b)))), way = front ? -1 : 1, upper = aim + way * open, lower = upper - way * (Math.PI - bend);
    const restUpper = Math.atan2(u2, -u1), restLower = Math.atan2(w2, -w1), turnUpper = restUpper - upper, turnLower = restLower - lower - turnUpper; this.turn(bone, turnUpper); this.turn(bone + 1, turnLower); this.turn(bone + 2, -pitch - turnUpper - turnLower + tip);
  }

  private fly(dt: number) {
    const t = this.time, flying = this.motion === 'fly', turn = (i: number, x: number, y = 0, z = 0) => this.turn(i, x, y, z); this.air += ((flying ? 1 : 0) - this.air) * (1 - Math.exp(-dt * 6)); this.flap += dt * between(2, 21, this.air); const a = this.air, beat = Math.sin(this.flap), open = a * (1.15 + 0.75 * beat), lag = a * (0.25 + 0.6 * Math.sin(this.flap - 0.9)), ruffle = this.motion === 'startle' || this.motion === 'shake' ? 0.25 * Math.sin(t * 30) : 0;
    this.bones[P.body].position.set(0, 0.12 + a * 0.02 * -beat, 0); turn(P.body, a * 0.85 + (this.motion === 'sit' ? 0.12 : 0)); const look = Math.floor(t * 0.7 + this.seed), dart = Math.sin(look * 12.9898 + this.seed) * 0.7; turn(P.head, -a * 0.75 + 0.1 * Math.sin(t * 1.1) + (this.motion === 'sniff' ? 0.6 : 0), dart * (1 - a), 0.25 * Math.sin(look * 4.1) * (1 - a)); turn(P.wingL, a * 0.35, 0, open + ruffle); turn(P.tipL, 0, 0, lag); turn(P.wingR, a * 0.35, 0, -open - ruffle); turn(P.tipR, 0, 0, -lag); turn(P.tail, a * 0.3 + 0.05 * Math.sin(t * 1.7)); turn(P.legL, a * 1.1); turn(P.legR, a * 1.1);
  }
  /** Where a paw is now, in metres of the pet, for tests: whether it stands and how far ahead. */
  paw(i: number) { return this.feet[i]; }
  /** A bone's place in the world. */
  joint(i: number, out: Vector3) { return this.bones[i].getWorldPosition(out); }
  dispose() { this.mesh.skeleton.dispose(); this.object.removeFromParent(); this.object.clear(); }
}
void q0; void v0; void v1;
