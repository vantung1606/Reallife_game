import { Group, type Material } from 'three';
import type { ServerMessage } from '../net/socket';
import type { People } from '../people/people';
import type { Rect } from '../world/types';
import { Fields, type SquareView } from './field';
import { away, blockOf, cellAt, columnsOf, type FarmEstate, type FarmMap, type FarmPlot, holds, Land, middleOf, rowsOf } from './ground';
import { type CellState, type FarmCropInfo, type FarmDeed, lookAt, needsOf, type PlantView, type Soil } from './plant';
import { FarmPlace, type Words } from './place';
import { type FarmWork, WORK_SIZE, workArea, workWalls } from './works';

/** A farm as everybody knows it. key: the character it belongs to. */
export interface FarmState { id: string; key: string; owner: string; name: string; estate: number; level: number; plots: number[]; works: FarmWork[] }
export interface LandPrice { kind: string; name: string; price: number; minLevel: number }
/** One square with everything that can be said about it now. */
export interface Square { plot: FarmPlot; cell: number; farm: FarmState | null; mine: boolean; soil: Soil; plant: PlantView | null; work: FarmWork | null; /** What it needs most. */ need: FarmDeed | null; /** Picked by a touch, and not just the one in front of the player. */ chosen: boolean }
/** Something worth a word on the screen. */
export type FarmNews = { kind: 'level'; level: number; title: string; money: number; crops: string[] } | { kind: 'gift'; name: string; size: number; x: number; z: number } | { kind: 'ripe'; name: string };
export const DEEDS: Record<FarmDeed, string> = { clear: 'Dọn cỏ', till: 'Cuốc đất', sow: 'Gieo hạt', water: 'Tưới nước', feed: 'Bón phân', weed: 'Làm cỏ', cure: 'Trừ sâu', pick: 'Thu hoạch', uproot: 'Nhổ bỏ' };
const SEED = 'realm.farm.seed', MESSAGES = new Set(['farms', 'farmcrops', 'plot', 'farmed', 'farmlevel', 'farmgift']);
type FarmMessage = Extract<ServerMessage, { t: 'farms' | 'farmcrops' | 'plot' | 'farmed' | 'farmlevel' | 'farmgift' }>;
export const isFarm = (m: ServerMessage): m is FarmMessage => MESSAGES.has(m.t);

