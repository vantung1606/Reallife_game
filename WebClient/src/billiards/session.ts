import type { Sound } from '../game/audio';

export const POOL_W = 2.54, POOL_H = 1.27, HALF_W = POOL_W / 2, HALF_H = POOL_H / 2;
export const BALL_R = 0.036, HEAD_LINE = -HALF_W * 0.5;
export const POCKETS: readonly [number, number, number][] = [
  [-HALF_W + 0.01, -HALF_H + 0.01, 0.082],
  [0, -HALF_H - 0.012, 0.086],
  [HALF_W - 0.01, -HALF_H + 0.01, 0.082],
  [-HALF_W + 0.01, HALF_H - 0.01, 0.082],
  [0, HALF_H + 0.012, 0.086],
  [HALF_W - 0.01, HALF_H - 0.01, 0.082],
];

export const POOL_WORDS = ['Cơ đẹp!', 'Gần trúng!', 'Hay quá!', 'Đỏ vậy!', 'Tính kỹ ghê', 'Ván nữa nhé!'] as const;

export interface PoolListed { id: number; floor: number; tier: string; cloth: number; phase: 'free' | 'wait' | 'play' | 'over'; names: (string | null)[]; spectators: number }
export interface PoolSeat { name: string; bot: boolean; wins: number; again: boolean }
export type PoolBallState = [id: number, x: number, z: number, sunk: number];
export interface PoolMatchView {
  turn: number;
  groups: [string | null, string | null];
  left: [number, number];
  isBreak: boolean;
  ballInHand: boolean;
  breakScratch: boolean;
  over: boolean;
  winner: number;
  shots: number;
  status: string;
  balls: PoolBallState[];
}
export interface PoolRoomView {
  id: number;
  floor: number;
  tier: string;
  cloth: number;
  phase: 'free' | 'wait' | 'play' | 'over';
  me: number; // -1 = spectator, 0/1 = side
  bot: number;
  busy: number;
  left: number;
  limit: number;
  seats: (PoolSeat | null)[];
  spectators: number;
  match: PoolMatchView | null;
}
export interface PoolShotData {
  table: number;
  shooter: number;
  angle: number;
  power: number;
  firstHit: number;
  pocketed: number[];
  scratched: boolean;
  foul: boolean;
  note: string;
  kept: boolean;
  winner: number;
  frames: [number, number[]][];
  pockets: [number, number, number][];
  at: number;
}
export type PoolMessage =
  | { t: 'bilist'; tables: PoolListed[] }
  | { t: 'biroom'; room: PoolRoomView | null }
  | ({ t: 'bishot' } & Omit<PoolShotData, 'at'>)
  | { t: 'biinvite'; table: number; floor: number; from: string }
  | { t: 'bisay'; seat: number; n: number };

const POOL_TYPES = new Set(['bilist', 'biroom', 'bishot', 'biinvite', 'bisay']);
export const isBilliards = (m: { t: string }): m is PoolMessage => POOL_TYPES.has(m.t);

interface Links { send(m: object): void; sound: Sound; changed(): void }

/** Client session for the 13-table multi-floor 8-ball Billiards Club. Server decides every shot outcome. */
export class Billiards {
  tables: PoolListed[] = [];
  room: PoolRoomView | null = null;
  shot: PoolShotData | null = null;
  invite: { table: number; floor: number; from: string; at: number } | null = null;
  said = new Map<number, { text: string; at: number }>();
  turnEnds = 0;

  constructor(private readonly links: Links) {}

  get active() { return !!this.room; }

  receive(m: PoolMessage, now: number) {
    const { sound } = this.links;
    switch (m.t) {
      case 'bilist':
        this.tables = m.tables;
        break;
      case 'biinvite':
        this.invite = { table: m.table, floor: m.floor, from: m.from, at: now };
        sound.chat();
        break;
      case 'bisay':
        this.said.set(m.seat, { text: POOL_WORDS[m.n] ?? '', at: now });
        sound.chat();
        break;
      case 'biroom': {
        const was = this.room;
        this.room = m.room;
        if (!m.room) { this.shot = null; this.said.clear(); break; }
        if (!was || was.id !== m.room.id) { this.shot = null; this.invite = null; this.said.clear(); }
        this.turnEnds = now + m.room.left;
        if (m.room.match?.over && !was?.match?.over) {
          if (m.room.match.winner === m.room.me) sound.success();
          else if (m.room.me >= 0) sound.failure();
        }
        break;
      }
      case 'bishot':
        this.shot = { ...m, at: now };
        sound.click();
        break;
    }
    this.links.changed();
  }

