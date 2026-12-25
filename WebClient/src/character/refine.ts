/** One vertex stream of a skinned mesh, ready for the GPU. */
export interface Surface { position: Float32Array; normal: Float32Array; uv: Float32Array; joints: Uint8Array; weights: Uint8Array; index: Uint16Array | Uint32Array }

/** The direction in which texture rows run over the surface: hair is painted with its strands along them. */
export function strandDirections(s: Surface): Float32Array {
  const out = new Float32Array(s.position.length), { position: p, uv, index } = s;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2], u1 = uv[b * 2] - uv[a * 2], u2 = uv[c * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], v2 = uv[c * 2 + 1] - uv[a * 2 + 1], d = u1 * v2 - u2 * v1; if (Math.abs(d) < 1e-10) continue;
    for (let k = 0; k < 3; k++) { const along = (u1 * (p[c * 3 + k] - p[a * 3 + k]) - u2 * (p[b * 3 + k] - p[a * 3 + k])) * Math.sign(d); out[a * 3 + k] += along; out[b * 3 + k] += along; out[c * 3 + k] += along; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}

/**
 * Splits every triangle into four and lifts the new points onto the curve that the normals describe (Phong tessellation),
 * so shoulders, sleeves and hair have round outlines. Original vertices keep their numbers, so coarser index lists stay valid.
 */
export function refine(s: Surface, curve = 0.7): Surface {
  const count = s.position.length / 3, middle = new Map<number, number>(), pairs: number[] = [], index: number[] = [];
  const between = (a: number, b: number) => { const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * 65536 + hi; let m = middle.get(key); if (m === undefined) { m = count + pairs.length / 2; middle.set(key, m); pairs.push(lo, hi); } return m; };
  for (let i = 0; i < s.index.length; i += 3) { const [a, b, c] = [s.index[i], s.index[i + 1], s.index[i + 2]], ab = between(a, b), bc = between(b, c), ca = between(c, a); index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const total = count + pairs.length / 2, grow = <T extends Float32Array | Uint8Array>(from: T, size: number) => { const to = new (from.constructor as new (n: number) => T)(total * size); to.set(from as never); return to; };
  const out = { position: grow(s.position, 3), normal: grow(s.normal, 3), uv: grow(s.uv, 2), joints: grow(s.joints, 4), weights: grow(s.weights, 4), index: total > 65535 ? Uint32Array.from(index) : Uint16Array.from(index) }, p = out.position, n = out.normal;
  for (let k = 0; k < pairs.length; k += 2) {
    const a = pairs[k], b = pairs[k + 1], m = count + k / 2, d = [0, 1, 2].map(i => p[b * 3 + i] - p[a * 3 + i]);
    // Height of the midpoint above each end's tangent plane; moving down by it puts the point on that plane.
    const above = (v: number, sign: number) => sign * (d[0] * n[v * 3] + d[1] * n[v * 3 + 1] + d[2] * n[v * 3 + 2]) / 2, ha = above(a, 1), hb = above(b, -1); let length = 0;
    for (let i = 0; i < 3; i++) { p[m * 3 + i] = (p[a * 3 + i] + p[b * 3 + i]) / 2 - curve * (ha * n[a * 3 + i] + hb * n[b * 3 + i]) / 2; length += (n[m * 3 + i] = n[a * 3 + i] + n[b * 3 + i]) ** 2; }
    length = Math.sqrt(length) || 1; for (let i = 0; i < 3; i++) n[m * 3 + i] /= length;
    out.uv[m * 2] = (s.uv[a * 2] + s.uv[b * 2]) / 2; out.uv[m * 2 + 1] = (s.uv[a * 2 + 1] + s.uv[b * 2 + 1]) / 2;
    const share = new Map<number, number>(); for (const v of [a, b]) for (let i = 0; i < 4; i++) if (s.weights[v * 4 + i]) share.set(s.joints[v * 4 + i], (share.get(s.joints[v * 4 + i]) ?? 0) + s.weights[v * 4 + i]);
    const top = [...share].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((t, x) => t + x[1], 0) || 1; let left = 255;
    top.forEach(([joint, w], i) => { const q = i === top.length - 1 ? left : Math.min(left, Math.round(w / sum * 255)); out.joints[m * 4 + i] = joint; out.weights[m * 4 + i] = q; left -= q; });
  }
  return out;
}
