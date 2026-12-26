import { type BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Fog, Group, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial, MeshStandardMaterial as Standard, PlaneGeometry, Quaternion, Scene, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { assemble, type Paint } from '../people/assemble';
import { faceUniforms, personMaterial } from '../people/material';
import { part } from '../people/parts';

const NONE: ReadonlySet<string> = new Set(), UP = new Vector3(0, 1, 0), leaf = '#7fb35c', bark = '#9b6f4c';
type Spot = [x: number, z: number, size: number, turn?: number];
/** The ground falls away softly, as on a small planet. */
const ground = (x: number, z: number) => { const r = Math.max(0, Math.hypot(x, z) - 1.2); return -0.075 - 0.011 * r * r + 0.05 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.8) * Math.min(1, r / 2); };
/** Numbers that look thrown but are always the same. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** A corner of a village garden around a round wooden floor: behind it a fence, trees, hills and clouds. */
export class Garden {
  readonly object = new Group(); /** What turns together with the person on it. */ readonly floor = new Group(); private readonly material: MeshStandardMaterial = personMaterial(faceUniforms()); private readonly clouds: { mesh: Mesh; x: number; speed: number }[] = []; private readonly owned: { dispose(): void }[] = [this.material]; private time = 0;
  /** rich: more flowers and finer shapes, for devices that can draw them. */
  constructor(scene: Scene, private readonly rich: boolean) { this.backdrop(scene); this.lawn(); scene.add(this.object); this.object.add(this.floor); void this.plant().catch(e => console.warn('The garden stays bare', e)); }

