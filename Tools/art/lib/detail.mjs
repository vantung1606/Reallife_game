// Surface detail for close-up characters: skin relief taken from the skin paintings, a map of how each part of the
// body reflects light, and two tiling normal maps (pores and woven cloth). Everything here is generated, not sourced.

const wrap = (v, n) => ((v % n) + n) % n;
/** Three box passes: close to a Gaussian, and fast for large radii. */
export function blur(src, w, h, radius, tile = false) {
  let a = Float32Array.from(src), b = new Float32Array(a.length); const r = Math.max(1, Math.round(radius)), at = (v, n) => (tile ? wrap(v, n) : Math.min(n - 1, Math.max(0, v)));
  const pass = (count, length, step, stride) => { for (let j = 0; j < count; j++) { let sum = 0; const o = j * stride; for (let k = -r; k <= r; k++) sum += a[o + at(k, length) * step]; for (let i = 0; i < length; i++) { b[o + i * step] = sum / (2 * r + 1); sum += a[o + at(i + r + 1, length) * step] - a[o + at(i - r, length) * step]; } } [a, b] = [b, a]; };
  for (let k = 0; k < 3; k++) { pass(h, w, 1, w); pass(w, h, w, 1); }
  return a;
}
/** Height field to a tangent-space normal map, in RGB bytes. Texture rows run downwards, so the green axis is flipped. */
export function normals(height, w, h, strength, tile = false) {
  const out = Buffer.alloc(w * h * 3), at = (x, y) => height[(tile ? wrap(y, h) : Math.min(h - 1, Math.max(0, y))) * w + (tile ? wrap(x, w) : Math.min(w - 1, Math.max(0, x)))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 3; out[i] = (0.5 - dx * l * 0.5) * 255; out[i + 1] = (0.5 - dy * l * 0.5) * 255; out[i + 2] = (0.5 + l * 0.5) * 255; }
  return out;
}

/** How much open sky each vertex sees, from small discs standing in for the surface around it. Eye sockets, nostrils and ears get dark. */
export function openness(positions, mesh, reach) {
  const count = positions.length / 3, normal = new Float32Array(count * 3), area = new Float32Array(count), { source, index } = mesh;
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => source[index[t + k]] * 3), u = [0, 1, 2].map(k => positions[b + k] - positions[a + k]), v = [0, 1, 2].map(k => positions[c + k] - positions[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = Math.hypot(...n) / 6; for (const p of [a, b, c]) { area[p / 3] += size; for (let k = 0; k < 3; k++) normal[p + k] += n[k]; } }
  for (let v = 0; v < count; v++) { const l = Math.hypot(normal[v*3], normal[v*3+1], normal[v*3+2]) || 1; for (let k = 0; k < 3; k++) normal[v*3+k] /= l; }
  const grid = new Map(), cell = v => [0, 1, 2].map(k => Math.floor(positions[v*3+k] / reach)), used = [...new Set(source)]; for (const v of used) { const key = cell(v).join(); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(v); }
  const out = new Float32Array(count).fill(1);
  for (const v of used) {
    const [cx, cy, cz] = cell(v); let hidden = 0;
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) for (const o of grid.get(`${x},${y},${z}`) ?? []) {
      if (o === v) continue; const dx = positions[o*3] - positions[v*3], dy = positions[o*3+1] - positions[v*3+1], dz = positions[o*3+2] - positions[v*3+2], r2 = dx*dx + dy*dy + dz*dz; if (r2 > reach * reach || r2 < 1e-7) continue; const r = Math.sqrt(r2), up = (dx * normal[v*3] + dy * normal[v*3+1] + dz * normal[v*3+2]) / r; if (up < 0.05) continue;
      const facing = -(dx * normal[o*3] + dy * normal[o*3+1] + dz * normal[o*3+2]) / r; hidden += up * Math.max(0, facing) * area[o] / (Math.PI * r2 + area[o]) * (1 - r / reach) * 1.6;
    }
    out[v] = 1 / (1 + hidden * 1.9);
  }
  return out;
}

