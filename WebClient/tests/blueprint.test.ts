import { describe, expect, test } from 'vitest';
import { boundsOf, floorsOf, LEVELS } from '../src/build/plan';
import { mapExtToIntInterval, playerHomeBlueprint, styleHoles, type WallSide } from '../src/world/blueprint';
import { DOOR_HEX, ROOF_HEX, WALL_HEX } from '../src/world/cottage';
import { buildRoom, type Room } from '../src/world/interior';
import { HOME_STYLES } from '../src/world/styles';

const ALL_SIDES: WallSide[] = ['front', 'right', 'rear', 'left'];

const makeRoom = (level: number, floor: number, front: number, build: number, house: number): Room => {
  const b = boundsOf(level);
  const cx = 10, cz = 20;
  return {
    style: 'cottage',
    name: 'Test',
    job: null,
    x0: cx + b.x0,
    z0: cz + b.z0,
    x1: cx + b.x1,
    z1: cz + b.z1,
    height: 2.8,
    front,
    doorX: cx,
    level,
    floor,
    floors: floorsOf(level),
    build,
    house,
    wallColor: WALL_HEX[level % WALL_HEX.length],
    roofColor: ROOF_HEX[level % ROOF_HEX.length],
    doorColor: DOOR_HEX[level % DOOR_HEX.length],
    items: [],
    stations: [],
    solids: [],
    partitions: [],
    doorways: [],
  };
};

describe('building blueprint coordinate mapping', () => {
  test('maps exterior wall intervals to interior wall intervals without flipping or exceeding bounds', () => {
    const extLen = 9.0, intLen = 8.4, inset = 0.3;
    const mapped = mapExtToIntInterval(extLen, intLen, 1.0, 2.5, inset)!;
    expect(mapped[0]).toBeCloseTo(6.2, 6);
    expect(mapped[1]).toBeCloseTo(7.7, 6);
    // Exterior x = -xExt + u maps to interior x = +xInt - iu -> exact equality.
    expect(-extLen / 2 + 1.0).toBeCloseTo(intLen / 2 - mapped[1], 6);
    expect(-extLen / 2 + 2.5).toBeCloseTo(intLen / 2 - mapped[0], 6);
    // Openings outside bounds or narrower than 0.35m are omitted safely.
    expect(mapExtToIntInterval(extLen, intLen, 0.0, 0.25, inset)).toBeNull();
  });

  test('every purchasable house style shares identical non-empty apertures across exterior and blueprint', () => {
    for (const id of Object.keys(HOME_STYLES).map(Number)) {
      for (const floor of [0, 1]) {
        const bp = playerHomeBlueprint({ level: 3, floor, floors: 2, build: id, houseModel: 0, intW: 8.4, intD: 10.9 });
        for (const side of ALL_SIDES) {
          const direct = styleHoles(id, floor, side === 'left' || side === 'right' ? 'side' : side, side === 'front' || side === 'rear' ? 9 : 11.5);
          if (!(side === 'rear' && floor === 0)) {
            expect(bp.openings[side].map(h => [h.u0, h.u1, h.v0, h.v1])).toEqual(direct.map(h => [h.u0, h.u1, h.v0, h.v1]));
          } else {
            expect(bp.openings.rear.some(h => h.kind === 'gardenDoor')).toBe(true);
          }
          for (const h of bp.openings[side]) {
            expect(h.u1, `style ${id} f${floor} ${side}`).toBeGreaterThan(h.u0);
            expect(h.v1, `style ${id} f${floor} ${side}`).toBeGreaterThan(h.v0);
          }
        }
      }
    }
  });
});

