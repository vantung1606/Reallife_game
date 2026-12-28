import { PerspectiveCamera, Vector3 } from 'three';
import type { Rect, WorldMap } from '../world/types';
import { DEFAULT_CAMERA, type CameraSettings } from './camera-settings';
import { rayBox } from './collision';

/** follow: behind the player, from the face up to the whole city. eyes: through the player's eyes. cinema: a camera operator picks shots. sky: free flight over the city. build: round one house. */
export type CameraMode = 'follow' | 'eyes' | 'cinema' | 'sky' | 'build';
export interface Subject { x: number; y: number; z: number; height: number; yaw: number; pace: number; /** In a car: metres per second, and where the eyes are. */ car?: { speed: number; long: number; eye: { x: number; y: number; z: number } } }
/** Behind a car: distance from its rear, height angle. The last view is through the eyes. */
export const CAR_VIEWS = [{ name: 'Gần', back: 2.6, tilt: 0.17 }, { name: 'Xa', back: 4.8, tilt: 0.24 }, { name: 'Rộng', back: 9.5, tilt: 0.42 }, { name: 'Ghế lái', back: 0, tilt: 0 }] as const;
const NEAR = 0.7, FAR = 1900, SHOT = 9, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Camera angle from the player's face, height angle, distance, lens, share of body height in the middle, and how fast it travels round. */
const SHOTS = [[0.5, 0.06, 2.1, 34, 0.86, 0.05], [2.6, 0.12, 5.5, 40, 0.6, -0.04], [-1.4, -0.05, 3.4, 30, 0.7, 0.06], [3.0, 0.62, 16, 36, 0.5, 0.05], [-0.6, 0.02, 1.3, 26, 0.92, -0.03]] as const;

export class FollowCamera {
  readonly camera = new PerspectiveCamera(52, 1, 0.1, 6000);
  yaw = Math.PI; pitch: number; distance: number; mode: CameraMode = 'follow'; readonly focus = new Vector3();
  private shown: number; private reach: number; private readonly city: Vector3; private readonly over = new Vector3(); private untouched = 0; private step = 0; private shot = 0; private shotAge = 0; private shotYaw = 0; private readonly direction = new Vector3();
  constructor(private readonly map: WorldMap, public settings: CameraSettings = DEFAULT_CAMERA) { const l = map.limits; this.city = new Vector3((l.x0 + l.x1) / 2, 0, (l.z0 + l.z1) / 2); this.pitch = settings.tilt; this.distance = this.shown = this.reach = settings.distance; }

