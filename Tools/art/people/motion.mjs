// Takes the skeleton and the animations out of the first character pack, so that the people of the game no longer need the rest of it.
// The first pack was taken out of the project after commit e9bc70a; bring it back with: git checkout e9bc70a -- WebClient/public/assets/characters
// Usage: node Tools/art/people/motion.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const assets = new URL('../../../WebClient/public/assets/', import.meta.url), info = JSON.parse(readFileSync(new URL('characters/pack.json', assets))), bin = readFileSync(new URL('characters/pack.bin', assets)), out = new URL('people/', assets); mkdirSync(out, { recursive: true });
const floats = ([at, n]) => new Float32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * 4)), base = ['female', 'male'].map(g => floats(info.genders[g].base));
const rest = Object.fromEntries(info.bones.map(b => [b.name, [0, 1, 2].map(k => +(base.reduce((s, p) => s + b.head.reduce((t, v) => t + p[v * 3 + k], 0) / b.head.length, 0) / 2).toFixed(5))]));
writeFileSync(new URL('./rest.json', import.meta.url), JSON.stringify({ bones: info.bones.map(({ name, parent }) => ({ name, parent })), rest }));
const parts = []; let size = 0; const put = ([at, n, type], width) => { const start = size, bytes = bin.subarray(at, at + n * width), pad = (4 - bytes.length % 4) % 4; parts.push(bytes, Buffer.alloc(pad)); size += bytes.length + pad; return [start, n, type === 'Int16Array' ? 'i16' : 'f32']; };
writeFileSync(new URL('motion.json', out), JSON.stringify({ clips: info.clips.map(c => ({ ...c, rotations: put(c.rotations, 2), hips: put(c.hips, 4) })) })); writeFileSync(new URL('motion.bin', out), Buffer.concat(parts)); console.log(info.clips.length, 'animations', size);
