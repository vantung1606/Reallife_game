import { readFileSync } from 'node:fs';
import { beforeAll, expect, test, vi } from 'vitest';
import { CharacterPack } from '../src/character/pack';
import { fitGarment, shapeBody } from '../src/character/shape';
import { putOn } from '../src/ui/creator';
import { BUILDS, FACE_NAMES, HAIR_NAMES } from '../src/ui/labels';

let pack: CharacterPack; const seed = readFileSync('../Database/Seeds/0014_people_and_clothes.sql', 'utf8');
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); pack = await CharacterPack.load(); });

test('the shop of shapes and the database know the same clothes', () => {
  const rows = [...seed.matchAll(/^\('((?:top|bottom|dress|shoes|hat)_\w+)','(\w+)','([^']+)',(\d+),true,'final'\)/gm)], fresh = pack.info.clothes.filter(c => c.shape);
  expect(rows.map(r => `${r[1]} ${r[2]} ${r[3]}`).sort()).toEqual(fresh.map(c => `${c.code} ${c.slot} ${c.name}`).sort()); for (const r of rows) expect(+r[4]).toBeGreaterThan(0);
  const all = new Set(pack.info.clothes.map(c => c.code)); for (const [, code] of seed.matchAll(/'((?:top|bottom|dress|shoes|hat)_\w+)'/g)) expect(all.has(code), code).toBe(true);
});
test('everything to wear has a shape that can be fetched', async () => { const codes = [...pack.info.clothes.map(c => c.code), ...pack.info.hair.filter(Boolean).map(h => `hair_${h}`)]; await pack.need(codes); for (const c of codes) expect(pack.garment(c)?.offsets.length, c).toBeGreaterThan(100); expect(new Set(pack.info.clothes.map(c => c.code)).size).toBe(pack.info.clothes.length); });
test('every hair style and face type has a name', () => { expect(HAIR_NAMES.length).toBe(pack.info.hair.length); expect(FACE_NAMES.length).toBe(12); for (let i = 1; i < 12; i++) expect(pack.info.morphs[`type.${i}`], String(i)).toBeDefined(); });
test('colours of a piece share one file and one shape', async () => { await pack.need(['top_tee_white', 'top_tee_black']); const a = pack.garment('top_tee_white')!, b = pack.garment('top_tee_black')!; expect(a.offsets).toBe(b.offsets); expect(a.tint).not.toBe(b.tint); expect(a.hem!.length).toBeGreaterThan(20); });
test('new clothes stay close to the body of thin and heavy people', async () => {
  const codes = [...new Map(pack.info.clothes.filter(c => c.shape && c.slot !== 'hat').map(c => [c.shape, c.code])).values()]; await pack.need(codes);
  for (const [who, kg] of [['female', 42], ['male', 110]] as const) { const { positions } = shapeBody(pack, who, { 'body.height_cm': 165, 'body.weight_kg': kg }); for (const code of codes) { const g = pack.garment(code)!, fitted = fitGarment(g, positions); let far = 0; for (let i = 0; i < fitted.length; i += 3) { const a = g.refs[i] * 3; far = Math.max(far, Math.hypot(fitted[i] - positions[a], fitted[i + 1] - positions[a + 1], fitted[i + 2] - positions[a + 2])); } expect(far, `${code} on ${who}`).toBeLessThan(/aodai|skirt|sundress|wide|raincoat/.test(code) ? 7.5 : 2.6); } }
});
test('builds differ in shape, not only in size', () => {
  const waist = (kg: number, muscle: number) => { const { positions, scale } = shapeBody(pack, 'male', { 'body.height_cm': 170, 'body.weight_kg': kg, 'body.muscle': muscle }); let lo = 1e9, hi = -1e9; for (const v of pack.body.source) { lo = Math.min(lo, positions[v * 3 + 1]); hi = Math.max(hi, positions[v * 3 + 1]); } let front = -1e9, back = 1e9; for (const v of pack.body.source) { const y = (positions[v * 3 + 1] - lo) / (hi - lo); if (y > 0.58 && y < 0.62 && Math.abs(positions[v * 3]) < 0.5) { front = Math.max(front, positions[v * 3 + 2]); back = Math.min(back, positions[v * 3 + 2]); } } return (front - back) * scale; };
  expect(waist(85, 0.2) / waist(50, 0.2)).toBeGreaterThan(1.3); expect(BUILDS.male.length + BUILDS.female.length).toBe(11);
});
test('a dress takes the place of top and trousers, and a top brings trousers back', () => {
  const all = pack.info.clothes, owned = all.map(c => c.code), piece = (code: string) => all.find(c => c.code === code)!, dressed = putOn(all, owned, ['top_tee_white', 'bottom_wide_tan', 'shoes_02', 'hat_conical_straw'], piece('dress_shift_rose'));
  expect(dressed.sort()).toEqual(['dress_shift_rose', 'hat_conical_straw', 'shoes_02']); const back = putOn(all, owned, dressed, piece('top_aodai_red')); expect(back).toContain('top_aodai_red'); expect(back).not.toContain('dress_shift_rose'); expect(back.filter(c => piece(c).slot === 'bottom').length).toBe(1);
});
