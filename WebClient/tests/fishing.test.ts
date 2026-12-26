import { readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Angler, LOST, readChoice, type AnglerView, type Host } from '../src/fishing/angler';
import { fishShape, hasModel } from '../src/fishing/fish';
import type { CatchNews } from '../src/fishing/protocol';
import { baitShape, hasTackle, RODS, rodShape } from '../src/fishing/tackle';
import { castAt, levelAt, nearestPier, waterAt } from '../src/fishing/water';
import { shownLength } from '../src/fishing/view';
import { feedsNow, heavyText, hoursText, longText } from '../src/ui/fishing/words';
import type { WorldMap } from '../src/world/types';

/** The waters and piers of the city, and where lines come down. The server's own test reads the same file. */
type Cast = [x: number, z: number, yaw: number, reach: number, kind: string | null, atX: number, atZ: number, turned: number];
const file = new URL('./cast.json', import.meta.url), { map, casts } = JSON.parse(readFileSync(file, 'utf8')) as { map: WorldMap; casts: Cast[] };
const seed = readFileSync(new URL('../../Database/Seeds/0019_fish.sql', import.meta.url), 'utf8'), codes = [...seed.matchAll(/^\s*\('([a-z_]+)'/gm)].map(m => m[1]), tackle = codes.filter(c => /^(can_|giun|bot|tep|moi_)/.test(c)), animals = codes.filter(c => !tackle.includes(c));
const answer = ([x, z, yaw, reach]: readonly number[]): Cast => { const at = castAt(map, x, z, yaw, reach), r = (v: number) => Math.round(v * 1e4) / 1e4; return [x, z, yaw, reach, at?.kind ?? null, r(at?.x ?? 0), r(at?.z ?? 0), r(at?.yaw ?? 0)]; };

describe('models', () => {
  it('has one of its own for every animal of the city', () => {
    expect(animals).toHaveLength(24); const forms = new Set<string>(); for (const code of animals) {
      expect(hasModel(code), code).toBe(true); const g = fishShape(code), p = g.attributes.position, n = g.attributes.normal, b = g.boundingBox!; expect(p.array.every(Number.isFinite), code).toBe(true); const long = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); expect(long, code).toBeGreaterThan(0.6); expect(long, code).toBeLessThan(1.6);
      const triangles = g.index!.count / 3; expect(triangles, code).toBeGreaterThan(400); expect(triangles, code).toBeLessThan(14000); forms.add([b.min, b.max].flatMap(v => v.toArray()).map(v => v.toFixed(3)).join()); let flat = 0; for (let k = 0; k < n.count; k++) if (Math.hypot(n.getX(k), n.getY(k), n.getZ(k)) < 0.5) flat++; expect(flat, code).toBe(0);
    } expect(forms.size).toBe(24);
  });
  it('has rods and baits', () => { expect(tackle).toHaveLength(7); for (const code of tackle) { expect(hasTackle(code), code).toBe(true); const g = code in RODS ? rodShape(code) : baitShape(code); expect(g.attributes.position.array.every(Number.isFinite), code).toBe(true); } });
  it('shows a small fish large enough and a large one small enough', () => { expect(shownLength(3)).toBe(0.36); expect(shownLength(400)).toBe(1.2); expect(shownLength(60)).toBeGreaterThan(shownLength(30)); });
});

describe('water', () => {
  it('aims where the city lets the line come down', () => {
    // CASTS=write renews the file after the city's shape has changed; the server's test then has to agree with it.
    if (process.env.CASTS === 'write') writeFileSync(file, JSON.stringify({ map, casts: casts.map(answer) })); expect(casts.length).toBeGreaterThan(200); for (const c of casts) expect(answer(c)).toEqual(c);
  });
  it('finds water at all five piers and none in the streets', () => {
    expect(map.piers!.map(p => p.kind).sort()).toEqual(['lake', 'pond', 'river', 'sea', 'stream']); for (const p of map.piers!) { const d = p.decks[p.boat ? p.decks.length - 2 : p.decks.length - 1], x = (d.x0 + d.x1) / 2, z = (d.z0 + d.z1) / 2, at = castAt(map, x, z, p.kind === 'stream' ? 0 : 0.2, 6.5); expect(at?.kind, p.name).toBe(p.kind); expect(waterAt(map, at!.x, at!.z), p.name).toBe(p.kind); expect(levelAt(map, at!.x, at!.z)).toBeLessThan(['pond', 'lake'].includes(p.kind) ? 0.4 : -1); expect(nearestPier(map, x, z)!.pier.name).toBe(p.name); }
    expect(castAt(map, 60, 103, 0, 12)).toBeNull(); expect(waterAt(map, 690, 118)).toBeNull();
  });
});

