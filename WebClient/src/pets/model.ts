import { Bone, BufferAttribute, BufferGeometry, Matrix4, MeshStandardMaterial, Skeleton, Sphere, Vector3 } from 'three';
import { load } from '../net/files';
import { lampLit } from '../world/night';
import type { BreedCode } from './breeds';
import type { V3 } from './sculpt';

interface Level { lo: V3; size: V3; vertices: number; indices: number; position: number; normal: number; color: number; bone: number; weight: number; index: number }
interface Header { breeds: { code: BreedCode; bones: { name: string; parent: number; at: V3 }[]; levels: Level[] }[] }
export interface PetModel { code: BreedCode; bones: { name: string; parent: number; at: V3 }[]; /** levels[0] is for close by. */ levels: BufferGeometry[] }

/** Reads the file written by Tools/art/build-pets.mjs. */
export function unpackPets(file: ArrayBuffer): Map<BreedCode, PetModel> {
  const long = new DataView(file).getUint32(0, true), head: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))), base = 4 + long;
  const shape = (l: Level) => {
    const g = new BufferGeometry(), raw = new Uint16Array(file, base + l.position, l.vertices * 4), p = new Float32Array(l.vertices * 3), tint = new Uint8Array(file, base + l.color, l.vertices * 4), c = new Float32Array(l.vertices * 3), shine = new Float32Array(l.vertices);
    for (let i = 0; i < l.vertices; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = l.lo[k] + raw[i * 4 + k] / 65535 * l.size[k]; c[i * 3 + k] = (tint[i * 4 + k] / 255) ** 2; } shine[i] = tint[i * 4 + 3] / 255; }
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(file, base + l.normal, l.vertices * 4), 4, true)); g.setAttribute('color', new BufferAttribute(c, 3)); g.setAttribute('shine', new BufferAttribute(shine, 1)); g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(file, base + l.bone, l.vertices * 4), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(file, base + l.weight, l.vertices * 4), 4, true)); g.setIndex(new BufferAttribute(new Uint16Array(file, base + l.index, l.indices), 1)); g.boundingSphere = new Sphere(new Vector3(0, 0.4, 0), 1.2); return g;
  };
  return new Map(head.breeds.map(b => [b.code, { code: b.code, bones: b.bones, levels: b.levels.map(shape) }]));
}
let models: Promise<Map<BreedCode, PetModel>> | null = null;
/** Fetched when the first pet is to be seen; a failed try is not kept. */
export const loadPets = () => (models ??= load('/assets/world/pets.bin').then(r => r.arrayBuffer()).then(unpackPets).catch(e => { models = null; throw e; }));

/** Fur that catches the light along its edge; wet where the vertices say so. */
export function furMaterial() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.8 });
  m.onBeforeCompile = s => {
    lampLit(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shine; varying float vShine; varying vec3 vCoat;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvShine = shine; vCoat = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine; varying vec3 vCoat;\nfloat hair(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 a = vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0)); vec4 u = fract(sin(a) * 43758.5453), v = fract(sin(a + 1.0) * 43758.5453), w = mix(u, v, f.x); return mix(mix(w.x, w.y, f.y), mix(w.z, w.w, f.y), f.z); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat strand = hair(vCoat * vec3(520.0, 300.0, 170.0)) * 0.6 + hair(vCoat * 95.0) * 0.4; diffuseColor.rgb *= mix(0.84 + 0.3 * strand, 1.0, vShine);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.12, vShine);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6) * (1.0 - vShine); diffuseColor.rgb += diffuseColor.rgb * rim * 0.55;');
  };
  return m;
}
export function skeletonOf(model: PetModel) {
  const bones = model.bones.map(b => { const o = new Bone(); o.name = b.name; return o; }), rest = model.bones.map(b => new Vector3(...b.at)); model.bones.forEach((b, i) => { if (b.parent < 0) bones[i].position.copy(rest[i]); else { bones[b.parent].add(bones[i]); bones[i].position.copy(rest[i]).sub(rest[b.parent]); } });
  return { root: bones[0], bones, rest, skeleton: new Skeleton(bones, rest.map(r => new Matrix4().makeTranslation(-r.x, -r.y, -r.z))) };
}
