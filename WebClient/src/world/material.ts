import { load } from '../net/files';
import { lampLit } from './night';
import { wetness } from './weather';
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';

/** Surface numbers stored per vertex. 0-13 are texture layers; the rest are computed in the shader. */
export const SURFACE = { asphalt: 0, sidewalk: 1, plaza: 2, grass: 3, brick: 4, plaster: 5, concrete: 6, roofTile: 7, tile: 8, wood: 9, bark: 10, ground: 11, marble: 12, painted: 13, plain: 14, glass: 15, metal: 16, farPunched: 17, farCurtain: 18, farStrip: 19, lamp: 20, screen: 21, oak: 22, paint: 23, carGlass: 24, display: 25 } as const;
export type Surface = (typeof SURFACE)[keyof typeof SURFACE];
const LAYERS = 14, METRES = [4, 2.4, 3, 3, 0.95, 3, 3.5, 2.2, 1.6, 2, 1.2, 4, 3, 3];

async function strip(url: string, color: boolean, anisotropy: number): Promise<DataArrayTexture> {
  const response = await load(url);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' }), size = bitmap.width;
  const canvas = new OffscreenCanvas(size, bitmap.height), context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0); bitmap.close();
  const t = new DataArrayTexture(new Uint8Array(context.getImageData(0, 0, size, size * LAYERS).data.buffer), size, size, LAYERS);
  Object.assign(t, { format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, colorSpace: color ? SRGBColorSpace : NoColorSpace, needsUpdate: true });
  t.onUpdate = () => { t.image.data = null as never; };   // the GPU has it now; free the copy in main memory
  return t;
}

