// Packs CC0 surface textures into two vertical strips the client turns into texture arrays:
// colour, and normal (red, green) + roughness (blue). Layer order must match SURFACES in WebClient/src/world/material.ts.
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('../../', import.meta.url)), sharp = createRequire(path.join(root, 'WebClient/package.json'))('sharp');
const src = path.join(root, '.runtime/sources/pbr'), out = path.join(root, 'WebClient/public/assets/world'), SIZE = 512;
// A number means the texture is brought to a light neutral average (so buildings can be painted in any colour) and keeps that share of its contrast.
const LAYERS = [['Asphalt025C'], ['PavingStones070'], ['PavingStones128'], ['Grass004'], ['Bricks076C', 0.8], ['Plaster001', 0.8], ['Concrete034', 0.8], ['RoofingTiles013A', 1], ['Tiles074', 0.8], ['WoodSiding008'], ['Bark012'], ['Ground037'], ['Marble006', 0.09], ['PaintedPlaster017', 0.8]];
mkdirSync(out, { recursive: true });
const raw = async (dir, kind) => { const f = readdirSync(path.join(src, dir)).find(x => x.endsWith(`_${kind}.jpg`)); if (!f) throw new Error(`${dir}: no ${kind} map`); return sharp(path.join(src, dir, f)).resize(SIZE, SIZE, { kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').raw().toBuffer(); };
const layers = await Promise.all(LAYERS.map(async ([dir, tint]) => {
  const [color, normal, rough] = await Promise.all(['Color', 'NormalGL', 'Roughness'].map(k => raw(dir, k)));
  const packed = Buffer.alloc(color.length), shade = Buffer.from(color);
  if (tint) { const mean = [0, 1, 2].map(k => { let s = 0; for (let i = k; i < color.length; i += 3) s += color[i]; return s / (color.length / 3); }); for (let i = 0; i < color.length; i++) shade[i] = Math.min(255, Math.round(214 + (color[i] / mean[i % 3] - 1) * 214 * tint)); }
  // The lawn photo is dark and very saturated; over whole blocks it needs a calmer green.
  if (dir === 'Grass004') for (let i = 0; i < color.length; i++) shade[i] = Math.min(255, Math.round(color[i] * 0.95 + [46, 44, 40][i % 3]));
  for (let i = 0; i < color.length; i += 3) { packed[i] = normal[i]; packed[i + 1] = normal[i + 1]; packed[i + 2] = rough[i]; }
  return { shade, packed };
}));
const raws = { raw: { width: SIZE, height: SIZE * LAYERS.length, channels: 3 } };
await Promise.all([sharp(Buffer.concat(layers.map(l => l.shade)), raws).webp({ quality: 84 }).toFile(path.join(out, 'surface_color.webp')), sharp(Buffer.concat(layers.map(l => l.packed)), raws).webp({ quality: 88 }).toFile(path.join(out, 'surface_normal.webp'))]);
for (const f of readdirSync(out)) console.log(f, (statSync(path.join(out, f)).size / 1e6).toFixed(2), 'MB');
