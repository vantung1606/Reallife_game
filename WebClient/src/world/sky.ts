import { BackSide, Color, DirectionalLight, Fog, HemisphereLight, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, type WebGLRenderer } from 'three';

export const HAZE = new Color(0.62, 0.72, 0.82);
/** Mid-morning sky with drifting clouds, and the sun light that follows the player. */
export class Sky {
  readonly sunDirection = new Vector3(0.52, 0.62, 0.58).normalize();
  readonly sun = new DirectionalLight('#ffeacb', 3.4);
  private readonly dome: Mesh<SphereGeometry, ShaderMaterial>;
  constructor(scene: Scene, renderer: WebGLRenderer, shadowSize: number) {
    this.dome = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { sun: { value: this.sunDirection }, haze: { value: HAZE }, time: { value: 0 } },
      vertexShader: 'varying vec3 dir; void main() { dir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 dir; uniform vec3 sun, haze; uniform float time;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * n(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(dir); float up = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
          vec3 c = mix(haze, vec3(0.13, 0.33, 0.68), pow(up, 0.5));
          c += vec3(1.0, 0.8, 0.55) * (pow(s, 900.0) * 12.0 + pow(s, 24.0) * 0.18);
          if (d.y < 0.0) c = mix(haze, vec3(0.34, 0.35, 0.31), smoothstep(0.0, 0.25, -d.y));
          if (d.y > 0.02) { vec2 p = d.xz / (d.y + 0.12) * 1.3 + time * 0.004; float m = smoothstep(0.5, 0.78, cloud(p)), shade = cloud(p + sun.xz * 0.12); c = mix(c, mix(vec3(1.0, 0.98, 0.95), vec3(0.62, 0.68, 0.76), smoothstep(0.45, 0.8, shade)), m * smoothstep(0.02, 0.22, d.y) * 0.9); }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    const studio = new Scene(), copy = this.dome.clone(); copy.material = this.dome.material.clone(); copy.material.uniforms.sun.value = this.sunDirection; studio.add(copy);
    const pmrem = new PMREMGenerator(renderer); scene.environment = pmrem.fromScene(studio, 0.02).texture; scene.environmentIntensity = 0.75; pmrem.dispose(); copy.material.dispose();
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    scene.add(this.dome, this.sun, this.sun.target, new HemisphereLight('#cfe0f2', '#8a8069', 0.75));
    scene.fog = new Fog(HAZE, 120, 1500);
  }
  update(focus: Vector3, radius: number, time: number, scene: Scene, altitude: number) {
    this.dome.material.uniforms.time.value = time;
    const cam = this.sun.shadow.camera;
    if (cam.right !== radius) { cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = 420; cam.updateProjectionMatrix(); }
    // Snap to whole shadow texels: otherwise edges shimmer while walking.
    const step = radius * 2 / this.sun.shadow.mapSize.x * 8, x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.sunDirection).multiplyScalar(200).add(this.sun.target.position);
    const fog = scene.fog as Fog; fog.near = 120 + altitude * 2; fog.far = 1500 + altitude * 5;
  }
}
