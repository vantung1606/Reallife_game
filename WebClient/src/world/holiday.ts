import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Points, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

export interface Feast { code: 'noel' | 'newyear' | 'tet' | 'moon'; name: string; wish: string; last: string; gift: number; taken: boolean }
const TINTS: Record<Feast['code'], number[]> = { noel: [0xd6402f, 0x3f9a4f, 0xffc24d], newyear: [0xffc24d, 0x58b7d4, 0xff7f9e], tet: [0xd8322a, 0xffb52e], moon: [0xff8a2e, 0xffd24d, 0xe8483f] };
const BURSTS = 7, SPARKS = 130, SEEN = 150;

/** Round paper lanterns under the street lamps, and fireworks over the city park in the evening. Everybody sees the same ones: they follow from the time alone. */
export class HolidayView {
  readonly object = new Group(); private lanterns: InstancedMesh | null = null; private tassels: InstancedMesh | null = null; private readonly sky: Points<BufferGeometry, ShaderMaterial>; private code = ''; private near = new Vector3(1e9, 0, 0);
  constructor(private readonly posts: readonly { x: number; z: number; turn: number; scale: number }[], over: { x: number; z: number }, private readonly height: (x: number, z: number) => number) {
    const n = BURSTS * SPARKS, g = new BufferGeometry(), way = new Float32Array(n * 3), of = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i % SPARKS, y = 1 - 2 * (k + 0.5) / SPARKS, r = Math.sqrt(1 - y * y), a = k * 2.399963; way.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); of[i] = Math.floor(i / SPARKS); } g.setAttribute('position', new BufferAttribute(way, 3)); g.setAttribute('burst', new BufferAttribute(of, 1));
    this.sky = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, tall: { value: 800 }, tint: { value: [new Color(), new Color(), new Color()] } }, vertexShader: `attribute float burst; uniform float time; uniform float tall; uniform vec3 tint[3]; varying vec3 c; varying float a;
      float h(float n) { return fract(sin(n * 91.345 + 17.13) * 4375.85); }
      void main() { float turn = time / 5.0 + burst / ${BURSTS}.0, id = floor(turn) * 7.0 + burst, t = fract(turn) * 5.0; vec3 at = vec3((h(id) - 0.5) * 90.0, 30.0 + h(id + 3.0) * 20.0, (h(id + 5.0) - 0.5) * 60.0); float up = clamp(t / 1.2, 0.0, 1.0), b = max(0.0, t - 1.2), wide = 10.0 + h(id + 9.0) * 8.0;
      vec3 p = vec3(at.x, at.y * (1.0 - (1.0 - up) * (1.0 - up)), at.z) + position * (b > 0.0 ? wide * (1.0 - exp(-b * 1.9)) : 0.15) - vec3(0.0, b * b * 1.5, 0.0); float k = h(id + 11.0) * 3.0; c = k < 1.0 ? tint[0] : k < 2.0 ? tint[1] : tint[2]; c = mix(c, vec3(1.0), 0.35 * exp(-b * 3.0)); a = b > 0.0 ? exp(-b * 1.25) * (0.75 + 0.25 * sin(b * 40.0 + position.x * 50.0)) : 0.6 * step(0.05, t); vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(tall * (b > 0.0 ? 1.5 : 0.5) / -q.z, 2.0, b > 0.0 ? 16.0 : 5.0); }`,
      fragmentShader: 'varying vec3 c; varying float a; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || a < 0.02) discard; gl_FragColor = vec4(c * 2.4, a * (1.0 - d * d)); }' })); this.sky.position.set(over.x, 0, over.z); this.sky.frustumCulled = false; this.sky.visible = false; this.object.add(this.sky);
  }
  show(feast: Feast | null) {
    if ((feast?.code ?? '') === this.code) return; this.code = feast?.code ?? ''; for (const m of [this.lanterns, this.tassels]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.lanterns = this.tassels = null; if (!feast) return;
    const tint = TINTS[feast.code], ball = new SphereGeometry(0.21, 14, 10); ball.scale(1, 0.82, 1); const string = new CylinderGeometry(0.02, 0.05, 0.24, 8); string.translate(0, -0.28, 0); this.lanterns = new InstancedMesh(ball, new MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0 }), 48); this.tassels = new InstancedMesh(string, new MeshStandardMaterial({ color: 0xffc24d, roughness: 0.7 }), 48);
    const paint = this.lanterns.material as MeshStandardMaterial; paint.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#elif defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance *= vColor.rgb;\n#endif'); }; for (let i = 0; i < 48; i++) this.lanterns.setColorAt(i, new Color(tint[i % tint.length]));
    for (const m of [this.lanterns, this.tassels]) { m.frustumCulled = false; m.count = 0; this.object.add(m); } (this.sky.material.uniforms.tint.value as Color[]).forEach((c, i) => c.set(tint[i % tint.length])); this.near.x = 1e9;
  }
  /** now: seconds of the real clock. hour: of the city. */
  update(focus: Vector3, night: number, hour: number, tall: number, outside: boolean) {
    const on = this.code !== '' && outside; if (this.lanterns && this.tassels) {
      this.lanterns.visible = this.tassels.visible = on; (this.lanterns.material as MeshStandardMaterial).emissiveIntensity = night * 1.1;
      if (on && Math.hypot(focus.x - this.near.x, focus.z - this.near.z) > 12) { this.near.copy(focus); const m = new Matrix4(), all = this.posts.map((p, i) => ({ p, i, d: Math.hypot(p.x - focus.x, p.z - focus.z) })).filter(q => q.d < SEEN).sort((a, b) => a.d - b.d).slice(0, 48); all.forEach(({ p, i }, k) => { m.makeTranslation(p.x + Math.sin(p.turn) * 0.78 * p.scale, this.height(p.x, p.z) + 3.45 * p.scale, p.z + Math.cos(p.turn) * 0.78 * p.scale); this.lanterns!.setMatrixAt(k, m); this.tassels!.setMatrixAt(k, m); const t = TINTS[this.code as Feast['code']]; this.lanterns!.setColorAt(k, new Color(t[i % t.length])); }); for (const o of [this.lanterns, this.tassels]) { o.count = all.length; o.instanceMatrix.needsUpdate = true; } this.lanterns.instanceColor!.needsUpdate = true; }
    }
    this.sky.visible = on && hour >= 19 && hour < 22.5; if (this.sky.visible) { this.sky.material.uniforms.time.value = Date.now() / 1000 % 3600; this.sky.material.uniforms.tall.value = tall; }
  }
}
