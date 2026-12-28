import { readFileSync } from 'node:fs';
import { MeshBasicMaterial, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BREEDS, KIND } from '../src/pets/breeds';
import { unpackPets } from '../src/pets/model';
import { Pet, type PetMotion } from '../src/pets/pet';
import { press } from '../src/ui/mobile/press';

const file = readFileSync(new URL('../public/assets/world/pets.bin', import.meta.url)), models = unpackPets(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const lowest = (p: Pet) => { let y = Infinity; p.object.updateMatrixWorld(true); p.object.traverse(o => { const m = o as SkinnedMesh; if (!m.isSkinnedMesh || !m.visible) return; m.skeleton.update(); const at = m.geometry.getAttribute('position'), v = new Vector3(); for (let i = 0; i < at.count; i += 5) { v.fromBufferAttribute(at, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); y = Math.min(y, v.y); } }); return y; };

describe('one finger on one button', () => {
  it('is pressed once, and only its own finger lets it go', () => { const b = press(); expect(b.down(4)).toBe(true); expect(b.down(4)).toBe(false); expect(b.down(7)).toBe(false); expect(b.up(7)).toBe(false); expect(b.held).toBe(true); expect(b.up(4)).toBe(true); expect(b.up(4)).toBe(false); expect(b.down(7)).toBe(true); });
});
describe('pets', () => {
  it('are ten different bodies, not one in ten colours', () => {
    expect(models.size).toBe(10); const shapes = new Set<string>();
    for (const b of BREEDS) { const g = models.get(b)!.levels[0]; g.computeBoundingBox(); const s = g.boundingBox!.getSize(new Vector3()); expect(g.getAttribute('position').count).toBeGreaterThan(1500); shapes.add([s.x / s.y, s.z / s.y].map(n => n.toFixed(2)).join()); }
    expect(shapes.size).toBe(10);
  });
  const coat = new MeshBasicMaterial(), motions: PetMotion[] = ['stand', 'walk', 'trot', 'run', 'sit', 'lie'];
  for (const b of BREEDS.filter(b => KIND[b] !== 'bird')) it(`${b} stays on the ground in every movement`, () => {
    const p = new Pet(b, models.get(b)!, coat); p.detail = 0; const pace: Partial<Record<PetMotion, number>> = { walk: 1.2, trot: 2.6, run: 4.5 };
    for (const m of motions) { p.motion = m; for (let k = 0; k < 90; k++) p.update(1 / 60, pace[m] ?? 0); let low = Infinity; for (let k = 0; k < 24; k++) { p.update(1 / 60, pace[m] ?? 0); low = Math.min(low, lowest(p)); } expect(low, m).toBeGreaterThan(-0.03); expect(low, m).toBeLessThan(0.04); }
  });
});
