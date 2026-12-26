import { Color, DoubleSide, MeshStandardMaterial, type MeshStandardMaterialParameters, RepeatWrapping, type Texture, Vector2, type WebGLProgramParametersWithUniforms } from 'three';
import type { ClothFinish } from './pack';
import { lampLit } from '../world/night';
import { sharedTexture } from './skin';

/** Close people get every surface detail; people further away get the same light model without the fine textures. */
export type Finish = 'fine' | 'plain';
const tile = (name: string) => { const t = sharedTexture(name, false); t.wrapS = t.wrapT = RepeatWrapping; return t; };
type Shader = WebGLProgramParametersWithUniforms;
function material(key: string, p: MeshStandardMaterialParameters, change: (s: Shader) => void) {
  const m = new MeshStandardMaterial(p); m.onBeforeCompile = s => { change(s); lampLit(s); }; m.customProgramCacheKey = () => key; return m;
}
const FRAME = `mat3 surfaceFrame(vec3 p, vec3 n, vec2 uv) { vec3 q0 = dFdx(p), q1 = dFdy(p), a = cross(q1, n), b = cross(n, q0); vec2 s = dFdx(uv), t = dFdy(uv); vec3 T = a * s.x + b * t.x, B = a * s.y + b * t.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d); return mat3(T * k, B * k, n); }`;
const SIGNATURE = '(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight)';
const lightModel = (s: Shader, globals: string, body: string) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${globals}\nvoid RE_Direct_Own${SIGNATURE} {${body}}\n#undef RE_Direct\n#define RE_Direct RE_Direct_Own`); };

/**
 * Skin. Light that enters skin leaves again a little further on, mostly the red part, so shadows on skin have soft warm
 * edges and thin parts such as ears glow. An oily film on top gives a second, sharper highlight on nose, forehead and lips.
 */
