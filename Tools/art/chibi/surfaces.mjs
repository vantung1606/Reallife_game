// Paints the surfaces of the storybook town (paving, grass, bricks, tiles, planks …) and packs them into two strips the
// client turns into texture arrays: colour, and slope (red, green) + roughness (blue).
// Everything is computed here; no photograph is involved. Layer order must match SURFACE in WebClient/src/world/material.ts.
//   node Tools/art/chibi/surfaces.mjs [preview.jpg]
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('../../../', import.meta.url)), sharp = createRequire(path.join(root, 'WebClient/package.json'))('sharp');
const out = path.join(root, 'WebClient/public/assets/world'), SIZE = 512, FINE = 2;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], times = (c, k) => [c[0] * k, c[1] * k, c[2] * k], grey = v => [v, v, v];
const wrap = (i, n) => ((i % n) + n) % n, dice = (i, j, k) => { let h = Math.imul(i + 11, 374761393) ^ Math.imul(j + 7, 668265263) ^ Math.imul(k + 3, 2147483647 - 1640531); h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
/** Smooth noise that repeats after one tile; n and m are its cells across and up. */
const noise = (u, v, n, m, seed) => { const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p, q) => dice(wrap(p, n), wrap(q, m), seed); return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
const cloudy = (u, v, n, seed) => noise(u, v, n, n, seed) * 0.55 + noise(u, v, n * 2, n * 2, seed + 1) * 0.3 + noise(u, v, n * 4, n * 4, seed + 2) * 0.15;
/** Which stone of an irregular paving lies here and how far its edge is. */
function stones(u, v, n, seed, loose) {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), at = (p, q) => [p + 0.5 + (dice(wrap(p, n), wrap(q, n), seed) - 0.5) * loose, q + 0.5 + (dice(wrap(p, n), wrap(q, n), seed + 9) - 0.5) * loose]; let near = 9, mine = null, who = [0, 0];
  for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) { const c = at(p, q), d = (c[0] - x) ** 2 + (c[1] - y) ** 2; if (d < near) { near = d; mine = c; who = [p, q]; } }
  // Smallest distances to the borders are blended, which rounds the corners of the stones.
  let sum = 0; for (let p = who[0] - 2; p <= who[0] + 2; p++) for (let q = who[1] - 2; q <= who[1] + 2; q++) { if (p === who[0] && q === who[1]) continue; const c = at(p, q), dx = c[0] - mine[0], dy = c[1] - mine[1], l = Math.hypot(dx, dy), e = l / 2 - ((x - mine[0]) * dx + (y - mine[1]) * dy) / l; sum += Math.exp(-e * 16); }
  return { edge: -Math.log(sum) / 16, id: dice(wrap(who[0], n), wrap(who[1], n), seed + 31), tone: dice(wrap(who[0], n), wrap(who[1], n), seed + 47) };
}
/** Distance inside a rounded rectangle of half sizes a, b (positive inside). */
const slab = (x, y, a, b, r) => { const dx = Math.abs(x) - a + r, dy = Math.abs(y) - b + r; return r - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0); };
/** Rows of rounded blocks laid like bricks. */
function courses(u, v, across, rows, gap, r, ratio, seed, shift = 0.5) {
  const y = v * rows, j = Math.floor(y), x = u * across + (j % 2 ? shift : 0), i = Math.floor(x), k = wrap(i, across);
  return { edge: slab((x - i - 0.5) * ratio, y - j - 0.5, ratio / 2 - gap, 0.5 - gap, r), id: dice(k, j, seed), tone: dice(k, j, seed + 5), x: x - i, y: y - j };
}

