import { BackSide, Color, DirectionalLight, Fog, HemisphereLight, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Texture, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { daylight, type Daylight } from './daylight';
import { nightLight } from './night';

/** Reflections are refreshed after this many city minutes; drawing them takes several milliseconds. */
const REFRESH = 10;
/** The sky through a whole day, with the sun or moon light that follows the player. */
export class Sky {
  readonly sun = new DirectionalLight('#fff', 3.4); now: Daylight = daylight(600);
  private readonly fill = new HemisphereLight('#fff', '#fff', 0.75); private readonly direction = new Vector3(); private readonly dome: Mesh<SphereGeometry, ShaderMaterial>; private readonly studio = new Scene(); private readonly pmrem: PMREMGenerator; private reflected = -1e9; private reflection: WebGLRenderTarget | null = null;
  private readonly uniforms = { sun: { value: new Vector3() }, zenith: { value: new Color() }, haze: { value: new Color() }, time: { value: 0 }, night: { value: 0 }, day: { value: 1 } };
  /** Fixed daylight for the character studio. */
  readonly studioLight: Texture;
  constructor(private readonly scene: Scene, renderer: WebGLRenderer, shadowSize: number) {
    this.dome = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 dir; void main() { dir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 dir; uniform vec3 sun, haze, zenith; uniform float time, night, day;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * n(p); p = mat2(1.62, 1.22, -1.22, 1.62) * p + 17.1; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(dir), moon = normalize(vec3(-sun.x, -sun.y, 0.55)); float up = max(d.y, 0.0), s = max(dot(d, sun), 0.0), low = exp(-sun.y * sun.y * 30.0);
          vec3 c = mix(haze, zenith, pow(up, mix(0.38, 0.5, day)));
          // Near sunrise and sunset the sky opposite the sun stays blue-grey.
          c = mix(c, mix(zenith, vec3(0.32, 0.30, 0.42), 0.55), low * 0.6 * (1.0 - smoothstep(-0.7, 0.6, dot(normalize(d.xz + 1e-4), normalize(sun.xz)))) * day);
          vec3 warm = mix(vec3(1.0, 0.45, 0.16), vec3(1.0, 0.8, 0.55), smoothstep(0.0, 0.4, sun.y)); float above = smoothstep(-0.12, 0.06, sun.y);
          c += warm * above * (pow(s, 900.0) * 12.0 + pow(s, 24.0) * 0.18 + low * pow(s, 5.0) * 0.35);
          if (night > 0.01 && d.y > 0.0) {
            vec2 q = d.xz / (d.y + 0.35) * 95.0, cell = floor(q); float star = h(cell), size = length(fract(q) - 0.5 - (vec2(h(cell + 3.1), h(cell + 7.7)) - 0.5) * 0.6);
            c += vec3(0.85, 0.92, 1.0) * step(0.965, star) * smoothstep(0.16, 0.0, size) * (star - 0.955) * 26.0 * night * smoothstep(0.03, 0.3, d.y) * (0.75 + 0.25 * sin(time * 2.0 + star * 900.0));
            float m = dot(d, moon), disc = smoothstep(0.99955, 0.99968, m); c = mix(c, vec3(1.0, 0.96, 0.86) * (0.75 + 0.35 * n(d.xy * 90.0)), disc * night); c += vec3(0.30, 0.36, 0.5) * pow(max(m, 0.0), 260.0) * 0.5 * night;
          }
          if (d.y < 0.0) c = mix(haze, mix(vec3(0.012, 0.014, 0.016), vec3(0.34, 0.35, 0.31), day), smoothstep(0.0, 0.25, -d.y));
          if (d.y > 0.02) {
            vec2 p = d.xz / (d.y + 0.12) * 1.3 + time * 0.004; float m = smoothstep(0.5, 0.78, cloud(p)), shade = smoothstep(0.45, 0.8, cloud(p + sun.xz * 0.12));
            vec3 lightSide = mix(mix(vec3(0.05, 0.055, 0.075), vec3(1.0, 0.98, 0.95), day), warm * vec3(1.0, 0.95, 1.05), low * 0.7 * above), darkSide = mix(mix(vec3(0.02, 0.024, 0.036), vec3(0.62, 0.68, 0.76), day), vec3(0.42, 0.30, 0.36), low * 0.7 * above);
            c = mix(c, mix(lightSide, darkSide, shade), m * smoothstep(0.02, 0.22, d.y) * 0.9);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.studio.add(this.dome.clone()); this.pmrem = new PMREMGenerator(renderer);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    scene.fog = new Fog('#fff', 120, 1500); scene.add(this.dome, this.sun, this.sun.target, this.fill); this.setTime(600); this.studioLight = this.pmrem.fromScene(this.studio, 0.02).texture;
  }
  /** In a room the shadow-casting light hangs under the ceiling. */
  indoors = false;
  setTime(minute: number) {
    const d = this.now = daylight(minute), u = this.uniforms; u.sun.value.set(...d.sun); u.zenith.value.setRGB(...d.zenith); u.haze.value.setRGB(...d.haze); u.night.value = d.night; u.day.value = Math.min(1, Math.max(0, (d.sun[1] + 0.1) / 0.34));
    this.direction.set(...d.light); this.sun.color.setRGB(...d.lightColor); this.sun.intensity = d.lightPower; this.fill.color.setRGB(...d.skyFill); this.fill.groundColor.setRGB(...d.groundFill); this.fill.intensity = d.fillPower; if (this.indoors) { this.direction.set(0.28, 1, 0.2).normalize(); this.sun.color.setRGB(1, 0.94, 0.85); this.sun.intensity = 1.5; } (this.scene.fog as Fog).color.setRGB(...d.haze); nightLight.night.value = d.night; nightLight.lit.value = d.lit;
    if (Math.abs(minute - this.reflected) < REFRESH) return;
    this.reflected = minute; const old = this.reflection; this.reflection = this.pmrem.fromScene(this.studio, 0.02) as WebGLRenderTarget; this.scene.environment = this.reflection.texture; this.scene.environmentIntensity = 0.75; old?.dispose();
  }
  update(focus: Vector3, radius: number, time: number, altitude: number) {
    this.uniforms.time.value = time;
    const cam = this.sun.shadow.camera;
    if (cam.right !== radius) { cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = 420; cam.updateProjectionMatrix(); }
    // Snap to whole shadow texels: otherwise edges shimmer while walking.
    const step = radius * 2 / this.sun.shadow.mapSize.x * 8, x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.direction).multiplyScalar(200).add(this.sun.target.position);
    const fog = this.scene.fog as Fog; fog.near = 120 + altitude * 2; fog.far = 1500 + altitude * 5;
  }
}
