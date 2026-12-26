import { Bone, Matrix4, Skeleton, Vector3 } from 'three';
import { load } from '../net/files';
import type { Hat } from './parts';

interface RigInfo { tall: number; skull: { middle: [number, number, number]; around: number; up: number; radius: number[] }; bones: [name: string, parent: string | null, at: [number, number, number]][] }
/** The skeleton that everybody shares, as Tools/art/chibi/body.mjs made it. */
export class Rig {
  readonly names: string[]; readonly parents: number[]; readonly at: Vector3[]; readonly tall: number; private readonly inverses: Matrix4[];
  private constructor(private readonly info: RigInfo) { this.tall = info.tall; this.names = info.bones.map(b => b[0]); this.parents = info.bones.map(b => (b[1] ? this.names.indexOf(b[1]) : -1)); this.at = info.bones.map(b => new Vector3(...b[2])); this.inverses = this.at.map(p => new Matrix4().makeTranslation(-p.x, -p.y, -p.z)); }
  static async load(): Promise<Rig> { return new Rig(await (await load('/assets/chibi/rig.json')).json() as RigInfo); }
  index(name: string): number { return this.names.indexOf(name); }
  /** A set of bones in the resting pose. */
  skeleton(): { root: Bone; bones: Bone[]; skeleton: Skeleton } {
    const bones = this.names.map((name, i) => { const b = new Bone(), up = this.parents[i]; b.name = name; b.position.copy(this.at[i]); if (up >= 0) b.position.sub(this.at[up]); return b; }); this.parents.forEach((up, i) => { if (up >= 0) bones[up].add(bones[i]); });
    return { root: bones[0], bones, skeleton: new Skeleton(bones, this.inverses.map(m => m.clone())) };
  }
  /** Distance of the skin from the middle of the head in a direction; ears do not count. */
  skull(d: Vector3): number {
    const s = this.info.skull, l = d.length() || 1, x = ((Math.atan2(d.x, d.z) / Math.PI / 2 + 1) % 1) * s.around, y = (Math.asin(Math.max(-1, Math.min(1, d.y / l))) / Math.PI + 0.5) * s.up, i = Math.floor(x) % s.around, j = Math.min(s.up - 1, Math.floor(y)), u = x - Math.floor(x), v = y - j, at = (a: number, b: number) => s.radius[(a % s.around) + s.around * b];
    return ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v) / 1e4;
  }
  /** Presses hair flat where a hat covers it. */
  underHat(hat: Hat): (p: Vector3) => boolean {
    const middle = new Vector3(...this.info.skull.middle), d = new Vector3(), smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    return p => { const line = hat.back + (hat.front - hat.back) * smooth(-0.24, 0.2, p.z), t = smooth(line - 0.035, line + 0.012, p.y); if (t <= 0) return true; d.copy(p).sub(middle); const far = d.length(), r = this.skull(d), over = far - r; if (over <= 0) return true; const flat = hat.off * (1 - Math.exp(-over / hat.off)); p.copy(middle).addScaledVector(d, (r + over + (flat - over) * t) / far); return true; };
  }
}