// Each painter returns [colour (as seen on screen), height, roughness]. Neutral ones are light, so buildings can have any colour.
const PAINTERS = {
  asphalt(u, v) { const c = cloudy(u, v, 5, 1), s = stones(u, v, 34, 2, 0.95), chip = s.id > 0.86 ? step(0.12, 0.3, s.edge) : 0; return [times(mix(hex(0x978b84), hex(0xa79b91), step(0.2, 0.8, c)), 1 + chip * (s.tone - 0.4) * 0.22), 0.1 * c + chip * 0.12, 0.93]; },
  sidewalk(u, v) {
    const s = stones(u, v, 7, 20, 0.62), wave = (noise(u, v, 24, 24, 5) - 0.5) * 0.03, top = step(0.035, 0.13, s.edge + wave), dome = step(0.0, 0.4, s.edge), stone = mix(mix(hex(0xe9d6b8), hex(0xf3e6cd), s.id), hex(0xdfc3a6), s.tone > 0.72 ? 0.65 : 0);
    return [times(mix(hex(0xc4ad90), stone, top), 0.93 + 0.09 * dome + 0.05 * (cloudy(u, v, 9, 7) - 0.5)), top * (0.65 + 0.35 * dome), 0.88];
  },
  plaza(u, v) { const s = courses(u, v, 4, 6, 0.035, 0.13, 1.5, 40), top = step(0.0, 0.05, s.edge + (noise(u, v, 30, 30, 3) - 0.5) * 0.012), dome = step(0, 0.25, s.edge); return [times(mix(hex(0xcdb799), mix(hex(0xefdfc4), hex(0xf6ecd8), s.id), top), 0.95 + 0.06 * dome + 0.05 * (cloudy(u, v, 8, 9) - 0.5) - (s.tone > 0.8 ? 0.035 : 0)), top * (0.75 + 0.25 * dome), 0.86]; },
  grass(u, v) {
    // Dabs of a broad brush: overlapping short strokes, each a little lighter towards its tip.
    let c = mix(hex(0x92ab5e), hex(0xacc074), 0.5 + 0.35 * (cloudy(u, v, 4, 60) - 0.5)), h = 0;
    for (const [n, m, seed] of [[22, 9, 61], [26, 11, 64], [30, 13, 67]]) { const y = v * m, x = u * n, i = Math.floor(x), up = dice(wrap(i, n), 0, seed + 2), j = Math.floor(y + up), k = wrap(i, n), l = wrap(j, m), r = dice(k, l, seed); if (r < 0.42) continue; const lean = (dice(k, l, seed + 1) - 0.5) * 0.7, t = y + up - j, w = 0.42 * (1 - t) ** 0.7 * step(0, 0.12, t), d = Math.abs(x - i - 0.5 - lean * t * 0.6), on = step(w, w * 0.45, d); if (w > 0.01) { c = mix(c, mix(hex(0x839f52), hex(0xc6d68c), step(0.1, 0.95, t * 0.7 + r * 0.4)), on * 0.42); h = Math.max(h, on * (0.3 + 0.7 * t)); } }
    return [c, h * 0.7, 0.97];
  },
  brick(u, v) { const s = courses(u, v, 4, 8, 0.055, 0.2, 2, 80), top = step(0, 0.07, s.edge + (noise(u, v, 40, 40, 8) - 0.5) * 0.03), dome = step(0, 0.3, s.edge), t = 0.86 + 0.13 * s.id - (s.tone > 0.82 ? 0.05 : 0); return [mix([0.97, 0.93, 0.87], [t, t * 0.985, t * 0.97], top).map(k => k * (0.95 + 0.07 * dome)), top * (0.7 + 0.3 * dome), 0.88]; },
  plaster(u, v) { const c = cloudy(u, v, 4, 100), s = noise(u + 0.02 * Math.sin(v * 6.283 * 3), v, 7, 46, 102); return [grey(0.89 + 0.07 * (c - 0.5) + 0.035 * (s - 0.5)), 0.35 * c + 0.22 * s, 0.93]; },
  concrete(u, v) { const c = cloudy(u, v, 5, 110), p = stones(u, v, 26, 112, 0.95), pit = p.id > 0.9 ? step(0.16, 0.3, p.edge) : 0; return [grey(0.87 + 0.08 * (c - 0.5) - 0.06 * pit), 0.3 * c - 0.2 * pit, 0.92]; },
  roofTile(u, v) {
    // Scales: every tile hangs over the two below it and ends in a half circle.
    const n = 8, rows = 8; let best = null;
    for (let k = 1; k >= -1 && !best; k--) { const y = v * rows, j = Math.floor(y) + k, x = u * n + (wrap(j, 2) ? 0.5 : 0), i = Math.floor(x), dx = x - i - 0.5, dy = y - j, r = 0.5; if (dy < 0 ? Math.hypot(dx, dy) < r : dy < 1.0) if (k <= 0 || dy < 0) best = { dx, dy, i: wrap(i, n), j: wrap(j, rows), rim: dy < 0 ? r - Math.hypot(dx, dy) : r - Math.abs(dx) }; }
    const { dx, dy, i, j, rim } = best ?? { dx: 0, dy: 1, i: 0, j: 0, rim: 0.3 }, tone = 0.88 + 0.08 * dice(i, j, 120), lip = dy < 0 ? step(0.0, 0.09, rim) : step(0, 0.05, rim), under = step(0.98, 0.42, dy);
    return [times(grey(tone), (0.72 + 0.28 * under) * (0.78 + 0.22 * lip) * (1 + 0.05 * Math.cos(dx * 5))), (0.95 - 0.5 * clamp(dy + 0.5, 0, 1.5) / 1.5) * (0.55 + 0.45 * lip) + 0.14 * Math.cos(dx * 3), 0.84];
  },
  tile(u, v) { const s = courses(u, v, 4, 4, 0.022, 0.07, 1, 130, 0), top = step(0, 0.03, s.edge); return [times(mix(grey(0.78), grey(0.9 + 0.05 * s.id), top), 1 + 0.03 * (cloudy(u, v, 6, 131) - 0.5)), top, 0.62]; },
  wood(u, v) {
    const n = 8, y = v * n, j = Math.floor(y), f = y - j, off = dice(wrap(j, n), 1, 140), x = u + off, joint = Math.abs(((x * 1) % 1) - 0.5) * 2, ring = noise(x % 1, v, 3, 64, 141) * 0.6 + noise(x % 1, v, 6, 128, 142) * 0.4, line = step(0.5, 0.72, ring), edge = Math.min(f, 1 - f), top = step(0.02, 0.09, edge) * step(0.0, 0.012, 1 - joint);
    return [times(mix(hex(0xb98a5e), hex(0xcfa277), dice(wrap(j, n), 2, 143)), (0.72 + 0.28 * top) * (1 - 0.13 * line)), top * (0.85 - 0.12 * line), 0.8];
  },
  bark(u, v) { const s = noise(u + 0.03 * Math.sin(v * 12.566), v, 12, 3, 150) * 0.65 + noise(u, v, 26, 6, 151) * 0.35, k = step(0.3, 0.7, s); return [mix(hex(0x8a6446), hex(0xb48a63), k), k * 0.9, 0.95]; },
  ground(u, v) { const c = cloudy(u, v, 5, 160), s = stones(u, v, 20, 162, 0.95), pebble = s.id > 0.9 ? step(0.14, 0.3, s.edge) : 0; return [mix(mix(hex(0xd8b78a), hex(0xe8cfa6), step(0.25, 0.75, c)), mix(hex(0xc3a27a), hex(0xf4e6cc), s.tone), pebble), 0.25 * c + pebble * 0.5, 0.95]; },
  marble(u, v) { const c = cloudy(u, v, 3, 170), vein = Math.abs(noise(u, v, 4, 4, 173) + 0.5 * noise(u, v, 9, 9, 174) - 0.75); return [times([0.95, 0.94, 0.925], 0.96 + 0.05 * c - 0.05 * step(0.05, 0.0, vein)), 0.08 * c, 0.6]; },
  painted(u, v) { const c = cloudy(u, v, 4, 180), s = noise(u, v, 9, 60, 183); return [grey(0.915 + 0.045 * (c - 0.5) + 0.02 * (s - 0.5)), 0.2 * c + 0.12 * s, 0.9]; }
};
/** How strongly the height of each layer shows in the light. */
const RELIEF = { asphalt: 2.2, sidewalk: 5.5, plaza: 4.2, grass: 2.6, brick: 4.6, plaster: 2.2, concrete: 2, roofTile: 7, tile: 2, wood: 3, bark: 6, ground: 3, marble: 0.6, painted: 1.6 };

