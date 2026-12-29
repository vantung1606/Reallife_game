import { BoxGeometry, type Camera, EdgesGeometry, Group, LineBasicMaterial, LineSegments, type Material, Mesh, MeshBasicMaterial, Plane, PlaneGeometry, Raycaster, Vector2, Vector3 } from 'three';
import { Builder } from '../world/builder';
import { DOOR_HEX, ROOF_HEX, WALL_HEX } from '../world/cottage';
import { addFurniture } from '../world/furniture';
import { buildPartition, buildRoom, FLOOR, type Room } from '../world/interior';
import { STOREY } from '../world/home-interior';
import { nightLight } from '../world/night';
import type { BuildingInfo } from '../world/types';
import type { Floor, Look, Piece } from './draft';
import { boundsOf, cut, floorsOf, FRONT, spaceOf, THICKNESS, type Box, type Wall } from './plan';

export type Picked = { what: 'piece'; key: string } | { what: 'wall' | 'door'; at: number } | null;
/** Where the house stands: the middle of the first house and the side of the street. */
export interface Site { x: number; z: number; front: number }
export function siteOf(b: BuildingInfo): Site { const f = b.footprint, front = b.facing > 0 ? 1 : -1; return { x: (f.x0 + f.x1) / 2, z: (front > 0 ? f.z1 - 0.3 : f.z0 + 0.3) - front * FRONT, front }; }
const GOOD = 0xffb238, BAD = 0xd2452b, span = (b: Box) => [b.x0, b.z0, b.x1, b.z1] as [number, number, number, number];

