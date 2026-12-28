import { DataTexture, LinearFilter, RedFormat, type Material, Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';

/** Values shared by every material that street lamps can light. */
export const nightLight = { night: { value: 0 }, lit: { value: 0.5 }, lampMap: { value: new DataTexture(new Uint8Array([0]), 1, 1, RedFormat) }, lampArea: { value: new Vector4(0, 0, 1, 1) },
  /** The room the player is in: its walls (x0, z0, x1, z1), then ceiling height and the z of the street side. */
  indoors: { value: 0 }, /* 1 with the view inside, a little above 0 when one only looks in through the open door */ /** 1 when the ceiling lamps are on. */ roomLamp: { value: 1 }, room: { value: new Vector4() }, roomShape: { value: new Vector2() },
  /** Warm light over a stage: where it hangs, and how strong it is. */ stageLight: { value: new Vector4() },
  /** Floodlights over the two football pitches: how bright, and where (middle x, z and half sizes). */ floodPower: { value: new Vector2() }, floodPlace: { value: [new Vector4(), new Vector4()] }, /** Under the roof of the football hall lamps burn all day. */ hallPlace: { value: new Vector4(1e9, 1e9, -1e9, -1e9) },
  /** Floodlights over Racing World: where (x0, z0, x1, z1) and how bright. */ trackPlace: { value: new Vector4(1e9, 1e9, -1e9, -1e9) }, trackLight: { value: 0 },
  /** Four coloured lamps over the dance floor of a bar: how bright, where they point (x, z), and their colours. */ partyPower: { value: 0 }, partySpot: { value: [new Vector2(), new Vector2(), new Vector2(), new Vector2()] }, partyTint: { value: [new Vector3(1, 0.25, 0.6), new Vector3(0.2, 0.75, 1), new Vector3(1, 0.7, 0.25), new Vector3(0.55, 0.35, 1)] } };
nightLight.lampMap.value.needsUpdate = true;

/**
 * Hundreds of lamps for the price of one texture lookup: the light they throw on the ground is painted once into a map
 * of the city, and every surface reads it at its own position.
 */
/** share: how much of the light of lamps comes back; water swallows most of it. */
export function lampLit(shader: WebGLProgramParametersWithUniforms, share = 1) {
  Object.assign(shader.uniforms, nightLight);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night, lit; uniform sampler2D lampMap; uniform vec4 lampArea, room, stageLight; uniform vec2 roomShape, floodPower; uniform vec4 floodPlace[2], hallPlace, trackPlace; uniform float indoors, roomLamp, trackLight, partyPower; uniform vec2 partySpot[4]; uniform vec3 partyTint[4];')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      vec3 spot = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, facing = (vec4(normal, 0.0) * viewMatrix).xyz; bool within = indoors > 0.0 && all(greaterThan(spot.xz, room.xy - 0.04)) && all(lessThan(spot.xz, room.zw + 0.04)) && spot.y > 0.16;
      if (within) {
        // Even ceiling light, darker towards edges and corners, plus daylight from the windows.
        vec2 wall = min(spot.xz - room.xy, room.zw - spot.xz); float level = spot.y - 0.25, flatness = abs(facing.y), corner = mix(smoothstep(-0.25, 0.8, min(level, roomShape.x - spot.y)), smoothstep(-0.35, 1.0, min(wall.x, wall.y)), flatness);
        float window = exp(-abs(spot.z - roomShape.y) * 0.33) * (1.0 - night);
        reflectedLight.indirectDiffuse *= 0.30; reflectedLight.indirectSpecular *= 0.45;
        reflectedLight.indirectDiffuse += material.diffuseContribution * (vec3(1.0, 0.95, 0.87) * (0.70 + 0.16 * max(facing.y, 0.0) + 0.16 * max(-facing.y, 0.0)) * mix(0.13 + 0.22 * (1.0 - night), 1.0, roomLamp) + vec3(0.75, 0.88, 1.0) * window * 0.45) * mix(0.55, 1.0, corner);
        if (partyPower > 0.0) { vec3 tint = vec3(0.20, 0.11, 0.34) * (0.6 + 0.4 * corner); for (int k = 0; k < 4; k++) { vec2 off = spot.xz - partySpot[k]; tint += partyTint[k] * (0.95 * exp(-dot(off, off) * 0.55) + 0.10 * exp(-dot(off, off) * 0.03)) * (0.45 + 0.55 * max(facing.y, 0.0)); } reflectedLight.indirectDiffuse += material.diffuseContribution * tint * partyPower; }
      } else if (indoors > 0.5) reflectedLight.directDiffuse *= 1.0 - 0.93 * night;
      if (!within) {
        float pool = texture2D(lampMap, (spot.xz - lampArea.xy) / lampArea.zw).r; pool *= pool;
        reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.76, 0.48) * pool * night * ${(2.3 * share).toFixed(2)} * (0.42 + 0.58 * max(facing.y, 0.0)) * (1.0 - smoothstep(4.0, 11.0, spot.y));
        if (stageLight.w > 0.0) { vec3 to = stageLight.xyz - spot; float d2 = dot(to, to); if (d2 < 196.0) { float ends = 1.0 - d2 / 196.0; reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.72, 0.44) * stageLight.w * night * ends * ends * (0.35 + 0.65 * max(0.0, dot(facing, to) * inversesqrt(d2))) / (1.0 + 0.09 * d2); } }
        if (spot.y > 0.15 && spot.y < 3.75 && all(greaterThan(spot.xz, hallPlace.xy)) && all(lessThan(spot.xz, hallPlace.zw))) { float deep = smoothstep(0.0, 3.0, hallPlace.w - spot.z); reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.93, 0.80) * mix(0.25, 0.75, deep) * (0.8 + 0.2 * facing.y) * ${(1.5 * share).toFixed(2)}; }
        if (trackLight > 0.0 && night > 0.0) { vec2 off = max(max(trackPlace.xy - spot.xz, spot.xz - trackPlace.zw), 0.0); reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.96, 0.9) * trackLight * exp(-dot(off, off) * 0.02) * night * (0.8 * max(facing.y, 0.0) + (0.34 * (1.0 - abs(facing.y)) + 0.12) * (1.0 - 0.75 * smoothstep(4.0, 13.0, spot.y))) * ${(1.35 * share).toFixed(2)}; }
        for (int k = 0; k < 2; k++) if (floodPower[k] > 0.0) {
          vec2 off = max(abs(spot.xz - floodPlace[k].xy) - floodPlace[k].zw, 0.0); float share = exp(-dot(off, off) * 0.03); if (share < 0.01) continue; vec2 inward = (floodPlace[k].xy - spot.xz) / floodPlace[k].zw;
          reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1.0, 0.975, 0.92) * floodPower[k] * share * night * (0.95 * max(facing.y, 0.0) + 0.70 * (1.0 - abs(facing.y)) + 0.18) * (1.0 + 0.14 * clamp(dot(inward, facing.xz), -1.0, 1.0)) * ${(1.7 * share).toFixed(2)};
        }
      }`);
}
/** For materials without shader changes of their own. */
export function underLamps<T extends Material>(material: T): T { material.onBeforeCompile = s => lampLit(s); return material; }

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
