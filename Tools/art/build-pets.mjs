// Builds WebClient/public/assets/world/pets.bin from src/pets: every breed in two levels of detail.
// Usage: node Tools/art/build-pets.mjs
import { writeFileSync } from 'node:fs';
import { root, source } from './mesh.mjs';
const server = await source(), { BREEDS, sculpture } = await server.ssrLoadModule('/src/pets/breeds.ts'), { skin } = await server.ssrLoadModule('/src/pets/sculpt.ts'), chunks = []; let at = 0;
const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, from = at; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; return from; }, byte = v => Math.round(Math.min(1, Math.max(0, v)) * 255), breeds = [];
/** Net width in metres for close by and for the rest of the street, by the size of the animal. */
const CELLS = { corgi: [0.0125, 0.026], shiba: [0.013, 0.028], golden: [0.0155, 0.034], poodle: [0.0115, 0.03], husky: [0.0155, 0.034], british: [0.0105, 0.023], tabby: [0.009, 0.02], persian: [0.0115, 0.026], parrot: [0.0055, 0.013], rabbit: [0.0078, 0.017] };
for (const code of BREEDS) {
  const s = sculpture(code), levels = CELLS[code].map(cell => {
    const m = skin(s, cell), n = m.position.length / 3; if (n > 65535) throw new Error(`${code} has too many vertices`); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.position.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    const size = hi.map((v, i) => v - lo[i]), position = new Uint16Array(n * 4), normal = new Int8Array(n * 4), color = new Uint8Array(n * 4), bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { position[i * 4 + k] = Math.round((m.position[i * 3 + k] - lo[k]) / size[k] * 65535); normal[i * 4 + k] = Math.round(m.normal[i * 3 + k] * 127); color[i * 4 + k] = byte(Math.sqrt(m.color[i * 3 + k])); } color[i * 4 + 3] = byte(m.shine[i]); let sum = 0; for (let k = 3; k >= 0; k--) { bone[i * 4 + k] = m.bone[i * 4 + k]; weight[i * 4 + k] = k ? byte(m.weight[i * 4 + k]) : 255 - sum; sum += k ? weight[i * 4 + k] : 0; } }
    return { lo, size, vertices: n, indices: m.index.length, position: put(position), normal: put(normal), color: put(color), bone: put(bone), weight: put(weight), index: put(Uint16Array.from(m.index)) };
  });
  console.log(code.padEnd(8), levels.map(l => `${l.vertices} points, ${l.indices / 3} triangles`).join('  ->  ')); breeds.push({ code, bones: s.bones, levels });
}
await server.close(); let head = Buffer.from(JSON.stringify({ breeds })); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]); const size = Buffer.alloc(4); size.writeUInt32LE(head.length); const file = Buffer.concat([size, head, ...chunks]); writeFileSync(root + 'public/assets/world/pets.bin', file); console.log(`pets.bin ${(file.length / 1024).toFixed(0)} KB`);
