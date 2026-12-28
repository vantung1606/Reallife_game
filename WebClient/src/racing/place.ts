import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load } from '../net/files';
import { Character } from '../people/character';
import type { CharacterLook } from '../people/look';
import type { People } from '../people/people';
import { type Builder, SURFACE } from '../world/builder';
import { nightLight, underLamps } from '../world/night';
import { LETTERS } from '../world/signs';
import { randomFrom, type Rect, rgb } from '../world/types';
import { away, AREA, BASE, type RacingMap } from './ground';
import { layBlocks, layPlace } from './houses';
import { layGround, layTrack, on } from './lay';
import { LACQUER, loadRacers, type Pack, parkedPose, Racers } from './models';
import type { CarSpec } from './physics';
import { Track, type TrackData } from './track';

/** What the server sends about tracks and cars; asked for only near Racing World. */
export interface World { tracks: Track[]; cars: CarSpec[]; pack: Pack }
let world: Promise<World> | null = null;
export const loadRacing = (): Promise<World> => world ??= Promise.all([load('/api/v1/racing/tracks').then(r => r.json() as Promise<{ data: { tracks: TrackData[]; cars: CarSpec[] } }>), loadRacers()]).then(([j, pack]) => ({ tracks: j.data.tracks.map(t => new Track(t)), cars: j.data.cars, pack }), e => { world = null; throw e; });

/** Metres from which the houses and the tracks are built, and beyond which their memory is given back. */
const NEAR = { place: 330, track: 170, drop: 420 };
interface Laid { object: Group; crowd: InstancedMesh | null }
/** Lettering that shines on its own after dark. */
function sign(text: string, high: number, color = '#ffffff', glow = 0.9): Mesh<PlaneGeometry, MeshStandardMaterial> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = `800 96px ${LETTERS}`; g.font = font; const w = Math.ceil(g.measureText(text).width) + 40; c.width = w; c.height = 128; g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 20, 70); const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const m = new Mesh(new PlaneGeometry(high * w / 128, high), underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: glow, transparent: true, alphaTest: 0.1, roughness: 0.6 }))); m.userData.glow = glow; return m;
}
const face = (hair: number, dye: number, eyes: number, skin: number, cm: number, kg: number, boy = false) => ({ 'hair.style': hair, 'hair.dye': dye, 'face.eye_style': eyes, 'skin.tone': skin, 'body.height_cm': cm, 'body.weight_kg': kg, ...(boy ? { 'face.brow_style': 3, 'face.lash_style': 0 } : {}) });
/** People who work here; they stand behind their counters and wave now and then. */
const STAFF: { x: number; z: number; yaw: number; look: CharacterLook }[] = [
  { x: -66, z: 138.2, yaw: Math.PI, look: { gender: 'female', items: ['ao_so_mi-1', 'quan_dai-1', 'giay_bup_be-1', 'khan_quang-1'], appearance: face(12, 2, 0, 0.18, 162, 52) } }, { x: -82, z: 138.2, yaw: Math.PI, look: { gender: 'male', items: ['ao_polo-1', 'quan_jean-1', 'giay_the_thao-1', 'mu_luoi_trai-1'], appearance: face(4, 1, 7, 0.32, 173, 66, true) } },
  { x: -165, z: 138, yaw: Math.PI, look: { gender: 'female', items: ['phuc_vu-1', 'giay_vai-1'], appearance: face(22, 4, 5, 0.25, 158, 54) } }, { x: -146, z: 92.4, yaw: 0.4, look: { gender: 'male', items: ['ao_so_mi-1', 'quan_dai-1', 'giay_the_thao-1'], appearance: face(7, 0, 2, 0.28, 176, 68, true) } }, { x: -229, z: 93, yaw: 0.3, look: { gender: 'male', items: ['ao_polo-1', 'quan_jean-1', 'giay_the_thao-1'], appearance: face(6, 2, 7, 0.4, 174, 72, true) } }, { x: -305.5, z: 70, yaw: 0.2, look: { gender: 'female', items: ['ao_polo-1', 'quan_jogger-1', 'giay_the_thao-1'], appearance: face(9, 3, 5, 0.22, 164, 53) } }
];

