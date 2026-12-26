// Grows hair on the scalp: locks start at the roots, follow a comb, bend under their weight and stay outside the head.
// Lengths are in decimetres, like the body.
const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const curve = (points, x) => { for (let i = 1; i < points.length; i++) if (x <= points[i][0]) { const [a, va] = points[i - 1], [b, vb] = points[i]; return mix(va, vb, step(a, b, x)); } return points.at(-1)[1]; };
const random = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** How far under the crown the hair begins, by the angle from the face (0) to the neck (180). */
const LINE = { male: [[0, 0.36], [25, 0.38], [42, 0.4], [54, 0.66], [60, 1.14], [70, 1.18], [77, 0.98], [90, 0.98], [106, 1.05], [120, 1.35], [150, 1.6], [180, 1.64]], female: [[0, 0.35], [25, 0.37], [48, 0.5], [58, 0.86], [63, 1.08], [70, 1.08], [77, 0.98], [90, 0.98], [106, 1.05], [120, 1.35], [150, 1.6], [180, 1.64]] };

/** Prepares the head: surface points with normals, and which of them carry hair. */
export function scalp(positions, triangles, isHead, isEar, crown) {
  const normals = new Map(), used = new Set();
  for (const [a, b, c] of triangles) { if (!isHead(a) || !isHead(b) || !isHead(c)) continue; const at = v => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], n = V.cross(V.sub(at(b), at(a)), V.sub(at(c), at(a))); for (const v of [a, b, c]) { used.add(v); normals.set(v, V.add(normals.get(v) ?? [0, 0, 0], n)); } }
  const points = [...used].map(v => ({ v, p: [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], n: V.unit(normals.get(v)), ear: isEar(v) }));
  let front = -1e9, back = 1e9; for (const { p } of points) if (p[1] > crown - 1) { front = Math.max(front, p[2]); back = Math.min(back, p[2]); }
  const middle = [0, crown - 0.75, (front + back) / 2 - 0.05];
  const angle = p => Math.abs(Math.atan2(p[0], p[2] - middle[2])) * 180 / Math.PI, inside = (p, kind) => p[1] - (crown - curve(LINE[kind], angle(p)));
  // The inside of the skull, eyes and mouth face the wrong way.
  const skin = points.filter(({ p, n }) => V.dot(n, V.sub(p, middle)) > 0);
  const faces = triangles.filter(t => t.every(v => used.has(v))).map(t => t.map(v => points.find(q => q.v === v)));
  return { points: skin, faces, middle, crown, angle, inside, front, back };
}
/** Surface points sorted into small cubes, so the closest one is found quickly. */
const CELL = 0.3, key = (x, y, z) => (Math.floor(x / CELL) + 64) * 16384 + (Math.floor(y / CELL) + 64) * 128 + Math.floor(z / CELL) + 64;
const cells = new WeakMap(), sorted = list => { let m = cells.get(list); if (!m) { m = new Map(); for (const q of list) { const k = key(...q.p); if (!m.has(k)) m.set(k, []); m.get(k).push(q); } cells.set(list, m); } return m; };
const nearest = (list, p) => { const m = sorted(list), close = []; for (const dx of [-CELL, 0, CELL]) for (const dy of [-CELL, 0, CELL]) for (const dz of [-CELL, 0, CELL]) { const c = m.get(key(p[0] + dx, p[1] + dy, p[2] + dz)); if (c) close.push(...c); } return closest(close.length ? close : list, p); };
const closest = (list, p) => { let best = null, near = 1e9; for (const q of list) { const d = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2; if (d < near) { near = d; best = q; } } return best; };

/**
 * style: { kind, seed, locks, width, length(p, a), comb(p, a) → direction, lift(p, a) → distance from the head, stiff, weight, curl, loose }
 * where a = { angle from the face, up: height under the crown, edge: distance to the hairline, side }.
 */
