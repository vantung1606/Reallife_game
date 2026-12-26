import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { load } from '../net/files';

/** Where numbers lie in a file. With a step, they are stored as whole multiples of it. */
type View = [offset: number, length: number, type: string, step?: number];
interface MeshInfo { source: View; uv: View; lods: View[]; joints: View; weights: View }
interface GarmentInfo extends MeshInfo { refs: View; /** Missing when every point follows a single body point. */ bind: View | null; offsets: View; scale: Record<string, [number, number, number]>; hides: View; /** Lower edge of a top worn outside the trousers. */ hem?: View; map: string; normalMap?: string | null; mean?: number; scalp?: View; /** Hair made of locks: fine enough as it is. */ grown?: boolean; /** Kept in a file of its own: under its own name, or one that several colours share. */ file?: boolean | string; tint?: string; finish?: ClothFinish }
/** How a surface answers light, for things that are not plain cloth. */
export type ClothFinish = 'cloth' | 'leather' | 'silk' | 'rubber' | 'shell' | 'straw';
interface MorphInfo { index: View; delta: View; scale: number }
/** Something to wear. Pieces that differ only in colour share a shape. */
export interface Piece { code: string; slot: string; name: string; shape?: string; kind?: string; tint?: string; tone?: string }
interface Manifest {
  vertexCount: number; /** How much lower the face sits than in the body the painted regions were measured on. */ faceRise: number; genders: Record<string, { base: View }>; morphs: Record<string, MorphInfo>; expressions: Record<string, MorphInfo>;
  bones: { name: string; parent: number; head: number[]; tail: number[] }[]; body: MeshInfo; garments: Record<string, GarmentInfo>;
  clothes: Piece[]; hair: string[];
  clips: { name: string; loop: boolean; duration: number; frames: number; rotations: View; hips: View }[];
}
export interface MeshData { source: Uint16Array; uv: Float32Array; lods: Uint16Array[]; joints: Uint8Array; weights: Uint8Array }
export interface GarmentData extends MeshData { refs: Uint16Array; bind: Float32Array; offsets: Float32Array; scale: GarmentInfo['scale']; hides: Uint16Array; hem: Uint16Array | null; map: string; normalMap?: string | null; mean: number; scalp: Uint16Array | null; grown: boolean; tint?: string; finish?: ClothFinish }

const TYPES = { Float32Array, Uint16Array, Int16Array, Uint8Array } as const;
const fileOf = (code: string, g?: GarmentInfo) => (typeof g?.file === 'string' ? g.file : code);
export const boneName = (name: string) => name.replace(/[.-]/g, '_');

/** The character pack: one JSON manifest and one binary, shared by every character on screen. */
export class CharacterPack {
  readonly body: MeshData;
  readonly loops = new Map<string, boolean>();
  private readonly garments = new Map<string, GarmentData>(); private readonly worn = new Map<string, Promise<ArrayBuffer> | ArrayBuffer>();
  private readonly tracks = new Map<string, { duration: number; times: Float32Array; rotations: QuaternionKeyframeTrack[]; hips: Float32Array }>();

  private constructor(readonly info: Manifest, private readonly bytes: ArrayBuffer, private readonly base: string) {
    this.body = this.mesh(info.body);
    for (const clip of info.clips) this.loops.set(clip.name, clip.loop);
  }

  static async load(base = '/assets/characters/'): Promise<CharacterPack> {
    const get = (file: string) => load(base + file);
    const [info, bytes] = await Promise.all([get('pack.json').then(r => r.json()), get('pack.bin').then(r => r.arrayBuffer())]);
    return new CharacterPack(info, bytes, base);
  }
  /** Fetches the shapes of clothes and hair before somebody puts them on. */
  async need(codes: string[]): Promise<void> {
    await Promise.all([...new Set(codes.filter(c => this.info.garments[c]?.file).map(c => fileOf(c, this.info.garments[c])))].map(async code => {
      if (this.worn.get(code) instanceof ArrayBuffer) return; let p = this.worn.get(code);
      if (!p) { this.worn.set(code, p = load(`${this.base}worn/${code}.bin`).then(r => r.arrayBuffer())); }
      try { this.worn.set(code, await p); } catch (e) { this.worn.delete(code); throw e; }
    }));
  }

