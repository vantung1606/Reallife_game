import type { CharacterLook } from './look';
/** Six people who differ in age, build and dress: behind the wheel of passing cars, in tests, and to prepare the graphics card. */
export const CAST: (CharacterLook & { name: string })[] = [
  { name: 'Lan', gender: 'female', items: ['ao_thun_tim-1', 'chan_vay_xoe-3', 'giay_bup_be-1', 'no_cai-1'], appearance: { 'hair.style': 12, 'hair.dye': 2, 'face.eye_style': 0, 'body.height_cm': 162, 'body.weight_kg': 52, 'skin.tone': 0.2 } },
  { name: 'Minh', gender: 'male', items: ['hoodie-2', 'quan_jean-1', 'giay_the_thao-1'], appearance: { 'hair.style': 4, 'hair.dye': 1, 'face.eye_style': 7, 'face.brow_style': 3, 'face.lash_style': 0, 'body.height_cm': 174, 'body.weight_kg': 68, 'skin.tone': 0.32 } },
  { name: 'Thu', gender: 'female', items: ['ao_ba_ba-2', 'quan_dai-1', 'dep-3', 'non_la-1'], appearance: { 'hair.style': 27, 'hair.dye': 0, 'face.eye_style': 8, 'face.shape': 1, 'body.height_cm': 156, 'body.weight_kg': 58, 'skin.tone': 0.35 } },
  { name: 'Quân', gender: 'male', items: ['ao_vest-1', 'quan_dai-1', 'giay_tay-2', 'kinh_vuong-1'], appearance: { 'hair.style': 6, 'hair.dye': 0, 'face.eye_style': 2, 'face.shape': 4, 'face.brow_style': 3, 'face.lash_style': 0, 'body.height_cm': 176, 'body.weight_kg': 80, 'skin.tone': 0.3 } },
  { name: 'Tâm', gender: 'male', items: ['nong_dan-1', 'ung-1', 'mu_rom-1'], appearance: { 'hair.style': 7, 'hair.dye': 3, 'face.eye_style': 1, 'face.mouth_style': 4, 'face.lash_style': 0, 'body.height_cm': 170, 'body.weight_kg': 66, 'skin.tone': 0.55 } },
  { name: 'Vy', gender: 'female', items: ['dam_hoa-1', 'giay_vai-1', 'tui_cheo-2'], appearance: { 'hair.style': 22, 'hair.dye': 11, 'face.eye_style': 5, 'eyes.iris': 8, 'body.height_cm': 160, 'body.weight_kg': 50, 'skin.tone': 0.12 } }
];