describe('what the angler does', () => {
  let sent: Record<string, unknown>[], poses: string[], seen: (AnglerView | null)[], a: Angler; const kept = new Map<string, string>(), pier = map.piers!.find(p => p.kind === 'pond')!, [deck] = pier.decks, at = { x: (deck.x0 + deck.x1) / 2, z: deck.z1 - 0.5 };
  const fish: CatchNews = { id: 'f', code: 'ca_ro', name: 'Cá rô', rarity: 1, mm: 180, g: 210, price: 300, first: true, record: false, xp: 10, total: 10, level: 1, basket: 1 }, news = (p: string, more = {}) => a.line({ id: 1, p, rod: 'can_truc', x: at.x, z: at.z + 5, ...more } as Parameters<Angler['line']>[0]);
  beforeEach(() => {
    kept.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }); sent = []; poses = []; seen = [];
    const host: Host = { send: m => void sent.push(m as Record<string, unknown>), pose: m => void poses.push(m), face: () => {}, at: () => at, heading: () => 0, point: () => {}, tighten: () => {}, changed: v => void seen.push(v) }; a = new Angler(() => map, host);
  });
  it('goes from the throw to the catch and on', () => {
    expect(Angler.near(map, at.x, at.z, 0)).toBe(true); a.open(); expect(a.busy).toBe(false); a.cast(0.5); expect(sent.at(-1)).toMatchObject({ t: 'fish', a: 'cast', power: 0.5, rod: 'can_truc', bait: 'giun' });
    news('cast'); expect(a.busy).toBe(true); a.cast(1); expect(sent).toHaveLength(1); news('wait'); news('nibble'); expect(a.view!.note).not.toBe(''); news('bite'); a.strike(); expect(sent.at(-1)).toEqual({ t: 'fish', a: 'strike' }); news('fight'); a.reel(true); expect(sent.at(-1)).toEqual({ t: 'fish', a: 'reel', on: true });
    a.pull({ d: 3.2, k: 0.6, p: 1, of: 5 }); expect(a.fight).toEqual({ left: 3.2, tension: 0.6, of: 5 }); a.caught(fish); news('show', { fish: 'ca_ro', cm: 18 }); expect(a.view).toMatchObject({ phase: 'show', caught: fish }); expect(poses).toEqual(['', 'cast', 'fishing', 'fishing', 'fishing', 'reel', 'showfish', 'showfish'].slice(0, poses.length));
    // The catch stays on the screen until the player puts it away, even when the line has come in.
    news('end', { why: 'stop' }); expect(a.view).toMatchObject({ phase: 'ready', caught: fish }); a.seen(); expect(a.view!.caught).toBeNull(); a.close(); expect(a.view).toBeNull(); expect(seen.at(-1)).toBeNull();
  });
  it('says why a fish got away', () => { for (const why of ['missed', 'snapped', 'slipped', 'ran'] as const) { a.open(); news('cast'); news('end', { why }); expect(a.view).toMatchObject({ phase: 'ready', note: LOST[why] }); expect(LOST[why]).not.toBe(''); } });
  it('takes the line in when the player leaves', () => { a.open(); news('cast'); news('wait'); a.close(); expect(sent.at(-1)).toEqual({ t: 'fish', a: 'stop' }); a.strike(); a.reel(true); a.stop(); expect(sent).toHaveLength(1); });
  it('remembers the tackle, and nothing broken', () => { a.choose({ rod: 'can_may' }); expect(readChoice(kept.get('realm.tackle')!)).toEqual({ rod: 'can_may', bait: 'giun' }); for (const bad of [null, '', '{', '[]', '{"rod":3,"bait":"giun"}', 'null']) expect(readChoice(bad)).toEqual({ rod: 'can_truc', bait: 'giun' }); });
});

describe('words', () => {
  it('writes lengths and weights the way people say them', () => { expect(longText(67)).toBe('6,7 cm'); expect(longText(1204)).toContain('m'); expect(heavyText(841)).toBe('841 g'); expect(heavyText(2350)).toContain('kg'); });
  it('knows who feeds now, across midnight, too', () => { const page = { fromHour: 20, toHour: 4, seasons: ['spring'] } as unknown as Parameters<typeof feedsNow>[0]; expect(feedsNow(page, 23, 'spring')).toBe(true); expect(feedsNow(page, 3, 'spring')).toBe(true); expect(feedsNow(page, 12, 'spring')).toBe(false); expect(hoursText(page)).toContain('20'); });
});
