import { lampLit } from './night';
import { wetness } from './weather';
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';

/** Surface numbers stored per vertex. 0-13 are texture layers; the rest are computed in the shader. */
export const SURFACE = { asphalt: 0, sidewalk: 1, plaza: 2, grass: 3, brick: 4, plaster: 5, concrete: 6, roofTile: 7, tile: 8, wood: 9, bark: 10, ground: 11, marble: 12, painted: 13, plain: 14, glass: 15, metal: 16, farPunched: 17, farCurtain: 18, farStrip: 19, lamp: 20, screen: 21, oak: 22, paint: 23, carGlass: 24, display: 25 } as const;
export type Surface = (typeof SURFACE)[keyof typeof SURFACE];
const LAYERS = 14, METRES = [4, 2.4, 3, 3, 0.95, 3, 3.5, 2.2, 1.6, 2, 1.2, 4, 3, 3];

async function strip(url: string, color: boolean, anisotropy: number): Promise<DataArrayTexture> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ${url} (${response.status})`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' }), size = bitmap.width;
  const canvas = new OffscreenCanvas(size, bitmap.height), context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0); bitmap.close();
  const t = new DataArrayTexture(new Uint8Array(context.getImageData(0, 0, size, size * LAYERS).data.buffer), size, size, LAYERS);
  Object.assign(t, { format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, colorSpace: color ? SRGBColorSpace : NoColorSpace, needsUpdate: true });
  t.onUpdate = () => { t.image.data = null as never; };   // the GPU has it now; free the copy in main memory
  return t;
}

/** One material for streets and buildings: a whole building is a single draw call. */
export async function cityMaterial(anisotropy = 4): Promise<MeshStandardMaterial> {
  const [color, normal] = await Promise.all([strip('/assets/world/surface_color.webp', true, anisotropy), strip('/assets/world/surface_normal.webp', false, anisotropy)]);
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.onBeforeCompile = shader => {
    lampLit(shader); Object.assign(shader.uniforms, wetness);
    shader.uniforms.surfaceColor = { value: color }; shader.uniforms.surfaceNormal = { value: normal };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float surface;\nattribute vec2 metres;\nflat varying float vSurface;\nflat varying float vSeed;\nvarying vec2 vMetres;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSurface = surface; vMetres = metres;')
      .replace('#include <batching_vertex>', '#include <batching_vertex>\n#ifdef USE_BATCHING\nvSeed = floor(batchingMatrix[3].x + batchingMatrix[3].z * 7.0);\n#else\nvSeed = floor(modelMatrix[3].x + modelMatrix[3].z * 7.0);\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp sampler2DArray surfaceColor, surfaceNormal; uniform float wet, rainfall, rainTime; float puddle = 0.0, damp = 0.0; vec2 ripple = vec2(0.0);
      flat varying float vSurface, vSeed; varying vec2 vMetres;
      const float TILE[${LAYERS}] = float[${LAYERS}](${METRES.map(v => v.toFixed(2)).join(',')});
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float band(float x, float lo, float hi, float w) { return smoothstep(lo - w, lo + w, x) - smoothstep(hi - w, hi + w, x); }
      vec4 packed4 = vec4(0.5, 0.5, 0.8, 1.0); float glassy = 0.0; vec3 glow = vec3(0.0);
      vec3 lampTint(float id) { return id > 0.72 ? vec3(0.78, 0.90, 1.0) : id > 0.3 ? vec3(1.0, 0.74, 0.42) : vec3(1.0, 0.60, 0.28); }`)
      .replace('#include <map_fragment>', `
      int layer = int(vSurface + 0.5); bool pale = layer == 22; if (pale) layer = 9;   // indoor timber: the plank texture, lighter and less red
      vec2 dx = dFdx(vMetres), dy = dFdy(vMetres);
      if (layer < ${LAYERS}) {
        float s = 1.0 / TILE[layer]; vec3 at = vec3(vMetres * s, float(layer));
        vec3 texel = textureGrad(surfaceColor, at, dx * s, dy * s).rgb;
        // A second, larger sample breaks up visible repetition on wide surfaces.
        texel *= 0.72 + 0.28 * textureGrad(surfaceColor, vec3(vMetres.yx * s * 0.137, at.z), dx.yx * s * 0.137, dy.yx * s * 0.137).g / max(0.05, textureLod(surfaceColor, at, 8.0).g);
        if (pale) texel = mix(vec3(dot(texel, vec3(0.3, 0.6, 0.1))), texel, 0.45) * 3.6 + 0.06;
        diffuseColor.rgb *= texel; packed4 = textureGrad(surfaceNormal, at, dx * s, dy * s);
        // Age and use: nothing outdoors is evenly coloured. Rooms stay clean.
        if (indoors < 0.5) {
          vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; float upright = 1.0 - abs((vec4(normalize(vNormal), 0.0) * viewMatrix).y), wide = soft(here.xz * 0.23 + here.y * 0.31), sharp = 1.0 - smoothstep(0.006, 0.05, fwidth(here.x) + fwidth(here.z));
          if (layer == 0) { diffuseColor.rgb = min(diffuseColor.rgb * 2.4 + vec3(0.012, 0.011, 0.009), vec3(1.0));
            // Asphalt: worn pale areas, square repairs with a tar seam, and cracks.
            diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.34, 0.4, 0.26))) * vec3(1.05, 1.02, 0.98) * (0.98 + 0.42 * wide + 0.22 * soft(here.xz * vec2(0.9, 0.9)));
            vec2 cell = here.xz / vec2(9.0, 7.0), f = fract(cell); float id = hash21(floor(cell)), w = 0.18 + 0.2 * hash21(floor(cell) + 3.7);
            if (id > 0.86) { vec2 e = abs(f - 0.5); float edge = max(e.x - w, e.y - w * 0.7) * 8.0; diffuseColor.rgb *= mix(1.0, 0.74, step(edge, 0.0)) * (1.0 - 0.4 * (1.0 - smoothstep(0.02, 0.07, abs(edge))) * sharp); }
            float vein = abs(soft(here.xz * 0.55 + soft(here.xz * 2.1) * 0.7) - 0.5); diffuseColor.rgb *= 1.0 - 0.55 * (1.0 - smoothstep(0.004, 0.012, vein)) * smoothstep(0.5, 0.66, soft(here.zx * 0.09)) * sharp;
          } else if (layer == 3) {
            // Grass: dry and lush areas, clover, thinner patches.
            float fine = soft(here.xz * 1.7), lush = soft(here.zx * 0.07 + 9.0); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.72) * mix(vec3(1.02, 0.95, 0.76), vec3(0.78, 0.88, 0.70), smoothstep(0.2, 0.8, lush * 0.7 + wide * 0.3)) * (0.82 + 0.26 * fine);
          } else if (layer == 1 || layer == 2) {
            float spots = soft(here.xz * 3.1); diffuseColor.rgb *= (0.82 + 0.24 * wide) * (1.0 - 0.16 * smoothstep(0.62, 0.85, spots)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.03, 1.0, 0.95), 0.35);
          } else if (upright > 0.5 && (layer == 4 || layer == 5 || layer == 6 || layer == 13)) {
            // Walls: splashes and damp near the ground, rain streaks, sun-bleached areas.
            float along = vMetres.x, foot = 1.0 - smoothstep(0.1, 0.7 + 1.5 * soft(vec2(along * 0.9, 3.0)), here.y - 0.15), streak = 0.6 * smoothstep(0.5, 1.0, soft(vec2(along * 3.3, here.y * 0.16 + 5.0))) * smoothstep(0.35, 0.7, soft(vec2(along * 0.4, here.y * 0.12)));
            diffuseColor.rgb *= (0.93 + 0.12 * wide) * (1.0 - 0.24 * foot - 0.2 * streak); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.88, 0.74), foot * 0.8 + streak * 0.5);
          } else if (layer == 7) diffuseColor.rgb *= 0.78 + 0.36 * wide - 0.18 * smoothstep(0.55, 0.9, soft(vMetres * vec2(1.3, 0.4)));
          // Less sky reaches the foot of a wall.
          if (upright > 0.5) diffuseColor.rgb *= 0.80 + 0.20 * smoothstep(0.0, 3.2, here.y);
        }
        if (wet > 0.0 && indoors < 0.5 && layer != 3) {
          // Rain darkens stone, stands in shallow hollows and draws rings on them.
          vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; float flatness = smoothstep(0.75, 0.97, abs((vec4(normalize(vNormal), 0.0) * viewMatrix).y)); damp = wet * mix(0.35, 1.0, flatness);
          if (flatness > 0.5 && layer != 7) puddle = smoothstep(0.70 - 0.22 * wet, 0.80 - 0.2 * wet, soft(here.xz * 0.33) * 0.65 + soft(here.zx * 1.1 + 4.0) * 0.35) * wet * step(here.y, 1.0);
          diffuseColor.rgb *= 1.0 - (layer == 0 ? 0.42 : 0.34) * damp - 0.16 * puddle;
          float close = 1.0 - smoothstep(6.0, 22.0, length(vViewPosition)); if (rainfall > 0.02 && close > 0.0 && flatness > 0.5) for (int k = 0; k < 2; k++) {
            vec2 cell = here.xz * (k == 0 ? 2.1 : 3.3) + float(k) * 7.3, id = floor(cell), f = fract(cell) - 0.5; float start = hash21(id + float(k)), age = fract(rainTime * (0.9 + 0.5 * start) + start * 7.0), turn = hash21(id + floor(rainTime * (0.9 + 0.5 * start) + start * 7.0) * 0.37); if (turn > rainfall * 0.8) continue;
            vec2 at = f - (vec2(hash21(id + turn), hash21(id + turn + 2.0)) - 0.5) * 0.5; float d = length(at), ring = 1.0 - smoothstep(0.0, 0.05, abs(d - age * 0.42)); ripple += at / max(d, 0.01) * ring * (1.0 - age) * close * (0.25 + 0.75 * puddle);
          }
        }
      } else if (layer == 20) { glow = vec3(6.0, 4.9, 3.4);
      } else if (layer == 21 || layer == 23 || layer == 24) { glow = vec3(0.0);
      } else if (layer >= 17 && layer <= 19) {
        // Windows on distant buildings.
        vec3 shape = layer == 17 ? vec3(3.4, 0.27, 0.73) : layer == 18 ? vec3(1.6, 0.04, 0.96) : vec3(6.0, 0.03, 0.97);
        vec2 rise = layer == 17 ? vec2(0.28, 0.76) : layer == 18 ? vec2(0.24, 0.98) : vec2(0.32, 0.72);
        vec2 cell = vMetres / vec2(shape.x, 3.4), f = fract(cell), w = max(fwidth(cell), 0.001);
        float inside = band(f.x, shape.y, shape.z, w.x) * band(f.y, rise.x, rise.y, w.y);
        float average = (shape.z - shape.y) * (rise.y - rise.x);
        float blur = clamp(max(w.x, w.y) * 1.6 - 0.4, 0.0, 1.0); glassy = mix(inside, average, blur);
        // Rooms are wider than one curtain-wall pane, so light covers several panes at once.
        vec2 home = floor(vec2(layer == 18 ? cell.x * 0.45 : cell.x, cell.y)) + fract(vSeed * 0.137) * 61.0; float share = cell.y < 1.2 ? max(lit, 0.75) : lit, id = hash21(home + 5.3);
        glow = mix(lampTint(id) * step(hash21(home), share) * (0.35 + 0.65 * id), vec3(0.40, 0.29, 0.17) * share, smoothstep(0.75, 1.6, max(w.x * 0.45, w.y))) * glassy * 0.8;
        vec3 pane = mix(layer == 18 ? diffuseColor.rgb * 0.42 : vec3(0.035, 0.055, 0.075), vec3(0.20, 0.21, 0.20), step(0.8, hash21(floor(cell))) * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, pane, glassy);
      } else if (layer == 15 || layer == 25) {
        // Rooms behind the glass: the view ray is followed to the walls of an imagined room, so windows have depth.
        glassy = 1.0; vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), gn = normalize(cross(e0, e1)); vec3 a1 = cross(e1, gn), a0 = cross(gn, e0);
        vec3 T = a1 * dx.x + a0 * dy.x, B = a1 * dx.y + a0 * dy.y; vec3 v = normalize(-vViewPosition); vec3 ray = vec3(dot(v, normalize(T)), dot(v, normalize(B)), max(0.08, abs(dot(v, gn))));
        vec2 size = vec2(3.6, 3.4), cell = floor(vMetres / size), at = vMetres - cell * size; float deep = 3.2, id = hash21(cell);
        vec3 hit = vec3((ray.x > 0.0 ? size.x - at.x : -at.x) / (abs(ray.x) < 1e-3 ? 1e-3 : ray.x), (ray.y > 0.0 ? size.y - at.y : -at.y) / (abs(ray.y) < 1e-3 ? 1e-3 : ray.y), deep / ray.z); float t = min(hit.x, min(hit.y, hit.z)); vec3 p = vec3(at, 0.0) + ray * t;
        vec3 wall = mix(vec3(0.62, 0.55, 0.44), vec3(0.42, 0.50, 0.55), id), room = t == hit.z ? wall * (0.75 + 0.35 * step(0.55, hash21(floor(p.xy * 1.3) + cell))) : t == hit.x ? wall * 0.7 : ray.y > 0.0 ? vec3(0.85) + 1.6 * step(0.8, fract(p.x * 0.55)) * step(0.3, id) : vec3(0.30, 0.22, 0.16);
        // Shop windows show shelves of goods on the back and side walls.
        if (layer == 25 && t < 40.0 && ray.y * t + at.y < 2.9 && (t == hit.z || t == hit.x)) { vec2 w = vec2(t == hit.z ? p.x : p.z, p.y) * vec2(4.2, 2.1), g = floor(w), f = fract(w); float full = hash21(g + cell * 7.0); vec3 goods = 0.3 + 0.62 * vec3(hash21(g + 1.7), hash21(g + 4.1), hash21(g + 8.3)); goods = mix(vec3(dot(goods, vec3(0.33))), goods, 0.75); room = f.y < 0.09 ? vec3(0.30, 0.22, 0.15) : f.x > 0.1 && f.x < 0.9 && f.y < 0.35 + 0.5 * full && full > 0.12 ? goods : wall * 0.75; }
        float near = 1.0 - smoothstep(25.0, 60.0, length(vViewPosition)); 
        vec2 home = floor(vMetres / vec2(3.6, 3.4)) + fract(vSeed * 0.137) * 61.0; float on = step(hash21(home), vMetres.y < 4.0 ? max(lit, layer == 25 ? 0.93 : 0.75) : lit), tone = hash21(home + 5.3);
        // Some rooms have their curtains drawn.
        bool drawn = vMetres.y > 4.2 && hash21(cell + 9.1) > 0.7; if (drawn) { room = mix(vec3(0.74, 0.70, 0.62), vec3(0.52, 0.60, 0.62), step(0.5, id)) * (0.84 + 0.16 * sin(vMetres.x * 34.0 + 2.0 * sin(vMetres.x * 7.0))); p.z = 0.0; }
        glow = lampTint(tone) * on * (0.4 + 0.6 * tone) * mix(vec3(0.55), room * 1.5 * exp(-p.z * 0.1), near);
        diffuseColor.rgb = mix(diffuseColor.rgb, room * (drawn ? 0.62 : 0.34 + 0.5 * step(0.4, id) + (layer == 25 ? 0.75 : vMetres.y < 4.2 ? 0.2 : 0.0)) * exp(-p.z * 0.14) + diffuseColor.rgb * 0.3, near * 0.85);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = layer < 14 ? max(clamp(packed4.b, 0.25, 1.0), layer == 3 ? 1.0 : layer == 0 ? 0.82 : 0.0) : layer == 14 ? 0.6 : layer == 16 ? 0.38 : layer == 23 ? 0.24 : layer == 24 ? 0.08 : mix(0.8, 0.05, glassy); roughnessFactor = mix(roughnessFactor, layer == 0 ? 0.34 : 0.42, damp * 0.8); roughnessFactor = mix(roughnessFactor, 0.06, puddle);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = layer == 16 ? 0.55 : layer == 23 ? 0.18 : layer == 24 ? 0.35 : 0.45 * glassy;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow * (layer == 20 ? (indoors > 0.0 ? roomLamp * max(night, 0.55) : night) : night) + (layer == 21 ? diffuseColor.rgb * 0.9 : vec3(0.0));')
      .replace('#include <normal_fragment_maps>', `if (layer < 14) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
        vec3 T = q1p * dx.x + q0p * dy.x, B = q1p * dx.y + q0p * dy.y; float det = max(dot(T, T), dot(B, B)), k = det == 0.0 ? 0.0 : inversesqrt(det);
        vec2 bump = (packed4.rg * 2.0 - 1.0) * 0.85 * (1.0 - 0.94 * puddle) * (1.0 - 0.3 * damp) + ripple * 0.55;
        normal = normalize(T * bump.x * k + B * bump.y * k + normal * sqrt(max(0.05, 1.0 - dot(bump, bump))));
      }`);
  };
  return m;
}
