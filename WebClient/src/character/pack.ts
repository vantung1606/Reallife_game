import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';

type View = [offset: number, length: number, type: string];
interface MeshInfo { source: View; uv: View; lods: View[]; joints: View; weights: View }
interface GarmentInfo extends MeshInfo { refs: View; bind: View; offsets: View; scale: Record<string, [number, number, number]>; hides: View; map: string; normalMap?: string | null; mean?: number; scalp?: View }
interface MorphInfo { index: View; delta: View; scale: number }
interface Manifest {
  vertexCount: number; genders: Record<string, { base: View }>; morphs: Record<string, MorphInfo>; expressions: Record<string, MorphInfo>;
  bones: { name: string; parent: number; head: number[]; tail: number[] }[]; body: MeshInfo; garments: Record<string, GarmentInfo>;
  clothes: { code: string; slot: string; name: string }[]; hair: string[];
  clips: { name: string; loop: boolean; duration: number; frames: number; rotations: View; hips: View }[];
}
export interface MeshData { source: Uint16Array; uv: Float32Array; lods: Uint16Array[]; joints: Uint8Array; weights: Uint8Array }
export interface GarmentData extends MeshData { refs: Uint16Array; bind: Float32Array; offsets: Float32Array; scale: GarmentInfo['scale']; hides: Uint16Array; map: string; normalMap?: string | null; mean: number; scalp: Uint16Array | null }

const TYPES = { Float32Array, Uint16Array, Int16Array, Uint8Array } as const;
export const boneName = (name: string) => name.replace(/[.-]/g, '_');

/** The character pack: one JSON manifest and one binary, shared by every character on screen. */
export class CharacterPack {
  readonly body: MeshData;
  readonly loops = new Map<string, boolean>();
  private readonly garments = new Map<string, GarmentData>();
  private readonly tracks = new Map<string, { duration: number; times: Float32Array; rotations: QuaternionKeyframeTrack[]; hips: Float32Array }>();

  private constructor(readonly info: Manifest, private readonly bytes: ArrayBuffer) {
    this.body = this.mesh(info.body);
    for (const clip of info.clips) this.loops.set(clip.name, clip.loop);
  }

  static async load(base = '/assets/characters/'): Promise<CharacterPack> {
    const get = async (file: string) => { const r = await fetch(base + file); if (!r.ok) throw new Error(`Cannot load ${file} (${r.status})`); return r; };
    const [info, bytes] = await Promise.all([get('pack.json').then(r => r.json()), get('pack.bin').then(r => r.arrayBuffer())]);
    return new CharacterPack(info, bytes);
  }

  view<T>([offset, length, type]: View): T { return new TYPES[type as keyof typeof TYPES](this.bytes, offset, length) as T; }
  private mesh(m: MeshInfo): MeshData {
    // Weights are stored per shared position; render vertices repeat positions along texture seams.
    const source = this.view<Uint16Array>(m.source), expand = (all: Uint8Array) => { const o = new Uint8Array(source.length * 4); source.forEach((v, i) => o.set(all.subarray(v * 4, v * 4 + 4), i * 4)); return o; };
    return { source, uv: this.view(m.uv), lods: m.lods.map(l => this.view<Uint16Array>(l)), joints: expand(this.view(m.joints)), weights: expand(this.view(m.weights)) };
  }

  garment(code: string): GarmentData | undefined {
    const g = this.info.garments[code];
    if (!g) return undefined;
    let data = this.garments.get(code);
    if (!data) this.garments.set(code, data = { ...this.mesh(g), refs: this.view(g.refs), bind: this.view(g.bind), offsets: this.view(g.offsets), scale: g.scale, hides: this.view(g.hides), map: g.map, normalMap: g.normalMap, mean: g.mean ?? 0.05, scalp: g.scalp ? this.view(g.scalp) : null });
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