interface Ports {
  send: (m: { t: 'farm'; a: string; crop?: string }) => void; /** Milliseconds on the server's clock. */ clock: () => number; people: () => People | null; /** Something about farms is new: screens look again. */ changed: () => void; news: (n: FarmNews) => void; say: (text: string) => void;
  /** Walls of buildings that came or went. */ walls: (key: string, r: Rect[]) => void; sound: (what: 'done' | 'level' | 'water' | 'dig') => void;
}
/** Everything about farms in this browser: who owns what, what grows near the player, and what the player is about to do. */
export class Farm {
  readonly object = new Group(); readonly land: Land; readonly place: FarmPlace; readonly fields: Fields; readonly crops = new Map<string, FarmCropInfo>(); readonly prices = new Map<string, LandPrice>();
  private readonly farms = new Map<string, FarmState>(); private readonly owners = new Map<number, FarmState>(); private readonly cells = new Map<number, Map<number, CellState>>(); private readonly covered = new Map<string, FarmWork>(); private touched: { plot: number; cell: number; at: number } | null = null; private at = { x: 0, z: 0, yaw: 0 }; private looked = 0; private views = new Map<string, { view: PlantView | null; until: number; of: CellState }>(); private ripe: number | null = null;
  /** The character who plays here. */ me = ''; /** The building the player is choosing a place for. */ placing: string | null = null; private said = '';
  /** The seed the action key sows. */ get seed() { return localStorage.getItem(SEED) ?? ''; } set seed(code: string) { localStorage.setItem(SEED, code); this.ports.send({ t: 'farm', a: 'seed', crop: code }); this.ports.changed(); }
  constructor(readonly map: FarmMap, material: Material, private readonly ports: Ports) {
    this.land = new Land(map); this.fields = new Fields(map, material); this.place = new FarmPlace(map, material, ports.people, { estate: e => this.estateWords(e), plot: p => this.plotWords(p), grown: e => { const f = this.of(e.number); return [this.levelOf(f, 'hang_rao'), this.levelOf(f, 'cong')]; } }); this.object.add(this.place.object, this.fields.object);
  }
  /** The own farm, or null before the first visit. */ get mine(): FarmState | null { for (const f of this.farms.values()) if (f.key === this.me) return f; return null; }
  get all() { return [...this.farms.values()]; }
  private of(estate: number): FarmState | null { for (const f of this.farms.values()) if (f.estate === estate) return f; return null; }
  ownerOf(plot: number) { return this.owners.get(plot) ?? null; }
  priceOf(p: FarmPlot) { return this.prices.get(p.estate >= 0 ? p.kind : `canh_dong_${p.zone}`) ?? null; }
  sizeOf(p: FarmPlot) { return Math.round((p.area.x1 - p.area.x0) * (p.area.z1 - p.area.z0)); }
  /** Which way the front of a building on this plot looks. */
  frontOf(p: FarmPlot): number { return p.estate >= 0 ? this.map.estates[p.estate].front : p.area.z0 < this.map.lanes[4].z0 ? 1 : -1; }
  /** The gate of the own farm, where people are led and taxis stop. */
  get gate() { const f = this.mine, e = f && this.map.estates[f.estate]; return e ? { x: e.gateX, z: (e.front > 0 ? e.area.z1 : e.area.z0) + e.front * 2.6 } : null; }
  private levelOf(f: FarmState | null, kind: string) { const now = this.ports.clock(); return Math.max(0, ...(f?.works.filter(w => w.kind === kind).map(w => (w.ready > now ? w.level - 1 : w.level)) ?? [])); }
  private estateWords(e: FarmEstate): Words { const f = this.of(e.number); return f ? { title: f.name.toUpperCase(), lines: [`Chủ sở hữu: ${f.owner}`, `Cấp độ: ${f.level}`, `Đã sở hữu · ${f.plots.length} khu đất`], free: false } : { title: 'ĐẤT CHƯA SỞ HỮU', lines: [`Nông trại số ${e.number + 1}`, 'Dành cho nông dân mới'], free: true }; }
  /** Plots of a farmstead speak only when they can be bought by its owner; open fields always say whose they are. */
  private plotWords(p: FarmPlot): Words | null {
    const f = this.owners.get(p.id), price = this.priceOf(p); if (f) return p.estate >= 0 ? null : { title: f.name.toUpperCase(), lines: [`Chủ: ${f.owner}`, `Cấp ${f.level}`], free: false }; if (!price || p.estate >= 0 && !this.of(p.estate)) return null;
    return { title: 'ĐẤT CHƯA SỞ HỮU', lines: [`${price.name} · ${this.sizeOf(p)} m²`, `${(price.price / 100).toLocaleString('vi-VN')} RC · Cấp ${price.minLevel}`], free: true };
  }

