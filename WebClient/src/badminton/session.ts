import { BufferAttribute, BufferGeometry, CircleGeometry, DoubleSide, Group, type Material, Mesh, MeshBasicMaterial, type PerspectiveCamera, RingGeometry, Vector3 } from 'three';
import type { Sound } from '../game/audio';
import type { ParkPlace } from '../park/place';
import type { Character } from '../people/character';
import { Builder } from '../world/builder';
import { SURFACE } from '../world/material';
import { rgb } from '../world/types';
import { Flight, groundOf, type P3, STRIDE } from './flight';
import type { BadmintonMessage, CourtNews, CourtState, Stroke } from './protocol';

export interface Shout { text: string; sub: string; good: boolean | null; at: number }
interface Links { send(m: object): void; surface: Material; place: ParkPlace; sound: Sound; earshot(x: number, z: number): { distance: number; pan: number }; floor(x: number, z: number): number; body(id: number): { body: Character; x: number; z: number } | null; own(): number; aim(): { x: number; z: number }; changed(): void; say(text: string): void; /** Somebody jumps for a smash. */ leap(id: number): void }
interface Live { state: CourtState | null; flight: Flight | null; at: number; pace: number; last: number; stroke: Stroke; mesh: Group; shade: Mesh; mark: Mesh; halo: Mesh; trail: Mesh<BufferGeometry, MeshBasicMaterial>; /** Where the shuttle was drawn when it was struck, against where it was struck: it slides over instead of jumping. */ slip: Vector3; rackets: Mesh[]; down: P3 | null }
const WHY: Record<string, string> = { in: 'Trong sân', out: 'Ra ngoài', net: 'Vướng lưới', short: 'Giao cầu ngắn', wrong: 'Giao sai ô' };
const HIT_REACH = 2.65;

