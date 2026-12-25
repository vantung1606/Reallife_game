import { expect, test } from 'vitest';
import land from './land.json';
import { BUILDING_TYPES, costOf, jobsOf, minutesOf, peopleOf, problemOf, typeOf } from '../src/city/rules';

test('the building types are those both sides agreed on', () => {
  expect(BUILDING_TYPES.map(t => t.code)).toEqual(land.types.map(t => t.code)); for (const t of land.types) expect(typeOf(t.code)).toMatchObject(t);
});
test('plans are judged and priced as on the server', () => {
  for (const c of land.cases) {
    const [x0, z0, x1, z1] = c.at, [a, b, d, e] = c.bounds, [code, maxFloors, coverage] = c.zone as [string, number, number], f = { x0, z0, x1, z1 }, t = typeOf(c.type)!;
    expect(problemOf({ bounds: { x0: a, z0: b, x1: d, z1: e }, facing: c.facing, street: c.street }, { code, maxFloors, coverage }, t, f, c.floors), JSON.stringify(c)).toBe(c.problem);
    expect([costOf(t, f, c.floors), minutesOf(f, c.floors), peopleOf(t, f, c.floors), jobsOf(t, f, c.floors)]).toEqual([c.cost, c.minutes, c.people, c.jobs]);
  }
});
