export type BPhase = 'wait' | 'ready' | 'serve' | 'rally' | 'point' | 'rest' | 'paused' | 'over';
/** 0 high and deep, 1 short behind the net, 2 smash. */
export type Stroke = 0 | 1 | 2;
export interface CourtNews { id: number; state: 'free' | 'wait' | 'play' | 'over'; names: (string | null)[]; level: number; to: number; best: number; open: boolean; games: number[] | null; points: number[] | null; rented: { name: string; key: string; until: string } | null }
export interface CourtState { t: 'bm'; c: number; phase: BPhase | null; names: (string | null)[]; ids: number[]; colors: number[]; points: [number, number] | null; games: [number, number] | null; past: [number, number][] | null; to: number; best: number; level: number; server: 0 | 1; from: number; left: number; won: number; paused: string | null; longest: number; again: boolean[]; givenUp: boolean }
export type BadmintonMessage = { t: 'bping'; n: number } | { t: 'bcourts'; courts: CourtNews[] } | { t: 'bplay'; court: number; side: number } | CourtState | { t: 'bh'; c: number; p: [number, number, number]; v: [number, number, number]; s: 0 | 1; k: Stroke; back: boolean; low: boolean; serve: boolean; id: number } | { t: 'bs'; c: number; s: 0 | 1; k: Stroke; id: number } | { t: 'be'; c: number; e: 'serve' | 'point' | 'game' | 'over'; s: number; why: string } | { t: 'binvite'; court: number; from: string } | { t: 'bend'; xp: number };
const KINDS = new Set(['bping', 'bcourts', 'bplay', 'bm', 'bh', 'bs', 'be', 'binvite', 'bend']);
export const isBadminton = (m: { t: string }): m is BadmintonMessage => KINDS.has(m.t);
