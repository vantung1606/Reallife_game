import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { buildMoto, MOTOS } from '../src/world/moto';
import { BIKE_MODELS, BIKE_PHYSICS, BikeRide, stepBike, type BikeState } from '../src/game/bicycle';

const free = (x: number, z: number): [number, number] => [x, z];
const zero = (): BikeState => ({ x: 0, z: 0, yaw: 0, speed: 0, steer: 0, lean: 0, pitch: 0, wheel: 0, crank: 0, braking: false });

describe('bicycle physics', () => {
  it('stays completely stationary with no input', () => {
    let s = zero();
    for (let i = 0; i < 40; i++) s = stepBike(s, { steer: 0, pedal: 0, hand: false }, free);
    expect(s.speed).toBe(0);
    expect(s.z).toBe(0);
    expect(s.wheel).toBe(0);
    expect(s.crank).toBe(0);
  });

  it('accelerates smoothly, caps near top speed, and spins wheels + cranks', () => {
    let s = zero();
    for (let i = 0; i < 200; i++) s = stepBike(s, { steer: 0, pedal: 1, hand: false }, free);
    expect(s.speed).toBeGreaterThan(7.2);
    expect(s.speed).toBeLessThanOrEqual(BIKE_PHYSICS.top + 0.01);
    expect(s.wheel).toBeGreaterThan(150);
    expect(s.crank).toBeGreaterThan(60);
  });

  it('freewheels when coasting (wheels roll, crank stops)', () => {
    let s = zero();
    for (let i = 0; i < 40; i++) s = stepBike(s, { steer: 0, pedal: 1, hand: false }, free);
    const crank = s.crank, wheel = s.wheel, speed = s.speed;
    for (let i = 0; i < 20; i++) s = stepBike(s, { steer: 0, pedal: 0, hand: false }, free);
    expect(s.wheel).toBeGreaterThan(wheel + 1);
    expect(s.crank).toBeCloseTo(crank, 6);
    expect(s.speed).toBeLessThan(speed);
  });

  it('brakes quickly and stops cleanly', () => {
    let s = zero();
    for (let i = 0; i < 40; i++) s = stepBike(s, { steer: 0, pedal: 1, hand: false }, free);
    s = stepBike(s, { steer: 0, pedal: -1, hand: false }, free);
    expect(s.braking).toBe(true);
    for (let i = 0; i < 40; i++) s = stepBike(s, { steer: 0, pedal: 0, hand: true }, free);
    expect(s.speed).toBe(0);
  });

  it('steers left/right with opposite banking lean angles', () => {
    let right = zero(), left = zero();
    for (let i = 0; i < 30; i++) {
      right = stepBike(right, { steer: 1, pedal: 1, hand: false }, free);
      left = stepBike(left, { steer: -1, pedal: 1, hand: false }, free);
    }
    expect(right.yaw).toBeLessThan(-0.3);
    expect(left.yaw).toBeGreaterThan(0.3);
    expect(right.lean * left.lean).toBeLessThan(0);
  });

  it('halts cleanly against a solid wall without passing through', () => {
    let s = zero();
    for (let i = 0; i < 120; i++) {
      s = stepBike(s, { steer: 0, pedal: 1, hand: false }, (x, z, r) => [x, Math.min(z, 5 - r)]);
    }
    expect(s.z).toBeLessThanOrEqual(5);
    expect(s.speed).toBeLessThan(0.01);
  });

  it('reconciles predicted inputs with server confirmation', () => {
    const ride = new BikeRide(zero(), free);
    let seq = 0;
    const sent: number[] = [];
    ride.update(0.25, { steer: 0, pedal: 1, hand: false }, () => ++seq, i => sent.push(i.q));
    expect(sent.length).toBeGreaterThan(0);
    expect(ride.state.z).toBeGreaterThan(0);
    ride.confirm(sent[sent.length - 1], { x: ride.state.x, z: ride.state.z, yaw: ride.state.yaw, speed: ride.state.speed, steer: ride.state.steer });
    expect(ride.corrections).toBe(0);
  });
});


describe('motorbikes', () => {
  const free = (x: number, z: number): [number, number] => [x, z], still: BikeState = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0, lean: 0, pitch: 0, wheel: 0, crank: 0, braking: false };
  it('are faster than bicycles, need no pedalling and stop within a street', () => {
    let last = 8.2; for (const model of BIKE_MODELS.filter(m => m.moto)) { let s = still; for (let i = 0; i < 500; i++) s = stepBike(s, { steer: 0, pedal: 1, hand: false }, free, 1, model); expect(s.speed).toBeGreaterThan(last); expect(s.speed).toBeLessThanOrEqual(model.top); expect(s.crank).toBe(0); last = s.speed; const from = s.z; while (s.speed > 0) s = stepBike(s, { steer: 0, pedal: -1, hand: false }, free, 1, model); expect(s.z - from).toBeLessThan(21); }
  });
  it('are the same models in the same order as on the server', () => {
    const cs = readFileSync(new URL('../../Backend/src/Realm.Domain/Bicycle.cs', import.meta.url), 'utf8'), there = [...cs.matchAll(/new\("(\w+)", ([\d.]+), ([\d.]+)(, true)?\)/g)].map(m => ({ top: +m[2], pull: +m[3], moto: !!m[4] }));
    expect(there).toEqual(BIKE_MODELS); expect([...cs.matchAll(/new\("(moto_\w+)"/g)].map(m => m[1])).toEqual([...MOTOS]);
  });
  it('carry the rider as the bicycles do: hands at the bar, feet on the machine', () => {
    for (const kind of MOTOS) { const rig = buildMoto(kind), at = new Vector3(); rig.update({ steer: 0, lean: 0, pitch: 0, wheel: 0, crank: 0, braking: false, parked: false }); rig.gripWorld(1, at); expect(at.x).toBeCloseTo(0.205, 2); expect(at.y).toBeCloseTo(0.725, 2); rig.pedalLocal(-1, at); expect(at.x).toBeLessThan(0); expect(at.y).toBeGreaterThan(0.1); rig.dispose(); }
  });
});
