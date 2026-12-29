import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { floorsOf, LEVELS } from '../src/build/plan';
import type { HomeStyle } from '../src/net/api';
import { GUIDE_OF, GUIDES } from '../src/ui/guides';
import { inline, lasting, pickStyles } from '../src/ui/house';
import { buildLot } from '../src/world/buildings';
import { footprintAt, HOME_NAMES, HOME_SHAPES } from '../src/world/homes';
import { HOME_STYLES } from '../src/world/styles';
import type { BuildingInfo, Lot } from '../src/world/types';

const sql = readFileSync(new URL('../../Database/Migrations/0039_tall_homes_and_speed.sql', import.meta.url), 'utf8'), server = readFileSync(new URL('../../Backend/src/Realm.Api/Tutorials/GuideBook.cs', import.meta.url), 'utf8');
const info = (level: number, build: number, facing: number, target = 0): BuildingInfo => { const i: BuildingInfo = { style: 'cottage', footprint: { x0: 0, z0: 0, x1: 9, z1: 8 }, floors: HOME_SHAPES[level - 1].floors, seed: 7919 * level, facing, level, build, wall: level % 8, roof: level % 4, door: level % 6, fence: 1, target }; return { ...i, footprint: footprintAt(i, level) }; };
const lot = (b: BuildingInfo): Lot => ({ parcelId: '', code: 't', kind: 'home', name: null, number: '1', street: '', zone: '', ward: 0, bounds: { x0: -2, z0: -20, x1: 20, z1: 24 }, building: b });

test('the browser draws every style the server sells, and no other', () => { const sold = [...sql.matchAll(/^ {2}\((\d+), '[^']+', '[^']+', '(?:basic|modern|luxury|special)'/gm)].map(m => +m[1]).sort((a, b) => a - b); expect(sold).toHaveLength(13); expect(sold).toEqual([0, ...Object.keys(HOME_STYLES).map(Number)]); });
test('house levels agree with the drawing board', () => { expect(HOME_SHAPES).toHaveLength(LEVELS); expect(HOME_NAMES).toHaveLength(LEVELS); HOME_SHAPES.forEach((s, k) => expect(s.floors).toBe(floorsOf(k + 1))); });
for (const build of [0, ...Object.keys(HOME_STYLES).map(Number)]) test(`style ${build}: valid geometry with one to five storeys, near and far`, () => {
  const looks = new Set<number>(); for (let level = 1; level <= LEVELS; level++) for (const facing of [1, -1]) for (const near of [true, false]) {
    const b = buildLot(lot(info(level, build, facing)), near), g = b.build(), p = g.attributes.position.array; let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i];
    expect(Number.isFinite(sum), `level ${level} near ${near}`).toBe(true); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.3); expect(g.boundingBox!.max.y, `level ${level}`).toBeGreaterThan(HOME_SHAPES[level - 1].floors * 3); expect(b.triangles).toBeLessThan(near ? 130_000 : 6_000); if (near && facing > 0) looks.add(b.triangles);
  }
  expect(looks.size).toBe(LEVELS);
}, 30_000);
test('styles are found by name without accents, by group, and sorted by price', () => {
  const s = (id: number, name: string, category: HomeStyle['category'], price: number, minLevel = 1): HomeStyle => ({ id, name, about: '', category, price, minutes: 3, minLevel }), list = [s(1, 'Nhà mái Thái', 'basic', 15000), s(2, 'Nhà mái Nhật', 'basic', 18000), s(8, 'Biệt thự châu Âu', 'luxury', 40000, 3)];
  expect(pickStyles(list, 'mai nhat', 'all', 'usual').map(q => q.id)).toEqual([2]); expect(pickStyles(list, '', 'basic', 'dear').map(q => q.id)).toEqual([2, 1]); expect(pickStyles(list, 'xyz', 'all', 'usual')).toEqual([]); expect(pickStyles(list, '', 'all', 'level').at(-1)!.id).toBe(8);
});
test('every guide is known to the server and opens with a page', () => { const codes = [.../Codes = \[([^\]]+)\]/.exec(server)![1].matchAll(/"(\w+)"/g)].map(m => m[1]); expect(GUIDES.map(g => g.code)).toEqual(codes); /* these open with pages of their own */ expect([...Object.values(GUIDE_OF), 'vip', 'park', 'badminton', 'petrol', 'bus', 'flat', 'hotel', 'casino', 'club', 'market', 'garden', 'billiards'].sort()).toEqual([...codes].sort()); for (const g of GUIDES) { expect(g.steps.length).toBeGreaterThan(3); expect(g.steps.length).toBeLessThanOrEqual(30); } });
test('guides point at things that are on the page', () => { const pages = ['build', 'house', 'creator/creator', 'creator/vip'].map(f => readFileSync(new URL(`../src/ui/${f}.tsx`, import.meta.url), 'utf8')).join(''); for (const s of GUIDES.flatMap(g => g.steps)) if (s.at) expect(s.at.startsWith('tab-') ? 'data-coach={`tab-' : s.at, s.at).toSatisfy((a: string) => pages.includes(a)); });
test('time and names read well', () => { expect(lasting(7260)).toBe('2 giờ 1 phút'); expect(lasting(61)).toBe('1 phút 1 giây'); expect(lasting(-3)).toBe('0 giây'); expect(inline('Nhà mái Nhật')).toBe('nhà mái Nhật'); });

  // The dice tray of the casino was called .tray as well and turned every page of the board purple.
  test('the names of the building board are not styled by other pages', async () => {
    const { readdirSync, readFileSync } = await import('node:fs'), ui = new URL('../src/ui/', import.meta.url), own = ['style.css', 'house.css', 'build.css'], bad: string[] = [];
    for (const f of readdirSync(ui, { recursive: true }) as string[]) if (f.endsWith('.css') && !own.includes(f)) for (const m of readFileSync(new URL(f, ui), 'utf8').matchAll(/(?:^|[{},])\s*\.(tray|board|goods|picked|acts|paint-row|swatches|tools-row|styles|offer|levels|townplan|gauge|votes|types)\s*(?=[,{])/gm)) bad.push(`${f}: .${m[1]}`);
    expect(bad).toEqual([]);
  });
