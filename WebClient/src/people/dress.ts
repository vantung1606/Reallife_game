import { Color, type Vector3 } from 'three';
import type { Paint, Piece } from './assemble';
import { choiceIn, hairOf, RIBBONS, skinOf, type CharacterLook } from './look';
import { part, type Part } from './parts';
import type { Rig } from './rig';
import { HAIR, ITEMS } from './wardrobe';
import { kitItem, type KitSlot, type Worn } from '../football/kit';

/** Everything of a person, ready to be joined: what they are made of, and which parts of the skin nobody can see. */
export interface Dressed { pieces: Piece[]; hidden: Set<string>; /** The color of the shorts under a skirt, and of the vest. */ under: string; /** No vest is seen above the dress. */ bare: boolean; /** The color of a number on the shirt. */ print: string }
/** 'ffffff+d94f45+1': a color, a second one and the number of a pattern. */
export const paintOf = (text: string): Paint => { const [color, second, pattern] = text.split('+'); return { color: `#${color}`, second: second && `#${second}`, pattern: +(pattern ?? 0) }; };
/** What somebody wears, one thing for each place. A whole outfit leaves no room for a shirt or trousers. */
export function wornBy(look: CharacterLook): Map<KitSlot, Worn> {
  const worn = new Map<KitSlot, Worn>(); for (const code of look.items) { const i = ITEMS.get(code) ?? kitItem(code); if (i) worn.set(i.of.slot, i); } if (worn.has('dress')) { worn.delete('top'); worn.delete('bottom'); return worn; }
  // Nobody walks about in their underwear.
  if (!worn.has('top')) worn.set('top', ITEMS.get('ao_thun-1')!); if (!worn.has('bottom')) worn.set('bottom', ITEMS.get('quan_short-1')!); return worn;
}
const LOW = new WeakMap<Part, number>();
/** Height of the lower edge of something. */
function edge(p: Part): number { if (p.edge !== null) return p.edge; let y = LOW.get(p); if (y === undefined) { const s = p.levels[1]; y = 9; for (let i = 0; i < s.points; i++) if (Math.abs(s.position[i * 3]) < 0.2) y = Math.min(y, s.position[i * 3 + 1]); LOW.set(p, y); } return y; }
const below = (y: number) => (p: Vector3) => p.y < y;

/** Fetches what a look needs. near: with the finest shapes. */
export async function dress(look: CharacterLook, rig: Rig, near: boolean): Promise<Dressed> {
  const worn = wornBy(look), hair = choiceIn(look.appearance, 'hair.style', HAIR), { root, tip } = hairOf(look.appearance), things = [...worn.values()], [body, locks, ...parts] = await Promise.all([part('body', near), part(hair.code, near), ...things.map(i => part((i.of as { mesh?: string }).mesh ?? i.of.code, near))]), at = (slot: KitSlot) => { const i = things.findIndex(t => t.of.slot === slot); return i < 0 ? null : parts[i]; };
  const hat = at('hat')?.hat, top = at('top'), legs = at('bottom') ?? at('dress'), bib = worn.get('bottom')?.of.code === 'quan_yem', fits = new Map<Part, Piece['fit']>(), shoes = at('footwear');
  // One thing over the other: a shirt hides the belt, dungarees hide the end of the shirt, trousers hide the shaft of a boot.
  if (top && legs) { if (bib) fits.set(top, p => p.y > 0.675); else fits.set(legs, below(edge(top) + 0.03)); } if (shoes && legs && edge(legs) < 0.2) fits.set(shoes, below(edge(legs) + 0.022));
  // Under a long skirt no knee can come through the cloth.
  const long = legs && legs.hides.includes('thigh') && !legs.hides.includes('shin') && edge(legs) < 0.3;
  const pieces: Piece[] = [{ part: body, paints: [{ color: skinOf(look.appearance) }], fit: long ? p => p.y > 0.58 || p.y < edge(legs!) + 0.09 : undefined }, { part: locks, paints: [{ color: root, second: tip }, { color: choiceIn(look.appearance, 'hair.ribbon', RIBBONS) }, { color: '#f5d76a' }], fit: hat ? rig.underHat(hat) : undefined }, ...parts.map((p, i): Piece => ({ part: p, paints: things[i].hue.slice(1).map(paintOf), fit: fits.get(p) }))];
  const skirt = legs && !legs.hides.includes('thigh') ? things[parts.indexOf(legs)].hue[1].slice(0, 6) : '';
  const shirt = worn.get('top')?.hue; return { print: `#${(shirt?.[2] ?? 'fffaf0').slice(0, 6)}`, under: skirt ? `#${new Color(`#${skirt}`).multiplyScalar(0.62).getHexString()}` : '#f3efe8', bare: parts.some(p => p.bare), pieces, hidden: new Set(parts.flatMap(p => p.hides)) };
}