  private backdrop(scene: Scene) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const o = c.getContext('2d')!, g = o.createLinearGradient(0, 0, 0, 256); for (const [at, color] of [[0, '#8fcdf0'], [0.36, '#bfe4f3'], [0.6, '#f3efdc'], [0.75, '#ffe9c8'], [1, '#ffe2bd']] as const) g.addColorStop(at, color); o.fillStyle = g; o.fillRect(0, 0, 4, 256);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; scene.background = t; scene.fog = new Fog('#dcebdc', 7, 30); this.owned.push(t);
  }
  private lawn() {
    const g = new PlaneGeometry(34, 34, 68, 68).rotateX(-Math.PI / 2), p = g.attributes.position, color = new Color(), colors: number[] = [], a = new Color('#a9cf78'), b = new Color('#86ba62'), path = new Color('#e6cfa0'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = 0.5 + 0.5 * Math.sin(x * 1.7 + 2 * Math.sin(z * 0.7)) * Math.cos(z * 1.3 + 1.5 * Math.sin(x * 0.5)), way = Math.exp(-(((x - 0.35 * Math.sin(z * 1.1)) / 0.42) ** 2)) * (z > 0.4 ? 1 : 0); p.setY(i, ground(x, z)); color.copy(a).lerp(b, n).lerp(path, way * 0.9); colors.push(color.r, color.g, color.b); }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3)); g.computeVertexNormals(); const m = new Standard({ vertexColors: true, roughness: 0.95 }), lawn = new Mesh(g, m); lawn.receiveShadow = true; this.object.add(lawn); this.owned.push(g, m);
    const hill = new SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); this.owned.push(hill); for (const [x, z, w, h, c] of [[-9, -15, 9, 3.6, '#a5cf8d'], [7, -17, 11, 4.4, '#97c78c'], [-1, -21, 13, 5.4, '#a8d3a8'], [15, -14, 7, 2.6, '#8fc27a'], [-17, -13, 7, 3, '#93c480']] as const) { const m = new Standard({ color: c, roughness: 1 }), mesh = new Mesh(hill, m); mesh.position.set(x, -3.4, z); mesh.scale.set(w, h, w * 0.55); this.object.add(mesh); this.owned.push(m); }
  }

  private async shape(name: string, level: number, colors: (string | Paint)[]): Promise<BufferGeometry> { const p = await part(`garden/${name}`, level === 0), g = assemble([{ part: p, paints: colors.map(c => (typeof c === 'string' ? { color: c } : c)) }], level, NONE, null); this.owned.push(g); return g; }
  private rows(g: BufferGeometry, spots: Spot[], shadow = false) {
    const mesh = new InstancedMesh(g, this.material, spots.length), m = new Matrix4(), q = new Quaternion(), s = new Vector3(), at = new Vector3(); spots.forEach(([x, z, size, turn = 0], i) => mesh.setMatrixAt(i, m.compose(at.set(x, ground(x, z), z), q.setFromAxisAngle(UP, turn), s.setScalar(size)))); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; this.object.add(mesh); this.owned.push(mesh);
  }
  private async plant() {
    const fine = this.rich ? 0 : 1, deck = new Mesh(await this.shape('be_go', fine, ['#d9a56c', '#a8713f']), this.material); deck.receiveShadow = deck.castShadow = true; this.floor.add(deck);
    const throwing = dice(77), free = (n: number, from: number, to: number, size: number, front = true): Spot[] => { const out: Spot[] = []; while (out.length < n) { const a = throwing() * Math.PI * 2, r = from + (to - from) * Math.sqrt(throwing()), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!front && z > 0.2 || z > 0.4 && Math.abs(x) < 0.75 || out.some(o => Math.hypot(o[0] - x, o[1] - z) < size * 0.14)) continue; out.push([x, z, size * (0.75 + throwing() * 0.5), throwing() * 6.28]); } return out; }, many = this.rich ? 1 : 0.5;
    const [green, white, pink, blue, red, yellow, bush, bush2, fence, round, pine, mushroom, stone] = await Promise.all([this.shape('co', 2, ['#8cc063']), this.shape('hoa_cuc', fine + 1, ['#fffaf0', '#ffc93c', leaf]), this.shape('hoa_cuc', 2, ['#f9a8bd', '#ffe08a', leaf]), this.shape('hoa_cuc', 2, ['#a9c8f5', '#fff3c4', leaf]), this.shape('hoa_tulip', fine + 1, ['#f0686f', '#f0686f', leaf]), this.shape('hoa_tulip', fine + 1, ['#ffd05a', '#ffd05a', leaf]), this.shape('bui_cay', fine + 1, ['#6faa57', '#fff3f0', '#ffc93c']), this.shape('bui_cay', 2, ['#84b95c', '#f79ab0', '#ffe08a']), this.shape('hang_rao', 1, ['#fff8ea']), this.shape('cay_tron', fine + 1, ['#7db75a', bark]), this.shape('cay_thong', 1, ['#5d9f6c', bark]), this.shape('nam', 1, ['#e6574f', '#fff6e6']), this.shape('da', 1, ['#c9c4b6'])]);
    this.rows(green, free(Math.round(90 * many), 0.95, 4.6, 1.15)); this.rows(white, free(Math.round(20 * many), 0.95, 2.6, 1)); this.rows(pink, free(Math.round(20 * many), 1.2, 4, 1.1)); this.rows(blue, free(Math.round(16 * many), 1.6, 4.4, 1.1)); this.rows(red, [[-1.25, -0.45, 1.15, 0.4], [-1.42, -0.2, 1, 2], [-1.12, -0.75, 0.95, 4], [1.55, -1.05, 1.1, 1]]); this.rows(yellow, [[1.18, -0.5, 1.15, 1], [1.36, -0.28, 1, 3], [1.3, -0.78, 1.05, 5], [-1.6, -0.9, 1.1, 2]]);
    this.rows(bush, [[-1.95, -1.45, 1.35, 0.4], [2.15, -1.55, 1.5, 2.9], [-3.4, -2.6, 1.7, 1.2], [3.9, -2.8, 1.6, 0.2]], true); this.rows(bush2, [[-2.75, -1.15, 1.1, 2], [3.05, -1.2, 1.2, 1], [0.7, -3.3, 1.2, 0.6], [-0.9, -3.4, 1.35, 3.3]]);
    this.rows(fence, Array.from({ length: 9 }, (_, i): Spot => { const a = Math.PI + (i - 4) * 0.42; return [Math.sin(a) * 2.95, Math.cos(a) * 2.95, 1.02, a]; })); this.rows(round, [[-3.3, -4.6, 1.75, 0.3], [3.7, -5.1, 1.95, 2.2], [-6.6, -7, 2.1, 1.4], [7.2, -8, 2.2, 4], [0.6, -9.4, 2.1, 3]]); this.rows(pine, [[-1.5, -8.2, 1.9, 0], [5.4, -9.5, 2.2, 1], [-5, -10.4, 2.3, 2], [-8.8, -9.8, 2.1, 3], [9.6, -10.6, 2.4, 4], [2.6, -11.6, 2.2, 5]]);
    this.rows(mushroom, [[1.02, 0.52, 1, 0], [1.16, 0.4, 0.7, 2], [-1.75, -0.62, 1.1, 1]]); this.rows(stone, [[-1.02, 0.62, 0.8, 0.5], [1.75, -0.7, 1.1, 3], [-2.35, -0.75, 1.2, 2]]);
    const cloud = await this.shape('may', 1, ['#ffffff']), white_ = new Standard({ color: '#ffffff', roughness: 1, emissive: '#cfe3ee', emissiveIntensity: 0.35, fog: false }); this.owned.push(white_); for (const [x, y, z, s, speed] of [[-6.4, 3.9, -17, 2.1, 0.05], [4.4, 5.1, -19, 2.6, 0.035], [10.5, 3.6, -16, 1.7, 0.06], [-12, 5.6, -20, 2.4, 0.03]]) { const mesh = new Mesh(cloud, white_); mesh.position.set(x, y, z); mesh.scale.setScalar(s); this.object.add(mesh); this.clouds.push({ mesh, x, speed }); }
  }
  update(dt: number) { this.time += dt; for (const c of this.clouds) c.mesh.position.x = ((c.x + this.time * c.speed + 14) % 28) - 14; }
  dispose() { this.object.removeFromParent(); for (const o of this.owned) o.dispose(); }
}
