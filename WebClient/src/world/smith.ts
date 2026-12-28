import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Board } from './builder';
import type { Stage } from './sites';
import type { Lot } from './types';

export interface Order { id: number; lot: Lot; stage?: Stage }
export type Parts = { id: number; attributes: { name: string; size: number; normalized: boolean; array: Float32Array }[]; index: Uint16Array; boards: Board[]; sphere: number[]; box: number[] } | { id: number; error: string };
/** A building in detail, ready to be put up. */
export interface Shape { build(): BufferGeometry; readonly boards: readonly Board[] }

/** Builds houses beside the picture: a large one takes longer than a frame lasts, and used to stop everybody who walked past. One at a time. */
export class Smith {
  private worker: Worker | null = null; private broken = typeof Worker === 'undefined'; private count = 0; private done: { lot: Lot; key: string; shape: Shape } | null = null;
  /** The plot being worked on. */ private at: { id: number; lot: Lot; key: string } | null = null;
  get busy() { return !!this.at || !!this.done; }
  works(lot: Lot) { return this.at?.lot === lot || this.done?.lot === lot; }
  /** False when it cannot be done here and has to be built at once. key tells later whether the plot is still the same. */
  order(lot: Lot, key: string, drawn: Lot, stage?: Stage): boolean {
    if (this.broken) return false;
    try { if (!this.worker) { this.worker = new Worker(new URL('./smith.worker.ts', import.meta.url), { type: 'module' }); this.worker.onmessage = e => this.hear(e.data as Parts); this.worker.onerror = () => this.stop(); } this.at = { id: ++this.count, lot, key }; this.worker.postMessage({ id: this.count, lot: drawn, stage } satisfies Order); return true; } catch { this.stop(); return false; }
  }
  private stop() { this.broken = true; this.at = null; this.worker?.terminate(); this.worker = null; }
  private hear(p: Parts) {
    const at = this.at; if (!at || p.id !== at.id) return; this.at = null; if ('error' in p) { console.warn('building', at.lot.code, p.error); this.stop(); return; }
    this.done = { lot: at.lot, key: at.key, shape: { boards: p.boards, build: () => { const g = new BufferGeometry(); for (const a of p.attributes) g.setAttribute(a.name, new BufferAttribute(a.array, a.size, a.normalized)); g.setIndex(new BufferAttribute(p.index, 1)); const [x, y, z, r] = p.sphere, [a, b, c, d, e, f] = p.box; g.boundingSphere = new Sphere(new Vector3(x, y, z), r); g.boundingBox = new Box3(new Vector3(a, b, c), new Vector3(d, e, f)); return g; } } };
  }
  /** What has been finished since the last look. */
  take() { const d = this.done; this.done = null; return d; }
}
