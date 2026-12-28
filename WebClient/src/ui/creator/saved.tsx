import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Api, SavedLook } from '../../net/api';
import { type Draft, kept, tidy } from './draft';
import { Pic } from './icons';

const PLACES = [1, 2, 3, 4, 5, 6];
/** Six looks that the account keeps, for this and every other character. */
export function SavedLooks({ game, api, draft, owned, onLoad }: { game: Game; api: Api; draft: Draft; owned: ReadonlySet<string>; onLoad: (d: Draft) => void }) {
  const [looks, setLooks] = useState<SavedLook[] | null>(null), [faces, setFaces] = useState<Record<number, string>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const draw = async (l: SavedLook) => { const url = await game.pictureOf({ gender: l.gender, appearance: l.appearance, items: l.items }); setFaces(f => ({ ...f, [l.place]: url })); };
  const load = async () => { const all = await api.looks(); setLooks(all); for (const l of all) await draw(l); }, act = async (work: () => Promise<unknown>) => { setBusy(true); setError(''); try { await work(); await load(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  useEffect(() => { load().catch(e => setError((e as Error).message)); }, []);
  return <>{error && <p class="error" role="alert">{error}</p>}<ul class="cc-looks">{PLACES.map(n => { const l = looks?.find(q => q.place === n); return <li key={n}>{l ? <><button type="button" class="cc-look" disabled={busy} aria-label={l.name ? `Mặc ${l.name}` : `Dùng mẫu ${n}`} onClick={() => onLoad(kept({ gender: l.gender, appearance: l.appearance, items: l.items }, owned))}>{faces[n] ? <img src={faces[n]} width={128} height={128} alt="" /> : <Pic name="face" />}</button><input class="cc-name" key={l.name ?? ''} defaultValue={l.name ?? ''} maxLength={24} placeholder="Đặt tên" aria-label={`Tên mẫu ${n}`} disabled={busy} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => { const name = e.currentTarget.value.trim() || null; if (name !== l.name) void act(() => api.saveLook(n, l.gender, l.appearance, l.items, name)); }} /><div><button type="button" disabled={busy} onClick={() => void act(() => api.saveLook(n, draft.gender, tidy(draft.appearance), [...draft.items], l.name))}>Lưu đè</button><button type="button" disabled={busy} aria-label={`Xóa mẫu ${n}`} onClick={() => void act(() => api.dropLook(n))}><Pic name="bin" /></button></div></> : <button type="button" class="cc-look empty" disabled={busy || !looks} onClick={() => void act(() => api.saveLook(n, draft.gender, tidy(draft.appearance), [...draft.items]))}><Pic name="save" />Lưu vào đây</button>}</li>; })}</ul></>;
}