  view<T>([offset, length, type, step]: View, bytes = this.bytes): T { const a = new TYPES[type as keyof typeof TYPES](bytes, offset, length); return (step ? Float32Array.from(a, v => v * step) : a) as T; }
  private mesh(m: MeshInfo, bytes = this.bytes): MeshData {
    // Weights are stored per shared position; render vertices repeat positions along texture seams.
    const source = this.view<Uint16Array>(m.source, bytes), expand = (all: Uint8Array) => { const o = new Uint8Array(source.length * 4); source.forEach((v, i) => o.set(all.subarray(v * 4, v * 4 + 4), i * 4)); return o; };
    return { source, uv: this.view(m.uv, bytes), lods: m.lods.map(l => this.view<Uint16Array>(l, bytes)), joints: expand(this.view(m.joints, bytes)), weights: expand(this.view(m.weights, bytes)) };
  }

  private readonly shapes = new Map<string, Pick<GarmentData, keyof MeshData | 'refs' | 'bind' | 'offsets' | 'hides' | 'hem' | 'scalp'>>();
  garment(code: string): GarmentData | undefined {
    const g = this.info.garments[code];
    if (!g) return undefined;
    let data = this.garments.get(code);
    if (data) return data;
    const file = fileOf(code, g), bytes = g.file ? this.worn.get(file) : this.bytes; if (!(bytes instanceof ArrayBuffer)) throw new Error(`The shape of ${code} was not fetched`);
    let shape = this.shapes.get(file);
    if (!shape) {
      const stored = this.view<Uint16Array>(g.refs, bytes), refs = g.bind ? stored : new Uint16Array(stored.length * 3).map((_, i) => stored[Math.floor(i / 3)]), bind = g.bind ? this.view<Float32Array>(g.bind, bytes) : Float32Array.from(refs, (_, i) => (i % 3 ? 0 : 1));
      this.shapes.set(file, shape = { ...this.mesh(g, bytes), refs, bind, offsets: this.view(g.offsets, bytes), hides: this.view(g.hides, bytes), hem: g.hem ? this.view(g.hem, bytes) : null, scalp: g.scalp ? this.view(g.scalp, bytes) : null });
    }
    this.garments.set(code, data = { ...shape, scale: g.scale, map: g.map, normalMap: g.normalMap, mean: g.mean ?? 0.05, grown: !!g.grown, tint: g.tint, finish: g.finish });
    return data;
  }

  /** Rotation keys are shared; only the hip track depends on the character's proportions. */
  clip(name: string, hip: readonly [number, number, number]): AnimationClip {
    let t = this.tracks.get(name);
    if (!t) {
      const c = this.info.clips.find(x => x.name === name);
      if (!c) throw new Error(`Unknown animation ${name}`);
      const raw = this.view<Int16Array>(c.rotations), n = this.info.bones.length, times = Float32Array.from({ length: c.frames }, (_, i) => c.duration * i / (c.frames - 1));
      const rotations = this.info.bones.map((b, i) => { const v = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = raw[(f * n + i) * 4 + k] / 32767; return new QuaternionKeyframeTrack(`${boneName(b.name)}.quaternion`, times as unknown as number[], v as unknown as number[]); });
      this.tracks.set(name, t = { duration: c.duration, times, rotations, hips: this.view(c.hips) });
    }
    const p = new Float32Array(t.hips.length);
    for (let i = 0; i < p.length; i++) p[i] = hip[i % 3] + t.hips[i] * hip[1];
    return new AnimationClip(name, t.duration, [...t.rotations, new VectorKeyframeTrack('root.position', t.times as unknown as number[], p as unknown as number[])]);
  }
}
