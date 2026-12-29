import type { Sound } from '../game/audio';

export interface SeatView { who: string | null; name: string; score: number; /** Chips won or lost in the game that is over. */ net: number; bot: boolean; away: boolean; count: number; plays: boolean; passed: boolean; /** Who is done: 1 for the first. */ place: number; stuck: boolean; won: number | null; rest: number[] | null }
export interface TableView { id: number; /** Whoever knows it may come in. */ code: string; host: string; open: boolean; bots: boolean; games: number; /** Chips for a point, 0 for fun. */ stake: number; stakes: number[]; /** What is set aside for a game: nobody can lose more. */ held: number; chips: number | null; dealing: boolean; phase: 'wait' | 'play' | 'over'; me: number; left: number; limit: number; turn: number; must: number; white: string | null; hand: number[]; pile: number[]; owner: number; seats: SeatView[] }
export interface Listed { id: number; code: string | null; stake: number; host: string | null; open: boolean; playing: boolean; players: number; full: boolean }
export interface CardNews { what: 'play' | 'cut' | 'pass' | 'trick' | 'out' | 'stuck' | 'white' | 'over'; seat: number; amount: number; other: number; text: string }
export type CardMessage = { t: 'tl'; room: TableView | null; news?: CardNews[] } | { t: 'tls'; rooms: Listed[] } | { t: 'tlinvite'; room: number; from: string } | { t: 'tlsay'; seat: number; n: number };
const KINDS = new Set(['tl', 'tls', 'tlinvite', 'tlsay']);
export const isCards = (m: { t: string }): m is CardMessage => KINDS.has(m.t);
/** The same as CardTables.Words on the server. */
export const WORDS = ['Chặt nè!', 'Nhanh lên bạn ơi', 'Hay quá!', 'Thôi xong rồi', 'Haha', 'Ván nữa nhé!'];
interface Links { send(m: object): void; sound: Sound; changed(): void }

/** The card table as the player sees it. Nothing is decided here. */
export class Cards {
  rooms: Listed[] = []; room: TableView | null = null; invite: { room: number; from: string; at: number } | null = null; /** When the clock of the turn, or of the pause, runs out. */ ends = 0; /** The table is out of sight, but the game goes on. */ small = false; /** A room was asked for just now: only then the table opens by itself. */ private asked = -99;
  /** What is shown for a moment: over the table, and beside every seat. */ shout: { text: string; at: number; good: boolean } | null = null; readonly said = new Map<number, { text: string; at: number }>(); private bell = '';
  constructor(private readonly links: Links) {}
  get mine() { const r = this.room; return !!r && r.phase === 'play' && r.turn === r.me; }
  receive(m: CardMessage, now: number) {
    const { sound } = this.links; switch (m.t) {
      case 'tls': this.rooms = m.rooms; break;
      case 'tlinvite': this.invite = { room: m.room, from: m.from, at: now }; sound.chat(); break;
      case 'tlsay': this.said.set(m.seat, { text: WORDS[m.n] ?? '', at: now }); sound.chat(); break;
      case 'tl': {
        const was = this.room; this.room = m.room; if (!m.room) { this.small = false; this.said.clear(); this.shout = null; break; } if (!was || was.id !== m.room.id) { this.small = now - this.asked > 12; this.asked = -99; this.invite = null; } if (was?.phase !== 'play' && m.room.phase === 'play') { this.said.clear(); this.shout = null; } this.ends = now + m.room.left; const r = m.room, name = (s: number) => (s === r.me ? 'Bạn' : (r.seats[s]?.name ?? '').replace(' (máy)', ''));
        for (const n of m.news ?? []) {
          if (n.what === 'play') sound.card(0.8); else if (n.what === 'pass') { this.said.set(n.seat, { text: 'Bỏ lượt', at: now }); sound.card(0.25); } else if (n.what === 'cut') { this.shout = { text: `${name(n.seat)} chặt ${name(n.other).toLowerCase() === 'bạn' ? 'bạn' : name(n.other)}!`, at: now, good: n.other !== r.me }; sound.card(1); sound.failure(); navigator.vibrate?.(60); }
          else if (n.what === 'out') this.said.set(n.seat, { text: ['Nhất!', 'Nhì!', 'Ba!'][n.amount - 1] ?? 'Xong', at: now }); else if (n.what === 'stuck') this.said.set(n.seat, { text: 'Cóng!', at: now }); else if (n.what === 'white') this.shout = { text: `${name(n.seat)} tới trắng: ${n.text}!`, at: now, good: n.seat === r.me }; else if (n.what === 'over') { if (n.seat === r.me) sound.success(); else sound.failure(); }
        }
        const bell = this.mine ? `${r.id}:${r.games}:${r.hand.length}:${r.pile.join()}` : ''; if (bell && bell !== this.bell) { sound.chat(); navigator.vibrate?.(25); } this.bell = bell;
      }
    }
    this.links.changed();
  }
  clear() { this.room = null; this.invite = null; this.rooms = []; this.links.changed(); }
  private send(a: string, n = 0, text = '') { this.links.send({ t: 'tl', a, n, text }); }
  private wants() { this.asked = performance.now() / 1000; }
  open(now: boolean, stake = 10, bots = true, locked = false) { this.wants(); this.send('open', now ? 1 : 0, `${stake}:${bots ? 1 : 0}:${locked ? 1 : 0}`); } code(text: string) { this.wants(); this.send('code', 0, text); } quick() { this.wants(); this.send('quick'); } join(room: number) { this.wants(); this.send('join', room); this.invite = null; this.links.changed(); } leave() { this.send('leave'); } start() { this.send('start'); } stake(n: number) { this.send('stake', n); } bots(on: boolean) { this.send('bots', on ? 1 : 0); } lock(on: boolean) { this.send('lock', on ? 1 : 0); }
  out(who: string) { this.send('out', 0, who); } ask(who: string) { this.send('invite', 0, who); } play(cards: readonly number[]) { this.send('play', 0, [...cards].sort((a, b) => a - b).join()); } pass() { this.send('pass'); } /** Awake again: the computer stops playing for the player. */ here() { this.send('here'); } say(n: number) { this.send('say', n); }
  show(on: boolean) { this.small = !on; this.links.changed(); } dismiss() { this.invite = null; this.links.changed(); }
}
