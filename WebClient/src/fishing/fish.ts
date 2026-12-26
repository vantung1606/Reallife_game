import { BufferAttribute, type BufferGeometry, Color, MeshStandardMaterial } from 'three';
import { Builder } from '../world/builder';
import { lampLit } from '../world/night';
import { SPECIES } from './species';

/** How a part of the animal moves: metres it swings sideways and up and down, the moment it does so, and how much it opens and closes. */
export type Life = readonly [side: number, lift: number, phase: number, pulse: number];
export interface Species { build: (b: Builder) => void; /** For a place on the animal. */ life?: (x: number, y: number, z: number) => Life; /** Turned towards whoever looks at a picture of it: around y, then around x. */ show?: readonly [number, number]; /** Light around it. */ glow?: number }

/** The tail swings most, and the swing runs from the head to the tail. */
const swim: NonNullable<Species['life']> = (x, y, z) => { const t = Math.max(0, 0.32 - z); return [0.17 * t ** 1.7, Math.max(0, Math.abs(x) - 0.1) * 0.35, z * 5.5, 0]; void y; };
const shapes = new Map<string, BufferGeometry>();
/** The shape of an animal, one metre long, with its nose towards +z; made when it is first needed. */
export function fishShape(code: string): BufferGeometry {
  const old = shapes.get(code); if (old) return old; const s = SPECIES[code]; if (!s) throw new Error(`Unknown animal ${code}`); const b = new Builder(); s.build(b); const g = b.build(), p = g.attributes.position, life = new Float32Array(p.count * 4), of = s.life ?? swim;
  for (let i = 0; i < p.count; i++) life.set(of(p.getX(i), p.getY(i), p.getZ(i)), i * 4); g.setAttribute('life', new BufferAttribute(life, 4)); shapes.set(code, g); return g;
}
export interface FishMaterial extends MeshStandardMaterial { live: { clock: { value: number }; vigour: { value: number }; shine: { value: Color } } }
/** Skin with scales, a wet shine, and life in it. Every one has its own clock. */
export function fishMaterial(): FishMaterial {
  const live = { clock: { value: 0 }, vigour: { value: 1 }, shine: { value: new Color(0, 0, 0) } }, m = Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.9 }), { live });
  m.onBeforeCompile = s => {
    lampLit(s); Object.assign(s.uniforms, live);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 life; attribute vec2 metres; attribute float surface; uniform float clock, vigour; varying vec2 vScale; flat varying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScale = metres; vSkin = surface; { float go = sin(clock * 7.0 + life.z); transformed.x += life.x * go * vigour; transformed.y += life.y * go * vigour; transformed.xz *= 1.0 + life.w * sin(clock * 3.2 + life.z) * vigour; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 shine; varying vec2 vScale; flat varying float vSkin;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        int skin = int(vSkin + 0.5); float wetness0 = 0.0;
        if (skin == 1) { vec2 p = vScale; float row = floor(p.y); vec2 f = vec2(fract(p.x + 0.5 * mod(row, 2.0)) - 0.5, fract(p.y)); float r = length(vec2(f.x, f.y * 0.9)), arc = smoothstep(0.44, 0.56, r) * (1.0 - smoothstep(0.56, 0.72, r)); float fine = clamp(1.5 - fwidth(p.y) * 2.2, 0.0, 1.0); diffuseColor.rgb *= 1.0 + fine * (0.13 * (1.0 - f.y) - 0.30 * arc); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (int(vSkin + 0.5) == 4) roughnessFactor = 0.06; if (int(vSkin + 0.5) == 3) roughnessFactor = 0.2;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); totalEmissiveRadiance += rim * (0.10 * vec3(0.85, 0.96, 1.0) + shine); int skin2 = int(vSkin + 0.5); if (skin2 == 2) totalEmissiveRadiance += diffuseColor.rgb * 0.75; if (skin2 == 3) totalEmissiveRadiance += diffuseColor.rgb * (0.16 + 0.5 * rim); }`);
  };
  return m;
}
export const hasModel = (code: string) => code in SPECIES;
export const speciesOf = (code: string): Species => SPECIES[code];
