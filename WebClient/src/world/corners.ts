import { type Camera, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, RedFormat, type Scene, ShaderMaterial, UnsignedIntType, Vector2, type WebGLRenderer, WebGLRenderTarget } from 'three';

const PASS = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const PLACE = `uniform sampler2D depth; uniform mat4 unproject; varying vec2 at;
  vec3 place(vec2 p) { vec4 q = unproject * vec4(vec3(p, texture2D(depth, p).r) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }`;

/** Soft shade where surfaces meet (screen-space ambient occlusion): the picture is drawn once, its depth tells how enclosed every point is. */
export class Corners {
  private readonly picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }); private readonly shade = new WebGLRenderTarget(1, 1, { format: RedFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly size = new Vector2(); private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly sheet = new Mesh(new PlaneGeometry(2, 2)); private readonly find: ShaderMaterial; private readonly join: ShaderMaterial;
  constructor(samples = 4) {
    this.picture.samples = samples; const d = this.picture.depthTexture = new DepthTexture(1, 1, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter; const unproject = { value: new Matrix4() }, depth = { value: d };
    this.find = new ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { depth, unproject, project: { value: new Matrix4() }, texel: { value: new Vector2() } }, vertexShader: PASS, fragmentShader: `${PLACE} uniform mat4 project; uniform vec2 texel;
      void main() {
        float d = texture2D(depth, at).r; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; } vec3 p = place(at); float away = -p.z; if (away > 70.0) { gl_FragColor = vec4(1.0); return; }
        // The flatter side of each axis gives the surface, so edges do not bend it.
        vec3 r = place(at + vec2(texel.x, 0.0)) - p, l = p - place(at - vec2(texel.x, 0.0)), u = place(at + vec2(0.0, texel.y)) - p, b = p - place(at - vec2(0.0, texel.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0); float turn = (cell.x * 4.0 + cell.y) * 2.399, reach = 0.85 + away * 0.015, sum = 0.0; vec2 span = reach * vec2(project[0][0], project[1][1]) * 0.5 / away; span = min(span, vec2(0.16));
        for (int i = 0; i < 12; i++) { float k = (float(i) + 0.5) / 12.0, a = turn + float(i) * 2.399; vec3 v = place(at + vec2(cos(a), sin(a)) * span * sqrt(k)) - p; float l2 = dot(v, v), high = dot(v, n) / sqrt(l2 + 1e-5); sum += max(0.0, high - 0.1) * (1.0 - smoothstep(0.0, reach * reach, l2)); }
        gl_FragColor = vec4(vec3(pow(max(0.0, 1.0 - sum / 12.0 * 5.5), 1.3) * (1.0 - smoothstep(45.0, 70.0, away)) + smoothstep(45.0, 70.0, away)), 1.0);
      }` });
    this.join = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { depth, unproject, picture: { value: this.picture.texture }, shade: { value: this.shade.texture }, texel: this.find.uniforms.texel }, vertexShader: PASS, fragmentShader: `${PLACE} uniform sampler2D picture, shade; uniform vec2 texel;
      void main() {
        // The pattern of the search repeats every four pixels, so an average over four removes it; other surfaces stay out.
        float z = place(at).z, sum = 0.0, all = 0.0; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec2 q = at + (vec2(float(i), float(j)) - 1.5) * texel; float w = 1.0 / (1.0 + 18.0 * abs(place(q).z - z)); sum += texture2D(shade, q).r * w; all += w; }
        gl_FragColor = vec4(texture2D(picture, at).rgb * mix(0.2, 1.0, sum / all), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }); this.sheet.frustumCulled = false;
  }
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    renderer.getDrawingBufferSize(this.size); const { x: w, y: h } = this.size, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); if (this.picture.width !== w || this.picture.height !== h) { this.picture.setSize(w, h); this.shade.setSize(hw, hh); this.find.uniforms.texel.value.set(1 / hw, 1 / hh); }
    renderer.setRenderTarget(this.picture); renderer.render(scene, camera); this.find.uniforms.project.value.copy(camera.projectionMatrix); this.find.uniforms.unproject.value.copy(camera.projectionMatrixInverse);
    const { info } = renderer, reset = info.autoReset; info.autoReset = false; this.sheet.material = this.find; renderer.setRenderTarget(this.shade); renderer.render(this.sheet, this.eye as Camera); this.sheet.material = this.join; renderer.setRenderTarget(null); renderer.render(this.sheet, this.eye as Camera); info.autoReset = reset;
  }
  dispose() { this.picture.depthTexture?.dispose(); this.picture.dispose(); this.shade.dispose(); this.find.dispose(); this.join.dispose(); this.sheet.geometry.dispose(); }
}
