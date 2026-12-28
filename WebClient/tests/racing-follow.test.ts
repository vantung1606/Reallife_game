import { describe, expect, it } from 'vitest';
import { type Fix, Follower, RaceClock, TICK } from '../src/racing/follow';

/** A car in a bend that brakes and speeds up again. */
const drive = (n: number) => { const out: Fix[] = []; let x = 0, z = 0, yaw = 0, v = 30; for (let i = 0; i < n * 10; i++) { if (i % 10 === 0) out.push({ at: i / 10 * TICK, x, z, y: 0, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v }); const t = i / 10 * TICK, dt = TICK / 10; v += (Math.sin(t * 1.3) * 9) * dt; yaw += Math.sin(t * 0.9) * 0.7 * dt; x += Math.sin(yaw) * v * dt; z += Math.cos(yaw) * v * dt; } return out; };
let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

describe('cars of other drivers', () => {
  it.each([[0.1, 'ahead of the last report, as beside the own car'], [-0.2, 'behind it, as from the stands']] as const)('move evenly though messages come late, %d s (%s)', ahead => {
    const fixes = drive(400), clock = new RaceClock(), f = new Follower(), off = { x: 0, z: 0 }, post = fixes.map((q, i) => ({ q, i, come: q.at + 0.04 + random() * 0.05 })); for (let i = 1; i < post.length; i++) post[i].come = Math.max(post[i].come, post[i - 1].come); let next = 0, was: { x: number; z: number } | null = null, worst = 0, back = 0, far = 0;
    for (let k = 0; k < 1100; k++) {
      const now = k / 60; while (post[next]?.come <= now) { const p = post[next++], T = clock.time(p.come) + ahead, old = f.last && f.at(T); clock.hear(p.i, p.come); f.add(p.q); if (old) { const g = f.at(clock.time(p.come) + ahead); off.x += old.x - g.x; off.z += old.z - g.z; } }
      if (!f.last) continue; const g = f.at(clock.time(now) + ahead); off.x *= Math.exp(-6 / 60); off.z *= Math.exp(-6 / 60); const at = { x: g.x + off.x, z: g.z + off.z }; if (was && now > 2) { const step = Math.hypot(at.x - was.x, at.z - was.z) * 60, v = Math.hypot(g.vx, g.vz); worst = Math.max(worst, Math.abs(step - v)); if ((at.x - was.x) * g.vx + (at.z - was.z) * g.vz < 0) back++; far = Math.max(far, Math.hypot(off.x, off.z)); } was = at;
    }
    expect(back).toBe(0); expect(worst).toBeLessThan(3); expect(far).toBeLessThan(1);
  });
  it('do not run away when nothing is heard any more, and are put down at once after a reset', () => { const f = new Follower(); for (const q of drive(20)) f.add(q); const l = f.last!; expect(f.at(l.at + 9).x).toBeCloseTo(f.at(l.at + 0.42).x, 6); f.add({ ...l, at: l.at + TICK, x: l.x + 200, vx: 0, vz: 0 }); expect(f.at(l.at + TICK).x).toBeCloseTo(l.x + 200, 6); expect(f.at(l.at).x).toBeCloseTo(l.x + 200, 6); });
  it('leave out old news', () => { const f = new Follower(), [a, b] = drive(2); f.add(b); f.add(a); expect(f.last).toBe(b); });
});
describe('the clock of a race', () => { it('runs evenly though the news come late, and starts again after a long pause', () => { const c = new RaceClock(); let was = 0; for (let i = 0; i < 400; i++) { const now = i * TICK + 5 + random() * 0.08; c.hear(i, now); const t = c.time(i * TICK + 5.2); if (i > 100) expect(Math.abs(t - was - TICK)).toBeLessThan(0.011); was = t; } c.hear(400, 30); expect(c.time(30)).toBeCloseTo(400 * TICK, 6); }); });
