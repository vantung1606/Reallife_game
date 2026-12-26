import { Color } from 'three';
import { HAIR } from './wardrobe';

export type Gender = 'female' | 'male' | 'unspecified';
export type Appearance = Record<string, number>;
/** What a person looks like, as the server stores it: numbers within limits, and the codes of what they wear. */
export interface CharacterLook { gender: Gender; appearance: Appearance; items: string[] }

/** Colors of the skin from light to dark; values in between are mixed. */
export const SKINS = ['#ffeadf', '#fee0cf', '#fbd5bf', '#f5c6a9', '#ecb48f', '#dba078', '#c38a62', '#a36e4b', '#81543a', '#633f2c'];
export const DYES = [['Đen', '#2b2527'], ['Nâu đen', '#402e2a'], ['Hạt dẻ', '#5d3a28'], ['Nâu', '#7c4c31'], ['Nâu sáng', '#a0683c'], ['Mật ong', '#c78f50'], ['Vàng nắng', '#e8bb68'], ['Bạch kim', '#f3e4c8'], ['Cam', '#ea8745'], ['Hung đỏ', '#ab4a2d'], ['Đỏ', '#c03a42'], ['Hồng đậm', '#e97f9c'], ['Hồng phấn', '#f8c0ce'], ['Tím', '#8d6abf'], ['Oải hương', '#c0a9e6'], ['Xanh dương', '#4d7cc2'], ['Bạc hà', '#83d1c2'], ['Xanh lá', '#5e9f69'], ['Xám khói', '#878b99'], ['Bạc', '#d5dae2']] as const;
export const EYES = [['Nâu đen', '#24140f', '#6b4128'], ['Nâu', '#3b2016', '#a8683c'], ['Hổ phách', '#5a2f0c', '#e09a35'], ['Hạt dẻ', '#3d3015', '#9d8a3c'], ['Xanh lá', '#173d24', '#62b56a'], ['Ngọc bích', '#0f4040', '#4cc4b4'], ['Xanh trời', '#173f6e', '#63b6ee'], ['Xanh biển', '#152858', '#4a78d8'], ['Tím', '#38205e', '#a57be0'], ['Hồng', '#6a1f3e', '#f28bb0'], ['Xám', '#2f3540', '#98a4b5'], ['Rượu vang', '#4a1018', '#c9485a']] as const;
export const RIBBONS = ['#e0566b', '#f59cb2', '#ffcf5a', '#6fb0dd', '#9b84cf', '#7fcfb8', '#fffaf0', '#3b3e4a', '#ee8a45', '#7f9f6c'];

