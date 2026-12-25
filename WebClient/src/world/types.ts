export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface BuildingInfo { style: string; footprint: Rect; floors: number; seed: number; facing: number }
export interface Lot { parcelId: string; code: string; kind: string; name: string | null; number: string; street: string; zone: string; bounds: Rect; ward: number; building: BuildingInfo | null }
export interface Road { name: string; x0: number; z0: number; x1: number; z1: number; width: number }
export interface Ward { name: string; district: string; bounds: Rect }
export interface WorldMap { wards: Ward[]; roads: Road[]; lots: Lot[]; spawn: { x: number; z: number } }
export type Rgb = readonly [number, number, number];
export const rgb = (hex: number): Rgb => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const randomFrom = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
