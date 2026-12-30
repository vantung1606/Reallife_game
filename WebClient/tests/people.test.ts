import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { assemble } from '../src/people/assemble';
import { buildOf } from '../src/people/build';
import { CAST } from '../src/people/cast';
import { COLLECTIONS } from '../src/people/collections';
import { dress, wornBy } from '../src/people/dress';
import { Face, MOODS, type Mood } from '../src/people/face';
import { BROW_STYLES, EYE_STYLES, FACE_SHAPES, LASH_STYLES, MOUTH_STYLES, numberIn, numberOf, PARAMETERS, sizeOf, skinOf, type CharacterLook } from '../src/people/look';
import { MOTIONS } from '../src/people/motions';
import { part } from '../src/people/parts';
import { Pose, Puppet } from '../src/people/pose';
import { Rig } from '../src/people/rig';
import { GARMENTS, HAIR, ITEMS, itemCode, STARTERS } from '../src/people/wardrobe';

const seed = readFileSync('../Database/Seeds/0018_chibi_people.sql', 'utf8'), folder = 'public/assets/chibi'; let rig: Rig;
beforeAll(async () => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); rig = await Rig.load(); });
const look = (more: Partial<CharacterLook> = {}): CharacterLook => ({ gender: 'female', appearance: {}, items: [], ...more });

