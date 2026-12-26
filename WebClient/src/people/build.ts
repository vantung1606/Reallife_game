import type { Vector3 } from 'three';
import type { Build } from './assemble';
import { choiceIn, FACE_SHAPES, numberIn, sizeOf, type CharacterLook } from './look';
import type { Rig } from './rig';

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, bell = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
/** The shape of one person: moves body, hair and clothes in the same way. Null where nobody would see a difference. */
export function buildOf(look: CharacterLook, rig: Rig): Build {
  const { appearance: a } = look, girl = look.gender === 'male' ? 0 : 1, { fat } = sizeOf(a), face = choiceIn(a, 'face.shape', FACE_SHAPES), nose = numberIn(a, 'face.nose_size'), ears = numberIn(a, 'face.ear_size'), trunk = new Uint8Array(rig.names.length); for (const n of ['hips', 'spine', 'chest', 'thighL', 'thighR']) trunk[rig.index(n)] = 1;
  const head = (p: Vector3) => {
    const s = smooth(0.955, 1.02, p.y), front = smooth(-0.13, 0.05, p.z), jaw = smooth(1.15, 1.03, p.y) * front, cheek = bell(p.y, 1.075, 0.045) * front; p.x *= 1 + s * (face.jaw * jaw + face.cheek * cheek); p.z += s * face.cheek * 0.05 * cheek * Math.min(1, Math.abs(p.x) / 0.1); p.y -= s * face.chin * smooth(1.09, 1.0, p.y) * smooth(0, 0.12, p.z) * smooth(0.2, 0.06, Math.abs(p.x));
    if (nose && p.z > 0.12) { const n = bell(p.y, 1.062, 0.015) * bell(p.x, 0, 0.016); p.z += nose * 0.006 * n; p.x *= 1 + nose * 0.4 * n; }
    const x = Math.abs(p.x); if (ears && x > 0.19 && p.z < 0.07 && p.z > -0.09 && p.y > 1.0 && p.y < 1.21) { const w = smooth(0.193, 0.222, x) * ears; p.x = Math.sign(p.x) * (0.2 + (x - 0.2) * (1 + 0.38 * w)); p.y = 1.11 + (p.y - 1.11) * (1 + 0.32 * w); }
  };
  const body = (p: Vector3, share: number) => {
    const y = p.y, round = fat * bell(y, 0.66, 0.15), k = girl ? -0.05 * bell(y, 0.86, 0.06) - 0.05 * bell(y, 0.725, 0.05) + 0.03 * bell(y, 0.56, 0.08) : 0.025 * bell(y, 0.85, 0.07) - 0.02 * bell(y, 0.56, 0.08);
    p.x *= 1 + share * (k + round * 0.9); p.z = 0.01 + (p.z - 0.01) * (1 + share * (round * (p.z > 0.01 ? 1.9 : 0.8) + k * 0.5)); if (y < 0.55 && y > 0.2 && fat) { const side = p.x < 0 ? -0.088 : 0.088; p.x = side + (p.x - side) * (1 + fat * 0.7 * smooth(0.2, 0.45, y)); }
  };
  return (p, joints, weights, at) => { if (p.y > 0.955) head(p); else if (p.y < 0.95) { let share = 0; for (let i = 0; i < 4; i++) if (trunk[joints[at + i]]) share += weights[at + i]; if (share) body(p, share / 255 * smooth(0.95, 0.9, p.y)); } };
}
