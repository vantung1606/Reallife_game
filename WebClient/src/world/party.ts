import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { CLUB_BEAT } from '../game/music';
import { nightLight } from './night';
import { LETTERS } from './signs';

/** City minutes between which there is a party; the same as Nightlife on the server. */
export const PARTY = { from: 18 * 60, to: 4 * 60 };
export const partying = (minute: number) => minute >= PARTY.from || minute < PARTY.to;
const TILES = 8, SIDE = 7, LAMPS = 4, TINTS = [[1, 0.09, 0.38], [0.05, 0.55, 1], [1, 0.45, 0.06], [0.32, 0.13, 1]] as const;
/** Colours glide and never flash, for people who cannot bear blinking light. */
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;

/** Everything in the bar that moves by itself: the floor of light, the mirror ball, four beams, and the sign over the DJ. */
export class PartyLights {
  readonly object = new Group(); private readonly tiles: Mesh<BufferGeometry, MeshBasicMaterial>; private readonly ball: Mesh; private readonly beams: Mesh<CylinderGeometry, MeshBasicMaterial>[] = []; private readonly down = new Vector3(0, -1, 0); private readonly way = new Vector3(); private readonly turn = new Quaternion(); private frame = 0; private power = 0;
  /** floor: the middle of the dance floor; back: where the wall behind the DJ is, and which way the room looks. */
  constructor(private readonly x: number, private readonly z: number, private readonly y: number, top: number, dj: { x: number; wall: number; front: number }) {
    const place: number[] = [], index: number[] = [], step = SIDE / TILES, gap = 0.03;
    for (let j = 0; j < TILES; j++) for (let i = 0; i < TILES; i++) { const n = place.length / 3, a = x - SIDE / 2 + i * step + gap, b = z - SIDE / 2 + j * step + gap, c = a + step - gap * 2, d = b + step - gap * 2; place.push(a, y + 0.034, d, c, y + 0.034, d, c, y + 0.034, b, a, y + 0.034, b); index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(place.length), 3)); g.setIndex(index); this.tiles = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, fog: false }));
    const round = new IcosahedronGeometry(0.42, 3), many = round.getAttribute('position').count, shine = new Float32Array(many * 3); for (let k = 0; k < many; k += 3) { const v = 0.35 + ((k * 7919) % 97) / 97 * 0.65; for (let q = 0; q < 3; q++) shine.set([v, v, Math.min(1, v * 1.08)], (k + q) * 3); } round.setAttribute('color', new BufferAttribute(shine, 3)); this.ball = new Mesh(round, new MeshBasicMaterial({ vertexColors: true, fog: false })); this.ball.position.set(x, top - 0.75, z);
    const cord = new Mesh(new CylinderGeometry(0.012, 0.012, 0.4, 6), new MeshBasicMaterial({ color: 0x2b2145 })); cord.position.set(x, top - 0.2, z); this.object.add(this.tiles, this.ball, cord);
    for (let k = 0; k < LAMPS; k++) { const cone = new CylinderGeometry(0.05, 0.62, 1, 18, 1, true); cone.translate(0, -0.5, 0); const beam = new Mesh(cone, new MeshBasicMaterial({ color: new Color(...TINTS[k]), transparent: true, opacity: 0.075, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, fog: false })); beam.position.set(x + (k % 2 ? 1 : -1) * SIDE * 0.42, top - 0.15, z + (k < 2 ? -1 : 1) * SIDE * 0.42); beam.renderOrder = 5; this.beams.push(beam); this.object.add(beam); }
    if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 768; c.height = 192; const p = c.getContext('2d')!; p.textAlign = 'center'; p.textBaseline = 'middle'; p.lineJoin = 'round'; p.font = `700 132px ${LETTERS}`; for (const [blur, color, width] of [[34, '#ff4fa3', 10], [16, '#ff8cc8', 7], [4, '#fff0fa', 3]] as const) { p.shadowBlur = blur; p.shadowColor = '#ff4fa3'; p.strokeStyle = color; p.lineWidth = width; p.strokeText('NOVA BAR', 384, 104); } const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const sign = new Mesh(new PlaneGeometry(4.6, 1.15), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })); sign.position.set(dj.x, y + 3.45, dj.wall + dj.front * 0.06); sign.rotation.y = dj.front > 0 ? 0 : Math.PI; this.object.add(sign); }
    this.object.traverse(o => { o.frustumCulled = o !== this.object; });
  }
  /** Everybody in the bar sees the same steps, because they follow the clock. lit: the lamps of the room are on. */
  update(on: boolean, lit: boolean, now = Date.now() / 1000) {
    this.power = on ? 1 : 0; nightLight.partyPower.value = this.power; nightLight.roomLamp.value = !lit ? 0 : on ? 0.36 : 0.85; for (const b of this.beams) b.visible = on; const beat = now * calm / (CLUB_BEAT * 4);
    this.ball.rotation.y = on ? now * 0.5 * calm % 6.283 : 0;
    for (let k = 0; k < LAMPS; k++) {
      const q = beat * 0.45 + k * 1.571, sx = this.x + Math.sin(q) * 2.6, sz = this.z + Math.cos(q * 0.8 + k) * 2.4; nightLight.partySpot.value[k].set(sx, sz); const b = this.beams[k]; this.way.set(sx, this.y, sz).sub(b.position); const long = this.way.length(); b.scale.set(1.35, long, 1.35); b.quaternion.copy(this.turn.setFromUnitVectors(this.down, this.way.divideScalar(long)));
    }
    if (this.frame++ % 3) return; const colors = this.tiles.geometry.getAttribute('color') as BufferAttribute;
    for (let j = 0; j < TILES; j++) for (let i = 0; i < TILES; i++) {
      const r = Math.hypot(i - 3.5, j - 3.5), wave = (Math.sin(beat * 1.571 - r * 0.9) + Math.sin(beat * 0.785 + (i - j) * 0.6)) * 0.25 + 0.5, at = (beat * 0.25 + (i + j) * 0.14) % 4, k = Math.floor(at), f = at - k, a = TINTS[k % 4], b = TINTS[(k + 1) % 4], power = on ? 0.12 + 0.6 * wave : 0.07;
      for (let c = 0; c < 4; c++) colors.setXYZ((j * TILES + i) * 4 + c, (a[0] + (b[0] - a[0]) * f) * power, (a[1] + (b[1] - a[1]) * f) * power, (a[2] + (b[2] - a[2]) * f) * power);
    }
    colors.needsUpdate = true;
  }
  dispose() { nightLight.partyPower.value = 0; this.object.removeFromParent(); this.object.traverse(o => { const m = o as Mesh; if (!m.isMesh) return; m.geometry.dispose(); const paint = m.material as MeshBasicMaterial; paint.map?.dispose(); paint.dispose(); }); }
}
