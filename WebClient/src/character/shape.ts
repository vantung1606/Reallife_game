import type { CharacterPack, GarmentData } from './pack';

export type Appearance = Record<string, number>;
export type Gender = 'female' | 'male' | 'unspecified';
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const baseOf = (g: Gender) => (g === 'male' ? 'male' : 'female');

/** Applies the character's parameters to the base body. Result is in decimetres, before scaling. */
export function shapeBody(pack: CharacterPack, gender: Gender, a: Appearance): { positions: Float32Array; scale: number } {
  const g = baseOf(gender), positions = pack.view<Float32Array>(pack.info.genders[g].base).slice();
  const add = (name: string, weight: number) => {
    const m = pack.info.morphs[name];
    if (!m || weight <= 0.001) return;
    const index = pack.view<Uint16Array>(m.index), delta = pack.view<Int16Array>(m.delta), k = m.scale * weight;
    for (let i = 0; i < index.length; i++) { const v = index[i] * 3; positions[v] += delta[i * 3] * k; positions[v + 1] += delta[i * 3 + 1] * k; positions[v + 2] += delta[i * 3 + 2] * k; }
  };
  const height = a['body.height_cm'] ?? 168, bmi = (a['body.weight_kg'] ?? 62) / (height / 100) ** 2, muscle = a['body.muscle'] ?? 0.3;
  add(`${g}.thin`, clamp((21.5 - bmi) / 3, 0, 1.45)); add(`${g}.heavy`, clamp((bmi - 21.5) / 6, 0, 2));
  add(`${g}.soft`, clamp((0.3 - muscle) / 0.3, 0, 1) * 0.6); add(`${g}.strong`, clamp((muscle - 0.3) / 0.7, 0, 1) * 0.85); add(`${g}.old`, a['skin.ageing'] ?? 0); add(`type.${Math.round(a['face.type'] ?? 0)}`, 0.85);
  for (const key of new Set(Object.keys(pack.info.morphs).filter(k => /[+-]$/.test(k)).map(k => k.slice(0, -1)))) {
    const value = a[key] ?? (key.startsWith('body.') ? 1 : 0), t = key.startsWith('body.') ? (value - 1) / (value > 1 ? 0.2 : 0.15) : value;
    add(`${key}${t < 0 ? '-' : '+'}`, clamp(Math.abs(t), 0, 1.2) * (key.startsWith('face.') ? 0.8 : 1));
  }
  const tallness = () => { let lo = 1e9, hi = -1e9; for (const v of pack.body.source) { const y = positions[v * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } return hi - lo; };
  // Most of the height difference comes from real proportions; uniform scale covers the rest.
  const natural = tallness() * 10, t = clamp((height - natural) / 28, -0.8, 0.8);
  add(`${g}.${t < 0 ? 'short' : 'tall'}`, Math.abs(t));
  return { positions, scale: height / 100 / tallness() };
}

export function fitGarment(g: GarmentData, body: Float32Array): Float32Array {
  const s = ['x', 'y', 'z'].map((axis, k) => { const r = g.scale[axis]; return r ? Math.abs(body[r[0] * 3 + k] - body[r[1] * 3 + k]) / r[2] : 1; });
  const out = new Float32Array(g.refs.length);
  for (let i = 0; i < out.length; i += 3) {
    const a = g.refs[i] * 3, b = g.refs[i + 1] * 3, c = g.refs[i + 2] * 3;
    for (let k = 0; k < 3; k++) out[i + k] = g.bind[i] * body[a + k] + g.bind[i + 1] * body[b + k] + g.bind[i + 2] * body[c + k] + g.offsets[i + k] * s[k];
  }
  return out;
}

/** Smooth normals computed on shared positions, so texture seams do not show as lighting seams. */
export function smoothNormals(positions: Float32Array, source: Uint16Array, index: Uint16Array): Float32Array {
  const n = new Float32Array(positions.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = source[index[i]] * 3, b = source[index[i + 1]] * 3, c = source[index[i + 2]] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2], vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
