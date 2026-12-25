import type { BufferAttribute } from 'three';
import type { CharacterPack, GarmentData, MeshData } from './pack';
import { smoothNormals } from './shape';

export type Expression = 'blinkL' | 'blinkR' | 'wide' | 'squint' | 'browUp' | 'browDown' | 'browSad' | 'smile' | 'frown' | 'open' | 'pucker' | 'press' | 'teeth' | 'sneer';
type Pose = Partial<Record<Expression, number>>;
export type Mood = 'calm' | 'happy' | 'laugh' | 'sad' | 'surprised' | 'angry' | 'tired' | 'shy' | 'focused' | 'asleep';
export const MOODS: Record<Mood, Pose> = {
  calm: { smile: 0.08 }, happy: { smile: 0.75, squint: 0.3, browUp: 0.15 }, laugh: { smile: 0.72, open: 0.34, teeth: 0.5, squint: 0.65, browUp: 0.25 }, sad: { frown: 0.8, browSad: 0.9, blinkL: 0.18, blinkR: 0.18 },
  surprised: { wide: 0.9, browUp: 1, open: 0.45 }, angry: { browDown: 1, squint: 0.35, press: 0.6, sneer: 0.45, frown: 0.25 }, tired: { blinkL: 0.42, blinkR: 0.42, browSad: 0.3, frown: 0.2 },
  shy: { smile: 0.35, press: 0.35, browSad: 0.4 }, focused: { browDown: 0.45, squint: 0.35, press: 0.25 }, asleep: { blinkL: 1, blinkR: 1 }
};

interface Movement { index: Uint32Array; delta: Float32Array; normal: Float32Array | null }
const cache = new WeakMap<CharacterPack, Map<string, Movement>>();
/** How far each expression moves the vertices of the body or of something attached to it. Shared by all characters. */
function movement(pack: CharacterPack, name: Expression, key: string, mesh: MeshData | GarmentData): Movement {
  let store = cache.get(pack); if (!store) cache.set(pack, store = new Map());
  const id = `${key}:${name}`, known = store.get(id); if (known) return known;
  const m = pack.info.expressions[name], index = pack.view<Uint16Array>(m.index), packed = pack.view<Int16Array>(m.delta), full = new Float32Array(pack.info.vertexCount * 3);
  index.forEach((v, i) => { for (let k = 0; k < 3; k++) full[v * 3 + k] = packed[i * 3 + k] * m.scale; });
  let local = full, turned: Float32Array | null = null;
  if ('refs' in mesh) { local = new Float32Array(mesh.refs.length); for (let i = 0; i < local.length; i += 3) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) local[i + k] += mesh.bind[i + j] * full[mesh.refs[i + j] * 3 + k]; }
  else { const base = pack.view<Float32Array>(pack.info.genders.female.base), moved = base.map((v, i) => v + full[i]), a = smoothNormals(base, mesh.source, mesh.lods[0]), b = smoothNormals(moved, mesh.source, mesh.lods[0]); turned = b.map((v, i) => v - a[i]); }
  const list: number[] = []; mesh.source.forEach((v, i) => { if (Math.abs(local[v * 3]) + Math.abs(local[v * 3 + 1]) + Math.abs(local[v * 3 + 2]) > 0.0006 || (turned && Math.abs(turned[v * 3]) + Math.abs(turned[v * 3 + 1]) + Math.abs(turned[v * 3 + 2]) > 0.02)) list.push(i); });
  const pick = (from: Float32Array) => Float32Array.from({ length: list.length * 3 }, (_, i) => from[mesh.source[list[Math.floor(i / 3)]] * 3 + i % 3]);
  const made = { index: Uint32Array.from(list), delta: pick(local), normal: turned && pick(turned) }; store.set(id, made); return made;
}

interface Part { key: string; mesh: MeshData | GarmentData; position: BufferAttribute; normal: BufferAttribute; restPosition: Float32Array; restNormal: Float32Array; touched: Set<Expression> }
/** Moves one character's face. Only vertices that an expression touches are written. */
export class Face {
  private readonly parts: Part[] = []; private readonly now = new Map<Expression, number>(); private blink = 1 + Math.random() * 3; private closing = 0; private phase = Math.random() * 100; private syllable = 0; private jaw = 0; private jawGoal = 0; private round = 0;
  mood: Mood = 'calm'; talking = false; /** Horizontal and vertical direction of the eyes, in radians. */ readonly gaze = { x: 0, y: 0 }; private dart = 0; private goal = { x: 0, y: 0 };
  constructor(private readonly pack: CharacterPack, private readonly scale: number) {}
  attach(key: string, mesh: MeshData | GarmentData, position: BufferAttribute, normal: BufferAttribute) { this.parts.push({ key, mesh, position, normal, restPosition: (position.array as Float32Array).slice(), restNormal: (normal.array as Float32Array).slice(), touched: new Set() }); }

