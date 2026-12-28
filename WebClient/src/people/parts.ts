import { load } from '../net/files';

/** What something is made of, as KIND in Tools/art/chibi/part.mjs. */
export const KIND = { skin: 0, face: 1, hair: 2, cotton: 3, knit: 4, denim: 5, leather: 6, rubber: 7, metal: 8, straw: 9, glass: 10, plush: 11, satin: 12, wood: 13, wool: 14, velvet: 15, silk: 16, sequin: 17 } as const;
const POINT = 16000, PLACE = 4096;
interface LevelInfo { points: number; faces: number; position: number; normal: number; what: number; uv: number; joints: number; weights: number; index: number; regions?: [name: string, from: number, count: number][] }
interface Head { name: string; first: number; levels: LevelInfo[]; hides?: string[]; hat?: Hat; edge?: number; bare?: boolean }
/** One grade of detail of one piece: corners in the pose of the skeleton, in metres. */
export interface Shape { points: number; position: Float32Array; /** Direction and, fourth, how much light reaches the corner. */ normal: Int8Array; what: Uint8Array; uv: Float32Array; joints: Uint8Array; weights: Uint8Array; index: Uint16Array; regions: [name: string, from: number, count: number][] | null }
/** hides: parts of the skin that it covers completely; hat: how hair has to lie under it. */
export interface Part { name: string; /** Near, middle and far. */ levels: Shape[]; hides: string[]; hat: Hat | null; /** Height above which nothing of the trousers is needed, for an open coat that is longer than that. */ edge: number | null; bare: boolean }
/** Hair above the line from front to back (heights) stays within a distance of the head, all in metres. */
export interface Hat { front: number; back: number; off: number }

function read(bytes: ArrayBuffer): { head: Head; levels: Shape[] } {
  const size = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size))) as Head, base = 4 + size;
  return { head, levels: head.levels.map(l => ({ points: l.points, position: Float32Array.from(new Int16Array(bytes, base + l.position, l.points * 3), v => v / POINT), normal: new Int8Array(bytes, base + l.normal, l.points * 4), what: new Uint8Array(bytes, base + l.what, l.points * 2), uv: Float32Array.from(new Int16Array(bytes, base + l.uv, l.points * 2), v => v / PLACE), joints: new Uint8Array(bytes, base + l.joints, l.points * 4), weights: new Uint8Array(bytes, base + l.weights, l.points * 4), index: new Uint16Array(bytes, base + l.index, l.faces), regions: l.regions ?? null })) };
}
const FOLDER = '/assets/chibi/', known = new Map<string, Promise<Part>>(), fetched = async (file: string) => read(await (await load(FOLDER + file)).arrayBuffer());
function once(key: string, make: () => Promise<Part>): Promise<Part> { let p = known.get(key); if (!p) { known.set(key, p = make()); p.catch(() => known.delete(key)); } return p; }
/** A piece from the server; asked for once. near: with the finest grade, which only people close to the camera need. */
export function part(name: string, near = false): Promise<Part> {
  const plain = once(name, async () => { const { head, levels: [middle, far] } = await fetched(`${name}.bin`); return { name: head.name, hides: head.hides ?? [], hat: head.hat ?? null, edge: head.edge ?? null, bare: head.bare ?? false, levels: [middle, middle, far ?? middle] }; });
  return near ? once(`${name}.near`, async () => { const [p, { levels: [fine] }] = await Promise.all([plain, fetched(`${name}.near.bin`)]); return { ...p, levels: [fine, p.levels[1], p.levels[2]] }; }) : plain;
}
