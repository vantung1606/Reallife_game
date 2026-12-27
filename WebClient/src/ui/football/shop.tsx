import { useState } from 'preact/hooks';
import { money, type FootballGood } from '../../net/api';
import type { Inner } from './page';
import { Good, InKit, Pick, useWork } from './parts';
import { dayOf, hourOf, KINDS } from './words';

export const WORN = new Set(['shirt', 'keeper', 'bib', 'shorts', 'socks', 'boots', 'gloves', 'band', 'wrist']);
const state = (g: FootballGood) => (g.owned ? 'Của bạn' : g.until ? `Thuê tới ${hourOf(g.until)} ${dayOf(g.until)}` : '');
/** The shop beside the pitch: everything can be looked at, tried on, bought or rented for a while. */
export function FootballShop(p: Inner) {
  const { game, info } = p, [kind, setKind] = useState('ball'), [open, setOpen] = useState<string | null>(null), good = info.goods.find(g => g.code === open), kinds = KINDS.find(k => k[0] === kind)![2]; if (good) return <Detail {...p} good={good} onBack={() => setOpen(null)} />;
  return <><Pick label="Loại hàng" value={kind} of={KINDS.map(([k, n]) => [k, n] as const)} onPick={setKind} /><ul class="goods">{info.goods.filter(g => kinds.includes(g.kind)).map(g => <li key={g.code}><button onClick={() => setOpen(g.code)}><Good game={game} code={g.code} /><b>{g.name}</b>{state(g) ? <small class="have">{state(g)}</small> : <small>{g.price ? money(g.price) : 'Miễn phí'}{info.level < g.minLevel ? `, cấp ${g.minLevel}` : ''}</small>}</button></li>)}</ul></>;
}
function Detail({ game, api, id, info, setInfo, here, onChange, good: g, onBack, onTab }: Inner & { good: FootballGood; onBack: () => void }) {
  const [team, setTeam] = useState(0), [on, setOn] = useState(false), [ask, setAsk] = useState<'buy' | 'rent' | null>(null), [key, setKey] = useState(crypto.randomUUID()), { busy, run, said } = useWork(), low = info.level < g.minLevel, worn = WORN.has(g.kind), sports = g.code !== 'giay_san_co' && g.code !== 'giay_futsal' && g.code !== 'giay_tap' && g.kind !== 'gloves' && g.kind !== 'band';
  const pay = () => run(async () => { try { setInfo(await api.footballGood(id, g.code, ask === 'rent', key)); } catch (e) { if ((e as { code?: string }).code !== 'offline') setKey(crypto.randomUUID()); throw e; } setKey(crypto.randomUUID()); setAsk(null); game.sound.cash(); game.football?.dressed(); onChange(); return ask === 'rent' ? `Đã thuê ${g.name.toLowerCase()} trong ${g.rentMinutes} phút.` : `Đã mua ${g.name.toLowerCase()}.`; });
  const others = info.kit.items.filter(c => info.goods.find(o => o.code === c)?.kind !== g.kind);
  return <article class="good-page"><button class="to-book" onClick={onBack}>Về cửa hàng</button>{on ? <InKit game={game} items={[g.code, ...others]} team={team} keeper={g.kind === 'keeper' || g.kind === 'gloves'} number={info.kit.number} back={g.kind === 'shirt'} /> : <Good game={game} code={g.code} team={sports ? team : 0} large name={g.name} />}<h3>{g.name}</h3><p>{g.about}</p>
    {worn && <><div class="row"><button aria-pressed={on} onClick={() => setOn(!on)}>{on ? 'Xem riêng món này' : 'Thử lên người'}</button></div>{sports && <Pick label="Màu đội" value={team} of={[[0, 'Đỏ'], [1, 'Xanh'], [2, 'Vàng'], [6, 'Trắng']] as const} onPick={setTeam} />}</>}
    <dl><dt>Giá mua</dt><dd>{g.price ? money(g.price) : 'Miễn phí'}</dd>{g.rent !== null && <><dt>Giá thuê</dt><dd>{money(g.rent)} cho {g.rentMinutes} phút</dd></>}<dt>Điều kiện</dt><dd>{g.minLevel > 1 ? `Cấp bóng đá ${g.minLevel}` : 'Ai cũng mua được'}</dd><dt>Kho</dt><dd>Luôn có hàng</dd>{state(g) && <><dt>Hiện tại</dt><dd class="in">{state(g)}</dd></>}</dl>{said}
    {ask ? <div class="confirm"><p>{ask === 'rent' ? `Thuê ${g.name.toLowerCase()} ${g.rentMinutes} phút, hết giờ tự trả lại cửa hàng.` : `Mua ${g.name.toLowerCase()}, dùng mãi.`}</p><div class="row"><button class="primary" disabled={busy} onClick={() => void pay()}>{busy ? 'Đang trả tiền…' : `Trả ${money((ask === 'rent' ? g.rent : g.price) ?? 0)}`}</button><button onClick={() => setAsk(null)}>Thôi</button></div></div>
      : g.owned ? <button class="primary" onClick={() => onTab(worn ? 'kit' : 'play')}>{worn ? 'Mặc món này' : 'Vào phòng đá để dùng'}</button> : <div class="row"><button class="primary" disabled={!here || low} onClick={() => setAsk('buy')}>Mua</button>{g.rent !== null && <button disabled={!here || low} onClick={() => setAsk('rent')}>{g.until ? 'Thuê thêm giờ' : 'Thuê'}</button>}</div>}
    {!here && <small>Tới cửa hàng cạnh sân để mua hoặc thuê.</small>}{low && <small>Bạn đang ở cấp bóng đá {info.level}. Đá thêm vài trận để lên cấp.</small>}</article>;
}