  // --- news from the server
  begin(farms: FarmState[], crops: FarmCropInfo[], land: LandPrice[], me: string) { for (const f of this.farms.values()) this.ports.walls(`farm ${f.estate}`, []); this.me = me; this.farms.clear(); this.owners.clear(); this.cells.clear(); this.covered.clear(); this.views.clear(); this.ripe = null; this.touched = null; this.catalogue(crops, land); for (const f of farms) this.settle(f); if (this.seed) this.ports.send({ t: 'farm', a: 'seed', crop: this.seed }); this.fields.stir(); this.ports.changed(); }
  private catalogue(crops: FarmCropInfo[], land: LandPrice[]) { this.crops.clear(); for (const c of crops) this.crops.set(c.code, c); this.prices.clear(); for (const l of land) this.prices.set(l.kind, l); this.views.clear(); }
  private settle(f: FarmState) {
    const old = this.farms.get(f.id); for (const p of old?.plots ?? []) if (!f.plots.includes(p)) { this.owners.delete(p); this.cells.delete(p); } this.farms.set(f.id, f); for (const p of f.plots) this.owners.set(p, f); for (const w of old?.works ?? []) for (const k of this.ground(w)) this.covered.delete(`${w.plot} ${k}`);
    for (const w of f.works) if (w.kind !== 'nha_kinh') for (const k of this.ground(w)) this.covered.set(`${w.plot} ${k}`, w); this.ports.walls(`farm ${f.estate}`, f.works.flatMap(w => (w.plot === null ? [] : workWalls(this.land.byId.get(w.plot)!, w, this.map.cell))));
  }
  private ground(w: FarmWork): number[] { const s = WORK_SIZE[w.kind], p = w.plot === null ? null : this.land.byId.get(w.plot); return p && s?.[0] ? blockOf(p, w.cell!, s[0], s[1], this.map.cell) ?? [] : []; }
  receive(m: FarmMessage, now: number) {
    if (m.t === 'farms') for (const f of m.farms) this.settle(f); else if (m.t === 'farmcrops') this.catalogue(m.crops, m.land);
    else if (m.t === 'plot') { const known = m.all ? new Map<number, CellState>() : this.cells.get(m.id) ?? new Map<number, CellState>(); for (const c of m.cells) known.set(c[0], c); this.cells.set(m.id, known); }
    else if (m.t === 'farmed') { const p = this.land.byId.get(m.plot)!; if (m.what === 'pick') { const code = m.crop ?? ''; if (code) this.fields.gather(code, m.cells.map(k => middleOf(p, k, this.map.cell)), now); this.ports.sound('done'); this.ports.say(`Thu được ${m.picked} ${this.crops.get(code)?.name.toLowerCase() ?? 'nông sản'}${m.quality === 3 ? ' hảo hạng' : ''}, thêm ${m.xp} kinh nghiệm.`); } else this.ports.sound(m.what === 'water' ? 'water' : 'dig'); }
    else if (m.t === 'farmlevel') { this.ports.sound('level'); this.ports.news({ kind: 'level', level: m.level, title: m.title, money: m.money, crops: m.crops }); } else this.ports.news({ kind: 'gift', name: m.name, size: m.size, x: m.x, z: m.z });
    this.fields.stir(); this.ports.changed();
  }

  // --- what is where
  private view(plot: number, cell: number): { soil: Soil; plant: PlantView | null } {
    const c = this.cells.get(plot)?.get(cell); if (!c) return { soil: 0, plant: null }; if (c.length === 2) return { soil: c[1], plant: null }; const key = `${plot} ${cell}`, now = this.ports.clock(), old = this.views.get(key); if (old && old.of === c && now < old.until) return { soil: c[1], plant: old.view }; const crop = this.crops.get(c[2]), view = crop ? lookAt(c, crop, now) : null; this.views.set(key, { view, until: now + 900, of: c }); return { soil: c[1], plant: view };
  }
  /** Everything about one square. */
  square(plot: FarmPlot, cell: number, chosen = false): Square { const { soil, plant } = this.view(plot.id, cell), farm = this.owners.get(plot.id) ?? null, work = this.covered.get(`${plot.id} ${cell}`) ?? null; return { plot, cell, farm, mine: !!farm && farm.key === this.me, soil, plant, work, need: work || !farm ? null : needsOf(soil, plant), chosen }; }
  /** The square the player has touched, or else the one in front of them. */
  get here(): Square | null { const t = this.touched, p = t && this.land.byId.get(t.plot); if (t && p) return this.square(p, t.cell, true); const at = this.land.before(this.at.x, this.at.z, this.at.yaw); return at ? this.square(at.plot, at.cell) : null; }
  /** The square in front of the player, whatever was touched. */
  get before(): Square | null { const at = this.land.before(this.at.x, this.at.z, this.at.yaw); return at ? this.square(at.plot, at.cell) : null; }
  /** A touch on the ground. True when it hit a plot. */
  touch(x: number, z: number): boolean { const p = this.land.at(x, z); if (!p || Math.hypot(x - this.at.x, z - this.at.z) > 40) { if (this.touched) { this.touched = null; this.ports.changed(); } return false; } this.touched = { plot: p.id, cell: cellAt(p, x, z, this.map.cell)!, at: performance.now() }; this.ports.changed(); return true; }
  forget() { if (this.touched) { this.touched = null; this.ports.changed(); } }
  /** How things stand on the own farm. */
  tally() { let planted = 0, ripe = 0, dry = 0, trouble = 0; const f = this.mine; for (const p of f?.plots ?? []) for (const [k] of this.cells.get(p) ?? []) { const v = this.view(p, k).plant; if (!v) continue; planted++; if (v.ripe) ripe++; else if (v.weeds || v.bugs) trouble++; else if (v.thirsty) dry++; } return { planted, ripe, dry, trouble, known: !!f?.plots.every(p => this.cells.has(p)) }; }
  /** Every plant of the own farm that is known here, the ripest first. */
  growing() { const list: { plot: FarmPlot; cell: number; view: PlantView }[] = []; for (const id of this.mine?.plots ?? []) for (const [k] of this.cells.get(id) ?? []) { const view = this.view(id, k).plant; if (view) list.push({ plot: this.land.byId.get(id)!, cell: k, view }); } return list.sort((a, b) => a.view.left - b.view.left); }

