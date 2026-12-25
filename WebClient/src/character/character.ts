import { AnimationAction, AnimationMixer, Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LoopOnce, LoopRepeat, Material, Matrix4, MeshStandardMaterial, type MeshStandardMaterialParameters, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import { boneName, type CharacterPack, type GarmentData, type MeshData } from './pack';
import { fitGarment, shapeBody, smoothNormals, type Appearance, type Gender } from './shape';
import { underLamps } from '../world/night';
import { paintSkin, sharedTexture } from './skin';

export interface CharacterLook { gender: Gender; appearance: Appearance; items: string[] }
interface Part { mesh: SkinnedMesh; indices: BufferAttribute[]; near: boolean }
const lit = (p: MeshStandardMaterialParameters) => underLamps(new MeshStandardMaterial(p));
const UNDERWEAR = { top: 'top_sport_f', bottom: 'bottom_shorts_f' };

/** One animated person. The mesh is shaped once on the CPU, so many characters cost no per-frame morphing. */
export class Character {
  readonly object = new Group();
  height = 1.7;
  private mixer!: AnimationMixer;
  private parts: Part[] = [];
  private actions = new Map<string, AnimationAction>();
  private current = '';
  private lod = -1;
  private hip: [number, number, number] = [0, 1, 0];
  private build = 0;

  constructor(private readonly pack: CharacterPack, private readonly detail: 'high' | 'low' = 'low') {}

  async setLook(look: CharacterLook): Promise<void> {
    const build = ++this.build, a = look.appearance, { pack } = this;
    const skin = await paintSkin(pack, look.gender, a, this.detail === 'high' ? 2048 : 512);
    if (build !== this.build) { skin.dispose(); return; }   // a newer look replaced this one while loading
    const { positions, scale } = shapeBody(pack, look.gender, a);
    const items = look.items.filter(i => pack.garment(i)), slots = new Map(pack.info.clothes.map(c => [c.code, c.slot]));
    for (const [slot, code] of Object.entries(UNDERWEAR)) if (!items.some(i => slots.get(i) === slot || slots.get(i) === 'dress')) items.push(code);
    const fitted = items.map(code => ({ code, garment: pack.garment(code)!, positions: fitGarment(pack.garment(code)!, positions) }));
    let floor = 1e9;
    for (const v of pack.body.source) floor = Math.min(floor, positions[v * 3 + 1]);
    for (const f of fitted) if (slots.get(f.code) === 'footwear') for (let i = 1; i < f.positions.length; i += 3) floor = Math.min(floor, f.positions[i]);
    const place = (p: Float32Array) => { for (let i = 0; i < p.length; i += 3) { p[i] *= scale; p[i + 1] = (p[i + 1] - floor) * scale; p[i + 2] *= scale; } return p; };

    const brows = pack.garment(look.gender === 'male' ? 'brows_male' : 'brows')!, browPositions = fitGarment(brows, positions), thickness = 1 + (a['face.brow_thickness'] ?? 0) * 0.45;
    let browMean = 0; for (let i = 1; i < browPositions.length; i += 3) browMean += browPositions[i] / (browPositions.length / 3);
    for (let i = 1; i < browPositions.length; i += 3) browPositions[i] = browMean + (browPositions[i] - browMean) * thickness;
    const style = Math.round(a['hair.style'] ?? 0), hair = style < pack.info.hair.length && !items.some(i => slots.get(i) === 'hat') ? pack.garment(`hair_${pack.info.hair[style]}`) : undefined;
    const small = (['eyes', 'lashes'] as const).map(k => ({ garment: pack.garment(k)!, positions: fitGarment(pack.garment(k)!, positions), key: k }));
    const hairPositions = hair && fitGarment(hair, positions);

    place(positions); fitted.forEach(f => place(f.positions)); place(browPositions); small.forEach(s => place(s.positions)); if (hairPositions) place(hairPositions);
    const heads = pack.info.bones.map(b => { const v = new Vector3(); for (const j of b.head) v.add(new Vector3(positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2])); return v.divideScalar(b.head.length); });
    const bones = pack.info.bones.map(b => { const o = new Bone(); o.name = boneName(b.name); return o; });
    pack.info.bones.forEach((b, i) => { bones[i].position.copy(heads[i]); if (b.parent >= 0) { bones[i].position.sub(heads[b.parent]); bones[b.parent].add(bones[i]); } });
    const skeleton = new Skeleton(bones, heads.map(h => new Matrix4().makeTranslation(-h.x, -h.y, -h.z)));

    this.clear();
    this.object.add(bones[0]);
    this.hip = [heads[0].x, heads[0].y, heads[0].z]; this.height = (a['body.height_cm'] ?? 168) / 100;
    const hidden = new Set<number>(); fitted.forEach(f => f.garment.hides.forEach(v => hidden.add(v)));
    // Trousers cover the ankle: socks and skin just above the hem are left out so they cannot poke through.
    const trousers = fitted.find(f => slots.get(f.code) === 'bottom'), shoes = fitted.find(f => slots.get(f.code) === 'footwear'), tucked = new Set<number>();
    if (trousers) { let hem = 1e9; for (let i = 1; i < trousers.positions.length; i += 3) hem = Math.min(hem, trousers.positions[i]); const top = 0.03; for (const v of pack.body.source) { const y = positions[v * 3 + 1]; if (y > hem + top && y < hem + 0.3 && Math.abs(positions[v * 3]) < 0.35) hidden.add(v); } if (shoes) for (let v = 0; v < shoes.positions.length / 3; v++) if (shoes.positions[v * 3 + 1] > hem + top * 0.6) tucked.add(v); }
    // Skin next to covered skin sinks a few millimetres, so it cannot show through the cloth when joints bend.
    if (hidden.size) {
      const near = new Set<number>(), { source, lods } = pack.body, n = smoothNormals(positions, source, lods[0]);
      for (let pass = 0; pass < 2; pass++) { const covered = pass ? new Set([...hidden, ...near]) : hidden; for (let i = 0; i < lods[0].length; i += 3) { const t = [source[lods[0][i]], source[lods[0][i + 1]], source[lods[0][i + 2]]]; if (t.some(v => covered.has(v))) for (const v of t) if (!hidden.has(v)) near.add(v); } }
      for (const v of near) for (let k = 0; k < 3; k++) positions[v * 3 + k] -= n[v * 3 + k] * 0.006;
    }
    const add = (data: MeshData, p: Float32Array, material: Material, near = false, skip?: Set<number>) => {
      const count = data.source.length, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), n = smoothNormals(p, data.source, data.lods[0]);
      data.source.forEach((v, i) => { for (let k = 0; k < 3; k++) { position[i * 3 + k] = p[v * 3 + k]; normal[i * 3 + k] = n[v * 3 + k]; } });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('uv', new BufferAttribute(data.uv, 2));
      g.setAttribute('skinIndex', new BufferAttribute(data.joints, 4)); g.setAttribute('skinWeight', new BufferAttribute(data.weights, 4, true));
      const indices = data.lods.map(l => { if (!skip?.size) return new BufferAttribute(l, 1); const kept: number[] = []; for (let i = 0; i < l.length; i += 3) if (![0, 1, 2].every(k => skip.has(data.source[l[i + k]]))) kept.push(l[i], l[i + 1], l[i + 2]); return new BufferAttribute(Uint16Array.from(kept), 1); });
      g.setIndex(indices[0]);
      const mesh = new SkinnedMesh(g, material); mesh.bind(skeleton, new Matrix4()); mesh.castShadow = !near; mesh.receiveShadow = true;
      mesh.boundingSphere = new Sphere(new Vector3(0, this.height / 2, 0), this.height);   // fixed bound: avoids per-frame skinning on the CPU
      this.object.add(mesh); this.parts.push({ mesh, indices, near });
    };
    add(pack.body, positions, lit({ map: skin, roughness: 0.62 }), false, hidden);
    for (const f of fitted) add(f.garment, f.positions, this.cloth(f.garment), false, f === shoes ? tucked : undefined);
    const hairColor = new Color().setHSL((a['hair.color_hue'] ?? 25) / 360, 0.45, 0.18 + (a['hair.color_value'] ?? 0.15) * 0.75);
    if (hair && hairPositions) add(hair, hairPositions, lit({ map: sharedTexture(hair.map), color: hairColor.clone().multiplyScalar(1.5), roughness: 0.55, alphaTest: 0.35, side: DoubleSide }));
    add(small[0].garment, small[0].positions, lit({ map: sharedTexture('eyes'), roughness: 0.12 }), true);
    add(small[1].garment, small[1].positions, lit({ map: sharedTexture('lashes'), transparent: true, depthWrite: false, side: DoubleSide }), true);
    add(brows, browPositions, lit({ map: sharedTexture(brows.map), color: hairColor, transparent: true, depthWrite: false, side: DoubleSide }), true);
    this.mixer = new AnimationMixer(this.object);
    const resume = this.current || 'idle'; this.current = ''; this.play(resume, 0); this.lod = -1; this.setLod(0);
  }

  private cloth(g: GarmentData) { return lit({ map: sharedTexture(g.map), normalMap: g.normalMap ? sharedTexture(g.normalMap, false) : null, roughness: 0.85, side: DoubleSide }); }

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
  /** Matches foot speed to ground speed. */
  setRate(rate: number) { const a = this.actions.get(this.current); if (a) a.timeScale = rate; }
  duration(name: string) { return this.pack.info.clips.find(c => c.name === name)?.duration ?? 0; }
  update(dt: number) { this.mixer?.update(dt); }

  setLod(level: number) {
    if (level === this.lod) return;
    this.lod = level;
    for (const p of this.parts) { p.mesh.visible = level === 0 || !p.near; p.mesh.geometry.setIndex(p.indices[Math.min(level, p.indices.length - 1)]); p.mesh.castShadow = level < 2 && !p.near; }
  }

  private clear() {
    this.mixer?.stopAllAction(); this.actions.clear();
    for (const p of this.parts) { p.mesh.geometry.dispose(); const m = p.mesh.material as MeshStandardMaterial; if (m.map instanceof Object && (m.map as { isCanvasTexture?: boolean }).isCanvasTexture) m.map.dispose(); m.dispose(); p.mesh.skeleton.dispose(); }
    this.parts = []; this.object.clear();
  }
  dispose() { this.build++; this.clear(); this.object.removeFromParent(); }
}
