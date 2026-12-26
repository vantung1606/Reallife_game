import { BROW_STYLES, DYES, EYE_STYLES, EYES, FACE_SHAPES, type Appearance, type CharacterLook, type Gender, LASH_STYLES, MOUTH_STYLES, numberIn, PARAMETERS, RIBBONS } from '../../people/look';
import { GARMENTS, HAIR, ITEMS, itemCode, type Slot } from '../../people/wardrobe';

/** A person in the making. A draft is never changed: every choice makes a new one. */
export type Draft = Readonly<CharacterLook>;
/** Places on the body that may stay empty. */
export const OPTIONAL: ReadonlySet<Slot> = new Set(['footwear', 'hat', 'glasses', 'backpack', 'accessory', 'jewelry', 'watch']);
const slotOf = (code: string) => ITEMS.get(code)?.of.slot, girl = (g: Gender) => g !== 'male';
/** What somebody wears who has chosen nothing for the upper or the lower half. */
const BASIC = { female: { top: 'ao_thun_tim-1', bottom: 'chan_vay_xoe-3' }, male: { top: 'ao_thun-5', bottom: 'quan_short-2' } };
const SIZES = { female: { 'body.height_cm': 160, 'body.weight_kg': 51 }, male: { 'body.height_cm': 171, 'body.weight_kg': 64 } };
export const kindOf = (g: Gender): 'female' | 'male' => (girl(g) ? 'female' : 'male');

/** Everybody has something on: either one whole outfit or a top and a bottom. */
function complete(items: string[], gender: Gender): string[] {
  const has = new Set(items.map(slotOf)), basic = BASIC[kindOf(gender)]; if (has.has('dress')) return items.filter(c => slotOf(c) !== 'top' && slotOf(c) !== 'bottom'); return [...items, ...(has.has('top') ? [] : [basic.top]), ...(has.has('bottom') ? [] : [basic.bottom])];
}
/** Puts something on; what was in its place comes off. */
export function putOn(d: Draft, code: string): Draft {
  const slot = slotOf(code); if (!slot) return d; const off = new Set<Slot | undefined>([slot]); if (slot === 'dress') { off.add('top'); off.add('bottom'); } if (slot === 'top' || slot === 'bottom') off.add('dress'); return { ...d, items: complete([...d.items.filter(c => !off.has(slotOf(c))), code], d.gender) };
}
export function takeOff(d: Draft, slot: Slot): Draft { return OPTIONAL.has(slot) ? { ...d, items: d.items.filter(c => slotOf(c) !== slot) } : d; }
export const wornIn = (d: Draft, slot: Slot) => d.items.find(c => slotOf(c) === slot) ?? null;
export const change = (d: Draft, more: Appearance): Draft => ({ ...d, appearance: { ...d.appearance, ...more } });

/** A good-looking person to begin with. */
export function begin(gender: Gender): Draft {
  const usual = Object.fromEntries(PARAMETERS.map(p => [p.key, p.usual])), her = girl(gender);
  return { gender, appearance: { ...usual, ...SIZES[kindOf(gender)], 'hair.style': her ? 22 : 4, 'hair.dye': her ? 2 : 1, 'face.eye_style': her ? 0 : 7, 'face.lash_style': her ? 1 : 0, 'face.brow_style': her ? 0 : 3 }, items: her ? ['dam_hoa-1', 'giay_bup_be-1'] : ['nong_dan-2', 'giay_the_thao-1'] };
}
/** A look that was kept, as far as its things are owned. */
export const kept = (look: CharacterLook, owned: ReadonlySet<string>): Draft => ({ ...look, items: complete(look.items.filter(c => owned.has(c) && ITEMS.has(c)), look.gender) });
/** Another kind of body: hair and clothes that go with it, the rest of the face stays. */
export function turnInto(d: Draft, gender: Gender): Draft {
  if (kindOf(d.gender) === kindOf(gender)) return { ...d, gender }; const n = begin(gender), keep = Object.fromEntries(['skin.tone', 'skin.blush', 'skin.freckles', 'eyes.iris', 'hair.dye', 'hair.tips', 'hair.ribbon'].map(k => [k, numberIn(d.appearance, k)])); return { ...n, appearance: { ...n.appearance, ...keep } };
}