  // --- doing
  /** Asks the server for one kind of work in front of the player. */
  do(what: FarmDeed) { this.touched = null; this.ports.send({ t: 'farm', a: what, crop: what === 'sow' ? this.seed : undefined }); }
  /** What the action key does here; the server decides by the same rules in Farms.Use. */
  prompt(x: number, z: number, yaw: number): string {
    if (away(this.map.bounds, x, z) > 0) return ''; const s = this.map.stations.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter(q => q.d < 2.2).sort((a, b) => a.d - b.d)[0]?.q; if (s) return s.label; if (this.placing) return ''; const at = this.land.before(x, z, yaw); if (!at) return ''; const q = this.square(at.plot, at.cell); if (!q.farm) return 'Xem đất này'; if (!q.mine) return ''; if (q.work) return 'Xem công trình';
    return !q.need ? '' : q.need === 'sow' ? (this.seed && this.crops.has(this.seed) ? `Gieo ${this.crops.get(this.seed)!.name.toLowerCase()}` : 'Chọn hạt để gieo') : q.need === 'pick' ? `Thu hoạch ${q.plant!.crop.name.toLowerCase()}` : DEEDS[q.need];
  }
  /** The squares the building would stand on, in front of the player; fits: whether it may. */
  get site(): { plot: FarmPlot; cell: number; area: Rect; fits: boolean; why: string } | null {
    const kind = this.placing, at = kind ? this.land.before(this.at.x, this.at.z, this.at.yaw) : null; if (!kind || !at) return null; const [wide, deep] = WORK_SIZE[kind], n = columnsOf(at.plot, this.map.cell), rows = rowsOf(at.plot, this.map.cell); if (wide > n || deep > rows) return { plot: at.plot, cell: at.cell, area: at.plot.area, fits: false, why: 'Khu đất này nhỏ quá.' };
    const c = Math.min(n - wide, Math.max(0, at.cell % n - Math.floor((wide - 1) / 2))), r = Math.min(rows - deep, Math.max(0, Math.floor(at.cell / n) - Math.floor((deep - 1) / 2))), cell = r * n + c, ground = blockOf(at.plot, cell, wide, deep, this.map.cell)!, mine = this.owners.get(at.plot.id)?.key === this.me, houses = this.mine?.works.filter(w => w.plot === at.plot.id) ?? [], taken = houses.some(w => this.ground(w).some(k => ground.includes(k))), plants = kind !== 'nha_kinh' && ground.some(k => this.view(at.plot.id, k).plant);
    return { plot: at.plot, cell, area: workArea(at.plot, { kind, cell }, this.map.cell), fits: mine && !taken && !plants, why: !mine ? 'Chỉ xây được trên đất của bạn.' : taken ? 'Chỗ này đã có công trình.' : plants ? 'Chỗ này đang có cây.' : '' };
  }
  /** near: whether the player is about on foot, so that the squares in front of them are marked. */
  update(x: number, z: number, yaw: number, now: number, dt: number, o: { wide: boolean; outside: boolean; foot: boolean; brush: number; sight?: number }) {
    this.object.visible = o.outside; if (!o.outside) return; this.place.update(x, z, now, dt, o.wide, o.sight); if (away(this.map.bounds, x, z) > 120) { if (this.looked) { this.looked = 0; this.fields.clear(); this.touched = null; this.placing = null; } return; } const moved = Math.hypot(this.at.x - x, this.at.z - z) > 0.05; this.at = { x, z, yaw };
    if (this.touched && (moved && performance.now() - this.touched.at > 2500 || Math.hypot(x - this.at.x, z - this.at.z) > 40)) this.forget();
    this.fields.update(x, z, now, [...this.cells.keys()].filter(id => this.owners.has(id)).map(id => { const p = this.land.byId.get(id)!; return [p, columnsOf(p, this.map.cell) * rowsOf(p, this.map.cell)] as const; }), (p, k): SquareView | null => (this.covered.has(`${p.id} ${k}`) ? null : this.view(p.id, k)), p => this.owners.get(p.id)?.key === this.me);
    if (now - this.looked > 0.5) { this.looked = now; this.fields.build([...this.farms.values()].flatMap(f => f.works.filter(w => w.plot !== null).map(w => ({ work: w, plot: this.land.byId.get(w.plot!)!, front: 0 }))).filter(w => away(w.plot.area, x, z) < 120).map(w => ({ ...w, front: this.frontOf(w.plot) })), this.ports.clock()); this.watch(); }
    const site = this.site; this.fields.plan(site ? this.placing : null, site?.area, site ? this.frontOf(site.plot) : 1, site?.fits); if (site || !o.foot) { this.fields.mark(null); return; } const s = this.here; if (!s?.farm || s.work || (!s.mine && !s.chosen)) { this.fields.mark(null); return; }
    const { cell } = this.map, n = columnsOf(s.plot, cell), rows = rowsOf(s.plot, cell), side = s.chosen || !s.need ? 1 : o.brush + (s.need === 'water' ? this.levelOf(this.mine, 'be_nuoc') : 0), c = Math.min(Math.max(0, n - side), Math.max(0, s.cell % n - Math.floor((side - 1) / 2))), r = Math.min(Math.max(0, rows - side), Math.max(0, Math.floor(s.cell / n) - Math.floor((side - 1) / 2))); this.fields.mark({ x0: s.plot.area.x0 + c * cell, z0: s.plot.area.z0 + r * cell, x1: s.plot.area.x0 + Math.min(n, c + side) * cell, z1: s.plot.area.z0 + Math.min(rows, r + side) * cell });
  }
  /** Says once when something on the own farm has become ripe. */
  private watch() { const { ripe, known } = this.tally(); if (!known) return; if (this.ripe !== null && ripe > this.ripe) { const name = this.growing().find(g => g.view.ripe)?.view.crop.name; if (name && this.said !== `${name} ${ripe}`) { this.said = `${name} ${ripe}`; this.ports.news({ kind: 'ripe', name }); } } if (ripe !== this.ripe) this.ports.changed(); this.ripe = ripe; }
  /** Whether a place lies on the farm land. */ inside(x: number, z: number) { return holds(this.map.bounds, x, z); }
  /** What the place is called. */ nameAt(x: number, z: number) { if (!this.inside(x, z)) return ''; const e = this.map.estates.find(q => holds(q.area, x, z)), f = e ? this.of(e.number) : this.owners.get(this.land.at(x, z)?.id ?? -1); return f ? f.name : this.map.name; }
}
