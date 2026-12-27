import { BufferAttribute, BufferGeometry, Color, LineSegments, ShaderMaterial, type Camera, Vector3, Vector4 } from 'three';
import type { Rect } from './types';

export type WeatherKind = 'clear' | 'cloudy' | 'wind' | 'fog' | 'rain' | 'storm';
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: 'Trời quang', cloudy: 'Nhiều mây', wind: 'Gió lớn', fog: 'Sương mù', rain: 'Mưa', storm: 'Mưa dông' };
interface Air { /** How much of the sky is covered, 0 to 1. */ cover: number; rain: number; fog: number; wind: number; thunder: number }
const AIR: Record<WeatherKind, Air> = {
  clear: { cover: 0, rain: 0, fog: 0, wind: 0.12, thunder: 0 }, cloudy: { cover: 0.72, rain: 0, fog: 0.04, wind: 0.25, thunder: 0 }, wind: { cover: 0.35, rain: 0, fog: 0, wind: 1, thunder: 0 },
  fog: { cover: 0.6, rain: 0, fog: 1, wind: 0, thunder: 0 }, rain: { cover: 0.92, rain: 0.65, fog: 0.22, wind: 0.35, thunder: 0 }, storm: { cover: 1, rain: 1, fog: 0.32, wind: 0.95, thunder: 1 }
};
/** Seconds for the sky to change, for streets to get wet and to dry again. */
const CHANGE = 9, WETTING = 18, DRYING = 80;
/** What the materials of the street need to know. */
export const wetness = { wet: { value: 0 }, rainfall: { value: 0 }, rainTime: { value: 0 } };
/** How far leaves and grass bend; sway is a clock that runs faster in the wind. */
export const breeze = { force: { value: 0 }, sway: 0 };

/** The weather as this screen shows it: moves gently towards what the server says. */
export class Weather {
  kind: WeatherKind = 'clear'; readonly air: Air = { ...AIR.clear }; /** 0 to 1 while lightning lights the sky. */ flash = 0; private next = 6; private fresh = true;
  onThunder: (delay: number) => void = () => {};
  set(kind: WeatherKind, atOnce = false) { this.kind = kind; if (atOnce || this.fresh) { Object.assign(this.air, AIR[kind]); wetness.wet.value = AIR[kind].rain ? 1 : 0; } this.fresh = false; }
  update(dt: number) {
    const a = this.air, goal = AIR[this.kind], k = 1 - Math.exp(-dt / CHANGE); for (const n of Object.keys(goal) as (keyof Air)[]) a[n] += (goal[n] - a[n]) * k;
    wetness.wet.value = Math.min(1, Math.max(0, wetness.wet.value + (a.rain > 0.12 ? a.rain * dt / WETTING : -dt / DRYING))); wetness.rainfall.value = a.rain; wetness.rainTime.value = (wetness.rainTime.value + dt) % 1000;
    breeze.force.value = a.wind; breeze.sway += dt * (0.8 + a.wind * 1.3); this.flash = Math.max(0, this.flash - dt * 3.2);
    if (a.thunder > 0.5 && (this.next -= dt) < 0) { this.next = 7 + Math.random() * 16; this.flash = 0.7 + Math.random() * 0.3; this.onThunder(0.4 + Math.random() * 3); }
  }
}

const BOX = new Vector3(26, 15, 26), ROOFS = 6;
/** What keeps the rain off: the walls with the eaves around them, and how high the roof is. */
export interface Roof extends Rect { top: number }
/** Falling rain in a box that follows the eye. Everything moves in the vertex shader, so it costs one small draw call. */
export class Rain {
  readonly object: LineSegments; private readonly uniforms = { time: { value: 0 }, eye: { value: new Vector3() }, slant: { value: 0 }, amount: { value: 0 }, tint: { value: new Color() }, box: { value: BOX }, roofs: { value: Array.from({ length: ROOFS }, () => new Vector4()) }, tops: { value: new Array<number>(ROOFS).fill(-1) } };
  constructor(drops: number) {
    const at = new Float32Array(drops * 6), end = new Float32Array(drops * 2); for (let i = 0; i < drops; i++) { const p = [Math.random(), Math.random(), Math.random()]; at.set(p, i * 6); at.set(p, i * 6 + 3); end[i * 2 + 1] = 1; }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('end', new BufferAttribute(end, 1));
    this.object = new LineSegments(g, new ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: `attribute float end; uniform float time, slant, amount; uniform vec3 eye, box; uniform vec4 roofs[${ROOFS}]; uniform float tops[${ROOFS}]; varying float seen;
        void main() {
          float own = fract(position.x * 71.3 + position.z * 13.7), speed = 9.0 + 4.0 * own; vec3 fall = vec3(slant * 3.2, -speed, slant * 1.4);
          vec3 p = position * box + fall * time; p = mod(p - eye, box) - box * 0.5 + eye; p.y += box.y * 0.18; p -= normalize(fall) * end * (0.28 + 0.3 * own);
          float away = distance(p, eye); seen = step(own, amount) * smoothstep(1.0, 3.0, away) * (1.0 - smoothstep(9.0, 13.0, away)) * mix(0.5, 1.0, end) * step(0.1, p.y);
          for (int i = 0; i < ${ROOFS}; i++) if (p.y < tops[i] && p.x > roofs[i].x && p.z > roofs[i].y && p.x < roofs[i].z && p.z < roofs[i].w) seen = 0.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 tint; varying float seen; void main() { if (seen < 0.01) discard; gl_FragColor = vec4(tint, seen * 0.55);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.object.frustumCulled = false; this.object.visible = false; this.object.renderOrder = 5;
  }
  /** The roofs around, under which no drop falls. */
  under(roofs: readonly Roof[]) { for (let i = 0; i < ROOFS; i++) { const r = roofs[i]; this.uniforms.tops.value[i] = r ? r.top : -1; if (r) this.uniforms.roofs.value[i].set(r.x0, r.z0, r.x1, r.z1); } }
  /** How many of the drops are drawn. */
  set drops(n: number) { this.object.geometry.setDrawRange(0, Math.min(n, this.object.geometry.attributes.end.count / 2) * 2); }
  update(eye: Camera, weather: Weather, night: number, sheltered: boolean) {
    const u = this.uniforms; this.object.visible = weather.air.rain > 0.03 && !sheltered && eye.position.y < 40; if (!this.object.visible) return;
    u.time.value = wetness.rainTime.value; u.eye.value.copy(eye.position); u.slant.value = weather.air.wind; u.amount.value = weather.air.rain; const v = 0.62 - 0.42 * night; u.tint.value.setRGB(v, v * 1.05, v * 1.12);
  }
}
