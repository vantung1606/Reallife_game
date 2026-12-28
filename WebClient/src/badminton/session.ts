import { BufferAttribute, BufferGeometry, CircleGeometry, Group, Line, LineBasicMaterial, type Material, Mesh, MeshBasicMaterial, type PerspectiveCamera, RingGeometry, Vector3 } from 'three';
import type { Sound } from '../game/audio';
import type { ParkPlace } from '../park/place';
import type { Character } from '../people/character';
import { Builder } from '../world/builder';
import { SURFACE } from '../world/material';
import { rgb } from '../world/types';
import { Flight, groundOf, type P3, STRIDE } from './flight';
import type { BadmintonMessage, CourtNews, CourtState, Stroke } from './protocol';

export interface Shout { text: string; sub: string; good: boolean | null; at: number }
interface Links { send(m: object): void; surface: Material; place: ParkPlace; sound: Sound; earshot(x: number, z: number): { distance: number; pan: number }; floor(x: number, z: number): number; body(id: number): { body: Character; x: number; z: number } | null; own(): number; aim(): { x: number; z: number }; changed(): void; say(text: string): void }
interface Live { state: CourtState | null; flight: Flight | null; at: number; last: number; stroke: Stroke; mesh: Group; shade: Mesh; mark: Mesh; trail: Line<BufferGeometry, LineBasicMaterial>; rackets: Mesh[]; down: P3 | null }
const WHY: Record<string, string> = { in: 'Trong sân', out: 'Ra ngoài', net: 'Vướng lưới', short: 'Giao cầu ngắn', wrong: 'Giao sai ô' };

