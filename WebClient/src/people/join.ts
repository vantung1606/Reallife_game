type Ring = readonly (readonly number[])[];
const SLICES = 48;
/** The edge of a neck seen from above: how far it lies from its middle and how high, for every direction. */
function edge(ring: Ring) {
  const mid = [0, 0]; for (const p of ring) { mid[0] += p[0] / ring.length; mid[1] += p[2] / ring.length; }
  const around = ring.map(p => ({ a: Math.atan2(p[0] - mid[0], p[2] - mid[1]), r: Math.hypot(p[0] - mid[0], p[2] - mid[1]), y: p[1] })).sort((p, q) => p.a - q.a), out = new Float32Array(SLICES * 2);
  for (let i = 0; i < SLICES; i++) { const a = -Math.PI + (i / SLICES) * Math.PI * 2; let n = around.findIndex(p => p.a >= a); if (n < 0) n = 0; const next = around[n], last = around[(n + around.length - 1) % around.length], span = (next.a - last.a + Math.PI * 2) % (Math.PI * 2) || 1, t = Math.min(1, ((a - last.a + Math.PI * 2) % (Math.PI * 2)) / span); out[i * 2] = last.r + (next.r - last.r) * t; out[i * 2 + 1] = last.y + (next.y - last.y) * t; }
  return { mid, at: (angle: number) => { const f = ((angle + Math.PI) / (Math.PI * 2)) * SLICES, i = Math.floor(f) % SLICES, j = (i + 1) % SLICES, t = f - Math.floor(f); return [out[i * 2] + (out[j * 2] - out[i * 2]) * t, out[i * 2 + 1] + (out[j * 2 + 1] - out[i * 2 + 1]) * t]; } };
}
/** Metres above the collar over which the neck changes from the width of one body to that of another. */
const BLEND = 0.075;
/**
 * Bends the lower end of a neck so that it closes with the collar of another body. head: points of the head, own: the edge of
 * its neck, other: the edge of the body it is put on. Hair further out than the neck keeps its place.
 */
export function joinNeck(head: Float32Array, own: Ring, other: Ring): Float32Array {
  const from = edge(own), to = edge(other), out = head.slice();
  for (let i = 0; i < head.length; i += 3) {
    const x = head[i] - from.mid[0], z = head[i + 2] - from.mid[1], angle = Math.atan2(x, z), r = Math.hypot(x, z), [r0, y0] = from.at(angle), above = head[i + 1] - y0; if (above > BLEND || above < -0.12) continue;
    const near = above < 0 ? 1 : 1 - above / BLEND, w = near * near * (3 - 2 * near) * (r > r0 * 1.35 ? Math.max(0, 1 - (r / r0 - 1.35) / 0.4) : 1); if (w <= 0) continue;
    const [r1, y1] = to.at(angle), grown = r < 0.02 ? r : r + (r1 - r0) * Math.min(1, r / r0), s = r > 1e-5 ? grown / r : 1;
    out[i] = head[i] + (to.mid[0] + x * s - head[i]) * w; out[i + 1] = head[i + 1] + (y1 - y0) * w; out[i + 2] = head[i + 2] + (to.mid[1] + z * s - head[i + 2]) * w;
  }
  return out;
}
