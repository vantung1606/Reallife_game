export type Gender = 'female' | 'male' | 'unspecified';
export type Appearance = Record<string, number>;
export interface CharacterLook { gender: Gender; appearance: Appearance; items: string[] }
type Sex = 'f' | 'm';
type Age = 'young' | 'grown' | 'old';
/** One person of the library: a face, an outfit, or both. */
export interface Model { id: string; sex: Sex; face: { common: number; age: Age } | null; wear: { name: string; kind: string; dye?: boolean } | null }
/** Something to wear. Pieces that differ only in colour share a shape. */
export interface Piece { code: string; slot: string; name: string; shape: string; kind: string; sex: Sex; group: string; tint?: string; tone?: string }

/** Outfits everybody may take from the first day on, as in clothing_items. */
export const FREE: ReadonlySet<string> = new Set(['casual', 'sport', 'office', 'elegant']);
/** Colours in which shirts exist besides their own. */
export const TONES = [['white', 'Trắng', '#e9e6df'], ['black', 'Đen', '#26272a'], ['navy', 'Xanh than', '#27375a'], ['sky', 'Xanh nhạt', '#8fb4d6'], ['moss', 'Rêu', '#66704a'], ['brick', 'Đỏ gạch', '#a4483a'], ['blush', 'Hồng phấn', '#d9a3a0'], ['sand', 'Be', '#cdb795'], ['ochre', 'Vàng đất', '#c9952f']] as const;
export const sexOf = (g: Gender): Sex => (g === 'male' ? 'm' : 'f');
export const wearCode = (id: string, tone?: string) => `fit_${id}${tone ? `_${tone}` : ''}`;
/** Everything the people of the library can wear, as the wardrobe lists it. */
export const pieces = (all: readonly Model[]): Piece[] => all.flatMap(m => { if (!m.wear) return []; const { name, kind, dye } = m.wear, base = { slot: 'dress', shape: wearCode(m.id), kind: name, sex: m.sex, group: kind }; return [{ ...base, code: wearCode(m.id), name, ...(dye && { tone: 'Màu gốc' }) }, ...(dye ? TONES.map(([key, tone, tint]) => ({ ...base, code: wearCode(m.id, key), name: `${name} (${tone.toLowerCase()})`, tone, tint })) : [])]; });

/** The same person always gets the same number, whoever looks at them. */
export function numberOf(text: string): number { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
const mark = (a: Appearance) => ['body.height_cm', 'body.weight_kg', 'face.type', 'hair.style', 'hair.color_hue', 'skin.tone', 'face.jaw_width', 'face.eye_size', 'face.nose_width'].map(k => (a[k] ?? 0).toFixed(3)).join('|');
function draw<T>(list: readonly T[], weight: (t: T) => number, at: number): T { let left = at * list.reduce((s, t) => s + weight(t), 0); for (const t of list) { left -= weight(t); if (left <= 0) return t; } return list[list.length - 1]; }

/** Faces to choose from, in the order in which they are numbered from 1. */
export const facesOf = (all: readonly Model[], sex: Sex) => all.filter(m => m.sex === sex && m.face);
/** The face somebody chose, or for people from before there was a choice one that fits their age. */
export function faceFor(all: readonly Model[], look: CharacterLook): Model {
  const faces = facesOf(all, sexOf(look.gender)), chosen = faces[Math.round(look.appearance['face.person'] ?? 0) - 1]; if (chosen) return chosen;
  const ageing = look.appearance['skin.ageing'] ?? 0, wanted: Age = ageing > 0.62 ? 'old' : ageing > 0.38 ? 'grown' : 'young', fits = faces.filter(f => f.face!.age === wanted);
  return draw(fits.length ? fits : faces, f => f.face!.common, numberOf(mark(look.appearance)));
}
const CASUAL: Record<string, number> = { casual: 5, office: 1.6, sport: 0.8, elegant: 1 };
/** The outfit somebody wears. Clothes from the first wardrobe are matched with an outfit of the same kind. */
export function outfitFor(all: readonly Model[], look: CharacterLook): { model: Model; tint: string | null } {
  const sex = sexOf(look.gender), worn = look.items.map(i => /^fit_([fm]\d+)(?:_(\w+))?$/.exec(i)).find(Boolean), model = worn && all.find(m => m.id === worn[1] && m.sex === sex && m.wear);
  if (model) return { model, tint: TONES.find(t => t[0] === worn[2])?.[2] ?? null };
  const has = (re: RegExp) => look.items.some(i => re.test(i)), kind = has(/suit/) && !has(/swim/) ? 'suit' : has(/_sport/) ? 'sport' : has(/office|elegant/) ? 'office' : null, dressed = all.filter(m => m.sex === sex && m.wear), same = dressed.filter(m => m.wear!.kind === kind), from = same.length ? same : dressed.filter(m => CASUAL[m.wear!.kind]);
  const key = `${mark(look.appearance)}|${look.items.join()}`, found = draw(from, m => (same.length ? 1 : CASUAL[m.wear!.kind]), numberOf(key)), tone = numberOf(`${key}|tone`); return { model: found, tint: found.wear!.dye && tone > 0.25 ? TONES[Math.floor((tone - 0.25) / 0.75 * TONES.length)][2] : null };
}
/** Whole size and extra width of a person, against the size they have in the library. */
export function sizeOf(look: CharacterLook): { tall: number; wide: number } {
  const male = look.gender === 'male', cm = look.appearance['body.height_cm'] ?? (male ? 172 : 160), kg = look.appearance['body.weight_kg'] ?? (male ? 66 : 52), tall = cm / (male ? 180 : 171), mass = kg / (cm / 100) ** 2, wide = 1 + Math.min(0.13, Math.max(-0.05, (mass - (male ? 22.5 : 20.8)) * 0.012)); return { tall, wide: tall * wide };
}