const shade = [], packed = [];
for (const [name, paint] of Object.entries(PAINTERS)) {
  const N = SIZE * FINE, color = Buffer.alloc(SIZE * SIZE * 3), slope = Buffer.alloc(SIZE * SIZE * 3), high = new Float32Array(SIZE * SIZE), rough = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, h = 0, q = 0; for (let k = 0; k < FINE * FINE; k++) { const [c, up, dull] = paint((x * FINE + k % FINE + 0.5) / N, (y * FINE + (k / FINE | 0) + 0.5) / N); r += c[0]; g += c[1]; b += c[2]; h += up; q += dull; }
    const i = y * SIZE + x, n = FINE * FINE; color.set([r, g, b].map(v => Math.round(clamp(v / n) * 255)), i * 3); high[i] = h / n; rough[i] = q / n;
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const at = (p, q) => high[wrap(q, SIZE) * SIZE + wrap(p, SIZE)], i = y * SIZE + x, dx = (at(x - 1, y) - at(x + 1, y)) * RELIEF[name], dy = (at(x, y - 1) - at(x, y + 1)) * RELIEF[name], l = Math.hypot(dx, dy, 1);
    slope.set([Math.round((dx / l * 0.5 + 0.5) * 255), Math.round((dy / l * 0.5 + 0.5) * 255), Math.round(rough[i] * 255)], i * 3);
  }
  shade.push(color); packed.push(slope); const mean = [0, 1, 2].map(k => { let s = 0; for (let i = k; i < color.length; i += 3) s += color[i]; return Math.round(s * 3 / color.length).toString(16).padStart(2, '0'); }); console.log(name.padEnd(9), `#${mean.join('')}`);
}
const raws = { raw: { width: SIZE, height: SIZE * shade.length, channels: 3 } };
await Promise.all([sharp(Buffer.concat(shade), raws).webp({ quality: 86 }).toFile(path.join(out, 'surface_color.webp')), sharp(Buffer.concat(packed), raws).webp({ quality: 88 }).toFile(path.join(out, 'surface_normal.webp'))]);
for (const f of ['surface_color.webp', 'surface_normal.webp']) console.log(f, (statSync(path.join(out, f)).size / 1e6).toFixed(2), 'MB');
if (process.argv[2]) { const W = 5, cell = 300; await sharp({ create: { width: W * cell, height: Math.ceil(shade.length / W) * cell, channels: 3, background: '#fff' } }).composite(await Promise.all(shade.map(async (c, k) => ({ input: await sharp(c, { raw: { width: SIZE, height: SIZE, channels: 3 } }).flip().resize(cell - 8, cell - 8).png().toBuffer(), left: (k % W) * cell, top: Math.floor(k / W) * cell })))).jpeg({ quality: 88 }).toFile(process.argv[2]); }
