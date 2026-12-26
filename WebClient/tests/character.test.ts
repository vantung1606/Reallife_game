import { readFileSync } from 'node:fs';
import { BufferAttribute } from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { Face, MOODS, type Mood } from '../src/character/face';
import { CharacterPack } from '../src/character/pack';
import { refine, strandDirections, type Surface } from '../src/character/refine';
import { fitGarment, shapeBody } from '../src/character/shape';

let pack: CharacterPack;
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); pack = await CharacterPack.load(); });

const s = Math.SQRT1_2, ridge = (): Surface => ({ position: Float32Array.from([-1, 0, 0, 1, 0, 0, 0, 0, 1]), normal: Float32Array.from([-s, s, 0, s, s, 0, 0, 1, 0]), uv: Float32Array.from([0, 0, 1, 0, 0, 1]), joints: Uint8Array.from([1, 2, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0]), weights: Uint8Array.from([200, 55, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]), index: Uint16Array.from([0, 1, 2]) });
test('refining splits triangles, rounds edges and keeps weights whole', () => {
  const before = ridge(), after = refine(before); expect(after.index.length).toBe(12); expect(after.position.length).toBe(18); expect([...after.position.slice(0, 9)]).toEqual([...before.position]);
  expect(after.position[3 * 3 + 1]).toBeGreaterThan(0.2);   // the edge between two outward-leaning normals bulges upwards
  for (let v = 0; v < 6; v++) expect(after.weights.slice(v * 4, v * 4 + 4).reduce((a, b) => a + b)).toBe(255);
});
test('hair strands follow the texture upwards', () => { const d = strandDirections(ridge()); expect(d[2]).toBeCloseTo(s, 3); expect(d[0]).toBeCloseTo(s, 3); });

test('every expression moves the face and nothing below the throat', () => {
  const base = pack.view<Float32Array>(pack.info.genders.female.base);
  for (const [name, m] of Object.entries(pack.info.expressions)) { const moved = [...pack.view<Uint16Array>(m.index)]; expect(moved.length, name).toBeGreaterThan(50); expect(Math.min(...moved.map(v => base[v * 3 + 1])) - pack.info.faceRise, name).toBeGreaterThan(5); }
});
test('a mood changes the face, eyelids close in sleep, and calm restores it', () => {
  const position = new BufferAttribute(new Float32Array(pack.body.source.length * 3), 3), normal = new BufferAttribute(new Float32Array(pack.body.source.length * 3), 3), base = pack.view<Float32Array>(pack.info.genders.female.base);
  pack.body.source.forEach((v, i) => { for (let k = 0; k < 3; k++) (position.array as Float32Array)[i * 3 + k] = base[v * 3 + k]; });
  const face = new Face(pack, 1), rest = (position.array as Float32Array).slice(), away = () => (position.array as Float32Array).reduce((m, v, i) => Math.max(m, Math.abs(v - rest[i])), 0); face.attach('body', pack.body, position, normal);
  const size = new Map<Mood, number>(); for (const mood of Object.keys(MOODS) as Mood[]) { face.mood = mood; face.settle(); size.set(mood, away()); }
  for (const mood of ['laugh', 'sad', 'surprised', 'angry', 'asleep'] as Mood[]) expect(size.get(mood), mood).toBeGreaterThan(0.05); expect(size.get('calm')).toBeLessThan(0.05);
  face.mood = 'calm'; for (let i = 0; i < 400; i++) face.update(0.05); expect(away()).toBeLessThan(0.3);
});
test('teeth and lashes follow the shaped head for thin and heavy people', () => {
  for (const kg of [45, 110]) { const { positions } = shapeBody(pack, 'female', { 'body.height_cm': 165, 'body.weight_kg': kg }); let top = -1e9; for (const v of pack.body.source) top = Math.max(top, positions[v * 3 + 1]); for (const part of ['teeth', 'lashes', 'eyes']) { const p = fitGarment(pack.garment(part)!, positions); let y = 0; for (let i = 1; i < p.length; i += 3) y += p[i] / (p.length / 3); expect(top - y, part).toBeGreaterThan(0.8); expect(top - y, part).toBeLessThan(2.3); } }
});
test('all motions the game uses exist', () => { for (const m of ['idle', 'walk', 'walkF', 'jog', 'sprint', 'sit', 'sleep', 'getUp', 'openDoor', 'drive', 'carry', 'use']) expect(pack.loops.has(m), m).toBe(true); });
