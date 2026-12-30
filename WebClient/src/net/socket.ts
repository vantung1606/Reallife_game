import type { CardMessage } from '../cards/session';
import type { PoolMessage } from '../billiards/session';
import type { CharacterLook } from '../people/look';
import type { Room } from '../world/interior';
import type { VehicleState } from '../world/traffic';
import type { BikeNetState } from '../world/bicycle-view';
import type { FestivalState } from '../world/festival';
import type { HomeState, LotState } from '../world/types';
import type { WeatherKind } from '../world/weather';
import type { Incident } from '../world/trouble';
import type { CatchNews, LineNews, PullNews } from '../fishing/protocol';
import type { BedState, CropInfo } from '../world/gardens';
import type { StreetMessage, PetState } from './street';
import type { CellState, FarmCropInfo } from '../farm/plant';
import type { FarmState, LandPrice } from '../farm/session';
import type { BadmintonMessage } from '../badminton/protocol';
import type { FootballMessage } from '../football/protocol';
/** A shift in progress; station is where the next task waits. */
export interface Shift { title: string; done: number; total: number; station: number; label: string; wage: number; level: number; /** A parcel: where it goes and how many seconds the way should take. */ target?: { x: number; z: number }; seconds?: number }
export interface SocialNews { kind: 'request' | 'accepted' | 'message' | 'invite' | 'changed'; from?: string; name?: string; more?: { text?: string; x?: number; z?: number; label?: string } }
export interface Task { text: string; hint: string; options: string[]; ordered: boolean; picks: number; place: string }
/** Where the player is in the guided first days. mission and the step fields are null when nothing is active. */
export interface Quest { status: 'active' | 'skipped' | 'finished'; guide: string; role: string; praise: string | null; mission: number | null; title: string | null; say: string | null; step: number; steps: number | null; text: string | null; hint: string | null; touch: string | null; amount: number; count: number | null; station: string | null; target: Place | null; missions: { id: number; title: string; steps: string[]; reward: number; done: boolean }[] }
/** A checkup: how many stops are done, the station of the next, and what came out of it. */
export interface ExamState { step: number; steps: string[]; station: number | null; periodic: boolean | null; result?: { before: number; after: number; state: string; pulse: number; systolic: number; diastolic: number; findings: { code: string; name: string; advice: string }[]; paid: number; due: string } }
export interface Place { x: number; z: number; label: string }
export interface Talk { id: number; name: string; /** What this person is, as the player sees it. */ role: string; text: string; goto: Place | null; /** A page that shows more about it. */ open: string | null; topics: { id: string; label: string }[] }
/** A player's car. riders are actor numbers or 0; flags: 1 locked, 2 the receiver's own, 4 being repaired. */
export type OwnedState = [id: number, model: number, color: number, x: number, z: number, yaw: number, lamps: number, driver: number, passenger: number, flags: number, /** Six percentages in one number, to the base of 101. */ dents: number];
/** Work began or ended somewhere in the city; x and z lie in front of the plot. */
export interface CityNews { text: string; label: string; x: number; z: number }
/** A plot with a business of a player. */
export type ShopState = [lot: number, name: string, style: 'cafe' | 'shop'];
/** Experience of the whole life in the city; from and next are where this level begins and ends. */
export interface LevelInfo { level: number; xp: number; from: number; next: number | null }
export interface Achieved { name: string; about: string; xp: number; title: string | null; gifts: string[] }
export type ActorState = [id: number, x: number, z: number, yaw: number, motion: string];
/** Taking passengers, and the passenger or parcel that is under way. x, z: where to go now. */
export interface Trips { duty: boolean; trip: { kind: 'ride' | 'parcel'; aboard: boolean; who: string | null; guestId?: number | null; label: string; fare: number; seconds: number; x: number; z: number } | null }
export type ServerMessage = BadmintonMessage | CardMessage | PoolMessage | { t: 'lap'; s: number | null; done?: number; time?: number; best?: number; record?: boolean } | FootballMessage | StreetMessage
  | { t: 'hello'; id: number; x: number; z: number; step: number; speeds: number[]; minute: number; energy: number; needs: number[]; health: number; tired: number; vehicles: [number, number][]; homes: HomeState[]; shops: ShopState[]; weather: WeatherKind; festival: FestivalState; now: number; lots: LotState[]; crops: CropInfo[]; beds: BedState[]; dents?: { id: number; d: number[] }[]; farms: FarmState[]; farmcrops: FarmCropInfo[]; farmland: LandPrice[] }
  | { t: 'farms'; farms: FarmState[] } | { t: 'farmcrops'; crops: FarmCropInfo[]; land: LandPrice[] } | { t: 'plot'; id: number; all: boolean; cells: CellState[] } | { t: 'farmed'; what: string; plot: number; cells: number[]; crop: string | null; picked: number; quality: number; xp: number; total: number }
  | { t: 'farmlevel'; level: number; title: string; money: number; crops: string[] } | { t: 'farmgift'; name: string; size: number; x: number; z: number }
  | ({ t: 'festival' } & FestivalState) | { t: 'litter'; id: number; left: number; name: string } | { t: 'cleaned'; people: number }
  | { t: 'weather'; kind: WeatherKind } | { t: 'shops'; list: ShopState[] } | { t: 'business' } | { t: 'lots'; now: number; lots: LotState[] } | { t: 'city'; news?: CityNews }
  | ({ t: 'trip' } & Trips)
  | ({ t: 'quest' } & Quest) | { t: 'step'; amount: number } | { t: 'reward'; amount: number; title: string; /** Who gives it, if not the neighbourhood. */ from?: string } | ({ t: 'level' } & LevelInfo) | ({ t: 'feat' } & Achieved) | { t: 'title'; id: number; title: string | null }
  | ({ t: 'line' } & LineNews) | ({ t: 'pull' } & PullNews) | ({ t: 'catch' } & CatchNews) | { t: 'tackle' }
  | ({ t: 'talk' } & Talk) | { t: 'horn'; x: number; z: number } | { t: 'bell'; x: number; z: number } | { t: 'jump'; id: number } | ({ t: 'incident' } & Incident) | { t: 'say'; id: number; text: string }
  | { t: 'door'; lot: number; mine?: boolean; lights?: boolean; open?: boolean; room?: Room } | { t: 'doorstate'; open: boolean } | { t: 'room'; x: number; z: number; yaw: number; /** The player walked through the open door: nothing jumps. */ walk?: boolean; mine?: boolean; /** The same visit goes on: the owner changed the house. */ again?: boolean; lights?: boolean; open?: boolean; room: Room | null } | { t: 'act'; seconds: number; label?: string; motion?: string; yaw?: number }
  | { t: 'home'; home: HomeState } | { t: 'light'; on: boolean } | { t: 'open'; panel: string; /** Football: which page, and which pitch it is about. */ tab?: string; pitch?: number; /** Farms: the plot it is about. */ plot?: number } | { t: 'beds'; beds: BedState[] } | { t: 'picked'; code: string; name: string; quantity: number; xp: number; total: number; level: number; up: boolean } | { t: 'seat'; x: number; z: number; yaw: number; rise: [number, number] }
  | ({ t: 'shift' } & Shift) | { t: 'paid'; gross: number; tax: number; level: number; done: number; total: number; good: number; extra: number } | ({ t: 'task' } & Task) | { t: 'answer'; done: boolean; right: number[] } | { t: 'needs'; v: number[]; h: number } | ({ t: 'clinic' } & ExamState) | { t: 'bag' } | { t: 'energy'; value: number } | { t: 'money' } | { /** An order was paid; what it was stands on the page of diamonds. */ t: 'order'; code: string } | { t: 's'; q: number; x: number; z: number; n: number; a: ActorState[]; v: VehicleState[]; o: OwnedState[]; bk?: BikeNetState[]; pt?: PetState[]; myb?: [number, number, number, number, number] | null; /** The car the player sits in: x, z, yaw, speed, steer. */ c: [number, number, number, number, number] | null }
  | { t: 'car'; id: number; x: number; z: number; yaw: number; seat?: 'driver' | 'passenger'; model?: number; top?: number; pull?: number; drift?: number; d?: number[]; speed?: number; steer?: number }
  | { t: 'bike'; id: number; /** Its place in BIKE_MODELS. */ model?: number; /** Behind the rider, along for the ride. */ back?: boolean; x: number; z: number; yaw: number; speed?: number; steer?: number }
  | { t: 'fuel'; /** Percent of the tank. */ left: number; range: number; filling: boolean } | { t: 'bus'; state: 'wait' | 'ride' | 'there' | 'missed' | 'off'; to?: string; left?: number }
  | { t: 'poker'; table: import('./api').PokerView }
  | { t: 'said'; room: string; id: number; who: string; name: string; text: string; at: string }
  | { t: 'ring'; parcel: string; code: number; who: string; name: string; label: string }
  | { t: 'lock'; locked: boolean }
  | { t: 'actor'; id: number; name: string; npc: boolean; /** The character of a player. */ key?: string; /** Earned by an achievement. */ title?: string | null; /** On stage: nobody to talk to. */ busy?: boolean; look: CharacterLook } | ({ t: 'social' } & SocialNews) | { t: 'gone'; id: number } | { t: 'chat'; id: number; name: string; text: string } | { t: 'notice'; text: string } | { t: 'bye'; reason: string };