  /** The player is being led somewhere, so the view comes along behind. */ led = false;
  /** A direction the view turns to by itself until the player looks elsewhere. */ private toward: number | null = null;
  drift(yaw: number | null) { this.toward = yaw; }
  carView = 1; private drove = 0;
  /** In and out of a car, and from one of its views to the next. */
  ride(view: number, s: Subject) { this.carView = view; const v = CAR_VIEWS[view]; if (v.back) { this.mode = 'follow'; this.distance = v.back + (s.car?.long ?? 4.5) / 2; this.pitch = v.tilt; this.reach = Math.min(this.reach, this.distance); } else { this.mode = 'eyes'; this.yaw = s.yaw + Math.PI; this.pitch = 0.06; } this.drove = s.yaw; }
  alight(yaw: number) { if (this.mode === 'sky') return; this.mode = 'follow'; this.distance = this.settings.distance; this.pitch = this.settings.tilt; this.yaw = yaw + Math.PI; }
  /** Walls and ceiling that hold the camera while the player is indoors. */
  room: (Rect & { floor: number; height: number }) | null = null;
  /** An open front door between the street and a room: the view may look and go through it. */
  gate: { x: number; line: number; front: number; half: number; top: number; room: Rect & { floor: number; height: number } } | null = null;
  /** The view goes through the open door now, and seconds in which it may still glide back from there. */ private through = false; private slack = 0;
  /** How far the view reaches through the open door, or null when the door is not in its way. */
  private beyond(o: Vector3, d: Vector3, wanted: number, p: Subject): number | null {
    const g = this.gate; if (!g || Math.abs(d.z) < 1e-6) return null; const here = (o.z - g.line) * g.front, out = d.z * g.front > 0, inside = !!this.room;
    if (inside ? !out && here < -0.3 : out || here > 7) return !inside && here < 0 ? Math.min(wanted, 7) : null;
    // Both faces of the wall must be crossed within the opening.
    for (const plane of [g.line, g.line - 0.3 * g.front]) { const t = (plane - o.z) / d.z; if (t < 0) continue; if (t > wanted) continue; if (Math.abs(o.x + d.x * t - g.x) > g.half || o.y + d.y * t > g.top || o.y + d.y * t < g.room.floor + 0.1) return null; }
    if ((g.line - o.z) / d.z > wanted && !inside) return null;
    if (out) return Math.min(wanted, 7, d.y < 0 ? Math.max(0.5, (o.y - p.y - 0.05) / -d.y) : 7);
    const r = g.room, edge = (at: number, v: number, a: number, b: number) => Math.abs(v) < 1e-6 ? Infinity : ((v > 0 ? b - 0.18 : a + 0.18) - at) / v; return Math.max(0.35, Math.min(wanted, 7, edge(o.x, d.x, r.x0, r.x1), edge(o.y, d.y, r.floor, r.floor + r.height), d.z > 0 ? (r.z1 - 0.18 - o.z) / d.z : (r.z0 + 0.18 - o.z) / d.z));
  }
  /** Where the view is: before the front wall of the house with the open door, or in its rooms. */
  get indoors() { const g = this.gate, c = this.camera.position; return g ? (c.z - g.line) * g.front < -0.16 && c.x > g.room.x0 - 0.3 && c.x < g.room.x1 + 0.3 && c.z > g.room.z0 - 0.3 && c.z < g.room.z1 + 0.3 : !!this.room; }
  enter(room: FollowCamera['room'], yaw: number) { this.room = room; this.yaw = yaw + Math.PI; if (this.mode === 'sky') this.mode = 'follow'; if (room) this.distance = this.shown = Math.min(this.shown, this.settings.distance); this.pitch = 0.22; /* In a hall the wall with the door is right behind: look in from the side, where there is room for the camera. */ if (room && !this.gate && room.x1 - room.x0 > 9 && room.z1 - room.z0 > 9) { this.yaw -= 1.12; this.pitch = 0.34; } }
  get wide() { return (this.mode === 'follow' || this.mode === 'build' || this.mode === 'sky') && this.shown > 70; }
  get closeUp() { return this.mode === 'follow' && this.shown < 1.6; }
  /** The place on the ground the view is about. */
  get centre(): Vector3 | null { return this.mode === 'sky' || this.mode === 'build' ? this.over : null; }

  /** The part of the screen covered by panels, so that the subject stands in the middle of the rest. */
  inset = { right: 0, bottom: 0, top: 0 }; /** The same for a panel over the walking view; the picture glides there. */ readonly cover = { right: 0, bottom: 0 }; private readonly slid = { right: 0, bottom: 0, top: 0 }; private plot: Rect = { x0: 0, z0: 0, x1: 0, z1: 0 }; private range: readonly [number, number] = [3.5, 48];
  /** Moves the view of a survey to another place, gliding there. */
  goTo(x: number, z: number, distance: number, pitch = this.pitch) { this.over.x = clamp(x, this.plot.x0, this.plot.x1); this.over.z = clamp(z, this.plot.z0, this.plot.z1); this.distance = clamp(distance, ...this.range); this.pitch = pitch; }
  /** Goes round a house; plot is how far the view may wander. */
  survey(plot: Rect, at: { x: number; y: number; z: number }, yaw: number, pitch: number, distance: number, range: readonly [number, number] = [3.5, 48]) { this.mode = 'build'; this.plot = plot; this.range = range; this.over.set(at.x, at.y, at.z); this.focus.copy(this.over); this.yaw = yaw; this.pitch = pitch; this.distance = distance; this.shown = distance * 1.25; }
  get place() { return { x: this.over.x, y: this.over.y, z: this.over.z, yaw: this.yaw, pitch: this.pitch, distance: this.distance }; }
  /** Fixed views of the house: slanted, from above, from the side. */
  angle(pitch: number) { if (this.mode === 'build') this.pitch = pitch; }
  /** Moves the house with the finger. */
  slide(dx: number, dy: number) { const k = 2 * this.shown * Math.tan(this.camera.fov * Math.PI / 360) / innerHeight, c = Math.cos(this.yaw), s = Math.sin(this.yaw), up = dy / Math.max(0.35, Math.sin(this.pitch)); this.over.x = clamp(this.over.x - (dx * c + up * s) * k, this.plot.x0, this.plot.x1); this.over.z = clamp(this.over.z - (-dx * s + up * c) * k, this.plot.z0, this.plot.z1); }

