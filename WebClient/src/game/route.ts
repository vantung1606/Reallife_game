import type { Rect } from '../world/types';

export interface Spot { x: number; z: number }
export interface Ground { /** Nobody can stand here. */ blocked(x: number, z: number): boolean; /** 1 on a pavement, more where one would rather not walk. */ cost(x: number, z: number): number }
const CELL = 1.5, SLICE = 5, DIAGONAL = Math.SQRT2;

/** The shortest pleasant way on foot, corner by corner, or null when there is none. Works in small slices so that the picture never waits. */
export async function findRoute(from: Spot, to: Spot, ground: Ground, limits: Rect, pause = () => new Promise<void>(r => setTimeout(r))): Promise<Spot[] | null> {
  const MARGIN = 70, x0 = Math.max(limits.x0, Math.min(from.x, to.x) - MARGIN), z0 = Math.max(limits.z0, Math.min(from.z, to.z) - MARGIN), w = Math.ceil((Math.min(limits.x1, Math.max(from.x, to.x) + MARGIN) - x0) / CELL) + 1, h = Math.ceil((Math.min(limits.z1, Math.max(from.z, to.z) + MARGIN) - z0) / CELL) + 1;
  const at = (p: Spot) => Math.min(h - 1, Math.max(0, Math.round((p.z - z0) / CELL))) * w + Math.min(w - 1, Math.max(0, Math.round((p.x - x0) / CELL))), px = (i: number) => x0 + (i % w) * CELL, pz = (i: number) => z0 + Math.floor(i / w) * CELL;
  const best = new Float32Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), price = new Float32Array(w * h), done = new Uint8Array(w * h), start = at(from), goal = at(to), gx = goal % w, gz = Math.floor(goal / w);
  const guess = (i: number) => { const dx = Math.abs(i % w - gx), dz = Math.abs(Math.floor(i / w) - gz); return dx + dz - (2 - DIAGONAL) * Math.min(dx, dz); };
  // A heap of cells by the least they can cost.
  const heap: number[] = [], rank: number[] = [], put = (i: number, r: number) => { let k = heap.length; heap.push(i); rank.push(r); while (k) { const up = (k - 1) >> 1; if (rank[up] <= r) break; heap[k] = heap[up]; rank[k] = rank[up]; k = up; } heap[k] = i; rank[k] = r; };
  const take = () => { const top = heap[0], i = heap.pop()!, r = rank.pop()!; if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && rank[c + 1] < rank[c]) c++; if (rank[c] >= r) break; heap[k] = heap[c]; rank[k] = rank[c]; k = c; } heap[k] = i; rank[k] = r; } return top; };
  // Whoever stands close to a wall may start and end there.
  const cost = (i: number) => { if (!price[i]) price[i] = i !== goal && i !== start && ground.blocked(px(i), pz(i)) ? Infinity : ground.cost(px(i), pz(i)); return price[i]; };
  best[start] = 0; put(start, guess(start)); let clock = performance.now(), nearest = start, away = guess(start);
  while (heap.length) {
    if (performance.now() - clock > SLICE) { await pause(); clock = performance.now(); }
    const i = take(); if (done[i]) continue; done[i] = 1; const g = guess(i); if (g < away) { away = g; nearest = i; } if (i === goal) break; const cx = i % w, cz = Math.floor(i / w);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz || cx + dx < 0 || cx + dx >= w || cz + dz < 0 || cz + dz >= h) continue; const j = i + dz * w + dx; if (done[j]) continue; const c = cost(j); if (c === Infinity) continue;
      if (dx && dz && (cost(i + dx) === Infinity || cost(i + dz * w) === Infinity)) continue; const v = best[i] + c * (dx && dz ? DIAGONAL : 1); if (v < best[j]) {
        // A fence is thinner than a cell: look between the two as well.
        if (i !== start && j !== goal && ground.blocked((px(i) + px(j)) / 2, (pz(i) + pz(j)) / 2)) continue; best[j] = v; back[j] = i; put(j, v + guess(j)); }
    }
  }
  // A target behind a wall is reached as near as its door allows.
  const end = best[goal] < Infinity ? goal : away * CELL < 4 ? nearest : -1; if (end < 0) return null;
  const cells: number[] = []; for (let i = end; i !== -1; i = back[i]) cells.push(i); cells.reverse(); const way: Spot[] = cells.map(i => ({ x: px(i), z: pz(i) })); way[0] = { ...from }; if (end === goal) { if (way.length > 1) way[way.length - 1] = { ...to }; else way.push({ ...to }); }
  return straighten(way, ground);
}
/** Keeps only the corners: a straight line replaces steps wherever it is free and no dearer than they are. */
function straighten(way: Spot[], ground: Ground): Spot[] {
  const price = (a: Spot, b: Spot) => { const long = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(long / 0.5)); let sum = 0; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (k && ground.blocked(x, z)) return Infinity; sum += ground.cost(x, z); } return sum / n * long; };
  const out = [way[0]]; let i = 0;
  while (i < way.length - 1) { let j = i + 1, spent = price(way[i], way[j]); while (j + 1 < way.length && j - i < 60) { const more = spent + price(way[j], way[j + 1]); if (price(way[i], way[j + 1]) > more + 0.05) break; spent = more; j++; } out.push(way[j]); i = j; }
  return out;
}
export const routeLength = (way: readonly Spot[], from = 0) => { let s = 0; for (let k = Math.max(1, from); k < way.length; k++) s += Math.hypot(way[k].x - way[k - 1].x, way[k].z - way[k - 1].z); return s; };
