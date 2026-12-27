import { Frustum, Group, Matrix4, type PerspectiveCamera, Sphere, Vector3 } from 'three';
import { Character } from '../people/character';
import type { CharacterLook } from '../people/look';
import type { People } from '../people/people';
import { Ball } from './ball';
import { BALL, LIFT, type Sports } from './field';
import { dressedFor } from './kit';
import { turnTo } from './running';

type Job = 'desk' | 'watch' | 'rest' | 'stretch' | 'juggle';
interface Post { job: Job; x: number; y: number; z: number; yaw: number; /** Which pitch they look at. */ pitch: number; look: CharacterLook; number?: number }
interface Person extends Post { body: Character | null; aside: { x: number; z: number }; skipped: number; /** Until when somebody is greeted, and when the next greeting may come. */ greets: number; rests: number; motion: string; /** Seconds the present movement has gone on. */ beat: number }
/** Metres from which the people of the ground are seen, and from which on they are made. */
const SEEN = 62, MADE = 85;
/** Seconds from touch to touch in `juggle`, how high the ball flies in that time, and where the foot meets it. */
const TOUCH = 0.72, UP = 9.81 * TOUCH * TOUCH / 8, FOOT = { side: -0.09, high: 0.36, ahead: 0.36, when: 0.25 };

const face = (hair: number, dye: number, eyes: number, skin: number, cm: number, kg: number, boy = false) => ({ 'hair.style': hair, 'hair.dye': dye, 'face.eye_style': eyes, 'skin.tone': skin, 'body.height_cm': cm, 'body.weight_kg': kg, ...(boy ? { 'face.brow_style': 3, 'face.lash_style': 0 } : {}) });
const girl = (items: string[], ...f: [number, number, number, number, number, number]): CharacterLook => ({ gender: 'female', items, appearance: face(...f) }), boy = (items: string[], ...f: [number, number, number, number, number, number]): CharacterLook => ({ gender: 'male', items, appearance: face(...f, true) });
const kit = (team: number) => dressedFor(['ao_bong_da', 'giay_san_co'], team, false);

/** Who works, rests, watches and warms up at the football ground, and where. */
export function posts(s: Sports): Post[] {
  const at = (action: string, nth = 0) => s.stations.filter(q => q.action === action)[nth], behind = (x: number, look: CharacterLook): Post => ({ job: 'desk', x, y: 0, z: s.counter - 0.95, yaw: 0, pitch: -1, look });
  // The seat nearest to a place: on a terrace, a bench or a stool.
  const sit = (job: Job, x: number, z: number, high: boolean, look: CharacterLook, number?: number): Post => { const q = s.seats.filter(q => q.y > 0 === high).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); return { job, x: q.x, y: q.y, z: q.z, yaw: q.yaw, pitch: high ? (x < (s.pitches[0][0] + s.pitches[1][0]) / 2 ? 0 : 1) : -1, look, number }; };
  const stand = (job: Job, x: number, z: number, yaw: number, look: CharacterLook, number: number): Post => ({ job, x, y: 0, z, yaw, pitch: -1, look, number });
  return [
    behind(at('rent').x - 1.3, girl(['ao_so_mi-1', 'quan_dai-1', 'giay_bup_be-1', 'khan_quang-1'], 12, 2, 0, 0.18, 162, 52)), behind(at('shop', 1).x - 1.2, boy(['ao_polo-1', 'quan_jean-1', 'giay_the_thao-1', 'mu_luoi_trai-1'], 4, 1, 7, 0.32, 173, 66)), behind(at('drink').x - 1.1, girl(['phuc_vu-1', 'giay_vai-1'], 22, 4, 5, 0.25, 158, 54)),
    sit('watch', 18, -41.5, true, boy(['ao_thun_sao-2', 'quan_short-1', 'giay_vai-1'], 6, 0, 2, 0.35, 171, 70)), sit('watch', 19, -41.5, true, girl(['ao_thun_tim-1', 'chan_vay_xoe-3', 'giay_bup_be-1'], 27, 3, 8, 0.2, 157, 50)), sit('watch', 30, -40.8, true, girl(['ao_len-1', 'quan_jean-1', 'giay_vai-1', 'kinh_tron-1'], 9, 6, 1, 0.3, 160, 56)),
    sit('watch', 72, -42.4, true, boy(['hoodie_tai_gau-1', 'quan_jogger-1', 'giay_the_thao-1'], 7, 5, 1, 0.15, 168, 62)), sit('watch', 84, -41.5, true, girl(['dam_hoa-1', 'giay_vai-1'], 22, 11, 5, 0.12, 160, 50)), sit('watch', 85, -41.5, true, boy(['ao_so_mi_ngan-1', 'quan_short_jean-1', 'dep-3'], 4, 0, 0, 0.45, 175, 74)),
    sit('rest', 30.4, -15, false, boy(kit(1), 6, 2, 7, 0.4, 174, 67), 8), sit('rest', 29.6, -15, false, boy(kit(1), 7, 0, 2, 0.28, 170, 64), 5), sit('rest', 80.7, -13.3, false, girl(kit(4), 9, 3, 5, 0.22, 164, 53), 11),
    stand('stretch', 40.9, -41.4, 0.5, boy(kit(1), 4, 4, 1, 0.5, 176, 70), 3), stand('stretch', 60.8, -41.4, -0.5, girl(kit(4), 27, 0, 0, 0.3, 166, 55), 6), stand('juggle', 69.8, 9.4, -0.6, boy(kit(5), 6, 6, 5, 0.2, 172, 63), 10)
  ];
}

