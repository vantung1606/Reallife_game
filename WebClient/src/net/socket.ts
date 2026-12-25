import type { CharacterLook } from '../character/character';
export type ActorState = [id: number, x: number, z: number, yaw: number, motion: string];
export type ServerMessage =
  | { t: 'hello'; id: number; x: number; z: number; step: number; speeds: number[]; minute: number } | { t: 's'; q: number; x: number; z: number; n: number; a: ActorState[] }
  | { t: 'actor'; id: number; name: string; npc: boolean; look: CharacterLook } | { t: 'gone'; id: number } | { t: 'chat'; id: number; name: string; text: string } | { t: 'notice'; text: string } | { t: 'bye'; reason: string };

/** Realtime connection. Reconnects by itself with growing pauses, using a fresh one-time ticket each time. */
export class WorldSocket {
  private socket: WebSocket | null = null;
  private stopped = false;
  private attempt = 0;
  constructor(private readonly ticket: () => Promise<string>, private readonly onMessage: (m: ServerMessage) => void, private readonly onState: (s: 'online' | 'connecting' | 'replaced' | 'closed') => void) { void this.open(); }
  private async open() {
    if (this.stopped) return;
    this.onState('connecting');
    try {
      const ticket = await this.ticket(); if (this.stopped) return;
      const s = this.socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?ticket=${encodeURIComponent(ticket)}`);
      s.onmessage = e => { const m = JSON.parse(e.data as string) as ServerMessage; if (m.t === 'hello') { this.attempt = 0; this.onState('online'); } if (m.t === 'bye') { this.stopped = true; this.onState('replaced'); } this.onMessage(m); };
      s.onclose = () => { if (this.socket === s) { this.socket = null; this.retry(); } };
    } catch { this.retry(); }
  }
  private retry() { if (this.stopped) return; this.onState('connecting'); setTimeout(() => void this.open(), Math.min(15000, 600 * 2 ** this.attempt++) * (0.7 + Math.random() * 0.6)); }
  send(m: object) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)); }
  /** Resolves once the server has closed the connection, after it saved the position. */
  close(): Promise<void> { this.stopped = true; const s = this.socket; this.socket = null; this.onState('closed'); if (!s || s.readyState > 1) return Promise.resolve(); return new Promise(done => { s.onclose = () => done(); s.close(); setTimeout(done, 2000); }); }
}
