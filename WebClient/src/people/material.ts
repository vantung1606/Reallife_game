import { Color, CustomBlending, DoubleSide, FrontSide, MeshStandardMaterial, OneFactor, type Texture, Vector2, type WebGLProgramParametersWithUniforms, ZeroFactor } from 'three';
import { lampLit } from '../world/night';

/** Tone of somebody's skin and colour of their shirt; a tint of null leaves the shirt as it is. */
export interface Dress { skin: Color; tint: Color | null; /** How bright the shirt in the picture is on average. */ shirt: number }
/** Soft edges of hair decide how much of a point is covered, but the picture itself stays opaque: the page must not shine through. */
const SOLID = { blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;
const SIGNATURE = '(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight)';

/**
 * One material for skin, hair and clothes: the last channel of the picture tells them apart (0.5 skin, 0.75 shirt, 1 the rest,
 * less than 0.3 nothing). Light goes a little way into skin and comes out warmer, eyes are wet, cloth has a soft rim.
 */
export function personMaterial(map: Texture, relief: Texture | null, dress: Dress, head: boolean, loose = false): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, normalMap: relief, normalScale: new Vector2(0.9, 0.9), roughness: 1, side: head ? DoubleSide : FrontSide, ...(head && { alphaTest: 0.32, alphaToCoverage: true, ...SOLID }) }), uniforms = { skinTone: { value: dress.skin }, shirtTint: { value: dress.tint ?? new Color(1, 1, 1) }, shirtMix: { value: dress.tint ? 1 : 0 }, shirtMean: { value: Math.max(0.03, dress.shirt) }, /** From here on the picture holds loose strands of hair. */ strands: { value: loose ? 0.6667 : 2 } };
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shine; varying float vShine;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvShine = shine;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 skinTone, shirtTint; uniform float shirtMix, shirtMean, strands; varying float vShine; float skinPart = 0.0, shirtPart = 0.0, gloss = 0.32;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Person${SIGNATURE} {
          vec3 l = directLight.direction; float n = dot(geometryNormal, l), lit = saturate(n); vec3 reach = vec3(0.30, 0.13, 0.09), soft = saturate((vec3(n) + reach) / ((1.0 + reach) * (1.0 + reach * 0.5))), glow = mix(vec3(lit), soft, skinPart);
          reflectedLight.directDiffuse += glow * directLight.color * BRDF_Lambert(material.diffuseContribution); reflectedLight.directSpecular += lit * directLight.color * BRDF_GGX(l, geometryViewDir, geometryNormal, material) * ${head ? 'mix(mix(gloss, 0.75, skinPart), 1.0, vShine)' : 'mix(1.0, 0.75, skinPart)'};
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Person`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float kind = diffuseColor.a; skinPart = 1.0 - smoothstep(0.52, 0.64, kind); shirtPart = smoothstep(0.62, 0.70, kind) * (1.0 - smoothstep(0.82, 0.92, kind)); ${head ? 'skinPart *= step(0.4, kind);' : ''}
        diffuseColor.rgb *= mix(vec3(1.0), skinTone, skinPart); float shade = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / shirtMean; diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(0.92), shirtTint * clamp(shade, 0.12, 1.7)), shirtPart * shirtMix); ${head ? `
        // Dark brown eyes, whites in the shade of the lids.
        float seen = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)), white = smoothstep(0.24, 0.46, seen); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.24, 0.13) * seen * 1.1, diffuseColor.rgb * vec3(0.70, 0.67, 0.66), white), vShine);` : 'diffuseColor.a = 1.0;'}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>${head ? '\nif (vMapUv.x > strands) { normal *= faceDirection; nonPerturbedNormal = normal; gloss = 0.07; }' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(${head ? '0.52' : '0.88'}, 0.50, skinPart), 0.12, vShine);`)
      .replace('#include <aomap_fragment>', `float rim = (1.0 - skinPart) * (1.0 - vShine) * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0); reflectedLight.indirectDiffuse *= 1.0 + 0.45 * rim; reflectedLight.indirectSpecular *= mix(${head ? 'mix(gloss * 0.65, 0.45, skinPart)' : '0.45'}, 0.6, vShine);`);
    lampLit(s);
  };
  m.customProgramCacheKey = () => `person-${head}`; return m;
}
