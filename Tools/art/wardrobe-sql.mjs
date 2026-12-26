// Prints the rows of clothing_items for the wardrobe, in the order of wardrobe.mjs. Usage: node Tools/art/wardrobe-sql.mjs
import { WARDROBE } from './wardrobe.mjs';
const PREFIX = { top: 'top', bottom: 'bottom', dress: 'dress', footwear: 'shoes', hat: 'hat' };
console.log(WARDROBE.flatMap(w => Object.entries(w.tints).map(([t, [name]]) => `('${PREFIX[w.slot]}_${w.code}_${t}','${w.slot}','${`${w.name} ${name}`.trim()}',${w.price},true,'final')`)).join(',\n'));