  update(dt: number) {
    this.phase += dt; const goal = new Map<Expression, number>(Object.entries(MOODS[this.mood]) as [Expression, number][]), raise = (k: Expression, v: number) => goal.set(k, Math.max(goal.get(k) ?? 0, v));
    if (this.mood !== 'asleep') {
      this.blink -= dt; if (this.blink < 0) { this.blink = Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4; this.closing = 0.2; }
      if (this.closing > 0) { this.closing -= dt; const shut = Math.sin(Math.min(1, Math.max(0, this.closing / 0.2)) * Math.PI); raise('blinkL', shut); raise('blinkR', shut); }
      this.dart -= dt; if (this.dart < 0) { this.dart = 0.6 + Math.random() * 2.2; this.goal = { x: (Math.random() - 0.5) * 0.28, y: (Math.random() - 0.5) * 0.12 }; }
      goal.set('browUp', (goal.get('browUp') ?? 0) + Math.max(0, Math.sin(this.phase * 0.37) * Math.sin(this.phase * 0.91)) * 0.12);
    } else this.goal = { x: 0, y: 0.1 };
    const quick = 1 - Math.exp(-dt * 38); this.gaze.x += (this.goal.x - this.gaze.x) * quick; this.gaze.y += (this.goal.y - this.gaze.y) * quick;
    if (this.talking) { this.syllable -= dt; if (this.syllable < 0) { this.syllable = 0.07 + Math.random() * 0.11; const pause = Math.sin(this.phase * 1.3) > 0.82; this.jawGoal = pause ? 0 : 0.12 + Math.random() * 0.42; this.round = pause ? 0 : Math.random() ** 2 * 0.7; } } else this.jawGoal = this.round = 0;
    this.jaw += (this.jawGoal - this.jaw) * (1 - Math.exp(-dt * 22)); if (this.jaw > 0.01) { raise('open', this.jaw); raise('teeth', this.jaw * 0.35); raise('pucker', this.round * this.jaw * 1.6); }
    let changed = false; const soft = 1 - Math.exp(-dt * 9);
    for (const k of new Set([...goal.keys(), ...this.now.keys()])) { const before = this.now.get(k) ?? 0, want = goal.get(k) ?? 0, fast = /^blink|open|teeth|pucker/.test(k), after = Math.abs(want - before) < 0.004 ? want : before + (want - before) * (fast ? 1 - Math.exp(-dt * 45) : soft); if (Math.abs(after - before) > 0.0005) changed = true; if (after < 0.001 && !want) this.now.delete(k); else this.now.set(k, after); if (after === 0 && before) changed = true; }
    if (changed) this.write();
  }
  /** Shows the wanted face at once, for still pictures. */
  settle() { this.now.clear(); for (const [k, v] of Object.entries(MOODS[this.mood]) as [Expression, number][]) this.now.set(k, v); this.write(); }

  private write() {
    for (const p of this.parts) {
      const at = p.position.array as Float32Array, n = p.normal.array as Float32Array;
      for (const k of p.touched) for (const v of movement(this.pack, k, p.key, p.mesh).index) for (let i = v * 3; i < v * 3 + 3; i++) { at[i] = p.restPosition[i]; n[i] = p.restNormal[i]; }
      p.touched.clear();
      for (const [k, weight] of this.now) {
        if (weight < 0.002) continue; const m = movement(this.pack, k, p.key, p.mesh); if (!m.index.length) continue; p.touched.add(k);
        for (let j = 0; j < m.index.length; j++) for (let i = 0; i < 3; i++) { at[m.index[j] * 3 + i] += m.delta[j * 3 + i] * weight * this.scale; if (m.normal) n[m.index[j] * 3 + i] += m.normal[j * 3 + i] * weight; }
      }
      p.position.needsUpdate = true; if (p.key === 'body') p.normal.needsUpdate = true;
    }
  }
}
