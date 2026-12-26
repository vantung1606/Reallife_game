import { Euler, Quaternion, AnimationAction, AnimationMixer, Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LoopOnce, LoopRepeat, Material, Matrix4, MeshStandardMaterial, type MeshStandardMaterialParameters, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import { boneName, type CharacterPack, type MeshData } from './pack';
import { fitGarment, shapeBody, smoothNormals, type Appearance, type Gender } from './shape';
import { underLamps } from '../world/night';
import { Face, type Mood } from './face';
import { pressHair } from './hat';
import { clothMaterial, eyeMaterial, hairMaterial, skinMaterial } from './materials';
import { refine, strandDirections, type Surface } from './refine';
import { paintSkin, sharedTexture } from './skin';

export interface CharacterLook { gender: Gender; appearance: Appearance; items: string[] }
interface Part { mesh: SkinnedMesh; indices: BufferAttribute[]; near: boolean; /** The same surface with four times as many triangles, for close-ups. */ fine?: BufferAttribute; /** Eyes are drawn a little further than lashes and teeth. */ eyes?: boolean; /** Sits on the head: hair. */ head: boolean }
const lit = (p: MeshStandardMaterialParameters) => underLamps(new MeshStandardMaterial(p));
/** Eye colours by how much light the iris reflects: near black, dark brown, brown, hazel, green, blue. */
const IRIS = ['#24140d', '#40261a', '#653f22', '#86662f', '#65744a', '#6789a3'];
const irisColor = (value: number) => { const at = Math.min(0.999, Math.max(0, value)) * (IRIS.length - 1), i = Math.floor(at); return new Color(IRIS[i]).lerp(new Color(IRIS[i + 1]), at - i); };
/** Clothes with more corners than this are round enough as they are. */
const SMOOTH = 10_000;
const UNDERWEAR = { top: 'top_sport_f', bottom: 'bottom_shorts_f' };

/** Points of the lower garment that lie above the hem of the upper one, looked at in sectors around the body. Metres. */
function beneath(hem: Uint16Array, top: Float32Array, bottom: Float32Array): number[] {
  const parts = 24, edge = new Float32Array(parts).fill(NaN); let x = 0, z = 0; for (const v of hem) { x += top[v * 3] / hem.length; z += top[v * 3 + 2] / hem.length; }
  const sector = (p: Float32Array, v: number) => Math.min(parts - 1, Math.floor((Math.atan2(p[v * 3] - x, p[v * 3 + 2] - z) / Math.PI + 1) / 2 * parts));
  for (const v of hem) { const s = sector(top, v); edge[s] = Math.min(Number.isNaN(edge[s]) ? 1e9 : edge[s], top[v * 3 + 1]); }
  const out: number[] = []; for (let v = 0; v < bottom.length / 3; v++) { const s = sector(bottom, v), h = [edge[(s + parts - 1) % parts], edge[s], edge[(s + 1) % parts]].filter(e => !Number.isNaN(e)); if (h.length && bottom[v * 3 + 1] > Math.max(...h) + 0.012) out.push(v); } return out;
}
/** One animated person. The mesh is shaped once on the CPU, so many characters cost no per-frame morphing. */
export class Character {
  /** Pixels of a painted skin: of the player, and of everyone else. */
  static readonly skin = { high: 2048, low: 512 };
  readonly object = new Group();
  height = 1.7;
  private mixer!: AnimationMixer;
  private parts: Part[] = [];
  private actions = new Map<string, AnimationAction>();
  private current = '';
  private lod = -1;
  private hip: [number, number, number] = [0, 1, 0];
  private build = 0; private face: Face | null = null; private bones = new Map<string, Bone>(); private readonly posed = new Map<Bone, { rest: Quaternion; shown: Quaternion }>(); private breath = Math.random() * 6;
  /** Direction of something worth looking at, relative to the body; null looks straight ahead. */ look: { yaw: number; pitch: number } | null = null; private readonly turn = { yaw: 0, pitch: 0 };

  constructor(private readonly pack: CharacterPack, private readonly detail: 'high' | 'low' = 'low') {}

  async setLook(look: CharacterLook): Promise<void> {
    const build = ++this.build, a = look.appearance, { pack } = this; await pack.need([...look.items, ...Object.values(UNDERWEAR), ...(pack.info.hair[Math.round(a['hair.style'] ?? 0)] ? [`hair_${pack.info.hair[Math.round(a['hair.style'] ?? 0)]}`] : [])]); if (build !== this.build) return;
    const hairColor = new Color().setHSL((a['hair.color_hue'] ?? 25) / 360, 0.4, 0.0035 + (a['hair.color_value'] ?? 0.15) ** 1.7 * 0.42).lerp(new Color('#97928c'), Math.min(0.85, Math.max(0, (a['skin.ageing'] ?? 0) - 0.55) * 2.2)), style = Math.round(a['hair.style'] ?? 0), hair = style < pack.info.hair.length ? pack.garment(`hair_${pack.info.hair[style]}`) : undefined;
    const skin = await paintSkin(pack, look.gender, a, Character.skin[this.detail], hair?.scalp ? { scalp: hair.scalp, color: `#${hairColor.getHexString()}` } : undefined);
    if (build !== this.build) { skin.dispose(); return; }   // a newer look replaced this one while loading
    // People in the street are shaped piece by piece between pictures; nobody sees them before they are complete.
    const rest = this.detail === 'low' ? () => new Promise<void>(r => { setTimeout(r, 4); }) : null; if (rest) await rest();
    const { positions, scale } = shapeBody(pack, look.gender, a);
    const items = look.items.filter(i => pack.garment(i)), slots = new Map(pack.info.clothes.map(c => [c.code, c.slot]));
    for (const [slot, code] of Object.entries(UNDERWEAR)) if (!items.some(i => slots.get(i) === slot || slots.get(i) === 'dress')) items.push(code);
    const fitted: { code: string; garment: NonNullable<ReturnType<CharacterPack['garment']>>; positions: Float32Array }[] = []; for (const code of items) { if (rest) await rest(); fitted.push({ code, garment: pack.garment(code)!, positions: fitGarment(pack.garment(code)!, positions) }); }
    let floor = 1e9;
    for (const v of pack.body.source) floor = Math.min(floor, positions[v * 3 + 1]);
    for (const f of fitted) if (slots.get(f.code) === 'footwear') for (let i = 1; i < f.positions.length; i += 3) floor = Math.min(floor, f.positions[i]);
    const place = (p: Float32Array) => { for (let i = 0; i < p.length; i += 3) { p[i] *= scale; p[i + 1] = (p[i + 1] - floor) * scale; p[i + 2] *= scale; } return p; };

    const brows = pack.garment(look.gender === 'male' ? 'brows_male' : 'brows')!, browPositions = fitGarment(brows, positions), thickness = 1 + (a['face.brow_thickness'] ?? 0) * 0.45;
    let browMean = 0; for (let i = 1; i < browPositions.length; i += 3) browMean += browPositions[i] / (browPositions.length / 3);
    for (let i = 1; i < browPositions.length; i += 3) browPositions[i] = browMean + (browPositions[i] - browMean) * thickness;
    const small = (['eyes', 'lashes', 'teeth', 'tongue'] as const).map(k => ({ garment: pack.garment(k)!, positions: fitGarment(pack.garment(k)!, positions), key: k }));
    const hairPositions = hair && fitGarment(hair, positions);

    place(positions); fitted.forEach(f => place(f.positions)); place(browPositions); small.forEach(s => place(s.positions)); const hat = fitted.find(f => slots.get(f.code) === 'hat'); if (hairPositions) { place(hairPositions); if (hat && hat.garment.finish !== 'straw') pressHair(hairPositions, hat.positions); }
    const heads = pack.info.bones.map(b => { const v = new Vector3(); for (const j of b.head) v.add(new Vector3(positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2])); return v.divideScalar(b.head.length); });
    const bones = pack.info.bones.map(b => { const o = new Bone(); o.name = boneName(b.name); return o; });
    pack.info.bones.forEach((b, i) => { bones[i].position.copy(heads[i]); if (b.parent >= 0) { bones[i].position.sub(heads[b.parent]); bones[b.parent].add(bones[i]); } });
    const skeleton = new Skeleton(bones, heads.map(h => new Matrix4().makeTranslation(-h.x, -h.y, -h.z)));

    if (rest) await rest(); if (build !== this.build) { skin.dispose(); return; }
    this.clear();
    this.object.add(bones[0]);
    this.hip = [heads[0].x, heads[0].y, heads[0].z]; this.height = (a['body.height_cm'] ?? 168) / 100;
    const hidden = new Set<number>(); fitted.forEach(f => f.garment.hides.forEach(v => hidden.add(v)));
    // Trousers cover the ankle: socks and skin just above the hem are left out so they cannot poke through.
    const trousers = fitted.find(f => slots.get(f.code) === 'bottom'), shoes = fitted.find(f => slots.get(f.code) === 'footwear'), tucked = new Set<number>();
    if (trousers) { let hem = 1e9; for (let i = 1; i < trousers.positions.length; i += 3) hem = Math.min(hem, trousers.positions[i]); const top = 0.03; for (const v of pack.body.source) { const y = positions[v * 3 + 1]; if (y > hem + top && y < hem + 0.3 && Math.abs(positions[v * 3]) < 0.35) hidden.add(v); } if (shoes) for (let v = 0; v < shoes.positions.length / 3; v++) if (shoes.positions[v * 3 + 1] > hem + top * 0.6) tucked.add(v); }
    // A top worn outside: the waistband under it is left out.
    const over = fitted.find(f => f.garment.hem?.length), under = new Set<number>(); if (over && trousers) beneath(over.garment.hem!, over.positions, trousers.positions).forEach(v => under.add(v));
    // Skin next to covered skin sinks a few millimetres, so it cannot show through the cloth when joints bend.
    if (hidden.size) {
      const near = new Set<number>(), { source, lods } = pack.body, n = smoothNormals(positions, source, lods[0]);
      for (let pass = 0; pass < 2; pass++) { const covered = pass ? new Set([...hidden, ...near]) : hidden; for (let i = 0; i < lods[0].length; i += 3) { const t = [source[lods[0][i]], source[lods[0][i + 1]], source[lods[0][i + 2]]]; if (t.some(v => covered.has(v))) for (const v of t) if (!hidden.has(v)) near.add(v); } }
      for (const v of near) for (let k = 0; k < 3; k++) positions[v * 3 + k] -= n[v * 3 + k] * 0.01;
    }
    const headBone = pack.info.bones.findIndex(b => b.name === 'head');
    const high = this.detail === 'high', face = new Face(pack, scale), finish = high ? 'fine' : 'plain';
    const add = (data: MeshData, p: Float32Array, material: Material, near = false, skip?: Set<number>, round = false, strands = false) => {
      const count = data.source.length, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), n = smoothNormals(p, data.source, data.lods[0]);
      data.source.forEach((v, i) => { for (let k = 0; k < 3; k++) { position[i * 3 + k] = p[v * 3 + k]; normal[i * 3 + k] = n[v * 3 + k]; } });
      // Hair is made of separate strips; light must see them as one rounded volume.
      if (strands) { const c = heads[headBone]; for (let i = 0; i < position.length; i += 3) { const x = position[i] - c.x, y = Math.max(0, position[i + 1] - c.y - 0.07), z = position[i + 2] - c.z - 0.01, l = Math.hypot(x, y, z) || 1, way = Math.sign(x * normal[i] + y * normal[i + 1] + z * normal[i + 2]) || 1; let sum = 0; [x, y, z].forEach((d, k) => { sum += (normal[i + k] = normal[i + k] * way * 0.35 + d / l) ** 2; }); sum = Math.sqrt(sum) || 1; for (let k = 0; k < 3; k++) normal[i + k] /= sum; } }
      const indices = data.lods.map((l, level) => { if (!skip?.size) return new BufferAttribute(l, 1); const kept: number[] = []; for (let i = 0; i < l.length; i += 3) if ([0, 1, 2].filter(k => skip.has(data.source[l[i + k]])).length < (level ? 2 : 3)) kept.push(l[i], l[i + 1], l[i + 2]); return new BufferAttribute(Uint16Array.from(kept), 1); });
      let surface: Surface = { position, normal, uv: data.uv, joints: data.joints, weights: data.weights, index: indices[0].array as Uint16Array | Uint32Array };
      let fine: BufferAttribute | undefined; if (round && high) { surface = refine(surface); fine = new BufferAttribute(surface.index, 1); }
      const g = new BufferGeometry(); if (strands) g.setAttribute('strand', new BufferAttribute(strandDirections(surface), 3));
      g.setAttribute('position', new BufferAttribute(surface.position, 3)); g.setAttribute('normal', new BufferAttribute(surface.normal, 3)); g.setAttribute('uv', new BufferAttribute(surface.uv, 2));
      g.setAttribute('skinIndex', new BufferAttribute(surface.joints, 4)); g.setAttribute('skinWeight', new BufferAttribute(surface.weights, 4, true));
      g.setIndex(indices[0]);
      const mesh = new SkinnedMesh(g, material); mesh.bind(skeleton, new Matrix4()); mesh.castShadow = !near; mesh.receiveShadow = true;
      mesh.boundingSphere = new Sphere(new Vector3(0, this.height / 2, 0), this.height);   // fixed bound: avoids per-frame skinning on the CPU
      // A shadow has no small details: it is drawn from the next simpler shape.
      let shown: BufferAttribute | null = null; mesh.onBeforeShadow = () => { shown = g.index; g.index = indices[Math.min(this.lod + 1, indices.length - 1)]; }; mesh.onAfterShadow = () => { g.index = shown; };
      this.object.add(mesh); this.parts.push({ mesh, indices, near, fine, eyes: data === small[0].garment, head: strands }); return g;
    };
    const moves = (key: string, data: MeshData, g: BufferGeometry) => face.attach(key, data, g.getAttribute('position') as BufferAttribute, g.getAttribute('normal') as BufferAttribute);
    const age = a['skin.ageing'] ?? 0, relief = `relief_${look.gender === 'male' ? 'male' : 'female'}_${age > 0.75 ? 'old' : age > 0.25 ? 'middleage' : 'young'}`;
    moves('body', pack.body, add(pack.body, positions, skinMaterial(skin, relief, finish), false, hidden));
    for (const f of fitted) { if (rest) await rest(); add(f.garment, f.positions, clothMaterial(f.garment.map, f.garment.normalMap, f.garment.finish ?? (slots.get(f.code) === 'footwear' ? 'leather' : 'cloth'), finish, f.garment.tint), false, f === shoes ? tucked : f === trousers ? under : undefined, f.garment.lods[0].length < SMOOTH); }
    if (rest) await rest();
    if (hair && hairPositions) { add(hair, hairPositions, hairMaterial(hair.map, hairColor, hair.mean, false), false, undefined, !hair.grown, true); add(hair, hairPositions, hairMaterial(hair.map, hairColor, hair.mean, true), true, undefined, !hair.grown, true); }
    add(small[0].garment, small[0].positions, eyeMaterial(irisColor(a['eyes.color'] ?? 0.3)), true);
    moves('lashes', small[1].garment, add(small[1].garment, small[1].positions, lit({ map: sharedTexture('lashes'), color: '#3a3230', transparent: true, depthWrite: false, side: DoubleSide }), true));
    for (const part of small.slice(2)) moves(part.key, part.garment, add(part.garment, part.positions, lit({ map: sharedTexture(part.key), color: part.key === 'teeth' ? '#e6dccb' : '#a08a88', roughness: 0.38, envMapIntensity: 0.25 }), true));
    moves(brows.map, brows, add(brows, browPositions, lit({ map: sharedTexture(brows.map), color: hairColor.clone().lerp(new Color('#3a2a20'), 0.45), transparent: true, depthWrite: false, side: DoubleSide }), true));
    const mood = this.mood; this.face = face; face.mood = mood; this.bones = new Map(bones.map(b => [b.name, b])); this.posed.clear();
    this.mixer = new AnimationMixer(this.object);
    const resume = this.current || 'idle'; this.current = ''; this.play(resume, 0); this.lod = -1; this.setLod(0);
  }

  private feeling: Mood = 'calm';
  get mood() { return this.feeling; }
  set mood(m: Mood) { this.feeling = m; if (this.face) this.face.mood = m; }
  /** Moves the face at once instead of over a few frames. */
  settleFace() { this.face?.settle(); }

  /** Cross-fades to an animation. Repeating the current one does nothing. */
  play(name: string, fade = 0.22): void {
    if (name === this.current || !this.mixer) { if (!this.mixer) this.current = name; return; }
    let next = this.actions.get(name);
    if (!next) { next = this.mixer.clipAction(this.pack.clip(name, this.hip)); if (!this.pack.loops.get(name)) { next.setLoop(LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(LoopRepeat, Infinity); this.actions.set(name, next); }
    const previous = this.actions.get(this.current);
    next.reset().setEffectiveWeight(1).play();
    if (previous && fade > 0) previous.crossFadeTo(next, fade, false); else previous?.stop();
    this.current = name;
  }
  get playing() { return this.current; }
  get level() { return this.lod; }
  /** Matches foot speed to ground speed. */
  setRate(rate: number) { const a = this.actions.get(this.current); if (a) a.timeScale = rate; }
  duration(name: string) { return this.pack.info.clips.find(c => c.name === name)?.duration ?? 0; }
  /** Holds something upright in the right hand, such as an umbrella. */
  hold = false; private grip = 0;
  /** The hand that holds, in the world. */
  hand(out: Vector3) { const w = this.bones.get('wrist_R'); if (!w) return false; w.getWorldPosition(out); return this.grip > 0.6; }
  private static readonly parent = new Quaternion(); private static readonly wanted = new Quaternion(); private static readonly along = new Vector3(); private static readonly aim = new Vector3();
  /** Turns the part of the arm that ends at a joint into a direction, given in the space of the body. */
  private point(from: string, middle: string, to: string, x: number, y: number, z: number) {
    const a = this.bones.get(from), m = this.bones.get(middle), b = this.bones.get(to); if (!a || !m || !b) return; const q = Character.parent.identity(); for (let p = a.parent; p && p !== this.object; p = p.parent) q.premultiply(p.quaternion);
    Character.aim.set(x, y, z).normalize().applyQuaternion(q.invert()); Character.along.copy(m.position).add(b.position).normalize(); a.quaternion.slerp(Character.wanted.setFromUnitVectors(Character.along, Character.aim), this.grip); m.quaternion.slerp(Character.wanted.identity(), this.grip);
  }
  private carry(dt: number) { this.grip += ((this.hold ? 1 : 0) - this.grip) * (1 - Math.exp(-dt * 7)); if (this.grip < 0.02) return; this.point('upperarm01_R', 'upperarm02_R', 'lowerarm01_R', -0.22, -0.95, 0.2); this.point('lowerarm01_R', 'lowerarm02_R', 'wrist_R', 0.2, 0.62, 0.76); }
  update(dt: number) { this.mixer?.update(dt); this.carry(dt); if (this.lod === 0) this.live(dt); }
  private static readonly step = new Quaternion(); private static readonly angles = new Euler();
  /** Adds a small rotation on top of the animation, which may not rewrite a bone that did not change. */
  private lean(name: string, x: number, y: number, z = 0) {
    const b = this.bones.get(name); if (!b) return; let p = this.posed.get(b); if (!p) this.posed.set(b, p = { rest: b.quaternion.clone(), shown: b.quaternion.clone() });
    if (!b.quaternion.equals(p.shown)) p.rest.copy(b.quaternion); b.quaternion.copy(p.rest).multiply(Character.step.setFromEuler(Character.angles.set(x, y, z))); p.shown.copy(b.quaternion);
  }
  /** What a body does without being asked: breathing, blinking, glancing, turning the head towards someone. */
  private live(dt: number) {
    const f = this.face; if (!f) return; const asleep = this.current === 'sleep', effort = /sprint|jog/.test(this.current) ? 2.2 : 1, still = Math.min(1, dt * 4); this.breath += dt * effort * (asleep ? 1.1 : 1.6);
    f.mood = asleep ? 'asleep' : this.feeling === 'calm' && this.current === 'sprint' ? 'focused' : this.feeling; f.talking = /talk|phone|sitTalk/i.test(this.current); f.update(dt);
    const w = this.look ?? { yaw: 0, pitch: 0 }, reach = Math.abs(w.yaw) > 1.9 ? 0 : 1; this.turn.yaw += (Math.max(-1.05, Math.min(1.05, w.yaw)) * reach - this.turn.yaw) * still; this.turn.pitch += (Math.max(-0.45, Math.min(0.45, w.pitch)) * reach - this.turn.pitch) * still;
    const air = Math.sin(this.breath) * 0.012 * effort, { yaw, pitch } = this.turn; this.lean('spine02', -air, yaw * 0.08); this.lean('neck01', air * 0.6 + pitch * 0.3, yaw * 0.32); this.lean('head', pitch * 0.45 + Math.sin(this.breath * 0.31) * 0.012, yaw * 0.42 + Math.sin(this.breath * 0.23) * 0.02, Math.sin(this.breath * 0.17) * 0.012);
    for (const s of ['L', 'R']) this.lean(`eye_${s}`, f.gaze.y + pitch * 0.2, f.gaze.x + yaw * 0.15);
  }

  private close = true; private shadow = true; private hollow = false;
  /** Hides hair, eyes and brows while the player looks out of this head. */
  set headless(on: boolean) { if (on === this.hollow) return; this.hollow = on; const lod = Math.max(0, this.lod); this.lod = -1; this.setLod(lod); }
  /** 0 everything, 1 for people nearby, 2 for people far away. close: round outlines, for a camera within arm's reach; shadow: throws one. */
  setLod(level: number, close = true, shadow = level < 2) {
    if (level === this.lod && close === this.close && shadow === this.shadow) return;
    this.lod = level; this.close = close; this.shadow = shadow;
    for (const p of this.parts) { p.mesh.visible = (level === 0 || !p.near || (level === 1 && !!p.eyes)) && !(this.hollow && (p.near || p.head)); p.mesh.geometry.setIndex(level === 0 && close && p.fine ? p.fine : p.indices[Math.min(level, p.indices.length - 1)]); p.mesh.castShadow = shadow && !p.near; }
  }

  private clear() {
    this.mixer?.stopAllAction(); this.actions.clear();
    for (const p of this.parts) { p.mesh.geometry.dispose(); const m = p.mesh.material as MeshStandardMaterial; if (m.map instanceof Object && (m.map as { isCanvasTexture?: boolean }).isCanvasTexture) m.map.dispose(); m.dispose(); p.mesh.skeleton.dispose(); }
    this.parts = []; this.object.clear();
  }
  dispose() { this.build++; this.clear(); this.object.removeFromParent(); }
}
