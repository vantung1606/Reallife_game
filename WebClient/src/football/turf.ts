import { BufferAttribute, BufferGeometry, MeshStandardMaterial, Vector4 } from 'three';
import { Grass } from '../world/grass';
import { lampLit } from '../world/night';
import { PITCH, type Sports } from './field';

const { Length: L, Width: W, Goal: G, Area: A, Spot: S, Circle: C, Corner: K, FenceX: FX, FenceZ: FZ } = PITCH;
/** Feet on the pitch that is being played on: x, z, size and height over the ground. They throw a soft shade, and four more under the floodlights. */
export const SHADES = 12, shades = { value: Array.from({ length: SHADES }, () => new Vector4(0, 0, 0, 0)) };

/** The artificial grass: stripes of the roller, single fibres, rubber between them and the white lines, all worked out where they are seen so that nothing repeats or blurs. */
export function turfMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#fff', roughness: 0.95, envMapIntensity: 0.55 });
  m.onBeforeCompile = s => {
    lampLit(s); Object.assign(s.uniforms, { shades });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 place; varying vec2 vPlace, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place; vOn = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 shades[${SHADES}]; varying vec2 vPlace, vOn; float fibre = 0.0, chalk = 0.0, bare = 0.0;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float strip(float d, float w) { return 1.0 - smoothstep(0.045 - w, 0.045 + w, abs(d)); }
      float lines(vec2 p) {
        vec2 q = abs(p); float w = max(0.007, length(fwidth(p)) * 0.75), out1 = max(q.x - ${L.toFixed(1)}, q.y - ${W.toFixed(1)}), v = strip(out1, w);
        if (out1 < 0.1) {
          v = max(v, strip(p.x, w)); v = max(v, strip(length(p) - ${C.toFixed(1)}, w)); v = max(v, 1.0 - smoothstep(0.11 - w, 0.11 + w, length(p)));
          vec2 g = vec2(${L.toFixed(1)} - q.x, max(0.0, q.y - ${G.toFixed(2)})); v = max(v, strip(length(g) - ${A.toFixed(1)}, w)); v = max(v, 1.0 - smoothstep(0.1 - w, 0.1 + w, length(vec2(${L.toFixed(1)} - q.x - ${S.toFixed(1)}, q.y))));
          v = max(v, strip(length(vec2(${L.toFixed(1)} - q.x, ${W.toFixed(1)} - q.y)) - ${K.toFixed(2)}, w));
        }
        return v;
      }`)
      .replace('#include <map_fragment>', `{
        float px = length(fwidth(vPlace)), near = 1.0 - smoothstep(0.004, 0.03, px), mid = 1.0 - smoothstep(0.03, 0.16, px);
        // The fibres lie one way in one stripe and the other way in the next.
        float lane = vPlace.x / 2.5 + 0.5, w = max(0.02, px * 0.5), roll = smoothstep(0.5 - w, 0.5 + w, abs(fract(lane * 0.5) - 0.5) * 2.0), inside = 1.0 - smoothstep(-0.05, 0.05, max(abs(vPlace.x) - ${(L + 0.35).toFixed(2)}, abs(vPlace.y) - ${(W + 0.35).toFixed(2)}));
        float broad = cloud(vPlace * 0.35) * 0.6 + cloud(vPlace.yx * 1.1 + 7.0) * 0.4;
        vec3 deep = vec3(0.105, 0.285, 0.085), fresh = vec3(0.205, 0.430, 0.115), c = mix(deep, fresh, roll * 0.62 + 0.38 * broad);
        c = mix(mix(vec3(0.060, 0.225, 0.150), vec3(0.090, 0.290, 0.170), broad), c, inside);
        // Tufts, then single fibres.
        vec2 lean = vec2(roll > 0.5 ? 0.35 : -0.35, 1.0), a = vec2(vPlace.x + vPlace.y * lean.x, vPlace.y); fibre = cloud(a * vec2(58.0, 19.0)) * 0.55 + cloud(a * vec2(150.0, 46.0) + 3.0) * 0.45; float clump = cloud(vPlace * 9.0);
        c *= mix(1.0, 0.52 + 0.95 * fibre, near) * mix(1.0, 0.84 + 0.32 * clump, mid);
        c = mix(c, c * vec3(1.45, 1.30, 0.75), step(0.86, hash(floor(a * vec2(75.0, 24.0)))) * 0.5 * near);
        // Worn a little before the goals and in the middle; there the rubber shows.
        vec2 mouth = vec2((${L.toFixed(1)} - 1.6 - abs(vPlace.x)) / 2.6, vPlace.y / 2.3); bare = (exp(-dot(mouth, mouth)) * 0.75 + 0.45 * exp(-dot(vPlace, vPlace) * 0.6)) * (0.5 + 0.5 * broad);
        c = mix(c, vec3(0.165, 0.250, 0.110) * (0.8 + 0.4 * clump), bare * 0.55); float grain = step(0.955 - bare * 0.10, hash(floor(vPlace * 85.0))) * near; c = mix(c, vec3(0.018, 0.018, 0.022), grain * 0.75);
        chalk = lines(vPlace); c = mix(c, vec3(0.86, 0.88, 0.84) * mix(1.0, 0.72 + 0.42 * fibre, near), chalk * 0.96); diffuseColor.rgb = c;
      }`)
      .replace('#include <normal_fragment_maps>', `{ float fade = 1.0 - smoothstep(0.003, 0.02, length(fwidth(vPlace))); vec2 bump = vec2(dFdx(fibre), dFdy(fibre)); vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), r1 = cross(e1, normal), r2 = cross(normal, e0); float det = dot(e0, r1); vec3 grad = sign(det) * (bump.x * r1 + bump.y * r2); normal = normalize(abs(det) * normal - grad * 0.011 * fade); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= 0.10; reflectedLight.indirectSpecular *= 0.12;
        { float shade = 1.0, lit4 = max(floodPower.x, floodPower.y) * night; for (int k = 0; k < ${SHADES}; k++) { vec4 f = shades[k]; if (f.z <= 0.0) continue; vec2 d = vOn - f.xy; float far = dot(d, d); if (far > 9.0) continue;
            float low = 1.0 / (1.0 + f.w * 2.2); shade *= 1.0 - 0.55 * low * exp(-far / (f.z * f.z * (1.0 + f.w * 1.5)));
            // Four lamps, four long shades that point away from them.
            if (lit4 > 0.05) for (int j = 0; j < 4; j++) { vec2 way = normalize(vec2(j < 2 ? 1.0 : -1.0, j == 0 || j == 2 ? 0.62 : -0.62)), from = d - way * f.w * 0.8; float along = clamp(dot(from, way), 0.0, f.z * 4.2), t = along / (f.z * 4.2), aside = length(from - way * along); shade *= 1.0 - 0.17 * lit4 * (1.0 - t) * (1.0 - smoothstep(f.z * 0.45, f.z * (0.85 + t), aside)); }
          } reflectedLight.directDiffuse *= shade; reflectedLight.indirectDiffuse *= shade; }`);
  };
  m.customProgramCacheKey = () => 'turf'; return m;
}
/** Both pitches in one shape, up to the foot of the fence. */
export function turfShape(s: Sports, y: number): BufferGeometry {
  const p: number[] = [], n: number[] = [], place: number[] = [], index: number[] = [];
  for (const [x, z] of s.pitches) { const first = p.length / 3; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { p.push(x + a * FX, y, z + b * FZ); n.push(0, 1, 0); place.push(a * FX, b * FZ); } index.push(first, first + 1, first + 2, first, first + 2, first + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('place', new BufferAttribute(new Float32Array(place), 2)); g.setIndex(index); return g;
}

/** Whether a white line is here, for the fibres that stand up near the eye. */
export function onLine(x: number, z: number): boolean {
  const a = Math.abs(x), b = Math.abs(z), w = 0.09, hit = (d: number) => Math.abs(d) < w; if (a > L + w || b > W + w) return false; if (hit(a - L) || hit(b - W) || hit(x)) return true; const r = Math.hypot(x, z);
  return hit(r - C) || r < 0.15 || hit(Math.hypot(L - a, Math.max(0, b - G)) - A) || Math.hypot(L - a - S, b) < 0.14 || hit(Math.hypot(L - a, W - b) - K);
}
/** Fibres that stand up around the eye. */
export function fibres(s: Sports, y: number, density: number): Grass {
  return new Grass({ around: (x, z, reach) => { const near = s.pitches.find(([px, pz]) => Math.abs(x - px) < FX + reach && Math.abs(z - pz) < FZ + reach); return near ? (px, pz) => { const a = px - near[0], b = pz - near[1]; return Math.abs(a) < FX - 0.15 && Math.abs(b) < FZ - 0.15 && !onLine(a, b) ? y : -1; } : null; } }, density, { cell: 0.2, reach: 6.5, wide: 0.85, tall: 0.5, color: '#5f9a3c' });
}
