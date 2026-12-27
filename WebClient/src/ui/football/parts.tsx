import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { TEAM_HUES, teamColor } from '../../football/kit';
import type { Football } from '../../football/session';
import type { Game } from '../../game/game';

/** Football as it is now; the page is drawn again when a room, a pitch or an invitation changes. */
export function useFootball(game: Game): Football | null { const [, tick] = useState(0); useEffect(() => game.on('football', () => tick(n => n + 1)), []); return game.football; }
/** A picture that is drawn from the real model. */
function Drawn({ make, of, name, size }: { make: () => Promise<string>; of: string; name: string; size: number }) { const [url, setUrl] = useState(''); useEffect(() => { let live = true; void make().then(u => live && setUrl(u)); return () => { live = false; }; }, [of]); return url ? <img class="kit-picture" src={url} alt={name} width={size} height={size} /> : <span class="kit-picture" role="img" aria-label={name} />; }
export const Good = ({ game, code, team = 0, large = false, name = '' }: { game: Game; code: string; team?: number; large?: boolean; name?: string }) => <Drawn make={() => game.goodPicture(code, team, large ? 384 : 192)} of={`${code} ${team} ${large}`} name={name} size={large ? 260 : 96} />;
export const InKit = ({ game, items, team, keeper, number, back }: { game: Game; items: readonly string[]; team: number; keeper: boolean; number: number; back: boolean }) => <Drawn make={() => game.inKit(items, team, keeper, number, back)} of={`${items.join()} ${team} ${keeper} ${number} ${back}`} name="Bạn trong bộ đồ này" size={320} />;
/** The colors of all teams. taken: what the other side wears. */
export function Hues({ value, taken, label, onPick }: { value: number; taken?: number; label: string; onPick: (hue: number) => void }) { return <div class="hues" role="radiogroup" aria-label={label}>{TEAM_HUES.map((t, k) => <button key={t.name} role="radio" aria-checked={value === k} aria-label={t.name} title={t.name} disabled={k === taken} style={{ '--hue': teamColor(k) }} onClick={() => onPick(k)} />)}</div>; }
export const Pick = <T extends string | number>({ value, of, label, onPick }: { value: T; of: readonly (readonly [T, ComponentChildren, boolean?])[]; label: string; onPick: (v: T) => void }) => <div class="choice small" role="group" aria-label={label}>{of.map(([v, n, off]) => <button key={v} aria-pressed={value === v} disabled={off} onClick={() => onPick(v)}>{n}</button>)}</div>;
/** Runs one thing at a time and keeps what went wrong. */
export function useWork() { const [busy, setBusy] = useState(false), [error, setError] = useState(''), [note, setNote] = useState(''); const run = async (what: () => Promise<string | void>) => { if (busy) return; setBusy(true); setError(''); setNote(''); try { setNote((await what()) ?? ''); } catch (e) { setError((e as Error).message); } setBusy(false); }; return { busy, run, said: <>{note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}</> }; }
