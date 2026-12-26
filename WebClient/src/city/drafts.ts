import type { Rect } from '../world/types';

/** What was drawn before and after the present plan. */
export interface Trail<T> { past: T[]; future: T[]; /** The kind of the last change and its moment, so that one pull at a slider is one step. */ kind: string; at: number }
const LONGEST = 60, ONE_MOVE = 700;
export const fresh = <T>(): Trail<T> => ({ past: [], future: [], kind: '', at: 0 });
/** Remembers `before`, unless the same kind of change is still going on. */
export function note<T>(t: Trail<T>, before: T, kind: string, now: number): Trail<T> {
  const same = kind !== '' && kind === t.kind && now - t.at < ONE_MOVE && t.past.length > 0;
  return { past: same ? t.past : [...t.past, before].slice(-LONGEST), future: [], kind, at: now };
}
export function back<T>(t: Trail<T>, present: T): { trail: Trail<T>; plan: T } | null { return t.past.length ? { plan: t.past[t.past.length - 1], trail: { past: t.past.slice(0, -1), future: [present, ...t.future], kind: '', at: 0 } } : null; }
export function forth<T>(t: Trail<T>, present: T): { trail: Trail<T>; plan: T } | null { return t.future.length ? { plan: t.future[0], trail: { past: [...t.past, present], future: t.future.slice(1), kind: '', at: 0 } } : null; }

/** An unfinished plan, kept on this device until it is built or thrown away. */
export interface Kept { type: string; floors: number; at: Rect }
const KEY = 'realm.townplan.', number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function readKept(text: string | null): Kept | null {
  try { const k = JSON.parse(text ?? 'null') as Kept | null, a = k?.at; return k && a && typeof k.type === 'string' && Number.isInteger(k.floors) && [a.x0, a.x1, a.z0, a.z1].every(number) && a.x1 > a.x0 && a.z1 > a.z0 ? { type: k.type, floors: k.floors, at: { x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1 } } : null; } catch { return null; }
}
export function keep(parcel: string, k: Kept | null) { try { if (k) localStorage.setItem(KEY + parcel, JSON.stringify(k)); else localStorage.removeItem(KEY + parcel); } catch { /* storage may be full or forbidden; the plan then lives only until it is closed */ } }
export function kept(parcel: string): Kept | null { try { return readKept(localStorage.getItem(KEY + parcel)); } catch { return null; } }
