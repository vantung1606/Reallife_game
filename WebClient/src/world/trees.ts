import { BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, type IUniform, MeshStandardMaterial } from 'three';
import { part, type Shape } from '../people/parts';
import { lampLit } from './night';
import { breeze } from './weather';

/** The trees of the city, shaped by Tools/art/chibi/trees.mjs: a round shade tree, a tall one, a flamboyant, and the palm. */
export const TREES = ['cay_xanh', 'cay_cao', 'cay_phuong', 'cay_dua'] as const;
/** Metres in a unit of the files; as in trees.mjs. */
const SCALE = 4;
/** What a corner belongs to: the slots of trees.mjs; 0 is leaves. */
const BARK = 1, BLOSSOM = 2;
/** Colours in the shade and in the light. Blossom is white here: each tree picks its own colour. */
const PAINT: Readonly<Record<(typeof TREES)[number], readonly [shade: string, light: string][]>> = {
  cay_xanh: [['#7dbd74', '#c4e694'], ['#a87a58', '#d8ad84']],
  cay_cao: [['#6cb58c', '#b4e3a2'], ['#a3775a', '#d2a883']],
  cay_phuong: [['#7bbd72', '#bde48c'], ['#a87a5a', '#d8ae88'], ['#ecd4d0', '#ffffff']],
  cay_dua: [['#62a957', '#bfe07a'], ['#a08261', '#d9be96'], ['#ffffff', '#ffffff'], ['#6d8f3a', '#b7c95a']]
};

/** One tree as one mesh, in metres: colour with the light that reaches each corner, and how much it moves with the wind. */
export function treeShape(shape: Shape, paint: readonly (readonly [string, string])[], round = false): BufferGeometry {
  const n = shape.points, position = new Float32Array(n * 3), normal = new Int8Array(n * 4), color = new Float32Array(n * 3), kind = new Float32Array(n); let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) if (shape.what[i * 2 + 1] !== BARK) { const y = shape.position[i * 3 + 1]; low = Math.min(low, y); high = Math.max(high, y); }
  const both = paint.map(([a, b]) => [new Color(a), new Color(b)] as const), c = new Color();
  for (let i = 0; i < n; i++) {
    const slot = shape.what[i * 2 + 1], y = shape.position[i * 3 + 1], up = shape.normal[i * 4 + 1] / 127, open = shape.normal[i * 4 + 3] / 127, t = slot === BARK ? 0.35 + 0.65 * open : Math.min(1, Math.max(0, 0.5 * (y - low) / (high - low) + 0.22 * up + 0.42 * open - 0.06));
    c.copy(both[slot][0]).lerp(both[slot][1], t).multiplyScalar(0.62 + 0.38 * open).toArray(color, i * 3); kind[i] = slot === BARK ? 0 : slot === BLOSSOM ? 2 : 1;
    for (let k = 0; k < 3; k++) { position[i * 3 + k] = shape.position[i * 3 + k] * SCALE; normal[i * 4 + k] = shape.normal[i * 4 + k]; }
  }
  // Leaves are lit like one soft ball, not like the cut stones they are made of.
  let cx = 0, cy = 0, cz = 0, m = 0; for (let i = 0; i < n; i++) if (kind[i]) { cx += position[i * 3]; cy += position[i * 3 + 1]; cz += position[i * 3 + 2]; m++; } cx /= m || 1; cy /= m || 1; cz /= m || 1;
  if (round) for (let i = 0; i < n; i++) if (kind[i]) { const v = [position[i * 3] - cx, position[i * 3 + 1] - cy, position[i * 3 + 2] - cz], l = Math.hypot(...v) || 1, w = v.map((q, k) => q / l * 0.68 + normal[i * 4 + k] / 127 * 0.32), k = Math.hypot(...w) || 1; for (let a = 0; a < 3; a++) normal[i * 4 + a] = Math.round(w[a] / k * 127); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('normal', new BufferAttribute(normal, 4, true)); g.setAttribute('color', new BufferAttribute(color, 3)); g.setAttribute('leafy', new BufferAttribute(kind, 1)); g.setIndex(new BufferAttribute(shape.index, 1)); g.computeBoundingBox(); return g;
}

