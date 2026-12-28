import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import type { Grass } from '../world/grass';
import { Builder } from '../world/builder';
import { nightLight, underLamps, type Glow } from '../world/night';
import { LETTERS, nameBoard } from '../world/signs';
import type { Lawns } from '../world/streets';
import type { Planting } from '../world/sites';
import { Ball, ballPile } from './ball';
import { LIFT, PITCH, type Sports } from './field';
import { goalFrame, Goals, meshMaterial, Sheet } from './goal';
import { hall, machine } from './hall';
import { cage, ground, mast, mastLamps, MAST, paths, perimeter, seatShape, square, terrace } from './site';
import { fibres, turfMaterial, turfShape } from './turf';

export type CourtMode = 'friendly' | 'ai' | 'pvp' | 'training' | 'free';
/** What a pitch is doing, as the server tells everybody. */
export interface Court { id: number; state: 'free' | 'room' | 'show' | 'play' | 'over'; mode: CourtMode | null; host: string | null; open: boolean; players: number; score: [number, number] | null; left: number; /** Who has rented it now, and until when. */ rented: { key: string; name: string; until: string } | null }
export const MODES: Record<CourtMode, string> = { friendly: 'Giao hữu', ai: 'Đấu với máy', pvp: 'Đấu với người', training: 'Luyện tập', free: 'Đá tự do' };
const SEATS = [0x2f9c95, 0xff7f6e, 0xffc24d], TREES = [0, 2, 1];

/** Trees, benches and lamps that the city plants for the football ground. */
export const sportsPlanting = (s: Sports): Planting => ({ trees: s.trees.map(([x, z], k) => ({ x, z, kind: TREES[k % 3] })), benches: s.benches.filter(([x, z]) => !(z < s.counter && z > s.back && s.units.some(u => x > u.x0 && x < u.x1))).map(([x, z, turn]) => ({ x, z, turn })), lamps: s.lamps.map(([x, z, turn]) => ({ x, z, turn })) });
/** Warm light under the roof of the hall and at the gates. */
export const sportsGlow = (s: Sports): Glow[] => [...s.units.flatMap(u => { const n = Math.max(1, Math.round((u.x1 - u.x0) / 5)); return Array.from({ length: n }, (_, k) => ({ x: u.x0 + (k + 0.5) / n * (u.x1 - u.x0), z: (s.front + s.counter) / 2 - 0.6, radius: 9, power: 0.42 })); }), ...s.lamps.map(([x, z, turn]) => ({ x: x + Math.sin(turn) * 0.9, z: z + Math.cos(turn) * 0.9, radius: 13, power: 0.4 })), { x: (s.south[0] + s.south[1]) / 2, z: s.bounds.z1, radius: 12, power: 0.4 }, { x: s.bounds.x0 + 2, z: (s.west[0] + s.west[1]) / 2, radius: 12, power: 0.35 }, ...s.stands.flatMap(r => [0.2, 0.5, 0.8].map(t => ({ x: r.x0 + (r.x1 - r.x0) * t, z: r.z1, radius: 9, power: 0.25 })))];
/** Where grass grows on the ground and where it does not. */
export function sportsLawns(s: Sports, lawns: Lawns, base: number) { lawns.grow(s.bounds, base + LIFT); for (const { r } of paths(s)) lawns.cover(r); lawns.cover({ x0: s.units[0].x0 - 1, x1: s.units[s.units.length - 1].x1 + 1, z0: s.back - 0.8, z1: s.front + 1 }); for (const [x, z] of s.pitches) lawns.cover({ x0: x - PITCH.FenceX, x1: x + PITCH.FenceX, z0: z - PITCH.FenceZ, z1: z + PITCH.FenceZ }); lawns.cover({ x0: s.statue[0] - 5.6, x1: s.statue[0] + 5.6, z0: s.statue[1] - 5.6, z1: s.statue[1] + 5.6 }); }