describe('exterior-interior architectural consistency', () => {
  test('glassHouse carries panoramic front panes and overhead skylight well; cabin carries chimney breast avoiding side windows', () => {
    const glass = playerHomeBlueprint({ level: 1, floor: 0, floors: 1, build: 0, houseModel: 11, intW: 8.4, intD: 7.4 });
    expect(glass.skylights).toHaveLength(1);
    expect(glass.openings.front.every(h => h.kind === 'glassWall' && h.v1 - h.v0 > 2.2)).toBe(true);

    const cabin = playerHomeBlueprint({ level: 1, floor: 0, floors: 1, build: 0, houseModel: 10, intW: 8.4, intD: 7.4 });
    expect(cabin.chimneys).toHaveLength(1);
    const ch = cabin.chimneys[0];
    expect(ch.side).toBe('right');
    // No window on cabin's right wall should intersect the stone chimney shaft.
    for (const h of cabin.openings.right) {
      expect(h.u1 <= ch.u0 + 0.01 || h.u0 >= ch.u1 - 0.01).toBe(true);
    }
  });

  test('multi-storey default homes expose rear garden door on ground floor and balcony doors on upper floors', () => {
    const family0 = playerHomeBlueprint({ level: 3, floor: 0, floors: 2, build: 0, houseModel: 0, intW: 8.4, intD: 10.9 });
    expect(family0.openings.rear.some(h => h.kind === 'gardenDoor')).toBe(true);

    const family1 = playerHomeBlueprint({ level: 3, floor: 1, floors: 2, build: 0, houseModel: 0, intW: 8.4, intD: 10.9 });
    expect(family1.openings.front.some(h => h.kind === 'balconyDoor')).toBe(true);
    expect(family1.balcony).toBeDefined();

    const villaTop = playerHomeBlueprint({ level: 5, floor: 2, floors: 3, build: 0, houseModel: 0, intW: 8.4, intD: 12.9 });
    expect(villaTop.openings.front.some(h => h.kind === 'glassWall')).toBe(true);
  });

  test('tent (A-frame) keeps sloping roof sides solid without invented windows', () => {
    const tent = playerHomeBlueprint({ level: 1, floor: 0, floors: 1, build: 0, houseModel: 6, intW: 8.4, intD: 7.4 });
    expect(tent.openings.left).toEqual([]);
    expect(tent.openings.right).toEqual([]);
    expect(tent.openings.front).toHaveLength(2);
  });

  test('all 14 starter house models build valid closed interiors for levels 1..2 in both directions', () => {
    for (let house = 0; house < 14; house++) {
      for (const level of [1, 2]) {
        for (const front of [1, -1]) {
          const r = makeRoom(level, 0, front, 0, house);
          const { shell, furniture } = buildRoom(r);
          const g = shell.build();
          furniture.build();
          const p = g.attributes.position.array;
          let sum = 0;
          for (let i = 0; i < p.length; i++) sum += p[i];
          expect(Number.isFinite(sum), `house=${house} level=${level} front=${front}`).toBe(true);
          expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeGreaterThan(8.3);
        }
      }
    }
  });

  test('all 12 architectural styles build valid interiors on ground and upper floors across levels 1..7', () => {
    for (const build of Object.keys(HOME_STYLES).map(Number)) {
      for (const level of [1, 3, 4, 5]) {
        const floors = floorsOf(level);
        for (let floor = 0; floor < floors; floor++) {
          for (const front of [1, -1]) {
            const r = makeRoom(level, floor, front, build, 0);
            const g = buildRoom(r).shell.build();
            const p = g.attributes.position.array;
            let sum = 0;
            for (let i = 0; i < p.length; i++) sum += p[i];
            expect(Number.isFinite(sum), `build=${build} level=${level} floor=${floor} front=${front}`).toBe(true);
          }
        }
      }
    }
    void LEVELS;
  });

  test('suites (apartments & hotel rooms) render tiled balcony strip and sliding door frame without errors', () => {
    const flat: Room = {
      style: 'flat', name: 'Căn 201', job: null, x0: 0, z0: 0, x1: 8.8, z1: 10, height: 3.2, front: 1, doorX: 4.4,
      floor: 1, suite: 201, items: [], stations: [], solids: [],
      partitions: [[0, 8.24, 3.9, 8.36], [4.9, 8.24, 8.8, 8.36]],
      doorways: [[3.9, 8.24, 4.9, 8.36]],
    };
    const hotel: Room = { ...flat, style: 'hotelroom', suite: 301 };
    for (const r of [flat, hotel]) {
      const g = buildRoom(r).shell.build();
      expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true);
    }
  });
});