export function skinMaterial(map: Texture, relief: string, finish: Finish): MeshStandardMaterial {
  const fine = finish === 'fine';
  return material(`skin-${finish}`, { map, roughness: 1 }, s => {
    s.uniforms.zones = { value: sharedTexture('skin_mask', false) };
    if (fine) { s.uniforms.relief = { value: sharedTexture(relief, false) }; s.uniforms.pores = { value: tile('tile_pores') }; }
    lightModel(s, `${FRAME}\nuniform sampler2D zones${fine ? ', relief, pores' : ''}; vec3 skinSmooth = vec3(0.0, 0.0, 1.0), skinZone = vec3(0.0); float skinShade = 1.0;`, `
      vec3 l = directLight.direction; float fine = dot(geometryNormal, l), broad = dot(skinSmooth, l);
      vec3 reach = vec3(0.17, 0.095, 0.075), n = mix(vec3(fine), vec3(broad), vec3(0.7, 0.45, 0.35)), glow = saturate((n + reach) / ((1.0 + reach) * (1.0 + reach * 0.6)));
      float behind = pow(saturate(dot(geometryViewDir, -normalize(l + skinSmooth * 0.45))), 3.0) * skinZone.g; glow += vec3(0.95, 0.22, 0.10) * behind * 0.55;
      reflectedLight.directDiffuse += glow * directLight.color * BRDF_Lambert(material.diffuseContribution) * mix(1.0, skinShade, 0.5);
      PhysicalMaterial film = material; film.roughness = max(0.16, material.roughness * 0.62);
      reflectedLight.directSpecular += saturate(fine) * directLight.color * skinShade * (0.62 * BRDF_GGX(l, geometryViewDir, geometryNormal, material) + (0.10 + 0.26 * skinZone.r) * BRDF_GGX(l, geometryViewDir, geometryNormal, film));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `skinZone = texture2D(zones, vMapUv).rgb;
        float blood = skinZone.g * 0.55, dark = 1.0 - smoothstep(0.05, 0.35, diffuseColor.g); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.80, 0.78), blood * (1.0 - 0.6 * dark));
        float roughnessFactor = mix(0.62, 0.40, skinZone.r);`)
      .replace('#include <normal_fragment_maps>', `skinSmooth = normal; ${fine ? `
        mat3 skinFrame = surfaceFrame(-vViewPosition, normal, vMapUv); vec3 folds = texture2D(relief, vMapUv).rgb; bool onHead = vMapUv.x > 0.63 && vMapUv.y > 0.145 && vMapUv.y < 0.82; float grain = onHead ? 17.0 : 42.0;
        vec2 bump = (folds.rg * 2.0 - 1.0) * 1.15 + (texture2D(pores, vMapUv * grain).rg * 2.0 - 1.0) * (0.06 + 0.22 * skinZone.b) + (texture2D(pores, vMapUv.yx * grain * 0.43).rg * 2.0 - 1.0) * 0.12 * skinZone.b;
        skinShade = 0.25 + 0.75 * folds.b; normal = normalize(skinFrame * vec3(bump, sqrt(max(0.05, 1.0 - dot(bump, bump))))); roughnessFactor = clamp(roughnessFactor + length(bump) * 0.12, 0.2, 1.0);` : ''}`)
      .replace('#include <aomap_fragment>', `float skinOcclusion = skinShade; reflectedLight.indirectDiffuse *= mix(vec3(1.0), pow(vec3(max(0.02, skinOcclusion)), vec3(0.95, 1.0, 1.02)), 0.75); reflectedLight.indirectSpecular *= skinOcclusion * (0.22 + 0.34 * skinZone.r);`);
  });
}

/** Eyeballs: a wet cornea over a darker, coloured iris, shaded by the eyelid above. */
export function eyeMaterial(iris: Color): MeshStandardMaterial {
  return material('eye', { map: sharedTexture('eyes'), roughness: 0.07, envMapIntensity: 1.4 }, s => {
    s.uniforms.irisColor = { value: iris };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 irisColor;')
      .replace('#include <roughnessmap_fragment>', `float redness = (diffuseColor.r - diffuseColor.b) / max(0.004, diffuseColor.r), light = dot(diffuseColor.rgb, vec3(0.4, 0.4, 0.2));
        float white = smoothstep(0.10, 0.30, light); vec3 irisShade = irisColor * (0.3 + light * 13.0) * step(0.002, light + 0.0021); irisShade = mix(vec3(0.004), irisShade, smoothstep(0.004, 0.02, light));
        diffuseColor.rgb = mix(irisShade, diffuseColor.rgb * vec3(0.80, 0.755, 0.735), white); float roughnessFactor = mix(0.05, 0.16, white);`)
      .replace('#include <aomap_fragment>', `float lift = (vec4(normal, 0.0) * viewMatrix).y, lid = 1.0 - 0.72 * smoothstep(0.08, 0.62, lift) - 0.25 * smoothstep(0.3, 0.8, -lift); float rim = 1.0 - 0.45 * smoothstep(0.35, 0.85, length(normal.xy));
        reflectedLight.directDiffuse *= lid * rim; reflectedLight.indirectDiffuse *= lid * rim; reflectedLight.indirectSpecular *= 0.35 + 0.65 * lid;`);
  });
}

/** Hair reflects light in two bands across the strands: one the colour of the light, one tinted by the hair. */
export function hairMaterial(name: string, color: Color, mean: number, soft: boolean): MeshStandardMaterial {
  return material(`hair-${soft}`, { map: sharedTexture(name), roughness: 0.82, side: DoubleSide, ...(soft ? { transparent: true, depthWrite: false, alphaTest: 0.03 } : { alphaTest: 0.42, alphaToCoverage: true }) }, s => {
    s.uniforms.hairColor = { value: color }; s.uniforms.hairMean = { value: mean };
    lightModel(s, `uniform vec3 hairColor; uniform float hairMean; varying vec3 vStrand; vec3 strand = vec3(0.0, 1.0, 0.0); float strandTone = 0.0;`, `
      vec3 l = directLight.direction, h = normalize(l + geometryViewDir); float n = dot(geometryNormal, l), lit = saturate((n + 0.35) / 1.45);
      vec3 near = normalize(strand + geometryNormal * (0.10 + strandTone * 0.22)), far = normalize(strand + geometryNormal * (-0.16 + strandTone * 0.22));
      float a = dot(near, h), b = dot(far, h), front = smoothstep(-0.25, 0.35, n), first = pow(max(0.0, 1.0 - a * a), 90.0) * 0.05, second = pow(max(0.0, 1.0 - b * b), 16.0) * (0.55 + strandTone);
      reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert(material.diffuseContribution) * 0.9;
      reflectedLight.directSpecular += front * directLight.color * (vec3(1.0, 0.96, 0.9) * first * (0.6 + strandTone) + (hairColor * 1.6 + 0.004) * second * 0.6) * 0.9;`);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strand; varying vec3 vStrand;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvStrand = normalMatrix * (skinMatrix * vec4(strand, 0.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float tone = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)) / hairMean; strandTone = clamp((tone - 0.8) * 0.7, -0.5, 0.45); diffuseColor.rgb = hairColor * clamp(0.3 + 0.7 * tone, 0.3, 1.45); float roughnessFactor = roughness;`)
      .replace('#include <normal_fragment_maps>', 'strand = normalize(vStrand + 1e-5); normal *= faceDirection; normal = normalize(normal + cross(strand, normal) * strandTone * 0.45);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= clamp(0.55 + 0.5 * strandTone, 0.3, 1.0); reflectedLight.indirectSpecular *= 0.10 + 0.12 * strandTone;');
  });
}