/** Notices a connection that is open in name only: the city speaks ten times a second, so a long silence means the line is dead. */
export class Silence {
  private last = 0; private seen = 0;
  constructor(private readonly limit: number) {}
  heard(now: number) { this.last = this.seen = now; }
  /** Asked every two seconds. After a page has slept, the silence is counted anew. */
  check(now: number) { if (now - this.seen > 5000) this.last = now; this.seen = now; return now - this.last > this.limit; }
}

/** Realtime connection. Reconnects by itself with growing pauses, using a fresh one-time ticket each time. */
export class WorldSocket {
  private socket: WebSocket | null = null;
  private stopped = false;
  private attempt = 0; private waiting = 0; private readonly silence = new Silence(8000); private readonly watch: number;
  /** The network is back: no reason to wait out the pause. */
  private readonly back = () => { if (this.waiting) { clearTimeout(this.waiting); this.waiting = 0; this.attempt = 0; void this.open(); } };
  constructor(private readonly ticket: () => Promise<string>, private readonly onMessage: (m: ServerMessage) => void, private readonly onState: (s: 'online' | 'connecting' | 'replaced' | 'closed') => void) {
    addEventListener('online', this.back); this.watch = window.setInterval(() => { const s = this.socket; if (s && s.readyState <= WebSocket.OPEN && this.silence.check(performance.now())) this.abandon(s); }, 2000); void this.open();
  }
  private abandon(s: WebSocket) { this.socket = null; s.onclose = s.onmessage = null; s.close(); this.retry(); }
  private quit() { this.stopped = true; clearTimeout(this.waiting); clearInterval(this.watch); removeEventListener('online', this.back); }
  private async open() {
    if (this.stopped) return;
    this.onState('connecting');
    try {
      const ticket = await this.ticket(); if (this.stopped) return;
      const s = this.socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?ticket=${encodeURIComponent(ticket)}`);
      this.silence.heard(performance.now()); s.onmessage = e => { this.silence.heard(performance.now()); let m: ServerMessage; try { m = JSON.parse(e.data as string) as ServerMessage; } catch { return; } if (m.t === 'hello') { this.attempt = 0; this.onState('online'); } if (m.t === 'bye') { this.quit(); this.onState('replaced'); } this.onMessage(m); };
      s.onerror = () => { if (this.socket === s && s.readyState < WebSocket.CLOSING) s.close(); };
      s.onclose = () => { if (this.socket === s) { this.socket = null; this.retry(); } };
    } catch (e) { const status = (e as { status?: number } | null)?.status; if (status === 401 || status === 403) { this.quit(); this.onState('closed'); return; } this.retry(); }
  }
  private retry() { if (this.stopped) return; this.onState('connecting'); this.waiting = window.setTimeout(() => { this.waiting = 0; void this.open(); }, Math.min(15000, 600 * 2 ** this.attempt++) * (0.7 + Math.random() * 0.6)); }
  send(m: object) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }
  /** Resolves once the server has closed the connection, after it saved the position. */
  close(): Promise<void> { this.quit(); const s = this.socket; this.socket = null; this.onState('closed'); if (!s || s.readyState > 1) return Promise.resolve(); return new Promise(done => { s.onclose = () => done(); s.close(); setTimeout(done, 2000); }); }
}
