import { describe, expect, test } from 'vitest';
import { cityBlueprint, houseBlueprint, type BigHouseShape } from '../src/world/city-blueprint';
import { buildRoom, type Room } from '../src/world/interior';
import { randomFrom } from '../src/world/types';

/** Find deterministic seeds producing each of the 6 detached villa shapes in `houses.ts`. */
function findHouseSeed(target: BigHouseShape): number {
  const shapes: BigHouseShape[] = ['winged', 'manor', 'castle', 'stacked', 'farmhouse', 'gabledTown'];
  for (let seed = 1; seed < 500; seed++) {
    if (shapes[Math.floor(randomFrom(seed)() * shapes.length)] === target) return seed;
  }
  throw new Error(`No seed found for ${target}`);
}

const makeCityRoom = (
  style: string,
  extStyle: string,
  extSeed: number,
  extW: number,
  extD: number,
  intW: number,
  intD: number,
  extFloors: number,
  floor: number,
  front: number,
  suite?: number,
): Room => ({
  style,
  name: `${extStyle}-${floor}`,
  job: null,
  x0: 0,
  z0: 0,
  x1: intW,
  z1: intD,
  height: floor === 0 ? 3.8 : 3.2,
  front,
  doorX: intW / 2,
  floor,
  floors: extFloors,
  suite,
  extStyle,
  extSeed,
  extW,
  extD,
  extFloors,
  items: [],
  stations: [],
  solids: [],
  partitions: suite ? [[0, front > 0 ? intD - 1.76 : 1.64, intW * 0.44, front > 0 ? intD - 1.64 : 1.76]] : [],
  doorways: suite ? [[intW * 0.44, front > 0 ? intD - 1.76 : 1.64, intW * 0.56, front > 0 ? intD - 1.64 : 1.76]] : [],
});

describe('Phase 2 detached villa blueprints', () => {
  const shapes: BigHouseShape[] = ['winged', 'manor', 'castle', 'stacked', 'farmhouse', 'gabledTown'];

  test('covers all 6 villa shapes with exact architectural traits', () => {
    for (const shape of shapes) {
      const seed = findHouseSeed(shape);
      const g = houseBlueprint(seed, 16, 14, 2, 0, 3.8);
      const u = houseBlueprint(seed, 16, 14, 2, 1, 3.2);
      expect(g.shape).toBe(shape);
      expect(u.shape).toBe(shape);

      if (shape === 'castle') {
        expect(g.turret).toBeDefined();
        expect(['left', 'right']).toContain(g.turret!.side);
      }
      if (shape === 'stacked') {
        expect(g.openings.front.every(o => o.kind === 'glassWall' && o.arch)).toBe(true);
        expect(u.beams).toBeDefined(); // odd floor uses timber accent shell
      }
      if (shape === 'farmhouse') {
        expect(g.beams).toBeDefined();
      }
      if (shape === 'gabledTown') {
        expect(g.balcony).toBeUndefined();
        expect(u.balcony).toBeDefined();
      }
    }
  });

  test('all 6 villa shapes build valid finite geometry on ground and upper floors in both directions', () => {
    for (const shape of shapes) {
      const seed = findHouseSeed(shape);
      for (const floor of [0, 1]) {
        for (const front of [1, -1]) {
          const r = makeCityRoom('home', 'house', seed, 16, 14, 11, 9, 2, floor, front);
          const geo = buildRoom(r).shell.build();
          const pos = geo.attributes.position.array;
          let sum = 0;
          for (let i = 0; i < pos.length; i++) sum += pos[i];
          expect(Number.isFinite(sum), `${shape} f${floor} front=${front}`).toBe(true);
          expect(pos.length, `${shape} should emit shell vertices`).toBeGreaterThan(100);
        }
      }
    }
  });
});

describe('Phase 2 city building & suite blueprints', () => {
  const styles = ['tower', 'apartment', 'hotel', 'civic', 'hospital', 'school', 'mall', 'casino', 'shophouse', 'industrial'] as const;

  test('enforces blind party walls on shophouses, podium/curtain transition on towers, and clerestory on industrial', () => {
    const shop = cityBlueprint('shophouse', 'cafe', 42, 16.2, 12, 3, 0, 3.8)!;
    expect(shop.openings.left).toEqual([]);
    expect(shop.openings.right).toEqual([]);
    expect(shop.openings.front.length).toBeGreaterThan(0);

    const tower0 = cityBlueprint('tower', 'lobby', 17, 22, 18, 12, 0, 4.0)!;
    const tower4 = cityBlueprint('tower', 'office', 17, 22, 18, 12, 4, 3.2)!;
    expect(tower0.openings.front.every(o => o.kind === 'glassWall' && o.arch)).toBe(true);
    expect(tower4.openings.front.every(o => o.kind === 'glassWall' && !o.arch)).toBe(true);
    expect(tower4.frameWidth).toBeLessThan(tower0.frameWidth);

    const factory = cityBlueprint('industrial', 'factory', 99, 26, 16, 2, 0, 5.5)!;
    expect(factory.openings.left).toEqual([]);
    expect(factory.openings.right).toEqual([]);
    expect(factory.openings.front.every(o => o.v0 >= 1.8)).toBe(true);
    expect(factory.beams).toBeUndefined(); // factory shell already draws steel portal frames
  });

  test('derives exterior-matched suite balcony palettes for apartment flats and hotel rooms', () => {
    const flat = cityBlueprint('apartment', 'flat', 12, 24, 14, 5, 2, 3.2)!;
    expect(flat.balcony?.rail).toBe('baluster');
    expect(flat.openings.front).toEqual([]);

    const suite = cityBlueprint('hotel', 'hotelroom', 19, 22, 14, 6, 3, 3.2)!;
    expect(suite.balcony?.rail).toBe('glass');
    expect(suite.balcony?.railColor).toEqual(suite.accentColor);
  });

  test('returns null for roof, corridor, and bar overrides so specialized shells stay intact', () => {
    expect(cityBlueprint('tower', 'roof', 17, 22, 18, 8, 7, 3.2)).toBeNull();
    expect(cityBlueprint('apartment', 'corridor', 12, 24, 14, 5, 2, 3.2)).toBeNull();
    expect(cityBlueprint('shophouse', 'bar', 15, 16, 12, 2, 0, 3.8)).toBeNull();
  });

  test('builds valid finite geometry for every city building style across ground/upper floors and both orientations', () => {
    const roomStyleFor = (s: string, f: number) =>
      s === 'tower' ? (f === 0 ? 'lobby' : 'office')
        : s === 'apartment' ? (f === 0 ? 'lobby' : 'flat')
          : s === 'hotel' ? (f === 0 ? 'hotel' : 'hotelroom')
            : s === 'shophouse' ? 'cafe'
              : s === 'industrial' ? 'factory'
                : s;

    for (const s of styles) {
      for (const floor of [0, 2]) {
        const rs = roomStyleFor(s, floor);
        const suite = rs === 'flat' || rs === 'hotelroom' ? 201 : undefined;
        for (const front of [1, -1]) {
          const r = makeCityRoom(rs, s, 77, 22, 14, suite ? 8.8 : 16, suite ? 10 : 12, 6, floor, front, suite);
          const geo = buildRoom(r).shell.build();
          const pos = geo.attributes.position.array;
          let sum = 0;
          for (let i = 0; i < pos.length; i++) sum += pos[i];
          expect(Number.isFinite(sum), `${s}/${rs} f${floor} front=${front}`).toBe(true);
          expect(pos.length, `${s}/${rs} should emit geometry`).toBeGreaterThan(80);
        }
      }
    }
  });
});