/** A way of drawing the eyes. Lengths are metres on the face. */
export interface EyeStyle { name: string; wide: number; high: number; tilt: number; upper: number; lower: number; skew: number; iris: [number, number]; pupil: number; shine: number }
const eye = (name: string, wide: number, high: number, tilt: number, upper: number, lower: number, skew: number, iris: [number, number], pupil: number, shine: number): EyeStyle => ({ name, wide, high, tilt, upper, lower, skew, iris, pupil, shine });
export const EYE_STYLES: readonly EyeStyle[] = [
  eye('Long lanh', 0.049, 0.054, 0.07, 0.5, 0.6, 0.12, [0.79, 0.98], 0.44, 1), eye('Tròn xoe', 0.047, 0.056, 0, 0.5, 0.5, 0, [0.82, 0.92], 0.5, 1), eye('Hạnh nhân', 0.053, 0.044, 0.12, 0.62, 0.72, 0.16, [0.66, 1.02], 0.42, 0), eye('Mắt mèo', 0.052, 0.047, 0.24, 0.58, 0.78, 0.26, [0.68, 1.02], 0.34, 0), eye('Mắt cún', 0.05, 0.051, -0.12, 0.5, 0.58, -0.08, [0.8, 0.98], 0.5, 1),
  eye('Mắt sao', 0.051, 0.057, 0.06, 0.48, 0.56, 0.1, [0.82, 0.96], 0.4, 2), eye('Mơ màng', 0.052, 0.041, 0.03, 0.42, 0.55, 0.04, [0.68, 1.18], 0.46, 0), eye('Tinh nghịch', 0.044, 0.046, 0.1, 0.52, 0.66, 0.12, [0.8, 0.98], 0.46, 0), eye('Dịu dàng', 0.052, 0.046, -0.05, 0.56, 0.7, 0.06, [0.7, 1.02], 0.44, 1), eye('Lanh lợi', 0.047, 0.05, 0.16, 0.6, 0.62, 0.2, [0.74, 0.98], 0.36, 0)
];
export const BROW_STYLES = [{ name: 'Cong mảnh', tilt: -0.06, thick: 0.0042, half: 0.03, arch: 0.006, ends: 0.5 }, { name: 'Ngang', tilt: 0, thick: 0.0052, half: 0.03, arch: 0.0012, ends: 0.25 }, { name: 'Cong cao', tilt: -0.02, thick: 0.004, half: 0.031, arch: 0.011, ends: 0.6 }, { name: 'Đậm', tilt: 0.05, thick: 0.0078, half: 0.031, arch: 0.004, ends: 0.3 }, { name: 'Chấm tròn', tilt: 0, thick: 0.0074, half: 0.0135, arch: 0.001, ends: 1 }, { name: 'Lá liễu', tilt: -0.14, thick: 0.0048, half: 0.034, arch: 0.007, ends: 0.8 }, { name: 'Xếch', tilt: 0.18, thick: 0.0054, half: 0.031, arch: 0.005, ends: 0.5 }, { name: 'Ngố', tilt: -0.24, thick: 0.0058, half: 0.024, arch: 0.004, ends: 0.8 }] as const;
export const MOUTH_STYLES = [{ name: 'Mỉm cười', half: 0.021, curve: 0.0075, kind: 0, gap: 0 }, { name: 'Miệng mèo', half: 0.02, curve: 0.0085, kind: 1, gap: 0 }, { name: 'Chúm chím', half: 0.0105, curve: 0.0045, kind: 0, gap: 0 }, { name: 'Cười rộng', half: 0.03, curve: 0.0115, kind: 0, gap: 0 }, { name: 'Hé cười', half: 0.021, curve: 0.0085, kind: 0, gap: 0.0125 }, { name: 'Cười tươi', half: 0.028, curve: 0.011, kind: 0, gap: 0.021 }, { name: 'Thản nhiên', half: 0.016, curve: 0.0006, kind: 0, gap: 0 }, { name: 'Phụng phịu', half: 0.0125, curve: -0.0055, kind: 0, gap: 0 }] as const;
export const LASH_STYLES = [{ name: 'Tự nhiên', thick: 0.085, wing: 0.35, single: 0 }, { name: 'Cong dài', thick: 0.1, wing: 0.8, single: 2 }, { name: 'Dày', thick: 0.14, wing: 0.9, single: 3 }, { name: 'Đuôi nhọn', thick: 0.12, wing: 1.5, single: 0 }, { name: 'Búp bê', thick: 0.11, wing: 0.6, single: 4 }] as const;
/** How the head differs from the common one: width of jaw and cheeks, length of the chin. */
export const FACE_SHAPES = [{ name: 'Tròn', jaw: 0, cheek: 0, chin: 0 }, { name: 'Bầu bĩnh', jaw: 0.06, cheek: 0.06, chin: -0.005 }, { name: 'Trái xoan', jaw: -0.08, cheek: -0.01, chin: 0.012 }, { name: 'Cằm nhọn', jaw: -0.15, cheek: 0.01, chin: 0.015 }, { name: 'Vuông mềm', jaw: 0.1, cheek: 0, chin: 0.002 }, { name: 'Thon dài', jaw: -0.05, cheek: -0.05, chin: 0.022 }, { name: 'Nhỏ nhắn', jaw: -0.09, cheek: -0.05, chin: -0.002 }, { name: 'Búng bính', jaw: 0.02, cheek: 0.1, chin: 0.004 }] as const;

