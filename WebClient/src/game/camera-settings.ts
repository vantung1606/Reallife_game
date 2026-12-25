/** What a player can change about the camera. Kept in this browser. */
export interface CameraSettings { sensitivity: number; zoomSpeed: number; fov: number; distance: number; tilt: number; shake: number; invertY: boolean; auto: boolean; collision: boolean }
export const DEFAULT_CAMERA: CameraSettings = { sensitivity: 1, zoomSpeed: 1, fov: 52, distance: 4.2, tilt: 0.18, shake: 0.5, invertY: false, auto: false, collision: true };
export const CAMERA_RANGE: Record<'sensitivity' | 'zoomSpeed' | 'fov' | 'distance' | 'tilt' | 'shake', readonly [min: number, max: number, step: number, name: string]> = {
  sensitivity: [0.3, 3, 0.1, 'Độ nhạy xoay'], zoomSpeed: [0.3, 3, 0.1, 'Tốc độ phóng to'], fov: [40, 80, 1, 'Góc nhìn rộng'], distance: [2, 12, 0.2, 'Khoảng cách'], tilt: [-0.1, 0.8, 0.02, 'Độ nghiêng'], shake: [0, 1, 0.1, 'Rung khi chạy']
};
const KEY = 'realm.camera';
/** Fills gaps and pulls every value into its range, so an old or damaged entry cannot break the view. */
export function readCamera(text: string | null): CameraSettings {
  let raw: Record<string, unknown> = {}; try { const v: unknown = JSON.parse(text ?? '{}'); if (v && typeof v === 'object') raw = v as Record<string, unknown>; } catch { /* unreadable: use the defaults */ }
  const numbers = Object.fromEntries(Object.entries(CAMERA_RANGE).map(([k, [min, max]]) => { const v = raw[k]; return [k, typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : DEFAULT_CAMERA[k as keyof typeof CAMERA_RANGE]]; }));
  const flags = Object.fromEntries((['invertY', 'auto', 'collision'] as const).map(k => [k, typeof raw[k] === 'boolean' ? raw[k] : DEFAULT_CAMERA[k]]));
  return { ...DEFAULT_CAMERA, ...numbers, ...flags };
}
export const loadCamera = () => readCamera(localStorage.getItem(KEY));
export const saveCamera = (s: CameraSettings) => localStorage.setItem(KEY, JSON.stringify(s));
