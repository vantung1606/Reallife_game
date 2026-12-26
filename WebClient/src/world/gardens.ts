import { type BufferGeometry, Group, type Material, Mesh, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, Vector3 } from 'three';
import { BED_STEP, BEDS, bedAt, bedsOf } from './beds';
import { Builder } from './builder';
import { hasCrop, type Pen, plants, wetSoil } from './crops';
import { KERB } from './streets';
import { randomFrom, type Lot, type WorldMap } from './types';

/** A bed as the server tells it: seconds grown at a moment, that moment, and until when the soil is moist, on the server's clock. */
export type BedState = readonly [lot: number, bed: number, crop: string | null, grown: number, since: number, wet: number];
export interface CropInfo { code: string; name: string; seconds: number; moist: number }
/** What can be said about a bed right now. part: how far it has grown; left: seconds of growing still needed; moist: seconds until the soil is dry. */
export interface BedView { crop: CropInfo; part: number; left: number; moist: number; ripe: boolean; thirsty: boolean; stage: number }

/** The same rules as Plant and Gardening on the server. */
export function lookAt(s: BedState, crop: CropInfo, now: number): BedView {
  const grown = s[3] + Math.max(0, Math.min(now, s[5]) - s[4]) / 1000, moist = Math.max(0, s[5] - now) / 1000, left = Math.max(0, crop.seconds - grown), part = Math.min(1, grown / crop.seconds), ripe = grown >= crop.seconds;
  return { crop, part, left, moist, ripe, thirsty: moist < crop.moist / 2 && left > moist, stage: ripe ? 3 : part < 0.14 ? 0 : part < 0.52 ? 1 : 2 };
}

/** Metres within which plants are drawn, and beyond which they are put away. */
const NEAR = 62, GONE = 74;
/** What grows behind the houses of players. Plants grow with the clock, so the server only tells what somebody did. */
export class Gardens {
  readonly object = new Group(); private readonly plots = new Map<number, (BedState | null)[]>(); private readonly crops = new Map<string, CropInfo>(); private readonly shown = new Map<number, { mesh: Mesh; key: string }>(); private readonly signs: Mesh[] = []; private looked = -1; private readonly drop: BufferGeometry; private readonly star: BufferGeometry; private readonly blue = new MeshStandardMaterial({ color: '#4db4ea', roughness: 0.25, emissive: '#1c6f9e', emissiveIntensity: 0.35 }); private readonly gold = new MeshStandardMaterial({ color: '#ffcf3f', roughness: 0.3, emissive: '#c98a12', emissiveIntensity: 0.6 });
  constructor(private readonly map: WorldMap, private readonly material: Material, private readonly clock: () => number) {
    this.drop = new SphereGeometry(0.1, 14, 10); const p = this.drop.attributes.position, v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > 0) { const k = 1 - v.y / 0.1 * 0.92; p.setXYZ(i, v.x * (0.25 + 0.75 * k), v.y * 1.9, v.z * (0.25 + 0.75 * k)); } } this.drop.computeVertexNormals(); this.star = new OctahedronGeometry(0.1).scale(0.8, 1.35, 0.8);
    for (let i = 0; i < BEDS; i++) { const m = new Mesh(this.drop, this.blue); m.visible = false; m.castShadow = false; this.signs.push(m); this.object.add(m); }
  }
  /** Begins again with everything that grows in the city. */
  begin(crops: CropInfo[], beds: BedState[]) { this.crops.clear(); for (const c of crops) this.crops.set(c.code, c); this.plots.clear(); this.receive(beds); }
  receive(beds: BedState[]) { for (const b of beds) { const row = this.plots.get(b[0]) ?? Array.from({ length: BEDS }, () => null); row[b[1]] = b[2] === null ? null : b; this.plots.set(b[0], row); } this.looked = -1; }
  at(lot: number, bed: number): BedView | null { const s = this.plots.get(lot)?.[bed], crop = s && this.crops.get(s[2]!); return s && crop ? lookAt(s, crop, this.clock()) : null; }
  /** The garden of a player somebody stands in, in front of one of its beds. */
  before(x: number, z: number): { lot: number; bed: number; view: BedView | null } | null {
    const lot = this.map.lots.findIndex(l => l.starter && l.building && x > l.bounds.x0 && x < l.bounds.x1 && z > l.bounds.z0 && z < l.bounds.z1), bed = lot < 0 ? null : bedAt(this.map.lots[lot], x, z); return bed === null ? null : { lot, bed, view: this.at(lot, bed) };
  }
  /** own: the plot whose beds show what they need. */
  update(x: number, z: number, time: number, own: number, visible: boolean) {
    this.object.visible = visible; if (!visible) return; if (Math.abs(time - this.looked) > 0.5) { this.looked = time; this.look(x, z, own); }
    for (const [i, m] of this.signs.entries()) if (m.visible) { m.position.y = m.userData.y + 0.05 * Math.sin(time * 2.6 + i); m.rotation.y = time * 1.4 + i; }
  }
  private look(x: number, z: number, own: number) {
    for (const [index, beds] of this.plots) {
      const lot = this.map.lots[index], { middle, z: at } = bedsOf(lot), far = Math.hypot(middle - x, at - z), old = this.shown.get(index); if (far > (old ? GONE : NEAR)) { if (old) this.put(index); continue; }
      const views = beds.map((_, k) => this.at(index, k)), key = views.map(v => (v ? `${v.crop.code}${v.stage}${v.moist > 0 ? 'w' : 'd'}` : '-')).join(' '); if (old?.key !== key) { this.put(index); const mesh = this.draw(lot, views); if (mesh) { this.object.add(mesh); this.shown.set(index, { mesh, key }); } }
      if (index === own) views.forEach((v, k) => { const m = this.signs[k]; m.visible = !!v && (v.ripe || v.thirsty); if (!m.visible) return; m.geometry = v!.ripe ? this.star : this.drop; m.material = v!.ripe ? this.gold : this.blue; m.position.set(middle + (k - 2.5) * BED_STEP, 0, at); m.userData.y = KERB + [0.75, 0.95, 1.5, v!.ripe && v!.crop.code !== 'ngo' && v!.crop.code !== 'huong_duong' ? 1.45 : 2.1][v!.stage]; });
    }
    if (!this.plots.has(own)) for (const m of this.signs) m.visible = false;
  }
  private put(index: number) { const s = this.shown.get(index); if (!s) return; s.mesh.removeFromParent(); s.mesh.geometry.dispose(); this.shown.delete(index); }
  private draw(lot: Lot, views: (BedView | null)[]) {
    if (!views.some(v => v && hasCrop(v.crop.code))) return null; const b = new Builder(), { middle, z } = bedsOf(lot), random = randomFrom(lot.building!.seed), pen: Pen = { b, random, s: lot.building!.facing > 0 ? 1 : -1, fine: true };
    views.forEach((v, k) => { if (!v || !hasCrop(v.crop.code)) return; const u = (k - 2.5) * BED_STEP; if (v.moist > 0) wetSoil(pen, u, 0); plants(pen, v.crop.code, v.stage, u, 0); }); const m = new Mesh(b.build(), this.material); m.position.set(middle, KERB, z); m.castShadow = m.receiveShadow = true; return m;
  }
}
