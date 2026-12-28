/** What the server tells about fights, the police, accidents and pets. */
export type PetState = [id: number, breed: number, x: number, z: number, yaw: number, motion: string, owner: number, name: string];
export type WantedState = 'called' | 'coming' | 'search' | 'halt' | 'yield' | 'chase' | 'arrest' | 'none';
export interface Wanted { state: WantedState; text: string; seconds: number }
/** The bill after an accident. blame: the player's part, 0 to 1; net: cents that came in, or went out when negative; owed: what could not be paid. */
export interface Claim { against: 'traffic' | 'player' | 'wall' | 'post'; blame: number; own: number; other: number; net: number; owed: number; refused: boolean; level: number; d: number[] }
export interface OwnPet { id: number; key: string | null; breed: string | null; name: string | null; order: string | null; state: string | null }
export type StreetMessage =
  | { t: 'punch'; id: number } | { t: 'hit'; id: number; by: number; x: number; z: number; fell: boolean; feels: string } | { t: 'dial'; id: number } | ({ t: 'wanted' } & Wanted)
  | { t: 'jailed'; law: string; reason: string; amount: number } | { t: 'released'; text: string } | { t: 'serving'; left: number; whole: number } | { t: 'fined' }
  | { t: 'crash'; x: number; z: number; hard: number; glass: boolean; id: number; other: number | null } | { t: 'dent'; id: number; d: number[] } | { t: 'tune'; top: number; pull: number; drift: number; level: number; d: number[] } | ({ t: 'claim' } & Claim) | { t: 'mended' }
  | ({ t: 'pet' } & OwnPet) | { t: 'voice'; id: number; what: string };
