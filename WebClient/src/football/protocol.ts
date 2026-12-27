import type { CharacterLook } from '../people/look';
import type { Court, CourtMode } from './place';

/** What a footballer is doing: the order of Realm.Domain.Football.Act. */
export const ACT = { Run: 0, Pass: 1, Shoot: 2, Header: 3, Slide: 4, Dive: 5, Hold: 6, Throw: 7, Fallen: 8, Cheer: 9, Sad: 10, Trap: 11, Tackle: 12, Feint: 13 } as const;
/** What the ball touched: the order of Realm.Domain.Football.Touch. */
export const TOUCH = { Turf: 0, Post: 1, Net: 2, Fence: 3, Kick: 4, Header: 5, Hands: 6, Body: 7 } as const;
export const PHASE = { Ready: 0, Play: 1, Goal: 2, Over: 3 } as const;
export const RESTART = ['KickOff', 'KickIn', 'Corner', 'Clearance', 'FreeKick', 'Penalty', 'Shootout'] as const;
export const ROLES = ['Thủ môn', 'Hậu vệ', 'Cánh trái', 'Cánh phải', 'Tiền đạo'] as const;
export type Order = 'pass' | 'long' | 'shoot' | 'skill';

export interface SeatView { who: string; name: string; place: number; ready: boolean; number: number }
/** A room in which a match is agreed on. booked: until when the pitch is rented; null for a quick game. */
export interface RoomView { pitch: number; mode: CourtMode; host: string; minutes: number; level: number; ball: string; open: boolean; hues: [number, number]; booked: string | null; playing: boolean; seats: SeatView[] }
export interface Listed { team: 0 | 1; role: number; name: string; key: string | null; number: number; look: CharacterLook; bench: string[] }
export interface LineUp { p: number; show: boolean; mode: CourtMode | 'show'; free: boolean; level: number; minutes: number; ball: string; hues: [number, number]; k: Listed[] | null }
/** One moment of a match. k: five numbers for each player: x and z in centimetres, direction in hundredths, act and side of a dive, whether a player steers it. */
export interface Frame { /** The number of the step of the match, twenty in a second. */ i: number; p: number; k: number[]; b: [number, number, number, number, number, number]; c: number; h: 0 | 1; l: number; g: number; n: number; d: number; w: number; s: [number, number]; o: [number, number, number, number] | null; /** The last touch: how many so far, who, which foot (1 left, -1 right), for what. */ u?: [number, number, number, number]; /** The next one: who, in hundredths of a second, which foot, for what, and the way of a kick. */ v?: [number, number, number, number, number, number] | null }
/** The ball near the own footballer, as exactly as the feet need it. b: place, speed, spin; c: 1 ours, 0 nobody's, -1 somebody else's; f: next touch, last touch, foot, way of running, last kick; w: a kick that has begun. */
export interface NearBall { b: number[]; c: number; f: number[]; w: { k: number; p: number; v: number[] } | null }
export interface OwnState { b?: NearBall | null; q: number; s: [x: number, z: number, vx: number, vz: number, yaw: number, breath: number]; a: number; r: number; free: boolean }
export type Happening = [what: string, team: number, who: number, by: number];
export type Strike = [touch: number, force: number, x: number, y: number, z: number];
export type FootballMessage =
  | { t: 'courts'; courts: Court[] } | { t: 'froom'; room: RoomView | null } | { t: 'finvite'; pitch: number; from: string; mode: CourtMode } | { t: 'fin'; p: number; i: number }
  | ({ t: 'fl' } & LineUp) | ({ t: 'f' } & Frame) | ({ t: 'fm' } & OwnState) | { t: 'fe'; i: number; p: number; e: Happening[]; h: Strike[] } | { t: 'fend'; match: string; xp: number };
const KINDS = new Set(['courts', 'froom', 'finvite', 'fin', 'fl', 'f', 'fm', 'fe', 'fend']);
export const isFootball = (m: { t: string }): m is FootballMessage => KINDS.has(m.t);
