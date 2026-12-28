import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockOf, cellAt, type FarmMap, type FarmPlot, Land, middleOf } from '../src/farm/ground';
import { FARM_CROPS, frameShape, harvestShape, highOf, plantShape, sizeAt, soilShape } from '../src/farm/models';
import { type CellState, type FarmCropInfo, lookAt, needsOf, STAGES, stageOf } from '../src/farm/plant';
import { WORK_KINDS, workShape, workWalls } from '../src/farm/works';
import { lasting } from '../src/ui/farm/words';

interface Case { crop: FarmCropInfo; plant: CellState; at: number; grown: number; health: number; weeds: boolean; bugs: boolean; stage: number; yield: number; quality: number }
const cases = JSON.parse(readFileSync(new URL('./farm.json', import.meta.url), 'utf8')) as Case[], plot = (id: number, estate: number, x0: number, z0: number, w: number, d: number): FarmPlot => ({ id, estate, kind: '', zone: '', area: { x0, z0, x1: x0 + w, z1: z0 + d } });

describe('a plant on a farm', () => {
  it('grows by the same rules as on the server', () => {
    expect(cases).toHaveLength(80); for (const c of cases) { const v = lookAt(c.plant, c.crop, c.at)!; expect(Math.abs(v.part - Math.min(1, c.grown / c.crop.seconds)), JSON.stringify(c)).toBeLessThan(1e-4); expect(Math.abs(v.health - c.health), JSON.stringify(c)).toBeLessThan(0.02); expect([v.weeds, v.bugs, v.stage, v.yields, v.quality]).toEqual([c.weeds, c.bugs, c.stage, c.yield, c.quality]); }
  });
  it('says what it needs, trouble before water', () => {
    const crop = cases[0].crop, at = (grown: number, wet: number, care: number): CellState => [0, 2, crop.code, grown, 90, 0, wet, 0, care, 0, 0, 1]; expect(needsOf(0, null)).toBe('clear'); expect(needsOf(1, null)).toBe('till'); expect(needsOf(2, null)).toBe('sow'); expect(needsOf(3, null)).toBe('clear');
    expect(needsOf(2, lookAt(at(10, 0, 0), crop, 0))).toBe('water'); expect(needsOf(2, lookAt(at(10, 4e5, 0), crop, 0))).toBe(null); expect(needsOf(2, lookAt(at(400, 0, 0), crop, 0))).toBe('weed'); expect(needsOf(2, lookAt(at(700, 0, 1), crop, 0))).toBe('cure'); expect(needsOf(2, lookAt(at(1000, 0, 0), crop, 0))).toBe('pick'); expect(lookAt([1, 0], crop, 0)).toBe(null);
  });
  it('passes eight stages', () => { expect(STAGES.map(s => stageOf(s))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); expect(stageOf(0.999)).toBe(6); });
  it('tells times in words', () => { expect([lasting(12), lasting(240), lasting(5400), lasting(172800), lasting(90000)]).toEqual(['12 giây', '4 phút', '1 giờ 30 phút', '2 ngày', '1 ngày 1 giờ']); });
});

describe('the shapes of the crops', () => {
  const faces = (g: { index: { count: number } | null }) => g.index!.count / 3;
  it('are twenty kinds with eight shapes of their own, lighter from far away', () => {
    expect(FARM_CROPS).toHaveLength(20); const seen = new Set<string>();
    for (const code of FARM_CROPS) { expect(faces(harvestShape(code)), code).toBeGreaterThan(40); for (let n = 0; n < 8; n++) { const [near, mid, far] = ([0, 1, 2] as const).map(d => plantShape(code, n, d)); if (n) seen.add(`${faces(near)} ${near.boundingBox!.max.y.toFixed(4)} ${near.boundingBox!.max.x.toFixed(4)}`); expect(faces(near), `${code} ${n}`).toBeLessThan(12000); expect(faces(mid), `${code} ${n}`).toBeLessThan(4000); expect(faces(far), `${code} ${n}`).toBeLessThan(2000); if (n > 2) expect(faces(near)).toBeGreaterThan(faces(far)); for (const g of [near, mid, far]) { const b = g.boundingBox!; expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), `${code} ${n}`).toBeLessThan(1.5); } expect(near.attributes.position.array.every(Number.isFinite), `${code} ${n}`).toBe(true); } }
    // No plant is another one, or an earlier stage of itself, in other colours or sizes.
    expect(seen.size).toBeGreaterThan(20 * 6);
  });
  it('grow without a jump in height from one shape to the next', () => { for (const code of FARM_CROPS) for (let n = 0; n < 6; n++) { const before = highOf(code, n) * sizeAt(code, n, 1), after = highOf(code, n + 1) * sizeAt(code, n + 1, 0); expect(after / before, `${code} ${n}`).toBeCloseTo(1, 5); } });
  it('stand on soil of four kinds, some with stakes', () => { for (const k of [0, 1, 2, 3] as const) for (const d of [0, 1, 2] as const) expect(faces(soilShape(k, true, d))).toBeGreaterThan(1); expect(FARM_CROPS.filter(c => frameShape(c, 0)).sort()).toEqual(['ca_chua', 'dau_tay', 'dua_leo', 'ho_tieu', 'nhan_sam', 'nho', 'thanh_long']); });
});

describe('the land', () => {
  const map = { cell: 2.5, reach: 1.1, plots: [plot(0, 0, 0, 0, 10, 10), plot(1, 0, 12, 0, 15, 10)] } as unknown as FarmMap, land = new Land(map);
  it('is found by place', () => { const [a, b] = map.plots; for (let k = 0; k < 24; k++) { const m = middleOf(b, k, 2.5); expect(cellAt(b, m.x, m.z, 2.5)).toBe(k); expect(land.before(m.x, m.z - 1.1, 0)).toEqual({ plot: b, cell: k }); } expect(land.at(11, 5)).toBe(null); expect(land.before(5, 9.5, 0)).toEqual({ plot: a, cell: 14 }); expect(land.before(50, 50, 0)).toBe(null); });
  it('has room for a building only where all of it fits', () => { const a = map.plots[0]; expect(blockOf(a, 5, 2, 2, 2.5)).toEqual([5, 6, 9, 10]); expect(blockOf(a, 3, 2, 1, 2.5)).toBe(null); expect(blockOf(a, 12, 1, 2, 2.5)).toBe(null); });
  it('lets people into a greenhouse but not through a barn', () => { const w = (kind: string) => ({ id: '', kind, level: 1, plot: 0, cell: 0, ready: 0 }); expect(workWalls(map.plots[0], w('nha_kho'), 2.5)).toEqual([{ x0: 0.2, z0: 0.2, x1: 7.3, z1: 4.8 }]); const glass = workWalls(map.plots[0], w('nha_kinh'), 2.5); expect(glass).toHaveLength(6); expect(glass.some(r => 5 > r.x0 && 5 < r.x1 && r.z0 < 0.2 && r.z1 < 0.5)).toBe(false); expect(workWalls(map.plots[0], w('bu_nhin'), 2.5)).toEqual([]); });
  it('has a model for every building and level', () => { for (const k of WORK_KINDS) for (const l of [1, 2, 3]) { const g = workShape(k, l)!; expect(g.index!.count / 3, k).toBeGreaterThan(100); expect(g.index!.count / 3, k).toBeLessThan(9000); } });
});