describe('the table of what can be chosen', () => {
  it('is the same in the database (node Tools/art/chibi/seed.mjs)', () => {
    const rows = [...seed.matchAll(/^\('([a-z_]+-\d+)','(\w+)','([^']+)',(\d+),(true|false),(true|false),'final'\)/gm)].map(r => ({ code: r[1], slot: r[2], name: r[3], price: +r[4], free: r[5] === 'true', sale: r[6] === 'true' }));
    expect(rows).toEqual([...ITEMS.values()].filter(i => i.of.way !== 'vip' && !i.of.later).map(i => ({ code: i.code, slot: i.of.slot, name: i.name, price: i.price, free: i.of.way === 'free', sale: i.of.way === 'shop' })));
    const numbers = [...seed.matchAll(/^\('([a-z]+\.[a-z_]+)','(\w+)','(\w+)',(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),([\d.]+)\)/gm)].map(r => [r[1], r[2], r[3], ...r.slice(4, 8).map(Number)]);
    expect(numbers).toEqual(PARAMETERS.map(p => [p.key, p.category, p.unit, p.min, p.max, p.usual, p.step]));
  });
  it('has the same VIP pieces and collections as the database', () => {
    const vip = readFileSync('../Database/Seeds/0026_vip_fashion.sql', 'utf8'), rows = [...vip.matchAll(/^\('(vip_[a-z_]+-\d+)','(\w+)','([^']+)',(\d+),true,(?:NULL|'([\d-]+)'),'final'\)/gm)].map(r => ({ code: r[1], slot: r[2], name: r[3], price: +r[4] })); expect(rows).toEqual([...ITEMS.values()].filter(i => i.of.way === 'vip' && !i.of.later).map(i => ({ code: i.code, slot: i.of.slot, name: i.name, price: i.price })));
    const sets = [...vip.matchAll(/^\('(\w+)','([^']+)','([^']+)','(rare|epic|legendary|limited)','(\w+)','(\w+)',(?:NULL|'([\d-]+)'),(\d+)\)/gm)].map(r => [r[1], r[2], r[3], r[4], r[5], r[6], r[7]]); expect(sets).toEqual(COLLECTIONS.filter(c => c.code !== 'ngan_ha').map(c => [c.code, c.name, c.about, c.rarity, c.style, c.of, c.until]));
    const inside = [...vip.matchAll(/^\('(\w+)','(vip_[a-z_]+-\d+)',(\d+)\)/gm)].map(r => `${r[1]} ${r[2]}`); expect(inside).toEqual(COLLECTIONS.filter(c => c.code !== 'ngan_ha').flatMap(c => c.items.map(i => `${c.code} ${i}`)));
  });
  it('has the same pieces of the seasons as the database', () => {
    const later = readFileSync('../Database/Seeds/0032_season_wear.sql', 'utf8'), rows = [...later.matchAll(/^\('([a-z_]+-\d+)','(\w+)','([^']+)',(\d+),(true,NULL,)?'final'\)/gm)].map(r => ({ code: r[1], slot: r[2], name: r[3], price: +r[4], vip: !!r[5] })); expect(rows).toEqual([...ITEMS.values()].filter(i => i.of.later).map(i => ({ code: i.code, slot: i.of.slot, name: i.name, price: i.price, vip: i.of.way === 'vip' })));
    expect([...later.matchAll(/^\('ngan_ha','(vip_[a-z_]+-\d+)',\d+\)/gm)].map(r => r[1])).toEqual(COLLECTIONS.find(c => c.code === 'ngan_ha')!.items);
  });
  it('has collections that can be worn: every place once, something above and below, and a main piece of their own', () => {
    expect(COLLECTIONS.length).toBeGreaterThanOrEqual(15); const main = COLLECTIONS.map(c => ITEMS.get(c.items.find(i => ['top', 'dress'].includes(ITEMS.get(i)!.of.slot))!)!.of.code); expect(new Set(main).size).toBe(COLLECTIONS.length);
    for (const c of COLLECTIONS) { const slots = c.items.map(i => ITEMS.get(i)!.of.slot); expect(new Set(slots).size, c.code).toBe(slots.length); expect(slots.includes('dress') !== (slots.includes('top') && slots.includes('bottom')), c.code).toBe(true); expect(c.items.every(i => ITEMS.get(i)!.of.way === 'vip'), c.code).toBe(true); expect(slots).toContain('footwear'); }
  });
  it('has plenty of hair and clothes, and a shape and a picture for each of them', () => {
    expect(HAIR.length).toBeGreaterThanOrEqual(20); expect(GARMENTS.filter(g => ['top', 'bottom', 'dress'].includes(g.slot)).length).toBeGreaterThanOrEqual(30); expect(new Set(GARMENTS.map(g => g.code)).size).toBe(GARMENTS.length); expect(new Set(HAIR.map(h => h.code)).size).toBe(HAIR.length);
    for (const code of [...HAIR.map(h => h.code), ...GARMENTS.map(g => g.mesh ?? g.code)]) for (const end of ['bin', 'near.bin']) expect(existsSync(`${folder}/${code}.${end}`), `${code}.${end}`).toBe(true);
    const small = new Set(readdirSync(`${folder}/small`)), wanted = [...[...ITEMS.keys()], ...COLLECTIONS.map(c => `set-${c.code}`), ...HAIR.map((_, i) => `hair-${i}`), ...([['shape', FACE_SHAPES], ['eye', EYE_STYLES], ['lash', LASH_STYLES], ['brow', BROW_STYLES], ['mouth', MOUTH_STYLES]] as const).flatMap(([n, l]) => l.map((_, i) => `${n}-${i}`))].map(n => `${n}.webp`);
    expect(wanted.filter(f => !small.has(f))).toEqual([]);
  });
  it('gives newcomers something for every part of the body, but no uniforms and nothing that is for sale', () => {
    for (const g of GARMENTS) g.hues.forEach((_, i) => expect(STARTERS.has(itemCode(g, i))).toBe(g.way === 'free')); expect(new Set([...STARTERS].map(c => ITEMS.get(c)!.of.slot)).size).toBe(10);
  });
  it('keeps numbers within their limits, spreads texts evenly and draws heights closer together', () => {
    expect(numberIn({ 'hair.style': 900 }, 'hair.style')).toBe(HAIR.length - 1); expect(numberIn({}, 'body.height_cm')).toBe(168); expect(() => numberIn({}, 'face.person')).toThrow(); expect(skinOf({ 'skin.tone': 0 })).not.toBe(skinOf({ 'skin.tone': 1 }));
    const n = Array.from({ length: 1000 }, (_, i) => numberOf(`x${i}`)); expect(Math.min(...n)).toBeLessThan(0.02); expect(Math.max(...n)).toBeGreaterThan(0.98); expect(n.reduce((a, b) => a + b) / 1000).toBeCloseTo(0.5, 1);
    const small = sizeOf({ 'body.height_cm': 145, 'body.weight_kg': 45 }), big = sizeOf({ 'body.height_cm': 205, 'body.weight_kg': 90 }), heavy = sizeOf({ 'body.height_cm': 168, 'body.weight_kg': 150 }); expect(big.tall / small.tall).toBeLessThan(205 / 145); expect(big.tall).toBeGreaterThan(small.tall); expect(heavy.wide).toBeGreaterThan(1); expect(heavy.wide).toBeLessThan(1.1);
  });
});

describe('shapes', () => {
  it('nobody is ever without clothes, and a whole outfit leaves no room for trousers', () => {
    expect([...wornBy(look()).keys()].sort()).toEqual(['bottom', 'top']); expect([...wornBy(look({ items: ['dam_hoa-1', 'quan_jean-1', 'non_la-1'] })).keys()].sort()).toEqual(['dress', 'hat']); expect([...wornBy(look({ items: ['fit_m02', 'mu_rom-1'] })).keys()].sort()).toEqual(['bottom', 'hat', 'top']);
  });
  it('every piece is sound: corners in reach, joints that exist, weights that add up', async () => {
    const bones = rig.names.length;
    for (const { code } of [{ code: 'body' }, ...HAIR, ...GARMENTS.filter(g => !g.mesh)]) {
      const p = await part(code, true); expect(p.levels.length).toBe(3); expect(p.levels[0].index.length, code).toBeGreaterThan(p.levels[1].index.length);
      for (const s of p.levels) {
        let worst = ''; for (let v = 0; v < s.points && !worst; v++) { let sum = 0; for (let j = 0; j < 4; j++) { const w = s.weights[v * 4 + j]; sum += w; if (w && s.joints[v * 4 + j] >= bones) worst = `joint ${s.joints[v * 4 + j]}`; } if (Math.abs(sum - 255) > 2) worst = `weights ${sum}`; const [x, y, z] = [0, 1, 2].map(k => s.position[v * 3 + k]); if (!(Math.abs(x) < 0.9 && y > -0.02 && y < 1.75 && Math.abs(z) < 0.7)) worst = `corner ${x} ${y} ${z}`; }
        for (let i = 0; i < s.index.length && !worst; i++) if (s.index[i] >= s.points) worst = 'index'; expect(worst, code).toBe('');
      }
    }
  }, 60_000);
  it('people are put together at every distance, two and a half to three heads tall', async () => {
    for (const who of CAST) {
      const d = await dress(who, rig, false), sizes = [1, 2].map(l => { const g = assemble(d.pieces, l, d.hidden, buildOf(who, rig)), p = g.getAttribute('position').array; for (const v of p) if (!Number.isFinite(v)) throw new Error(`${who.name}: a corner is nowhere`); return g.index!.count / 3; }); expect(sizes[0]).toBeGreaterThan(sizes[1]); expect(sizes[1], who.name).toBeLessThan(6500);
    }
    const body = (await part('body')).levels[1]; let top = 0; for (let i = 1; i < body.position.length; i += 3) top = Math.max(top, body.position[i]); const chin = rig.at[rig.index('head')].y; expect(top / (top - chin)).toBeGreaterThan(2.4); expect(top / (top - chin)).toBeLessThan(3.6);
  }, 60_000);
});

describe('faces and motions', () => {
  it('a mood shows at once when asked, and the lids close in sleep', () => {
    const f = new Face({}), u = f.uniforms, seen = new Set<string>(); for (const mood of Object.keys(MOODS) as Mood[]) { f.mood = mood; f.settle(); seen.add(JSON.stringify([u.uGaze.value, u.uBrowForm.value, u.uMouth.value, u.uCheek.value])); if (mood === 'asleep') expect(u.uGaze.value.z).toBeLessThan(0.05); } expect(seen.size).toBe(Object.keys(MOODS).length);
    f.mood = 'calm'; f.settle(); let least = 1; for (let i = 0; i < 800; i++) { f.update(0.02); least = Math.min(least, u.uGaze.value.z); } expect(least).toBeLessThan(0.3); expect(u.uMouth.value.y).toBeGreaterThan(0);
  });
  it('all motions the game uses exist, go round without a jump and stay above the ground', () => {
    for (const m of ['idle', 'walk', 'jog', 'sprint', 'sit', 'sitTalk', 'sleep', 'lie', 'openDoor', 'drive', 'carry', 'use', 'jump', 'land', 'wave', 'nod', 'talk', 'phone', 'clap', 'dance', 'celebrate', 'eat', 'fix', 'write']) expect(MOTIONS[m], m).toBeDefined();
    const { root, bones } = rig.skeleton(), puppet = new Puppet(rig), stand = bones[0].position.clone(), pose = new Pose(bones.length), at = new Vector3(), low = ['handL', 'handR', 'footL', 'footR', 'head'].map(n => rig.index(n)); expect(low).not.toContain(-1);
    for (const [name, m] of Object.entries(MOTIONS)) for (const girl of [0, 1]) {
      puppet.girl = girl; const turns = (u: number) => { m.play(puppet.begin(pose), u, u * m.long); return pose.turns.slice(); };
      for (let i = 0; i <= 24; i++) { for (const n of turns(Math.min(0.999, i / 24))) if (!Number.isFinite(n)) throw new Error(`${name}: no number`); pose.show(bones, stand); root.updateMatrixWorld(true); for (const b of low) expect(at.setFromMatrixPosition(bones[b].matrixWorld).y, `${name} ${rig.names[b]}`).toBeGreaterThan(-0.03); }
      // What repeats is not the breath, which has a time of its own, but the movement.
      if (m.loop && m.long < 5) { const a = turns(0), b = turns(0.9999); let worst = 0; for (let i = 0; i < a.length; i += 4) worst = Math.max(worst, new Quaternion().fromArray(a, i).angleTo(new Quaternion().fromArray(b, i))); expect(worst, name).toBeLessThan(0.2); }
    }
  });
});