  use(mode: CameraMode, subject: Subject) {
    if (mode === 'sky' && this.room) return;
    if (mode === 'sky') { this.over.set(subject.x, 1, subject.z); this.distance = clamp(this.distance * 6, 28, FAR); this.pitch = 0.5; } else if (this.mode === 'sky' || this.distance > 60) { this.distance = this.settings.distance; this.pitch = this.settings.tilt; }
    if (mode === 'eyes') { this.yaw = subject.yaw + Math.PI; this.pitch = 0.02; } if (mode === 'cinema') this.cut(subject.yaw, 0); if (this.mode === 'eyes' && mode === 'follow') this.distance = this.settings.distance; this.mode = mode;
  }
  turn(dx: number, dy: number) { this.toward = null; const s = this.settings.sensitivity * (this.mode === 'eyes' ? 0.75 : 1); this.untouched = 0; this.yaw -= dx * 0.0045 * s; const eyes = this.mode === 'eyes'; this.pitch = clamp(this.pitch + dy * 0.0035 * s * (this.settings.invertY ? -1 : 1), eyes ? -1.2 : this.mode === 'sky' ? 0.12 : this.mode === 'build' ? 0.06 : -0.35, eyes ? 1.2 : 1.5); }
  zoom(steps: number) {
    if (this.mode === 'build') { this.distance = clamp(this.distance * Math.exp(steps * 0.14 * this.settings.zoomSpeed), ...this.range); return; }
    if (this.mode === 'eyes') { if (steps > 0) { this.mode = 'follow'; this.distance = 1.8; this.shown = this.reach = NEAR; this.pitch = 0.15; } return; } if (this.mode === 'cinema') return;
    // Going closer than the back of the head means looking through the eyes.
    if (this.mode === 'follow' && steps < 0 && this.distance <= NEAR) { this.mode = 'eyes'; return; } this.distance = clamp(this.distance * Math.exp(steps * 0.18 * this.settings.zoomSpeed), this.mode === 'sky' ? 6 : NEAR, FAR);
  }
  /** Moves the free camera over the city; faster from higher up. */
  pan(dt: number, x: number, z: number, pace: number) { if (this.mode === 'build') { const v = pace ? this.shown * 0.55 * dt : 0; this.over.x = clamp(this.over.x + x * v, this.plot.x0, this.plot.x1); this.over.z = clamp(this.over.z + z * v, this.plot.z0, this.plot.z1); return; } const speed = Math.max(8, this.shown) * (0.35 + pace * 0.22), l = this.map.limits; this.over.x = clamp(this.over.x + x * speed * dt, l.x0, l.x1); this.over.z = clamp(this.over.z + z * speed * dt, l.z0, l.z1); }
  private cut(yaw: number, shot: number) { this.shot = shot % SHOTS.length; this.shotAge = 0; this.shotYaw = yaw + SHOTS[this.shot][0]; }

  update(dt: number, s: Subject) {
    // In a car the view turns with it, so looking to the side stays looking to the side.
    if (s.car) { if (this.mode === 'eyes') { this.yaw += wrap(s.yaw - this.drove); if (this.untouched > 1.5 && s.car.speed > 2) this.yaw += wrap(s.yaw + Math.PI - this.yaw) * (1 - Math.exp(-dt * 3)); } else if (this.mode === 'follow' && this.untouched > 1.4 && s.car.speed > 0.8) this.yaw += wrap(s.yaw + Math.PI - this.yaw) * (1 - Math.exp(-dt * 2.6)); this.drove = s.yaw; }
    this.untouched += dt; this.step += dt * [0, 7, 11, 15][s.pace]; let fov = this.settings.fov + (s.car && this.mode === 'follow' ? Math.min(9, Math.max(0, s.car.speed - 5) * 0.8) : 0);
    if (this.mode === 'eyes') { fov = Math.min(95, fov + 16); this.lookThroughEyes(s); }
    else if (this.mode === 'cinema') { fov = SHOTS[this.shot][3]; this.film(dt, s); }
    else if (this.mode === 'sky' || this.mode === 'build') this.fly(dt);
    else this.follow(dt, s);
    if (this.jolt > 0.004) { this.tremble += dt; const k = this.jolt * 0.16, t = this.tremble * 47; this.camera.position.x += Math.sin(t) * k; this.camera.position.y += Math.sin(t * 1.37 + 1) * k * 0.7; this.camera.position.z += Math.cos(t * 1.13) * k; this.camera.rotateZ(Math.sin(t * 0.8) * k * 0.12); this.jolt *= Math.exp(-dt * 6.5); this.stayInside(); }
    const near = this.mode === 'eyes' ? 0.05 : this.mode === 'sky' || this.shown > 60 ? this.shown * 0.03 : 0.08; if (Math.abs(this.camera.near - near) > near * 0.05 || Math.abs(this.camera.fov - fov) > 0.01) { this.camera.near = near; this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const slid = this.slid, ease = 1 - Math.exp(-dt * 10); for (const k of ['right', 'bottom'] as const) { slid[k] += (this.cover[k] - slid[k]) * ease; if (Math.abs(slid[k] - this.cover[k]) < 0.5) slid[k] = this.cover[k]; }
    const { right, bottom: low, top } = this.mode === 'build' ? this.inset : slid, bottom = low - top, v = this.camera.view; if (right || bottom) { if (!v?.enabled || v.offsetX !== right / 2 || v.offsetY !== bottom / 2 || v.fullWidth !== innerWidth || v.fullHeight !== innerHeight) this.camera.setViewOffset(innerWidth, innerHeight, right / 2, bottom / 2, innerWidth, innerHeight); } else if (v?.enabled) this.camera.clearViewOffset();
  }
  /** A blow is felt: a short tremble that dies away, as strong as the player likes the view to shake. */
  shake(hard: number) { this.jolt = Math.max(this.jolt, Math.min(1, hard / 12) * Math.min(1, this.settings.shake + 0.25)); } private jolt = 0; private tremble = 0;
  private aim(yaw: number, pitch: number) { return this.direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); }
  private sway(pace: number) { return pace > 1 ? this.settings.shake * (pace - 1) : 0; }

