import type { CharacterLook } from './character';

/** Six people who differ in build, age, skin, hair and dress. The first one is the reference character for quality work. */
export const CAST: (CharacterLook & { name: string })[] = [
  { name: 'Lan, 26', gender: 'female', items: ['top_tee_f_cream', 'bottom_skinny_blue', 'shoes_02'], appearance: { 'body.height_cm': 162, 'body.weight_kg': 51, 'hair.style': 21, 'hair.color_hue': 22, 'hair.color_value': 0.1, 'skin.tone': 0.38, 'eyes.color': 0.25, 'face.lip_fullness': 0.25, 'face.eye_size': 0.15 } },
  { name: 'Minh, 31', gender: 'male', items: ['top_shirt_sky', 'bottom_worn_khaki', 'shoes_02'], appearance: { 'body.height_cm': 174, 'body.weight_kg': 69, 'body.muscle': 0.45, 'hair.style': 14, 'hair.color_value': 0.06, 'skin.tone': 0.48, 'skin.ageing': 0.15, 'eyes.color': 0.15, 'hair.beard_style': 1, 'face.jaw_width': 0.3 } },
  { name: 'Thu, 58', gender: 'female', items: ['top_elegant_f', 'bottom_skirt', 'shoes_01'], appearance: { 'body.height_cm': 156, 'body.weight_kg': 61, 'hair.style': 22, 'face.type': 11, 'hair.color_hue': 30, 'hair.color_value': 0.55, 'skin.tone': 0.3, 'skin.ageing': 0.72, 'face.cheeks': 0.4, 'eyes.color': 0.3 } },
  { name: 'Quân, 47', gender: 'male', items: ['top_suit', 'bottom_suit', 'shoes_01'], appearance: { 'body.height_cm': 179, 'body.weight_kg': 98, 'body.muscle': 0.35, 'hair.style': 3, 'hair.color_value': 0.2, 'skin.tone': 0.22, 'skin.ageing': 0.5, 'hair.beard_style': 2, 'hair.moustache_style': 2, 'face.cheeks': 0.5, 'eyes.color': 0.7 } },
  { name: 'David, 29', gender: 'male', items: ['top_hoodie', 'bottom_chino', 'shoes_03'], appearance: { 'body.height_cm': 188, 'body.weight_kg': 84, 'body.muscle': 0.85, 'hair.style': 9, 'hair.color_value': 0.03, 'skin.tone': 0.95, 'eyes.color': 0.05, 'face.lip_fullness': 0.4, 'face.nose_width': 0.4 } },
  { name: 'Vy, 22', gender: 'female', items: ['top_sport_f', 'bottom_sport_f', 'shoes_05'], appearance: { 'body.height_cm': 167, 'body.weight_kg': 57, 'body.muscle': 0.5, 'hair.style': 7, 'hair.color_hue': 18, 'hair.color_value': 0.25, 'skin.tone': 0.62, 'skin.freckles': 0.4, 'eyes.color': 0.45, 'face.nose_width': -0.3 } }
];
