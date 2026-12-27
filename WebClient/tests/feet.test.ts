import { readFileSync } from 'node:fs';
import { Group, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type Order, type Play, step as together } from '../src/football/feet';
import { BALL } from '../src/football/field';
import type { Goals } from '../src/football/goal';
import type { Frame, LineUp } from '../src/football/protocol';
import { OwnRunner, type Runner, STEP } from '../src/football/running';
import { MatchView } from '../src/football/view';
import { People } from '../src/people/people';

// What is seen: a whole footballer is posed, picture by picture, and the bones of the feet are measured against the ball.
let people: People; const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => new Proxy({}, { get: (_, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 1 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }) });
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas }); vi.stubGlobal('innerWidth', 1280); vi.stubGlobal('innerHeight', 720); people = await People.load(); });

type Steer = (t: number) => { x: number; z: number; pace: number }; const FPS = 60, DT = 1 / FPS;
interface Picture { t: number; ball: Vector3; toes: [Vector3, Vector3]; ankles: [Vector3, Vector3]; me: { x: number; z: number; yaw: number }; hit: { foot: number; what: number } | null; motion: string }
/** Plays for some seconds against a server that answers late. own: the player is steered here; otherwise somebody else is watched. */
async function film(seconds: number, steer: Steer, orders: [number, Order][], own: boolean, height = 168, lag = 0.06, rough: (n: number) => number = () => 0): Promise<Picture[]> {
  const v = new MatchView(people, {} as Goals, { x: 0, z: 0 }, 0, null as never, new MeshBasicMaterial(), () => {}), look = { gender: 'male' as const, appearance: { 'body.height_cm': height }, items: [] };
  v.setLine({ p: 0, show: false, mode: 'free', free: true, level: 1, minutes: 60, ball: 'bong_tieu_chuan', hues: [0, 1], k: [{ team: 0, role: 4, name: 'K', key: null, number: 9, look, bench: [] }] } as LineUp); for (let i = 0; i < 200 && !v.men[0].ready; i++) await new Promise(r => setTimeout(r, 5)); expect(v.men[0].ready).toBe(true); new Group().add(v.object);
  let r: Runner = { x: -14, z: 0, vx: 0, vz: 0, yaw: Math.PI / 2, breath: 1 }, p: Play = { ball: { x: -13.3, y: BALL, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0 }, has: 0, due: 0, since: 9, foot: -1, want: [0, 0], kicked: 99, swing: null, n: 0, touch: { foot: -1, what: 0 } };
  const o = new OwnRunner(), queue: { at: number; q: number; x: number; z: number; p: number; order?: Order }[] = [], back: { at: number; do: () => void }[] = [], camera = new PerspectiveCamera(), out: Picture[] = [], left = [...orders]; camera.position.set(0, 3, 4); let q = 0, last = 0, next = 0, ticks = 0, came = -9, shown = -9, order: Order | undefined, seen: unknown = null; o.open = true; o.begin(); const launch = o.launch;
  const answer = (now: number) => { const f: Frame = { i: ++ticks, p: 0, k: [Math.round(r.x * 100), Math.round(r.z * 100), Math.round(r.yaw * 100), p.swing ? (p.swing.what === 2 ? 4 : 2) : 0, 1], b: [Math.round(p.ball.x * 100), Math.round(p.ball.y * 100), Math.round(p.ball.z * 100), 0, 0, 0], c: p.has ? 0 : -1, h: 0, l: 9, g: 1, n: 0, d: 0, w: -1, s: [0, 0], o: null, u: [p.n, 0, p.touch.foot, p.touch.what], v: p.swing ? [0, Math.round(Math.max(0, p.swing.in - STEP) * 100), p.swing.foot, p.swing.what === 2 ? 2 : 1, Math.round(p.swing.aim[0] * 100), Math.round(p.swing.aim[1] * 100)] : p.has ? [0, Math.round(Math.max(0, p.due - STEP) * 100), p.foot, 0, 0, 0] : null }, b = p.ball, w = p.swing, s = [r.x, r.z, r.vx, r.vz, r.yaw, r.breath], seq = last, near = { b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.sx, b.sy, b.sz], c: p.has, f: [p.due, p.since, p.foot, ...p.want, p.kicked], w: w && { k: w.what, p: w.power, v: [...w.aim, w.curl, w.in, w.waited, w.foot] } }; /* messages come late now and then, but never out of order */ const when = came = Math.max(came, now + lag / 2 + rough(ticks)); back.push({ at: when, do: () => { v.receive(f, when, true); o.confirm(seq, s, 0, 0, true, near); } }); };
  answer(-lag);
  for (let now = 0; now < seconds; now += DT) {
    while (back.length && back[0].at <= now) back.shift()!.do(); const wish = steer(now); if (left.length && now >= left[0][0]) { const [, k] = left.shift()!; order = { ...k }; o.kick(order); }
    o.update(DT, wish, () => ++q, i => { queue.push({ at: now + lag / 2, ...i, order }); order = undefined; });
    if (now >= next) { next += STEP; const i = queue.length && queue[0].at <= now ? queue.shift()! : null; if (i) last = i.q; const ask = i ? { x: i.x, z: i.z, pace: i.p, order: i.order } : { ...steer(now - lag / 2) }; [r, p] = together(r, p, ask, true, launch); answer(now); }
    const u = o.view; v.settle(DT); v.update(now - v.delay(true), DT, camera, own && o.ready ? { index: 0, x: u.x, z: u.z, yaw: u.yaw, vx: u.vx, vz: u.vz, act: 0, steps: o.steps, ball: o.ball, shot: o.shot, has: (o.play?.has ?? 0) > 0 } : null, 1, false); v.object.updateMatrixWorld(true); if (now < 0.5) { shown = now - v.delay(true); continue; }
    const m = v.men[0], at = (side: 1 | -1, toes: boolean) => m.body.ankle(side, new Vector3(), toes), hits = (v as unknown as { hits: { at: number; foot: number; what: number }[] }).hits, moment = now - v.delay(true), before = shown, hit = own ? (o.steps?.last && o.steps.last.t < DT ? o.steps.last : null) : hits.find(h => h.at <= moment && h.at > before) ?? null; shown = moment;
    out.push({ t: now, ball: v.ball.position.clone(), toes: [at(-1, true), at(1, true)], ankles: [at(-1, false), at(1, false)], me: { x: m.x, z: m.z, yaw: m.yaw }, hit: hit && { foot: hit.foot, what: hit.what }, motion: m.motion });
  }
  v.dispose(); return out;
}
/** Metres between the skin of a foot, from heel to toe tip, and the ball; below 0 the foot is in it. */
function gap(f: Picture, foot: number): number {
  const i = foot > 0 ? 1 : 0, a = f.ankles[i], b = f.toes[i], tip = b.clone().addScaledVector(b.clone().sub(a).normalize(), 0.03), ab = tip.clone().sub(a), t = Math.max(0, Math.min(1, f.ball.clone().sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(f.ball) - BALL - 0.035;
}
const go = (x: number, z = 0, pace = 3) => ({ x, z, pace }), ways: Record<string, Steer> = {
  walks: t => go(0.35, 0, 2 + 0 * t), jogs: () => go(1, 0, 2), sprints: t => (t < 3.6 ? go(1) : go(-1)), zigzags: t => (Math.floor(t / 0.7) % 2 ? go(0.7, 0.7) : go(0.7, -0.7)), 'turns back': t => (Math.floor(t / 1.1) % 2 ? go(-1) : go(1)), 'stops and goes': t => (t % 1.6 < 1 ? go(1) : go(0, 0, 0))
};
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

describe.each([['the own footballer', true], ['somebody else', false]] as const)('%s at the ball', (_, own) => {
  it.each(Object.keys(ways))('%s with a foot at the ball at every touch', async name => {
    for (const tall of [150, 168, 195]) {
      const f = await film(5.5, ways[name], [], own, tall), hits = f.filter(p => p.hit), gaps = hits.map(p => gap(p, p.hit!.foot)); expect(hits.length).toBeGreaterThan(7); expect(middle(gaps)).toBeLessThan(0.05); expect(Math.max(...gaps)).toBeLessThan(0.14); expect(Math.min(...gaps)).toBeGreaterThan(-0.06); if (name !== 'walks') expect(new Set(hits.map(p => p.hit!.foot)).size).toBe(2);
      // It never jumps, and it is not fastened to the player: how far it is from the body changes all the time.
      f.forEach((p, i) => { if (i) expect(p.ball.distanceTo(f[i - 1].ball)).toBeLessThan(0.3); }); const far = f.map(p => Math.hypot(p.ball.x - p.me.x, p.ball.z - p.me.z)); expect(Math.max(...far)).toBeLessThan(0.85); expect(Math.min(...far)).toBeGreaterThan(0.18); if (name !== 'walks') expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(0.05);
    }
  }, 30000);
  it.each([['standing', 0], ['running', 3]] as const)('kicks %s with the foot at the ball in the moment in which it leaves', async (_, pace) => {
    for (const what of [0, 2]) for (const [ax, az] of [[1, 0], [0.8, 0.6], [0.8, -0.6]]) {
      const f = await film(3.2, () => go(pace ? 1 : 0, 0, pace), [[1.6, { what, power: 0.6, aim: [ax, az], curl: 0 }]], own), k = f.findIndex(p => p.hit && p.hit.what > 0); const v = f.map((p, i) => (i ? p.ball.distanceTo(f[i - 1].ball) / DT : 0)), first = v.findIndex((s, i) => s > 8.5 && f[i].t > 1.5);
      expect(k).toBeGreaterThan(20); expect(first).toBeGreaterThanOrEqual(k); expect(first).toBeLessThanOrEqual(k + 2); // the ball leaves with the touch, not before and not after
      const foot = f[k].hit!.foot, i = foot > 0 ? 1 : 0, ahead = f.slice(k - 14, k + 1).map(p => (p.ankles[i].x - p.me.x) * Math.sin(p.me.yaw) + (p.ankles[i].z - p.me.z) * Math.cos(p.me.yaw)); expect(gap(f[k], foot)).toBeLessThan(0.07); expect(gap(f[k], foot)).toBeGreaterThan(-0.06);
      expect(ahead.at(-1)! - Math.min(...ahead)).toBeGreaterThan(what ? 0.4 : 0.3); expect(f[k].motion).toBe((what ? 'shoot' : 'pass') + (foot > 0 ? 'Left' : '')); expect(f[k].t - 1.6).toBeLessThan(own ? 0.26 : 0.45); expect(f[k + 5].motion).toBe(f[k].motion); // and the leg swings on
    }
  }, 60000);
});
it.each([0.02, 0.06, 0.15, 0.3])('a kicked ball flies on evenly when the server is %s s away', async lag => {
  for (const what of [0, 2]) for (const pace of [0, 3]) {
    const f = await film(3.6, () => go(pace ? 1 : 0, 0, pace), [[1.6, { what, power: 0.6, aim: [0.9, 0.4], curl: 0 }]], true, 168, lag), k = f.findIndex(p => p.hit && p.hit.what > 0), v = f.slice(k, k + 72).map((p, i, l) => (i ? p.ball.distanceTo(l[i - 1].ball) / DT : 0)).slice(2), calm = v.map((_, i) => v.slice(Math.max(0, i - 2), i + 3)).map(l => l.reduce((a, b) => a + b) / l.length);
    // It only loses speed, a little at a time: it never hangs in the air and never leaps on.
    for (let i = 6; i < calm.length; i++) { expect(calm[i]).toBeGreaterThan(calm[i - 6] * 0.78); expect(calm[i]).toBeLessThan(calm[i - 6] * 1.3); } expect(Math.min(...calm)).toBeGreaterThan(Math.max(...calm) * 0.5); expect(Math.min(...v)).toBeGreaterThan(5);
  }
}, 60000);
/** How a mobile network delivers: mostly soon, often a little late, sometimes a whole bunch at once. */
const mobile = (n: number) => { const r = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; return n % 37 < 4 ? 0.16 - (n % 37) * 0.03 : r * 0.07; };
it.each([[true, 0.06], [false, 0.06], [true, 0.15], [false, 0.15]] as const)('flies evenly over a mobile network, own kick %s, %s s away', async (own, lag) => {
  for (const what of [0, 2]) for (const start of [3.4, 3.7, 4.2, 4.7]) {
    const f = await film(start + 1.8, t => (t < 1.5 ? go(1, 0, 2) : go(0, 0, 0)), [[start, { what, power: 0.6, aim: [1, 0.1], curl: 0 }]], own, 168, lag, mobile), k = f.findIndex(p => p.hit && p.hit.what > 0), v = f.slice(k + 2, k + 66).map((p, i, l) => (i ? p.ball.distanceTo(l[i - 1].ball) / DT : 0)).slice(1); if (process.env.SHOW) { console.log('V', own, lag, what, v.map(x => x.toFixed(0)).join(' ')); continue; }
    expect(k).toBeGreaterThan(10); expect(Math.min(...v)).toBeGreaterThan(Math.max(...v) * 0.5); for (let i = 3; i < v.length; i++) { expect(v[i]).toBeGreaterThan(v[i - 3] * 0.65); expect(v[i]).toBeLessThan(v[i - 3] * 1.45); }
  }
}, 60000);