  private lookThroughEyes(s: Subject) {
    const f = s.yaw, bob = this.settings.shake * [0, 0.012, 0.022, 0.032][s.pace]; this.shown = this.reach = NEAR; if (s.car) { this.camera.position.set(s.car.eye.x, s.car.eye.y, s.car.eye.z); this.focus.copy(this.camera.position).sub(this.aim(this.yaw, this.pitch)); this.camera.lookAt(this.focus); return; }
    this.camera.position.set(s.x + Math.sin(f) * 0.13 + Math.cos(this.yaw) * Math.cos(this.step / 2) * bob * 0.5, s.y + s.height * 0.935 + Math.abs(Math.sin(this.step / 2)) * bob, s.z + Math.cos(f) * 0.13 - Math.sin(this.yaw) * Math.cos(this.step / 2) * bob * 0.5);
    this.focus.copy(this.camera.position).sub(this.aim(this.yaw, this.pitch)); this.camera.lookAt(this.focus);
  }
  private film(dt: number, s: Subject) {
    if ((this.shotAge += dt) > SHOT) { let next = this.shot + 1; if (this.room && SHOTS[next % SHOTS.length][2] > 6) next++; this.cut(s.yaw, next); }
    const [, pitch, near, , at, drift] = SHOTS[this.shot], distance = s.car ? near * 1.4 + s.car.long * 0.9 : near, goal = new Vector3(s.x, s.y + s.height * at, s.z); if (this.shotAge === 0) this.focus.copy(goal); else this.focus.lerp(goal, 1 - Math.exp(-dt * 5));
    const d = this.aim(this.shotYaw + this.shotAge * drift, pitch), push = distance * (1 - this.shotAge * 0.008); this.shown = push; this.camera.position.copy(this.focus).addScaledVector(d, this.free(this.focus, d, push, s)); this.stayInside(); this.camera.lookAt(this.focus);
  }
  private fly(dt: number) { this.shown += (this.distance - this.shown) * (1 - Math.exp(-dt * 6)); this.focus.lerp(this.over, 1 - Math.exp(-dt * 10)); this.camera.position.copy(this.focus).addScaledVector(this.aim(this.yaw, Math.max(this.mode === 'build' ? 0.06 : 0.12, this.pitch)), this.shown); this.camera.lookAt(this.focus); }

