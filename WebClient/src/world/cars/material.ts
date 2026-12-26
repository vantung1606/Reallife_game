import { type InstancedMesh, InstancedBufferAttribute, DynamicDrawUsage, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { lampLit } from '../night';
import { LOOKS } from './shell';

/** Per vehicle: brake, left and right indicator, reverse (0..1 each). */
export const lampState = (most: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); return a; };
export const withLamps = (mesh: InstancedMesh, state: InstancedBufferAttribute) => { mesh.geometry.setAttribute('lampState', state); return mesh; };

/** Reads roughness, metalness and the lamp number from the vertices. */
function finish(shader: WebGLProgramParametersWithUniforms) {
  lampLit(shader); shader.uniforms.lookColor = { value: LOOKS.map(l => new Vector4(...l.color, l.lamp)) }; shader.uniforms.lookFinish = { value: LOOKS.map(l => new Vector2(l.rough, l.metal)) };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float look; attribute vec4 lampState; uniform vec4 lookColor[${LOOKS.length}]; uniform vec2 lookFinish[${LOOKS.length}]; flat varying vec3 vTone; varying vec2 vFinish; flat varying float vLamp; varying vec4 vState;`).replace('#include <uv_vertex>', '#include <uv_vertex>\nint kind = int(look + 0.5); vFinish = lookFinish[kind]; vTone = lookColor[kind].rgb; vLamp = lookColor[kind].a; vState = lampState;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vTone; varying vec2 vFinish; flat varying float vLamp; varying vec4 vState;')
    .replace('#include <map_fragment>', 'diffuseColor.rgb *= vTone;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
    .replace('#include <emissivemap_fragment>', `int lamp = int(vLamp + 0.5);
      if (lamp == 1) totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * mix(0.9, 5.0, night);
      else if (lamp == 2) totalEmissiveRadiance += vec3(1.0, 0.012, 0.008) * (0.35 * night + 1.5 * vState.x);
      else if (lamp == 3) totalEmissiveRadiance += vec3(1.0, 0.32, 0.01) * 1.9 * vState.y;
      else if (lamp == 4) totalEmissiveRadiance += vec3(1.0, 0.32, 0.01) * 1.9 * vState.z;
      else if (lamp == 5) totalEmissiveRadiance += vec3(1.0) * 2.5 * vState.w;
      else if (lamp == 6) totalEmissiveRadiance += vec3(0.25, 0.6, 0.75) * mix(0.15, 0.6, night);
      else if (lamp == 7) totalEmissiveRadiance += vec3(1.0, 0.5, 0.08) * 1.6;`);
}
/** Everything opaque that is not painted in the car's colour. */
export function trimMaterial() { const m = new MeshStandardMaterial({ envMapIntensity: 1.1 }); m.onBeforeCompile = finish; return m; }
/** Chibi glossy toy-vinyl lacquer with bright candy sheen. */
export function paintMaterial() {
  const m = new MeshPhysicalMaterial({ roughness: 0.26, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25 });
  m.onBeforeCompile = shader => {
    lampLit(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = min(vec3(1.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.35) * 1.18 + vec3(0.05));');
  };
  return m;
}
/** Tinted glass: dark from straight ahead, a mirror at a flat angle. */
export function glassMaterial() { const m = new MeshPhysicalMaterial({ color: '#0c1412', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.6 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0); diffuseColor.a = mix(diffuseColor.a, 0.95, edge) ;\n#include <opaque_fragment>'); }; return m; }