const ROUGH: Record<ClothFinish, number> = { cloth: 0.92, leather: 0.46, silk: 0.5, rubber: 0.34, shell: 0.22, straw: 0.8 };
/** Cloth in the hand: threads visible from close by, soft creases, and the bright rim that loose fibres give. Leather, plastic and straw have none of these. */
export function clothMaterial(map: string, normal: string | null | undefined, kind: ClothFinish, finish: Finish, tint?: string): MeshStandardMaterial {
  const fine = finish === 'fine', woven = kind === 'cloth' || kind === 'silk', threads = kind === 'silk' ? 0.12 : 0.55, folded = woven || kind === 'rubber', crease = normal ? 0.22 : 0.5;
  return material(`cloth-${kind}-${finish}-${!!normal}`, { map: sharedTexture(map), ...(tint && { color: tint }), normalMap: normal ? sharedTexture(normal, false) : null, normalScale: new Vector2(1.35, 1.35), roughness: ROUGH[kind], side: DoubleSide }, s => {
    if (!folded) return; if (fine) { s.uniforms.weave = { value: tile('tile_weave') }; s.uniforms.creases = { value: tile('tile_folds') }; }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${fine ? `uniform sampler2D weave, creases;\n${FRAME}` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${fine ? `
        vec3 thread = texture2D(weave, vMapUv * 26.0).rgb * 2.0 - 1.0; vec2 fold = texture2D(creases, vMapUv * 1.7).rg * 2.0 - 1.0; normal = normalize(surfaceFrame(-vViewPosition, normal, vMapUv) * vec3(thread.xy * ${threads.toFixed(2)} + fold * ${crease.toFixed(2)}, thread.z)); diffuseColor.rgb *= 0.88 + 0.16 * thread.z;` : ''}`)
      .replace('#include <aomap_fragment>', `float fuzz = ${kind === 'cloth' ? '1.0' : '0.25'} * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0); reflectedLight.indirectDiffuse *= 1.0 + 0.7 * fuzz; reflectedLight.directDiffuse *= 1.0 + 0.35 * fuzz; reflectedLight.indirectSpecular *= ${kind === 'cloth' ? '0.5' : '0.9'};`);
  });
}
