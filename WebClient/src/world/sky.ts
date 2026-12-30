import { BackSide, Color, DirectionalLight, Fog, HemisphereLight, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Texture, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { daylight, type Daylight } from './daylight';
import { nightLight } from './night';
import type { Weather } from './weather';

/** Reflections are refreshed after this many city minutes; drawing them takes several milliseconds. */
const REFRESH = 10;
/** The sky through a whole day, with the sun or moon light that follows the player. */
const UNDER_ROOF = new Vector3(0.28, 1, 0.2).normalize(), LAMP = new Color().setRGB(1, 0.94, 0.85);
export class Sky {
  readonly sun = new DirectionalLight('#fff', 3.4); now: Daylight = daylight(600);
  private readonly fill = new HemisphereLight('#fff', '#fff', 0.75); private readonly direction = new Vector3(); /** Where shadows fall from: follows the sun in steps too small to see, so that shadows of houses can be kept for a while. */ private readonly cast = new Vector3(); private readonly dome: Mesh<SphereGeometry, ShaderMaterial>; private readonly studio = new Scene(); private readonly pmrem: PMREMGenerator; private reflected = -1e9; private reflection: WebGLRenderTarget | null = null;
  private readonly uniforms = { sun: { value: new Vector3() }, zenith: { value: new Color() }, haze: { value: new Color() }, time: { value: 0 }, night: { value: 0 }, day: { value: 1 }, cover: { value: 0 }, flash: { value: 0 }, mist: { value: 0 }, closed: { value: 0 } };
  /** What the sky looked like when reflections were last drawn. */ private mirrored = 0; private readonly air = { fog: 0, rain: 0 };
  /** Fixed daylight for the character studio. */
  readonly studioLight: Texture;
  constructor(private readonly scene: Scene, renderer: WebGLRenderer, shadowSize: number, plain = false) {
    this.dome = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 dir; void main() { dir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 dir; uniform vec3 sun, haze, zenith; uniform float time, night, day, cover, flash, mist, closed;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < ${plain ? 3 : 5}; k++) { s += a * n(p); p = mat2(1.62, 1.22, -1.22, 1.62) * p + 17.1; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(dir), moon = normalize(vec3(-sun.x, -sun.y, 0.55)); float up = max(d.y, 0.0), s = max(dot(d, sun), 0.0), low = exp(-sun.y * sun.y * 30.0);
          vec3 c = mix(haze, zenith, pow(up, mix(0.38, 0.5, day)));
          // Near sunrise and sunset the sky opposite the sun stays blue-grey.
          c = mix(c, mix(zenith, vec3(0.32, 0.30, 0.42), 0.55), low * 0.6 * (1.0 - smoothstep(-0.7, 0.6, dot(normalize(d.xz + 1e-4), normalize(sun.xz)))) * day);
          vec3 warm = mix(vec3(1.0, 0.45, 0.16), vec3(1.0, 0.8, 0.55), smoothstep(0.0, 0.4, sun.y)); float above = smoothstep(-0.12, 0.06, sun.y) * (1.0 - cover * 0.94);
          c += warm * above * (pow(s, 900.0) * 12.0 + pow(s, 24.0) * 0.18 + low * pow(s, 5.0) * 0.35);
          if (night > 0.01 && d.y > 0.0) {
            vec2 q = d.xz / (d.y + 0.35) * 95.0, cell = floor(q); float star = h(cell), size = length(fract(q) - 0.5 - (vec2(h(cell + 3.1), h(cell + 7.7)) - 0.5) * 0.6);
            c += vec3(0.85, 0.92, 1.0) * step(0.965, star) * smoothstep(0.16, 0.0, size) * (star - 0.955) * 26.0 * night * smoothstep(0.03, 0.3, d.y) * (0.75 + 0.25 * sin(time * 2.0 + star * 900.0));
            float m = dot(d, moon), disc = smoothstep(0.99955, 0.99968, m); c = mix(c, vec3(1.0, 0.96, 0.86) * (0.75 + 0.35 * n(d.xy * 90.0)), disc * night); c += vec3(0.30, 0.36, 0.5) * pow(max(m, 0.0), 260.0) * 0.5 * night;
          }
          if (d.y < 0.0) c = mix(haze, mix(vec3(0.012, 0.014, 0.016), vec3(0.34, 0.35, 0.31), day), smoothstep(0.0, 0.25, -d.y) * (1.0 - closed));
          if (d.y > 0.02) {
            vec2 p = d.xz / (d.y + 0.14) * 1.15 + time * 0.005; float heap = cloud(p * 0.82) * 0.78 + 0.26 * n(p * 1.9 + 5.0), m = smoothstep(mix(0.56, 0.06, cover), mix(0.63, 0.36, cover), heap), shade = 0.7 * smoothstep(0.62, 0.86, heap + 0.12 * (n(p * 1.7 + sun.xz) - 0.5));
            vec3 lightSide = mix(mix(vec3(0.28, 0.28, 0.45), vec3(1.0, 0.985, 0.96), day), vec3(1.0, 0.86, 0.84), low * 0.72 * above), darkSide = mix(mix(vec3(0.16, 0.18, 0.32), vec3(0.90, 0.88, 0.97), day), vec3(0.95, 0.62, 0.70), low * 0.72 * above);
            // Under a closed cover the clouds themselves are grey and heavy.
            lightSide = mix(lightSide, vec3(dot(lightSide, vec3(0.33))) * vec3(0.60, 0.63, 0.67), cover); darkSide = mix(darkSide, vec3(dot(darkSide, vec3(0.33))) * vec3(0.46, 0.49, 0.54), cover);
            c = mix(c, mix(lightSide, darkSide, shade), m * smoothstep(0.02, 0.22, d.y) * mix(0.9, 0.97, cover));
            c += vec3(0.75, 0.82, 1.0) * flash * (0.35 + 0.9 * smoothstep(0.35, 0.7, cloud(p * 0.7 + 3.0)));
          }
          // Mist hides the sky as it hides the far end of the street.
          if (d.y > 0.0) c = mix(c, haze, mist * (1.0 - 0.45 * smoothstep(0.25, 1.0, d.y)));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 10; /* after everything solid, so that hidden sky costs nothing */ this.studio.add(this.dome.clone()); this.pmrem = new PMREMGenerator(renderer);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    scene.fog = new Fog('#fff', 120, 1500); scene.add(this.dome, this.sun, this.sun.target, this.fill); this.setTime(600); const other = new PMREMGenerator(renderer); this.studioLight = other.fromScene(this.studio, 0.02).texture; other.dispose();
  }
  /** Another size of the shadow map, or none at all. */
  setShadows(on: boolean, size: number) { this.sun.castShadow = on; const s = this.sun.shadow; if (s.mapSize.x === size) return; s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
  /** In a room the shadow-casting light hangs under the ceiling. */
  indoors = false; /** The light changes over a few frames when somebody walks through a door. */ glide = false; private shelter = 0;
  setTime(minute: number, weather?: Weather) {
    const d = this.now = daylight(minute), u = this.uniforms; u.sun.value.set(...d.sun); u.zenith.value.setRGB(...d.zenith); u.haze.value.setRGB(...d.haze); u.night.value = d.night; u.day.value = Math.min(1, Math.max(0, (d.sun[1] + 0.1) / 0.34));
    this.direction.set(...d.light); this.sun.color.setRGB(...d.lightColor); this.sun.intensity = d.lightPower; this.fill.color.setRGB(...d.skyFill); this.fill.groundColor.setRGB(...d.groundFill); this.fill.intensity = d.fillPower; { const to = this.indoors ? 1 : 0; this.shelter = this.glide && Math.abs(to - this.shelter) > 0.02 ? this.shelter + (to - this.shelter) * 0.16 : to; const k = this.shelter; if (k) { this.direction.lerp(UNDER_ROOF, k).normalize(); this.sun.color.lerp(LAMP, k); this.sun.intensity += (1.5 - this.sun.intensity) * k; } } const fog = (this.scene.fog as Fog).color.setRGB(...d.haze); nightLight.night.value = d.night; nightLight.lit.value = d.lit;
    const a = weather?.air, cover = a?.cover ?? 0; u.cover.value = cover; u.flash.value = weather?.flash ?? 0; u.mist.value = Math.min(1, (a?.fog ?? 0) * 1.15); this.air.fog = a?.fog ?? 0; this.air.rain = a?.rain ?? 0;
    if (a && (cover > 0.001 || a.fog > 0.001)) {
      // Clouds take the sun away, make the light even and the colours grey; heavy weather switches the lamps on by day.
      const dim = 1 - 0.28 * cover - 0.2 * a.rain, grey = (c: Color, part: number, bright: number) => { const l = (c.r * 0.3 + c.g * 0.59 + c.b * 0.11) * bright; c.r += (l * 0.96 - c.r) * part; c.g += (l * 1.0 - c.g) * part; c.b += (l * 1.06 - c.b) * part; };
      grey(u.haze.value, Math.max(cover * 0.85, a.fog), dim + 0.12 * a.fog); grey(u.zenith.value, cover * 0.9, dim * 1.5); fog.copy(u.haze.value); const gloom = Math.max(0, a.rain * 0.75 + a.fog * 0.45 - 0.2); nightLight.night.value = Math.max(d.night, Math.min(0.6, gloom)); nightLight.lit.value = Math.max(d.lit, 0.62 * gloom);
      if (!this.indoors) { this.sun.intensity *= 1 - 0.93 * Math.max(cover ** 1.5, a.fog * 0.9); grey(this.fill.color, cover * 0.8, 1); this.fill.intensity *= 1 + 0.35 * cover - 0.3 * a.rain; this.fill.intensity += (weather!.flash) * 2.2; }
    }
    const state = cover + this.air.fog; if (Math.abs(minute - this.reflected) < REFRESH && Math.abs(state - this.mirrored) < 0.12) return;
    this.mirrored = state; this.reflected = minute; if (this.reflection) { this.pmrem.fromScene(this.studio, 0.02); return; }
    this.reflection = this.pmrem.fromScene(this.studio, 0.02) as WebGLRenderTarget; this.scene.environment = this.reflection.texture; this.scene.environmentIntensity = 0.75;
    // Later pictures go into this same one: a new one would have every material set up again, all in one frame.
    const same = this.pmrem as unknown as { _allocateTarget?: () => WebGLRenderTarget }, first = this.reflection; if (typeof same._allocateTarget === 'function') same._allocateTarget = () => first; else this.reflection = null;
  }
  update(focus: Vector3, radius: number, time: number, altitude: number, sight = Infinity) {
    this.uniforms.time.value = time;
    const cam = this.sun.shadow.camera;
    if (cam.right !== radius) { cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = 420; cam.updateProjectionMatrix(); }
    // Snap to whole shadow texels: otherwise edges shimmer while walking.
    const texels = radius * 2 / this.sun.shadow.mapSize.x * 8, step = texels * Math.max(1, Math.round(radius / 40 / texels)), x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step;
    this.sun.target.position.set(x, 0, z); if (this.cast.angleTo(this.direction) > 0.0022) this.cast.copy(this.direction); this.sun.position.copy(this.cast).multiplyScalar(200).add(this.sun.target.position);
    const fog = this.scene.fog as Fog; // Seen from high above, mist lies over the city instead of hiding it.
    const { fog: mist, rain } = this.air, clear = (1 - mist) ** 2 * (1 - 0.45 * rain); fog.near = (2 + 118 * clear) + altitude * 2; fog.far = (75 + 1425 * clear * (1 - 0.4 * rain)) + altitude * (5 + 6 * mist);
    // Where the view ends, haze closes it. Below the horizon the sky has the same colour then.
    this.uniforms.closed.value = sight < 1e4 ? 1 : 0; fog.far = Math.min(fog.far, sight * 0.97); fog.near = Math.min(fog.near, fog.far * 0.5);
  }
}
