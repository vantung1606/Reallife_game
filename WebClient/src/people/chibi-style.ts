import type { Mood } from './face';
import { numberOf, type CharacterLook } from './look';

export type ChibiExpression = Mood | 'wink';
export type ChibiAnim = 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'celebrate' | 'sleep';

export type HairStyleId =
  | 'short_layered'
  | 'long_flow'
  | 'high_ponytail'
  | 'cute_bob'
  | 'wavy_curls'
  | 'twintails'
  | 'top_bun'
  | 'korean_comma'
  | 'wolf_layer'
  | 'fluffy_crop';

export type BangStyleId = 'wispy' | 'side_sweep' | 'center_part' | 'hime_straight';
export type HairAccId = 'none' | 'scrunchie' | 'hairclip' | 'ribbon_bow' | 'daisy_crown';
export type TopId = 'tee' | 'shirt' | 'hoodie' | 'jacket' | 'farmer_shirt' | 'pajama_top';
export type BottomId = 'jeans' | 'shorts' | 'pleated_skirt' | 'pajama_pants';
export type DressId = 'none' | 'daisy_overalls' | 'sailor_dress' | 'sundress';
export type ShoeId = 'sneakers' | 'boots' | 'sandals';
export type HatId = 'none' | 'straw_farmer' | 'beret' | 'cap' | 'beanie';
export type GlassesId = 'none' | 'round_wire' | 'sunny';
export type BagId = 'none' | 'farmer_satchel' | 'backpack';

export interface ChibiStyle {
  hairStyle: HairStyleId;
  bangStyle: BangStyleId;
  hairColor: string;
  hairAcc: HairAccId;
  top: TopId;
  topColor: string;
  bottom: BottomId;
  bottomColor: string;
  dress: DressId;
  dressColor: string;
  shoes: ShoeId;
  shoeColor: string;
  hat: HatId;
  hatColor: string;
  glasses: GlassesId;
  bag: BagId;
  blush: number; // 0..1
  eyeColorIndex: number; // 0..7
}

export const HAIR_STYLES: readonly { id: HairStyleId; label: string; group: string; female?: boolean; male?: boolean }[] = [
  { id: 'high_ponytail', label: 'Đuôi ngựa', group: 'Buộc cao', female: true },
  { id: 'short_layered', label: 'Tóc ngắn', group: 'Ngắn', male: true },
  { id: 'long_flow', label: 'Tóc dài', group: 'Dài', female: true },
  { id: 'cute_bob', label: 'Tóc bob', group: 'Bob', female: true },
  { id: 'wavy_curls', label: 'Tóc xoăn', group: 'Xoăn', female: true },
  { id: 'twintails', label: 'Hai bên', group: 'Buộc đôi', female: true },
  { id: 'top_bun', label: 'Tóc búi', group: 'Búi gọn', female: true },
  { id: 'korean_comma', label: 'Hàn Quốc', group: 'Layer nam', male: true },
  { id: 'wolf_layer', label: 'Tóc layer', group: 'Layer' },
  { id: 'fluffy_crop', label: 'Bồng bềnh', group: 'Ngắn', male: true },
];

export const BANG_STYLES: readonly { id: BangStyleId; label: string }[] = [
  { id: 'wispy', label: 'Mái thưa' },
  { id: 'side_sweep', label: 'Mái lệch' },
  { id: 'center_part', label: 'Rẽ giữa' },
  { id: 'hime_straight', label: 'Mái bằng' },
];

export const HAIR_ACCS: readonly { id: HairAccId; label: string }[] = [
  { id: 'none', label: 'Không' },
  { id: 'scrunchie', label: 'Scrunchie' },
  { id: 'hairclip', label: 'Kẹp tóc' },
  { id: 'ribbon_bow', label: 'Nơ ruy băng' },
  { id: 'daisy_crown', label: 'Hoa cúc' },
];

export const TOPS: readonly { id: TopId; label: string }[] = [
  { id: 'tee', label: 'Áo thun' },
  { id: 'shirt', label: 'Áo sơ mi' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'jacket', label: 'Áo khoác' },
  { id: 'farmer_shirt', label: 'Áo nông dân' },
  { id: 'pajama_top', label: 'Đồ ngủ' },
];

export const BOTTOMS: readonly { id: BottomId; label: string }[] = [
  { id: 'jeans', label: 'Quần dài' },
  { id: 'shorts', label: 'Quần short' },
  { id: 'pleated_skirt', label: 'Chân váy' },
  { id: 'pajama_pants', label: 'Quần ngủ' },
];

export const DRESSES: readonly { id: DressId; label: string }[] = [
  { id: 'none', label: 'Phối rời' },
  { id: 'daisy_overalls', label: 'Yếm hoa cúc' },
  { id: 'sailor_dress', label: 'Váy thủy thủ' },
  { id: 'sundress', label: 'Váy nắng' },
];

export const SHOES: readonly { id: ShoeId; label: string }[] = [
  { id: 'sneakers', label: 'Sneaker' },
  { id: 'boots', label: 'Ủng nông trại' },
  { id: 'sandals', label: 'Dép quai' },
];

export const HATS: readonly { id: HatId; label: string }[] = [
  { id: 'none', label: 'Không' },
  { id: 'straw_farmer', label: 'Nón rơm' },
  { id: 'beret', label: 'Mũ nồi' },
  { id: 'cap', label: 'Mũ lưỡi trai' },
  { id: 'beanie', label: 'Mũ len' },
];

export const GLASSES: readonly { id: GlassesId; label: string }[] = [
  { id: 'none', label: 'Không' },
  { id: 'round_wire', label: 'Kính tròn' },
  { id: 'sunny', label: 'Kính râm' },
];