/** The badminton courts as the player sees them. The server decides every point; this shows the shuttle, the rackets and the score, and keeps the player on their own ground by the same rule as the server. */
export class Badminton {
  readonly object = new Group(); courts: CourtNews[] = []; me: { court: number; side: 0 | 1 } | null = null; invite: { court: number; from: string; at: number } | null = null; shout: Shout | null = null; xp: number | null = null; private readonly live: Live[]; private readonly shape: { racket: BufferGeometry; colors: Map<number, BufferGeometry> }; private readonly ringWait: MeshBasicMaterial; private readonly ringReady: MeshBasicMaterial; private swung = -9; private readonly palm = new Vector3(); private readonly elbow = new Vector3();
  constructor(private readonly links: Links) {
    const shuttle = shuttleShape(), pale = new MeshBasicMaterial({ color: '#17402f', transparent: true, opacity: 0.34, depthWrite: false }), glow = new MeshBasicMaterial({ color: '#fffbe0', transparent: true, opacity: 0.55, depthWrite: false }); this.ringWait = new MeshBasicMaterial({ color: '#ffe47a', transparent: true, opacity: 0.9, depthWrite: false }); this.ringReady = new MeshBasicMaterial({ color: '#5df59b', transparent: true, opacity: 0.96, depthWrite: false }); this.shape = { racket: racketShape(0xda6b4a), colors: new Map() };
    this.live = links.place.plan.courts.map(() => { const mesh = new Group(), m = new Mesh(shuttle, links.surface); m.castShadow = true; mesh.add(m); mesh.visible = false; const shade = new Mesh(new CircleGeometry(0.11, 14).rotateX(-Math.PI / 2), pale), mark = new Mesh(new RingGeometry(0.4, 0.6, 32).rotateX(-Math.PI / 2), this.ringWait); shade.renderOrder = 2; mark.renderOrder = 2; const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(TAIL * 6), 3)); g.setIndex(Array.from({ length: TAIL - 1 }, (_, k) => [k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2]).flat()); const trail = new Mesh(g, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide })), halo = new Mesh(new CircleGeometry(0.17, 18), glow); trail.frustumCulled = false; for (const o of [shade, mark, trail, halo]) o.visible = false; this.object.add(mesh, shade, mark, trail, halo); return { state: null, flight: null, at: 0, pace: 1, last: -1, stroke: 0, mesh, shade, mark, trail, halo, slip: new Vector3(), rackets: [], down: null }; });
  }
  /** Horizontal move intent for 2D side-view play: -1 back (left), 0 hold, +1 forward toward the net (right). */
  moveDir: -1 | 0 | 1 = 0;
  private readonly swingMeta = new Map<number, { at: number; stroke: Stroke }>();
  private lastOppZ = 0;
  /** Clean 2D side-view state normalised so the local player is always on the left (u < 0) facing the opponent (u > 0). */
  snapshot2d(now: number) {
    const s = this.state, me = this.me; if (!s || !me) return null;
    const q = this.live[me.court], [, cz] = this.links.place.plan.courts[me.court];
    const sign = me.side === 0 ? 1 : -1, other = 1 - me.side;
    const own = this.links.body(s.ids[me.side]), opp = this.links.body(s.ids[other]);
    const meZ = own ? own.z - cz : -sign * 3.5;
    const oppZ = opp ? opp.z - cz : this.lastOppZ || (-sign * 3.5);
    if (opp) this.lastOppZ = oppZ;
    const meU = meZ * sign, oppU = oppZ * sign;
    const mySwing = this.swingMeta.get(s.ids[me.side]) ?? null;
    const oppSwing = this.swingMeta.get(s.ids[other]) ?? null;
    let shuttle: { u: number; y: number; du: number; dy: number; moving: boolean; netted: boolean; stroke: Stroke; landsU: number | null; inReach: boolean; trail: { u: number; y: number }[] } | null = null;
    if (q.flight) {
      const t = (now - q.at) * q.pace, f = q.flight.at(t), ahead = q.flight.at(t + 0.03), moving = t < q.flight.lasts && s.phase === 'rally';
      const u = f[2] * sign, y = Math.max(0.03, f[1]);
      const landsU = moving && !q.flight.netted && q.last !== me.side ? q.flight.lands[2] * sign : null;
      const inReach = moving && q.last !== me.side && u <= 0.35 && y >= 0.08 && y <= 3.55 && Math.abs(u - meU) <= HIT_REACH;
      const step = q.stroke === 2 ? 0.018 : 0.028;
      const trail: { u: number; y: number }[] = [];
      if (moving) for (let k = 0; k < 12; k++) { const b = q.flight.at(t - k * step); trail.push({ u: b[2] * sign, y: Math.max(0.03, b[1]) }); }
      shuttle = { u, y, du: (ahead[2] - f[2]) * sign, dy: ahead[1] - f[1], moving, netted: q.flight.netted, stroke: q.stroke, landsU, inReach, trail };
    } else if (s.phase === 'serve' || s.phase === 'ready') {
      const holderU = s.server === me.side ? meU + 0.45 : oppU - 0.45;
      shuttle = { u: holderU, y: 1.05, du: 0, dy: 0, moving: false, netted: false, stroke: 0, landsU: null, inReach: false, trail: [] };
    }
    return {
      phase: s.phase, server: s.server === me.side ? 0 : 1,
      meU, oppU, shuttle,
      myColor: s.colors[me.side], oppColor: s.colors[other],
      mySwing, oppSwing,
      myHitBy: q.last === me.side,
    };
  }
  get state(): CourtState | null { return this.me ? this.live[this.me.court]?.state ?? null : null; }
  /** In a match, which has its own camera and buttons; not while waiting for somebody. */
  get playing() { const p = this.state?.phase; return !!p && p !== 'wait'; }
  /** Everybody who is in a match now: they hold a racket, not an umbrella. */ readonly players = new Set<number>();
  /** The way the player looks in a match, as the camera counts it. */ get yaw() { return this.me?.side === 0 ? Math.PI : 0; }
  get serves() { const s = this.state; return !!s && s.phase === 'serve' && s.server === this.me!.side; }
  /** Seconds from pressing a button until the server acts on it, and until its answer is here. A shuttle that comes towards the player is shown this much ahead: it is where it will be when the stroke arrives,
   *  or on a slow line everybody would strike too late and the buttons would seem dead. */
  lag = 0; private readonly asked = new Map<number, number>(); private count = 0; private next = 0;
  private listen(now: number) { if (!this.playing) { this.lag = 0; this.next = 0; this.asked.clear(); return; } if (now < this.next) return; this.next = now + 0.7; this.count = (this.count + 1) % 90; this.asked.set(this.count, now); this.links.send({ t: 'bd', a: 'ping', n: this.count }); }
  receive(m: BadmintonMessage, now: number) {
    const { links } = this; switch (m.t) {
      case 'bping': { const at = this.asked.get(m.n); this.asked.delete(m.n); if (at !== undefined) { const took = Math.min(LATEST, now - at); this.lag = this.lag ? this.lag + (took - this.lag) * 0.3 : took; } return; }
      case 'bcourts': this.courts = m.courts; for (const c of m.courts) links.place.say(c.id, c.state === 'play' || c.state === 'over' ? { text: `${short(c.names[1])} ${c.points?.[1] ?? 0} : ${c.points?.[0] ?? 0} ${short(c.names[0])}`, busy: true } : c.state === 'wait' ? { text: `${short(c.names[1] ?? c.names[0])} đang tìm bạn chơi`, busy: false } : { text: 'Đang trống, vào chơi được', busy: false }); break;
      case 'bplay': this.me = m.court < 0 ? null : { court: m.court, side: m.side as 0 | 1 }; this.moveDir = 0; this.lastOppZ = 0; this.swingMeta.clear(); if (this.me) { this.invite = null; this.xp = null; } this.shout = null; break;
      case 'bm': { const q = this.live[m.c]; if (!q) return; if (m.phase === null) { q.state = null; q.flight = null; q.down = null; } else { q.state = m; if (m.phase === 'serve' || m.phase === 'ready') { q.flight = null; q.down = null; } } break; }
      case 'bs': this.swingMeta.set(m.id, { at: now, stroke: m.k }); if (m.id !== links.own()) { links.body(m.id)?.body.swing(m.k, false, false, false); if (m.k === 2) links.leap(m.id); } return;
      case 'bh': {
        this.swingMeta.set(m.id, { at: now, stroke: m.k });
        const q = this.live[m.c]; if (!q) return; if (q.flight && !m.serve) { const [px, pz] = links.place.plan.courts[m.c], y = links.floor(px, pz) + 0.03; q.slip.set(q.mesh.position.x - px - m.p[0], q.mesh.position.y - y - m.p[1], q.mesh.position.z - pz - m.p[2]); if (q.slip.length() > 9) q.slip.set(0, 0, 0); } else q.slip.set(0, 0, 0); q.flight = new Flight(m.p, m.v); q.pace = m.pace ?? 1; q.at = now - (this.me?.court === m.c && m.s !== this.me.side ? this.lag : 0); q.last = m.s; q.stroke = m.k; q.down = null; links.body(m.id)?.body.swing(m.k, m.back, m.low, true); const [cx, cz] = links.place.plan.courts[m.c], e = links.earshot(cx + m.p[0], cz + m.p[2]); links.sound.shuttle(m.serve ? 0.35 : m.k === 2 ? 1 : m.k === 0 ? 0.65 : 0.3, e.distance, e.pan); if (m.id === links.own()) navigator.vibrate?.(m.k === 2 ? 35 : 15); return;
      }
      case 'be': {
        const q = this.live[m.c], mine = this.me?.court === m.c, won = mine && this.me!.side === m.s, name = q?.state?.names[m.s] ?? ''; if (q?.flight && (m.e === 'point' || m.e === 'over')) { q.down = q.flight.lands; q.at = Math.min(q.at, now - q.flight.lasts / (q.pace || 1)); } const [cx, cz] = links.place.plan.courts[m.c], near = links.earshot(cx, cz);
        if (m.e === 'point') { if (mine) this.say(won ? 'Điểm cho bạn!' : `Điểm cho ${short(name)}`, WHY[m.why] ?? '', won, now); links.sound.shuttle(0.12, near.distance, near.pan); if (mine && won) links.sound.click(); } else if (m.e === 'game' && mine) { this.say(won ? 'Bạn thắng ván này!' : `${short(name)} thắng ván này`, 'Nghỉ một chút rồi vào ván mới', won, now); if (won) links.sound.success(); } else if (m.e === 'over') { if (mine) { this.say(won ? 'CHIẾN THẮNG!' : 'Hết trận', won ? 'Bạn đã thắng trận cầu lông' : `${short(name)} thắng trận`, won, now); if (won) links.sound.success(); } if (near.distance < 30) links.sound.cheer(0.4 * (1 - near.distance / 30)); } break;
      }
      case 'binvite': this.invite = { court: m.court, from: m.from, at: now }; links.sound.chat(); break;
      case 'bend': this.xp = m.xp; break;
    }
    links.changed();
  }
  private say(text: string, sub: string, good: boolean | null, at: number) { this.shout = { text, sub, good, at }; }
  clear() { this.me = null; this.moveDir = 0; this.swingMeta.clear(); this.invite = null; this.shout = null; for (const q of this.live) { q.state = null; q.flight = null; } this.links.changed(); }
  open(court: number, level: number, to: number, best: number, open: boolean) { this.links.send({ t: 'bd', a: 'open', n: court, text: `${level}:${to}:${best}:${open ? 1 : 0}` }); }
  join(court: number) { this.links.send({ t: 'bd', a: 'join', n: court }); }
  act(a: 'leave' | 'again' | 'pause' | 'go') { this.links.send({ t: 'bd', a }); }
  ask(who: string) { this.links.send({ t: 'bd', a: 'invite', text: who }); }
  dismiss() { this.invite = null; this.links.changed(); }
  /** Swings the racket. Where the stick points, the shuttle goes. */
  hit(stroke: Stroke, now: number, body: Character | null): boolean {
    const s = this.state; if (!s || !this.me || s.phase === 'paused' || s.phase === 'over' || now - this.swung < 0.15) return false; this.swung = now;
    /* between the rallies it is a swing in the air: the button always answers */ if (!(s.phase === 'rally' || this.serves)) { body?.swing(stroke, false, false, false); return stroke === 2; } const aim = this.links.aim(), way = this.me.side === 0 ? 1 : -1; this.swingMeta.set(this.links.own(), { at: now, stroke }); this.links.send({ t: 'bd', a: 'hit', n: stroke, x: Math.round(aim.x * 100) / 100, z: Math.round(aim.z * way * 100) / 100 }); body?.swing(stroke, false, false, false); return s.phase === 'rally' && stroke === 2;
  }
  /** Keeps the player on their own half; null when they do not play. The same rule as RallyCourt.Hold. */
  hold(x: number, z: number, fx: number, fz: number): [number, number] | null {
    const s = this.state; if (!s || !this.me || !s.phase || s.phase === 'wait' || s.phase === 'over') return null; const [cx, cz] = this.links.place.plan.courts[this.me.court], g = groundOf(this.me.side), gx = Math.min(cx + g.x1, Math.max(cx + g.x0, x)), gz = Math.min(cz + g.z1, Math.max(cz + g.z0, z)), dx = gx - fx, dz = gz - fz, d = Math.hypot(dx, dz); return d <= STRIDE ? [gx, gz] : [fx + dx / d * STRIDE, fz + dz / d * STRIDE];
  }
  /** High behind the own back line, so that both halves, the own feet and the shuttle in the air are in the picture. It hardly goes along sideways: a court that swings to and fro makes it hard to judge
   *  where the shuttle comes down. Whatever is between the camera and the player (trees, lamps, people) is cut away. */
  private readonly eye = new Vector3(0, -999, 0);
  film(camera: PerspectiveCamera, dt: number, at: { x: number; z: number }) {
    if (!this.me) return; const [cx, cz] = this.links.place.plan.courts[this.me.court], floor = this.links.floor(cx, cz), s = this.me.side === 0 ? -1 : 1, up = camera.aspect < 0.8, off = Math.abs(at.z - cz), x = cx + (at.x - cx) * (up ? 0.5 : 0.14), back = Math.max(off + (up ? 7.6 : 5.6), up ? 13 : 10.8), high = up ? 8 : 6.2, fov = up ? 54 : 44;
    const to = LENS.set(x, high + floor, cz + s * back), k = this.eye.distanceTo(to) > 14 ? 1 : 1 - Math.exp(-dt * 6); /* the usual camera moves the lens every frame, too, so the place is kept here */ camera.position.copy(this.eye.lerp(to, k)); LOOK.set(camera.position.x, floor + (up ? 0.4 : 0.9), cz + s * (up ? 1.6 : 0.6)); camera.lookAt(LOOK); LOOK.sub(camera.position).normalize();
    const near = SIDE.set(at.x, floor + 2.9, at.z).sub(camera.position).dot(LOOK) - 0.7, half = fov * Math.PI / 360, down = Math.asin(-LOOK.y) + half; /* but never the ground in the lower edge */ camera.near = Math.max(0.2, Math.min(near, high / Math.sin(down) * Math.cos(half) - 0.8)); camera.fov = fov; camera.updateProjectionMatrix();
  }
  update(now: number, dt: number, wide: boolean, eye: Vector3) {
    this.listen(now); this.players.clear(); for (const q of this.live) if (q.state && q.state.phase !== 'wait' && q.state.phase !== 'over') for (const id of q.state.ids) this.players.add(id);
    if (this.shout && now - this.shout.at > (this.shout.good === null ? 1.5 : 2.6)) { this.shout = null; this.links.changed(); } if (this.invite && now - this.invite.at > 30) this.dismiss();
    this.live.forEach((q, i) => {
      const s = q.state, [cx, cz] = this.links.place.plan.courts[i], y = this.links.floor(cx, cz) + 0.03, show = !!s && s.phase !== 'wait' && !wide; for (const o of [q.mesh, q.shade]) o.visible = show && s!.phase !== 'over'; q.mark.visible = q.trail.visible = q.halo.visible = false; if (!show) { for (const r of q.rackets) r.visible = false; return; }
      s!.ids.forEach((id, side) => this.carry(q, side, id, s!.colors[side])); if (s!.phase === 'over') return; let p: P3; const t = (now - q.at) * q.pace;
      if (q.flight) {
        q.slip.multiplyScalar(Math.exp(-dt * 11)); const f = q.flight.at(t); p = [f[0] + q.slip.x, Math.max(0.03, f[1] + q.slip.y), f[2] + q.slip.z]; const ahead = q.flight.at(t + 0.03), moving = t < q.flight.lasts; if (moving) { LENS.set(cx + ahead[0], y + ahead[1], cz + ahead[2]); q.mesh.position.set(cx + p[0], y + p[1], cz + p[2]); q.mesh.lookAt(LENS); } else q.mesh.position.set(cx + p[0], y + 0.05, cz + p[2]);
        if (moving) { const a = q.trail.geometry.attributes.position as BufferAttribute; const hard = q.stroke === 2, step = hard ? 0.011 : 0.018, right = SIDE.set(ahead[0] - f[0], ahead[1] - f[1], ahead[2] - f[2]).cross(LENS.sub(eye)).normalize(); for (let k = 0; k < TAIL; k++) { const b = q.flight.at(t - k * step), left = 1 - k / (TAIL - 1), w = (hard ? 0.1 : 0.065) * left, fade = left * left; const bx = cx + b[0] + q.slip.x * fade, by = y + b[1] + q.slip.y * fade, bz = cz + b[2] + q.slip.z * fade; a.setXYZ(k * 2, bx + right.x * w, by + right.y * w, bz + right.z * w); a.setXYZ(k * 2 + 1, bx - right.x * w, by - right.y * w, bz - right.z * w); } a.needsUpdate = true; q.trail.visible = true; q.trail.material.opacity = hard ? 0.85 : 0.5; }
        q.halo.visible = true; q.halo.position.copy(q.mesh.position); q.halo.lookAt(eye);
        // Where it will come down, turning bright green when the player is inside hitting reach.
        if (this.me?.court === i && q.last !== this.me.side && moving && s!.phase === 'rally' && !q.flight.netted) { const l = q.flight.lands, own = this.links.body(this.links.own()), ready = !!own && Math.hypot(cx + l[0] - own.x, cz + l[2] - own.z) <= HIT_REACH, k = 1 + (ready ? 0.12 : 0.9 * (1 - Math.min(1, t / q.flight.lasts))); q.mark.material = ready ? this.ringReady : this.ringWait; q.mark.visible = true; q.mark.position.set(cx + l[0], y + 0.045, cz + l[2]); q.mark.scale.setScalar(k); }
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
/** Beyond this many seconds nothing is made up for. */ const LATEST = 0.4;
/** Points of the white tail behind the shuttle. */ const TAIL = 12;
const LENS = new Vector3(), SIDE = new Vector3(), LOOK = new Vector3(), UP = new Vector3(0, 1, 0), short = (n: string | null | undefined) => { const w = (n ?? '').replace(/\s*\(.*\)$/, '').trim(); return w.length > 12 ? w.split(' ').slice(-1)[0] : w; };
/** Drawn larger than life, or nobody would see it from behind the back line. */ const SEEN = 3.1;
/** A cork with a skirt of sixteen feathers; it flies along +z. */
function shuttleShape() {
  const b = new Builder(), white = rgb(0xffffff), ring = (r: number, z: number) => Array.from({ length: 17 }, (_, k) => { const q = k / 16 * 6.2832; return [Math.sin(q) * r * SEEN, Math.cos(q) * r * SEEN, z * SEEN] as const; }); b.patch([ring(0.002, 0.034), ring(0.011, 0.03), ring(0.0145, 0.018), ring(0.0145, 0.004), ring(0.0145, 0.0)], SURFACE.plain, i => (i < 3 ? rgb(0xf6ead2) : rgb(0x4f9f6a))); const rows = [ring(0.013, 0), ring(0.022, -0.03), ring(0.034, -0.062)]; b.patch(rows, SURFACE.plain, white); b.patch([...rows].reverse(), SURFACE.plain, rgb(0xe9eef0)); return b.build();
}
/** Grip at the origin, the head towards +y, strings facing z. */
export function racketShape(color: number) {
  const b = new Builder(), c = rgb(color), oval = (k: number, y0 = 0.545) => Array.from({ length: 25 }, (_, i) => { const q = i / 24 * 6.2832; return [Math.sin(q) * 0.112 * k, y0 + Math.cos(q) * 0.142 * k, 0] as const; }); b.tube([[0, -0.09, 0], [0, 0.1, 0]], [0.018, 0.016], 8, SURFACE.plain, rgb(0x3f4650), true); b.tube([[0, 0.1, 0], [0, 0.41, 0]], [0.007, 0.007], 6, SURFACE.plain, rgb(0xf4f4f4), true); b.tube(oval(1), oval(1).map(() => 0.0085), 6, SURFACE.plain, c, true); const string = rgb(0xfdfdf4); for (let k = -4; k <= 4; k++) { const u = k * 0.0245, h = 0.142 * Math.sqrt(Math.max(0, 1 - (u / 0.112) ** 2)); b.tube([[u, 0.545 - h, 0], [u, 0.545 + h, 0]], [0.0013, 0.0013], 3, SURFACE.plain, string); } for (let k = -5; k <= 5; k++) { const v = k * 0.0255, w = 0.112 * Math.sqrt(Math.max(0, 1 - (v / 0.142) ** 2)); b.tube([[-w, 0.545 + v, 0], [w, 0.545 + v, 0]], [0.0013, 0.0013], 3, SURFACE.plain, string); } return b.build();
}