  clear() {
    this.room = null; this.shot = null; this.invite = null; this.said.clear();
    this.links.changed();
  }

  private send(a: string, extra: Record<string, unknown> = {}) {
    this.links.send({ t: 'bi', a, ...extra });
  }

  refresh() { this.send('list'); }
  open(tableId: number, botLevel: number | null) { this.send('open', { n: tableId, text: botLevel === null ? 'pvp' : `bot:${botLevel}` }); }
  join(tableId: number) { this.send('join', { n: tableId }); this.invite = null; this.links.changed(); }
  watch(tableId: number) { this.send('watch', { n: tableId }); }
  leave() { this.send('leave'); }
  place(x: number, z: number) { this.send('place', { x, z }); }
  shoot(angle: number, power: number, spinX = 0, spinY = 0) { this.send('shoot', { angle, power, x: spinX, z: spinY }); }
  again() { this.send('again'); }
  ask(who: string) { this.send('invite', { text: who }); }
  say(n: number) { this.send('say', { n }); }
  dismiss() { this.invite = null; this.links.changed(); }
}

/** Pure helper: projects the aiming ray from the cue ball to the first ball/cushion for live ghost-ball aiming. */
export function aimPreview(
  balls: PoolBallState[],
  angle: number,
  canTarget: (id: number) => boolean,
): { gx: number; gz: number; hitId: number; legal: boolean; ox: number; oz: number } {
  const cue = balls.find(b => b[0] === 0 && !b[3]);
  if (!cue) return { gx: 0, gz: 0, hitId: -1, legal: true, ox: 0, oz: 0 };
  const cx = cue[1], cz = cue[2], dx = Math.cos(angle), dz = Math.sin(angle);
  let bestT = 4.0;
  let hitId = -1;
  let hitX = 0, hitZ = 0;

  // Rail intersection distance
  if (dx > 1e-6) bestT = Math.min(bestT, (HALF_W - BALL_R - cx) / dx);
  else if (dx < -1e-6) bestT = Math.min(bestT, (-HALF_W + BALL_R - cx) / dx);
  if (dz > 1e-6) bestT = Math.min(bestT, (HALF_H - BALL_R - cz) / dz);
  else if (dz < -1e-6) bestT = Math.min(bestT, (-HALF_H + BALL_R - cz) / dz);

  // Circle-ray intersection against every active object ball using inflated radius (2 * BALL_R)
  const rr = (BALL_R * 2) * (BALL_R * 2);
  for (const [id, bx, bz, sunk] of balls) {
    if (id === 0 || sunk) continue;
    const fx = bx - cx, fz = bz - cz;
    const proj = fx * dx + fz * dz;
    if (proj <= 0 || proj > bestT + BALL_R * 2) continue;
    const perpSq = fx * fx + fz * fz - proj * proj;
    if (perpSq > rr) continue;
    const thc = Math.sqrt(Math.max(0, rr - perpSq));
    const tHit = proj - thc;
    if (tHit >= 0 && tHit < bestT) {
      bestT = tHit;
      hitId = id;
      hitX = bx; hitZ = bz;
    }
  }

  const gx = cx + dx * Math.max(0, bestT);
  const gz = cz + dz * Math.max(0, bestT);
  if (hitId < 0) return { gx, gz, hitId: -1, legal: true, ox: 0, oz: 0 };
  const odx = hitX - gx, odz = hitZ - gz, oLen = Math.hypot(odx, odz) || 1;
  return { gx, gz, hitId, legal: canTarget(hitId), ox: odx / oLen, oz: odz / oLen };
}
