import { AdditiveBlending, CanvasTexture, CircleGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { nightLight } from './night';
import { BUS_PAINT, PAINTS, vehicleModel, VEHICLES, wheelGeometry, type VehicleModel } from './vehicles';

const DELAY = 0.18, NEAR = 55, MOST = 60, GREEN = 15, AMBER = 3, CYCLE = 40, RATE = 0.5;
export type VehicleState = [id: number, x: number, z: number, yaw: number];
interface Sample { at: number; x: number; z: number; yaw: number }
interface Vehicle { kind: number; color: Color; samples: Sample[]; x: number; z: number; yaw: number; rolled: number; speed: number; seen: number }

/** 0 green, 1 amber, 2 red. The same rule as Signals.At on the server. */
export function signalAt(minute: number, x: number, z: number, eastWest: boolean): 0 | 1 | 2 {
  const offset = (Math.floor((x + 20) / 600) * 13 + Math.floor(z / 230) * 7) % CYCLE, t = (minute / RATE + offset + (eastWest ? 0 : CYCLE / 2)) % CYCLE;
  return t < GREEN ? 0 : t < GREEN + AMBER ? 1 : 2;
}
/** Moves someone on foot out of a vehicle's body. The same rule as Traffic.PushOut on the server. */
export function pushOut(x: number, z: number, vehicles: Iterable<{ kind: number; x: number; z: number; yaw: number }>, radius = 0.35): [number, number] {
  for (const v of vehicles) {
    const dx = x - v.x, dz = z - v.z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), size = VEHICLES[v.kind]; let along = dx * sin + dz * cos, side = dz * sin - dx * cos; const l = size.length / 2 + radius - Math.abs(along), w = size.width / 2 + radius - Math.abs(side);
    if (l <= 0 || w <= 0) continue;
    if (w <= l) side += side < 0 ? -w : w; else along += along < 0 ? -l : l;
    x = v.x + along * sin - side * cos; z = v.z + along * cos + side * sin;
  }
  return [x, z];
}

