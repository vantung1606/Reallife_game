import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { BuildSession } from '../build/session';
import type { Game } from '../game/game';
import { ApiError, money, type Api, type HomeOffice, type HomeStyle, type SpeedView } from '../net/api';
import { Gem } from './gems';
import './house.css';

/** For the middle of a sentence: only the first letter becomes small, names keep theirs. */
export const inline = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);
const count = (n: number) => n.toLocaleString('vi-VN');
export const lasting = (seconds: number) => { const s = Math.max(0, Math.ceil(seconds)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} giờ ${m} phút` : m ? `${m} phút ${s % 60} giây` : `${s} giây`; };

/** Progress of one building site, and diamonds that shorten it. parcel: a plot of one's own; without it, the own house. */
export function SpeedUp({ api, id, name, parcel, onChange }: { api: Api; id: string; name: string; parcel?: string; onChange?: () => void }) {
  const [view, setView] = useState<SpeedView | null>(null), [asked, setAsked] = useState<number | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [note, setNote] = useState(''), loaded = useRef(0), key = useRef(crypto.randomUUID()), sending = useRef(false), [, tick] = useReducer((n: number) => n + 1, 0);
  const take = (v: SpeedView) => { loaded.current = performance.now(); setView(v); }, load = () => api.speed(id, parcel).then(take, e => setError((e as Error).message));
  useEffect(() => { void load(); const second = setInterval(() => tick(0), 1000), fresh = setInterval(() => { if (!sending.current) void load(); }, 20000); return () => { clearInterval(second); clearInterval(fresh); }; }, [parcel]);
  if (!view) return <p>{error || 'Đang xem tiến độ…'}</p>; const w = view.work; if (!w) return <p>Không có công trình nào đang xây.</p>;
  const start = Date.parse(w.startedAt), end = Date.parse(w.endsAt), at = Date.parse(w.now) + performance.now() - loaded.current, left = Math.max(0, (end - at) / 1000), part = Math.min(1, Math.max(0, (at - start) / Math.max(1, end - start))), choice = w.options.find(o => o.percent === asked), missing = choice ? choice.gems - view.balance : 0;
  const pay = async () => {
    if (!choice || sending.current) return; sending.current = true; setBusy(true); setError('');
    try { take(await api.hurry(id, parcel, choice.percent, choice.gems, w.endsAt, key.current)); key.current = crypto.randomUUID(); setAsked(null); setNote(choice.percent === 100 ? 'Thợ dồn hết sức, công trình đang được bàn giao.' : `Đã bớt ${lasting(choice.seconds)}.`); onChange?.(); }
    // Without an answer the same request is sent again under the same key, so that it is never paid twice.
    catch (e) { setError((e as Error).message); if (!(e instanceof ApiError && e.status === 0)) { key.current = crypto.randomUUID(); setAsked(null); await load(); } }
    sending.current = false; setBusy(false);
  };
  return <div class="hurry"><h3>{name}</h3><div data-coach="speed-meter"><p><b>{Math.floor(part * 100)}%</b>{left > 0 ? `, còn ${lasting(left)}` : ', đang bàn giao'}</p><div class="meter" role="progressbar" aria-valuenow={Math.floor(part * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${Math.max(0.01, part)})` }} /></div></div>
    {note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
    {left > 0 && !choice && <><p class="gem-purse">Bạn có <b>{count(view.balance)}</b> <Gem /></p><div class="speeds" data-coach="speed-options">{w.options.map(o => <button key={o.percent} class={o.percent === 100 ? 'primary' : ''} onClick={() => { setAsked(o.percent); setError(''); setNote(''); }}><span>{o.percent === 100 ? 'Hoàn thành ngay' : `Tăng tốc ${o.percent}%`}<small>{o.percent === 100 ? 'xong luôn' : `bớt ${lasting(o.seconds)}`}</small></span><b>{count(o.gems)} <Gem /></b></button>)}</div></>}
    {left > 0 && choice && <div class="bill" role="alertdialog" aria-label="Xác nhận dùng kim cương"><h4>{choice.percent === 100 ? 'Hoàn thành ngay' : `Tăng tốc ${choice.percent}%`}</h4><dl><dt>Đang có</dt><dd>{count(view.balance)} <Gem /></dd><dt>Tốn</dt><dd>{count(choice.gems)} <Gem /></dd>{missing > 0 ? <><dt class="error">Còn thiếu</dt><dd class="error">{count(missing)} <Gem /></dd></> : <><dt>Còn lại</dt><dd>{count(-missing)} <Gem /></dd></>}</dl>
      {missing > 0 && <p>Kiếm thêm ở Menu, mục Kim cương: nhiệm vụ tuần và nhiệm vụ ngày đều có thưởng.</p>}<div class="row"><button disabled={busy} onClick={() => setAsked(null)}>Thôi</button>{missing <= 0 && <button class="primary" disabled={busy} onClick={() => void pay()}>{busy ? 'Đang gửi…' : `Dùng ${count(choice.gems)} kim cương`}</button>}</div></div>}
    {left > 0 && <small>Bạn cứ đi làm việc khác hoặc thoát game, thợ vẫn xây.</small>}</div>;
}

