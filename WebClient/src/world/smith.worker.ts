import { buildLot } from './buildings';
import type { Order, Parts } from './smith';

/** Builds a house in detail and sends its numbers back without copying them. */
self.onmessage = (e: MessageEvent<Order>) => {
  const { id, lot, stage } = e.data; let answer: Parts; const give: ArrayBuffer[] = [];
  try {
    const b = buildLot(lot, true, stage), g = b.build(), put = (a: { array: ArrayLike<number> }) => { give.push((a.array as Float32Array).buffer as ArrayBuffer); return a.array as Float32Array; }, s = g.boundingSphere!, x = g.boundingBox!;
    answer = { id, attributes: Object.entries(g.attributes).map(([name, a]) => ({ name, size: a.itemSize, normalized: a.normalized, array: put(a) })), index: put(g.index!) as unknown as Uint16Array, boards: [...b.boards], sphere: [...s.center.toArray(), s.radius], box: [...x.min.toArray(), ...x.max.toArray()] };
  } catch (error) { answer = { id, error: String(error) }; }
  (self as unknown as { postMessage(m: Parts, give: ArrayBuffer[]): void }).postMessage(answer, give);
};
