// The pictures of a person: colours with skin marked in the last channel, so that skin can be toned and clothes be dyed.
import { readFileSync } from 'node:fs';
import { PEOPLE } from './catalog.mjs';
const { TGALoader } = await import(new URL('../../../WebClient/node_modules/three/examples/jsm/loaders/TGALoader.js', import.meta.url));
const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)), smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const chroma = (r, g, b) => [0.299 * r + 0.587 * g + 0.114 * b, -0.1687 * r - 0.3313 * g + 0.5 * b, 0.5 * r - 0.4187 * g - 0.0813 * b];
/** Rows from top to bottom, four numbers per point. */
export async function picture(file) { const b = readFileSync(file), t = new TGALoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return { data: t.data, width: t.width, height: t.height }; }

/** The colour of the cheeks. */
export function skinTone(color, a, onHead) {
  const eye = a.places['eye.L'], found = []; for (let i = 0; i < a.count; i++) { if (!onHead(i)) continue; const x = Math.abs(a.position[i * 3]), y = a.position[i * 3 + 1] - eye[1], z = a.position[i * 3 + 2] - eye[2]; if (x < 0.02 || x > 0.052 || y > -0.018 || y < -0.05 || z < -0.02 || a.normal[i * 3 + 2] < 0.3) continue; const u = Math.min(color.width - 1, Math.floor(a.uv[i * 2] * color.width)), v = Math.min(color.height - 1, Math.floor((1 - a.uv[i * 2 + 1]) * color.height)), o = (v * color.width + u) * 4; found.push([color.data[o], color.data[o + 1], color.data[o + 2]]); }
  found.sort((p, q) => p[1] - q[1]); const mid = found.slice(Math.floor(found.length * 0.25), Math.ceil(found.length * 0.75)), mean = [0, 1, 2].map(k => mid.reduce((s, p) => s + p[k], 0) / mid.length); if (!mid.length) throw new Error('No cheeks found');
  return { rgb: mean, mean: mean.map(v => linear[Math.round(v)]), at: chroma(...mean) };
}
/** loose: on the head nearly everything is skin, also in the shade under the chin. */
const isSkin = (tone, r, g, b, loose = false) => { const [y, cb, cr] = chroma(r, g, b), far = Math.hypot(cb - tone.at[1], cr - tone.at[2]); return loose ? (1 - smooth(16, 30, far)) * smooth(tone.at[0] * 0.14, tone.at[0] * 0.34, y) : (1 - smooth(9, 20, far)) * smooth(tone.at[0] * 0.3, tone.at[0] * 0.5, y); };
const pixel = (p, a, i) => { const o = (Math.min(p.height - 1, Math.floor((1 - a.uv[i * 2 + 1]) * p.height)) * p.width + Math.min(p.width - 1, Math.floor(a.uv[i * 2] * p.width))) * 4; return [p.data[o], p.data[o + 1], p.data[o + 2]]; }, middle = list => [0, 1, 2].map(k => { const v = list.map(c => linear[c[k]]).sort((x, y) => x - y).slice(Math.floor(list.length * 0.3), Math.ceil(list.length * 0.7)); return v.reduce((s, n) => s + n, 0) / v.length; });
/** The colour of the lowest part of the neck, where a head meets the skin of a body. */
export function neckTone(color, a, onHead, tone, from) { const found = []; for (let i = 0; i < a.count; i++) if (onHead(i) && a.position[i * 3 + 1] < from + 0.1 && a.position[i * 3 + 2] > a.places.neck01[2]) { const c = pixel(color, a, i); if (isSkin(tone, ...c, true) > 0.5) found.push(c); } return found.length > 12 ? middle(found) : tone.mean; }
/** How bright the hair on the skull is. */
export function hairTone(color, a, onHead, tone) { const found = []; for (let i = 0; i < a.count; i++) if (onHead(i) && a.position[i * 3 + 1] > a.places['eye.L'][1] && a.position[i * 3 + 2] < a.places['eye.L'][2] - 0.03) { const c = pixel(color, a, i); if (isSkin(tone, ...c, true) < 0.4) found.push(c); } return found.length > 20 ? light2(middle(found)) : null; }
const light2 = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], gammaOf = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** Which points of the picture lie on parts of the body that are not covered. */
export function uncovered(a, corners, pattern, edge) {
  const out = new Uint8Array(edge * edge), re = new RegExp(pattern), bare = i => { let w = 0; for (let j = 0; j < 4; j++) if (a.weights[i * 4 + j] && re.test(a.above(a.names[a.joints[i * 4 + j]]))) w += a.weights[i * 4 + j]; return w > 0.5; };
  for (let t = 0; t < corners.length; t += 3) {
    const c = [corners[t], corners[t + 1], corners[t + 2]]; if (c.filter(bare).length < 2) continue; const p = c.map(i => [a.uv[i * 2] * edge, (1 - a.uv[i * 2 + 1]) * edge]), [A, B, C] = p, area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) || 1e-9;
    for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])) - 1); y <= Math.min(edge - 1, Math.max(A[1], B[1], C[1]) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])) - 1); x <= Math.min(edge - 1, Math.max(A[0], B[0], C[0]) + 1); x++) { const u = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / area, v = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / area; if (u > -0.15 && v > -0.15 && u + v < 1.15) out[y * edge + x] = 1; }
  }
  return out;
}

