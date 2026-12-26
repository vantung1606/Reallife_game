import { AnimationClip, BufferAttribute, BufferGeometry, QuaternionKeyframeTrack, Sphere, Vector3, VectorKeyframeTrack } from 'three';
import { load } from '../net/files';
import { joinNeck } from './join';
import { pieces, type Model, type Piece } from './look';
import { BASE } from './pictures';

type View = [offset: number, length: number, type: 'i16' | 'u16' | 'i8' | 'u8' | 'f32'];
interface MeshInfo { file: string; vertices: number; position: View; normal: View; uv: View; joints: View; weights: View; shine: View; lods: View[] }
interface PersonInfo extends Model { ring: [number, number, number][]; bones: ([number, number, number] | null)[]; skin: [number, number, number]; /** Skin at the lower end of the neck, by which other bodies are toned. */ neck: [number, number, number]; head: MeshInfo & { /** 1.5 when strands of hair lie beside the face. */ aspect: number; moves: Record<string, [View, View]> }; body: MeshInfo & { skin: [number, number, number] | null; dye: number | null } }
interface Manifest { bones: { name: string; parent: number }[]; expressions: string[]; people: PersonInfo[]; clips: { name: string; loop: boolean; duration: number; frames: number; speed?: number; rotations: View; hips: View }[] }

const TYPES = { i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, f32: Float32Array } as const;
const view = (bytes: ArrayBuffer, [at, n, type]: View) => new TYPES[type](bytes, at, n);
const scaled = (bytes: ArrayBuffer, v: View, by: number) => Float32Array.from(view(bytes, v), n => n / by);
export const boneName = (name: string) => name.replace(/[.-]/g, '_');
/** Shapes for near, middle and far; all three read the same points. */
export type Levels = BufferGeometry[];
interface Shape { info: MeshInfo; attributes: Record<string, BufferAttribute>; indices: BufferAttribute[]; bytes: ArrayBuffer }

/** Everybody in the game is put together from this library: heads, bodies in their clothes, and animations. */
export class People {
  readonly loops = new Map<string, boolean>(); readonly clothes: Piece[]; readonly expressions: readonly string[];
  private readonly shapes = new Map<string, Promise<Shape>>(); private readonly heads = new Map<string, Promise<Levels>>(); private readonly bodies = new Map<string, Promise<Levels>>();
  private readonly tracks = new Map<string, { duration: number; times: Float32Array; rotations: QuaternionKeyframeTrack[]; hips: Float32Array }>();
  private constructor(readonly info: Manifest, private readonly motion: ArrayBuffer) { this.clothes = pieces(info.people); this.expressions = info.expressions; for (const c of info.clips) this.loops.set(c.name, c.loop); }
  static async load(): Promise<People> { const [info, motion] = await Promise.all([load(`${BASE}people.json`).then(r => r.json()), load(`${BASE}motion.bin`).then(r => r.arrayBuffer())]); return new People(info, motion); }

  get all(): readonly PersonInfo[] { return this.info.people; }
  model(id: string): PersonInfo { const m = this.info.people.find(p => p.id === id); if (!m) throw new Error(`Unknown person ${id}`); return m; }
  private once<T>(store: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> { let p = store.get(key); if (!p) { store.set(key, p = make()); p.catch(() => store.delete(key)); } return p; }
  private shape(id: string, part: 'head' | 'body'): Promise<Shape> {
    return this.once(this.shapes, `${id}_${part}`, async () => {
      const info = this.model(id)[part], bytes = await load(`${BASE}${id}_${part}.bin`).then(r => r.arrayBuffer()), at = (v: View, size: number, by = 0) => new BufferAttribute(by ? scaled(bytes, v, by) : view(bytes, v), size, !by);
      return { info, bytes, attributes: { position: at(info.position, 3, 10000), normal: at(info.normal, 3, 127), uv: at(info.uv, 2, 16384), skinIndex: new BufferAttribute(view(bytes, info.joints), 4), skinWeight: at(info.weights, 4), shine: at(info.shine, 1) }, indices: info.lods.map(l => new BufferAttribute(info.vertices < 65536 ? view(bytes, l) : new Uint32Array(bytes, l[0], l[1]), 1)) };
    });
  }
  private levels(s: Shape, own: Record<string, BufferAttribute> = {}): Levels { return s.indices.map(index => { const g = new BufferGeometry(); for (const [k, a] of Object.entries({ ...s.attributes, ...own })) g.setAttribute(k, a); g.setIndex(index); g.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6); return g; }); }
  body(id: string): Promise<Levels> { return this.once(this.bodies, id, async () => this.levels(await this.shape(id, 'body'))); }
  /** A head whose neck ends where the collar of this body begins. Only the nearest shape can move its face. */
  head(id: string, body: string): Promise<Levels> {
    return this.once(this.heads, `${id}:${body}`, async () => {
      const s = await this.shape(id, 'head'), position = id === body ? s.attributes.position : new BufferAttribute(joinNeck(s.attributes.position.array as Float32Array, this.model(id).ring, this.model(body).ring), 3), levels = this.levels(s, { position }); levels[0].morphAttributes.position = await this.moves(id); levels[0].morphTargetsRelative = true; return levels;
    });
  }
  private readonly faces = new Map<string, Promise<BufferAttribute[]>>();
  private moves(id: string): Promise<BufferAttribute[]> {
    return this.once(this.faces, id, async () => { const { bytes, info } = await this.shape(id, 'head'), moves = this.model(id).head.moves; return this.expressions.map(e => { const d = new Float32Array(info.vertices * 3), [which, by] = moves[e], far = view(bytes, by); view(bytes, which).forEach((v, i) => { for (let k = 0; k < 3; k++) d[v * 3 + k] = far[i * 3 + k] / 10000; }); return new BufferAttribute(d, 3); }); });
  }

  /** Rotations are shared by everybody; only the way of the hips depends on somebody's size. */
  clip(name: string, hip: readonly [number, number, number]): AnimationClip {
    let t = this.tracks.get(name);
    if (!t) {
      const c = this.info.clips.find(x => x.name === name); if (!c) throw new Error(`Unknown animation ${name}`); const raw = view(this.motion, c.rotations), n = this.info.bones.length, times = Float32Array.from({ length: c.frames }, (_, i) => c.duration * i / (c.frames - 1));
      const rotations = this.info.bones.map((b, i) => { const v = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = raw[(f * n + i) * 4 + k] / 32767; return new QuaternionKeyframeTrack(`${boneName(b.name)}.quaternion`, times as unknown as number[], v as unknown as number[]); });
      this.tracks.set(name, t = { duration: c.duration, times, rotations, hips: view(this.motion, c.hips) as Float32Array });
    }
    const p = new Float32Array(t.hips.length); for (let i = 0; i < p.length; i++) p[i] = hip[i % 3] + t.hips[i] * hip[1];
    return new AnimationClip(name, t.duration, [...t.rotations, new VectorKeyframeTrack('root.position', t.times as unknown as number[], p as unknown as number[])]);
  }
  speed(name: string) { return this.info.clips.find(c => c.name === name)?.speed ?? 0; }
  duration(name: string) { return this.info.clips.find(c => c.name === name)?.duration ?? 0; }
}
