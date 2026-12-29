import { AdditiveBlending, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { dentState, glassMaterial, lampState, paintMaterial, trimMaterial, withDents, withLamps } from './cars/material';
import type { Cab, Drivers, Rider } from './cars/drivers';
import type { OwnedState } from '../net/socket';
import { CAR_MODELS } from '../game/driving';
import type { Piece, VehicleParts } from './cars/models';
import { nightLight } from './night';
import { TAXI_LIFT, TAXI_PAINT, TAXI_PLACES } from './taxis';
import type { TaxiStand } from './types';
import { BUS_PAINT, farVehicle, PAINTS, VEHICLES } from './vehicles';

const DELAY = 0.18, /** Metres: up to here a vehicle has every detail, and up to here its own wheels, glass and lamps. */ CLOSE = 15, STREET = 65, /** Drivers are visible up to here. */ CABIN = 24, MOST = 60, SIGHT = 170, GREEN = 15, AMBER = 3, CYCLE = 40, RATE = 0.5;
export type VehicleState = [id: number, x: number, z: number, yaw: number, lamps: number];
interface Sample { at: number; x: number; z: number; yaw: number }
interface Vehicle { id: number; kind: number; model: number; color: Color; samples: Sample[]; x: number; z: number; yaw: number; rolled: number; speed: number; seen: number; /** From the server: 1 left, 2 right, 4 brake. */ lamps: number; brake: number; dive: number; lean: number; steer: number; /** Front, back, sides, engine, lamps and glass in percent; nothing while whole. */ dents?: readonly number[]; /** A police car, and whether its siren is on. */ police?: boolean; siren?: boolean; /** Only players' cars: who sits in it, by actor number, and 1 locked, 2 one's own. */ owned?: { driver: number; passenger: number; flags: number }; /** Waits at a stand, so high above the street. */ lift?: number }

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

interface Batch { meshes: Record<Piece, InstancedMesh>; lamps: InstancedBufferAttribute; dents: InstancedBufferAttribute; panes: InstancedBufferAttribute; wheelLamps: InstancedBufferAttribute; count: number }
interface Model { parts: VehicleParts; levels: Batch[] }
const PLATES = 64;

/** Draws the vehicles the server sends: near ones with cabin and lamps, those down the street lighter, distant ones as one mesh per kind. */
export class TrafficView {
  readonly object = new Group(); private fleet: Vehicle[] = []; private readonly live = new Set<Vehicle>();
  private readonly models: Model[]; private readonly far: InstancedMesh[]; private readonly beams: InstancedMesh<PlaneGeometry, MeshBasicMaterial>; private readonly contact: InstancedMesh; private readonly plates: InstancedMesh; private readonly plateNumber = new InstancedBufferAttribute(new Float32Array(MOST * 2), 1);
  drivers: Drivers | null = null;
  /** The car the player steers, drawn where the prediction has it. */
  own: { id: number; x: number; z: number; yaw: number; steer: number } | null = null;
  /** People on seats of players' cars, by actor number. */
  readonly riders = new Map<number, Rider>(); private readonly garage = new Map<number, Vehicle>();
  constructor(surface: Material, vehicles: VehicleParts[]) {
    const add = <T extends InstancedMesh>(m: T, shadow: boolean) => { m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.setUsage(DynamicDrawUsage); this.object.add(m); return m; };
    const materials = { paint: paintMaterial(), trim: trimMaterial(), glass: glassMaterial() };
    this.models = vehicles.map(parts => ({ parts, levels: parts.levels.map(l => {
      const lamps = lampState(MOST), wheelLamps = lampState(MOST * 4), dents = dentState(MOST), panes = dentState(MOST), boxy = parts.name === 'van' || parts.name === 'bus', paint = add(withLamps(new InstancedMesh(l.paint, materials.paint, MOST), lamps), true), trim = add(withLamps(new InstancedMesh(l.trim, materials.trim, MOST), lamps), boxy), glass = add(withLamps(new InstancedMesh(l.glass, materials.glass, MOST), lamps), false), wheel = add(withLamps(new InstancedMesh(l.wheel, materials.trim, MOST * 4), wheelLamps), false);
      paint.setColorAt(0, new Color()); glass.renderOrder = 2; glass.receiveShadow = false; withDents(paint, dents); withDents(trim, dents); withDents(glass, panes); withDents(wheel, dentState(MOST * 4)); return { meshes: { paint, trim, glass, wheel }, lamps, dents, panes, wheelLamps, count: 0 };
    }) }));
    this.far = VEHICLES.map((_, k) => { const m = add(new InstancedMesh(farVehicle(k), surface, MOST), false); m.setColorAt(0, new Color()); return m; });
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; for (const x of [23, 41]) { const f = g.createRadialGradient(0, 0, 0, 0, -26, 62); f.addColorStop(0, 'rgba(255,238,205,.8)'); f.addColorStop(0.45, 'rgba(255,232,195,.32)'); f.addColorStop(1, 'rgba(255,225,180,0)'); g.setTransform(0.34, 0, 0, 1.25, x, 114); g.fillStyle = f; g.beginPath(); g.arc(0, -26, 62, 0, 7); g.fill(); }
    const plane = new PlaneGeometry(6, 13); plane.rotateX(-Math.PI / 2); plane.rotateY(Math.PI); plane.translate(0, 0.04, 6.3); this.beams = add(new InstancedMesh(plane, new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: true }), MOST), false); this.beams.receiveShadow = false;
    // The soft dark patch under a vehicle, where no sky light reaches.
    const k = document.createElement('canvas'); k.width = 64; k.height = 128; const h = k.getContext('2d')!; h.filter = 'blur(7px)'; h.fillStyle = 'rgba(0,0,0,.8)'; h.fillRect(12, 14, 40, 100); const patch = new PlaneGeometry(1.45, 1.2); patch.rotateX(-Math.PI / 2); patch.translate(0, 0.03, 0); this.contact = add(new InstancedMesh(patch, new MeshBasicMaterial({ map: new CanvasTexture(k), transparent: true, depthWrite: false }), MOST), false); this.contact.receiveShadow = false;
    this.plates = add(plateMesh(this.plateNumber), false); const roof = this.models.find(m => m.parts.name === 'sedan')!.parts.levels[0].paint; roof.computeBoundingBox(); this.bars = new LightBars(roof.boundingBox!.max.y); this.object.add(this.bars.object);
  }
  private readonly bars: LightBars;
  /** What an accident has left of a city vehicle or of a player's car. */
  dent(id: number, d: readonly number[]) { const v = this.fleet[id] ?? this.garage.get(id); if (v) v.dents = d.some(p => p > 0) ? d : undefined; }
  /** Police cars in sight, for their sirens, and the damaged ones, for the smoke. */
  get patrols() { return [...this.live].filter(v => v.police).map(v => ({ id: v.id, x: v.x, z: v.z, speed: v.speed, siren: !!v.siren })); }
  *wrecks() { for (const v of this.live) if (v.dents) yield { id: v.id, x: v.x, z: v.z, yaw: v.yaw, half: VEHICLES[v.kind].length / 2, engine: v.dents[3], repair: !!((v.owned?.flags ?? 0) & 4) }; }
  /** Taxis that wait at their stands, with the driver inside. They never move, so the server does not send them. */
  private waiting: Vehicle[] = [];
  /** Height of the ground under a car that has left the streets. */ ground: (x: number, z: number) => number = () => 0;
  park(stands: readonly TaxiStand[], cars: readonly [x: number, z: number, yaw: number, kind: number, paint: number][] = [], floor = 0) { const kinds = ['hatch', 'sedan', 'suv', 'van', 'bus'].map(n => this.models.findIndex(m => m.parts.name === n)), model = this.models.findIndex(m => m.parts.name === 'sedan'); this.waiting = stands.flatMap((s, i) => TAXI_PLACES.map((d, k) => ({ id: 5000 + i * 2 + k, kind: 0, model, color: new Color(TAXI_PAINT), samples: [], x: s.x, z: s.z + d, yaw: 0, rolled: 0, speed: 0, seen: 0, lamps: 0, brake: 0, dive: 0, lean: 0, steer: 0, lift: TAXI_LIFT }))); for (const [i, [x, z, yaw, kind, paint]] of cars.entries()) this.waiting.push({ id: 5800 + i, kind: Math.max(0, kind - 1), model: kinds[kind] < 0 ? model : kinds[kind], color: new Color(paint), samples: [], x, z, yaw, rolled: 0, speed: 0, seen: 0, lamps: 0, brake: 0, dive: 0, lean: 0, steer: 0, lift: floor }); }
  /** Kind and colour of every vehicle in the city, by number. */
  announce(list: [number, number][]) {
    const named = (n: string) => this.models.findIndex(m => m.parts.name === n), sedan = named('sedan'), hatch = named('hatch');
    // Sedan and hatchback have the same size, so the server treats them as one kind.
    this.live.clear(); this.garage.clear(); this.riders.clear(); this.own = null; this.fleet = list.map(([kind, color], id) => ({ id, kind, model: kind === 0 ? id % 3 === 0 ? hatch : sedan : named(VEHICLES[kind].name), police: color >= PAINTS.length, color: new Color(kind === 3 ? BUS_PAINT : PAINTS[color] ?? 0xffffff), samples: [], x: 0, z: 0, yaw: 0, rolled: 0, speed: 0, seen: 0, lamps: 0, brake: 0, dive: 0, lean: 0, steer: 0 }));
  }
  receive(states: VehicleState[], now: number) { for (const [id, x, z, yaw, lamps] of states) { const v = this.fleet[id]; if (v) { v.siren = !!(lamps & 8); this.sample(v, x, z, yaw, lamps, now); } } }
  private sample(v: Vehicle, x: number, z: number, yaw: number, lamps: number, now: number) { if (now - v.seen > 1) v.samples = []; v.seen = now; v.lamps = lamps; v.samples.push({ at: now, x, z, yaw }); if (v.samples.length > 8) v.samples.shift(); this.live.add(v); }
  receiveOwned(states: OwnedState[], now: number) {
    for (const [id, model, color, x, z, yaw, lamps, driver, passenger, flags, dents] of states) {
      let v = this.garage.get(id); if (!v) { const known = CAR_MODELS[model] ?? CAR_MODELS[1], shape = this.models.findIndex(m => m.parts.name === known.code); /* a car newer than this page is drawn as a saloon */ v = { id, kind: known.kind, model: shape < 0 ? this.models.findIndex(m => m.parts.name === 'sedan') : shape, color: new Color(PAINTS[color]), samples: [], x: 0, z: 0, yaw: 0, rolled: 0, speed: 0, seen: 0, lamps: 0, brake: 0, dive: 0, lean: 0, steer: 0 }; this.garage.set(id, v); } else if (PAINTS[color] !== undefined && v.color.getHex() !== PAINTS[color]) v.color.set(PAINTS[color]);
      v.owned = { driver, passenger, flags }; if (dents) { const d = [0, 0, 0, 0, 0, 0]; let n = dents; for (let i = 5; i >= 0; i--) { d[i] = n % 101; n = Math.floor(n / 101); } v.dents = d; } else v.dents = undefined; const last = v.samples.at(-1); if (last && Math.hypot(last.x - x, last.z - z) > 8) { v.samples = []; v.x = v.z = 0; } this.sample(v, x, z, yaw, lamps, now);
    }
  }
  /** The player's car within reach of someone standing at x, z: their own first. */
  carAt(x: number, z: number, reach: number) { let best: Vehicle | null = null; for (const v of this.live) if (v.owned) { const s = v.samples.at(-1)!, k = VEHICLES[v.kind], sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), dx = x - s.x, dz = z - s.z; if (Math.abs(dx * sin + dz * cos) < k.length / 2 + reach && Math.abs(dz * sin - dx * cos) < k.width / 2 + reach && (!best || v.owned.flags & 2)) best = v; } return best && { id: best.id, mine: !!(best.owned!.flags & 2), locked: !!(best.owned!.flags & 1), full: !!best.owned!.passenger, x: best.x, z: best.z }; }
  /** What the player's own car looks like from here, if it is near. */
  mine() { for (const v of this.live) if (v.owned && v.owned.flags & 2) return { id: v.id, x: v.x, z: v.z, locked: !!(v.owned.flags & 1) }; return null; }
  /** Every car of a player that is in sight. */
  owned() { return [...this.live].filter(v => v.owned).map(v => ({ id: v.id, x: v.x, z: v.z, kind: v.kind, mine: !!(v.owned!.flags & 2), locked: !!(v.owned!.flags & 1) })); }
  shown(id: number) { const v = this.garage.get(id); return v && { x: v.x, z: v.z, yaw: v.yaw, speed: v.speed, kind: v.kind }; }
  /** Where the server last had them, for collision. */
  *solid(self = -1) { for (const v of this.live) { if (v.id === self) continue; const s = v.samples.at(-1); if (s) yield { kind: v.kind, x: s.x, z: s.z, yaw: s.yaw }; } }
  get count() { return this.live.size; }
  /** The nearest engine and how fast it runs, for sound. */
  nearest(x: number, z: number) { let best: Vehicle | null = null, near = Infinity; for (const v of this.live) { const d = Math.hypot(v.x - x, v.z - z); if (d < near) { near = d; best = v; } } return best && { distance: near, speed: best.speed, dx: best.x - x, dz: best.z - z, heavy: best.kind > 1 }; }

  /** Moves a vehicle to its place at the given time; the body dives when braking and leans in bends. */
  private drive(v: Vehicle, at: number, dt: number) {
    const s = v.samples; let i = s.length - 1; while (i > 0 && s[i].at > at) i--; const a = s[i], b = s[i + 1] ?? a, t = a === b ? 0 : Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))); let x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t; if (this.own?.id === v.id) ({ x, z, yaw } = this.own);
    const known = v.x !== 0 || v.z !== 0, moved = known ? (x - v.x) * Math.sin(yaw) + (z - v.z) * Math.cos(yaw) : 0, turned = known ? Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)) : 0, before = v.speed, soft = (rate: number) => 1 - Math.exp(-dt * rate), step = Math.max(dt, 0.004);
    v.speed += (Math.min(20, Math.abs(moved) / step) - v.speed) * Math.min(1, dt * 6); v.rolled += Math.abs(moved) < 5 ? moved : 0;
    const limit = (n: number, m: number) => Math.min(m, Math.max(-m, n)), size = v.kind > 1 ? 0.7 : 1; v.dive += (limit((v.speed - before) / step * -0.007, 0.03) * size - v.dive) * soft(5); v.lean += (limit(turned / step * v.speed * 0.006, 0.035) * size - v.lean) * soft(5);
    if (this.own?.id === v.id) v.steer = -this.own.steer; else v.steer += (limit(Math.abs(moved) > 0.004 ? Math.atan(turned / moved * VEHICLES[v.kind].length * 0.6) : v.steer, 0.6) - v.steer) * soft(8); v.brake += ((v.lamps & 4 ? 1 : 0) - v.brake) * soft(18); v.x = x; v.z = z; v.yaw = yaw;
  }
  /** Factor for the distances at which cars lose detail. */
  reach = 1; /** Metres beyond which none is drawn. */ sight = Infinity;
  update(now: number, dt: number, eye: Vector3) {
    const at = now - DELAY, m = new Matrix4(), w = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), p = new Vector3(), size = new Vector3(), spot = new Vector3(), tilt = new Euler(0, 0, 0, 'YXZ'), spin = new Euler(0, 0, 0, 'YXZ'), night = nightLight.night.value, far = VEHICLES.map(() => 0); const cabs: (Cab & { away: number })[] = []; let beam = 0, patch = 0, plate = 0;
    for (const k of this.models) for (const l of k.levels) l.count = 0; this.riders.clear(); this.bars.begin();
    for (const v of this.waiting) if (Math.abs(v.x - eye.x) < SIGHT && Math.abs(v.z - eye.z) < SIGHT) this.sample(v, v.x, v.z, v.yaw, 0, now);
    for (const v of this.live) {
      if (now - v.seen > 1) { this.live.delete(v); continue; }
      this.drive(v, at, dt); const away = Math.hypot(v.x - eye.x, v.z - eye.z, eye.y), long = VEHICLES[v.kind]; if (away > this.sight && !v.owned) continue; q.setFromAxisAngle(up, v.yaw); p.set(v.x, v.lift ?? (v.owned ? this.ground(v.x, v.z) : 0), v.z);
      if (patch < MOST) { w.compose(p, q, size.set(long.width, 1, long.length)); this.contact.setMatrixAt(patch++, w); }
      if (night > 0.05 && beam < MOST && !v.lift && (!v.owned || v.owned.driver)) { spot.set(Math.sin(v.yaw), 0, Math.cos(v.yaw)).multiplyScalar(long.length / 2 - 0.4); w.compose(p, q, one).setPosition(v.x + spot.x, p.y, v.z + spot.z); this.beams.setMatrixAt(beam++, w); }
      if (away > STREET * this.reach) { if (far[v.kind] < MOST) { this.far[v.kind].setMatrixAt(far[v.kind], m.compose(p, q, one)); this.far[v.kind].setColorAt(far[v.kind]++, v.color); } continue; }
      const model = this.models[v.model], level = model.levels[away < CLOSE * this.reach ? 0 : 1]; if (level.count >= MOST) continue; const n = level.count++, blink = (now * 1.45 + v.id * 0.37) % 1 < 0.5 ? 1 : 0, set = level.meshes;
      m.compose(p, q.setFromEuler(tilt.set(v.dive, v.yaw, v.lean)), one); set.paint.setMatrixAt(n, m); set.paint.setColorAt(n, v.color); set.trim.setMatrixAt(n, m); set.glass.setMatrixAt(n, m); level.lamps.setXYZW(n, v.brake, v.lamps & 1 ? blink : 0, v.lamps & 2 ? blink : 0, 0); { const d = v.dents, w = long.length / 2 + ((d?.[4] ?? 0) > 45 ? 100 : 0) + (v.police ? 1000 : 0); level.dents.setXYZW(n, (d?.[0] ?? 0) / 100, (d?.[1] ?? 0) / 100, (d?.[2] ?? 0) / 100, w); level.panes.setXYZW(n, (d?.[0] ?? 0) / 100, (d?.[1] ?? 0) / 100, (d?.[2] ?? 0) / 100, long.length / 2 + Math.ceil((d?.[5] ?? 0) * 0.09) * 100); } if (v.police) this.bars.add(m, !!v.siren, now);
      if (v.owned) { const { driver, lean } = model.parts, matrix = m.clone(); if (v.owned.driver) this.riders.set(v.owned.driver, { matrix, seat: driver, lean }); if (v.owned.passenger) this.riders.set(v.owned.passenger, { matrix, seat: [-driver[0], driver[1], driver[2]], lean }); }
      else if (away < CABIN * this.reach && this.drivers) cabs.push({ id: v.id, matrix: m.clone(), seat: model.parts.driver, lean: model.parts.lean, away });
      if (away < CLOSE) for (const [i, side] of (['front', 'back'] as const).entries()) { if (plate >= MOST * 2) break; const o = model.parts.plates[side]; w.compose(spot.set(...o), q.setFromAxisAngle(up, i * Math.PI), one).premultiply(m); this.plates.setMatrixAt(plate, w); this.plateNumber.setX(plate++, v.id % PLATES); }
      // The wheels stay on the ground while the body moves on its springs.
      m.compose(p, q.setFromAxisAngle(up, v.yaw), one); model.parts.wheels.forEach((o, i) => { const left = o.x < 0, turn = o.z > 0 ? v.steer : 0; q.setFromEuler(spin.set(0, turn + (left ? Math.PI : 0), 0)).multiply(TURN.setFromAxisAngle(AXLE, (left ? -1 : 1) * v.rolled / o.radius)); w.compose(spot.set(o.x, o.radius, o.z), q, size.set(o.radius, o.radius, o.radius)).premultiply(m); set.wheel.setMatrixAt(n * 4 + i, w); });
    }
    this.drivers?.place(cabs.sort((a, b) => a.away - b.away), dt);
    const show = (mesh: InstancedMesh, n: number) => { mesh.count = n; mesh.visible = n > 0; if (!n) return; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
    for (const k of this.models) for (const l of k.levels) { show(l.meshes.paint, l.count); show(l.meshes.trim, l.count); show(l.meshes.glass, l.count); show(l.meshes.wheel, l.count * 4); if (l.count) l.lamps.needsUpdate = l.dents.needsUpdate = l.panes.needsUpdate = true; } this.bars.end();
    this.far.forEach((f, k) => show(f, far[k])); show(this.beams, beam); show(this.contact, patch); show(this.plates, plate); if (plate) this.plateNumber.needsUpdate = true; this.beams.material.opacity = night * 0.55;
  }
}
/** The bar on the roof of a police car: two lenses that flash in turn, and the word on a plate between them. */
class LightBars {
  readonly object = new Group(); private readonly lens: InstancedMesh; private readonly base: InstancedMesh; private readonly sign: InstancedMesh; private readonly glow: InstancedMesh<PlaneGeometry, MeshBasicMaterial>; private n = 0; private flashes = 0; private readonly m = new Matrix4();
  constructor(private readonly high: number) {
    const mesh = <T extends InstancedMesh>(m: T) => { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); this.object.add(m); return m; }; this.lens = mesh(new InstancedMesh(new CapsuleGeometry(0.062, 0.26, 6, 14).rotateZ(Math.PI / 2), new MeshBasicMaterial({ toneMapped: false }), 16)); this.base = mesh(new InstancedMesh(new CapsuleGeometry(0.05, 0.98, 6, 14).rotateZ(Math.PI / 2).scale(1, 0.5, 1.7), new MeshStandardMaterial({ color: '#2b2f38', roughness: 0.5 }), 8));
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#0d2f86'; g.beginPath(); g.roundRect(2, 2, 252, 60, 18); g.fill(); g.fillStyle = '#fff'; g.font = '800 38px "Be Vietnam Pro", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CÔNG AN', 128, 35, 230); const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; this.sign = mesh(new InstancedMesh(new PlaneGeometry(0.44, 0.11), new MeshStandardMaterial({ map, roughness: 0.5, transparent: true }), 16));
    const k = document.createElement('canvas'); k.width = k.height = 64; const h = k.getContext('2d')!, f = h.createRadialGradient(32, 32, 1, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(1, '#000'); h.fillStyle = f; h.fillRect(0, 0, 64, 64); this.glow = mesh(new InstancedMesh(new PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(k), transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }), 16)); for (const o of [this.lens, this.glow]) o.setColorAt(0, new Color());
  }
  begin() { this.n = this.flashes = 0; }
  add(car: Matrix4, on: boolean, now: number) {
    if (this.n >= 8) return; const n = this.n++, put = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, turn = 0) => mesh.setMatrixAt(i, this.m.makeRotationY(turn).setPosition(x, y, z).premultiply(car)); put(this.base, n, 0, this.high + 0.02, -0.12);
    for (const [i, x] of [-0.36, 0.36].entries()) { const beat = (now * 2.6 + i * 0.5) % 1, lit = on && beat < 0.42 && beat % 0.14 < 0.09; put(this.lens, n * 2 + i, x, this.high + 0.085, -0.12); this.lens.setColorAt(n * 2 + i, i ? (lit ? RED_ON : RED_OFF) : lit ? BLUE_ON : BLUE_OFF); if (lit) { put(this.glow, this.flashes, x * 5, 0.06, 0); this.glow.setColorAt(this.flashes++, i ? RED_ON : BLUE_ON); } }
    put(this.sign, n * 2, 0, this.high + 0.09, -0.045); put(this.sign, n * 2 + 1, 0, this.high + 0.09, -0.195, Math.PI);
  }
  end() { for (const [o, count] of [[this.base, this.n], [this.lens, this.n * 2], [this.sign, this.n * 2], [this.glow, this.flashes]] as const) { o.count = count; o.visible = count > 0; if (count) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } } }
}
const RED_ON = new Color(3.2, 0.12, 0.08), RED_OFF = new Color(0.42, 0.02, 0.02), BLUE_ON = new Color(0.1, 0.5, 3.6), BLUE_OFF = new Color(0.01, 0.05, 0.38);
const TURN = new Quaternion(), AXLE = new Vector3(1, 0, 0);
/** Number plates share one picture with 64 numbers. */
function plateMesh(number: InstancedBufferAttribute): InstancedMesh {
  const c = document.createElement('canvas'), W = 256, H = 64; c.width = W * 4; c.height = H * PLATES / 4; const g = c.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < PLATES; i++) { const x = i % 4 * W, y = Math.floor(i / 4) * H; g.fillStyle = '#f2f2ee'; g.fillRect(x, y, W, H); g.strokeStyle = '#15181a'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, W - 10, H - 10); g.fillStyle = '#15181a'; g.font = '700 40px "Be Vietnam Pro", "Segoe UI", sans-serif'; g.fillText(`NV ${String((i * 7919 + 1203) % 90000 + 10000).replace(/(..)$/, '.$1')}`, x + W / 2, y + H / 2 + 3, W - 28); }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4; const geometry = new PlaneGeometry(0.46, 0.115); geometry.setAttribute('number', number); number.setUsage(DynamicDrawUsage);
  const material = new MeshStandardMaterial({ map, roughness: 0.4 }); material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float number;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (vec2(mod(number, 4.0), ${(PLATES / 4 - 1).toFixed(1)} - floor(number / 4.0)) + uv) / vec2(4.0, ${(PLATES / 4).toFixed(1)});`); };
  return new InstancedMesh(geometry, material, MOST * 2);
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
