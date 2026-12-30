import { Builder, SURFACE, type V3 } from '../world/builder';
import { type Rect, type Rgb, randomFrom, rgb } from '../world/types';
import { BASE } from './ground';
import type { Track } from './track';

const DARK = rgb(0xe0d6ea), OLD = rgb(0xece4f0), WHITE = rgb(0xfffaf3), RED = rgb(0xff8098), BLUE = rgb(0x86bff0), YELLOW = rgb(0xffcd66), EARTH = rgb(0xf0cfa4), STEEL = rgb(0xfff0df), CONCRETE = rgb(0xf8ecdf), RUBBER = rgb(0xa593cf);
/** A point of the track: so far along, so far to the right, so high above the road. */
export const on = (t: Track, i: number, off: number, up = 0): V3 => { const n = t.count, k = t.of.open ? Math.min(n - 1, Math.max(0, i)) : (i % n + n) % n, along = k * t.of.step; return [t.of.x[k] - t.tz[k] * off, BASE + t.height(along, Math.max(-t.of.half - 2, Math.min(t.of.half + 2, off))) + up, t.of.z[k] + t.tx[k] * off]; };
/** How sharply the road bends here; positive to the right. */
export const bend = (t: Track, i: number) => { const n = t.count, at = (k: number) => (t.of.open ? Math.min(n - 1, Math.max(0, k)) : (k % n + n) % n), a = at(i - 2), b = at(i + 2), cross = t.tx[a] * t.tz[b] - t.tz[a] * t.tx[b]; return Math.asin(Math.max(-1, Math.min(1, cross))) / (4 * t.of.step); };
const segments = (t: Track) => (t.of.open ? t.count - 1 : t.count);
/** A strip along the track between two distances from its middle. */
function ribbon(b: Builder, t: Track, from: number, to: number, a: number, c: number, up: number, surface: number, color: Rgb, across = 1) {
  const rows: V3[][] = []; for (let j = 0; j <= across; j++) { const off = a + (c - a) * j / across, row: V3[] = []; for (let i = to; i >= from; i--) row.push(on(t, i, off, up)); rows.push(row); }
  b.patch(rows, surface as 0, color, (i, j) => [j * t.of.step, a + (c - a) * i / across]);
}
/** A wall along the track: a face to the road, a top and a back. */
function rail(b: Builder, t: Track, from: number, to: number, off: number, y0: number, y1: number, thick: number, surface: number, color: Rgb) {
  const s = Math.sign(off), o = off + s * thick, strip = (p: (i: number) => [V3, V3], flip: boolean) => { const rows: V3[][] = [[], []]; for (let i = from; i <= to; i++) { const [lo, hi] = p(i); rows[0].push(lo); rows[1].push(hi); } if (flip) rows.forEach(r => r.reverse()); b.patch(rows, surface as 0, color, (i, j) => [j * t.of.step, i * (y1 - y0)]); };
  strip(i => [on(t, i, off, y0), on(t, i, off, y1)], s < 0); strip(i => [on(t, i, off, y1), on(t, i, o, y1)], s < 0); strip(i => [on(t, i, o, y0), on(t, i, o, y1)], s > 0);
}
/** Cuts the work into pieces of forty points, so that only what is in sight is drawn. */
const PIECE = 40;

