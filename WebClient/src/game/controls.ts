/** What a player can change about the touch controls. Kept in this browser. */
export interface Controls {
  /** How little the thumb has to travel. */ stick: number;
  /** The stick appears under the thumb instead of staying in its place. */ float: boolean;
  /** Stick on the right, buttons on the left. */ mirror: boolean;
  /** Size of stick and buttons. */ size: number;
  /** How solid the buttons look over the city. */ solid: number;
  /** How far groups of buttons were moved, as parts of the screen's width and height. */ moved: Moved;
}
export const GROUPS = ['stick', 'acts', 'say', 'map', 'dock', 'kicks'] as const; export type Group = (typeof GROUPS)[number];
type Shifts = Readonly<Partial<Record<Group, readonly [number, number]>>>; export type Moved = Readonly<Record<'upright' | 'lying', Shifts>>;
export const DEFAULT_CONTROLS: Controls = { stick: 1, float: true, mirror: false, size: 1, solid: 0.85, moved: { upright: {}, lying: {} } };
export const CONTROL_RANGE = { stick: [0.6, 1.8, 0.1, 'Độ nhạy cần điều khiển'], size: [0.8, 1.3, 0.05, 'Cỡ nút'], solid: [0.4, 1, 0.05, 'Độ đậm của nút'] } as const;
const KEY = 'realm.controls';
/** Fills gaps and pulls every value into its range. */
export function readControls(text: string | null): Controls {
  let raw: Record<string, unknown> = {}; try { const v: unknown = JSON.parse(text ?? '{}'); if (v && typeof v === 'object') raw = v as Record<string, unknown>; } catch { /* unreadable: use the defaults */ }
  const out = { ...DEFAULT_CONTROLS };
  for (const k of ['stick', 'size', 'solid'] as const) { const v = raw[k], [min, max] = CONTROL_RANGE[k]; if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, v)); }
  for (const k of ['float', 'mirror'] as const) if (typeof raw[k] === 'boolean') out[k] = raw[k]; out.moved = { upright: shifts(raw.moved, 'upright'), lying: shifts(raw.moved, 'lying') }; return out;
}
function shifts(raw: unknown, way: 'upright' | 'lying'): Shifts {
  const from = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[way] : null; if (!from || typeof from !== 'object') return {};
  return Object.fromEntries(GROUPS.flatMap(g => { const v = (from as Record<string, unknown>)[g]; return Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Math.abs(n) <= 1) ? [[g, [v[0], v[1]]]] : []; }));
}
export const loadControls = () => readControls(localStorage.getItem(KEY));
export const saveControls = (c: Controls) => localStorage.setItem(KEY, JSON.stringify(c));

/** Pixels from the middle of the stick to its ring, and how far from the ring the thumb must be to sprint. */
export const RING = 52, SPRINT = 1.65, DEAD = 7;
/** Whether a touch that starts here belongs to the stick. The rest of the picture turns the camera. */
export function inStickZone(x: number, y: number, width: number, height: number, mirror: boolean) { const side = mirror ? width - x : x; return side < width * (width > height ? 0.36 : 0.45) && y > height * (width > height ? 0.3 : 0.45); }
/** Direction and strength from how far the thumb is from the middle. 1 is the ring; more than SPRINT / ring means running at full speed. */
export function stickAt(dx: number, dy: number, size: number, sensitivity: number) {
  const far = Math.hypot(dx, dy), ring = RING * size; if (far < DEAD) return { x: 0, z: 0, pace: 0, dx: 0, dy: 0 };
  const push = Math.min(1, far * sensitivity / ring), k = Math.min(1, ring / far); return { x: dx / far * push, z: dy / far * push, pace: far > ring * SPRINT ? 3 : push < 0.55 ? 1 : 2, dx: dx * k, dy: dy * k };
}