export type Category = 'face' | 'skin' | 'hair' | 'body';
/** Everything about a person that is a number, with its limits. The server keeps the same table (appearance_parameters). */
export interface Parameter { key: string; category: Category; unit: 'index' | 'blend' | 'ratio' | 'cm' | 'kg'; min: number; max: number; usual: number; step: number }
const q = (key: string, category: Category, unit: Parameter['unit'], min: number, max: number, usual: number, step = unit === 'index' || unit === 'cm' || unit === 'kg' ? 1 : unit === 'blend' ? 0.05 : 0.01): Parameter => ({ key, category, unit, min, max, usual, step }), pick = (key: string, category: Category, list: readonly unknown[], usual = 0) => q(key, category, 'index', 0, list.length - 1, usual);
export const PARAMETERS: readonly Parameter[] = [
  pick('face.shape', 'face', FACE_SHAPES), pick('face.eye_style', 'face', EYE_STYLES), pick('eyes.iris', 'face', EYES, 1), pick('face.lash_style', 'face', LASH_STYLES), pick('face.brow_style', 'face', BROW_STYLES), pick('face.mouth_style', 'face', MOUTH_STYLES),
  q('face.eye_size', 'face', 'blend', -1, 1, 0), q('face.eye_spacing', 'face', 'blend', -1, 1, 0), q('face.eye_tilt', 'face', 'blend', -1, 1, 0), q('face.eye_height', 'face', 'blend', -1, 1, 0), q('face.brow_height', 'face', 'blend', -1, 1, 0), q('face.mouth_width', 'face', 'blend', -1, 1, 0), q('face.nose_size', 'face', 'blend', -1, 1, 0), q('face.ear_size', 'face', 'blend', -1, 1, 0),
  q('skin.tone', 'skin', 'ratio', 0, 1, 0.25), q('skin.blush', 'skin', 'ratio', 0, 1, 0.5, 0.05), q('skin.freckles', 'skin', 'ratio', 0, 1, 0, 0.05),
  pick('hair.style', 'hair', HAIR), pick('hair.dye', 'hair', DYES, 2), q('hair.tips', 'hair', 'index', 0, DYES.length, 0), pick('hair.ribbon', 'hair', RIBBONS),
  q('body.height_cm', 'body', 'cm', 145, 205, 168), q('body.weight_kg', 'body', 'kg', 40, 150, 60), q('body.head_ratio', 'body', 'ratio', 0.92, 1.08, 1)
];
const USUAL = new Map(PARAMETERS.map(p => [p.key, p]));
/** One number of an appearance, within its limits; what is missing is as usual. */
export function numberIn(a: Appearance, key: string): number { const p = USUAL.get(key); if (!p) throw new Error(`Unknown parameter ${key}`); return Math.min(p.max, Math.max(p.min, a[key] ?? p.usual)); }
export const choiceIn = <T>(a: Appearance, key: string, list: readonly T[]): T => list[Math.round(numberIn(a, key))] ?? list[0];

const hex = (c: Color) => `#${c.getHexString()}`;
export function skinOf(a: Appearance): string { const t = numberIn(a, 'skin.tone') * (SKINS.length - 1), i = Math.min(SKINS.length - 2, Math.floor(t)); return hex(new Color(SKINS[i]).lerp(new Color(SKINS[i + 1]), t - i)); }
/** Color at the roots and at the tips. */
export function hairOf(a: Appearance): { root: string; tip: string } { const root = choiceIn(a, 'hair.dye', DYES)[1], tip = Math.round(numberIn(a, 'hair.tips')); return { root, tip: tip ? DYES[tip - 1][1] : hex(new Color(root).offsetHSL(0.01, 0.02, 0.085)) }; }

/** The same text always gives the same number from 0 to 1. */
export function numberOf(text: string): number { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
/** Size of a whole person: everybody is small and round, so real heights are drawn closer together. */
export function sizeOf(a: Appearance): { tall: number; wide: number; fat: number } { const cm = numberIn(a, 'body.height_cm'), mass = numberIn(a, 'body.weight_kg') / (cm / 100) ** 2, fat = Math.min(0.2, Math.max(-0.05, (mass - 21.5) * 0.016)); return { tall: 1 + (cm - 168) / 168 * 0.85, wide: 1 + fat * 0.35, fat }; }
