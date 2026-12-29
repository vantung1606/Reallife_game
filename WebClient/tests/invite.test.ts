import { expect, test } from 'vitest';
import type { Contact } from '../src/net/api';
import { sortGuests } from '../src/ui/invite';
const c = (id: string, online: boolean, state = 'friend') => ({ id, name: id.toUpperCase(), online, state }) as unknown as Contact;
test('a friend who is in the room already is told of as such, not as somebody who does not play', () => { const g = sortGuests([c('a', true), c('b', false), c('x', true, 'incoming')], [{ key: 'a', name: 'A' }], ['me', 'a']); expect(g).toEqual({ ask: [], inside: ['A'], away: ['B'] }); });
test('names everybody once: friends first, then people near', () => { const g = sortGuests([c('a', true), c('b', true)], [{ key: 'b', name: 'B' }, { key: 'z', name: 'Z' }], ['me']); expect(g.ask.map(q => q.key)).toEqual(['a', 'b', 'z']); });