/** The page about work in progress and everything that was built here before. */
export function Works({ s, api, id, office, onChange, onPage }: { s: BuildSession; api: Api; id: string; office: HomeOffice | null; onChange: () => void; onPage: (page: 'level' | 'style') => void }) {
  const work = s.home.work, name = work && (work.kind === 'style' ? `Đổi sang ${inline(s.catalogue.styles.find(q => q.id === work.style)?.name ?? '')}` : `Xây ${s.catalogue.levels[work.level - 1]?.name.toLowerCase()}`), past = office?.history.filter(h => h.finishedAt) ?? [];
  return <>{work ? <SpeedUp key={work.startedAt} api={api} id={id} name={name!} onChange={onChange} /> : <div class="idle"><p>Hiện không có thợ nào làm ở nhà bạn.</p><div class="row"><button class="primary" onClick={() => onPage('level')}>Nâng tầng</button><button onClick={() => onPage('style')}>Đổi kiểu nhà</button></div></div>}
    <h3>Đã xây</h3>{past.length ? <ul class="rows">{past.map(h => { const gems = h.boosts.reduce((n, b) => n + b.gems, 0); return <li key={h.id}><span>{h.name}<small>{new Date(h.finishedAt!).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}{gems > 0 && `, tăng tốc ${h.boosts.length} lần, ${count(gems)} kim cương`}</small></span><b>{money(h.price)}</b></li>; })}</ul> : <p>{office ? 'Chưa có lần nâng cấp nào.' : 'Đang tải…'}</p>}</>;
}

