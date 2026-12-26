import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Face, MOODS, type Mood } from '../src/people/face';
import { joinNeck } from '../src/people/join';
import { People } from '../src/people/library';
import { faceFor, facesOf, FREE, numberOf, outfitFor, sizeOf, type CharacterLook } from '../src/people/look';

let people: People; const seed = readFileSync('../Database/Seeds/0016_people_from_photographs.sql', 'utf8');
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); people = await People.load(); });
const look = (more: Partial<CharacterLook> = {}): CharacterLook => ({ gender: 'female', appearance: { 'body.height_cm': 160, 'body.weight_kg': 52 }, items: [], ...more });

describe('looks', () => {
  it('the wardrobe and the database know the same outfits', () => {
    const rows = [...seed.matchAll(/^\('(fit_\w+)','dress','([^']+)',(\d+),(true|false),'final'\)/gm)]; expect(rows.map(r => r[1]).sort()).toEqual(people.clothes.map(c => c.code).sort());
    for (const r of rows) { const c = people.clothes.find(p => p.code === r[1])!; expect(r[2], c.code).toBe(c.name); expect(r[4] === 'true', c.code).toBe(FREE.has(c.group)); expect(+r[3]).toBeGreaterThan(0); }
  });
  it('a chosen face and outfit are kept, also in another colour', () => {
    const men = facesOf(people.all, 'm'); expect(faceFor(people.all, look({ gender: 'male', appearance: { 'face.person': 3 } }))).toBe(men[2]);
    const worn = outfitFor(people.all, look({ items: ['fit_f10_navy'] })); expect(worn.model.id).toBe('f10'); expect(worn.tint).toMatch(/^#/); expect(outfitFor(people.all, look({ items: ['fit_f10'] })).tint).toBeNull();
    expect(outfitFor(people.all, look({ gender: 'male', items: ['fit_f10'] })).model.sex).toBe('m');
  });
  it('people from before always look the same, dress alike and differ from each other', () => {
    const crowd = Array.from({ length: 300 }, (_, i) => look({ gender: i % 2 ? 'male' : 'female', appearance: { 'body.height_cm': 150 + i % 37, 'body.weight_kg': 45 + i % 31, 'hair.style': i % 11 }, items: ['top_tee_white', 'bottom_jeans'] })), who = crowd.map(l => `${faceFor(people.all, l).id}:${outfitFor(people.all, l).model.id}:${outfitFor(people.all, l).tint}`);
    expect(crowd.map(l => `${faceFor(people.all, l).id}:${outfitFor(people.all, l).model.id}:${outfitFor(people.all, l).tint}`)).toEqual(who); expect(new Set(who).size).toBeGreaterThan(150);
    for (const l of crowd) expect(FREE.has(outfitFor(people.all, l).model.wear!.kind)).toBe(true); expect(outfitFor(people.all, look({ gender: 'male', items: ['top_suit', 'bottom_suit'] })).model.wear!.kind).toBe('suit');
    for (const age of [0.1, 0.5, 0.9]) expect(faceFor(people.all, look({ gender: 'male', appearance: { 'skin.ageing': age } })).face!.age).toBe(age > 0.8 ? 'old' : age > 0.4 ? 'grown' : 'young');
  });
  it('numbers of texts are spread evenly', () => { const n = Array.from({ length: 1000 }, (_, i) => numberOf(`x${i}`)); expect(Math.min(...n)).toBeLessThan(0.02); expect(Math.max(...n)).toBeGreaterThan(0.98); expect(n.reduce((a, b) => a + b) / 1000).toBeCloseTo(0.5, 1); });
  it('height scales everything, weight only the width, within limits', () => { const thin = sizeOf(look({ appearance: { 'body.height_cm': 160, 'body.weight_kg': 42 } })), heavy = sizeOf(look({ appearance: { 'body.height_cm': 160, 'body.weight_kg': 120 } })); expect(thin.tall).toBe(heavy.tall); expect(heavy.wide / heavy.tall).toBeCloseTo(1.13); expect(thin.wide / thin.tall).toBeGreaterThan(0.94); });
});

describe('shapes', () => {
  it('every person is complete: points, bones, three levels and a face that moves', async () => {
    const kept = [0, 1, 2, 5, 6, 7, 10, 11, 12, 13];   // bones that must have a place of their own are the ones that carry skin
    for (const m of people.all) for (const part of ['head', 'body'] as const) {
      const levels = part === 'head' ? await people.head(m.id, m.id) : await people.body(m.id), g = levels[0], n = g.getAttribute('position').count, joints = g.getAttribute('skinIndex').array, weights = g.getAttribute('skinWeight').array; expect(levels.length).toBe(3); expect(kept.length).toBe(10);
      for (let v = 0; v < n; v++) { let sum = 0; for (let j = 0; j < 4; j++) { const w = weights[v * 4 + j]; sum += w; if (w && !(m.bones[joints[v * 4 + j]] || /^lowerarm02/.test(people.info.bones[joints[v * 4 + j]].name))) throw new Error(`${m.id} ${part}: bone ${joints[v * 4 + j]} has no place`); } if (sum !== 255) throw new Error(`${m.id} ${part}: weights ${sum}`); }
      const sizes = levels.map(l => l.index!.count / 3); expect(sizes[0]).toBeGreaterThan(sizes[1]); expect(sizes[1]).toBeGreaterThan(sizes[2]); for (const l of levels) expect(Math.max(...l.index!.array)).toBeLessThan(n);
      if (part === 'head') { expect(g.morphAttributes.position!.length).toBe(people.expressions.length); expect(levels[1].morphAttributes.position).toBeUndefined(); for (const [i, d] of g.morphAttributes.position!.entries()) { const far = Math.max(...(d.array as Float32Array).map(Math.abs)); expect(far, `${m.id} ${people.expressions[i]}`).toBeGreaterThan(0.0005); expect(far, `${m.id} ${people.expressions[i]}`).toBeLessThan(0.06); } }
    }
  }, 30_000);
  it('a neck closes with the collar of every other body of the same sex, and the face stays as it is', async () => {
    for (const sex of ['f', 'm'] as const) { const all = people.all.filter(m => m.sex === sex), a = all[0], own = (await people.head(a.id, a.id))[0].getAttribute('position').array as Float32Array;
      for (const b of all.slice(1)) { const p = joinNeck(own, a.ring, b.ring), mid = [0, 2].map(k => b.ring.reduce((s, r) => s + r[k], 0) / b.ring.length), turn = (r: readonly number[]) => Math.atan2(r[0] - mid[0], r[2] - mid[1]), line = [...b.ring].sort((r, s) => turn(r) - turn(s)); let worst = 0; for (const q of a.ring) { let v = -1, near = 1; for (let i = 0; i < own.length; i += 3) { const d = Math.hypot(own[i] - q[0], own[i + 1] - q[1], own[i + 2] - q[2]); if (d < near) { near = d; v = i; } } let gap = 1; for (let k = 0; k < line.length; k++) { const s = line[k], e = line[(k + 1) % line.length]; for (let t = 0; t <= 1; t += 0.1) gap = Math.min(gap, Math.hypot(p[v] - s[0] - (e[0] - s[0]) * t, p[v + 1] - s[1] - (e[1] - s[1]) * t, p[v + 2] - s[2] - (e[2] - s[2]) * t)); } worst = Math.max(worst, gap); } expect(worst, `${a.id} on ${b.id}`).toBeLessThan(0.02); let top = 0; for (let i = 1; i < own.length; i += 3) if (own[i] > a.bones[8]![1] + 0.06) top = Math.max(top, Math.abs(own[i] - p[i])); expect(top).toBe(0); } }
  }, 30_000);
});

describe('faces and motions', () => {
  it('a mood shows at once when asked, eyelids close in sleep, and calm comes back', () => {
    const f = new Face(people.expressions), s: number[] = [], at = (name: string) => s[people.expressions.indexOf(name)]; for (const mood of Object.keys(MOODS) as Mood[]) { f.mood = mood; f.settle(); f.write(s); expect(s.length).toBe(people.expressions.length); if (mood === 'asleep') expect(at('blinkL')).toBe(1); if (mood === 'laugh') expect(at('smile')).toBeGreaterThan(0.5); }
    f.mood = 'calm'; for (let i = 0; i < 200; i++) f.update(0.02); f.write(s); expect(at('frown')).toBe(0); expect(at('smile')).toBeCloseTo(0.1, 1);
  });
  it('all motions the game uses exist', () => { for (const m of ['idle', 'walk', 'walkF', 'jog', 'sprint', 'sit', 'sleep', 'getUp', 'openDoor', 'drive', 'carry', 'use', 'jump']) expect(people.loops.has(m), m).toBe(true); expect(people.duration('walk')).toBeGreaterThan(0.5); });
});
