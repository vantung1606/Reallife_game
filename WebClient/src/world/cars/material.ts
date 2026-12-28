import { type InstancedMesh, InstancedBufferAttribute, DynamicDrawUsage, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { lampLit } from '../night';
import { LOOKS } from './shell';

/** Per vehicle: brake, left and right indicator, reverse (0..1 each). */
export const lampState = (most: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); return a; };
export const withLamps = (mesh: InstancedMesh, state: InstancedBufferAttribute) => { mesh.geometry.setAttribute('lampState', state); return mesh; };

/** Per vehicle: how badly front, back and sides are dented (0..1), and half its length; 100 more when the lamps are broken, 1000 more for the livery of the police. On glass the hundreds, 0 to 9, are how cracked it is. */
export const dentState = (most: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); return a; };
export const withDents = (mesh: InstancedMesh, state: InstancedBufferAttribute) => { mesh.geometry.setAttribute('dentState', state); return mesh; };
/** Pushes sheet metal in where a blow has landed, the same for paint, bumpers and windows, so that they stay together. */
function dented(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 dentState; varying vec3 vAt; flat varying vec4 vDent;
    float knock(vec3 p) { return sin(p.x * 5.1 + p.y * 3.7) * sin(p.z * 4.3 - p.y * 6.1 + 1.3) * 0.5 + sin(p.x * 11.0 - p.z * 9.0) * sin(p.y * 12.0 + p.x * 4.0) * 0.28; }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    vAt = position; vDent = dentState; vDent.w = mod(dentState.w, 100.0); float lit3 = floor(mod(dentState.w, 1000.0) / 100.0), livery = floor(dentState.w / 1000.0);
    if (dentState.x + dentState.y + dentState.z > 0.0) { float half_ = vDent.w, crush = 1.05; vec3 k = vec3(knock(position), knock(position.yzx * 1.3 + 2.0), knock(position.zxy + 5.0));
      float nose = smoothstep(half_ - 1.25, half_, position.z) * dentState.x, stern = smoothstep(half_ - 1.25, half_, -position.z) * dentState.y, flank = smoothstep(0.55, 0.95, abs(position.x)) * smoothstep(half_, half_ * 0.5, abs(position.z)) * dentState.z;
      transformed.z -= nose * (0.30 + 0.20 * k.x) * crush; transformed.z += stern * (0.28 + 0.20 * k.x) * crush; transformed.x -= sign(position.x) * (flank * (0.10 + 0.10 * k.y) + (nose + stern) * 0.05 * (1.0 + k.y)); transformed.y += (nose * 0.10 + stern * 0.07) * (k.z + 0.35 * smoothstep(0.6, 1.0, position.y)) + flank * 0.02 * k.z; }
    vDent.w += lit3 * 100.0 + livery * 1000.0;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vAt; flat varying vec4 vDent;
    float grit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 a = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
    float hurt() { float half_ = mod(vDent.w, 100.0); return max(max(smoothstep(half_ - 1.5, half_ - 0.1, vAt.z) * vDent.x, smoothstep(half_ - 1.5, half_ - 0.1, -vAt.z) * vDent.y), smoothstep(0.5, 0.85, abs(vAt.x)) * vDent.z); }`);
}
/** Reads roughness, metalness and the lamp number from the vertices. */
function finish(shader: WebGLProgramParametersWithUniforms) {
  lampLit(shader); shader.uniforms.lookColor = { value: LOOKS.map(l => new Vector4(...l.color, l.lamp)) }; shader.uniforms.lookFinish = { value: LOOKS.map(l => new Vector2(l.rough, l.metal)) };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float look; attribute vec4 lampState; uniform vec4 lookColor[${LOOKS.length}]; uniform vec2 lookFinish[${LOOKS.length}]; flat varying vec3 vTone; varying vec2 vFinish; flat varying float vLamp; varying vec4 vState;`).replace('#include <uv_vertex>', '#include <uv_vertex>\nint kind = int(look + 0.5); vFinish = lookFinish[kind]; vTone = lookColor[kind].rgb; vLamp = lookColor[kind].a; vState = lampState;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vTone; varying vec2 vFinish; flat varying float vLamp; varying vec4 vState;')
    .replace('#include <map_fragment>', 'diffuseColor.rgb *= vTone;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
    .replace('#include <emissivemap_fragment>', `int lamp = int(vLamp + 0.5);
      if (lamp == 1) totalEmissiveRadiance += vec3(1.0, 0.95, 0.82) * mix(0.12, 4.0, night);
      else if (lamp == 2) totalEmissiveRadiance += vec3(1.0, 0.012, 0.008) * (0.35 * night + 1.5 * vState.x);
      else if (lamp == 3) totalEmissiveRadiance += vec3(1.0, 0.32, 0.01) * 1.9 * vState.y;
      else if (lamp == 4) totalEmissiveRadiance += vec3(1.0, 0.32, 0.01) * 1.9 * vState.z;
      else if (lamp == 5) totalEmissiveRadiance += vec3(1.0) * 2.5 * vState.w;
      else if (lamp == 6) totalEmissiveRadiance += vec3(0.25, 0.6, 0.75) * mix(0.15, 0.6, night);
      else if (lamp == 7) totalEmissiveRadiance += vec3(1.0, 0.5, 0.08) * 1.6;`);
}
/** Everything opaque that is not painted in the car's colour. */
export function trimMaterial() {
  const m = new MeshStandardMaterial({ envMapIntensity: 1.1 }); m.onBeforeCompile = s => { finish(s); dented(s); s.fragmentShader = s.fragmentShader.replace('int lamp = int(vLamp + 0.5);', 'int lamp = int(vLamp + 0.5); if (lamp > 0 && lamp < 6 && mod(vDent.w, 1000.0) >= 100.0 && (vAt.z > 0.0 ? vDent.x >= vDent.y : vDent.y > vDent.x)) { lamp = 0; diffuseColor.rgb *= 0.22; }'); }; return m;
}
/** Smooth toy lacquer: the plain colour under a soft clear coat. */
export function paintMaterial() { const m = new MeshPhysicalMaterial({ roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 0.9 }); m.onBeforeCompile = s => { lampLit(s); dented(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vDent.w >= 1000.0) { float belt = smoothstep(0.52, 0.54, vAt.y) * smoothstep(0.80, 0.78, vAt.y) * step(0.55, abs(vAt.x) + 0.0 * vAt.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.085, 0.36), belt); }
      float bare = 0.0; if (vDent.x + vDent.y + vDent.z > 0.0) { float k = hurt(), long_ = grit(vec2(vAt.y * 34.0 + vAt.x * 7.0, (vAt.z + vAt.x * 0.4) * 3.2)), spot = grit(vAt.zy * 7.0 + vAt.x * 5.0); bare = smoothstep(0.98 - k * 0.62, 1.04 - k * 0.5, max(long_, spot * 0.94)); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.28 * k), vec3(0.17, 0.165, 0.16), bare * 0.85); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, bare);').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vDent.x + vDent.y + vDent.z > 0.0) { float k = hurt() * 0.55; vec3 p = vAt * 6.0; normal = normalize(normal + k * vec3(grit(p.zy) - 0.5, grit(p.xz + 3.0) - 0.5, grit(p.xy + 9.0) - 0.5)); }'); }; return m; }
/** Clear, slightly blue glass with a pale sheen at a flat angle. */
export function glassMaterial() { const m = new MeshStandardMaterial({ color: '#a9d8e8', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.2 }); m.onBeforeCompile = s => { dented(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.5); diffuseColor.a = mix(diffuseColor.a, 0.8, edge); float crack = floor(mod(vDent.w, 1000.0) / 100.0 + 0.001) / 9.0; if (crack > 0.0) { vec2 c = vec2(vAt.x - 0.25, (vAt.y - 1.1) * 1.4 + vAt.z * 0.2); float r = length(c), a = atan(c.y, c.x), web = max(smoothstep(0.93, 1.0, abs(sin(a * 6.5 + sin(r * 19.0) * 0.5))), smoothstep(0.94, 1.0, abs(sin(r * 26.0 + sin(a * 5.0) * 0.8)))) * (1.0 - smoothstep(0.0, 0.35 + crack * 1.1, r)); outgoingLight = mix(outgoingLight, vec3(0.95), web * 0.8); diffuseColor.a = max(diffuseColor.a, web * 0.85); }\n#include <opaque_fragment>'); }; return m; }
