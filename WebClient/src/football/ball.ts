import { InstancedMesh, MeshStandardMaterial, SphereGeometry, InstancedBufferAttribute, Mesh, type BufferGeometry } from 'three';
import { lampLit } from '../world/night';
import { BALL } from './field';

/** Every ball the shop has. The number tells the shader which pattern to draw on the panels. */
export const BALLS = { bong_tieu_chuan: 0, bong_tap: 1, bong_co_dien: 2, bong_nhieu_mau: 3, bong_cao_cap: 4, bong_su_kien: 5, bong_dac_biet: 6 } as const;
export type BallCode = keyof typeof BALLS;
export const designOf = (code: string) => BALLS[code as BallCode] ?? 0;

/** Twelve five-sided and twenty six-sided panels with sewn seams, printed in one of seven ways. The panels are worked out in the shader, so seams stay sharp however close one looks. */
function ballMaterial(instanced: boolean, design: { value: number }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#fff', roughness: 0.42, envMapIntensity: 0.9 });
  m.onBeforeCompile = s => {
    lampLit(s); s.uniforms.design = design;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSkin; ${instanced ? 'attribute float pattern; flat varying float vDesign;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvSkin = position / ${BALL.toFixed(2)};${instanced ? ' vDesign = pattern;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSkin; ${instanced ? 'flat varying float vDesign;' : 'uniform float design;'} float seam = 1.0, leather = 0.0, gloss = 0.42; vec3 shine = vec3(0.0);
      float hashB(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      const float PHI = 1.61803, INV = 0.61803;
      vec3 best, folded; float first, second; bool five;
      void panel(vec3 q, vec3 at, vec3 sgn, float far, bool is5) { float d = dot(q, at) * far; if (d > first) { second = first; first = d; best = at * sgn; five = is5; } else second = max(second, d); }
      void panels(vec3 p) {
        vec3 q = abs(p), g = sign(p) + step(abs(p), vec3(0.0)); first = second = -1.0; 
        // Distances of both kinds of panel from the middle differ a little.
        float a = 1.0 / 1.9021 * (2.26728 / 2.32744), b = 1.0 / 1.7321;
        panel(q, vec3(0.0, 1.0, PHI), g, a, true); panel(q, vec3(1.0, PHI, 0.0), g, a, true); panel(q, vec3(PHI, 0.0, 1.0), g, a, true);
        panel(q, vec3(1.0), g, b, false); panel(q, vec3(INV, 0.0, PHI), g, b, false); panel(q, vec3(0.0, PHI, INV), g, b, false); panel(q, vec3(PHI, INV, 0.0), g, b, false);
        panel(q, vec3(-INV, 0.0, PHI), g, b, false); panel(q, vec3(0.0, PHI, -INV), g, b, false); panel(q, vec3(PHI, -INV, 0.0), g, b, false);
      }
      float ringB(float d, float r, float w, float e) { return smoothstep(r - w - e, r - w + e, d) - smoothstep(r + w - e, r + w + e, d); }`)
      .replace('#include <map_fragment>', `{
        vec3 p = normalize(vSkin); panels(p); float id = hashB(best * 3.7 + 1.3), px = max(0.003, length(fwidth(p)) * 0.8), edge = first - second, design5 = ${instanced ? 'vDesign' : 'design'}; vec3 mid = normalize(best);
        float off = acos(clamp(dot(p, mid), -1.0, 1.0)); vec3 up = abs(mid.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0), tx = normalize(cross(up, mid)), ty = cross(mid, tx); float turn = atan(dot(p, ty), dot(p, tx)); vec3 white = vec3(0.90, 0.89, 0.86), c = white;
        seam = smoothstep(0.004, 0.022 + px, edge); leather = hashB(floor(p * 90.0));
        vec3 tones[5] = vec3[5](vec3(0.87, 0.10, 0.12), vec3(0.95, 0.50, 0.04), vec3(0.10, 0.55, 0.26), vec3(0.05, 0.30, 0.74), vec3(0.52, 0.15, 0.62));
        if (design5 < 0.5) c = five ? vec3(0.018, 0.018, 0.022) : white; // black and white, as everybody knows it
        else if (design5 < 1.5) { vec3 cream = vec3(0.90, 0.80, 0.58), orange = vec3(0.90, 0.24, 0.03); c = five ? orange : mix(cream, orange, ringB(off, 0.20, 0.03, px)); if (five) c = mix(c, cream, 1.0 - smoothstep(0.09 - px, 0.09 + px, off)); // training: orange and cream
        } else if (design5 < 2.5) { float worn = hashB(floor(p * 38.0)) * 0.5 + 0.5 * sin(p.x * 23.0 + sin(p.y * 31.0) * 2.0) * sin(p.z * 27.0); c = mix(vec3(0.27, 0.105, 0.035), vec3(0.42, 0.19, 0.07), id * 0.7 + 0.22 * worn); if (five) c *= 0.72; // old leather, sewn by hand
          float stitch = step(0.5, fract(turn * 9.0)) * ringB(edge, 0.036, 0.007, px * 0.5); c = mix(c, vec3(0.80, 0.66, 0.42), stitch * 0.85); gloss = 0.55;
        } else if (design5 < 3.5) { c = five ? white : tones[int(id * 4.999)]; if (!five) c = mix(c, white, ringB(off, 0.15, 0.014, px)); // every panel its own colour
        } else if (design5 < 4.5) { float w = p.y * 5.5 + 0.9 * sin(p.x * 4.0 + 1.0) + 0.9 * sin(p.z * 4.6), crest = abs(fract(w * 0.5) - 0.5) * 2.0, e = fwidth(w) + 0.02; c = mix(vec3(0.02, 0.13, 0.46), vec3(0.03, 0.46, 0.72), smoothstep(0.25, 0.8, crest)); c = mix(c, white, smoothstep(0.72 - e, 0.72 + e, crest)); // waves of blue on a grippy skin
          vec3 dots = fract(p * 26.0) - 0.5; c *= 1.0 - 0.10 * (1.0 - smoothstep(0.12, 0.34, length(dots))) * (1.0 - smoothstep(0.01, 0.05, px)); gloss = 0.36;
        } else if (design5 < 5.5) { vec3 red = vec3(0.66, 0.02, 0.035), gold = vec3(0.95, 0.60, 0.12); c = red; // feast days: peach blossom and gold stars
          if (five) { float star = cos(floor(0.5 + turn / 1.25664) * 1.25664 - turn) * off; c = mix(gold, red, smoothstep(0.10 - px, 0.10 + px, star + 0.0 * turn)); }
          else { float petal = 0.10 + 0.075 * sqrt(abs(cos(turn * 2.5))); c = mix(c, vec3(0.96, 0.52, 0.58), 1.0 - smoothstep(petal - px, petal + px, off)); c = mix(c, vec3(0.84, 0.20, 0.32), (1.0 - smoothstep(0.075 - px, 0.075 + px, off))); c = mix(c, gold, 1.0 - smoothstep(0.035 - px, 0.035 + px, off)); }
          c = mix(gold, c, smoothstep(0.026, 0.026 + px * 2.0, edge));
        } else { // the night sky, with stars that glow between golden seams
          float n1 = sin(p.x * 5.0 + sin(p.y * 7.0) * 1.4) * sin(p.z * 6.0 + p.x * 3.0); c = mix(vec3(0.035, 0.015, 0.15), vec3(0.24, 0.04, 0.42), smoothstep(-0.4, 0.8, n1)); vec3 cell = floor(p * 16.0); float star = step(0.90, hashB(cell)) * (1.0 - smoothstep(0.15, 0.42, length(fract(p * 16.0) - 0.5))); c += star; shine = vec3(0.7, 0.8, 1.0) * star * 0.9;
          float rim = 1.0 - smoothstep(0.03, 0.03 + px * 2.0, edge); c = mix(c, vec3(0.90, 0.58, 0.14), rim); shine += vec3(0.35, 0.20, 0.03) * rim; gloss = 0.3; }
        diffuseColor.rgb = c * mix(0.45, 1.0, seam) * (0.95 + 0.07 * leather);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, gloss, seam);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shine;')
      .replace('#include <normal_fragment_maps>', `{ float puff = smoothstep(0.0, 0.075, first - second); vec2 bump = vec2(dFdx(puff), dFdy(puff)); vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), r1 = cross(e1, normal), r2 = cross(normal, e0); float det = dot(e0, r1); normal = normalize(abs(det) * normal - sign(det) * (bump.x * r1 + bump.y * r2) * 0.006); }`);
  };
  m.customProgramCacheKey = () => (instanced ? 'balls' : 'ball'); return m;
}
let shape: BufferGeometry | null = null; const ballShape = () => (shape ??= new SphereGeometry(BALL, 40, 28));
/** One ball. */
export class Ball extends Mesh<BufferGeometry, MeshStandardMaterial> {
  private readonly design: { value: number };
  constructor(code: string) { const design = { value: designOf(code) }; super(ballShape(), ballMaterial(false, design)); this.design = design; this.castShadow = true; }
  set code(code: string) { this.design.value = designOf(code); }
  dispose() { this.material.dispose(); }
}
/** Many balls that lie still, on racks and in nets. */
export function ballPile(designs: readonly number[]): InstancedMesh<BufferGeometry, MeshStandardMaterial> {
  const g = new SphereGeometry(BALL, 20, 14); g.setAttribute('pattern', new InstancedBufferAttribute(new Float32Array(designs), 1)); const m = new InstancedMesh(g, ballMaterial(true, { value: 0 }), designs.length); m.castShadow = m.receiveShadow = true; return m;
}
