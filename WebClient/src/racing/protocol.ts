import type { CarSpec } from './physics';

export type RaceMode = 'race' | 'drift' | 'time' | 'free';
export const PHASE = { Grid: 0, Countdown: 1, Run: 2, Over: 3 } as const;
/** A room in the list everybody sees. */
export interface Listed { id: number; code: string | null; track: string; mode: RaceMode; host: string | null; open: boolean; playing: boolean; players: number; most: number; cup: boolean }
export interface RoomView { id: number; code: string; track: string; mode: RaceMode; host: string; laps: number; level: number; rivals: number; open: boolean; cup: boolean; playing: boolean; seats: { who: string; name: string; car: string; color: number; ready: boolean }[] }
export interface Entrant { name: string; key: string | null; model: number; color: number; rim: number; wing: number; decal: number; charm: number }
export interface LineUp { id: number; track: string; mode: RaceMode; laps: number; show: boolean; wet: number; cars: Entrant[] | null }
/** One moment of a race. k: twelve numbers for every car: place in centimetres, direction in thousandths, height, speed in twentieths, wheel and slip, revolutions, flags, way in decimetres, place and lap, damage by digits. */
export interface Frame { id: number; i: number; c: number; p: number; /** Steps every car has made. */ n?: number[]; k: number[] }
export const BIT = { Brake: 1, Boost: 2, Flies: 4, Back: 8, Out: 16, Home: 32 } as const;
export interface OwnState { q: number; s: number[]; d: number[]; rest: number; lap: number; at: number; best: number | null; score: number; chain: number; wrong: boolean; done: boolean }
export interface PaperRow { index: number; name: string; me: string | null; model: string; place: number; time: number | null; best: number | null; score: number; top: number; out: boolean }
export interface Paper { track: string; mode: RaceMode; cup: boolean; saved: boolean; reward: number; xp: number; record: boolean; rows: PaperRow[] }
export type RacingMessage = { t: 'races'; rooms: Listed[] } | { t: 'rroom'; room: RoomView | null } | { t: 'rinvite'; room: number; from: string; track: string } | { t: 'rin'; id: number; i: number; spec: CarSpec | null } | ({ t: 'rl' } & LineUp) | ({ t: 'rf' } & Frame) | ({ t: 'rm' } & OwnState) | { t: 're'; id: number; i: number; e: [what: string, who: number, value: number][] } | ({ t: 'rend' } & Paper);
const KINDS = new Set(['races', 'rroom', 'rinvite', 'rin', 'rl', 'rf', 'rm', 're', 'rend']);
export const isRacing = (m: { t: string }): m is RacingMessage => KINDS.has(m.t);