/** Draws the vehicles the server sends. Every kind is one instanced mesh for paint and one for the rest; all wheels share a mesh. */
export class TrafficView {
  readonly object = new Group(); private fleet: Vehicle[] = []; private readonly live = new Set<Vehicle>();
  private readonly models: VehicleModel[]; private readonly meshes: Record<'paint' | 'trim' | 'far', InstancedMesh>[]; private readonly wheels: InstancedMesh; private readonly beams: InstancedMesh<PlaneGeometry, MeshBasicMaterial>; private readonly contact: InstancedMesh;
  constructor(surface: Material) {
    const add = <T extends InstancedMesh>(m: T, shadow: boolean) => { m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.setUsage(DynamicDrawUsage); this.object.add(m); return m; };
    this.models = VEHICLES.map((_, k) => vehicleModel(k)); this.meshes = this.models.map(m => { const make = (g: VehicleModel['paint'], shadow: boolean, tint: boolean) => { const i = add(new InstancedMesh(g, surface, MOST), shadow); if (tint) i.setColorAt(0, new Color()); return i; }; return { paint: make(m.paint, true, true), trim: make(m.trim, true, false), far: make(m.far, false, true) }; });
    this.wheels = add(new InstancedMesh(wheelGeometry(), surface, MOST * 4), false);
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; for (const x of [23, 41]) { const f = g.createRadialGradient(0, 0, 0, 0, -26, 62); f.addColorStop(0, 'rgba(255,238,205,.8)'); f.addColorStop(0.45, 'rgba(255,232,195,.32)'); f.addColorStop(1, 'rgba(255,225,180,0)'); g.setTransform(0.34, 0, 0, 1.25, x, 114); g.fillStyle = f; g.beginPath(); g.arc(0, -26, 62, 0, 7); g.fill(); }
    const plane = new PlaneGeometry(6, 13); plane.rotateX(-Math.PI / 2); plane.rotateY(Math.PI); plane.translate(0, 0.04, 6.3); this.beams = add(new InstancedMesh(plane, new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: true }), MOST), false); this.beams.receiveShadow = false;
    // The soft dark patch under a vehicle, where no sky light reaches.
    const k = document.createElement('canvas'); k.width = 64; k.height = 128; const h = k.getContext('2d')!; h.filter = 'blur(7px)'; h.fillStyle = 'rgba(0,0,0,.8)'; h.fillRect(12, 14, 40, 100); const patch = new PlaneGeometry(1.45, 1.2); patch.rotateX(-Math.PI / 2); patch.translate(0, 0.03, 0); this.contact = add(new InstancedMesh(patch, new MeshBasicMaterial({ map: new CanvasTexture(k), transparent: true, depthWrite: false }), MOST), false); this.contact.receiveShadow = false;
  }
  /** Kind and colour of every vehicle in the city, by number. */
  announce(list: [number, number][]) { this.live.clear(); this.fleet = list.map(([kind, color]) => ({ kind, color: new Color(kind === 3 ? BUS_PAINT : PAINTS[color]), samples: [], x: 0, z: 0, yaw: 0, rolled: 0, speed: 0, seen: 0 })); }
  receive(states: VehicleState[], now: number) { for (const [id, x, z, yaw] of states) { const v = this.fleet[id]; if (!v) continue; if (now - v.seen > 1) v.samples = []; v.seen = now; v.samples.push({ at: now, x, z, yaw }); if (v.samples.length > 8) v.samples.shift(); this.live.add(v); } }
  /** Where the server last had them, for collision. */
  *solid() { for (const v of this.live) { const s = v.samples.at(-1); if (s) yield { kind: v.kind, x: s.x, z: s.z, yaw: s.yaw }; } }
  get count() { return this.live.size; }
  /** The nearest engine and how fast it runs, for sound. */
  nearest(x: number, z: number) { let best: Vehicle | null = null, near = Infinity; for (const v of this.live) { const d = Math.hypot(v.x - x, v.z - z); if (d < near) { near = d; best = v; } } return best && { distance: near, speed: best.speed, dx: best.x - x, dz: best.z - z, heavy: best.kind > 1 }; }

  update(now: number, dt: number, eye: Vector3) {
    const at = now - DELAY, m = new Matrix4(), w = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), p = new Vector3(), roll = new Quaternion(), axle = new Vector3(1, 0, 0), size = new Vector3(), spot = new Vector3(), counts = VEHICLES.map(() => [0, 0]), night = nightLight.night.value; let wheel = 0, beam = 0, patch = 0;
    for (const v of this.live) {
      if (now - v.seen > 1) { this.live.delete(v); continue; }
      const s = v.samples; let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const a = s[i], b = s[i + 1] ?? a, t = a === b ? 0 : Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t;
      const moved = v.x || v.z ? (x - v.x) * Math.sin(yaw) + (z - v.z) * Math.cos(yaw) : 0; v.speed += (Math.min(20, Math.abs(moved) / dt) - v.speed) * Math.min(1, dt * 6); v.rolled += Math.abs(moved) < 5 ? moved : 0; v.x = x; v.z = z; v.yaw = yaw;
      const near = Math.hypot(x - eye.x, z - eye.z, eye.y) < NEAR, c = counts[v.kind], set = this.meshes[v.kind]; if (c[0] + c[1] >= MOST) continue; m.compose(p.set(x, 0, z), q.setFromAxisAngle(up, yaw), one);
      const long = VEHICLES[v.kind]; w.compose(p, q, size.set(long.width, 1, long.length)); this.contact.setMatrixAt(patch++, w);
      if (near) { const n = c[0]++; set.paint.setMatrixAt(n, m); set.paint.setColorAt(n, v.color); set.trim.setMatrixAt(n, m); for (const o of this.models[v.kind].wheels) { w.compose(spot.set(o.x, o.radius, o.z), roll.setFromAxisAngle(axle, v.rolled / o.radius), size.set(o.radius, o.radius, o.radius)); if (wheel < MOST * 4) this.wheels.setMatrixAt(wheel++, w.premultiply(m)); } }
      else { const n = c[1]++; set.far.setMatrixAt(n, m); set.far.setColorAt(n, v.color); }
      if (night > 0.05 && beam < MOST) { spot.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(VEHICLES[v.kind].length / 2 - 0.4); m.setPosition(x + spot.x, 0, z + spot.z); this.beams.setMatrixAt(beam++, m); }
    }
    const show = (mesh: InstancedMesh, n: number) => { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
    this.meshes.forEach((set, k) => { show(set.paint, counts[k][0]); show(set.trim, counts[k][0]); show(set.far, counts[k][1]); }); show(this.wheels, wheel); show(this.beams, beam); show(this.contact, patch); this.beams.material.opacity = night * 0.55;
  }
}

/** The lit lens of every traffic light. The posts and dark lenses are street furniture. */
export class SignalLights {
  readonly object: InstancedMesh; private shown = '';
  private static readonly COLORS = [new Color(0.15, 2.2, 0.6), new Color(2.4, 1.4, 0.1), new Color(2.6, 0.16, 0.1)];
  constructor(private readonly posts: readonly { x: number; z: number; turn: number; node: { x: number; z: number }; eastWest: boolean }[]) { this.object = new InstancedMesh(new CircleGeometry(0.105, 16), new MeshBasicMaterial(), posts.length * 4); this.object.frustumCulled = false; }
  update(minute: number, x: number, z: number, height: number) {
    const near = this.posts.filter(p => Math.hypot(p.x - x, p.z - z) < 175), key = `${Math.round(x / 10)},${Math.round(z / 10)}:` + near.map(p => signalAt(minute, p.node.x, p.node.z, p.eastWest)).join(''); if (key === this.shown) return; this.shown = key;
    const m = new Matrix4(), post = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1); let n = 0;
    for (const p of near) { const light = signalAt(minute, p.node.x, p.node.z, p.eastWest); post.compose(new Vector3(p.x, height, p.z), new Quaternion().setFromAxisAngle(up, p.turn), one); for (const [y, d] of [[4.6, 4.3], [2.6, 0.22]]) for (const s of [-1, 1]) { m.compose(new Vector3(s * 0.126, y + 0.79 - (2 - light) * 0.3, d), q.setFromAxisAngle(up, s * Math.PI / 2), one); this.object.setMatrixAt(n, m.premultiply(post)); this.object.setColorAt(n++, SignalLights.COLORS[light]); } }
    this.object.count = n; this.object.instanceMatrix.needsUpdate = true; if (this.object.instanceColor) this.object.instanceColor.needsUpdate = true;
  }
}
