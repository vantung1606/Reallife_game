import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, InstancedMesh, type Material, Matrix4, MeshStandardMaterial, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { Builder, FLAT, type V3 } from './builder';
import { DARK, planter, RAIL, STONE } from './facade';
import { SURFACE } from './material';
import { lampLit, nightLight, paintLamps, type Spill } from './night';
import type { StreetPlan } from './streets';
import { MAIN_WIDTH, mix, randomFrom, rgb, type WorldMap } from './types';

interface Leaf { at: V3; size: number; shade: number }
/** A tree grown by repeated branching: bark is modelled, leaves are clusters on the twigs. */
function growTree(seed: number, kind: 'broad' | 'tall'): { bark: Builder; leaves: Leaf[] } {
  const random = randomFrom(seed), bark = new Builder(), leaves: Leaf[] = [], BARK = kind === 'broad' ? rgb(0xc9b8a4) : rgb(0xb6aa9b);
  const grow = (from: V3, dir: V3, length: number, radius: number, level: number) => {
    const path: V3[] = [from], radii = [radius], steps = level ? 3 : 5; let p = from, d = dir;
    for (let k = 1; k <= steps; k++) { const bend = level ? 0.22 : 0.07; d = normalize([d[0] + (random() - 0.5) * bend, d[1] + (level ? 0.07 : 0), d[2] + (random() - 0.5) * bend]); p = [p[0] + d[0] * length / steps, p[1] + d[1] * length / steps, p[2] + d[2] * length / steps]; path.push(p); radii.push(radius * (1 - 0.42 * k / steps)); }
    bark.tube(path, radii, level === 0 ? 10 : level === 1 ? 6 : 4, SURFACE.bark, BARK);
    if (level === 3) { for (let k = 1; k <= steps; k++) leaves.push({ at: path[k], size: 0.62 + random() * 0.35, shade: random() }); return; }
    if (level === 2) leaves.push({ at: p, size: 0.8, shade: random() });
    const count = level === 0 ? 6 : level === 1 ? 4 : 3, turn = random() * 6.283;
    for (let k = 0; k < count; k++) {
      const along = level === 0 ? 0.55 + 0.45 * k / (count - 1) : 0.4 + 0.6 * k / (count - 1), index = Math.min(steps, Math.max(1, Math.round(along * steps))), q = turn + k * 2.4 + random() * 0.5, spread = (kind === 'broad' ? 0.95 : 0.6) * (level ? 0.85 : 1), out = Math.sin(spread), up = Math.cos(spread);
      const side = normalize([Math.cos(q), 0, Math.sin(q)]); grow(path[index], normalize([d[0] * up + side[0] * out, d[1] * up + 0.15, d[2] * up + side[2] * out]), length * (level ? 0.68 : kind === 'broad' ? 0.62 : 0.45) * (0.85 + random() * 0.3), radii[index] * 0.58, level + 1);
    }
  };
  grow([0, -0.1, 0], [0, 1, 0], kind === 'broad' ? 3.6 : 5.4, kind === 'broad' ? 0.2 : 0.17, 0);
  return { bark, leaves };
}
const normalize = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