export const BAGS: readonly { id: BagId; label: string }[] = [
  { id: 'none', label: 'Không' },
  { id: 'farmer_satchel', label: 'Túi chéo' },
  { id: 'backpack', label: 'Ba lô' },
];

export const EYE_COLORS: readonly { label: string; dark: string; mid: string; light: string; glow: string }[] = [
  { label: 'Nâu trầm', dark: '#211009', mid: '#562b1c', light: '#a35d36', glow: '#f3be83' },
  { label: 'Hổ phách', dark: '#361b08', mid: '#804514', light: '#d6892a', glow: '#ffe194' },
  { label: 'Xanh biển', dark: '#0e223d', mid: '#235a96', light: '#56a6e6', glow: '#b6e6ff' },
  { label: 'Xanh lá', dark: '#102d1e', mid: '#286e48', light: '#55ba7b', glow: '#c1f2bd' },
  { label: 'Hồng đào', dark: '#3d1527', mid: '#8c3255', light: '#dc6e97', glow: '#ffc7dc' },
  { label: 'Tím oải hương', dark: '#26153d', mid: '#5e3b94', light: '#9f75dc', glow: '#dfd0ff' },
  { label: 'Xám khói', dark: '#1f262e', mid: '#4c5969', light: '#8ea0b5', glow: '#dce5f0' },
  { label: 'Nâu lục', dark: '#24230e', mid: '#5f6127', light: '#a8a948', glow: '#edf09e' },
];

export const HAIR_COLORS: readonly string[] = [
  '#563829', '#3b261d', '#734b35', '#9e6c45', '#c89b63', '#232026',
  '#8c3f36', '#c26978', '#4f5d75', '#6b538a', '#496e57', '#d8cfc4',
];

export const FABRIC_COLORS: readonly string[] = [
  '#4e86c6', '#ff8da1', '#fff8ee', '#f6c853', '#52ab82', '#34476b',
  '#d96254', '#8f72c2', '#e8a26d', '#73828f', '#323640', '#b8d7a8',
];

export const EXPRESSIONS: readonly { id: ChibiExpression; label: string }[] = [
  { id: 'calm', label: 'Bình thường' },
  { id: 'happy', label: 'Vui' },
  { id: 'laugh', label: 'Cười lớn' },
  { id: 'wink', label: 'Nháy mắt' },
  { id: 'surprised', label: 'Ngạc nhiên' },
  { id: 'sad', label: 'Buồn' },
  { id: 'angry', label: 'Giận' },
  { id: 'shy', label: 'Ngại ngùng' },
];

export const PREVIEW_ANIMS: readonly { id: ChibiAnim; label: string }[] = [
  { id: 'idle', label: 'Đứng' },
  { id: 'walk', label: 'Đi bộ' },
  { id: 'run', label: 'Chạy' },
  { id: 'jump', label: 'Nhảy' },
  { id: 'wave', label: 'Vẫy tay' },
  { id: 'celebrate', label: 'Ăn mừng' },
  { id: 'sleep', label: 'Ngủ' },
];

export function defaultChibiStyle(look: CharacterLook): ChibiStyle {
  const male = look.gender === 'male';
  const seed = numberOf(`${look.gender}|${look.items.join()}|${look.appearance['hair.style'] ?? 0}`);
  const hue = look.appearance['hair.color_hue'];
  const hairIdx =
    hue !== undefined && hue > 0.05
      ? Math.floor(((hue % 360) / 360) * HAIR_COLORS.length) % HAIR_COLORS.length
      : male
        ? 0
        : 2;
  const styleIdx = Math.round(look.appearance['hair.style'] ?? -1);
  const hairStyle: HairStyleId =
    styleIdx >= 0 && styleIdx < HAIR_STYLES.length
      ? HAIR_STYLES[styleIdx]!.id
      : male
        ? (['short_layered', 'korean_comma', 'fluffy_crop', 'wolf_layer'][Math.floor(seed * 4)]! as HairStyleId)
        : (['high_ponytail', 'cute_bob', 'long_flow', 'twintails'][Math.floor(seed * 4)]! as HairStyleId);

  const eyeIdx = Math.round((look.appearance['eyes.color'] ?? 0) * (EYE_COLORS.length - 1));
  return {
    hairStyle,
    bangStyle: male ? 'side_sweep' : 'wispy',
    hairColor: HAIR_COLORS[hairIdx]!,
    hairAcc: male ? 'none' : 'scrunchie',
    top: male ? 'jacket' : 'tee',
    topColor: male ? '#3b74c2' : '#fff8ee',
    bottom: male ? 'jeans' : 'pleated_skirt',
    bottomColor: male ? '#3a414d' : '#4e86c6',
    dress: male ? 'none' : 'daisy_overalls',
    dressColor: '#4e86c6',
    shoes: 'sneakers',
    shoeColor: '#fffdf9',
    hat: 'none',
    hatColor: '#ebd09b',
    glasses: 'none',
    bag: 'none',
    blush: male ? 0.45 : 0.65,
    eyeColorIndex: Math.max(0, Math.min(EYE_COLORS.length - 1, eyeIdx)),
  };
}

const STORE_PREFIX = 'realm.chibi.style.';
export function saveChibiStyle(key: string, style: ChibiStyle): void {
  try { localStorage.setItem(STORE_PREFIX + key, JSON.stringify(style)); } catch { /* quota or SSR */ }
}
export function loadChibiStyle(key: string): ChibiStyle | null {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChibiStyle>;
    return parsed && typeof parsed.hairStyle === 'string' ? (parsed as ChibiStyle) : null;
  } catch { return null; }
}