/** Everything of one track that lies on the ground or stands beside it. Returns pieces of the city's own material. */
export function layTrack(t: Track): Builder[] {
  const { half, wall, kind, code, line } = t.of, n = segments(t), out: Builder[] = [], random = randomFrom(code.length * 977 + n);
  for (let from = 0; from < n; from += PIECE) {
    const b = new Builder(), to = Math.min(n, from + PIECE); out.push(b);
    if (kind === 'earth') { ribbon(b, t, from, to, -half, half, 0.02, SURFACE.ground, EARTH, 6); for (const s of [-1, 1]) ribbon(b, t, from, to, ...(s > 0 ? [half, wall + 0.6] : [-wall - 0.6, -half]) as [number, number], 0.005, SURFACE.ground, rgb(0xe6c299), 2); }
    else ribbon(b, t, from, to, -half, half, 0.02, SURFACE.asphalt, kind === 'street' ? OLD : DARK, 4);
    if (kind !== 'earth') for (const s of [-1, 1]) {
      if (kind !== 'arena') ribbon(b, t, from, to, s * (half - 0.2) - 0.07, s * (half - 0.2) + 0.07, 0.028, SURFACE.plain, WHITE);
      if (kind === 'street' || kind === 'strip' || kind === 'arena') ribbon(b, t, from, to, ...(s > 0 ? [half, wall + 0.1] : [-wall - 0.1, -half]) as [number, number], kind === 'street' ? 0.03 : 0.018, kind === 'street' ? SURFACE.sidewalk : SURFACE.asphalt, kind === 'street' ? CONCRETE : OLD);
      // Red and white stones where the road bends, on the inside and where cars are carried out.
      if (kind === 'asphalt') for (let i = from; i < to; i++) { if (Math.abs(bend(t, i)) + Math.abs(bend(t, i + 6)) + Math.abs(bend(t, i - 6)) < 0.022) continue; const a = s * half, c = s * (half + 1.1), q: V3[] = [on(t, i, a, 0.02), on(t, i + 1, a, 0.02), on(t, i + 1, c, 0.075), on(t, i, c, 0.075)]; b.face(s > 0 ? q.reverse() : q, SURFACE.plain, i % 2 ? WHITE : RED); }
    }
    if (kind === 'street') for (let i = from; i < to; i++) if (i % 4 < 2) ribbon(b, t, i, i + 1, -0.07, 0.07, 0.028, SURFACE.plain, WHITE);
    // --- what holds the cars
    for (const s of [-1, 1]) {
      const w = s * (wall + 0.02);
      if (kind === 'street') { rail(b, t, from, to, w, 0, 0.95, 0.3, SURFACE.concrete, CONCRETE); for (let i = from; i < to; i++) if (i % 12 < 5) rail(b, t, i, i + 1, w - s * 0.012, 0.3, 0.82, 0.01, SURFACE.plain, [BLUE, RED, YELLOW][Math.floor(i / 12) % 3]); }
      else if (kind === 'earth') for (let i = from; i < to; i += 1) { const [x, y, z] = on(t, i, w + s * 0.3), r = 0.34; for (const k of [0, 1]) b.lathe(x, z, [[r * 0.7, y + k * 0.24], [r, y + k * 0.24 + 0.05], [r, y + k * 0.24 + 0.19], [r * 0.7, y + k * 0.24 + 0.24]], 8, SURFACE.plain, k && i % 6 < 3 ? (i % 12 < 6 ? RED : WHITE) : RUBBER); }
      else if (kind === 'arena') { rail(b, t, from, to, w, 0, 0.8, 0.5, SURFACE.plain, RUBBER); for (let i = from; i < to; i++) rail(b, t, i, i + 1, w - s * 0.01, 0.5, 0.78, 0.01, SURFACE.plain, i % 4 < 2 ? RED : WHITE); }
      else { rail(b, t, from, to, w, 0.34, 0.6, 0.06, SURFACE.metal, STEEL); rail(b, t, from, to, w, 0.68, 0.94, 0.06, SURFACE.metal, STEEL); for (let i = from; i < to; i += 2) { const [x, y, z] = on(t, i, w + s * 0.12); b.box(x - 0.05, x + 0.05, y, y + 0.96, z - 0.05, z + 0.05, SURFACE.metal, STEEL); } }
    }
    // Bundles of tyres before the barriers of the hardest bends, and boards that count the metres down to them.
    if (kind === 'asphalt') for (let i = from; i < to; i++) { const k = bend(t, i); if (Math.abs(k) > 0.03 && i % 1 === 0) { const s = k > 0 ? -1 : 1, [x, y, z] = on(t, i, s * (wall - 0.1)); b.lathe(x + (s * t.tz[i % t.count]) * -0.0, z, [[0.24, y], [0.36, y + 0.06], [0.36, y + 0.72], [0.24, y + 0.78]], 8, SURFACE.plain, i % 4 < 2 ? RED : WHITE); } }
  }
  const last = out[0]; if (kind === 'asphalt' || kind === 'earth') { let calm = 0; for (let i = 0; i < n; i++) { if (Math.abs(bend(t, i)) > 0.02) { if (calm > 60) { const s = bend(t, i) > 0 ? -1 : 1; for (const [m, stripes] of [[50, 1], [100, 2], [150, 3]] as const) { const at = i - Math.round(m / t.of.step), p = on(t, at, s * (wall - 0.7)), b = out[Math.floor(((at % n) + n) % n / PIECE)] ?? last; board(b, t, at, s * (wall - 0.7), 0.6, 1.1, 0.5, WHITE); for (let q = 0; q < stripes; q++) { const y = 0.75 + q * 0.27; board(b, t, at, s * (wall - 0.7), y, y + 0.14, 0.51, RED); } void p; } } calm = 0; } else calm++; } }
  // --- start and finish
  const start = Math.round(line / t.of.step), marks = [start, ...(t.of.open ? [Math.round((line + t.of.goal) / t.of.step)] : [])]; for (const at of marks) { const b = out[Math.min(out.length - 1, Math.floor(at / PIECE))]; const q = 0.75, cols = Math.floor(half * 2 / q); for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) { const o = -half + c * q, d = (r - 1) * q, P = (dd: number, oo: number): V3 => { const p = on(t, at, oo, 0.032), k = ((at % t.count) + t.count) % t.count; return [p[0] + t.tx[k] * dd, p[1], p[2] + t.tz[k] * dd]; }; b.face([P(d, o), P(d + q, o), P(d + q, o + q), P(d, o + q)].reverse(), SURFACE.plain, (r + c) % 2 ? WHITE : rgb(0x8a76bd)); } gantry(b, t, at); }
  if (!t.of.open) for (let k = 0; k < t.of.most; k++) { const along = -(7 + k * 5.5) + 2.6, off = (k % 2 ? 1 : -1) * half * 0.42, i = Math.round(along / t.of.step), b = last; for (const [o0, o1, d0, d1] of [[-1.2, 1.2, 0, 0.12], [-1.2, -1.08, -1.5, 0], [1.08, 1.2, -1.5, 0]]) { const p = on(t, i, 0, 0.03), j = ((i % t.count) + t.count) % t.count, P = (d: number, o: number): V3 => [p[0] + t.tx[j] * d - t.tz[j] * (off + o), p[1], p[2] + t.tz[j] * d + t.tx[j] * (off + o)]; b.face([P(d0, o0), P(d1, o0), P(d1, o1), P(d0, o1)].reverse(), SURFACE.plain, WHITE); } }
  void random; return out;
}
/** An upright board across the way of the driver. */
function board(b: Builder, t: Track, i: number, off: number, y0: number, y1: number, half: number, color: Rgb) { const n = t.count, k = ((i % n) + n) % n, [x, y, z] = on(t, i, off), rx = -t.tz[k], rz = t.tx[k], d = 0.02, P = (o: number, h: number, q: number): V3 => [x + rx * o - t.tx[k] * q, y + h, z + rz * o - t.tz[k] * q]; for (const q of [d + (half > 0.5 ? 0.004 : 0), -d]) b.face(q > 0 ? [P(-half, y0, q), P(half, y0, q), P(half, y1, q), P(-half, y1, q)] : [P(half, y0, q), P(-half, y0, q), P(-half, y1, q), P(half, y1, q)], SURFACE.plain, color); if (half <= 0.5) b.box(x - 0.03, x + 0.03, y, y + y0, z - 0.03, z + 0.03, SURFACE.metal, STEEL); }
/** The bridge of lights over a line. */
function gantry(b: Builder, t: Track, i: number) {
  const n = t.count, k = ((i % n) + n) % n, w = t.of.wall + 0.7, H = 6.2, P = (o: number, h: number, d: number): V3 => { const [x, y, z] = on(t, i, 0); return [x - t.tz[k] * o + t.tx[k] * d, y + h, z + t.tx[k] * o + t.tz[k] * d]; };
  for (const s of [-1, 1]) for (const d of [-0.35, 0.35]) b.tube([P(s * w, 0, d), P(s * w, H + 0.9, d)], [0.09, 0.09], 8, SURFACE.metal, rgb(0xffb6c8)); for (const h of [H, H + 0.9]) for (const d of [-0.35, 0.35]) b.tube([P(-w, h, d), P(w, h, d)], [0.07, 0.07], 8, SURFACE.metal, rgb(0xffb6c8)); for (let q = 0; q < 14; q++) { const a = -w + q / 14 * 2 * w, c = -w + (q + 1) / 14 * 2 * w; for (const d of [-0.35, 0.35]) b.tube([P(a, q % 2 ? H : H + 0.9, d), P(c, q % 2 ? H + 0.9 : H, d)], [0.035, 0.035], 6, SURFACE.metal, rgb(0xffb6c8)); }
  for (const d of [-0.42, 0.42]) { const q = [P(-w * 0.72, H + 0.05, d), P(w * 0.72, H + 0.05, d), P(w * 0.72, H + 0.85, d), P(-w * 0.72, H + 0.85, d)]; b.face(d < 0 ? q : q.reverse(), SURFACE.plain, rgb(0xff8fa9)); }
}
/** The ground a set of tracks lies in, as squares that sink under the road and rise with its hills. */
export function layGround(area: Rect, tracks: readonly Track[], size: number, surface: number, color: Rgb): Builder {
  const b = new Builder(), nx = Math.ceil((area.x1 - area.x0) / size), nz = Math.ceil((area.z1 - area.z0) / size), sx = (area.x1 - area.x0) / nx, sz = (area.z1 - area.z0) / nz, high = (x: number, z: number) => {
    let y = -0.03; for (const t of tracks) { const near = t.nearest(x, z), { along, off } = t.locate(x, z, near), over = Math.abs(off) - t.of.wall; if (over > 34 || (t.of.open && (along < -4 || along > t.of.length + 4))) continue; const h = t.height(along, Math.max(-t.of.half - 1, Math.min(t.of.half + 1, off))), k = over <= 0 ? 1 : Math.max(0, 1 - over / 26), s = k * k * (3 - 2 * k), sunk = Math.abs(off) < t.of.half + size * 0.75 ? (t.of.hilly ? 0.16 : 0.03) : 0.02; y = Math.max(over < size ? -9 : y, h * s - sunk); if (over < size) return y; } return y; };
  const rows: V3[][] = []; for (let i = 0; i <= nz; i++) { const row: V3[] = []; for (let j = 0; j <= nx; j++) { const x = area.x0 + j * sx, z = area.z1 - i * sz, edge = i === 0 || j === 0 || i === nz || j === nx; row.push([x, BASE + (edge ? -0.03 : high(x, z)), z]); } rows.push(row); } b.patch(rows, surface as 0, color, (i, j) => [j * sx, i * sz]); return b;
}