/** Racing World as it stands beside the city. Nothing of it exists until somebody comes near, and far away it is given back. */
export class RacingPlace {
  readonly object = new Group(); /** Known once somebody has come near. */ world: World | null = null; private asked = false; private house: Group | null = null; private readonly laid = new Map<string, Laid>(); private grounds = new Map<number, Group>(); private signs: Mesh<PlaneGeometry, MeshStandardMaterial>[] = []; private lights: Points<BufferGeometry, PointsMaterial>[] = []; private show: Racers | null = null; private staff: { body: Character; x: number; z: number; yaw: number; next: number; waves: number }[] = []; private readonly time = { value: 0 }; private work: (() => void)[] = [];
  private readonly screen: { canvas: HTMLCanvasElement; map: CanvasTexture; mesh: Mesh }; private said = ''; /** The own cars, for the garage. */ private own: { model: number; color: number; rim: number; wing: number }[] = []; /** The track somebody drives on: it stays whatever the distance. */ keep: string | null = null; shade = true;
  constructor(readonly map: RacingMap, private readonly city: Material, private readonly people: () => People | null) { const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 480; const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; this.screen = { canvas, map: t, mesh: new Mesh(new PlaneGeometry(9.6, 4.5), new MeshBasicMaterial({ map: t, toneMapped: false })) }; this.screen.mesh.position.set(map.board[0], BASE + 3.95, map.board[1] - 0.23); this.screen.mesh.rotation.y = Math.PI; nightLight.trackPlace.value.set(map.bounds.x0, map.bounds.z0, map.bounds.x1 + 4, map.bounds.z1); }

  private mesh(b: Builder, into: Group, shadow = true, size = 0) { for (const g of size ? b.tiles(size) : [b.build()]) { const m = new Mesh(g, this.city); m.castShadow = shadow && this.shade; m.receiveShadow = true; m.matrixAutoUpdate = false; into.add(m); } }
  private raise() {
    const g = this.house = new Group(), m = this.map; this.object.add(g); this.mesh(layPlace(m), g, true, 60); g.add(this.screen.mesh); const put = (s: Mesh<PlaneGeometry, MeshStandardMaterial>, x: number, y: number, z: number, yaw: number) => { s.position.set(x, y, z); s.rotation.y = yaw; g.add(s); this.signs.push(s); };
    const mid = (m.gate[0] + m.gate[1]) / 2; put(sign('RACING WORLD', 2.1, '#ffffff', 1.1), -39.72, 10.1, mid, Math.PI / 2); put(sign('RACING WORLD', 2.1, '#ffffff', 1.1), -42.28, 10.1, mid, -Math.PI / 2);
    for (const h of m.houses) { const H = h.kind === 'show' ? 7.4 : h.kind === 'pit' ? 4.6 : 5.4; put(sign(h.sign, 1.15, h.kind === 'cafe' ? '#ffe9c4' : '#ffffff'), (h.area.x0 + h.area.x1) / 2, BASE + H - 0.72, (h.front > 0 ? h.area.z1 + 0.05 : h.area.z0 - 0.05), h.front > 0 ? 0 : Math.PI); } put(sign('Đua vì vui, về đích an toàn', 0.34, '#4a3220', 0.2), -48, BASE + 1.95, 132.68, Math.PI); put(sign('Đăng ký ở quầy bên cạnh', 0.3, '#4a3220', 0.2), -48, BASE + 1.45, 132.68, Math.PI);
    this.paint();
  }
  /** The cars in the showroom and in the own garage. */
  private park() {
    if (!this.world || !this.house) return; this.show ??= (() => { const s = new Racers(this.world!.pack, undefined, 14); this.house!.add(s.object); return s; })(); const h = (k: string) => this.map.houses.find(q => q.kind === k)!.area, show = h('show'), garage = h('garage'), tune = h('tune'), pit = h('pit');
    this.parked = [...[6, 3, 4, 1, 5].map((model, k) => ({ ...parkedPose(model, LACQUER[[9, 0, 7, 1, 8][k]][1], [3, 0, 1, 0, 2][k], [2, 0, 1, 0, 3][k], show.x0 + 5 + k * 9, BASE + 0.26, show.z1 - (k % 2 ? 17 : 8), 0.5 - k * 0.2) })), ...this.own.slice(0, 4).map((c, k) => parkedPose(c.model, LACQUER[c.color][1], c.rim, c.wing, garage.x0 + 4.2 + k * 8.4, BASE + 0.04, garage.z1 - 8, 0)), parkedPose(2, LACQUER[2][1], 0, 0, tune.x0 + 4.8, BASE + 1.2, tune.z1 - 12, 0), parkedPose(0, LACQUER[5][1], 0, 1, pit.x0 + 12, BASE + 0.04, pit.z1 - 5.5, 0)]; this.turned = -1;
  }
  private parked: ReturnType<typeof parkedPose>[] = []; private turned = -1;
  cars(own: { model: number; color: number; rim: number; wing: number }[]) { this.own = own; this.park(); }
  /** What the large board says: the best times, or what is going on. */
  tell(title: string, rows: readonly string[][]) { const key = title + JSON.stringify(rows); if (key === this.said) return; this.said = key; this.lines = { title, rows }; if (this.house) this.paint(); }
  private lines: { title: string; rows: readonly string[][] } = { title: 'RACING WORLD', rows: [] };
  private paint() {
    const { canvas: c, map } = this.screen, g = c.getContext('2d')!; g.fillStyle = '#0c0f14'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#d2342c'; g.fillRect(0, 0, c.width, 82); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `800 52px ${LETTERS}`; g.fillText(this.lines.title, 28, 45); const rows = this.lines.rows.length ? this.lines.rows : [['Năm đường đua', 'mở cả ngày'], ['Nova Kite', 'lái miễn phí'], ['Đăng ký', 'ở quầy đối diện']];
    rows.slice(0, 6).forEach((r, i) => { const y = 124 + i * 60; if (i % 2) { g.fillStyle = '#161b22'; g.fillRect(0, y - 30, c.width, 60); } g.fillStyle = i ? '#e8ecef' : '#ffd66b'; g.font = `700 38px ${LETTERS}`; g.textAlign = 'left'; g.fillText(r[0], 28, y + 2, 560); g.textAlign = 'right'; g.fillText(r.slice(1).join('  '), c.width - 28, y + 2, 400); g.textAlign = 'left'; }); map.needsUpdate = true;
  }