  private follow(dt: number, p: Subject) {
    if (p.car) this.distance = Math.max(this.distance, p.car.long / 2 + 1.6); if (!p.car && (this.settings.auto || this.led) && p.pace && this.untouched > 1.2 && this.shown < 30) { const behind = wrap(p.yaw + Math.PI - this.yaw); if (Math.abs(behind) < 2.2) this.yaw += behind * (1 - Math.exp(-dt * 0.9)); }
    if (this.toward !== null) { const off = wrap(this.toward - this.yaw); this.yaw += off * (1 - Math.exp(-dt * 4)); if (Math.abs(off) < 0.01) this.toward = null; }
    this.shown += (this.distance - this.shown) * (1 - Math.exp(-dt * 9));
    const s = this.shown, lift = clamp(Math.log(s / 12) / Math.log(20), 0, 1); this.steep += ((this.room && Math.abs(p.y - this.room.floor) > 0.3 ? 1 : 0) - this.steep) * (1 - Math.exp(-dt * 5)); const pitch = Math.max(-0.35, this.pitch * (1 - lift) + (0.95 + this.pitch * 0.25) * lift, this.steep * 0.98 - 0.35);
    // Close to the face the camera looks at the eyes; further away at the chest.
    this.focus.set(p.x, p.y + (p.car ? 1.25 + s * 0.045 : p.height * (0.93 - 0.13 * clamp((s - 1) / 3, 0, 1))), p.z);
    // From high up the view slides from the player to the middle of the city.
    this.focus.lerp(this.city, clamp((s - 350) / 900, 0, 1));
    const d = this.aim(this.yaw, pitch), open = this.free(this.focus, d, s, p);
    // A wall pulls the camera in at once; when it is gone the camera drifts back instead of jumping.
    this.slack = Math.max(0, this.slack - dt); this.reach = open < this.reach && this.slack > 0 && s < 60 ? open + (this.reach - open) * Math.exp(-dt * 12) : open < this.reach || s > 60 ? open : Math.min(open, this.reach + (open - this.reach) * (1 - Math.exp(-dt * 6)) + 0.002); const reach = this.reach;
    // With a wall right behind the player the view moves over the shoulder, so the player does not fill the screen.
    if (this.room && s > 1.6 && !this.through && !this.slack) { const r = this.room, tight = Math.max(0, 1 - reach / 2.6), side = tight * 0.95 * Math.min(1, this.camera.aspect / 1.6), keep = (v: number, a: number, b: number) => clamp(v, a + 0.25, b - 0.25); this.focus.set(keep(this.focus.x + Math.cos(this.yaw) * side, r.x0, r.x1), Math.min(this.ceiling - 0.3, this.focus.y + tight * 0.3), keep(this.focus.z - Math.sin(this.yaw) * side, r.z0, r.z1)); }
    this.camera.position.copy(this.focus).addScaledVector(d, reach); const sway = s < 12 ? this.sway(p.pace) : 0; this.camera.position.y += Math.sin(this.step) * 0.008 * sway; this.stayInside(); this.camera.lookAt(this.focus);
  }
  /** 0…1: how much the player is on a flight of stairs. There the view rises and looks down over the shoulder, and the opening in the ceiling lets it through. */ private steep = 0;
  private get ceiling() { const r = this.room!; return r.floor + r.height + this.steep * 2.6; }
  /** The last word on walls: shoulder shifts and shaking may not carry the camera through them. */
  private stayInside() { const r = this.room, p = this.camera.position; if (r && !this.through && !this.slack) p.set(clamp(p.x, r.x0 + 0.12, r.x1 - 0.12), clamp(p.y, r.floor + 0.12, this.ceiling - 0.12), clamp(p.z, r.z0 + 0.12, r.z1 - 0.12)); }
  /** How far the camera can go in this direction before a wall, ceiling or the ground. */
  private free(o: Vector3, d: Vector3, wanted: number, p: Subject): number {
    const past = this.beyond(o, d, wanted, p); if (past === null && this.through) this.slack = 0.45; this.through = past !== null; if (past !== null) return past;
    const r = this.room; if (r) { const edge = (at: number, v: number, a: number, b: number) => (Math.abs(v) < 1e-6 ? Infinity : ((v > 0 ? b - 0.18 : a + 0.18) - at) / v); return Math.max(0.35, Math.min(wanted, 7, edge(o.x, d.x, r.x0, r.x1), edge(o.y, d.y, Math.min(r.floor, o.y - 0.4), this.ceiling), edge(o.z, d.z, r.z0, r.z1))); }
    if (wanted >= 60) return wanted; let reach = wanted;
    if (this.settings.collision) for (const l of this.map.lots) { const b = l.building; if (!b || Math.abs((b.footprint.x0 + b.footprint.x1) / 2 - p.x) > 95 || Math.abs((b.footprint.z0 + b.footprint.z1) / 2 - p.z) > 95) continue; reach = Math.min(reach, Math.max(0.5, rayBox(o, d, b.footprint, 0, 4.5 + b.floors * 3.5) - 0.3)); }
    return d.y < 0 ? Math.min(reach, Math.max(0.5, (o.y - p.y - 0.15) / -d.y)) : reach;
  }
}
