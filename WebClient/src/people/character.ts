import { AnimationAction, AnimationMixer, Bone, type BufferAttribute, Color, Euler, Group, LoopOnce, LoopRepeat, Matrix4, type MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { ChibiAvatar } from './chibi';
import type { ChibiAnim, ChibiExpression, ChibiStyle } from './chibi-style';
import { Face, type Mood } from './face';
import { boneName, type Levels, type People } from './library';
import { faceFor, outfitFor, sizeOf, type CharacterLook } from './look';
import { personMaterial } from './material';
import { sharedPicture } from './pictures';

export type { CharacterLook } from './look';
interface Part { mesh: SkinnedMesh; levels: Levels; material: MeshStandardMaterial; picture: string; head: boolean }
/** How light skin is, from the lightest to the darkest a player can choose; 0.35 is the skin of the picture. */
const toneOf = (value: number) => { const v = value - 0.35; return v < 0 ? new Color(1 - v * 0.28, 1 - v * 0.32, 1 - v * 0.42) : new Color(1 - v * 0.62, 1 - v * 0.78, 1 - v * 0.88); };

/** Photographs were taken in different light: brings the skin of everybody halfway to a common one. */
const COMMON = [0.655, 0.335, 0.205], even = (own: readonly number[]) => new Color(...COMMON.map((c, k) => (c / own[k]) ** 0.6) as [number, number, number]);

/** One animated person: a head and a dressed body from the library on a skeleton of their own size. */
export class Character {
  /** Pictures with every detail for people close by; off for weak devices. */
  static fine = true;
  readonly object = new Group(); height = 1.7;
  private mixer!: AnimationMixer; private parts: Part[] = []; private actions = new Map<string, AnimationAction>(); private current = ''; private lod = -1; private hip: [number, number, number] = [0, 1, 0]; private skeleton: Skeleton | null = null;
  private build = 0; private face: Face | null = null; private chibi: ChibiAvatar | null = null; private blinkTimer = 2 + Math.random() * 3; private blinkLeft = 0; private elapsed = Math.random() * 10; private bones = new Map<string, Bone>(); private readonly posed = new Map<Bone, { rest: Quaternion; shown: Quaternion }>(); private breath = Math.random() * 6;
  /** Direction of something worth looking at, relative to the body; null looks straight ahead. */ look: { yaw: number; pitch: number } | null = null; private readonly turn = { yaw: 0, pitch: 0 };
  constructor(private readonly people: People, private readonly detail: 'high' | 'low' = 'low') {}

  async setLook(look: CharacterLook): Promise<void> {
    const build = ++this.build, { people } = this, who = people.model(faceFor(people.all, look).id), { model, tint } = outfitFor(people.all, look), dress = people.model(model.id), far = [`${who.id}_head_s`, `${dress.id}_body_s`];
    const [head, body] = await Promise.all([people.head(who.id, dress.id), people.body(dress.id), ...far.map(f => sharedPicture(f).ready.catch(() => {})), ...(this.detail === 'high' ? [`${who.id}_head`, `${dress.id}_body`].map(f => sharedPicture(f).ready.catch(() => {})) : [])]) as [Levels, Levels];
    if (build !== this.build) return;   // a newer look replaced this one while loading
    this.clear(); const { tall, wide } = sizeOf(look), places = dress.bones.slice(), at = (i: number): [number, number, number] => places[i] ??= at(people.info.bones[i].parent), list = people.info.bones;
    const bones = list.map(b => { const o = new Bone(); o.name = boneName(b.name); return o; }); list.forEach((b, i) => { const p = new Vector3(...at(i)); if (b.parent >= 0) { p.sub(new Vector3(...at(b.parent))); bones[b.parent].add(bones[i]); } bones[i].position.copy(p); });
    // Chibi silhouette: compact chubby body + big adorable head on the real skeleton so all animations keep working.
    const [hx, hy, hz] = at(0), bodyW = wide * 1.12, bodyT = tall * 0.78;
    bones[0].scale.set(bodyW, bodyT, bodyW); bones[0].position.set(hx * bodyW, hy * bodyT, hz * bodyW);
    this.hip = [hx * bodyW, hy * bodyT, hz * bodyW]; this.height = ((look.appearance['body.height_cm'] ?? 168) / 100) * 0.92;
    const boneByName = new Map(bones.map(b => [b.name, b]));
    const chibiHead = boneByName.get('head'); if (chibiHead) { chibiHead.scale.set(1.92, 1.88, 1.92); chibiHead.position.y -= 0.03; }
    const chibiNeck = boneByName.get('neck01'); if (chibiNeck) chibiNeck.scale.set(0.95, 0.78, 0.95);
    for (const side of ['L', 'R']) {
      const hand = boneByName.get(`wrist_${side}`); if (hand) hand.scale.set(1.22, 1.22, 1.22);
      const foot = boneByName.get(`foot_${side}`); if (foot) foot.scale.set(1.18, 1.05, 1.22);
    }
    this.skeleton = new Skeleton(bones, list.map((_, i) => new Matrix4().makeTranslation(...at(i).map(v => -v) as [number, number, number]))); this.object.add(bones[0]);
    const tone = toneOf(look.appearance['skin.tone'] ?? 0.35).multiply(even(who.skin)), match = tone.clone().multiply(new Color(...who.neck.map((v, k) => Math.min(2, v / dress.neck[k])) as [number, number, number])), fine = this.detail === 'high' && Character.fine;
    const add = (levels: Levels, picture: string, isHead: boolean) => {
      const material = personMaterial(sharedPicture(`${picture}_s`).texture, fine ? sharedPicture(`${picture}_n`, false).texture : null, { skin: isHead ? tone : match, tint: tint && !isHead ? new Color(tint) : null, shirt: dress.body.dye ?? 0.3 }, isHead, isHead && who.head.aspect > 1), mesh = new SkinnedMesh(levels[0], material); mesh.bind(this.skeleton!, new Matrix4()); mesh.receiveShadow = true;
      // A shadow has no small details: it is drawn from the next simpler shape.
      let shown: BufferAttribute | null = null; mesh.onBeforeShadow = () => { const g = mesh.geometry; shown = g.index; g.index = levels[Math.min(this.lod + 1, levels.length - 1)].index; }; mesh.onAfterShadow = () => { mesh.geometry.index = shown; };
      this.object.add(mesh); this.parts.push({ mesh, levels, material, picture, head: isHead });
    };
    add(body, `${dress.id}_body`, false); add(head, `${who.id}_head`, true);
    // Replace realistic scanned visuals with our GLB-backed 3D Chibi avatar.
    for (const p of this.parts) p.mesh.visible = false;
    this.chibi = new ChibiAvatar(look, this.pendingStyle ?? undefined); this.chibi.previewExpression = this.pendingExpr; this.chibi.previewAnim = this.pendingAnim; this.chibi.setHeadVisible(!this.hollow); this.object.add(this.chibi.root);
    const { mood } = this; this.face = new Face(people.expressions); this.face.mood = mood; this.bones = new Map(bones.map(b => [b.name, b])); this.posed.clear(); this.mixer = new AnimationMixer(this.object);
    const resume = this.current || 'idle'; this.current = ''; this.play(resume, 0); this.lod = -1; this.setLod(0); this.settleFace();
  }
  private pendingStyle: ChibiStyle | null = null; private pendingExpr: ChibiExpression | null = null; private pendingAnim: ChibiAnim | null = null;
  /** Instant zero-reload live customization for Character Creator sliders & modular outfits. */
  updateChibi(look: CharacterLook, style?: ChibiStyle): void { if (style) this.pendingStyle = style; this.chibi?.updateCustomization(look, style); }
  setChibiExpression(expr: ChibiExpression | null): void { this.pendingExpr = expr; if (this.chibi) this.chibi.previewExpression = expr; }
  setChibiAnim(anim: ChibiAnim | null): void { this.pendingAnim = anim; if (this.chibi) this.chibi.previewAnim = anim; }
  get chibiAvatar(): ChibiAvatar | null { return this.chibi; }

  private feeling: Mood = 'calm';
  get mood() { return this.feeling; }
  set mood(m: Mood) { this.feeling = m; if (this.face) this.face.mood = m; }
  private wear() { const strengths = this.parts.find(p => p.head)?.mesh.morphTargetInfluences; if (strengths) this.face?.write(strengths); }
  /** Moves the face at once instead of over a few frames. */
  settleFace() { this.face?.settle(); this.wear(); }

  /** Cross-fades to an animation. Repeating the current one does nothing. */
  play(name: string, fade = 0.22): void {
    if (name === this.current || !this.mixer) { if (!this.mixer) this.current = name; return; }
    let next = this.actions.get(name);
    if (!next) { next = this.mixer.clipAction(this.people.clip(name, this.hip)); if (!this.people.loops.get(name)) { next.setLoop(LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(LoopRepeat, Infinity); this.actions.set(name, next); }
    const previous = this.actions.get(this.current); next.reset().setEffectiveWeight(1).play(); if (previous && fade > 0) previous.crossFadeTo(next, fade, false); else previous?.stop(); this.current = name;
  }
  get playing() { return this.current; }
  get level() { return this.lod; }
  /** Women have movements of their own where they were recorded. */
  own(name: string, gender: string) { return gender !== 'male' && this.people.loops.has(`${name}F`) ? `${name}F` : name; }
  /** Metres per second at which the feet of a movement stand still on the ground, or 0. */
  natural(name: string) { return this.people.speed(name) * this.height / 1.72; }
  /** Matches foot speed to ground speed. */
  setRate(rate: number) { const a = this.actions.get(this.current); if (a) a.timeScale = rate; }
  duration(name: string) { return this.people.duration(name); }
  /** Holds something upright in the right hand, such as an umbrella. */
  hold = false; private grip = 0;
  /** The hand that holds, in the world. */
  hand(out: Vector3) { const w = this.bones.get('wrist_R'); if (!w) return false; w.getWorldPosition(out); return this.grip > 0.6; }
  private static readonly parent = new Quaternion(); private static readonly wanted = new Quaternion(); private static readonly along = new Vector3(); private static readonly aim = new Vector3();
  /** Turns a part of the arm into a direction, given in the space of the body. between: a bone on the way that is straightened. */
  private point(from: string, to: string, between: string | null, x: number, y: number, z: number) {
    const a = this.bones.get(from), b = this.bones.get(to), m = between ? this.bones.get(between) : null; if (!a || !b) return; const q = Character.parent.identity(); for (let p = a.parent; p && p !== this.object; p = p.parent) q.premultiply(p.quaternion);
    Character.aim.set(x, y, z).normalize().applyQuaternion(q.invert()); Character.along.copy(b.position); if (m) Character.along.add(m.position); a.quaternion.slerp(Character.wanted.setFromUnitVectors(Character.along.normalize(), Character.aim), this.grip); m?.quaternion.slerp(Character.wanted.identity(), this.grip);
  }
  private carry(dt: number) { this.grip += ((this.hold ? 1 : 0) - this.grip) * (1 - Math.exp(-dt * 7)); if (this.grip < 0.02) return; this.point('upperarm01_R', 'lowerarm01_R', null, -0.22, -0.95, 0.2); this.point('lowerarm01_R', 'wrist_R', 'lowerarm02_R', 0.2, 0.62, 0.76); }
  update(dt: number) {
    this.elapsed += dt; this.mixer?.update(dt); this.carry(dt); if (this.lod === 0) this.live(dt);
    if (this.chibi) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) { this.blinkTimer = 2.4 + Math.random() * 3.6; this.blinkLeft = 0.16; }
      if (this.blinkLeft > 0) this.blinkLeft -= dt;
      const asleep = this.current === 'sleep', talk = /talk|phone|sitTalk/i.test(this.current);
      this.chibi.sync({ bones: this.bones, playing: this.current, mood: asleep ? 'asleep' : this.feeling, blink: this.blinkLeft > 0, talking: talk && Math.sin(this.elapsed * 14) > 0, elapsed: this.elapsed, lookYaw: this.turn.yaw, lookPitch: this.turn.pitch });
    }
  }
  private static readonly step = new Quaternion(); private static readonly angles = new Euler();
  /** Adds a small rotation on top of the animation, which may not rewrite a bone that did not change. */
  private lean(name: string, x: number, y: number, z = 0) {
    const b = this.bones.get(name); if (!b) return; let p = this.posed.get(b); if (!p) this.posed.set(b, p = { rest: b.quaternion.clone(), shown: b.quaternion.clone() });
    if (!b.quaternion.equals(p.shown)) p.rest.copy(b.quaternion); b.quaternion.copy(p.rest).multiply(Character.step.setFromEuler(Character.angles.set(x, y, z))); p.shown.copy(b.quaternion);
  }
  /** What a body does without being asked: breathing, blinking, glancing, turning the head towards someone. */
  private live(dt: number) {
    const f = this.face; if (!f) return; const asleep = this.current === 'sleep', effort = /sprint|jog/.test(this.current) ? 2.2 : 1, still = Math.min(1, dt * 4); this.breath += dt * effort * (asleep ? 1.1 : 1.6);
    f.mood = asleep ? 'asleep' : this.feeling === 'calm' && /^sprint/.test(this.current) ? 'focused' : this.feeling; f.talking = /talk|phone|sitTalk/i.test(this.current); f.update(dt); this.wear();
    const w = this.look ?? { yaw: 0, pitch: 0 }, reach = Math.abs(w.yaw) > 1.9 ? 0 : 1; this.turn.yaw += (Math.max(-1.05, Math.min(1.05, w.yaw)) * reach - this.turn.yaw) * still; this.turn.pitch += (Math.max(-0.45, Math.min(0.45, w.pitch)) * reach - this.turn.pitch) * still;
    const air = Math.sin(this.breath) * 0.018 * effort, { yaw, pitch } = this.turn; this.lean('spine02', -air, yaw * 0.08); this.lean('neck01', air * 0.7 + pitch * 0.3, yaw * 0.32); this.lean('head', pitch * 0.45 + Math.sin(this.breath * 0.45) * 0.025, yaw * 0.42 + Math.sin(this.breath * 0.32) * 0.035, Math.sin(this.breath * 0.25) * 0.032);
    for (const s of ['L', 'R']) this.lean(`eye_${s}`, f.gaze.y + pitch * 0.2, f.gaze.x + yaw * 0.15);
  }

  private close = true; private shadow = true; private hollow = false;
  /** Hides the head while the player looks out of it. */
  set headless(on: boolean) { if (on === this.hollow) return; this.hollow = on; for (const p of this.parts) if (p.head) p.mesh.visible = false; this.chibi?.setHeadVisible(!on); }
  /** 0 everything, 1 for people nearby, 2 for people far away. close: a camera within arm's reach; shadow: throws one. */
  setLod(level: number, close = true, shadow = level < 2) {
    if (level === this.lod && close === this.close && shadow === this.shadow) return; this.lod = level; this.close = close; this.shadow = shadow;
    for (const p of this.parts) { p.mesh.geometry = p.levels[Math.min(level, p.levels.length - 1)]; p.mesh.visible = false; p.mesh.castShadow = false; this.paint(p, level === 0); }
    this.chibi?.setHeadVisible(!this.hollow);
  }
  /** Close people get the large picture as soon as it is there. */
  private paint(p: Part, near: boolean) {
    const build = this.build; if (!near) { p.material.map = sharedPicture(`${p.picture}_s`).texture; return; }
    const large = sharedPicture(p.picture); void large.ready.then(() => { if (build === this.build && this.lod === 0) p.material.map = large.texture; }).catch(() => {});
  }

  private clear() { this.mixer?.stopAllAction(); this.actions.clear(); this.chibi?.dispose(); this.chibi = null; for (const p of this.parts) p.material.dispose(); this.skeleton?.dispose(); this.skeleton = null; this.parts = []; this.object.clear(); }
  dispose() { this.build++; this.clear(); this.object.removeFromParent(); }
}
