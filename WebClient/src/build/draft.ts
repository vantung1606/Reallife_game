import { DOOR_WIDTH, onWall, problemOf, SIZES, spaceOf, wallLength, type Door, type Placed, type Wall, type Walls } from './plan';
import type { Catalogue, DesignBody, Home } from '../net/api';

/** A piece in the drawing. Pieces without an id are bought when the drawing is confirmed. */
export interface Piece extends Placed { key: string; id?: string; color: number }
export interface Floor extends Walls { items: Piece[] }
export interface Look { wall: number; roof: number; door: number; fence: number; floorStyle: number; roomColor: number; house: number }
/** A whole house as the owner wants it. Never changed in place, so every step can be taken back. */
export interface Draft { floors: Floor[]; /** Owned pieces that stand nowhere. */ stored: Piece[]; /** Owned pieces to be sold. */ sold: Piece[]; look: Look }

let count = 0; export const newKey = () => `new${++count}-${Date.now().toString(36)}`;
export function draftOf(h: Home): Draft {
  const piece = (f: Home['furniture'][number]): Piece => ({ key: f.id, id: f.id, kind: f.code, x: f.x ?? 0, z: f.z ?? 0, turn: f.turn ?? 0, color: f.color });
  return { floors: h.plans.map((p, k) => ({ walls: p.walls, doors: p.doors, items: h.furniture.filter(f => f.parcelId === h.parcelId && f.floor === k).map(piece) })), stored: h.furniture.filter(f => f.parcelId !== h.parcelId).map(piece), sold: [], look: h.look };
}
const swap = <T>(list: readonly T[], at: number, value: T) => list.map((v, k) => (k === at ? value : v));
export const withFloor = (d: Draft, floor: number, change: Partial<Floor>): Draft => ({ ...d, floors: swap(d.floors, floor, { ...d.floors[floor], ...change }) });
export const withPiece = (d: Draft, floor: number, piece: Piece): Draft => { const { items } = d.floors[floor], at = items.findIndex(i => i.key === piece.key); return withFloor(d, floor, { items: at < 0 ? [...items, piece] : swap(items, at, piece) }); };
const without = (d: Draft, floor: number, key: string) => withFloor(d, floor, { items: d.floors[floor].items.filter(i => i.key !== key) });
/** Takes a piece away: an owned one goes to storage or is sold, one that was not bought yet just disappears. */
export function putAway(d: Draft, floor: number, piece: Piece, sell = false): Draft { const rest = without(d, floor, piece.key); return !piece.id ? rest : sell ? { ...rest, sold: [...rest.sold, piece] } : { ...rest, stored: [...rest.stored, piece] }; }
export const takeOut = (d: Draft, floor: number, piece: Piece): Draft => withPiece({ ...d, stored: d.stored.filter(i => i.key !== piece.key) }, floor, piece);

const lengthwise = (w: Wall) => w[1] === w[3], r2 = (v: number) => Math.round(v * 100) / 100;
export const doorsOn = (f: Walls, w: Wall) => f.doors.filter(d => onWall(w, d));
/** Moves a wall sideways with its doorways. */
export function moveWall(f: Walls, at: number, to: number): Walls { const w = f.walls[at], l = lengthwise(w), mine = new Set(doorsOn(f, w)); to = r2(to); return { walls: swap(f.walls, at, l ? [w[0], to, w[2], to] : [to, w[1], to, w[3]]), doors: f.doors.map(d => (mine.has(d) ? (l ? [d[0], to] : [to, d[1]]) : d)) }; }
export function removeWall(f: Walls, at: number): Walls { const mine = new Set(doorsOn(f, f.walls[at])), walls = f.walls.filter((_, k) => k !== at); return { walls, doors: f.doors.filter(d => !mine.has(d) || walls.some(w => onWall(w, d))) }; }
/** A doorway in this wall as close as possible to a point; null when the wall is too short. */
export function doorAt(w: Wall, x: number, z: number): Door | null { const l = lengthwise(w), a = l ? Math.min(w[0], w[2]) : Math.min(w[1], w[3]), b = l ? Math.max(w[0], w[2]) : Math.max(w[1], w[3]), half = DOOR_WIDTH / 2; if (b - a < DOOR_WIDTH) return null; const v = r2(Math.min(b - half, Math.max(a + half, Math.round((l ? x : z) * 10) / 10))); return l ? [v, w[1]] : [w[0], v]; }
/** The wall closest to a point, within reach. */
export function wallNear(f: Walls, x: number, z: number, reach = 0.35): number { let best = -1, near = reach; f.walls.forEach((w, k) => { const dx = Math.max(Math.min(w[0], w[2]) - x, 0, x - Math.max(w[0], w[2])), dz = Math.max(Math.min(w[1], w[3]) - z, 0, z - Math.max(w[1], w[3])), d = Math.hypot(dx, dz); if (d < near) { near = d; best = k; } }); return best; }
export function pieceAt(f: Floor, x: number, z: number): Piece | null { const inside = f.items.filter(i => { const s = spaceOf(i); return x > s.x0 - 0.05 && x < s.x1 + 0.05 && z > s.z0 - 0.05 && z < s.z1 + 0.05; }); return inside.find(i => SIZES[i.kind][0]) ?? inside[0] ?? null; }