/** Wrinkles, lip lines and folds painted in the skin texture become relief: darker than the surroundings means deeper. */
export async function skinRelief(sharp, file, size, keep, open) {
  const { data } = await sharp(file).removeAlpha().greyscale().resize(size, size).raw().toBuffer({ resolveWithObject: true }), v = Float32Array.from(data, x => Math.log(8 + x));
  const fine = blur(v, size, size, 1), broad = blur(v, size, size, size / 150), wide = blur(v, size, size, size / 40), height = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) height[i] = Math.max(-0.22, Math.min(0.12, (fine[i] - broad[i]) + (broad[i] - wide[i]) * 0.25)) * keep[i];
  // The third channel carries openness; the shader rebuilds the missing part of the normal.
  const out = normals(height, size, size, 5.5); for (let i = 0; i < size * size; i++) out[i * 3 + 2] = Math.round(Math.min(1, open[i]) * 255); return out;
}

/** Paints per-vertex values into texture space, then lets colour bleed outwards so seams stay clean. */
export function rasterise(mesh, values, channels, size) {
  const sum = new Float32Array(size * size * channels), hit = new Uint8Array(size * size), { uv, index, source } = mesh;
  for (let t = 0; t < index.length; t += 3) {
    const p = [0, 1, 2].map(k => { const i = index[t + k]; return [uv[i * 2] * size, (1 - uv[i * 2 + 1]) * size, source[i]]; }), [a, b, c] = p, area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1); y <= Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1); x <= Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1); x++) {
      const px = x + 0.5, py = y + 0.5, u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area, v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area, w = 1 - u - v; if (Math.min(u, v, w) < -0.02) continue;
      const o = y * size + x; hit[o] = 1; for (let k = 0; k < channels; k++) sum[o * channels + k] = u * values[a[2] * channels + k] + v * values[b[2] * channels + k] + w * values[c[2] * channels + k];
    }
  }
  for (let grow = 0; grow < 8; grow++) { const was = hit.slice(); for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) { const o = y * size + x; if (was[o]) continue; let n = 0; const s = new Array(channels).fill(0); for (const d of [-1, 1, -size, size]) if (was[o + d]) { n++; for (let k = 0; k < channels; k++) s[k] += sum[(o + d) * channels + k]; } if (n) { hit[o] = 1; for (let k = 0; k < channels; k++) sum[o * channels + k] = s[k] / n; } } }
  return sum;
}

let seed = 1; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
/** Pores sit where skin's fine furrows meet: a cell pattern whose borders are furrows and whose corners are pits. */
export function poreTile(size, cells) {
  seed = 77; const p = Array.from({ length: cells * cells }, (_, i) => [(i % cells + 0.15 + random() * 0.7) / cells * size, (Math.floor(i / cells) + 0.15 + random() * 0.7) / cells * size, random()]), height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cx = Math.floor(x / size * cells), cy = Math.floor(y / size * cells), near = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = p[wrap(cy + j, cells) * cells + wrap(cx + i, cells)], dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); near.push([Math.hypot(Math.min(dx, size - dx), Math.min(dy, size - dy)), q[2]]); }
    near.sort((a, b) => a[0] - b[0]); const unit = size / cells, border = Math.min(1, (near[1][0] - near[0][0]) / unit * 2.4), corner = Math.min(1, (near[2][0] - near[0][0]) / unit * 1.7); height[y * size + x] = Math.sqrt(border) * 0.55 + Math.sqrt(corner) * (0.45 + near[0][1] * 0.3);
  }
  return normals(blur(height, size, size, 1, true), size, size, 1.5, true);
}
/** A 2/1 twill: diagonal ribs of rounded threads, as in most trousers, shirts and suits. */
export function weaveTile(size, threads) {
  seed = 5; const h = new Float32Array(size * size), unit = size / threads, wobble = Array.from({ length: threads }, () => 0.85 + random() * 0.3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = Math.floor(x / unit), j = Math.floor(y / unit), warp = wrap(i + j, 3) < 2, u = x / unit % 1, v = y / unit % 1, round = s => Math.sqrt(Math.max(0, 1 - (s * 2 - 1) ** 2)); h[y * size + x] = (warp ? 0.55 + 0.45 * round(u) : 0.45 * round(v)) * (warp ? wobble[i] : wobble[j]) + (random() - 0.5) * 0.12; }
  return normals(blur(h, size, size, 1, true), size, size, 1.6, true);
}