export function grow(head, style) {
  const rnd = random(style.seed ?? 1), roots = [], area = [], hairy = head.faces.filter(t => t.every(q => !q.ear && head.inside(q.p, style.kind) > -0.04) && t.some(q => head.inside(q.p, style.kind) > 0)); let total = 0;
  for (const t of hairy) { const n = V.cross(V.sub(t[1].p, t[0].p), V.sub(t[2].p, t[0].p)); total += Math.hypot(...n); area.push(total); }
  const pick = () => { const x = rnd() * total; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < x) lo = m + 1; else hi = m; } let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const t = hairy[lo], p = V.add(V.add(t[0].p, V.sub(t[1].p, t[0].p), u), V.sub(t[2].p, t[0].p), v), n = V.unit(V.add(V.add(t[0].n, t[1].n), t[2].n)); return { p, n, v: t[0].v, base: t[0].p }; };
  const out = { refs: [], offsets: [], uv: [], lods: [[], [], []], scalp: [...new Set(hairy.flat().filter(q => head.inside(q.p, style.kind) > 0.02).map(q => q.v))] };
  const card = (level, root, wide, S) => {
    const about = p => ({ angle: head.angle(p), up: head.crown - p[1], edge: head.inside(p, style.kind), side: Math.sign(p[0]) || 1, r: rnd }), a = about(root.p), length = style.length(root.p, a) * mix(0.82, 1.12, rnd()); if (length < 0.015) return false;
    const high = style.lift(root.p, a) * mix(0.25, 1.15, rnd() ** 0.8), way0 = V.unit(style.comb(root.p, a)), flat = V.unit(V.add(way0, root.n, -V.dot(way0, root.n))), start = Math.min(0.9, (style.rise ?? 0.6) * mix(1, 0.25, step(0.3, 0.8, a.up)) + high);
    let dir = V.unit(V.add(V.add(flat, root.n, start), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], style.loose ?? 0.2)), p = V.add(root.p, root.n, -0.012); const line = [{ p, n: root.n, d: dir }], phase = rnd() * 6.3, turn = (style.curl?.turns ?? 0) * mix(0.8, 1.2, rnd());
    for (let s = 1; s <= S; s++) {
      const t = s / S, here = about(p), way = V.unit(V.add(style.comb(p, here), [0, -1, 0], (style.weight ?? 0.2) * t)); dir = V.unit(V.add(V.add([0, 0, 0], dir, style.stiff ?? 0.55), way, 1 - (style.stiff ?? 0.55))); p = V.add(p, dir, length / S);
      const q = nearest(head.points, p), h = V.dot(V.sub(p, q.p), q.n), want = Math.max(0.02, high * Math.min(1, t * 3)), off = h < want ? want - h : (want - h) * (style.hug ?? 0.35); if (Math.hypot(...V.sub(p, q.p)) < 0.9) p = V.add(p, q.n, off); line.push({ p, n: q.n, d: dir });
    }
    const first = out.refs.length / 3, column = Math.floor(rnd() * 8), /* Short hair is all tips. */ tip = mix(0.62, 0, step(0.08, 0.55, length)), mirror = rnd() < 0.5, twist = (rnd() - 0.5) * (style.twist ?? 0.8), cut = mix(0.86, 1, rnd());
    line.forEach((c, i) => {
      const t = i / S, d = V.unit(V.sub(line[Math.min(S, i + 1)].p, line[Math.max(0, i - 1)].p)), out0 = V.unit(V.add(c.n, d, -V.dot(c.n, d))), side = V.cross(d, out0), across = V.unit(V.add(side, out0, twist)); let at = c.p;
      if (turn) { const r = style.curl.radius * Math.min(1, t * 2.2), f = phase + t * turn * 6.283; at = V.add(V.add(at, side, Math.cos(f) * r), out0, (Math.sin(f) + 1) * r * 0.9); }
      const w = Math.min(wide, 0.03 + length * 0.4) * mix(0.8, 1, step(0, 0.25, t)) * mix(1, 0.62, step(0.55, 1, t)) / 2;
      for (const s of [-1, 1]) { const q = V.add(at, across, s * w); out.refs.push(root.v, root.v, root.v); out.offsets.push(...V.sub(q, root.base)); out.uv.push((column + ((s > 0) !== mirror ? 0.97 : 0.03)) / 8, 1 - mix(tip, 1, t) * cut); }
      if (i) { const k = first + i * 2; out.lods[level].push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    return true;
  };
  const S = style.segments ?? 5; for (const [level, share, wider, less] of [[0, 1, 1, 0], [1, 0.34, 1.75, 2], [2, 0.12, 2.9, 3]]) { const count = Math.round(style.locks * share); let made = 0; for (let tries = 0; made < count && tries < count * 4; tries++) if (card(level, pick(), style.width * wider * mix(0.75, 1.2, rnd()), Math.max(2, S - less))) made++; }
  return out;
}

/** Eight columns of fine strands, from the root at the top to thinning tips; grey, so it can be dyed. */
export function strandSheet(size = 1024, seed = 5) {
  const rnd = random(seed), W = size / 8, tone = new Float32Array(size * size), alpha = new Float32Array(size * size);
  for (let c = 0; c < 8; c++) {
    const dense = c < 6, n = dense ? 58 : 22;
    for (let i = 0; i < n; i++) {
      const x0 = W * (0.06 + 0.88 * (i + rnd()) / n), drift = (rnd() - 0.5) * W * (dense ? 0.16 : 0.42), wave = rnd() * W * 0.025, f = 1 + rnd() * 3, ph = rnd() * 6, end = mix(dense ? 0.74 : 0.45, 1.02, rnd() ** 0.55), wide = mix(0.8, 1.9, rnd()) * size / 1024, light = 0.3 + 0.7 * rnd() ** 1.2;
      for (let y = 0; y < size; y++) { const t = y / size; if (t > end) break; const x = x0 + drift * t * t + Math.sin(ph + t * f * 6.283) * wave, w = wide * (1 - step(end - 0.22, end, t) * 0.8), lo = Math.max(0, Math.floor(x - w - 1)), hi = Math.min(W - 1, Math.ceil(x + w + 1)); for (let q = lo; q <= hi; q++) { const cover = Math.min(1, Math.max(0, w + 0.5 - Math.abs(q - x))); if (cover <= 0) continue; const k = y * size + c * W + q; if (cover >= alpha[k] * 0.6) tone[k] = mix(tone[k], light * (0.8 + 0.2 * Math.sin(t * 40 + ph)), cover); alpha[k] = Math.max(alpha[k], cover); } }
    }
  }
  const out = Buffer.alloc(size * size * 4); for (let i = 0; i < size * size; i++) { const v = Math.round(255 * Math.min(1, 0.3 + 0.55 * (alpha[i] > 0.02 ? tone[i] : 0.35))); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = Math.round(255 * Math.min(1, alpha[i])) * step(0, 0.02, Math.floor(i / size) / size); }
  return out;
}

/** Everyday Vietnamese hair. x is the person's left, z the front. */
const down = 1, fade = (a, from, to) => step(from, to, a.up);
export const STYLES = {
  // Combed over from a part on the left, tapered sides.
  sidepart: { kind: 'male', seed: 11, locks: 1500, width: 0.12, stiff: 0.5, weight: 0.25, loose: 0.22, hug: 0.5, length: (p, a) => mix(0.72, 0.13, fade(a, 0.3, 0.95)) * mix(0.55, 1, step(0, 0.12, a.edge)), lift: (p, a) => mix(0.17, 0.02, fade(a, 0.12, 0.7)), comb: (p, a) => { const top = 1 - fade(a, 0.25, 0.65), over = p[0] < 0.36 ? -1 : 0.8; return [over * top + a.side * 0.05, -0.15 * top - (1 - top), mix(-0.35, 0.3, step(0.1, 0.9, p[2])) * top - 0.25 * (1 - top)]; } },
  // Long on top and swept back, sides shaved close.
  undercut: { kind: 'male', seed: 12, locks: 1350, width: 0.12, stiff: 0.6, weight: 0.12, loose: 0.18, hug: 0.4, rise: 0.75, length: (p, a) => (a.up < 0.52 ? mix(1.0, 0.8, a.up / 0.52) * mix(0.7, 1, step(0, 0.15, a.edge)) : a.up < 0.9 ? 0.1 : 0), lift: (p, a) => (a.up < 0.52 ? mix(0.24, 0.1, fade(a, 0.05, 0.5)) : 0.008), comb: (p, a) => (a.up < 0.55 ? [-0.35 + p[0] * 0.3, 0.05, -1] : [0, -1, -0.35]) },
  // Short and tousled with a fringe that falls forward.
  crop: { kind: 'male', seed: 13, locks: 1600, width: 0.1, stiff: 0.55, weight: 0.3, loose: 0.6, hug: 0.4, twist: 1.6, length: (p, a) => mix(0.52, 0.12, fade(a, 0.35, 1.0)), lift: (p, a) => mix(0.16, 0.02, fade(a, 0.2, 0.85)), comb: (p, a) => { const top = 1 - fade(a, 0.3, 0.7); return [(p[0] * 0.5 + (a.r() - 0.5) * 0.9) * top, -(1 - top) - 0.1, top - 0.2 * (1 - top)]; } },
  // Parted in the middle, falling to the brows on both sides; the look of many students.
  layer: { kind: 'male', seed: 14, locks: 1600, width: 0.13, segments: 7, stiff: 0.5, weight: 0.9, loose: 0.16, hug: 0.5, rise: 0.75, length: (p, a) => mix(1.0, 0.2, fade(a, 0.3, 1.1)), lift: (p, a) => mix(0.2, 0.03, fade(a, 0.2, 0.9)), comb: (p, a) => { const front = step(-0.1, 0.7, p[2]); const low = fade(a, 0.35, 0.75); return [(p[0] > 0.04 ? 1 : -1) * mix(0.6, 0.75, front) * (1 - low), -0.35 - 1.2 * low, mix(-0.7, 0.4, front) * (1 - low * 0.8)]; } },
  // The workman's and schoolboy's clipper cut.
  buzz: { kind: 'male', seed: 15, locks: 2300, width: 0.09, segments: 2, stiff: 0.5, weight: 0, loose: 0.5, hug: 0, rise: 1.3, length: (p, a) => mix(0.13, 0.06, fade(a, 0.35, 0.9)), lift: () => 0.02, comb: (p, a) => [p[0] * 0.3, -0.3 - 0.7 * fade(a, 0.3, 0.7), 0.7 - fade(a, 0.3, 0.7)] },
  // Combed straight back, older men.
  back: { kind: 'male', seed: 16, locks: 1300, width: 0.12, stiff: 0.45, weight: 0.12, loose: 0.12, hug: 0.6, length: (p, a) => mix(0.8, 0.16, fade(a, 0.35, 1.05)), lift: (p, a) => mix(0.11, 0.02, fade(a, 0.1, 0.8)), comb: (p, a) => [p[0] * 0.25, -0.1 - fade(a, 0.35, 0.8), -1] },
  // Small permed curls.
  perm: { kind: 'male', seed: 17, locks: 1250, width: 0.1, segments: 9, stiff: 0.55, weight: 0.4, loose: 0.7, hug: 0.3, twist: 1.6, curl: { turns: 1.7, radius: 0.06 }, length: (p, a) => mix(0.85, 0.14, fade(a, 0.45, 1.0)), lift: (p, a) => mix(0.2, 0.02, fade(a, 0.3, 0.9)), comb: (p, a) => { const top = 1 - fade(a, 0.3, 0.8); return [p[0] * 0.8 + (a.r() - 0.5) * 0.8 * top, -(1 - top) - 0.1, 0.75 * top]; } },
  // Straight to the shoulders, tucked a little behind; office and school.
  shoulder: { kind: 'female', seed: 21, locks: 1700, width: 0.15, segments: 10, stiff: 0.45, weight: 1.6, loose: 0.08, hug: 0.4, rise: 0.4, length: (p, a) => (a.angle < 32 && a.edge < 0.2 ? mix(0.8, 1.7, a.angle / 32) : mix(2.35, 1.35, step(0.1, 1.3, a.up))), lift: (p, a) => mix(0.08, 0.1, fade(a, 0.1, 0.6)), comb: (p, a) => { const f = step(0.1, 0.9, p[2]), low = fade(a, 0.4, 0.8); return [(p[0] > 0.1 ? 1 : -1) * mix(0.6, 0.95, f) * (1 - low), -0.3 - 2 * low, mix(-0.5, -0.4, f) * (1 - low * 0.8)]; } }
};
