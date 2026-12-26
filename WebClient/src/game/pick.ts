import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3, type PerspectiveCamera } from 'three';
import { MAIN_WIDTH, type Lot, type Rect, type Road, type WorldMap } from '../world/types';
import type { Ground } from './route';

/** What the player touched: the city marks it and offers what can be done with it. */
export interface Picked { kind: 'person' | 'car' | 'lot' | 'spot'; id: number; name: string; note: string; x: number; z: number; /** Another player. */ key?: string; /** A resident who can be spoken to. */ talks?: boolean; lot?: Lot; mine?: boolean; locked?: boolean }

/** The pavement in front of a building's door, or the middle of an open plot's near edge. */
export function frontOf(l: Lot): { x: number; z: number } {
  const b = l.site?.plan ?? l.building; if (b) return { x: (b.footprint.x0 + b.footprint.x1) / 2, z: b.facing > 0 ? b.footprint.z1 + 1.6 : b.footprint.z0 - 1.6 }; const r = l.bounds; return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
}
/** Walking on a street for cars costs more than on its pavement, so a route crosses streets instead of following them. */
export function walkingGround(map: WorldMap, resolve: (x: number, z: number, radius: number) => [number, number]): Ground {
  const wide = map.roads.filter((r: Road) => r.width >= MAIN_WIDTH).map((r): Rect => { const h = r.width / 2; return r.z0 === r.z1 ? { x0: Math.min(r.x0, r.x1), x1: Math.max(r.x0, r.x1), z0: r.z0 - h, z1: r.z0 + h } : { x0: r.x0 - h, x1: r.x0 + h, z0: Math.min(r.z0, r.z1), z1: Math.max(r.z0, r.z1) }; });
  return { blocked: (x, z) => { const [a, b] = resolve(x, z, 0.5); return Math.abs(a - x) + Math.abs(b - z) > 1e-6; }, cost: (x, z) => (wide.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) ? 4 : 1) };
}
/** Whether a touch meets somebody standing at a place, counted on the screen so that far people are not harder to hit than a fingertip allows. */
export function touches(camera: PerspectiveCamera, x: number, y: number, at: { x: number; y: number; z: number }, tall: number, width: number): number | null {
  const low = new Vector3(at.x, at.y, at.z).project(camera), high = new Vector3(at.x, at.y + tall, at.z).project(camera); if (low.z > 1 || high.z > 1) return null;
  const px = (v: Vector3) => ({ x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }), a = px(low), b = px(high), size = Math.abs(a.y - b.y), side = Math.max(16, size * width), mid = (a.x + b.x) / 2, over = Math.max(6, 22 - size / 2);
  return Math.abs(x - mid) < side && y > Math.min(a.y, b.y) - over && y < Math.max(a.y, b.y) + over ? Math.hypot(at.x - camera.position.x, at.y - camera.position.y, at.z - camera.position.z) : null;
}

const SUN = new Color('#ffb238');
/** The yellow mark on the ground: a ring round people and cars, a frame round a plot. */
export class Mark {
  readonly object = new Group(); private readonly paint = new MeshBasicMaterial({ color: SUN, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }); private readonly ring = new Mesh(new RingGeometry(0.82, 1, 48), this.paint); private readonly sides = Array.from({ length: 4 }, () => new Mesh(new BoxGeometry(1, 1, 1), this.paint));
  constructor() { this.ring.rotation.x = -Math.PI / 2; this.object.add(this.ring, ...this.sides); this.object.visible = false; this.object.renderOrder = 2; }
  round(x: number, y: number, z: number, size: number) { this.object.visible = this.ring.visible = true; for (const s of this.sides) s.visible = false; this.ring.position.set(x, y + 0.04, z); this.ring.scale.setScalar(size); }
  frame(r: Rect, y: number) { this.object.visible = true; this.ring.visible = false; const w = r.x1 - r.x0, d = r.z1 - r.z0, t = 0.28, h = 0.16; ([[(r.x0 + r.x1) / 2, r.z0, w + t, t], [(r.x0 + r.x1) / 2, r.z1, w + t, t], [r.x0, (r.z0 + r.z1) / 2, t, d], [r.x1, (r.z0 + r.z1) / 2, t, d]] as const).forEach(([x, z, sx, sz], i) => { const s = this.sides[i]; s.visible = true; s.position.set(x, y + h / 2, z); s.scale.set(sx, h, sz); }); }
  /** Breathes a little, so that it is noticed. */
  update(now: number) { this.paint.opacity = 0.75 + 0.2 * Math.sin(now * 4); }
  hide() { this.object.visible = false; }
}