/** The football ground as it stands in the city. */
export class SportsPlace {
  readonly object = new Group(); /** The goals of both pitches, for nets that give way. */ readonly goals: Goals[] = []; private readonly fine = new Group(); private readonly fence; private readonly tufts: Grass; private readonly lamps: MeshStandardMaterial[] = []; private readonly halos: Points<BufferGeometry, PointsMaterial>[] = []; private readonly boards: Mesh[] = []; private readonly statue: Ball; private readonly times: { canvas: HTMLCanvasElement; map: CanvasTexture; mesh: Mesh };
  private readonly power = [0, 0]; private courts: Court[] = []; private readonly rails: Mesh[][] = []; private last = 0; private readonly small: Mesh[] = [];
  constructor(readonly sports: Sports, city: Material, readonly base: number, density: number) {
    const s = sports, floor = base + LIFT; this.object.position.y = floor; this.object.add(this.fine);
    const still = (b: Builder, shadow = true, into: Group = this.fine) => { const m = new Mesh(b.build(), city); m.castShadow = shadow; m.receiveShadow = true; into.add(m); return m; };
    /** Large things in pieces, so that only those in sight are drawn. Small ones give no shade where shade is dear. */
    const pieces = (b: Builder, small: boolean) => { for (const g of b.tiles(16)) { const m = new Mesh(g, city); m.castShadow = m.receiveShadow = true; this.fine.add(m); if (small) this.small.push(m); } };
    const earth = new Builder(); ground(earth, s); still(earth, false, this.object); const turf = new Mesh(turfShape(s, 0.012), turfMaterial()); turf.receiveShadow = true; this.object.add(turf);
    this.fence = meshMaterial({ cell: 0.085, thread: 0.006, color: '#4f8272', diamond: true }); const outer = new Sheet(), rim = new Builder(); perimeter(rim, s, outer); square(rim, s); pieces(rim, true);
    const h = hall(s); pieces(h.shape, false);
    const net = meshMaterial({ cell: 0.1, thread: 0.0085, color: '#fdfcf6' }), roofNet = meshMaterial({ cell: 0.14, thread: 0.006, color: '#e8ece6', veil: 0.35 }), frame = (() => { const b = new Builder(); goalFrame(b); return b.build(); })();
    s.pitches.forEach(([x, z], k) => {
      const b = new Builder(), wire = new Sheet(), g = new Group(), gate = Math.sign(s.stations.find(q => q.action === 'play' && q.pitch === k)!.x - x), roof = new Sheet(); g.position.set(x, 0, z); const rails = Array.from({ length: 4 }, () => new Builder()); cage(b, wire, roof, gate, rails); still(b, true, g); this.rails.push(rails.map(q => still(q, true, g))); this.small.push(...this.rails[k]); const w = new Mesh(wire.build(), this.fence); w.renderOrder = 4; g.add(w); const r = new Mesh(roof.build(), roofNet); r.renderOrder = 5; r.name = 'roof'; g.add(r);
      const goals = new Goals(frame, city, net); this.goals.push(goals); g.add(goals.object); this.object.add(g);
    });
    const border = new Mesh(outer.build(), this.fence); border.renderOrder = 4; this.fine.add(border);
    // Terraces with their seats.
    const steps = new Builder(); for (const r of s.stands) terrace(steps, r, s.stepHigh, s.stepDeep); pieces(steps, false); const shape = seatShape().build(), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), tint = new Color(); for (const r of s.stands) { const rows = s.seats.filter(q => q.y > 0 && q.x > r.x0 - 0.5 && q.x < r.x1 + 0.5 && q.z > r.z0 - 0.5 && q.z < r.z1 + 0.5), chairs = new InstancedMesh(shape, city, rows.length); rows.forEach((r, k) => { chairs.setMatrixAt(k, m.compose(new Vector3(r.x, r.y, r.z), q.setFromAxisAngle(up, r.yaw), one)); chairs.setColorAt(k, tint.set(SEATS[Math.round(r.y / s.stepHigh) - 1])); }); chairs.castShadow = chairs.receiveShadow = true; this.fine.add(chairs); this.small.push(chairs); }
    // Masts lean their lamps towards the middle of their pitch.
    const poles = new Builder(); s.pitches.forEach(([x, z], k) => {
      const glass = new Builder(), at: number[] = []; for (const [mx, mz] of s.masts) if (Math.abs(mx - x) < 26) { const l = Math.hypot(x - mx, z - mz), a = (x - mx) / l * 0.55, c = (z - mz) / l, d = Math.hypot(a, c); mast(poles, mx, mz, a / d, c / d); mastLamps(poles, glass, mx, mz, a / d, c / d); at.push(mx + a / d * 0.35, MAST - 0.5, mz + c / d * 0.35); }
      const material = new MeshStandardMaterial({ color: '#f4f6f2', emissive: '#fff6df', emissiveIntensity: 0, roughness: 0.3 }), panes = new Mesh(glass.build(), material); this.fine.add(panes); this.lamps.push(material);
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); const halo = new Points(g, new PointsMaterial({ map: glow(), size: 7, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 })); halo.frustumCulled = false; this.object.add(halo); this.halos.push(halo);
    }); still(poles);
    const vending = machine().build(); for (const [x, z, yaw] of s.machines) { const v = new Mesh(vending, city); v.position.set(x, 0, z); v.rotation.y = yaw; v.castShadow = v.receiveShadow = true; this.fine.add(v); }
    // Balls on racks; the one in the gable and the one on the square are large.
    const lying = h.balls.filter(b => b.design >= 0), pile = ballPile(lying.map(b => b.design)); lying.forEach((b, k) => pile.setMatrixAt(k, m.compose(new Vector3(b.x, b.y, b.z), q.setFromAxisAngle(new Vector3(Math.sin(k * 2.1), Math.cos(k * 1.3), Math.sin(k)).normalize(), k * 1.7), one))); this.fine.add(pile);
    for (const b of h.balls.filter(b => b.design < 0)) { const big = new Ball('bong_tieu_chuan'); big.position.set(b.x, b.y, b.z - 0.3); big.scale.setScalar(3.7); big.rotation.set(0.5, 0.3, 0); this.fine.add(big); }
    this.statue = new Ball('bong_cao_cap'); this.statue.scale.setScalar(1.35 / 0.15); this.statue.position.set(s.statue[0], 2.42, s.statue[1]); this.fine.add(this.statue); const m2 = (s.south[0] + s.south[1]) / 2; for (const x of s.south) { const big = new Ball('bong_tieu_chuan'); big.scale.setScalar(2.9); big.position.set(x, 4.28, s.bounds.z1 - 0.12); this.fine.add(big); }
    const board = (text: string, x: number, y: number, z: number, high: number, turn = 0) => { const b = nameBoard(text, high); b.position.set(x, y, z); b.rotation.y = turn; this.fine.add(b); this.boards.push(b); }; for (const t of h.titles) board(t.text, t.x, t.y, t.z, t.high); for (const way of [0, Math.PI]) board(s.name, m2, 4.45, s.bounds.z1 - 0.12 + (way ? -0.22 : 0.22), 0.95, way); s.pitches.forEach((_, k) => { const at = s.stations.find(q => q.action === 'play' && q.pitch === k)!; board(`Sân ${k + 1}`, at.x, 3.12, at.z - 0.93, 0.62); }); board('Bãi xe', (s.parking.x0 + s.parking.x1) / 2, 1.2, s.parking.z0 - 0.4, 0.5);
    // The board with the state of both pitches.
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 540; const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const mesh = new Mesh(new PlaneGeometry(3.2, 1.69), underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0, roughness: 0.6 }))); mesh.position.set(51, 1.725, -37.62); this.fine.add(mesh); this.boards.push(mesh); this.times = { canvas, map, mesh }; this.write();
    this.tufts = fibres(s, floor + 0.012, density); nightLight.floodPlace.value.forEach((v, k) => v.set(s.pitches[k][0], s.pitches[k][1], PITCH.FenceX, PITCH.FenceZ)); nightLight.hallPlace.value.set(s.units[0].x0, s.back, s.units[s.units.length - 1].x1, s.front);
  }
  /** Fibres of the turf; they count from the ground of the world, not from the paving. */
  get grass() { return this.tufts.object; }
  /** Whether small things give shade too: seats, posts, bins, racks. */
  set shade(on: boolean) { for (const m of this.small) m.castShadow = on; }
  set density(d: number) { this.tufts.density = d; }
  /** What both pitches are doing. */
  show(courts: Court[]) { const was = JSON.stringify(this.courts.map(c => [c.state, c.mode, c.players, c.score, Math.ceil(c.left / 15), c.rented])); this.courts = courts; if (was !== JSON.stringify(courts.map(c => [c.state, c.mode, c.players, c.score, Math.ceil(c.left / 15), c.rented]))) this.write(); }
  /** Takes the posts out of the picture that stand between the camera and a match. */
  lookInto(pitch: number, eye: { x: number; z: number }) { const [x, z] = this.sports.pitches[pitch], [south, north, east, west] = this.rails[pitch]; south.visible = eye.z < z + PITCH.FenceZ - 0.3; north.visible = eye.z > z - PITCH.FenceZ + 0.3; east.visible = eye.x < x + PITCH.FenceX - 0.3; west.visible = eye.x > x - PITCH.FenceX + 0.3; }
  /** While somebody plays, the wire between the eye and the pitch gives way, and the net over it is left out. */
  set playing(on: boolean) { this.fence.clear.value = on ? 1 : 0; this.object.traverse(o => { if (o.name === 'roof') o.visible = !on; }); if (!on) for (const r of this.rails.flat()) r.visible = true; }
  private write() {
    const { canvas, map } = this.times, g = canvas.getContext('2d')!; g.fillStyle = '#23454a'; g.fillRect(0, 0, 1024, 540); g.fillStyle = '#ffc24d'; g.font = `700 58px ${LETTERS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LỊCH SÂN HÔM NAY', 512, 58);
    this.sports.pitches.forEach((_, k) => {
      const c = this.courts[k], y = 176 + k * 172, idle = !c || c.state === 'free' || c.state === 'show', rented = idle ? c?.rented : null, busy = !idle || !!rented; g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.roundRect(34, y - 66, 956, 148, 30); g.fill(); g.fillStyle = busy ? '#ff7f6e' : '#8fd17a'; g.beginPath(); g.arc(92, y + 8, 22, 0, 7); g.fill(); g.textAlign = 'left'; g.fillStyle = '#fff8e8'; g.font = `700 54px ${LETTERS}`; g.fillText(`Sân ${k + 1}`, 138, y - 18);
      g.font = '600 36px "Be Vietnam Pro", sans-serif'; g.fillStyle = '#cfe6df'; g.fillText(rented ? `${rented.name} thuê đến ${new Date(rented.until).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : !c || c.state === 'free' ? 'Đang trống, vào đá ngay được' : c.state === 'show' ? 'Hàng xóm đang đá giao lưu' : `${c.mode ? MODES[c.mode] : 'Trận đấu'} · ${c.players} người`, 138, y + 40); if (c?.score && c.state !== 'free') { g.textAlign = 'right'; g.fillStyle = '#fff8e8'; g.font = `700 72px ${LETTERS}`; g.fillText(`${c.score[0]} : ${c.score[1]}`, 958, y + 8); }
    });
    g.textAlign = 'center'; g.fillStyle = '#cfe6df'; g.font = '600 32px "Be Vietnam Pro", sans-serif'; g.fillText('Đặt sân theo giờ ở quầy lễ tân', 512, 496); map.needsUpdate = true;
  }
  update(focus: Vector3, now: number, sway: number, wide: boolean, sight = Infinity) {
    const dt = Math.min(0.1, Math.max(0, now - this.last)), b = this.sports.bounds, night = nightLight.night.value; this.last = now; const away = Math.hypot(Math.max(b.x0 - focus.x, 0, focus.x - b.x1), Math.max(b.z0 - focus.z, 0, focus.z - b.z1)); this.fine.visible = away < Math.min(320, sight * 0.6) || wide && sight === Infinity; this.tufts.update(focus, sway, !wide && away < 12);
    // Lamps warm up over a second or two. A pitch that nobody uses is lit at half strength.
    for (let k = 0; k < 2; k++) { const state = this.courts[k]?.state ?? 'free', want = night > 0.12 && away < 400 ? (state === 'free' ? 0.4 : 0.76) : 0; this.power[k] += Math.max(-dt * 0.6, Math.min(dt * 0.6, want - this.power[k])); nightLight.floodPower.value.setComponent(k, this.power[k]); this.lamps[k].emissiveIntensity = this.power[k] * 6.5 * Math.min(1, night * 2); this.halos[k].material.opacity = this.power[k] * 0.5 * night; this.halos[k].visible = this.power[k] > 0.01 && night > 0.02; if (away < 80) this.goals[k].tick(dt); }
    for (const m of this.boards) (m.material as MeshStandardMaterial).emissiveIntensity = night * 0.85; this.statue.rotation.y = now * 0.12;
  }
}
let halo: CanvasTexture | null = null;
function glow() { if (halo) return halo; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,250,232,.9)'); f.addColorStop(0.15, 'rgba(255,246,220,.34)'); f.addColorStop(0.45, 'rgba(255,240,205,.08)'); f.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); halo = new CanvasTexture(c); halo.colorSpace = SRGBColorSpace; return halo; }
