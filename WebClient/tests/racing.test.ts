import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Body, type CarSpec, FLAG, STATE, STEPS } from '../src/racing/physics';
import { Track, type TrackData } from '../src/racing/track';

interface Run { track: number; car: CarSpec; along: number; off: number; wet: number; inputs: number[][]; states: number[][] }
const file = JSON.parse(readFileSync(new URL('./racing.json', import.meta.url), 'utf8')) as { tracks: TrackData[]; runs: Run[]; clash: number[][] };
const start = (t: Track, r: { car: CarSpec; along: number; off: number }) => { const b = new Body(r.car), p = t.place(r.along, r.off); b.x = p.x; b.z = p.z; b.yaw = p.yaw; b.near = p.near; b.boost = r.car.nitro; b.y = t.height(r.along, r.off); return b; };

describe('racing cars', () => {
  it.each(file.runs.map((r, i) => [i, r] as const))('drive as on the server, run %i', (_, r) => {
    const t = new Track(file.tracks[r.track]), b = start(t, r);
    r.inputs.forEach(([steer, gas, brake, flags], k) => { for (let s = 0; s < STEPS; s++) b.step({ steer, gas, brake, flags: s ? flags & ~(FLAG.Up | FLAG.Down) : flags }, t, r.wet); if (k % 16 === 15) { const want = r.states[(k - 15) / 16], rests = b.speed < 0.12; /* a car that comes to rest does so one step earlier or later */ b.numbers.forEach((v, j) => expect(Math.abs(v - want[j]), `${STATE[j]} after ${k + 1}`).toBeLessThan(j === 11 ? rests ? 1 : 0.05 : rests && j > 2 ? 0.12 : 2e-3)); } });
  });
  it('push each other as on the server', () => {
    const [kite, bao] = [file.runs[8].car, file.runs[1].car], p = new Body(kite), q = new Body(bao); Object.assign(p, { yaw: 0.1, vx: 2, vz: 25, spin: 0.3 }); Object.assign(q, { x: 1.2, z: 3.3, yaw: 0.4, vz: 9 }); expect(Body.clash(p, q)).toBe(true);
    [p, q].forEach((b, i) => [b.x, b.z, b.vx, b.vz, b.spin].forEach((v, j) => expect(v).toBeCloseTo(file.clash[i][j], 4)));
  });
});