function foliage(leaves: Leaf[], cards: number, scale: number, seed: number): BufferGeometry {
  const random = randomFrom(seed), p: number[] = [], n: number[] = [], uv: number[] = [], c: number[] = [], index: number[] = [];
  const mid = leaves.reduce((s, l) => [s[0] + l.at[0] / leaves.length, s[1] + l.at[1] / leaves.length, s[2] + l.at[2] / leaves.length], [0, 0, 0]), low = Math.min(...leaves.map(l => l.at[1])), high = Math.max(...leaves.map(l => l.at[1]));
  for (const l of leaves) for (let k = 0; k < cards; k++) {
    const q = random() * 6.283, tilt = (random() - 0.3) * 1.3, s = l.size * scale, r: V3 = [Math.cos(q), 0, Math.sin(q)], u: V3 = [-Math.sin(q) * Math.sin(tilt), Math.cos(tilt), Math.cos(q) * Math.sin(tilt)], first = p.length / 3;
    // Normals point away from the crown's centre, so the crown is lit as one volume.
    const o = normalize([l.at[0] - mid[0], l.at[1] - mid[1] + 0.8, l.at[2] - mid[2]]), light = 0.62 + 0.38 * (l.at[1] - low) / (high - low) + (l.shade - 0.5) * 0.16;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(l.at[0] + (r[0] * a + u[0] * b) * s, l.at[1] + (r[1] * a + u[1] * b) * s, l.at[2] + (r[2] * a + u[2] * b) * s); n.push(...o); uv.push((a + 1) / 2, (b + 1) / 2); c.push(light, light, light * 0.95); }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(index);
  return g;
}
/** A sprig of leaves with veins and varied greens, drawn once. */
function leafTexture(hue: number): CanvasTexture {
  const c = document.createElement('canvas'), S = 256, random = randomFrom(hue * 97 + 5); c.width = c.height = S; const g = c.getContext('2d')!; g.lineCap = 'round';
  g.strokeStyle = '#5b4a30'; g.lineWidth = 3; for (let k = 0; k < 6; k++) { const q = -Math.PI / 2 + (k - 2.5) * 0.5; g.beginPath(); g.moveTo(S / 2, S * 0.85); g.quadraticCurveTo(S / 2 + Math.cos(q) * 40, S * 0.6, S / 2 + Math.cos(q) * 105, S * 0.62 + Math.sin(q) * 105); g.stroke(); }
  for (let k = 0; k < 78; k++) {
    const q = random() * 6.283, r = Math.sqrt(random()) * 104, l = 15 + random() * 10, w = l * 0.42; g.save(); g.translate(S / 2 + Math.cos(q) * r, S / 2 + Math.sin(q) * r); g.rotate(q + (random() - 0.5) * 1.6);
    const light = 24 + random() * 17, f = g.createLinearGradient(0, -w, 0, w); f.addColorStop(0, `hsl(${hue + random() * 14},${42 + random() * 14}%,${light + 6}%)`); f.addColorStop(1, `hsl(${hue + 4},46%,${light - 4}%)`); g.fillStyle = f;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w * 1.6, l, 0); g.quadraticCurveTo(0, w * 1.6, -l, 0); g.fill(); g.strokeStyle = `hsla(${hue - 6},40%,${light + 16}%,.7)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 2; return t;
}

function lamp(): Builder {
  const b = new Builder(), c = rgb(0x4b5258), path: V3[] = [[0, 0.5, 0], [0, 7.2, 0]]; for (let k = 1; k <= 6; k++) { const q = k / 6 * 1.4; path.push([0, 7.2 + Math.sin(q) * 1.1, (1 - Math.cos(q)) * 1.6]); }
  b.lathe(0, 0, [[0.2, 0], [0.2, 0.08], [0.13, 0.16], [0.12, 0.9], [0.08, 1]], 14, SURFACE.metal, c); b.tube(path, [0.08, 0.06, 0.05, 0.05, 0.045, 0.045, 0.04, 0.04], 10, SURFACE.metal, c);
  const e = path[path.length - 1]; b.tube([[0, e[1] + 0.02, e[2] - 0.1], [0, e[1] + 0.04, e[2] + 0.1], [0, e[1] + 0.03, e[2] + 0.65], [0, e[1], e[2] + 0.85]], [0.05, 0.13, 0.13, 0.03], 10, SURFACE.metal, c, true); b.box(-0.09, 0.09, e[1] - 0.115, e[1] - 0.1, e[2] + 0.12, e[2] + 0.62, SURFACE.lamp, rgb(0xfff6dc), 'ftblrk');
  return b;
}
function bench(): Builder {
  const b = new Builder(), wood = rgb(0xc08a58);
  for (let k = 0; k < 5; k++) b.box(-0.9, 0.9, 0.44, 0.475, -0.2 + k * 0.095, -0.12 + k * 0.095, SURFACE.wood, wood, 'ftblrk');
  for (let k = 0; k < 4; k++) { const y = 0.56 + k * 0.1, z = -0.24 - k * 0.025; b.box(-0.9, 0.9, y, y + 0.08, z - 0.03, z, SURFACE.wood, wood, 'ftblrk'); }
  for (const x of [-0.72, 0.72]) { b.tube([[x, 0, 0.22], [x, 0.42, 0.24], [x, 0.43, -0.2], [x, 0.95, -0.35]], [0.024, 0.024, 0.024, 0.02], 8, SURFACE.metal, DARK); b.tube([[x, 0, -0.28], [x, 0.43, -0.18]], [0.024, 0.024], 8, SURFACE.metal, DARK); b.tube([[x, 0.42, 0.22], [x, 0.66, 0.2], [x, 0.68, -0.24]], [0.02, 0.02, 0.02], 8, SURFACE.metal, DARK); }
  return b;
}
function bin(): Builder { const b = new Builder(); b.lathe(0, 0, [[0.2, 0], [0.24, 0.06], [0.26, 0.8], [0.28, 0.82], [0.28, 0.88], [0.2, 0.96], [0.05, 1.0]], 18, SURFACE.metal, rgb(0x35624a)); b.lathe(0, 0, [[0.285, 0.52], [0.285, 0.6]], 18, SURFACE.plain, rgb(0xe9ecea)); return b; }
function pit(): Builder { const b = new Builder(); b.box(-0.75, 0.75, 0, 0.07, -0.75, 0.75, SURFACE.concrete, STONE, 'ftlrk'); b.box(-0.62, 0.62, 0.02, 0.085, -0.62, 0.62, SURFACE.ground, rgb(0xb8a38a), 't'); return b; }
function signal(): Builder {
  const b = new Builder(), c = rgb(0x3e464c); b.lathe(0, 0, [[0.16, 0], [0.16, 0.1], [0.08, 0.2], [0.07, 5.6]], 12, SURFACE.metal, c); b.tube([[0, 5.4, 0], [0, 5.6, 2], [0, 5.65, 4.6]], [0.06, 0.05, 0.04], 8, SURFACE.metal, c);
  for (const [y, z] of [[4.6, 4.3], [2.6, 0.22]]) { b.box(-0.09, 0.09, y, y + 0.95, z - 0.17, z + 0.17, SURFACE.plain, DARK, 'ftblrk'); [0xd8332a, 0xe0a92a, 0x2fae5a].forEach((h, k) => { for (const s of [-1, 1]) b.tube([[s * 0.09, y + 0.79 - k * 0.3, z], [s * 0.12, y + 0.79 - k * 0.3, z]], [0.11, 0.11], 14, SURFACE.plain, mix(rgb(h), DARK, 0.82), true); }); }
  return b;
}
function busStop(): Builder {
  const b = new Builder(); b.box(-2, 2, 2.45, 2.55, -0.7, 0.9, SURFACE.metal, RAIL, 'ftblrk'); for (const x of [-1.9, 1.9]) { b.column(x, -0.6, 0, 2.45, 0.05, SURFACE.metal, RAIL, 10); b.column(x, 0.7, 0, 2.45, 0.05, SURFACE.metal, RAIL, 10); }
  b.box(-1.85, 1.85, 0.25, 2.3, -0.62, -0.6, SURFACE.glass, rgb(0x5d7a83), 'fk'); b.box(-1.4, 1.4, 0.44, 0.5, -0.45, -0.05, SURFACE.wood, rgb(0xc08a58), 'ftblrk'); for (const x of [-1.2, 1.2]) b.box(x - 0.03, x + 0.03, 0, 0.44, -0.4, -0.1, SURFACE.metal, DARK); b.block(FLAT, -2, 2, 2.55, 2.85, 0.8, 0.9, SURFACE.plain, rgb(0x1f5f7a), 'ftblrk'); return b;
}

interface Kind { near: [BufferGeometry, Material][]; far?: [BufferGeometry, Material][]; nearDistance: number; farDistance: number; places: { x: number; z: number; turn: number; scale: number }[]; shadow: boolean }
/** Street furniture and trees: each kind is drawn with instancing, only near the viewer, simpler when distant. */
export class Props {
  readonly object = new Group(); readonly signals: { x: number; z: number; turn: number; node: { x: number; z: number }; eastWest: boolean }[] = [];
  private readonly kinds: (Kind & { meshes: InstancedMesh[][] })[] = [];
  private readonly time = { value: 0 }; private halo!: Points<BufferGeometry, PointsMaterial>;

  constructor(map: WorldMap, plan: StreetPlan, city: Material, density: number) {
    const leafMaterial = (hue: number) => { const m = new MeshStandardMaterial({ map: leafTexture(hue), alphaTest: 0.42, side: DoubleSide, vertexColors: true, roughness: 0.75, envMapIntensity: 0.6 }); m.onBeforeCompile = s => { lampLit(s); s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = instanceMatrix[3].x + instanceMatrix[3].z + position.x * 0.7; transformed.xz += vec2(sin(time * 1.3 + k), cos(time * 1.1 + k)) * 0.018 * max(0.0, position.y - 2.0); }').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; return m; };
    const tree = (seed: number, kind: 'broad' | 'tall', hue: number): Omit<Kind, 'places'> => { const t = growTree(seed, kind), material = leafMaterial(hue), trunk = new Builder(); const h = kind === 'broad' ? 4.4 : 7; trunk.tube([[0, 0, 0], [0, h, 0]], [0.18, 0.09], 5, SURFACE.bark, rgb(0xb6aa9b)); const sparse = t.leaves.filter((_, i) => i % 9 === 0); return { near: [[t.bark.build(), city], [foliage(t.leaves, 1, 1, seed), material]], far: [[trunk.build(), city], [foliage(sparse, 1, 2.3, seed), material]], nearDistance: 45 * density, farDistance: 700 * density, shadow: true }; };
    const add = (k: Omit<Kind, 'places'>) => { const kind = { ...k, places: [] as Kind['places'], meshes: [] as InstancedMesh[][] }; this.kinds.push(kind); return kind.places; };
    const simple = (b: Builder, distance: number) => add({ near: [[b.build(), city]], nearDistance: distance * density, farDistance: 0, shadow: true });
    const trees = [add(tree(11, 'broad', 88)), add(tree(23, 'tall', 96)), add(tree(37, 'broad', 104))];
    const pits = simple(pit(), 120), lamps = simple(lamp(), 260), benches = simple(bench(), 90), bins = simple(bin(), 90), signals = simple(signal(), 180), stops = simple(busStop(), 160); const pots = simple((() => { const b = new Builder(); planter(b, 0, 0, 0, 0.42, randomFrom(4)); return b; })(), 90);
    const random = randomFrom(2024), put = (list: Kind['places'], x: number, z: number, turn: number, scale = 1) => list.push({ x, z, turn, scale });
    const plant = (kind: number, x: number, z: number, street: boolean) => { put(trees[kind], x, z, random() * 6.283, 0.85 + random() * 0.35); if (street) put(pits, x, z, 0); };
    const verticals = plan.northSouth, clear = (x: number) => verticals.every(v => Math.abs(x - v.x) > v.half + 9);
    for (const r of map.roads.filter(q => q.z0 === q.z1)) for (const s of [-1, 1]) { const kerb = r.z0 + s * (r.width / 2 + 0.95), kind = Math.abs(Math.round(r.z0 / 100 + r.x0 / 600)) % 3; let n = 0; for (let x = r.x0 + 46; x < r.x1 - 44; x += 9.5, n++) { if (!clear(x) || (Math.abs(x - map.spawn.x) < 5 && Math.abs(kerb - map.spawn.z) < 4)) continue; if (n % 3 === 1) put(lamps, x, kerb - s * 0.35, s > 0 ? Math.PI : 0); else plant(kind, x, kerb, true); if (n % 6 === 4) { put(benches, x + 4.5, kerb + s * 0.2, s > 0 ? 0 : Math.PI); put(bins, x + 6.3, kerb, 0); } if (n === 24 && r.width >= MAIN_WIDTH) put(stops, x + 4, kerb + s * 0.6, s > 0 ? Math.PI : 0); } }
    for (const v of verticals) for (const s of [-1, 1]) for (let z = map.limits.z0 + 10, n = 0; z < map.limits.z1 - 6; z += 10, n++) { if (map.roads.some(r => r.z0 === r.z1 && Math.abs(r.z0 - z) < r.width / 2 + 9)) continue; const x = v.x + s * (v.half + 1.1); if (n % 3 === 0) put(lamps, x - s * 0.4, z, s > 0 ? -Math.PI / 2 : Math.PI / 2); else plant((n >> 3) % 3, x, z, true); }
    for (const v of verticals) for (const z of new Set(map.roads.filter(r => r.z0 === r.z1 && r.width >= MAIN_WIDTH).map(r => r.z0))) { const half = Math.max(...map.roads.filter(r => r.z0 === z).map(r => r.width / 2)); for (const [sx, sz, turn, eastWest] of [[1, 1, Math.PI, true], [-1, -1, 0, true], [1, -1, -Math.PI / 2, false], [-1, 1, Math.PI / 2, false]] as const) { const px = v.x + sx * (v.half + 1), pz = z + sz * (half + 1); put(signals, px, pz, turn); this.signals.push({ x: px, z: pz, turn, node: { x: v.x, z }, eastWest }); } }
    for (const l of map.lots) { const b = l.bounds, w = b.x1 - b.x0, d = b.z1 - b.z0, inPark = l.kind === 'park', f = l.building?.footprint, lake = inPark ? map.lakes.find(q => q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1) : undefined; const count = l.setting ? 0 : inPark ? Math.round(w * d / 75) : l.zone === 'R1' ? 3 : l.building ? 0 : 5;
      for (let k = 0; k < count; k++) { const x = b.x0 + 2.5 + random() * (w - 5), z = b.z0 + 2.5 + random() * (d - 5); if (f && x > f.x0 - 3 && x < f.x1 + 3 && z > f.z0 - 3 && z < f.z1 + 3) continue; if (lake ? Math.hypot((x - lake.x) / (lake.rx + 7), (z - lake.z) / (lake.rz + 7)) < 1 : inPark && (Math.abs(x - (b.x0 + b.x1) / 2) < 2.6 || Math.abs(z - (b.z0 + b.z1) / 2) < 2.6)) continue; plant(Math.floor(random() * 3), x, z, false); }
      if (lake) for (let k = 0; k < 14; k++) { const q = k / 14 * 6.283, x = lake.x + Math.sin(q) * (lake.rx + 5.6), z = lake.z + Math.cos(q) * (lake.rz + 5.6); put(k % 2 ? benches : lamps, x, z, Math.atan2(lake.x - x, lake.z - z)); }
      else if (inPark) for (let k = 0; k < 6; k++) put(k % 2 ? benches : pots, (b.x0 + b.x1) / 2 + (k - 2.5) * 5, (b.z0 + b.z1) / 2 + 2.1, Math.PI); }
    // Gardens between the rows of lots.
    for (const k of plan.blocks) for (let x = k.x0 + 16; x < k.x1 - 14; x += 13) for (let z = k.z0 + 20; z < k.z1 - 18; z += 13) { const px = x + (random() - 0.5) * 9, pz = z + (random() - 0.5) * 9; if (random() < 0.42 && !map.lots.some(l => px > l.bounds.x0 - 2.5 && px < l.bounds.x1 + 2.5 && pz > l.bounds.z0 - 2.5 && pz < l.bounds.z1 + 2.5)) plant(Math.floor(random() * 3), px, pz, false); }
    this.light(map, lamps);
    const matrixCount = (k: Kind) => k.places.length;
    for (const k of this.kinds) for (const [i, set] of [k.near, k.far ?? []].entries()) k.meshes[i] = set.map(([g, m]) => { const mesh = new InstancedMesh(g, m, Math.max(1, matrixCount(k))); mesh.count = 0; mesh.castShadow = k.shadow && i === 0; mesh.receiveShadow = true; mesh.frustumCulled = false; this.object.add(mesh); return mesh; });
  }
  /** Light pools on the ground, shop light on the pavement, and a soft halo around every bulb. */
  private light(map: WorldMap, lamps: Kind['places']) {
    const REACH = 1.7, HEIGHT = 8.15, bulbs = lamps.map(l => ({ x: l.x + Math.sin(l.turn) * REACH, z: l.z + Math.cos(l.turn) * REACH }));
    const POWER: Record<string, number> = { shophouse: 0.55, mall: 0.6, tower: 0.4, apartment: 0.4, hospital: 0.45, civic: 0.2, school: 0.15 }, spills: Spill[] = [];
    for (const l of map.lots) { const b = l.building; if (b && POWER[b.style]) spills.push({ x0: b.footprint.x0, x1: b.footprint.x1, z: b.facing > 0 ? b.footprint.z1 : b.footprint.z0, toward: b.facing, power: POWER[b.style] }); }
    const area = map.limits; paintLamps({ x0: area.x0 - 36, z0: area.z0 - 36, x1: area.x1 + 36, z1: area.z1 + 36 }, bulbs.map(b => ({ ...b, radius: 23, power: 0.62 })), spills);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,225,170,1)'); f.addColorStop(0.12, 'rgba(255,205,135,.55)'); f.addColorStop(0.4, 'rgba(255,180,95,.13)'); f.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    const map2 = new CanvasTexture(c); map2.colorSpace = SRGBColorSpace; const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array(bulbs.flatMap(b => [b.x, HEIGHT, b.z])), 3));
    this.halo = new Points(shape, new PointsMaterial({ map: map2, size: 3.4, transparent: true, depthWrite: false, blending: AdditiveBlending })); this.halo.frustumCulled = false; this.object.add(this.halo);
  }
  tick(time: number) { this.time.value = time; const n = nightLight.night.value; this.halo.visible = n > 0.02; this.halo.material.opacity = n * 0.8; }
  /** Chooses what is drawn around a point. wide = looking at the city from above. */
  select(x: number, z: number, height: (x: number, z: number) => number, wide: boolean) {
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), size = new Vector3();
    for (const k of this.kinds) {
      const counts = [0, 0];
      for (const p of k.places) { const d = Math.hypot(p.x - x, p.z - z), level = d < k.nearDistance && !wide ? 0 : d < (wide ? 1e5 : k.farDistance) ? 1 : 2; if (level === 2 || !k.meshes[level]?.length) continue; m.compose(at.set(p.x, height(p.x, p.z), p.z), q.setFromAxisAngle(up, p.turn), size.setScalar(p.scale)); const n = counts[level]++; for (const mesh of k.meshes[level]) mesh.setMatrixAt(n, m); }
      k.meshes.forEach((set, level) => set.forEach(mesh => { mesh.count = counts[level]; mesh.visible = counts[level] > 0; mesh.instanceMatrix.needsUpdate = true; }));
    }
  }
}
