// Things people wear here that no source pack has: the panels of an áo dài, a conical leaf hat, a motorbike helmet.
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Two panels that hang from the waist to the shin. outline(angle, y): how far the body reaches there; angles in radians, 0 = front. */
export function panels(outline, top, bottom, centre, hip) {
  const positions = [], uvs = [], triangles = [], across = 12, down = 18;
  for (const back of [0, 1]) {
    const first = positions.length / 3; let hung = [];
    for (let i = 0; i <= down; i++) {
      const t = i / down, y = mix(top, bottom, t ** 0.9), row = [];
      for (let j = 0; j <= across; j++) {
        const u = j / across * 2 - 1, angle = u * 1.42 + back * Math.PI, wide = Math.max((hung[j] ?? 0) - 0.02, outline(angle, y) + 0.03 + 0.26 * step(0.05, 0.22, t)); row.push(wide);
        // The cloth hangs from the widest point; a few soft folds run down towards the hem.
        const r = wide + 0.62 * step(0.1, 1, t) + Math.sin(u * 9 + back * 2) * 0.09 * step(0.15, 1, t), x = Math.sin(angle) * r, z = centre + Math.cos(angle) * r * mix(1, 0.9, t);
        positions.push(x, y - 0.12 * (1 - u * u) * t, z); uvs.push(0.5 + u * 0.24 + (back ? 0.25 : -0.25), 1 - t * 0.98);
      }
      hung = row;
    }
    for (let i = 0; i < down; i++) for (let j = 0; j < across; j++) { const a = first + i * (across + 1) + j, b = a + 1, c = a + across + 1, d = c + 1; triangles.push([a, c, b], [b, c, d]); }
  }
  return { positions, uvs, triangles, /** Share of the legs in the movement of a point. */ sway: y => 0.97 * step(hip + 0.55, hip - 1.25, y) };
}
const turned = (rows, around, at, uv) => { const positions = [], uvs = [], triangles = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= around; j++) { positions.push(...at(i / rows, j / around * Math.PI * 2)); uvs.push(...uv(i / rows, j / around)); } for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) { const a = i * (around + 1) + j, b = a + 1, c = a + around + 1, d = c + 1; triangles.push([a, c, b], [b, c, d]); } return { positions, uvs, triangles }; };
/** head: { crown, middle: [x, y, z] } */
export const HATS = {
  conical: ({ crown, middle }) => turned(7, 40, (t, a) => { const r = 2.05 * t, y = crown + 0.62 - 1.22 * t - 0.05 * Math.sin(t * Math.PI); return [Math.sin(a) * r, y + Math.cos(a) * r * 0.07, middle[2] + 0.05 + Math.cos(a) * r]; }, (t, a) => [a, 1 - t]),
  helmet: ({ crown, middle }) => {
    const c = [0, crown - 0.8, middle[2]], shell = turned(12, 40, (t, a) => { const front = Math.cos(a), low = mix(1.56, 2.02, 0.5 - front / 2) + 0.12 * Math.abs(Math.sin(a)), f = t * low, s = Math.sin(f) ** 0.92; return [Math.sin(a) * s * 1.14, c[1] + Math.cos(f) * 1.1, c[2] + Math.cos(a) * s * 1.33]; }, (t, a) => [a, 1 - t * 0.8]);
    // The peak over the forehead.
    const first = shell.positions.length / 3, n = 14; for (let i = 0; i <= 2; i++) for (let j = 0; j <= n; j++) { const a = (j / n * 2 - 1) * 0.95, out = i / 2 * 0.42 * Math.cos(a * 1.2), y = c[1] + Math.cos(1.56) * 1.1 + 0.1 - i * 0.05; shell.positions.push(Math.sin(a) * (1.1 + out * 0.4), y, c[2] + Math.cos(a) * (1.31 + out)); shell.uvs.push(j / n, 0.12 - i * 0.05); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) { const a = first + i * (n + 1) + j, b = a + 1, d = a + n + 1, e = d + 1; shell.triangles.push([a, d, b], [b, d, e]); }
    return shell;
  }
};
/** Palm leaves sewn over sixteen bamboo rings, seen from the apex (top row) to the rim. */
export function leafSheet(size = 512) {
  const out = Buffer.alloc(size * size * 3); let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, leaf = Array.from({ length: 56 }, () => 0.86 + rnd() * 0.2);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * 56, k = Math.floor(u), f = u - k, ring = y / size * 16 % 1, edge = Math.min(f, 1 - f), v = leaf[k] * (0.9 + 0.1 * step(0, 0.12, edge)) * (1 - 0.16 * Math.exp(-(((ring - 0.5) * 9) ** 2))) * (0.97 + rnd() * 0.05) * (y < size * 0.03 ? 0.6 : 1); [226, 205, 158].forEach((c, i) => { out[(y * size + x) * 3 + i] = Math.min(255, c * v); }); }
  return out;
}
/** Soft creases of worn cloth, as a height field that repeats. */
export function creases(size, seed = 3) {
  const rnd = (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), waves = Array.from({ length: 9 }, () => { const fx = Math.round((rnd() - 0.5) * 5), fy = Math.round((rnd() - 0.5) * 5) || 1; return { fx, fy, p: rnd() * 6.283, a: 1 / (1 + Math.hypot(fx, fy)) }; }), h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let v = 0; const u = x / size * 6.283, w = y / size * 6.283, bend = Math.sin(u + w * 2) * 0.7; for (const q of waves) v += q.a * (0.5 + 0.5 * Math.sin(u * q.fx + w * q.fy + q.p + bend)) ** 3; h[y * size + x] = v; }
  return h;
}
