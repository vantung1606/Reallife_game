import type { Spot } from '../game/route';
import { placeName, type Lot, type WorldMap } from '../world/types';

/** How one gets to a place, as the server found it: see Place in Places.cs. The middle is only for showing it. */
export interface Place { id: string; kind: string; center: Spot; /** Before the door or gate. */ entrance: Spot; /** The direction that looks into the entrance. */ facing: number; entry: 'door' | 'gate' | 'fence' | 'path' | 'stand' | 'counter'; /** Where a taxi stops, and the number of that stop. */ drop: Spot; stop?: number; /** Further stops, the best first. */ spare?: Spot[]; /** foot: the last part has to be walked. */ access: 'road' | 'foot'; others: Spot[] }
type Pair = [number, number];
interface Wire { id: string; kind: string; center: Pair; entrance: Pair; facing: number; entry: Place['entry']; drop: Pair; spare?: Pair[]; access: Place['access']; others: Pair[] }
const spot = ([x, z]: Pair): Spot => ({ x, z }), far = (a: Spot, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const ENTRY: Record<Place['entry'], string> = { door: 'Cửa chính', gate: 'Cổng vào', fence: 'Trước hàng rào công trường', path: 'Lối vào khu đất', stand: 'Trạm taxi', counter: 'Quầy trên bờ' };

/** The same places the taxis use. Asked for once, and again after something was built. */
export class PlaceRegistry {
  private byId = new Map<string, Place>(); private asked: Promise<void> | null = null; private old = true;
  constructor(private readonly map: WorldMap, private readonly load: () => Promise<Wire[]> = async () => { const r = await fetch('/api/v1/world/places'); if (!r.ok) throw new Error(`places ${r.status}`); return (await r.json()).data; }) {}
  /** Something else stands on a plot now. */ outdate() { this.old = true; }
  ready(): Promise<void> {
    if (!this.old) return Promise.resolve(); return this.asked ??= (async () => { this.old = false; try { this.byId = new Map((await this.load()).map(w => [w.id, { ...w, center: spot(w.center), entrance: spot(w.entrance), drop: spot(w.drop), others: w.others.map(spot), spare: (w.spare ?? []).map(spot), stop: undefined }])); } catch { this.old = true; } finally { this.asked = null; } })();
  }
  get all(): Iterable<Place> { return this.byId.values(); }
  /** Benches, trees and lamps, which only the client knows: a stop under one of them is passed over. */ taken: (x: number, z: number) => boolean = () => false;
  find(id: string | null | undefined): Place | null { const p = id ? this.byId.get(id) : null; return p ? this.settle(p) : null; }
  private settle(p: Place): Place { if (p.stop === undefined) { const all = [p.drop, ...p.spare ?? []], k = all.findIndex(s => !this.taken(s.x, s.z)); p.stop = Math.max(0, k); p.drop = all[p.stop]; } return p; }
  lot(p: Place): Lot | null { return this.map.lots.find(l => l.parcelId === p.id) ?? null; }
  /** The place a position means: somewhere in a building or right before its front, the middle of a plot, or a gate. Null when it is only a spot in the open. */
  at(x: number, z: number): Place | null {
    const l = this.map.lots.find(q => { const b = q.bounds, f = (q.site?.plan ?? q.building)?.footprint; return f && x > f.x0 && x < f.x1 && z > f.z0 - 2.5 && z < f.z1 + 2.5 || Math.abs(x - (b.x0 + b.x1) / 2) + Math.abs(z - (b.z0 + b.z1) / 2) < 1.5; }); if (l) return this.find(l.parcelId);
    let best: Place | null = null, least = 6; for (const p of this.byId.values()) { const d = Math.min(far(p.entrance, x, z), far(p.center, x, z)); if (d < least) { least = d; best = p; } } return best && this.settle(best);
  }
  /** The stop from which a spot in the open is the shortest walk. */
  near(x: number, z: number): Place | null { let best: Place | null = null, least = Infinity; for (const p of this.byId.values()) { const d = far(p.drop, x, z); if (d < least) { least = d; best = p; } } return best && this.settle(best); }
  name(p: Place): string { const l = this.lot(p); if (l) return placeName(l) ?? `${l.number} ${l.street}`; const n = Number(p.id.split('-')[1]); return p.kind === 'stand' ? this.map.taxiStands[n].name : p.kind === 'pier' ? this.map.piers![n].name : p.kind === 'sports' ? this.map.sports!.name : p.kind === 'racing' ? this.map.racing!.name : p.kind === 'petrol' ? this.map.petrol!.name : p.kind === 'bus' ? this.map.bus!.name : p.kind === 'farm' ? p.id === 'farm' ? this.map.farm!.name : p.id === 'farm-market' ? 'Chợ nông sản' : `Nông trại số ${n + 1}` : p.id; }
  address(p: Place): string { const l = this.lot(p); if (l) return `${l.number} ${l.street}, ${this.map.wards[l.ward]?.name ?? ''}`; const w = [...this.map.wards].sort((a, b) => out(a.bounds, p.entrance) - out(b.bounds, p.entrance))[0]; return w ? `Gần ${w.name}` : ''; }
  entry(p: Place) { return ENTRY[p.entry]; }
  /** Where the taxi stops, in words. */
  stop(p: Place) { const d = Math.round(far(p.drop, p.entrance.x, p.entrance.z)), l = this.lot(p); return `${l ? `Vỉa hè ${l.street}` : 'Trước lối vào'}${d > 1 ? `, cách ${ENTRY[p.entry].toLowerCase()} ${d} m` : ''}`; }
}
const out = (b: { x0: number; x1: number; z0: number; z1: number }, p: Spot) => Math.max(b.x0 - p.x, p.x - b.x1, 0) + Math.max(b.z0 - p.z, p.z - b.z1, 0);
