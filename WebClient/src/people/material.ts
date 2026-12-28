import { CanvasTexture, Color, DoubleSide, LinearMipmapLinearFilter, MeshStandardMaterial, Vector4 } from 'three';
import { lampLit } from '../world/night';
import { FACE_PARS } from './face-shader';

/** Everything the face can change, one set for each person. */
export const faceUniforms = () => ({
  uEye: { value: new Vector4(0.049, 0.054, 0.086, 0.07) }, uEyeForm: { value: new Vector4(0.5, 0.6, 0.12, 1.124) }, uGaze: { value: new Vector4(0, 0, 1, 1) }, uIrisSize: { value: new Vector4(0.79, 0.98, 0.44, 1) }, uLash: { value: new Vector4(0.1, 0.8, 2, 0.6) },
  uIris: { value: new Color('#3b2016') }, uIrisLight: { value: new Color('#a8683c') }, uLashColor: { value: new Color('#2a1a18') }, uBrowColor: { value: new Color('#4a3024') }, uBrow: { value: new Vector4(0.022, -0.06, 0.0042, 0.03) }, uBrowForm: { value: new Vector4(0.006, 0, 0, 0.5) },
  uMouth: { value: new Vector4(0.021, 0.0075, 0, 1.024) }, uMouthForm: { value: new Vector4(0, 0, 1, 1) }, uCheek: { value: new Vector4(0.5, 0, 0, 0) }, uBlush: { value: new Color('#ff9a8c') }, uLips: { value: new Color('#a24a42') }, /** Vest and shorts that everybody wears under the clothes. */ uUnder: { value: new Color('#f3efe8') }, /** 1 with a dress that leaves the shoulders free: no vest above it. */ uBare: { value: 0 }, /** Number on the shirt, and its color. */ uNumber: { value: new Vector4(0, 1, 1, 1) }
});
/** The ten digits next to each other, for numbers on shirts; drawn when the first shirt needs them. */
const digits: { value: CanvasTexture | null } = { value: null };
function drawDigits() {
  const c = document.createElement('canvas'), W = 96; c.width = W * 10; c.height = 128; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '900 128px "Arial Black", "Roboto Black", Arial, sans-serif';
  for (let i = 0; i < 10; i++) { const t = String(i), m = x.measureText(t), high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent; x.save(); x.translate((i + 0.5) * W, 122); x.scale(Math.min(1, 82 / m.width), 114 / high); x.translate(0, -m.actualBoundingBoxDescent); x.fillText(t, 0, 0); x.strokeText(t, 0, 0); x.restore(); }
  const t = new CanvasTexture(c); t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
/** Prints a number on the back and the chest of whatever satin shirt somebody wears; 0 takes it off. */
export function printNumber(face: Face, number: number, color: string) { if (number > 0) digits.value ??= drawDigits(); const c = new Color(color); face.uNumber.value.set(number, c.r, c.g, c.b); }
/** Everything that hangs on the head shrinks into the neck. */
const HOLLOW = `#ifdef USE_SKINNING\n  if (uHollow > 0.5 && dot(vec4(greaterThan(skinIndex, vec4(3.5))) * vec4(lessThan(skinIndex, vec4(6.5))), skinWeight) > 0.5) transformed = vec3(0.0, 0.93, -0.03);\n#endif`;
export type Face = ReturnType<typeof faceUniforms>;

const VERTEX_PARS = /* glsl */`
attribute vec4 paint; attribute vec4 paint2; attribute vec2 stuff; attribute vec2 place; attribute vec3 rest;
varying vec4 vPaint; varying vec4 vPaint2; varying vec2 vPlace; varying vec3 vRest; varying vec3 vRestNormal; varying vec3 vAxisX; varying vec3 vAxisY; varying vec3 vAxisZ; flat varying float vStuff; varying float vLight; varying float vTrunk;
vec3 toLinear(vec3 c) { return mix(pow(c * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045)))); }`;
const VERTEX = /* glsl */`
vPaint = vec4(toLinear(paint.rgb), paint.a); vPaint2 = vec4(toLinear(paint2.rgb), paint2.a * 255.0); vPlace = place; vRest = rest; vRestNormal = normal; vStuff = stuff.x; vLight = stuff.y;
#ifdef USE_SKINNING
  vTrunk = dot(vec4(lessThan(skinIndex, vec4(2.5))) + vec4(equal(skinIndex, vec4(12.0))) + vec4(equal(skinIndex, vec4(21.0))), skinWeight); mat3 turned = mat3(skinMatrix); vAxisX = normalMatrix * (turned * vec3(1.0, 0.0, 0.0)); vAxisY = normalMatrix * (turned * vec3(0.0, 1.0, 0.0)); vAxisZ = normalMatrix * (turned * vec3(0.0, 0.0, 1.0));
#else
  vTrunk = 1.0; vAxisX = normalMatrix * vec3(1.0, 0.0, 0.0); vAxisY = normalMatrix * vec3(0.0, 1.0, 0.0); vAxisZ = normalMatrix * vec3(0.0, 0.0, 1.0);
#endif`;
const FRAGMENT_PARS = /* glsl */`
uniform vec3 uUnder; uniform float uBare; uniform vec4 uNumber; uniform sampler2D uDigits; varying vec4 vPaint; varying vec4 vPaint2; varying vec2 vPlace; varying vec3 vRest; varying vec3 vRestNormal; varying vec3 vAxisX; varying vec3 vAxisY; varying vec3 vAxisZ; flat varying float vStuff; varying float vLight; varying float vTrunk;
${FACE_PARS}
/** How much of the number covers a place: x to the right of the reader and y up, in heights of a digit from the middle. */
float numberAt(vec2 at) {
  float two = step(9.5, uNumber.x), wide = 0.66, x = at.x / wide + 0.5 + 0.5 * two, i = floor(x); if (i < 0.0 || i > two || abs(at.y) > 0.5) return 0.0; float digit = two > 0.5 && i < 0.5 ? floor(uNumber.x / 10.0) : mod(uNumber.x, 10.0);
  vec2 uv = vec2((digit + clamp(x - i, 0.03, 0.97)) / 10.0, at.y + 0.5); float f = textureLod(uDigits, uv, log2(max(1.0, 128.0 * max(length(dFdx(at)), length(dFdy(at)))))).r; return smoothstep(0.35, 0.65, f);
}
bool is(float kind) { return abs(vStuff - kind) < 0.5; }
float bandOf(float x, float w) { float f = fwidth(x) * 1.2; return smoothstep(0.5 - w * 0.5 - f, 0.5 - w * 0.5 + f, fract(x)) - smoothstep(0.5 + w * 0.5 - f, 0.5 + w * 0.5 + f, fract(x)); }
/** The place on cloth in metres, laid around the body from the side it faces. */
vec2 onCloth() { vec3 n = abs(vRestNormal); return n.x > n.z ? vec2(vRest.z * sign(vRestNormal.x), vRest.y) : vec2(-vRest.x * sign(vRestNormal.z), vRest.y); }
/** Two colors of a cloth, by the number of the pattern. */
vec3 patterned(vec3 a, vec3 b, float p) {
  if (p < 0.5) return a; vec2 c = vPlace; float round = abs(c.y - vRest.y) < 0.002 ? clamp(length(vRest.xz - vec2(0.0, 0.02)) / 0.13, 0.7, 1.9) : 1.0;
  // Where a sleeve is sewn on, the cloth turns so fast that a drawing on it would be torn.
  vec2 way = vec2(length(dFdx(vRest)), length(dFdy(vRest))); float run = max(length(dFdx(c)) / max(1e-6, way.x), length(dFdy(c)) / max(1e-6, way.y)); if (p > 2.5 && p != 4.0) b = mix(b, a, smoothstep(1.7, 2.3, run)); if (p < 1.5) return mix(a, b, bandOf(c.y * 28.0, 0.42)); if (p < 2.5) { float u = bandOf(c.x * 17.0, 0.44), v = bandOf(c.y * 17.0, 0.44), t = max(bandOf(c.x * 17.0 + 0.5, 0.07), bandOf(c.y * 17.0 + 0.5, 0.07)); return mix(mix(a, b, 0.42 * (u + v)), mix(vec3(1.0), a, 0.25), 0.5 * t); }
  if (p < 3.5) { vec2 g = c * 26.0, i = floor(g); g = fract(vec2(g.x + 0.5 * mod(i.y, 2.0), g.y)) - 0.5; g.x *= round; return mix(a, b, aa(length(g) - 0.17)); } if (p < 4.5) return mix(a, b, bandOf(c.x * 34.0, 0.3)); if (p < 5.5) { vec2 g = c * 15.0, i = floor(g); g = fract(vec2(g.x + 0.5 * mod(i.y, 2.0), g.y)) - 0.5; g.x *= round; float t = atan(g.y, g.x), l = length(g); vec3 o = mix(a, b, aa(l - 0.15 - 0.075 * cos(t * 5.0))); return mix(o, mix(a, vec3(1.0, 0.72, 0.18), 1.0 - smoothstep(1.7, 2.3, run)), aa(l - 0.07)); }
  if (p < 6.5) { vec2 g = floor(c * 22.0); return mix(a, b, mod(g.x + g.y, 2.0)); } if (p < 7.5) { float t = abs(fract(c.x * 13.0) - 0.5) * 0.5; return mix(a, b, bandOf(c.y * 13.0 + t * 1.3, 0.34)); } return mix(a, b, smoothstep(-0.02, 0.02, c.y));
}
/** Height of the surface of a material in its own units; only its slope is used. */
float relief(float kind) {
  vec2 c = onCloth(); if (kind < 3.5) return 0.05 * sin(c.x * 2600.0) * sin(c.y * 2600.0); if (kind < 4.5) { vec2 g = vec2(c.x * 105.0, c.y * 78.0); float v = abs(fract(g.x) - 0.5); return 1.5 * (0.5 - abs(fract(g.y + v * 0.9) - 0.5)) * smoothstep(0.5, 0.25, v); } if (kind < 5.5) return 0.28 * sin((c.x + c.y) * 1500.0); if (kind < 6.5) return 0.07 * sin(c.x * 1300.0 + 2.0 * sin(c.y * 900.0)) * sin(c.y * 1250.0 + 1.5 * sin(c.x * 700.0));
  if (abs(kind - 14.0) < 0.5) { float w = c.x * 1100.0 + c.y * 1900.0; return 0.22 * sin(w) + 0.10 * sin(c.x * 2300.0 + 1.7 * sin(c.y * 610.0)); } if (abs(kind - 15.0) < 0.5) return 0.10 * sin(c.x * 1700.0 + 3.0 * sin(c.y * 1300.0)); if (abs(kind - 17.0) < 0.5) { vec2 g = vec2(c.x * 150.0 + 0.5 * mod(floor(c.y * 170.0), 2.0), c.y * 170.0), i = floor(g); return 1.7 * (fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (fract(g.x) - 0.5) + 1.7 * (fract(sin(dot(i, vec2(39.346, 11.135))) * 24634.6345) - 0.5) * (fract(g.y) - 0.5); }
  if (abs(kind - 9.0) < 0.5) { vec2 g = vPlace * vec2(1.0, 1.0); return 1.3 * abs(sin(g.x * 95.0 + 1.5708 * step(0.5, fract(g.y * 30.0)))) * abs(sin(g.y * 94.2478)); } if (abs(kind - 11.0) < 0.5) return 0.45 * (sin(c.x * 500.0 + sin(c.y * 640.0) * 2.0) * sin(c.y * 560.0)); return 0.0;
}`;
const COLOR = /* glsl */`
vec3 seenFrom = normalize(vViewPosition); vec3 toEye = vec3(dot(seenFrom, normalize(vAxisX)), dot(seenFrom, normalize(vAxisY)), dot(seenFrom, normalize(vAxisZ))); vec2 eyeBend = vec2(0.0); float eyeGloss = 0.0, strand = 0.0; vec3 cloth = vPaint.rgb;
float nearness = smoothstep(4.5, 1.2, length(vViewPosition));
if (is(0.0) && vRest.y < 0.96 && vRest.y > 0.44) { float ux = abs(vRest.x), uy = vRest.y, suit = min(aa(0.5 - vTrunk), aa(0.462 - uy)); if (uy > 0.76) suit = min(suit, aa(ux - 0.1)); suit = min(suit, max(aa(uy - 0.868 - 0.5 * max(0.0, -vRest.z - 0.02)), min(aa(abs(ux - 0.066) - 0.017), aa(uy - 0.945)))); suit = min(suit, 1.0 - aa(abs(uy - 0.60) - 0.0012) * 0.35); if (uBare > 0.5) suit = min(suit, aa(uy - 0.8)); cloth = mix(cloth, uUnder, suit); }
if (is(1.0) || is(0.0)) { if (vRest.y > 0.98 && vRestNormal.z > 0.05 && vRest.z > 0.04) { vec4 seenFace = faceAt(vRest.xy, toEye, cloth, eyeBend, eyeGloss); cloth = seenFace.rgb; } }
else if (is(2.0)) { float thin = fwidth(vPlace.x); strand = sin(vPlace.x * 9.0 + 0.7) * 0.45 * smoothstep(0.35, 0.08, thin) + sin(vPlace.x * 23.0 + 1.3) * 0.35 * smoothstep(0.14, 0.03, thin) + sin(vPlace.x * 51.0 + 4.0) * 0.2 * smoothstep(0.06, 0.013, thin); cloth = mix(vPaint.rgb, vPaint2.rgb, smoothstep(0.35, 1.0, vPlace.y)); cloth *= 1.0 + 0.16 * strand; cloth *= 0.80 + 0.20 * smoothstep(0.0, 0.32, vPlace.y); }
else cloth = patterned(vPaint.rgb, vPaint2.rgb, vPaint2.a);
if (uNumber.x > 0.5 && is(12.0) && vTrunk > 0.5 && vRest.y > 0.63 && vRest.y < 0.84) cloth = mix(cloth, uNumber.yzw, vRestNormal.z < 0.0 && vRest.z < 0.0 ? numberAt(vec2(-vRest.x, vRest.y - 0.742) / 0.118) : vRest.z > 0.03 ? numberAt(vec2(vRest.x, vRest.y - 0.692) / 0.058) : 0.0);
if (is(5.0)) cloth *= 0.93 + 0.12 * sin((onCloth().x + onCloth().y) * 1500.0) * smoothstep(0.0013, 0.0005, fwidth(onCloth().x) + fwidth(onCloth().y)) + 0.09 * sin(vRest.y * 60.0 + sin(vRest.x * 50.0));
if (is(17.0)) { vec2 q = onCloth(), g = vec2(q.x * 150.0 + 0.5 * mod(floor(q.y * 170.0), 2.0), q.y * 170.0); float far_ = smoothstep(0.75, 0.2, max(fwidth(g.x), fwidth(g.y))), big = fract(sin(dot(floor(g / 5.0), vec2(12.9898, 78.233))) * 43758.5453), one = fract(sin(dot(floor(g), vec2(39.346, 11.135))) * 24634.6345); vec2 e = abs(fract(g) - 0.5); cloth *= mix(0.94 + 0.12 * big, 0.62 + 0.8 * one - 0.35 * smoothstep(0.36, 0.5, max(e.x, e.y)), far_); }
if (is(9.0)) cloth *= 0.90 + 0.16 * abs(sin(vPlace.y * 94.2478)) * nearness;
diffuseColor.rgb = cloth;`;
const ROUGH = /* glsl */`
float roughnessFactor = roughness; if (is(0.0) || is(1.0)) roughnessFactor = mix(0.62, 0.06, eyeGloss); else if (is(2.0)) roughnessFactor = 0.46; else if (is(3.0)) roughnessFactor = 0.88; else if (is(4.0) || is(11.0)) roughnessFactor = 0.96; else if (is(5.0)) roughnessFactor = 0.84; else if (is(6.0)) roughnessFactor = 0.42; else if (is(7.0)) roughnessFactor = 0.5; else if (is(8.0)) roughnessFactor = 0.28; else if (is(10.0)) roughnessFactor = 0.08; else if (is(12.0)) roughnessFactor = 0.38; else if (is(14.0)) roughnessFactor = 0.93; else if (is(15.0)) roughnessFactor = 1.0; else if (is(16.0)) roughnessFactor = 0.4; else if (is(17.0)) roughnessFactor = 0.24; else roughnessFactor = 0.72;`;
const NORMAL = /* glsl */`
if (eyeGloss > 0.0) normal = normalize(mix(normal, normalize(normalize(vAxisZ) + normalize(vAxisX) * eyeBend.x + normalize(vAxisY) * (eyeBend.y + 0.12)), 0.85 * min(1.0, eyeGloss)));
#ifdef GL_OES_standard_derivatives
#endif
if (vStuff > 2.5 && nearness > 0.0) {
  float high = relief(vStuff); vec2 slope = vec2(dFdx(high), dFdy(high)); vec2 step_ = fwidth(onCloth()); float period = is(3.0) ? 0.0024 : is(4.0) ? 0.0095 : is(5.0) ? 0.003 : is(9.0) ? 0.012 : is(14.0) ? 0.0032 : is(15.0) ? 0.0037 : is(17.0) ? 0.0062 : is(6.0) ? 0.0048 : 0.011, far_ = nearness * smoothstep(period * 0.42, period * 0.16, max(step_.x, step_.y));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - far_ * 0.0011 * sign(det) * (slope.x * r1 + slope.y * r2));
}`;
/** Light that wanders through skin, the ring of light on hair, and a soft edge against the background. */
const GLOW = /* glsl */`
{ vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float bright = dot(lit, vec3(0.3, 0.5, 0.2)) / max(0.04, dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))), edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
  if (is(0.0) || is(1.0)) { totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.42, 0.30) * bright * (0.10 + 0.42 * edge) * (1.0 - eyeGloss); totalEmissiveRadiance += diffuseColor.rgb * eyeGloss * bright * 0.34; }
  else if (is(2.0)) { float up = atan(normal.y, max(0.02, normal.z)); float ringA = exp(-pow((up - 0.62 + 0.07 * strand) / 0.13, 2.0)), ringB = exp(-pow((up - 0.24 + 0.10 * strand) / 0.24, 2.0)); totalEmissiveRadiance += (diffuseColor.rgb * 1.6 + 0.045) * bright * (0.62 * ringA + 0.18 * ringB) * smoothstep(0.35, 0.95, vLight) * smoothstep(-0.1, 0.5, normal.z); totalEmissiveRadiance += diffuseColor.rgb * bright * edge * 0.45; }
  else if (is(15.0)) { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.6); totalEmissiveRadiance += (diffuseColor.rgb * 1.5 + 0.02) * bright * rim * 1.1; }
  else if (is(16.0)) { float fold = exp(-pow((normal.y - 0.32) / 0.22, 2.0)); totalEmissiveRadiance += (diffuseColor.rgb * 0.9 + 0.03) * bright * (0.34 * fold + 0.4 * edge); }
  else totalEmissiveRadiance += diffuseColor.rgb * bright * edge * (is(4.0) || is(11.0) || is(12.0) ? 0.55 : 0.28); }`;

/** The one material of a whole person: what is skin, hair or cloth stands in the corners. hollow: 1 hides the head and what grows on it, for a camera inside. */
export function personMaterial(face: Face, hollow: { value: number } = { value: 0 }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: DoubleSide }); m.customProgramCacheKey = () => 'chibi-person';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, face, { uHollow: hollow, uDigits: digits }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uHollow;\n${VERTEX_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${HOLLOW}`).replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n${VERTEX}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`).replace('#include <color_fragment>', COLOR).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <normal_fragment_maps>', NORMAL).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = is(8.0) ? 0.85 : is(17.0) ? 0.55 : 0.0;')
      .replace('#include <aomap_fragment>', `float ambientOcclusion = vStuff < 1.5 ? mix(1.0, vLight, 0.55) : vLight; reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion * ambientOcclusion; reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.45);\n${GLOW}`); lampLit(s);
  };
  return m;
}