type Dice = () => number;
const one = <T>(list: readonly T[], dice: Dice): T => list[Math.min(list.length - 1, Math.floor(dice() * list.length))], index = (list: readonly unknown[], dice: Dice) => Math.min(list.length - 1, Math.floor(dice() * list.length));
/** Somebody new. owned: what may be worn. */
export function surprise(gender: Gender, owned: ReadonlySet<string>, dice: Dice = Math.random): Draft {
  const her = girl(gender), of = her ? 'boy' : 'girl', size = SIZES[kindOf(gender)], soft = (n: number) => +((dice() + dice() - 1) * n).toFixed(2), closet = (slot: Slot) => GARMENTS.filter(g => g.slot === slot && g.of !== of).flatMap(g => { const codes = g.hues.map((_, i) => itemCode(g, i)).filter(c => owned.has(c)); return codes.length ? [codes] : []; }), wear = (slot: Slot, chance = 1) => { const all = closet(slot); return all.length && dice() < chance ? [one(one(all, dice), dice)] : []; };
  const hair = HAIR.map((h, i) => ({ i, of: h.of })).filter(h => h.of !== of), natural = dice() < 0.7, whole = dice() < 0.45;
  const appearance: Appearance = { ...begin(gender).appearance, 'face.shape': index(FACE_SHAPES, dice), 'face.eye_style': index(EYE_STYLES, dice), 'eyes.iris': index(EYES, dice), 'face.lash_style': her ? index(LASH_STYLES, dice) : 0, 'face.brow_style': index(BROW_STYLES, dice), 'face.mouth_style': index(MOUTH_STYLES, dice), 'hair.style': one(hair, dice).i, 'hair.dye': natural ? index(DYES.slice(0, 7), dice) : index(DYES, dice), 'hair.tips': dice() < 0.12 ? 1 + index(DYES, dice) : 0, 'hair.ribbon': index(RIBBONS, dice), 'skin.tone': +(0.1 + dice() * 0.5).toFixed(2), 'skin.freckles': dice() < 0.15 ? 0.7 : 0, 'face.eye_size': soft(0.5), 'face.eye_tilt': soft(0.5), 'body.height_cm': Math.round(size['body.height_cm'] - 8 + dice() * 16), 'body.weight_kg': Math.round(size['body.weight_kg'] - 6 + dice() * 18) };
  return { gender, appearance, items: complete([...(whole ? wear('dress') : [...wear('top'), ...wear('bottom')]), ...wear('footwear'), ...wear('hat', 0.4), ...wear('glasses', 0.16), ...wear('backpack', 0.25), ...wear('accessory', 0.14), ...wear('jewelry', her ? 0.2 : 0)], gender) };
}
export const sameLook = (a: Draft, b: Draft) => a.gender === b.gender && [...a.items].sort().join() === [...b.items].sort().join() && PARAMETERS.every(p => numberIn(a.appearance, p.key) === numberIn(b.appearance, p.key));
/** Only what the server knows, within its limits. */
export const tidy = (a: Appearance): Appearance => Object.fromEntries(PARAMETERS.map(p => [p.key, +(Math.round(numberIn(a, p.key) / p.step) * p.step).toFixed(4)]));

/** The way back and forth through the choices. tag: a slider that moves on belongs to the same step. */
export interface History { past: readonly Draft[]; now: Draft; future: readonly Draft[]; tag: string; at: number }
export const start = (now: Draft): History => ({ past: [], now, future: [], tag: '', at: 0 });
const MOST = 60, PAUSE = 900;
export function choose(h: History, next: Draft, tag = '', at = 0): History { if (sameLook(h.now, next)) return h; const goesOn = tag !== '' && tag === h.tag && at - h.at < PAUSE; return { past: goesOn ? h.past : [...h.past, h.now].slice(-MOST), now: next, future: [], tag, at }; }
export const undo = (h: History): History => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future], tag: '', at: 0 } : h);
export const redo = (h: History): History => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), tag: '', at: 0 } : h);