  /** The ground of one part with everything on it that belongs to no single track. */
  private groundOf(k: number): Group {
    const has = this.grounds.get(k); if (has) return has; const g = new Group(), { tracks } = this.world!, mine = tracks.filter(t => AREA[t.of.code] === k), r = this.map.tracks[k]; this.grounds.set(k, g); this.object.add(g); const kind = mine[0].of.kind;
    this.mesh(layGround(r, mine, k === 0 ? 5 : k === 3 ? 3.5 : 6, kind === 'asphalt' ? SURFACE.grass : kind === 'earth' ? SURFACE.ground : kind === 'arena' ? SURFACE.asphalt : SURFACE.concrete, kind === 'asphalt' ? rgb(0xb9cf9d) : kind === 'earth' ? rgb(0xd9b98c) : kind === 'arena' ? rgb(0x9c9fa3) : rgb(0xbdbbb4)), g, false, 90);
    if (kind === 'street') for (const b of layBlocks(mine[0], r)) this.mesh(b, g); else if (kind !== 'arena') g.add(this.wood(mine, r, kind === 'earth')); const masts = this.masts(mine, r); g.add(masts.poles, masts.halo); this.lights.push(masts.halo); return g;
  }
  /** Trees or rocks and cacti around the tracks, one drawing for each kind. */
  private wood(tracks: readonly Track[], r: Rect, dry: boolean): Group {
    const g = new Group(), random = randomFrom(dry ? 5 : 9), spots: { x: number; z: number; s: number }[] = [], want = dry ? 130 : 420; for (let k = 0; k < want * 6 && spots.length < want; k++) { const x = r.x0 + 3 + random() * (r.x1 - r.x0 - 6), z = r.z0 + 3 + random() * (r.z1 - r.z0 - 6); if (tracks.every(t => Math.abs(t.locate(x, z, t.nearest(x, z)).off) > t.of.wall + 5 + random() * 8 || (t.of.open && Math.abs(z + 286) > 16))) spots.push({ x, z, s: 0.75 + random() * 0.6 }); }
    const paint = (geo: BufferGeometry, c: string) => { const col = new Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = geo.attributes.position.getY(i), k = 0.82 + 0.3 * Math.min(1, Math.max(0, y / 6)); a.set([col.r * k, col.g * k, col.b * k], i * 3); } geo.setAttribute('color', new BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo; }, ball = (x: number, y: number, z: number, q: number, c: string, flat = 1) => paint(new SphereGeometry(q, 9, 7).scale(1, flat, 1).translate(x, y, z), c);
    const kinds = dry ? [mergeGeometries([ball(0, 0.35, 0, 0.9, '#b08a62', 0.7), ball(0.8, 0.2, 0.3, 0.5, '#a37e58', 0.7)])!, mergeGeometries([paint(new CylinderGeometry(0.2, 0.24, 2.4, 9).translate(0, 1.2, 0), '#5f9155'), paint(new CylinderGeometry(0.13, 0.13, 0.9, 8).translate(0.5, 1.7, 0), '#6da262'), paint(new CylinderGeometry(0.12, 0.12, 0.5, 8).rotateZ(Math.PI / 2).translate(0.3, 1.3, 0), '#6da262')])!]
      : [mergeGeometries([paint(new CylinderGeometry(0.16, 0.24, 2.2, 7).translate(0, 1.1, 0), '#8a6444'), ball(0, 3.4, 0, 1.7, '#6fae62'), ball(0.9, 2.9, 0.4, 1.1, '#7dbb6c'), ball(-0.8, 3.0, -0.4, 1.15, '#64a35a')])!, mergeGeometries([paint(new CylinderGeometry(0.13, 0.2, 1.6, 7).translate(0, 0.8, 0), '#7c5a3e'), ...[0, 1, 2].map(k => paint(new CylinderGeometry(0.1, 1.7 - k * 0.4, 1.9, 9).translate(0, 2.3 + k * 1.25, 0), ['#4f8f5a', '#58995f', '#64a568'][k]))])!];
    const material = underLamps(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })), q = new Quaternion(), up = new Vector3(0, 1, 0); kinds.forEach((geo, k) => { const own = spots.filter((_, i) => i % 5 < 3 === (k === 0)), m = new InstancedMesh(geo, material, own.length); own.forEach((s, i) => m.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, BASE - 0.05, s.z), q.setFromAxisAngle(up, s.x * 3), new Vector3(s.s, s.s, s.s)))); m.castShadow = this.shade; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); }); return g;
  }
  /** Floodlights on tall masts, with a halo after dark. */
  private masts(tracks: readonly Track[], _r: Rect) {
    const places: { x: number; y: number; z: number; yaw: number }[] = []; for (const t of tracks) { const step = Math.round(76 / t.of.step); for (let i = Math.round(step / 2); i < t.count; i += step) { const s = (i / step | 0) % 2 ? 1 : -1, p = on(t, i, s * (t.of.wall + 1.6)); if (tracks.every(o => o === t || Math.abs(o.locate(p[0], p[2], o.nearest(p[0], p[2])).off) > o.of.wall + 1)) places.push({ x: p[0], y: p[1], z: p[2], yaw: Math.atan2(t.tz[i] * s, -t.tx[i] * s) }); } }
    const pole = mergeGeometries([new CylinderGeometry(0.1, 0.2, 12, 8).translate(0, 6, 0), new CylinderGeometry(0.06, 0.06, 2.6, 6).rotateZ(Math.PI / 2).translate(0, 11.8, 0), ...[-1, -0.35, 0.35, 1].map(x => new CylinderGeometry(0.24, 0.3, 0.26, 10).rotateX(1.1).translate(x, 12, 0.14))])!, poles = new InstancedMesh(pole, underLamps(new MeshStandardMaterial({ color: '#6b7178', roughness: 0.5, metalness: 0.6 })), places.length), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1); places.forEach((p, i) => poles.setMatrixAt(i, new Matrix4().compose(new Vector3(p.x, p.y - 0.2, p.z), q.setFromAxisAngle(up, p.yaw), one))); poles.castShadow = false; poles.computeBoundingSphere();
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,250,235,1)'); f.addColorStop(0.15, 'rgba(255,240,210,.5)'); f.addColorStop(1, 'rgba(255,235,200,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array(places.flatMap(p => [p.x, p.y + 11.9, p.z])), 3)); const halo = new Points(shape, new PointsMaterial({ map: new CanvasTexture(c), size: 7, transparent: true, depthWrite: false, blending: AdditiveBlending })); return { poles, halo };
  }
  /** Many small people on the terraces: they sway, and jump when somebody comes home. */
  private crowd(k: number): InstancedMesh | null {
    const stands = this.map.stands.filter(s => (s.look < 0 ? k === 0 : s.area.x0 > -200 ? k === 1 : k === 2)); if (!stands.length) return null; const random = randomFrom(31 + k), spots: { x: number; y: number; z: number; yaw: number }[] = []; for (const { area: a, look } of stands) for (let row = 0; row < 4; row++) for (let x = a.x0 + 0.8; x < a.x1 - 0.6; x += 0.72) if (random() < 0.42 && Math.abs((x - a.x0) % 18 - 9) > 0.7) { const z0 = look < 0 ? a.z0 + (row + 1) * this.map.stepDeep - 0.95 : a.z1 - (row + 1) * this.map.stepDeep + 0.95; spots.push({ x, y: BASE + this.map.stepHigh * (row + 1) + 0.38, z: z0, yaw: look < 0 ? Math.PI : 0 }); }
    const part = (g: BufferGeometry, tone: number) => { g.deleteAttribute('uv'); g.setAttribute('tone', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(tone), 1)); return g; }, geo = mergeGeometries([part(new CylinderGeometry(0.15, 0.2, 0.46, 8).translate(0, 0.22, 0), 0), part(new SphereGeometry(0.19, 9, 7).translate(0, 0.62, 0), 1), part(new SphereGeometry(0.2, 9, 6, 0, 6.3, 0, 1.6).translate(0, 0.65, -0.02), 2), part(new CylinderGeometry(0.05, 0.05, 0.36, 6).rotateX(1.2).translate(0.16, 0.34, 0.14), 0), part(new CylinderGeometry(0.05, 0.05, 0.36, 6).rotateX(1.2).translate(-0.16, 0.34, 0.14), 0)])!;
    const material = new MeshStandardMaterial({ roughness: 0.85 }), time = this.time, joy = this.joy; material.onBeforeCompile = s => { underLamps(material); const lit = material.onBeforeCompile; material.onBeforeCompile = own; lit.call(material, s, null as never); s.uniforms.beat = time; s.uniforms.joy = joy; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tone; varying float vTone; varying float vWho; uniform float beat, joy;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat who = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); vTone = tone; vWho = who; transformed.y += max(0.0, sin(beat * (6.0 + who * 3.0) + who * 40.0)) * 0.22 * joy; transformed.x += sin(beat * 1.3 + who * 30.0) * 0.03 * transformed.y;`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTone; varying float vWho;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 shirt = 0.5 + 0.45 * cos(6.283 * (vWho * 7.0 + vec3(0.0, 0.33, 0.67))); vec3 skin = mix(vec3(0.95, 0.72, 0.56), vec3(0.62, 0.4, 0.28), fract(vWho * 13.0)), hair = mix(vec3(0.05, 0.03, 0.03), vec3(0.3, 0.16, 0.08), fract(vWho * 29.0)); diffuseColor.rgb = vTone < 0.5 ? shirt * shirt : vTone < 1.5 ? skin : hair;'); }; const own = material.onBeforeCompile;
    const m = new InstancedMesh(geo, material, spots.length), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1); spots.forEach((s, i) => m.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), one))); m.instanceMatrix.setUsage(DynamicDrawUsage); m.computeBoundingSphere(); return m;
  }
  private readonly joy = { value: 0.15 };
  /** Something worth cheering. */ cheer(strong = 1) { this.joy.value = Math.max(this.joy.value, strong); }
  private lay(t: Track) { const g = new Group(), k = AREA[t.of.code]; const laid: Laid = { object: g, crowd: null }; this.laid.set(t.of.code, laid); this.object.add(g); this.groundOf(k); const pieces = layTrack(t); for (const b of pieces) this.work.push(() => { if (this.laid.get(t.of.code) === laid) this.mesh(b, g, false); }); if (t.of.code !== 'strip') this.work.push(() => { if (this.laid.get(t.of.code) !== laid) return; laid.crowd = this.crowd(k); if (laid.crowd) g.add(laid.crowd); }); }
  private drop(g: Group) { g.removeFromParent(); g.traverse(o => { const m = o as Mesh; if (m.geometry) m.geometry.dispose(); if (m.material && m.material !== this.city) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { (x as MeshStandardMaterial).map?.dispose(); x.dispose(); }); if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose(); }); }

  /** Whether everything of a track stands. */ ready(code: string) { return this.laid.has(code) && !this.work.length; }
  /** Builds a track at once, for somebody who is about to drive on it. */
  async prepare(code: string) { this.world ??= await loadRacing(); this.keep = code; const t = this.world.tracks.find(q => q.of.code === code)!; if (!this.laid.has(code)) this.lay(t); while (this.work.length) this.work.shift()!(); return t; }
  update(x: number, z: number, now: number, dt: number, wide: boolean) {
    const far = away(this.map.bounds, x, z), night = nightLight.night.value; this.object.visible = far < 900 || !!this.keep; nightLight.trackLight.value = far < 60 ? 1 : 0; if (far > NEAR.place && !this.keep) { if (this.house && far > NEAR.drop) this.forget(); return; }
    if (!this.house) this.raise(); if (!this.asked) { this.asked = true; loadRacing().then(w => { this.world = w; this.park(); }, () => { this.asked = false; }); } if (!this.world) return; if (!this.show) this.park();
    if (this.work.length) { const until = performance.now() + 3; do this.work.shift()!(); while (this.work.length && performance.now() < until); }
    else for (const t of this.world.tracks) { const d = away(this.map.tracks[AREA[t.of.code]], x, z), has = this.laid.get(t.of.code); if (!has && (d < NEAR.track || wide && d < 400)) { this.lay(t); break; } if (has && d > NEAR.drop && t.of.code !== this.keep) { this.drop(has.object); this.laid.delete(t.of.code); const k = AREA[t.of.code]; if (![...this.laid.keys()].some(c => AREA[c] === k)) { const g = this.grounds.get(k); if (g) { this.lights = this.lights.filter(l => l.parent !== g); this.drop(g); this.grounds.delete(k); } } break; } }
    this.time.value = now; this.joy.value += (0.15 - this.joy.value) * Math.min(1, dt * 0.35); for (const s of this.signs) s.material.emissiveIntensity = s.userData.glow * (0.12 + 0.88 * night); for (const l of this.lights) { l.visible = night > 0.03; l.material.opacity = night * 0.85; }
    if (this.show && this.turned < 0) { this.turned = now; this.show.draw(this.parked); } this.serve(x, z, now, dt);
  }
  private serve(x: number, z: number, now: number, dt: number) {
    const people = this.people(); if (!people) return; if (!this.staff.length && STAFF.some(s => Math.hypot(s.x - x, s.z - z) < 70)) for (const s of STAFF) { const body = new Character(people, 'low'); void body.setLook(s.look).catch(() => {}); body.play('idle', 0); body.object.position.set(s.x, BASE + 0.05, s.z); body.object.rotation.y = s.yaw; this.object.add(body.object); this.staff.push({ body, x: s.x, z: s.z, yaw: s.yaw, next: now + 4 + Math.random() * 8, waves: 0 }); }
    for (const s of this.staff) { const d = Math.hypot(s.x - x, s.z - z); s.body.object.visible = d < 60; if (d > 60) continue; if (now > s.next) { s.body.play(s.waves ? 'idle' : d < 9 ? 'wave' : 'talk'); s.waves = s.waves ? 0 : 1; s.next = now + (s.waves ? 2.4 : 6 + Math.random() * 8); } s.body.setLod(d < 12 ? 1 : 2); s.body.update(dt); }
  }
  private forget() { for (const s of this.staff) { s.body.dispose(); s.body.object.removeFromParent(); } this.staff = []; this.show?.dispose(); this.show = null; this.screen.mesh.removeFromParent(); if (this.house) this.drop(this.house); this.house = null; this.signs = []; for (const [, l] of this.laid) this.drop(l.object); this.laid.clear(); for (const [, g] of this.grounds) this.drop(g); this.grounds.clear(); this.lights = []; this.work = []; }
  get stats() { return { tracks: [...this.laid.keys()], work: this.work.length, house: !!this.house }; }
}
