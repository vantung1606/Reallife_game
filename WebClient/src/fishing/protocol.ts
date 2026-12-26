/** What happens to somebody's line. nibble and early are moments while it waits; land: the fish is out and being counted. */
export type LinePhase = 'cast' | 'wait' | 'nibble' | 'early' | 'bite' | 'fight' | 'show' | 'end';
export type Lost = 'stop' | 'missed' | 'snapped' | 'slipped' | 'ran';
/** x and z: where the float is. fish and cm: what is held up. */
export interface LineNews { id: number; p: LinePhase; rod: string; x?: number; z?: number; fish?: string | null; cm?: number | null; why?: Lost }
/** The own fight, ten times a second: metres to the fish, tension from 0 to 1, how hard it pulls, and metres at the beginning. */
export interface PullNews { d: number; k: number; p: number; of: number }
/** A fish on land: millimetres, grams, cents. first: a new kind for the book; record: the longest of its kind so far. */
export interface CatchNews { id: string; code: string; name: string; rarity: number; mm: number; g: number; price: number; first: boolean; record: boolean; xp: number; total: number; level: number; basket: number }