/** People of the football ground that only decorate it: nobody can be paid, beaten or met through them. They make room for real people. */
export class Folk {
  readonly object = new Group(); private readonly all: Person[]; private readonly ball = new Ball('bong_nhieu_mau'); private readonly view = new Frustum(); private readonly turned = new Matrix4(); private readonly round = new Sphere(new Vector3(), 1.1); private busy = false; private gone = false; private readonly excited = [0, 0];
  constructor(private readonly people: People, s: Sports, private readonly base: number) { this.all = posts(s).map((p, k) => ({ ...p, body: null, aside: { x: 0, z: 0 }, skipped: 0, greets: 0, rests: 0, motion: '', beat: k })); this.ball.visible = false; this.object.position.y = base + LIFT; this.object.add(this.ball); }
  /** Something worth cheering happened on a pitch. */
  cheer(pitch: number, now: number, long = 4) { this.excited[pitch] = Math.max(this.excited[pitch], now + long); }

  /** `real` are the places of players and passers-by; `playing` tells which pitches have a match on, with the ball at that place. */
  update(now: number, dt: number, camera: PerspectiveCamera, big: number, real: readonly { x: number; z: number }[], ball: (pitch: number) => { x: number; z: number } | null) {
    const seen = SEEN * Math.min(1.2, 0.6 + big * 0.4), eye = camera.position; this.view.setFromProjectionMatrix(this.turned.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.ball.visible = false; let next: Person | null = null, close = MADE;
    for (const p of this.all) {
      const away = Math.hypot(eye.x - p.x, eye.z - p.z); if (!p.body) { if (away < close) { close = away; next = p; } continue; }
      const o = p.body.object, near = real.reduce((d, q) => Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)), 99), seat = p.job === 'watch' || p.job === 'rest';
      // Whoever wants to sit there gets the seat.
      this.round.center.set(p.x, this.base + p.y + 0.8, p.z); o.visible = away < seen && !(seat && near < 0.6) && this.view.intersectsSphere(this.round); if (!o.visible) continue;
      if (p.job === 'stretch' || p.job === 'juggle') this.makeRoom(p, real, dt); this.act(p, now, near, seat ? ball(p.pitch) : null); this.glance(p, real, near, p.pitch >= 0 ? ball(p.pitch) : null);
      o.position.set(p.x + p.aside.x, p.y, p.z + p.aside.z); if (seat && p.motion !== 'sit' && p.motion !== 'sitTalk' && p.motion !== 'texting') { o.position.x += Math.sin(p.yaw) * 0.3; o.position.z += Math.cos(p.yaw) * 0.3; }
      p.body.setLod(away < 7 * big ? 0 : away < 28 * big ? 1 : 2, false, away < 40); p.skipped += dt; if (away < 22 || p.skipped > 0.06) { p.body.update(p.skipped); p.beat += p.skipped; p.skipped = 0; }
      if (p.job === 'juggle') this.toss(p);
    }
    if (next && !this.busy) void this.make(next);
  }
  private async make(p: Person) {
    this.busy = true; const body = new Character(this.people, 'low'); body.object.visible = false; body.number = p.number ?? 0; try { await body.setLook(p.look); if (this.gone) { body.dispose(); return; } body.object.rotation.y = p.yaw; this.object.add(body.object); p.body = body; } catch (e) { body.dispose(); this.all.splice(this.all.indexOf(p), 1); console.error('Could not show somebody at the football ground', e); } finally { this.busy = false; }
  }
  /** Chooses what somebody does now. */
  private act(p: Person, now: number, near: number, ball: { x: number; z: number } | null) {
    let name: string; const own = this.all.indexOf(p), slow = Math.floor(now / 9 + own * 0.37) % 4;
    switch (p.job) {
      case 'desk': if (near < 2.6 && now > p.rests) { p.greets = now + 2; p.rests = now + 25; } name = now < p.greets ? 'wave' : near < 2.6 ? slow % 2 ? 'talk' : 'listen' : slow === 1 ? 'write' : 'idle'; break;
      case 'watch': name = now < this.excited[p.pitch] ? own % 3 ? 'celebrate' : 'clap' : ball ? 'sit' : slow === 2 ? 'sitTalk' : 'sit'; break;
      case 'rest': name = slow === 1 ? 'sitTalk' : 'sit'; break;
      default: name = p.job;
    }
    if (name !== p.motion) { p.body!.play(name, p.motion ? 0.25 : 0); p.motion = name; p.beat = 0; }
  }
  /** Looks at the ball, or at whoever comes close. */
  private glance(p: Person, real: readonly { x: number; z: number }[], near: number, ball: { x: number; z: number } | null) {
    if (p.job === 'juggle' || p.job === 'stretch') return; const to = near < 4 && !ball ? real.find(q => Math.hypot(q.x - p.x, q.z - p.z) <= near + 0.01) : ball; if (!to) { p.body!.look = null; return; }
    const turn = turnTo(p.yaw, Math.atan2(to.x - p.x, to.z - p.z)); p.body!.look = Math.abs(turn) < 1.5 ? { yaw: turn, pitch: ball && p.y ? 0.12 : 0 } : null;
  }
  /** Steps aside for those who walk through, and comes back. */
  private makeRoom(p: Person, real: readonly { x: number; z: number }[], dt: number) {
    let x = 0, z = 0; for (const q of real) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d < 0.75) { const k = (0.75 - d) / Math.max(d, 0.05); x += d < 0.05 ? 0.75 : dx * k; z += dz * k; } } const soft = 1 - Math.exp(-dt * 10); p.aside.x += (x - p.aside.x) * soft; p.aside.z += (z - p.aside.z) * soft;
  }
  /** The ball goes up from the foot and comes back to it. */
  private toss(p: Person) {
    const t = (p.beat / TOUCH + 1 - FOOT.when) % 1, c = Math.cos(p.yaw), s = Math.sin(p.yaw), o = p.body!.object.position; this.ball.visible = true; this.ball.position.set(o.x + c * FOOT.side + s * FOOT.ahead, Math.max(BALL, FOOT.high + UP * 4 * t * (1 - t)), o.z - s * FOOT.side + c * FOOT.ahead); this.ball.rotation.x = -p.beat * 3;
  }
  dispose() { this.gone = true; for (const p of this.all) p.body?.dispose(); this.ball.dispose(); this.object.removeFromParent(); }
}
