import { useEffect, useRef, useState } from 'preact/hooks';
import { money, type Api, type CharacterDetail, type Parcel } from '../net/api';
import { Star, type Favourites } from './favourites';
import { ZONES } from './labels';
import { PATHS } from './mobile/icons';
import { Failed, Loading } from './window/states';
import { Window } from './window/window';

const PRIVATE = 'Cá nhân, không công khai tên';
export function Owned({ api, id, onPick }: { api: Api; id: string; onPick: (p: Parcel) => void }) {
  const [list, setList] = useState<Parcel[]>([]); useEffect(() => { api.properties(id).then(setList, () => {}); }, []);
  return list.length ? <><h3>Đất của bạn</h3><ul class="rows">{list.map(p => <li key={p.parcelId}><button onClick={() => onPick(p)}><span>{p.address.split(',')[0]}<small>{p.areaM2.toLocaleString('vi-VN')} m²</small></span>{p.listing && <b>Đang bán</b>}</button></li>)}</ul></> : null;
}

export function ParcelCard({ favourites, onPlan, api, id, me, home, balance, onGuide, onChange, onClose, onBack, onCover }: { onBack?: () => void; onCover: (bottom: number, right: number) => void; favourites: Favourites; onPlan: () => void; api: Api; id: string; me: CharacterDetail; home: boolean; balance: number; onGuide: (p: Parcel) => void; onChange: () => void; onClose: () => void }) {
  const [p, setP] = useState<Parcel | null>(null), [past, setPast] = useState<Awaited<ReturnType<Api['history']>>>([]), [asking, setAsking] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), key = useRef(crypto.randomUUID());
  const load = () => Promise.all([api.parcel(id).then(setP), api.history(id).then(setPast)]).catch(e => setError(e.message)); useEffect(() => { void load(); }, [id]);
  if (!p) return <Window id="parcel" layer="card" kind="parcel" title={'Lô đất'} mark={{ d: PATHS.pin, color: '#c27c1c' }} onClose={onClose} onBack={onBack} backName="Về bản đồ" onCover={onCover}>{error ? <Failed text={error} onRetry={() => { setError(''); void load(); }} /> : <Loading />}</Window>;
  const act = async (work: () => Promise<void>, done: string) => { setBusy(true); setError(''); try { await work(); setMessage(done); setAsking(false); key.current = crypto.randomUUID(); await load(); onChange(); } catch (e) { setError((e as Error).message); await load(); } finally { setBusy(false); } };
  const mine = p.owner.mine, listing = p.listing;
  return <Window id="parcel" layer="card" kind="parcel" title={p.placeName ?? p.address.split(',')[0]} mark={{ d: PATHS.pin, color: '#c27c1c' }} onClose={onClose} onBack={onBack} backName="Về bản đồ" onCover={onCover}><p>{p.address}</p>{favourites.error && <p class="error" role="alert">{favourites.error}</p>}
    <dl><dt>Mã thửa</dt><dd>{p.parcelCode}</dd><dt>Diện tích</dt><dd>{p.areaM2.toLocaleString('vi-VN')} m²</dd><dt>Quy hoạch</dt><dd>{ZONES[p.zoningCode] ?? p.zoningCode}</dd><dt>Chủ sở hữu</dt><dd>{mine ? 'Bạn' : p.owner.name ?? PRIVATE}</dd><dt>Giá tham khảo</dt><dd>{money(p.referencePrice)}</dd></dl>
    {message && <p class="note" role="status">{message}</p>}{error && <p class="error" role="alert">{error}</p>}
    <div class="row"><Star favourites={favourites} parcel={id} /><button onClick={() => onGuide(p)}>Chỉ đường</button><button onClick={onPlan}>{mine && !home ? 'Xây trên đất này' : 'Xem quy hoạch'}</button>
      {listing && !mine && !asking && <button class="primary" disabled={balance < listing.price} onClick={() => setAsking(true)}>{balance < listing.price ? `Giá ${money(listing.price)}, chưa đủ tiền` : `Mua với giá ${money(listing.price)}`}</button>}</div>
    {asking && listing && <div class="confirm"><p>Mua thửa đất này với giá {money(listing.price)}? Bạn sẽ còn {money(balance - listing.price)}.</p><div class="row"><button onClick={() => setAsking(false)}>Để sau</button><button class="primary" disabled={busy} onClick={() => act(() => api.buy(listing.id!, me.character.id, listing.price, key.current), 'Đã mua. Giấy chứng nhận đứng tên bạn.')}>Mua đất</button></div></div>}
    {mine && !listing && !home && <form class="row" onSubmit={e => { e.preventDefault(); const v = Number(new FormData(e.currentTarget as HTMLFormElement).get('price')); void act(() => api.sell(p.parcelId, me.character.id, Math.round(v * 100)), 'Đã đăng bán.'); }}><input name="price" type="number" min={1} step="0.01" placeholder="Giá bán (RC)" required /><button class="primary" disabled={busy}>Đăng bán</button></form>}
    {home && <p class="note">Đây là nhà khởi đầu của bạn. Nó luôn thuộc về bạn nên không rao bán.</p>}
    <h3>Lịch sử sở hữu</h3><ol class="rows">{past.map(h => <li key={h.certificateNumber}><span>{h.ownerName ?? (mine && !h.releasedAt ? 'Bạn' : PRIVATE)}<small>{h.certificateNumber}, từ {new Date(h.acquiredAt).toLocaleDateString('vi-VN')}</small></span>{h.price !== null && <b>{money(h.price)}</b>}</li>)}</ol></Window>;
}
