import { expect, test } from 'vitest';
import { mayReopen, readBack } from '../src/game/recover';

test('a lost picture opens the page again, but never in a circle', () => { expect(mayReopen(null, 5)).toBe(true); expect(mayReopen(1000, 30_000)).toBe(false); expect(mayReopen(1000, 62_000)).toBe(true); });
test('only a fresh and whole note is followed', () => {
  expect(readBack('{"character":"a","at":1000}', 2000)).toEqual({ character: 'a', at: 1000 }); for (const bad of [null, '{', '3', '{"character":"","at":1000}', '{"character":7,"at":1000}', '{"character":"a"}', '{"character":"a","at":9000}']) expect(readBack(bad, 2000)).toBeNull(); expect(readBack('{"character":"a","at":1000}', 1_000_000)).toBeNull();
});