/** Metres from the eye to what the player looks at. Leaves in between, in the middle of the view, dissolve. */
export const seeThrough = { value: 0 };
/** Leaves glow when the sun is behind them and breathe in the wind; no two trees have quite the same green, and flamboyants bloom in three colours. */
function treeMaterial(time: IUniform<number>, thin: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.6, side: thin ? DoubleSide : FrontSide });
  m.onBeforeCompile = s => {
    lampLit(s); s.uniforms.time = time; s.uniforms.force = breeze.force; s.uniforms.seeThrough = seeThrough;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, force; attribute float leafy; varying float vLeafy;')
      .replace('#include <color_vertex>', `#include <color_vertex>
{ vLeafy = leafy; float k = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453), j = fract(k * 57.31);
  if (leafy > 1.5) vColor.rgb *= k < 0.3 ? vec3(1.0, 0.30, 0.26) : k < 0.8 ? vec3(1.0, 0.45, 0.58) : vec3(1.0, 0.70, 0.30);
  // One tree in four stands in blossom, pale or deep pink.
  else if (leafy > 0.5) { if (${thin ? 'false' : 'j < 0.26'}) { float bright = dot(vColor.rgb, vec3(0.25, 0.6, 0.15)); vColor.rgb = mix(vec3(1.0, 0.42, 0.55), vec3(1.0, 0.62, 0.70), fract(k * 7.0)) * (0.42 + 0.95 * bright); } else vColor.rgb *= mix(vec3(0.90, 1.0, 0.98), vec3(1.16, 1.05, 0.84), k) * (0.95 + 0.1 * j); }
  else vColor.rgb *= 0.88 + 0.22 * j; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float k = instanceMatrix[3].x + instanceMatrix[3].z, high = max(0.0, position.y - 1.6);
  transformed.xz += vec2(sin(time * 0.9 + k), cos(time * 0.7 + k)) * (0.006 + 0.02 * force) * high; transformed.x += 0.016 * force * high;
  if (leafy > 0.5) transformed += (${thin ? 'vec3(0.25, 1.0, 0.25)' : 'normal'}) * sin(time * 1.7 + k + dot(position, vec3(1.3, 0.9, 1.7))) * (0.018 + 0.045 * force) * ${thin ? 'smoothstep(0.2, 2.6, length(position.xz))' : '1.0'}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float seeThrough; varying float vLeafy;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
if (seeThrough > 0.0 && vLeafy > 0.5) { float near = seeThrough + 1.0 - abs(vViewPosition.z), aside = length(vViewPosition.xy) / max(0.1, abs(vViewPosition.z)), gone = smoothstep(0.0, 2.0, near) * (1.0 - smoothstep(0.28, 0.6, aside)); if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < gone * 1.05) discard; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.1;
#if NUM_DIR_LIGHTS > 0
if (vLeafy > 0.5) { vec3 L = directionalLights[0].direction; float soft = max(0.0, 0.5 - 0.5 * abs(dot(normal, L) - 0.05)) * 0.2 + pow(max(0.0, dot(normalize(-vViewPosition), L)), 5.0) * 0.4; reflectedLight.directDiffuse += material.diffuseContribution * vec3(1.12, 1.1, 0.7) * directionalLights[0].color * soft * 0.31; }
#endif`);
  };
  m.customProgramCacheKey = () => (thin ? 'tree-thin' : 'tree'); return m;
}

export interface TreeModel { /** Near, middle and far. */ levels: [BufferGeometry, BufferGeometry, BufferGeometry]; material: MeshStandardMaterial }
/** Every kind of tree in the city. The last one is the palm. */
export async function treeModels(time: IUniform<number>): Promise<TreeModel[]> {
  const solid = treeMaterial(time, false), thin = treeMaterial(time, true);
  return Promise.all(TREES.map(async name => { const p = await part(`trees/${name}`, true), [near, middle, far] = p.levels.map(l => treeShape(l, PAINT[name], name !== 'cay_dua')); return { levels: [near, middle, far], material: name === 'cay_dua' ? thin : solid } as TreeModel; }));
}