const GROUPS = [['all', 'Tất cả'], ['basic', 'Cơ bản'], ['modern', 'Hiện đại'], ['luxury', 'Cao cấp'], ['special', 'Đặc biệt']] as const, plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const SORTS = { usual: 'Theo nhóm', cheap: 'Giá thấp trước', dear: 'Giá cao trước', level: 'Theo cấp nhà' } as const;
/** Which styles are shown, and in which order. */
export function pickStyles(list: readonly HomeStyle[], words: string, group: string, sort: keyof typeof SORTS): HomeStyle[] {
  const w = plain(words.trim()), found = list.filter(q => (group === 'all' || q.category === group) && (!w || plain(`${q.name} ${q.about}`).includes(w))); return sort === 'usual' ? found : [...found].sort((a, b) => (sort === 'cheap' ? a.price - b.price : sort === 'dear' ? b.price - a.price : a.minLevel - b.minLevel));
}
function HousePicture({ game, s, style }: { game: Game; s: BuildSession; style: number }) { const [url, setUrl] = useState(''), { wall, roof, door, house } = s.draft.look; useEffect(() => { let live = true; void game.housePicture(style, s.level, { wall, roof, door, house }).then(u => { if (live) setUrl(u); }); return () => { live = false; }; }, [style, s.level, wall, roof, door, house]); return url ? <img src={url} width={112} height={112} alt="" /> : <i class="blank" />; }
/** The library of styles. Touching one shows it on the real plot, with the storeys and colours of the own house. */
export function Styles({ game, s, balance, busy, changed, onOrder }: { game: Game; s: BuildSession; balance: number; busy: boolean; changed: boolean; onOrder: (style: number, price: number) => void }) {
  const [words, setWords] = useState(''), [group, setGroup] = useState('all'), [sort, setSort] = useState<keyof typeof SORTS>('usual'), list = pickStyles(s.catalogue.styles, words, group, sort), floors = s.catalogue.levels[s.level - 1].floors, shown = s.styling ?? s.home.style, one = s.catalogue.styles.find(q => q.id === shown)!, price = one.price * floors, own = shown === s.home.style, locked = s.level < one.minLevel;
  return <><div class="finder" data-coach="style-find"><input type="search" placeholder="Tìm kiểu nhà" aria-label="Tìm kiểu nhà" value={words} onInput={e => setWords(e.currentTarget.value)} /><select aria-label="Sắp xếp" value={sort} onChange={e => setSort(e.currentTarget.value as keyof typeof SORTS)}>{Object.entries(SORTS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <div class="chips" role="radiogroup" aria-label="Nhóm kiểu nhà">{GROUPS.map(([k, n]) => <button key={k} role="radio" aria-checked={group === k} onClick={() => setGroup(k)}>{n}</button>)}</div></div>
    <ul class="styles" data-coach="style-list">{list.map(q => <li key={q.id}><button aria-pressed={shown === q.id} onClick={() => s.show('outside', 0, q.id)}><HousePicture game={game} s={s} style={q.id} /><span>{q.name}<small>{q.id === s.home.style ? 'Đang dùng' : s.level < q.minLevel ? `Khóa, cần nhà cấp ${q.minLevel}` : money(q.price * floors)}</small></span></button></li>)}</ul>{!list.length && <p>Không có kiểu nào khớp. Thử từ khác hoặc chọn Tất cả.</p>}
    <div class="offer" data-coach="style-order"><h3>{one.name}</h3><p>{one.about}</p>{own ? <small>Nhà bạn đang theo kiểu này.</small> : locked ? <p class="error">Cần nhà từ cấp {one.minLevel}, nhà bạn đang ở cấp {s.level}. Hãy nâng tầng trước.</p> : s.home.work ? <p class="error">Thợ đang bận ở nhà bạn. Chờ xong hoặc tăng tốc ở mục Tiến độ.</p> : changed ? <small>Hãy làm xong hoặc bỏ bản vẽ trước khi gọi thợ.</small> : <><small>{floors} tầng, xây {one.minutes * floors} phút. Đồ đạc, tường và màu sơn giữ nguyên.</small><button class="primary" disabled={busy || balance < price} onClick={() => onOrder(one.id, price)}>{balance < price ? `Còn thiếu ${money(price - balance)}` : `Đổi sang kiểu này, trả ${money(price)}`}</button></>}</div></>;
}

/** Every level of the house; the next one with its conditions, its materials and the order. */
export function Levels({ s, office, balance, busy, changed, onOrder }: { s: BuildSession; office: HomeOffice | null; balance: number; busy: boolean; changed: boolean; onOrder: (price: number) => void }) {
  // Whoever has a tall house need not scroll past the levels that are done.
  const list = useRef<HTMLOListElement>(null), n = office?.next, checked = !!n; useEffect(() => { list.current?.querySelector('.shown')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [s.showing, s.level, checked]);
  const ready = !!n?.checks.every(c => c.ok || c.code === 'money');
  return <>{s.home.work && <p class="note">Thợ đang làm ở nhà bạn. Xem ở mục Tiến độ.</p>}<ol class="levels" ref={list}>{s.catalogue.levels.map(l => { const own = l.level === s.level, next = l.level === s.level + 1, shown = (s.showing || s.level) === l.level; return <li key={l.level} class={shown ? 'shown' : ''}>
    <button aria-pressed={shown} data-coach={next ? 'level-next' : undefined} onClick={() => s.show('outside', own ? 0 : l.level)}><b>{l.level}</b><span>{l.name}<small>{l.floors} tầng, {own ? 'nhà của bạn bây giờ' : l.level < s.level ? 'đã qua' : `${money(l.price)}, xây ${l.minutes} phút`}</small></span></button>
    {shown && <><p>{l.description}</p>{l.level > s.level + 1 && <small>Phải xây xong {s.catalogue.levels[l.level - 2].name.toLowerCase()} trước.</small>}
      {next && !s.home.work && (!n ? <small>Đang kiểm tra điều kiện…</small> : <><ul class="checks" data-coach="level-checks">{n.checks.map(c => <li key={c.code} class={c.ok ? 'ok' : 'no'}><svg viewBox="0 0 24 24" aria-label={c.ok ? 'Đạt' : 'Chưa đạt'}><path d={c.ok ? 'M5 12.500l4.500 4.500L19 7.500' : 'M6 6l12 12M18 6 6 18'} /></svg><span><b>{c.name}</b> {c.text}{c.fix && <em>{c.fix}</em>}</span></li>)}</ul>
        <details class="materials" data-coach="level-materials"><summary>Vật liệu, đã tính trong giá</summary><dl>{n.materials.map(m => <><dt>{m.name}</dt><dd>{count(m.amount)} {m.unit}</dd></>)}</dl></details>
        {changed ? <small>Hãy làm xong hoặc bỏ bản vẽ trước khi gọi thợ.</small> : <button class="primary" data-coach="level-order" disabled={busy || !ready || balance < n.price} onClick={() => onOrder(n.price)}>{!ready ? 'Chưa đủ điều kiện' : balance < n.price ? `Còn thiếu ${money(n.price - balance)}` : `Gọi thợ xây, trả ${money(n.price)}`}</button>}</>)}</>}</li>; })}</ol></>;
}