/** One material for streets and buildings: a whole building is a single draw call. */
export async function cityMaterial(anisotropy = 4, plain = false): Promise<MeshStandardMaterial> {
  const [color, normal] = await Promise.all([strip('/assets/world/surface_color.webp', true, anisotropy), strip('/assets/world/surface_normal.webp', false, anisotropy)]);
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 });
  // Without a name of its own three compares the whole text below, several times for every picture.
  m.customProgramCacheKey = () => (plain ? 'city-plain' : 'city');
  m.onBeforeCompile = shader => {
    if (plain) shader.fragmentShader = `#define PLAIN\n${shader.fragmentShader}`; lampLit(shader); Object.assign(shader.uniforms, wetness);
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
      /** Soft hills between 0 and 1, without the squares that noise from a grid shows when seen from above. */
      float hills(vec2 p) { return 0.5 + 0.26 * sin(p.x * 0.115 + 1.8 * sin(p.y * 0.071 + 0.6)) + 0.24 * sin(p.y * 0.133 + 1.6 * sin(p.x * 0.087 + 2.1)); }
      /** Plump paving stones in rows: their colour, and the seams between them while they are close enough to be seen. */
      vec3 pavers(vec2 p, float size, float px) {
        vec2 q = p / size; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 id = floor(q), f = abs(fract(q) - 0.5); float pick = hash21(id + 3.1), near = 1.0 - smoothstep(0.12, 0.42, px / size);
        vec3 stone = pick < 0.42 ? vec3(0.93, 0.80, 0.64) : pick < 0.70 ? vec3(0.95, 0.74, 0.60) : pick < 0.90 ? vec3(0.93, 0.71, 0.70) : vec3(0.76, 0.84, 0.72);
        vec2 e = max(f - 0.30, 0.0); float d = length(e) - 0.155, w = max(px / size, 0.012); float seam = smoothstep(-w, w, d); stone *= 1.03 - 0.10 * smoothstep(-0.10, 0.0, d);
        return 0.84 * mix(vec3(0.90, 0.745, 0.635), mix(stone, vec3(0.74, 0.58, 0.50), seam), near); }
      /** The ground in the open: lawn, street, pavement, earth. */
      vec3 sweetGround(int layer, vec2 p, float grain, float px, float dark) {
        float h = hills(p);
        if (layer == 3) {
          float calm = 1.0 - 0.75 * smoothstep(0.08, 0.5, px); vec3 lawn = mix(vec3(0.245, 0.435, 0.185), vec3(0.355, 0.52, 0.215), 0.5 + (smoothstep(0.30, 0.70, h) - 0.5) * calm);
          #ifndef PLAIN
          lawn = mix(lawn, vec3(0.42, 0.575, 0.28), 0.38 * calm * smoothstep(0.62, 0.74, hills(p * 2.3 + 31.0)));
          #endif
          lawn *= 0.90 + 0.22 * grain; lawn *= mix(vec3(1.0), vec3(0.98, 1.16, 1.42), dark);   // mint after sunset, not olive
          float near = 1.0 - smoothstep(0.018, 0.075, px); if (near > 0.0) {
            // Small flowers with five petals, a few in every handful of metres.
            vec2 q = p / 1.35, id = floor(q); float pick = hash21(id + 7.7); if (pick < 0.30) { vec2 at = (fract(q) - 0.5 - (vec2(hash21(id + 1.3), hash21(id + 5.9)) - 0.5) * 0.55) * 1.35; float r = length(at), a = atan(at.y, at.x) + pick * 40.0, edge = 0.10 + 0.04 * cos(a * 5.0), w = max(px, 0.004);
              vec3 petal = pick < 0.13 ? vec3(1.0, 0.95, 0.90) : pick < 0.22 ? vec3(1.0, 0.55, 0.66) : vec3(1.0, 0.80, 0.30); lawn = mix(lawn, petal, near * (1.0 - smoothstep(edge - w, edge + w, r))); lawn = mix(lawn, vec3(1.0, 0.66, 0.16), near * (1.0 - smoothstep(0.042 - w, 0.042 + w, r))); } }
          return lawn; }
        if (layer == 0) {
          vec3 street = mix(vec3(0.335, 0.285, 0.345), vec3(0.375, 0.32, 0.375), h) * (0.93 + 0.14 * grain) * (1.0 + 0.22 * dark); float near = 1.0 - smoothstep(0.012, 0.05, px);
          if (near > 0.0) { vec2 q = p / 0.55, id = floor(q); float pick = hash21(id + 2.9); vec2 at = fract(q) - 0.5 - (vec2(hash21(id + 8.1), hash21(id + 4.7)) - 0.5) * 0.6; if (pick < 0.3) street = mix(street, vec3(0.52, 0.45, 0.52), near * 0.55 * (1.0 - smoothstep(0.05, 0.08, length(at)))); }
          return street; }
        if (layer == 11) { vec3 earth = mix(vec3(0.66, 0.47, 0.29), vec3(0.75, 0.57, 0.37), h) * (0.90 + 0.2 * grain); return earth; }
        return pavers(p, layer == 1 ? 0.95 : 1.7, px); }
      vec4 packed4 = vec4(0.5, 0.5, 0.8, 1.0); float glassy = 0.0; vec3 glow = vec3(0.0);
      vec3 lampTint(float id) { return id > 0.86 ? vec3(1.0, 0.80, 0.78) : id > 0.3 ? vec3(1.0, 0.68, 0.32) : vec3(1.0, 0.56, 0.24); }`)
      .replace('#include <map_fragment>', `
      int layer = int(vSurface + 0.5); bool pale = layer == 22, open = false; if (pale) layer = 9;   // painted timber: the planks without their own brown
      vec2 dx = dFdx(vMetres), dy = dFdy(vMetres);
      if (layer < ${LAYERS}) {
        float s = 1.0 / TILE[layer]; vec3 at = vec3(vMetres * s, float(layer));
        vec3 texel = textureGrad(surfaceColor, at, dx * s, dy * s).rgb;
        if (pale) texel = mix(vec3(dot(texel, vec3(0.3, 0.6, 0.1))), texel, 0.25) * 2.35 + 0.08;
        vec3 corner = diffuseColor.rgb; diffuseColor.rgb *= texel;
        // Streets like biscuit and pavements like cream: only a little of the grain is left. Rooms keep their own floors.
        if (indoors < 0.5 && (layer < 3 || layer == 6)) { float grain = dot(texel, vec3(0.3, 0.6, 0.1)); vec3 tint = diffuseColor.rgb / max(texel, vec3(0.02)); diffuseColor.rgb = tint * (layer == 0 ? vec3(0.43, 0.36, 0.32) * (0.62 + 1.25 * grain) : mix(texel, vec3(0.96, 0.80, 0.62) * (0.62 + 0.62 * grain), 0.85)); }
        if (indoors < 0.5 && (layer < 4 || layer == 11) && abs((vec4(normalize(vNormal), 0.0) * viewMatrix).y) > 0.85) {
          // Lying flat under the sky. The colour of the corner still counts, only the photograph of the stone is gone.
          open = true; vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; vec2 stepx = vec2(dFdx(here.x), dFdx(here.z)), stepy = vec2(dFdy(here.x), dFdy(here.z)); float grain = clamp(dot(texel, vec3(0.3, 0.6, 0.1)) * 1.6, 0.0, 1.0);
          diffuseColor.rgb = corner * sweetGround(layer, here.xz, grain, sqrt(length(stepx) * length(stepy)), night);
        }
        #ifndef PLAIN
        packed4 = textureGrad(surfaceNormal, at, dx * s, dy * s);
        #endif
        #ifndef PLAIN
        if (indoors < 0.5 && !open) {
          // Broad washes of colour, as if the ground had been painted with a big brush, and walls that darken softly towards the earth.
          vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; float wide = soft(here.xz * 0.13) * 0.65 + soft(here.zx * 0.41 + 9.0) * 0.35;
          if (layer == 3) diffuseColor.rgb *= mix(vec3(0.88, 1.0, 0.92), vec3(1.2, 1.12, 0.96), smoothstep(0.2, 0.8, wide));
          else if (layer < 3 || layer == 11) diffuseColor.rgb *= 0.93 + 0.13 * wide;
          else if (abs((vec4(normalize(vNormal), 0.0) * viewMatrix).y) < 0.5) diffuseColor.rgb *= mix(vec3(0.93, 0.85, 0.86), vec3(1.0), smoothstep(0.1, 1.5, here.y));
        }
        #endif
        if (wet > 0.0 && indoors < 0.5 && layer != 3) {
          // Rain darkens stone, stands in shallow hollows and draws rings on them.
          vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; float flatness = smoothstep(0.75, 0.97, abs((vec4(normalize(vNormal), 0.0) * viewMatrix).y)); damp = wet * mix(0.35, 1.0, flatness);
          if (flatness > 0.5 && layer != 7) puddle = smoothstep(0.70 - 0.22 * wet, 0.80 - 0.2 * wet, soft(here.xz * 0.33) * 0.65 + soft(here.zx * 1.1 + 4.0) * 0.35) * wet * step(here.y, 1.0) * (1.0 - smoothstep(18.0, 50.0, length(vViewPosition)));   // from afar they were only stains
          diffuseColor.rgb *= 1.0 - (open ? 0.16 : layer == 0 ? 0.42 : 0.34) * damp - 0.16 * puddle;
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
        if (layer == 17) { float side = (f.x - 0.5) / 0.23; rise.y += 0.03 - 0.13 * min(1.0, side * side); }   // round heads
        float inside = band(f.x, shape.y, shape.z, w.x) * band(f.y, rise.x, rise.y, w.y);
        float average = (shape.z - shape.y) * (rise.y - rise.x);
        float blur = clamp(max(w.x, w.y) * 1.6 - 0.4, 0.0, 1.0); glassy = mix(inside, average, blur);
        // Rooms are wider than one curtain-wall pane, so light covers several panes at once.
        vec2 home = floor(vec2(layer == 18 ? cell.x * 0.45 : cell.x, cell.y)) + fract(vSeed * 0.137) * 61.0; float share = cell.y < 1.2 ? max(lit, 0.75) : lit, id = hash21(home + 5.3);
        glow = mix(lampTint(id) * step(hash21(home), share) * (0.35 + 0.65 * id), vec3(0.40, 0.29, 0.17) * share, smoothstep(0.75, 1.6, max(w.x * 0.45, w.y))) * glassy * 0.8;
        vec3 pane = mix(vec3(0.55, 0.78, 0.88), vec3(0.95, 0.82, 0.62), step(0.8, hash21(floor(cell))) * 0.6) * (0.85 + 0.3 * f.y);
        // A cream frame round every window, its top rounded.
        vec2 mid = vec2((shape.y + shape.z) * 0.5, (rise.x + rise.y) * 0.5), reach = vec2(shape.z - shape.y, rise.y - rise.x) * 0.5 + (layer == 17 ? 0.045 : 0.02); float frame = (1.0 - smoothstep(reach.x - w.x, reach.x + w.x, abs(f.x - mid.x))) * (1.0 - smoothstep(reach.y - w.y, reach.y + w.y, abs(f.y - mid.y)));
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(1.0, 0.92, 0.77), frame * (1.0 - blur)), pane, glassy);
      } else if (layer == 15 || layer == 25) {
        // Rooms behind the glass: the view ray is followed to the walls of an imagined room, so windows have depth.
        glassy = 1.0; vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), gn = normalize(cross(e0, e1)); vec3 a1 = cross(e1, gn), a0 = cross(gn, e0);
        vec3 T = a1 * dx.x + a0 * dy.x, B = a1 * dx.y + a0 * dy.y; vec3 v = normalize(-vViewPosition); vec3 ray = vec3(dot(v, normalize(T)), dot(v, normalize(B)), max(0.08, abs(dot(v, gn))));
        vec2 size = vec2(3.6, 3.4), cell = floor(vMetres / size), at = vMetres - cell * size; float deep = 3.2, id = hash21(cell);
        vec3 hit = vec3((ray.x > 0.0 ? size.x - at.x : -at.x) / (abs(ray.x) < 1e-3 ? (ray.x > 0.0 ? 1e-3 : -1e-3) : ray.x), (ray.y > 0.0 ? size.y - at.y : -at.y) / (abs(ray.y) < 1e-3 ? (ray.y > 0.0 ? 1e-3 : -1e-3) : ray.y), deep / ray.z); float t = min(hit.x, min(hit.y, hit.z)); vec3 p = vec3(at, 0.0) + ray * t;
        vec3 wall = mix(vec3(0.92, 0.74, 0.55), vec3(0.62, 0.78, 0.80), id), room = t == hit.z ? wall * (0.75 + 0.35 * step(0.55, hash21(floor(p.xy * 1.3) + cell))) : t == hit.x ? wall * 0.7 : ray.y > 0.0 ? vec3(0.95, 0.88, 0.76) : vec3(0.52, 0.34, 0.21);
        // Shop windows show shelves of goods on the back and side walls.
        if (layer == 25 && t < 40.0 && ray.y * t + at.y < 2.9 && (t == hit.z || t == hit.x)) { vec2 w = vec2(t == hit.z ? p.x : p.z, p.y) * vec2(4.2, 2.1), g = floor(w), f = fract(w); float full = hash21(g + cell * 7.0); vec3 goods = 0.42 + 0.56 * vec3(hash21(g + 1.7), hash21(g + 4.1), hash21(g + 8.3)); goods = mix(vec3(dot(goods, vec3(0.33))), goods, 0.9); room = f.y < 0.09 ? vec3(0.55, 0.36, 0.22) : f.x > 0.1 && f.x < 0.9 && f.y < 0.35 + 0.5 * full && full > 0.12 ? goods : wall * 0.75; }
        float near = 1.0 - smoothstep(25.0, 60.0, length(vViewPosition)); 
        vec2 home = floor(vMetres / vec2(3.6, 3.4)) + fract(vSeed * 0.137) * 61.0; float on = step(hash21(home), vMetres.y < 4.0 ? max(lit, layer == 25 ? 0.93 : 0.75) : lit), tone = hash21(home + 5.3);
        // Some rooms have their curtains drawn.
        bool drawn = vMetres.y > 4.2 && hash21(cell + 9.1) > 0.7; if (drawn) { room = mix(vec3(0.98, 0.86, 0.72), vec3(0.95, 0.66, 0.60), step(0.5, id)) * (0.84 + 0.16 * sin(vMetres.x * 34.0 + 2.0 * sin(vMetres.x * 7.0))); p.z = 0.0; }
        glow = lampTint(tone) * on * (0.4 + 0.6 * tone) * mix(vec3(0.55), room * 1.5 * exp(-p.z * 0.1), near);
        diffuseColor.rgb = mix(diffuseColor.rgb, room * (drawn ? 0.75 : 0.55) * exp(-p.z * 0.14) + diffuseColor.rgb * (layer == 25 ? 0.35 : 0.62), near * 0.85);
        // A drawn highlight: two slanting strokes, as in a picture book.
        float slant = fract((vMetres.x + vMetres.y * 0.6) * 0.42 + id); diffuseColor.rgb += (band(slant, 0.10, 0.22, 0.012) + 0.6 * band(slant, 0.27, 0.31, 0.012)) * vec3(0.20, 0.22, 0.22) * near;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = layer < 14 ? packed4.b : layer == 14 ? 0.68 : layer == 16 ? 0.34 : layer == 23 ? 0.18 : layer == 24 ? 0.08 : mix(0.75, 0.05, glassy); roughnessFactor = mix(roughnessFactor, layer == 0 ? 0.34 : 0.42, damp * 0.8); roughnessFactor = mix(roughnessFactor, 0.06, puddle);')
      .replace('#include <metalnessmap_fragment>', '\n#ifdef PLAIN\nfloat metalnessFactor = 0.0;\n#else\nfloat metalnessFactor = layer == 16 ? 0.42 : layer == 23 ? 0.12 : layer == 24 ? 0.28 : 0.35 * glassy;\n#endif')
      // Light from the sky without mirroring it: the dearest part of a surface on a weak graphics chip.
      .replace('#include <lights_fragment_maps>', plain ? '#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)\nirradiance += getIBLIrradiance(geometryNormal);\n#endif' : '#include <lights_fragment_maps>')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow * (layer == 20 ? (indoors > 0.5 ? roomLamp * max(night, 0.65) : night) : night) + (layer == 21 ? diffuseColor.rgb * 0.95 : vec3(0.0));')
      .replace('#include <normal_fragment_maps>', `
      #ifndef PLAIN
      if (layer < 14) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
        vec3 T = q1p * dx.x + q0p * dy.x, B = q1p * dx.y + q0p * dy.y; float det = max(dot(T, T), dot(B, B)), k = det == 0.0 ? 0.0 : inversesqrt(det);
        vec2 bump = (packed4.rg * 2.0 - 1.0) * (open ? 0.28 : 0.8) * (1.0 - 0.94 * puddle) * (1.0 - 0.3 * damp) + ripple * 0.55;
        normal = normalize(T * bump.x * k + B * bump.y * k + normal * sqrt(max(0.05, 1.0 - dot(bump, bump))));
      }
      #endif`);
  };
  return m;
}
