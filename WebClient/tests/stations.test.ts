import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { atPump, busPlanting, driveways, farStop, keepClear, petrolPlanting, stationAt, stationHeight, waitFor, waitingBuses } from '../src/stations/plan';
import type { WorldMap } from '../src/world/types';

const raw = JSON.parse(gunzipSync(readFileSync(new URL('./city.json.gz', import.meta.url))).toString()), map: WorldMap = raw.map, petrol = map.petrol!, bus = map.bus!;
test('a car beside a pump can fill up, one on the way in cannot', () => { for (const [x, z] of petrol.pumps) for (const s of [-2.1, 2.1]) expect(atPump(petrol, x, z + s)).toBe(true); expect(atPump(petrol, petrol.drives[0], petrol.bounds.z1)).toBe(false); expect(atPump(undefined, 0, 0)).toBe(false); });
test('buses come every so often, at both ends alike', () => { for (const l of bus.lines) for (let t = 1.8e9; t < 1.8e9 + 90; t += 1.3) { const w = waitFor(l, bus.every, t); expect(w).toBeGreaterThan(0); expect(w).toBeLessThanOrEqual(bus.every); expect((t + w) % bus.every).toBeCloseTo(l.offset, 3); } });
test('every bay, counter and far stop is found where the server put it', () => { for (const s of bus.stations) expect(stationAt(bus, s.x, s.z)).toBeTruthy(); for (const l of bus.lines) { expect(farStop(bus, l.x + 1.3, l.z)).toBe(l); expect(waitingBuses(bus).some(w => w[0] === l.bay)).toBe(true); } expect(farStop(bus, 517, 145)).toBeUndefined(); });
test('the ways in are paved and nothing is planted on them', () => {
  for (const s of [petrol, bus]) { expect(stationHeight([petrol, bus], (s.bounds.x0 + s.bounds.x1) / 2, (s.bounds.z0 + s.bounds.z1) / 2)).toBeGreaterThan(0); for (const d of driveways(s)) { expect(d.z1).toBeGreaterThan(d.z0); expect(keepClear(petrol, bus).some(r => r.x0 < d.x0 && r.x1 > d.x1 && r.z0 < d.z0 && r.z1 > d.z1)).toBe(true); } }
  for (const [plan, s] of [[petrolPlanting(petrol), petrol], [busPlanting(bus), bus]] as const) for (const t of [...plan.trees, ...plan.benches, ...plan.lamps]) expect(map.walls.every(w => t.x < w.x0 - 0.1 || t.x > w.x1 + 0.1 || t.z < w.z0 - 0.1 || t.z > w.z1 + 0.1), `${s.name} ${t.x} ${t.z}`).toBe(true);
});