const light = (r, g, b) => 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
/** Finds the shirt: everything on chest and arms that has about its colour, and the same colour around the hips. */
function cloth(rgb, edge, [chest, hips], tone, bare) {
  const at = [], all = []; for (let i = 0; i < edge * edge; i += 7) if (chest[i]) { const c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]; if (!bare[i] || isSkin(tone, ...c) < 0.3) all.push(chroma(...c)); }
  for (let k = 0; k < 3; k++) at.push(all.map(c => c[k]).sort((a, b) => a - b)[Math.floor(all.length / 2)]);
  return (x, y, r, g, b) => { const i = y * edge + x; if (!chest[i] && !hips[i]) return false; const c = chroma(r, g, b), hue = Math.hypot(c[1] - at[1], c[2] - at[2]), step = Math.abs(c[0] - at[0]); return chest[i] ? hue < 30 && step < 100 : hue < 11 && step < 62; };
}
/** Puts a picture and, on its right, strips one above the other into one file; returns the mean colour of the skin in it. */
export async function toWebp(sharp, out, name, main, strips, tone, { edge, far, clear, bare, dye, hair }) {
  const wide = strips.length ? edge * 1.5 : edge, all = Buffer.alloc(wide * edge * 4), size = async (p, w, h) => sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength), { raw: { width: p.width, height: p.height, channels: 4 } }).removeAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer(), sum = [0, 0, 0, 0];
  const base = await size(main, edge, edge), shirt = dye && cloth(base, edge, dye, tone, bare), dyed = [0, 0]; for (let y = 0; y < edge; y++) for (let x = 0; x < edge; x++) { const i = (y * edge + x) * 3, o = (y * wide + x) * 4, [r, g, b] = [base[i], base[i + 1], base[i + 2]]; all[o] = r; all[o + 1] = g; all[o + 2] = b; const s = tone && (!bare || bare[y * edge + x]) ? isSkin(tone, r, g, b, clear) : 0; const top = shirt && s < 0.3 && shirt(x, y, r, g, b); if (top) { dyed[0] += light(r, g, b); dyed[1]++; } all[o + 3] = top ? 191 : 255 - Math.round(127 * s); if (s > 0.8) { sum[0] += linear[r]; sum[1] += linear[g]; sum[2] += linear[b]; sum[3]++; } }
  for (const [k, p] of strips.entries()) {
    const h = Math.floor(edge / strips.length), top = k * h, w = edge / 2, rgb = p && await size(p, w, h), clean = p && clear && await sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength), { raw: { width: p.width, height: p.height, channels: 4 } }).extractChannel(3).resize(w, h, { fit: 'fill' }).raw().toBuffer();
    // Loose strands are as bright as the hair they lie on.
    if (rgb && clean && hair) { let sum = 0, n = 0; for (let i = 0; i < w * h; i++) if (clean[i] > 150) { sum += light(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]); n++; } const gain = Math.min(5, Math.max(0.6, hair / Math.max(0.0015, sum / n))); for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(255, Math.round(gammaOf(linear[rgb[i]] * gain))); }
    // Beyond the edge of a strand the picture goes on in the colour of hair, so that no other colour shines through.
    if (rgb && clean) { const mean = [0, 0, 0]; let n = 0; for (let i = 0; i < w * h; i++) if (clean[i] > 200) { for (let k = 0; k < 3; k++) mean[k] += rgb[i * 3 + k]; n++; } for (let i = 0; i < w * h; i++) { const c = Math.min(1, clean[i] / 200); for (let k = 0; k < 3; k++) rgb[i * 3 + k] = Math.round(rgb[i * 3 + k] * c + mean[k] / Math.max(1, n) * (1 - c)); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = ((top + y) * wide + edge + x) * 4, i = y * w + x; if (rgb) { all[o] = rgb[i * 3]; all[o + 1] = rgb[i * 3 + 1]; all[o + 2] = rgb[i * 3 + 2]; } else { all[o] = all[o + 1] = 128; all[o + 2] = 255; } const c = clean ? clean[i] / 255 : 1; all[o + 3] = clean ? Math.max(3, Math.round(255 * (c < 0.35 ? c * 0.7 : 0.8 + 0.2 * c))) : 255; }
  }
  const raw = { raw: { width: wide, height: edge, channels: 4 } }, options = tone ? { quality: 82, alphaQuality: 80, effort: 5 } : { quality: 78, effort: 5 }, file = n => new URL(`${n}.webp`, out);
  const { fileURLToPath } = await import('node:url'), save = (s, n) => (tone ? s : s.removeAlpha()).webp(options).toFile(fileURLToPath(file(n)));
  await save(sharp(all, raw), name); if (far) await save(sharp(all, raw).resize(wide * far / edge, far), `${name}_s`); return { skin: sum[3] > 50 ? sum.slice(0, 3).map(v => v / sum[3]) : null, dye: dyed[1] > 2000 ? dyed[0] / dyed[1] : null };
}
export const bareOf = name => PEOPLE[name].wear.bare;
