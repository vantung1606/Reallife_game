import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALLS } from '../src/football/ball';
import { BALL, PITCH } from '../src/football/field';
import { thing } from '../src/football/goods';
import { dressedFor, KIT, kitItem, TEAM_HUES } from '../src/football/kit';
import { touch } from '../src/football/dribble';
import { ACT, CONTACT, isFootball, PHASE, RESTART, TOUCH } from '../src/football/protocol';
import { OwnRunner, RUN, run, type Runner, STEP, turnTo } from '../src/football/running';
import { clockOf, overlaps, startsOn } from '../src/ui/football/words';

/** One way of running: start (x z vx vz yaw breath), aim (x z), fast, pace, with the ball, and where it ends after thirty steps. */
type Way = [number[], number[], boolean, number, boolean, number[]];
const file = new URL('./football.json', import.meta.url), order = (o: Record<string, number>) => Object.entries(o).sort((a, b) => a[1] - b[1]).map(e => e[0]);
const numbers = { pitch: { ...PITCH }, ball: BALL, run: { Body: RUN.Body, Jog: RUN.Jog, Sprint: RUN.Sprint, Gain: RUN.Gain, Brake: RUN.Brake }, act: order(ACT), touch: order(TOUCH), contact: order(CONTACT), phase: order(PHASE), restart: [...RESTART] };
const end = ([[x, z, vx, vz, yaw, breath], [ax, az], fast, pace, ball]: Way): number[] => { let r: Runner = { x, z, vx, vz, yaw, breath }; for (let k = 0; k < 30; k++) r = run(r, STEP, { x: ax, z: az }, fast, pace, ball); return [r.x, r.z, r.vx, r.vz, turnTo(0, r.yaw), r.breath].map(v => Math.round(v * 1e4) / 1e4); };
const ways = (): Way[] => Array.from({ length: 48 }, (_, k): Way => { const a = k * 1.7, s = k % 4 * 1.6, w: Way = [[k % 9 - 4, k % 7 - 3, Math.sin(k * 2.3) * s, Math.cos(k * 2.3) * s, turnTo(0, k * 0.9), [1, 0.5, 0.06, 0][k % 4]], k % 8 === 7 ? [0, 0] : [Math.sin(a) * (k % 3 ? 1 : 0.5), Math.cos(a) * (k % 3 ? 1 : 0.5)], k % 2 === 1, k % 5 === 4 ? 0.55 : 1, k % 3 === 2, []]; w[5] = end(w); return w; });
/** One moment with the ball: runner, speed, speed asked for, where they look, ball, its speed (x z each), seconds since the last touch, foot, whether a kick is coming; and the push, or null. */
type Push = [number[], number, number, boolean, number[] | null];
const pushed = ([v, since, foot, calm]: Push) => { const at = (i: number) => ({ x: v[i * 2], z: v[i * 2 + 1] }), p = touch(at(0), at(1), at(2), at(3), at(4), at(5), since, foot, calm, PITCH.Length, PITCH.Width); return p && [p.x, p.z].map(n => Math.round(n * 1e4) / 1e4); };
const pushes = (): Push[] => Array.from({ length: 90 }, (_, k): Push => { const n = (i: number, r: number) => Math.round(Math.sin(k * 12.9898 + i * 78.233) * r * 1e3) / 1e3, yaw = k * 0.8, go = k % 6 === 5 ? 0 : k % 2 ? 5.85 : 3.96, w = yaw + n(1, 1.2), x = k % 11 === 0 ? 19.7 : n(2, 9), z = n(3, 9); const p: Push = [[x, z, Math.sin(yaw) * go, Math.cos(yaw) * go, Math.sin(w) * go, Math.cos(w) * go, Math.sin(w), Math.cos(w), x + n(4, 0.65), z + n(5, 0.65), Math.sin(yaw) * go + n(6, 2), Math.cos(yaw) * go + n(7, 2)], [0.05, 0.15, 0.3, 0.6][k % 4], k % 3 ? 1 : -1, k % 7 === 6, null]; p[4] = pushed(p); return p; });
if (process.env.WRITE_FOOTBALL) writeFileSync(file, JSON.stringify({ ...numbers, ways: ways(), pushes: pushes() }));
const kept = JSON.parse(readFileSync(file, 'utf8')) as typeof numbers & { ways: Way[]; pushes: Push[] }, seed = readFileSync(new URL('../../Database/Seeds/0021_football.sql', import.meta.url), 'utf8');
const goods = [...seed.matchAll(/^\('([a-z_]+)','([a-z]+)'/gm)].map(m => ({ code: m[1], kind: m[2] }));

// FootballTests.cs on the server reads the same file.
describe('what the server and the page share', () => {
  it('has the same measures and words', () => { const { ways: _, pushes: _p, ...rest } = kept; expect(rest).toEqual(numbers); });
  it('runs the same way', () => { expect(kept.ways.length).toBeGreaterThan(40); for (const w of kept.ways) end(w).forEach((v, i) => expect(v).toBeCloseTo(w[5][i], 3)); });
  it('pushes the ball the same way', () => { expect(kept.pushes.filter(p => p[4]).length).toBeGreaterThan(30); for (const p of kept.pushes) { const got = pushed(p); if (!p[4]) expect(got).toBeNull(); else p[4].forEach((v, i) => expect(got![i]).toBeCloseTo(v, 3)); } });
  it('can show everything the shop sells', () => { expect(goods).toHaveLength(20); for (const { code, kind } of goods) expect(kind === 'ball' ? code in BALLS : KIT.has(code) || !!thing(code), code).toBe(true); for (const code of [...KIT.keys(), ...Object.keys(BALLS)]) expect(goods.some(g => g.code === code), code).toBe(true); });
});
describe('kit', () => {
  it('dresses both teams from head to foot, whatever somebody owns', () => { for (let team = 0; team < TEAM_HUES.length; team++) for (const keeper of [false, true]) { const worn = dressedFor([], team, keeper).map(kitItem); expect(worn.every(Boolean)).toBe(true); const slots = worn.map(w => w!.of.slot); expect(new Set(slots).size).toBe(slots.length); for (const s of ['top', 'bottom', 'socks', 'footwear'] as const) expect(slots).toContain(s); expect(slots.includes('gloves')).toBe(keeper); } });
  it('prefers what is owned, but a keeper keeps the keeper shirt', () => { expect(dressedFor(['ao_bong_da', 'giay_futsal'], 2, false)).toEqual(expect.arrayContaining(['ao_bong_da-3', 'giay_futsal-3'])); expect(dressedFor(['ao_bong_da'], 2, true)).toContain('ao_thu_mon-3'); });
});
describe('the own footballer', () => {
  const still = { x: 0, z: 0, pace: 0 }, go = { x: 1, z: 0, pace: 3 };
  it('moves at once and agrees with a server that saw the same', () => {
    let q = 0; const r = new OwnRunner(), sent: { q: number }[] = []; r.begin(); r.update(0.1, go, () => ++q, w => sent.push(w)); expect(sent).toHaveLength(0); r.confirm(0, [0, 0, 0, 0, 0, 1], 0, 0, true); expect(r.ready).toBe(true);
    for (let k = 0; k < 40; k++) r.update(0.025, go, () => ++q, w => sent.push(w)); expect(sent.length).toBe(20); expect(r.view.x).toBeGreaterThan(3); let s: Runner = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, breath: 1 }; for (let k = 0; k < 12; k++) s = run(s, STEP, { x: 1, z: 0 }, true); const was = r.view.x; r.confirm(12, [s.x, s.z, s.vx, s.vz, s.yaw, s.breath], 0, 0, true); expect(r.view.x).toBeCloseTo(was, 6);
  });
  it('takes a correction softly and a jump at once', () => { let q = 0; const r = new OwnRunner(); r.begin(); r.confirm(0, [0, 0, 0, 0, 0, 1], 0, 0, true); r.confirm(0, [1, 0, 0, 0, 0, 1], 0, 0, true); expect(r.view.x).toBeCloseTo(0, 6); for (let k = 0; k < 60; k++) r.update(1 / 60, still, () => ++q, () => {}); expect(r.view.x).toBeCloseTo(1, 2); r.confirm(q, [9, 0, 0, 0, 0, 1], 0, 0, true); expect(r.view.x).toBeCloseTo(9, 6); });
  it('has the ball roll in front, and knows the touches before they happen', () => {
    let q = 0; const r = new OwnRunner(); r.begin(); r.carrying = true; const start = [0, 0, 0, 0, Math.PI / 2, 1], led = [0.45, 0, 0, 0, 9, 1, 0]; r.confirm(0, start, 0, 0, true, led); r.confirm(0, start, 0, 0, true, led); let was = r.led!.x, told = 0, met = 0, far = 0; const gaps: number[] = [];
    for (let k = 0; k < 150; k++) { r.update(1 / 60, go, () => ++q, () => {}); const b = r.led!, v = r.view, gap = b.x - v.x; expect(b.x - was).toBeLessThan(0.16); expect(b.x).toBeGreaterThanOrEqual(was - 1e-6); was = b.x; gaps.push(gap); far = Math.max(far, gap); if (r.steps.some(s => s.in > 0.05 && s.in < 0.2)) told++; if (r.steps.some(s => Math.abs(s.in) < 0.009)) met++; }
    expect(Math.min(...gaps)).toBeGreaterThan(0.29); expect(far).toBeLessThan(0.85); expect(far - Math.min(...gaps)).toBeGreaterThan(0.1); expect(told).toBeGreaterThan(5); expect(met).toBeGreaterThan(1); r.carrying = false; r.confirm(q, start, 0, 0, true, null); expect(r.led).not.toBeNull(); for (let k = 0; k < 30; k++) r.update(1 / 60, still, () => ++q, () => {}); r.confirm(q, start, 0, 0, true, null); expect(r.led).toBeNull();
  });
  it('never leaves the cage', () => { let q = 0; const r = new OwnRunner(); r.begin(); r.confirm(0, [PITCH.FenceX - 1, 0, 6, 0, 0, 1], 0, 0, true); for (let k = 0; k < 90; k++) r.update(1 / 30, go, () => ++q, () => {}); expect(r.view.x).toBeLessThanOrEqual(PITCH.FenceX - RUN.Body + 1e-9); });
});
describe('booking', () => {
  it('offers only half hours that are still to come', () => { const now = new Date(2026, 5, 3, 14, 10), today = startsOn(0, now); expect(today[0]).toEqual(new Date(2026, 5, 3, 14, 30)); expect(today.at(-1)).toEqual(new Date(2026, 5, 3, 23, 30)); expect(startsOn(1, now)).toHaveLength(48); });
  it('knows which times collide', () => { const b = { from: '2026-06-03T10:00:00Z', to: '2026-06-03T11:00:00Z' }, t = (h: number, m = 0) => Date.UTC(2026, 5, 3, h, m); expect(overlaps(b, t(9), t(10))).toBe(false); expect(overlaps(b, t(9, 30), t(10, 30))).toBe(true); expect(overlaps(b, t(10, 15), t(10, 30))).toBe(true); expect(overlaps(b, t(11), t(12))).toBe(false); });
  it('writes the clock', () => { expect([clockOf(180), clockOf(59.2), clockOf(-1)]).toEqual(['3:00', '1:00', '0:00']); });
});
it('tells football from everything else on the line', () => { expect(isFootball({ t: 'fl' })).toBe(true); expect(isFootball({ t: 's' })).toBe(false); });
