// Makes the people of the game: node Tools/art/chibi/build.mjs [part of a name …]. Without names everything is made.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { alongArm, ARM, armSide, body, BONES, TALL } from './body.mjs';
import { Groom, heading, MIDDLE, Skull } from './hair.mjs';
import { KIND, Part, shade } from './part.mjs';
import { STYLES } from './styles.mjs';
import { CLOTHES } from './clothes.mjs';
import { THINGS } from './things.mjs';
import { SPORT } from './sport.mjs';
import { LUXE } from './luxe.mjs';
import { Tailor } from './tailor.mjs';

const out = fileURLToPath(new URL('../../../WebClient/public/assets/chibi', import.meta.url)), wanted = process.argv.slice(2), asked = name => !wanted.length || wanted.some(w => name.includes(w)); mkdirSync(out, { recursive: true });
const b = body(), distance = p => b.grid.at(p);
/** Parts of the skin that clothes may cover completely. */
export const REGIONS = ['head', 'neck', 'torso', 'arm', 'fore', 'hand', 'thigh', 'shin', 'ankle', 'foot'];
const regionOf = p => { const x = Math.abs(p[0]), y = p[1], arm = alongArm(p); if (y > 0.955) return 'head'; if (x > 0.095 && y > 0.55 && arm > 0 && armSide(p) < 0) return arm < ARM.elbow ? 'arm' : arm < ARM.wrist - 0.085 ? 'fore' : 'hand'; if (y > 0.905) return 'neck'; if (y > 0.51) return 'torso'; if (y > 0.335) return 'thigh'; return y > 0.17 ? 'shin' : y > 0.05 ? 'ankle' : 'foot'; };
if (asked('body')) {
  const n = b.position.length / 3, normal = new Float32Array(n * 3); for (let i = 0; i < n; i++) normal.set(b.grid.slope([0, 1, 2].map(c => b.position[i * 3 + c]), 0.003), i * 3);
  const m = { position: b.position, normal, index: b.index }, light = shade(m, distance); console.log(new Part('body').add(m, { kind: KIND.skin, w: b.weights, light, targets: [11000, 3400, 900], error: 0.003, region: { names: REGIONS, of: regionOf } }).write(out));
}
const hair = Object.entries(STYLES).filter(([code]) => asked(code)); if (hair.length) { const skull = new Skull(b.grid); hair.forEach(([code, s], i) => { const g = new Groom(skull, i + 3); s.make(g); console.log(g.part(code, { distance, sway: s.sway }).write(out)); }); }
const clothes = Object.entries({ ...CLOTHES, ...THINGS, ...SPORT, ...LUXE }).filter(([code]) => asked(code)); if (clothes.length) { const t = new Tailor(b, new Skull(b.grid)); for (const [code, c] of clothes) { const g = t.start(code); c.make(t, g); console.log(g.write(out, { hides: c.hides, ...(c.hat && { hat: c.hat }), ...(c.edge && { edge: c.edge }), ...(c.bare && { bare: true }) })); } }
const skull = new Skull(b.grid), around = 48, up = 24, radius = []; for (let e = 0; e <= up; e++) for (let a = 0; a < around; a++) radius.push(Math.round(skull.radius(heading(a / around * 360, e / up * 180 - 90)) * 1e4)); // the head without ears, in tenths of millimetres
writeFileSync(`${out}/rig.json`, JSON.stringify({ tall: TALL, skull: { middle: MIDDLE, around, up, radius }, bones: BONES.map(q => [q.name, q.parent, q.at.map(v => +v.toFixed(4))]) }));
