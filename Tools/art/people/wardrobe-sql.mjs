// Prints the rows of clothing_items for the outfits of catalog.mjs. Usage: node Tools/art/people/wardrobe-sql.mjs
import { readFileSync } from 'node:fs';
import { PEOPLE } from './catalog.mjs';
const PRICE = { casual: 30000, sport: 28000, office: 52000, elegant: 48000, suit: 160000, nurse: 60000, doctor: 90000, cook: 55000, guard: 70000, worker: 65000, farmer: 45000 }, FREE = ['casual', 'sport', 'office', 'elegant'];
// The colours are those of the game itself.
const tones = [...readFileSync(new URL('../../../WebClient/src/people/look.ts', import.meta.url), 'utf8').matchAll(/\['(\w+)', '([^']+)', '#\w{6}'\]/g)].map(m => [m[1], m[2].toLowerCase()]);
console.log(Object.values(PEOPLE).flatMap(({ id, wear: w }) => [['', w.name], ...(w.dye ? tones.map(([key, name]) => [`_${key}`, `${w.name} (${name})`]) : [])].map(([end, name]) => `('fit_${id}${end}','dress','${name}',${PRICE[w.kind]},${FREE.includes(w.kind)},'final')`)).join(',\n'));
