import { DataTexture, LinearFilter, RedFormat, type Material, Vector4, type WebGLProgramParametersWithUniforms } from 'three';

/** Values shared by every material that street lamps can light. */
export const nightLight = { night: { value: 0 }, lit: { value: 0.5 }, lampMap: { value: new DataTexture(new Uint8Array([0]), 1, 1, RedFormat) }, lampArea: { value: new Vector4(0, 0, 1, 1) } };
nightLight.lampMap.value.needsUpdate = true;

/**
 * Hundreds of lamps for the price of one texture lookup: the light they throw on the ground is painted once into a map
 * of the city, and every surface reads it at its own position.
 */
export function lampLit(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, nightLight);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night, lit; uniform sampler2D lampMap; uniform vec4 lampArea;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (night > 0.0) {
        vec3 spot = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, facing = (vec4(normal, 0.0) * viewMatrix).xyz;
        float pool = texture2D(lampMap, (spot.xz - lampArea.xy) / lampArea.zw).r; pool *= pool;
        reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.76, 0.48) * pool * night * 2.3 * (0.42 + 0.58 * max(facing.y, 0.0)) * (1.0 - smoothstep(4.0, 11.0, spot.y));
      }`);
}
/** For materials without shader changes of their own. */
export function underLamps<T extends Material>(material: T): T { material.onBeforeCompile = lampLit; return material; }

export interface Glow { x: number; z: number; radius: number; power: number }
export interface Spill { x0: number; x1: number; z: number; toward: number; power: number }
/** Paints lamp pools and the light falling out of ground-floor windows; one pixel is about a metre. */
export function paintLamps(area: { x0: number; z0: number; x1: number; z1: number }, lamps: readonly Glow[], spills: readonly Spill[]) {
  const w = Math.round(area.x1 - area.x0), h = Math.round(area.z1 - area.z0), sum = new Float32Array(w * h);
  const paint = (x0: number, x1: number, z0: number, z1: number, value: (x: number, z: number) => number) => { for (let j = Math.max(0, Math.floor(z0 - area.z0)); j < Math.min(h, z1 - area.z0); j++) for (let i = Math.max(0, Math.floor(x0 - area.x0)); i < Math.min(w, x1 - area.x0); i++) sum[j * w + i] += value(area.x0 + i + 0.5, area.z0 + j + 0.5); };
  for (const l of lamps) paint(l.x - l.radius, l.x + l.radius, l.z - l.radius, l.z + l.radius, (x, z) => { const q = 1 - Math.hypot(x - l.x, z - l.z) / l.radius; return q > 0 ? l.power * q * q * (3 - 2 * q) : 0; });
  for (const s of spills) { const out = 7, a = Math.min(s.z - s.toward, s.z + s.toward * out), b = Math.max(s.z - s.toward, s.z + s.toward * out); paint(s.x0 - 2, s.x1 + 2, a, b, (x, z) => { const d = Math.max(0, (z - s.z) * s.toward), side = Math.min(1, Math.max(0, Math.min(x - s.x0, s.x1 - x) / 2 + 1)); return s.power * side * Math.max(0, 1 - d / out) ** 1.5; }); }
  // The square root keeps dim edges smooth in eight bits; the shader squares it back.
  const t = new DataTexture(Uint8Array.from(sum, v => Math.round(Math.sqrt(Math.min(1, v)) * 255)), w, h, RedFormat); t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  nightLight.lampMap.value.dispose(); nightLight.lampMap.value = t; nightLight.lampArea.value.set(area.x0, area.z0, w, h);
}
