import type { CharacterLook } from './look';
/** Six people who differ in age, build and dress: behind the wheel of passing cars, in tests, and to prepare the graphics card. face.person counts the faces of one sex from 1. */
export const CAST: (CharacterLook & { name: string })[] = [
  { name: 'Lan, 26', gender: 'female', items: ['fit_f10_blush'], appearance: { 'face.person': 1, 'body.height_cm': 162, 'body.weight_kg': 51, 'skin.tone': 0.35 } },
  { name: 'Minh, 31', gender: 'male', items: ['fit_m05'], appearance: { 'face.person': 1, 'body.height_cm': 174, 'body.weight_kg': 69, 'skin.tone': 0.4 } },
  { name: 'Thu, 48', gender: 'female', items: ['fit_f02'], appearance: { 'face.person': 2, 'body.height_cm': 156, 'body.weight_kg': 58, 'skin.tone': 0.35 } },
  { name: 'Quân, 35', gender: 'male', items: ['fit_m02'], appearance: { 'face.person': 2, 'body.height_cm': 176, 'body.weight_kg': 80, 'skin.tone': 0.3 } },
  { name: 'Tâm, 29', gender: 'male', items: ['fit_m03'], appearance: { 'face.person': 3, 'body.height_cm': 170, 'body.weight_kg': 66, 'skin.tone': 0.55 } },
  { name: 'Vy, 22', gender: 'female', items: ['fit_f05'], appearance: { 'face.person': 5, 'body.height_cm': 160, 'body.weight_kg': 50, 'skin.tone': 0.45 } }
];