// --- what it costs
export interface Costs { bought: number; walls: number; paint: number; sold: number; total: number }
const extra = (c: Catalogue, before: Floor, after: Floor) => Math.round(Math.max(0, wallLength(after) - wallLength(before)) * c.prices.wall) + Math.max(0, after.doors.length - before.doors.length) * c.prices.doorway;
const paint = (c: Catalogue, a: Look, b: Look) => (['wall', 'wallPaint', 'roof', 'roofPaint', 'door', 'doorPaint', 'fence', 'fence', 'floorStyle', 'floorCover', 'roomColor', 'roomPaint', 'house', 'house'] as const).reduce((n, k, i, all) => (i % 2 || a[k as keyof Look] === b[k as keyof Look] ? n : n + c.prices[all[i + 1] as keyof Catalogue['prices']]), 0);
const priceOf = (c: Catalogue, kind: string) => c.items.find(i => i.code === kind)?.price ?? 0;
export const resaleOf = (c: Catalogue, kind: string) => Math.floor(priceOf(c, kind) * c.resalePercent / 100);
export function costOf(c: Catalogue, base: Draft, d: Draft): Costs {
  const bought = d.floors.flatMap(f => f.items).filter(i => !i.id).reduce((n, i) => n + priceOf(c, i.kind), 0), walls = d.floors.reduce((n, f, k) => n + extra(c, base.floors[k], f), 0), sold = d.sold.reduce((n, i) => n + resaleOf(c, i.kind), 0), colours = paint(c, base.look, d.look); return { bought, walls, paint: colours, sold, total: bought + walls + colours - sold };
}
const signature = (f: Floor) => JSON.stringify([f.walls, f.doors, f.items.map(i => [i.key, i.kind, i.x, i.z, i.turn, i.color]).sort()]);
export const changedFloors = (base: Draft, d: Draft) => d.floors.flatMap((f, k) => (signature(f) === signature(base.floors[k]) ? [] : [k]));
export const isChanged = (base: Draft, d: Draft) => changedFloors(base, d).length > 0 || d.sold.length > 0 || JSON.stringify(base.look) !== JSON.stringify(d.look);
export function problemIn(level: number, d: Draft): { floor: number; text: string } | null { for (const [floor, f] of d.floors.entries()) { const text = problemOf(level, floor, f, f.items); if (text) return { floor, text }; } return null; }
/** The requests that carry out a drawing, one for each changed floor. Colours and sales go with the first. */
export function requestsFor(c: Catalogue, base: Draft, d: Draft): DesignBody[] {
  const floors = changedFloors(base, d), list = floors.length ? floors : [0];
  return list.map((k, n) => { const f = d.floors[k], first = n === 0, total = f.items.filter(i => !i.id).reduce((s, i) => s + priceOf(c, i.kind), 0) + extra(c, base.floors[k], f) + (first ? paint(c, base.look, d.look) - d.sold.reduce((s, i) => s + resaleOf(c, i.kind), 0) : 0);
    return { floor: k, items: f.items.map(i => ({ ...(i.id ? { id: i.id } : { code: i.kind }), x: i.x, z: i.z, turn: i.turn, color: i.color })), walls: f.walls, doors: f.doors, sell: first ? d.sold.map(i => i.id!) : [], ...d.look, expectedCost: total }; });
}

// --- steps back and forward
export interface Steps { list: Draft[]; at: number }
const MEMORY = 60;
export const begin = (d: Draft): Steps => ({ list: [d], at: 0 });
export const now = (s: Steps) => s.list[s.at];
export const step = (s: Steps, d: Draft): Steps => { const list = [...s.list.slice(0, s.at + 1), d].slice(-MEMORY); return { list, at: list.length - 1 }; };
export const move = (s: Steps, by: -1 | 1): Steps => ({ ...s, at: Math.min(s.list.length - 1, Math.max(0, s.at + by)) });

// --- a drawing kept for the next visit, as long as the house is still the one it was made for
const KEY = 'realm.draft.';
export function keepDraft(parcel: string, base: Draft, d: Draft) { try { if (isChanged(base, d)) localStorage.setItem(KEY + parcel, JSON.stringify({ base: JSON.stringify(base), draft: d })); else localStorage.removeItem(KEY + parcel); } catch { /* storage may be full or forbidden; the drawing then lives only until it is closed */ } }
export function forgetDraft(parcel: string) { try { localStorage.removeItem(KEY + parcel); } catch { /* nothing was kept */ } }
export function keptDraft(parcel: string, base: Draft): Draft | null { try { const kept = JSON.parse(localStorage.getItem(KEY + parcel) ?? 'null') as { base: string; draft: Draft } | null; return kept && kept.base === JSON.stringify(base) ? kept.draft : null; } catch { return null; } }