/** The badminton courts as the player sees them. The server decides every point; this shows the shuttle, the rackets and the score, and keeps the player on their own ground by the same rule as the server. */
export class Badminton {
  readonly object = new Group(); courts: CourtNews[] = []; me: { court: number; side: 0 | 1 } | null = null; invite: { court: number; from: string; at: number } | null = null; shout: Shout | null = null; xp: number | null = null; private readonly live: Live[]; private readonly shape: { racket: BufferGeometry; colors: Map<number, BufferGeometry> }; private swung = -9; private readonly palm = new Vector3(); private readonly elbow = new Vector3();
  constructor(private readonly links: Links) {
    const shuttle = shuttleShape(), pale = new MeshBasicMaterial({ color: '#17402f', transparent: true, opacity: 0.34, depthWrite: false }), ring = new MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.75, depthWrite: false }); this.shape = { racket: racketShape(0xda6b4a), colors: new Map() };
    this.live = links.place.plan.courts.map(() => { const mesh = new Group(), m = new Mesh(shuttle, links.surface); m.castShadow = true; mesh.add(m); mesh.visible = false; const shade = new Mesh(new CircleGeometry(0.11, 14).rotateX(-Math.PI / 2), pale), mark = new Mesh(new RingGeometry(0.24, 0.34, 28).rotateX(-Math.PI / 2), ring); shade.renderOrder = 2; mark.renderOrder = 2; const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(12 * 3), 3)); const trail = new Line(g, new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })); trail.frustumCulled = false; for (const o of [shade, mark, trail]) o.visible = false; this.object.add(mesh, shade, mark, trail); return { state: null, flight: null, at: 0, last: -1, stroke: 0, mesh, shade, mark, trail, rackets: [], down: null }; });
  }
  get state(): CourtState | null { return this.me ? this.live[this.me.court]?.state ?? null : null; }
  /** In a match, which has its own camera and buttons; not while waiting for somebody. */
  get playing() { const p = this.state?.phase; return !!p && p !== 'wait'; }
  /** The way the player looks in a match, as the camera counts it. */ get yaw() { return this.me?.side === 0 ? Math.PI : 0; }
  get serves() { const s = this.state; return !!s && s.phase === 'serve' && s.server === this.me!.side; }
  receive(m: BadmintonMessage, now: number) {
    const { links } = this; switch (m.t) {
      case 'bcourts': this.courts = m.courts; for (const c of m.courts) links.place.say(c.id, c.state === 'play' || c.state === 'over' ? { text: `${short(c.names[1])} ${c.points?.[1] ?? 0} : ${c.points?.[0] ?? 0} ${short(c.names[0])}`, busy: true } : c.state === 'wait' ? { text: `${short(c.names[1] ?? c.names[0])} đang tìm bạn chơi`, busy: false } : c.rented ? { text: `${c.rented.name} đang thuê`, busy: true } : { text: 'Đang trống, vào chơi được', busy: false }); break;
      case 'bplay': this.me = m.court < 0 ? null : { court: m.court, side: m.side as 0 | 1 }; if (this.me) { this.invite = null; this.xp = null; } this.shout = null; break;
      case 'bm': { const q = this.live[m.c]; if (!q) return; if (m.phase === null) { q.state = null; q.flight = null; q.down = null; } else { q.state = m; if (m.phase === 'serve' || m.phase === 'ready') { q.flight = null; q.down = null; } } break; }
      case 'bs': if (m.id !== links.own()) links.body(m.id)?.body.swing(m.k, false, false, false); return;
      case 'bh': {
        const q = this.live[m.c]; if (!q) return; q.flight = new Flight(m.p, m.v); q.at = now; q.last = m.s; q.stroke = m.k; q.down = null; links.body(m.id)?.body.swing(m.k, m.back, m.low, true); const [cx, cz] = links.place.plan.courts[m.c], e = links.earshot(cx + m.p[0], cz + m.p[2]); links.sound.shuttle(m.serve ? 0.35 : m.k === 2 ? 1 : m.k === 0 ? 0.65 : 0.3, e.distance, e.pan); if (m.id === links.own()) navigator.vibrate?.(m.k === 2 ? 35 : 15); return;
      }
      case 'be': {
        const q = this.live[m.c], mine = this.me?.court === m.c, won = mine && this.me!.side === m.s, name = q?.state?.names[m.s] ?? ''; if (q?.flight && (m.e === 'point' || m.e === 'over')) { q.down = q.flight.lands; q.at = Math.min(q.at, now - q.flight.lasts); } const [cx, cz] = links.place.plan.courts[m.c], near = links.earshot(cx, cz);
        if (m.e === 'point') { if (mine) this.say(won ? 'Điểm cho bạn!' : `Điểm cho ${short(name)}`, WHY[m.why] ?? '', won, now); links.sound.shuttle(0.12, near.distance, near.pan); if (mine && won) links.sound.click(); } else if (m.e === 'game' && mine) { this.say(won ? 'Bạn thắng ván này!' : `${short(name)} thắng ván này`, 'Nghỉ một chút rồi vào ván mới', won, now); if (won) links.sound.success(); } else if (m.e === 'over') { if (mine) { this.say(won ? 'CHIẾN THẮNG!' : 'Hết trận', won ? 'Bạn đã thắng trận cầu lông' : `${short(name)} thắng trận`, won, now); if (won) links.sound.success(); } if (near.distance < 30) links.sound.cheer(0.4 * (1 - near.distance / 30)); } break;
      }
      case 'binvite': this.invite = { court: m.court, from: m.from, at: now }; links.sound.chat(); break;
      case 'bend': this.xp = m.xp; break;
    }
    links.changed();
  }
  private say(text: string, sub: string, good: boolean | null, at: number) { this.shout = { text, sub, good, at }; }
  clear() { this.me = null; this.invite = null; this.shout = null; for (const q of this.live) { q.state = null; q.flight = null; } this.links.changed(); }
  open(court: number, level: number, to: number, best: number, open: boolean) { this.links.send({ t: 'bd', a: 'open', n: court, text: `${level}:${to}:${best}:${open ? 1 : 0}` }); }
  join(court: number) { this.links.send({ t: 'bd', a: 'join', n: court }); }
  act(a: 'leave' | 'again' | 'pause' | 'go') { this.links.send({ t: 'bd', a }); }
  ask(who: string) { this.links.send({ t: 'bd', a: 'invite', text: who }); }
  dismiss() { this.invite = null; this.links.changed(); }
  /** Swings the racket. Where the stick points, the shuttle goes. */
  hit(stroke: Stroke, now: number, body: Character | null) {
    const s = this.state; if (!s || !this.me || !(s.phase === 'rally' || this.serves) || now - this.swung < 0.3) return; this.swung = now; const aim = this.links.aim(), way = this.me.side === 0 ? 1 : -1; this.links.send({ t: 'bd', a: 'hit', n: stroke, x: Math.round(aim.x * 100) / 100, z: Math.round(aim.z * way * 100) / 100 }); body?.swing(stroke, false, false, false);
  }
  /** Keeps the player on their own half; null when they do not play. The same rule as RallyCourt.Hold. */
  hold(x: number, z: number, fx: number, fz: number): [number, number] | null {
    const s = this.state; if (!s || !this.me || !s.phase || s.phase === 'wait' || s.phase === 'over') return null; const [cx, cz] = this.links.place.plan.courts[this.me.court], g = groundOf(this.me.side, s.phase, s.server, s.from), gx = Math.min(cx + g.x1, Math.max(cx + g.x0, x)), gz = Math.min(cz + g.z1, Math.max(cz + g.z0, z)), dx = gx - fx, dz = gz - fz, d = Math.hypot(dx, dz); return d <= STRIDE ? [gx, gz] : [fx + dx / d * STRIDE, fz + dz / d * STRIDE];
  }
  /** Behind the own back line and above, so that the whole court is in the picture; farther away on an upright screen. */
  film(camera: PerspectiveCamera, dt: number, at: { x: number; z: number }) {
    if (!this.me) return; const [cx, cz] = this.links.place.plan.courts[this.me.court], s = this.me.side === 0 ? -1 : 1, up = camera.aspect < 0.8, wide = camera.aspect > 1.3, x = cx + (at.x - cx) * (up ? 0.72 : 0.4), back = Math.max(Math.abs(at.z - cz) + (up ? 9.2 : 5.6), up ? 14.6 : wide ? 11 : 11.6), high = up ? 8.6 : 5; const to = LENS.set(x, high + this.links.floor(cx, cz), cz + s * back), far = camera.position.distanceTo(to) > 14, k = far ? 1 : 1 - Math.exp(-dt * 5); camera.position.lerp(to, k); camera.near = 0.2; camera.lookAt(camera.position.x + (x - camera.position.x) * 0.5, this.links.floor(cx, cz) + (up ? 0.4 : 0.7), cz + s * (up ? 2.4 : 0.6)); camera.updateProjectionMatrix();
  }
  update(now: number, wide: boolean) {
    if (this.shout && now - this.shout.at > (this.shout.good === null ? 1.5 : 2.6)) { this.shout = null; this.links.changed(); } if (this.invite && now - this.invite.at > 30) this.dismiss();
    this.live.forEach((q, i) => {
      const s = q.state, [cx, cz] = this.links.place.plan.courts[i], y = this.links.floor(cx, cz) + 0.03, show = !!s && s.phase !== 'wait' && !wide; for (const o of [q.mesh, q.shade]) o.visible = show && s!.phase !== 'over'; q.mark.visible = q.trail.visible = false; if (!show) { for (const r of q.rackets) r.visible = false; return; }
      s!.ids.forEach((id, side) => this.carry(q, side, id, s!.colors[side])); if (s!.phase === 'over') return; let p: P3; const t = now - q.at;
      if (q.flight) {
        p = q.flight.at(t); const ahead = q.flight.at(t + 0.03), moving = t < q.flight.lasts; if (moving) { LENS.set(cx + ahead[0], y + ahead[1], cz + ahead[2]); q.mesh.position.set(cx + p[0], y + p[1], cz + p[2]); q.mesh.lookAt(LENS); } else q.mesh.position.set(cx + p[0], y + 0.05, cz + p[2]);
        if (moving) { const a = q.trail.geometry.attributes.position as BufferAttribute; for (let k = 0; k < 12; k++) { const b = q.flight.at(t - k * 0.014); a.setXYZ(k, cx + b[0], y + b[1], cz + b[2]); } a.needsUpdate = true; q.trail.visible = true; q.trail.material.opacity = q.stroke === 2 ? 0.8 : 0.42; }
        // Where it will come down, for the one who has to be there.
        if (this.me?.court === i && q.last !== this.me.side && moving && s!.phase === 'rally' && !q.flight.netted) { const l = q.flight.lands, k = 1 + 0.9 * (1 - Math.min(1, t / q.flight.lasts)); q.mark.visible = true; q.mark.position.set(cx + l[0], y + 0.045, cz + l[2]); q.mark.scale.setScalar(k); }
      } else { const h = this.links.body(s!.ids[s!.server]); if (!h) { q.mesh.visible = q.shade.visible = false; return; } h.body.palm(1, this.palm); q.mesh.position.copy(this.palm); q.mesh.position.y += 0.05; q.mesh.rotation.set(Math.PI / 2, 0, 0); p = [this.palm.x - cx, 1, this.palm.z - cz]; }
      q.shade.position.set(cx + p[0], y + 0.05, cz + p[2]); q.shade.scale.setScalar(1 + Math.min(1.6, p[1] * 0.25));
    });
  }
  /** The racket goes on in the line of the forearm, its strings across the way of the stroke. */
  private carry(q: Live, side: number, id: number, color: number) {
    const h = this.links.body(id); let m = q.rackets[side]; if (!m) { m = new Mesh(this.shape.racket, this.links.surface); m.castShadow = true; m.matrixAutoUpdate = false; this.object.add(m); q.rackets[side] = m; } m.visible = !!h; if (!h) return; let g = this.shape.colors.get(color); if (!g) this.shape.colors.set(color, g = racketShape(color)); m.geometry = g;
    h.body.palm(-1, this.palm); h.body.forearm(-1, this.elbow); const along = this.palm.clone().sub(this.elbow).normalize(), yaw = h.body.object.rotation.y, front = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)); along.addScaledVector(UP, h.body.swinging ? 0.1 : 0.75).addScaledVector(front, h.body.swinging ? 0.05 : 0.35).normalize(); const across = new Vector3().crossVectors(along, front); if (across.lengthSq() < 0.01) across.set(front.z, 0, -front.x); across.normalize(); const face = new Vector3().crossVectors(across, along).normalize(); m.matrix.makeBasis(across, along, face).setPosition(this.palm);
  }
}
const LENS = new Vector3(), UP = new Vector3(0, 1, 0), short = (n: string | null | undefined) => { const w = (n ?? '').replace(/\s*\(.*\)$/, '').trim(); return w.length > 12 ? w.split(' ').slice(-1)[0] : w; };
/** Drawn larger than life, or nobody would see it from behind the back line. */ const SEEN = 2.1;
/** A cork with a skirt of sixteen feathers; it flies along +z. */
function shuttleShape() {
  const b = new Builder(), white = rgb(0xffffff), ring = (r: number, z: number) => Array.from({ length: 17 }, (_, k) => { const q = k / 16 * 6.2832; return [Math.sin(q) * r * SEEN, Math.cos(q) * r * SEEN, z * SEEN] as const; }); b.patch([ring(0.002, 0.034), ring(0.011, 0.03), ring(0.0145, 0.018), ring(0.0145, 0.004), ring(0.0145, 0.0)], SURFACE.plain, i => (i < 3 ? rgb(0xf6ead2) : rgb(0x4f9f6a))); const rows = [ring(0.013, 0), ring(0.022, -0.03), ring(0.034, -0.062)]; b.patch(rows, SURFACE.plain, white); b.patch([...rows].reverse(), SURFACE.plain, rgb(0xe9eef0)); return b.build();
}
/** Grip at the origin, the head towards +y, strings facing z. */
export function racketShape(color: number) {
  const b = new Builder(), c = rgb(color), oval = (k: number, y0 = 0.545) => Array.from({ length: 25 }, (_, i) => { const q = i / 24 * 6.2832; return [Math.sin(q) * 0.112 * k, y0 + Math.cos(q) * 0.142 * k, 0] as const; }); b.tube([[0, -0.09, 0], [0, 0.1, 0]], [0.018, 0.016], 8, SURFACE.plain, rgb(0x3f4650), true); b.tube([[0, 0.1, 0], [0, 0.41, 0]], [0.007, 0.007], 6, SURFACE.plain, rgb(0xf4f4f4), true); b.tube(oval(1), oval(1).map(() => 0.0085), 6, SURFACE.plain, c, true); const string = rgb(0xfdfdf4); for (let k = -4; k <= 4; k++) { const u = k * 0.0245, h = 0.142 * Math.sqrt(Math.max(0, 1 - (u / 0.112) ** 2)); b.tube([[u, 0.545 - h, 0], [u, 0.545 + h, 0]], [0.0013, 0.0013], 3, SURFACE.plain, string); } for (let k = -5; k <= 5; k++) { const v = k * 0.0255, w = 0.112 * Math.sqrt(Math.max(0, 1 - (v / 0.142) ** 2)); b.tube([[-w, 0.545 + v, 0], [w, 0.545 + v, 0]], [0.0013, 0.0013], 3, SURFACE.plain, string); } return b.build();
}