/** One floor of the house, opened from above: outer walls vanish on the side of the camera and inner walls are waist-high. All coordinates are those of the drawing. */
export class BuildStage {
  readonly object = new Group();
  private shell: Mesh | null = null; private walls: Mesh | null = null; private shellOf = ''; private wallsOf = ''; private room!: Room;
  private readonly pieces = new Map<string, { mesh: Mesh; made: string }>();
  private readonly plate = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false })); private readonly frame = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ depthTest: false, transparent: true }));
  private readonly ray = new Raycaster(); private readonly ground = new Plane(new Vector3(0, 1, 0), -FLOOR);
  constructor(readonly site: Site, private readonly material: Material) { this.object.position.set(site.x, 0, site.z); this.object.rotation.y = site.front > 0 ? 0 : Math.PI; this.frame.renderOrder = 9; this.object.add(this.plate, this.frame); this.object.updateMatrixWorld(true); }

  /** Draws the floor. While something is dragged the tiles and windows wait until it is let go. */
  show(level: number, floor: number, f: Floor, look: Look, picked: Picked, trouble: boolean, dragging: boolean, ext?: { build: number; house: number }) {
    const b = boundsOf(level), { solid, open } = cut(f), plan = JSON.stringify([level, floor, f.walls, f.doors, look.floorStyle, look.roomColor, ext?.build ?? 0, ext?.house ?? 0, look.wall, look.door]);
    // The stage always lies on the ground, whichever floor it shows; the stairs still know theirs.
    const h = floorsOf(level) > 1 ? STOREY : 2.8;
    this.room = { style: 'cottage', name: '', job: null, ...b, height: h, front: 1, doorX: 0, items: f.items.map(i => [i.kind, i.x, i.z, i.turn, i.color]), stations: [], solids: [], partitions: solid.map(span), doorways: open.map(span), level, floor, floors: floorsOf(level), floorStyle: look.floorStyle, roomColor: look.roomColor, base: FLOOR, build: ext?.build ?? 0, house: ext?.house ?? 0, wallColor: WALL_HEX[look.wall], roofColor: ROOF_HEX[look.roof], doorColor: DOOR_HEX[look.door] };
    const wet = plan + JSON.stringify(f.items.filter(i => ['toilet', 'shower', 'basin', 'kitchen'].includes(i.kind)).map(i => [i.kind, i.x, i.z, i.turn]));
    if (wet !== this.shellOf && (!dragging || !this.shell)) { this.shellOf = wet; this.shell = this.replace(this.shell, buildRoom({ ...this.room, items: this.room.items.filter(i => ['toilet', 'shower', 'basin', 'kitchen'].includes(i[0])) }).shell); }
    if (plan !== this.wallsOf) { this.wallsOf = plan; const all = new Builder(); for (const [list, gap] of [[solid, false], [open, true]] as const) for (const w of list) all.append(buildPartition(span(w), this.room, gap, true)); this.walls = this.replace(this.walls, all); this.walls.visible = solid.length + open.length > 0; }
    const alive = new Set(f.items.map(i => i.key)); for (const [key, p] of this.pieces) if (!alive.has(key)) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); this.pieces.delete(key); } for (const i of f.items) this.place(i);
    this.mark(f, picked, trouble);
    const [x0, z0, x1, z1] = this.world(b); nightLight.room.value.set(x0, z0, x1, z1); nightLight.roomShape.value.set(FLOOR + h, this.site.z + this.site.front * FRONT); nightLight.indoors.value = 1; nightLight.roomLamp.value = 1;
  }
  private replace(old: Mesh | null, b: Builder) { if (old) { old.removeFromParent(); old.geometry.dispose(); } const m = new Mesh(b.build(), this.material); m.receiveShadow = true; this.object.add(m); return m; }
  private place(i: Piece) {
    const made = `${i.kind} ${i.color}`; let p = this.pieces.get(i.key); if (p && p.made !== made) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p = undefined; }
    if (!p) { const b = new Builder(); addFurniture(b, i.kind, 0, 0, 0, 0, i.color); p = { mesh: new Mesh(b.build(), this.material), made }; p.mesh.castShadow = p.mesh.receiveShadow = true; p.mesh.userData.key = i.key; this.object.add(p.mesh); this.pieces.set(i.key, p); }
    p.mesh.position.set(i.x, FLOOR, i.z); p.mesh.rotation.y = i.turn * Math.PI / 2;
  }
  private mark(f: Floor, picked: Picked, trouble: boolean) {
    const b = picked && this.boxOf(f, picked); this.plate.visible = this.frame.visible = !!b; if (!b) return; this.outline(b.box, b.height, trouble);
  }
  private outline(b: Box, height: number, trouble: boolean) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; for (const m of [this.plate, this.frame]) (m.material as MeshBasicMaterial).color.setHex(trouble ? BAD : GOOD); this.plate.visible = this.frame.visible = true;
    this.plate.position.set(x, FLOOR + 0.03, z); this.plate.scale.set(w + 0.16, 1, d + 0.16); this.frame.position.set(x, FLOOR + height / 2, z); this.frame.scale.set(w + 0.04, height + 0.04, d + 0.04);
  }
  private boxOf(f: Floor, p: NonNullable<Picked>): { box: Box; height: number } | null {
    if (p.what === 'piece') { const i = f.items.find(q => q.key === p.key), g = this.pieces.get(p.key)?.mesh.geometry; if (!i || !g) return null; g.boundingBox ?? g.computeBoundingBox(); return { box: spaceOf(i), height: Math.max(0.05, g.boundingBox!.max.y) }; }
    const half = THICKNESS / 2; if (p.what === 'wall') { const w = f.walls[p.at]; return w ? { box: { x0: Math.min(w[0], w[2]) - half, x1: Math.max(w[0], w[2]) + half, z0: Math.min(w[1], w[3]) - half, z1: Math.max(w[1], w[3]) + half }, height: 1.15 } : null; }
    const d = f.doors[p.at], o = d && cut(f).open.find(q => d[0] > q.x0 - 0.01 && d[0] < q.x1 + 0.01 && d[1] > q.z0 - 0.01 && d[1] < q.z1 + 0.01); return o ? { box: { x0: o.x0 - 0.05, x1: o.x1 + 0.05, z0: o.z0 - 0.05, z1: o.z1 + 0.05 }, height: 1.15 } : null;
  }
  /** Shows a wall that is being drawn. */
  sketch(w: Wall) { const half = THICKNESS / 2; this.outline({ x0: Math.min(w[0], w[2]) - half, x1: Math.max(w[0], w[2]) + half, z0: Math.min(w[1], w[3]) - half, z1: Math.max(w[1], w[3]) + half }, 1.15, false); }

  private world(b: Box): [number, number, number, number] { const { x, z, front } = this.site; return front > 0 ? [x + b.x0, z + b.z0, x + b.x1, z + b.z1] : [x - b.x1, z - b.z1, x - b.x0, z - b.z0]; }
  toLocal(x: number, z: number): [number, number] { return [(x - this.site.x) * this.site.front, (z - this.site.z) * this.site.front]; }
  private aim(camera: Camera, x: number, y: number) { this.ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); }
  /** The spot on the floor under a point of the screen, in the drawing. */
  floorAt(camera: Camera, x: number, y: number): [number, number] | null { this.aim(camera, x, y); const hit = this.ray.ray.intersectPlane(this.ground, new Vector3()); return hit && this.toLocal(hit.x, hit.z); }
  /** What the eye sees first under a point of the screen: a piece of furniture, or a spot on an inner wall. */
  hit(camera: Camera, x: number, y: number): { key: string } | { wall: [number, number] } | null {
    this.aim(camera, x, y); const list = [...this.pieces.values()].map(p => p.mesh); const first = this.ray.intersectObjects(this.walls?.visible ? [...list, this.walls] : list, false)[0]; if (!first) return null; const key = first.object.userData.key as string | undefined; return key ? { key } : { wall: this.toLocal(first.point.x, first.point.z) };
  }
  dispose() { nightLight.indoors.value = 0; this.object.removeFromParent(); this.object.traverse(o => { if (o instanceof Mesh || o instanceof LineSegments) o.geometry.dispose(); }); for (const m of [this.plate, this.frame]) (m.material as Material).dispose(); this.pieces.clear(); }
}
