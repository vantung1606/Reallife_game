import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type HouseView, type MySuites, type SuiteAsk, type SuiteView, type UnitView } from '../net/api';
import type { Target } from './map';
import { Empty, Failed, Loading } from './window/states';
import { Furnish } from './furnish';
import { Primer, waits } from './primer';
import './suites.css';

interface Props { game: Game; api: Api; id: string; onGuide: (t: Target) => void; onChange: () => void; onShop?: () => void; onClose: () => void }
export interface SuiteAim { parcel: string; code?: number }
const label = (code: number) => String(code).padStart(4, '0');
const day = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const until = (iso: string) => { const m = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000)); return m >= 2880 ? `${Math.round(m / 1440)} ngày` : m >= 120 ? `${Math.floor(m / 60)} giờ` : `${m} phút`; };
const STATE: Record<UnitView['state'], string> = { free: 'Trống', taken: 'Đã có khách', mine: 'Đang ở', owned: 'Sở hữu' };
const TIER_CLASS = (kind: string) => (kind === 'president' || kind === 'penthouse' ? 'tier-gold' : kind === 'vip' || kind === 'three' ? 'tier-vip' : kind === 'deluxe' || kind === 'family' || kind === 'two' ? 'tier-plus' : 'tier-std');
const TIER_SHORT: Record<string, string> = { president: 'Tổng thống', penthouse: 'Penthouse', vip: 'VIP', family: 'Gia đình', deluxe: 'Cao cấp', standard: 'Tiêu chuẩn', three: '3PN', two: '2PN', one: '1PN', studio: 'Studio' };

/** Flats and hotels: modern luxury directory, floor selector, suite booking/buy/sell & boutique access. */
export function SuitesPage(p: Props & { aim: SuiteAim | null }) {
  const [aim, setAim] = useState<SuiteAim | null>(p.aim);
  useEffect(() => { if (p.aim) setAim(p.aim); }, [p.aim]);
  return aim?.code
    ? <One {...p} key={aim.parcel + aim.code} parcel={aim.parcel} code={aim.code} onBack={() => setAim({ parcel: aim.parcel })} />
    : aim
      ? <House {...p} key={aim.parcel} parcel={aim.parcel} onPick={code => setAim({ parcel: aim.parcel, code })} onBack={() => setAim(null)} />
      : <Mine {...p} onPick={setAim} />;
}

function Mine({ game, api, id, onPick, onGuide, onShop, onClose }: Props & { onPick: (a: SuiteAim) => void }) {
  const [v, setV] = useState<MySuites | null>(null), [error, setError] = useState(''), [kind, setKind] = useState<'flat' | 'hotel'>(waits('hotel') ? 'hotel' : 'flat');
  useEffect(() => { api.suites(id).then(setV, e => setError((e as Error).message)); }, []);
  if (!v) return error ? <Failed text={error} /> : <Loading />;
  const houses = v.houses.filter(h => h.hotel === (kind === 'hotel'));
  const inHotel = game.room?.style === 'hotel' || game.room?.style === 'hotelroom';
  return (
    <div class="suites">
      <Primer code={kind} api={api} id={id} />
      {inHotel && onShop && (
        <button type="button" class="suite-boutique-cta" onClick={onShop}>
          <span class="sb-badge">Boutique</span>
          <span class="sb-copy"><b>Mua sắm & Dịch vụ phòng</b><small>Đồ uống, bánh, tiện ích ngay tại khách sạn</small></span>
          <span class="sb-arrow" aria-hidden="true">→</span>
        </button>
      )}
      {v.mine.length > 0 && (
        <section class="suite-sec">
          <h3>Đang ở & Sở hữu</h3>
          <ul class="suite-cards">
            {v.mine.map(m => (
              <li key={m.parcel + m.code} class="suite-card mine">
                <button type="button" class="sc-main" onClick={() => onPick({ parcel: m.parcel, code: m.code })}>
                  <span class="sc-head"><b class="sc-title">{m.address}</b><span class="sc-pill">{m.owns ? 'Chủ' : 'Thuê'}</span></span>
                  <small>{m.name}{m.ends ? ` · ${m.owns ? `${m.tenant || 'có khách'} thuê` : 'còn'} ${until(m.ends)}` : ''}</small>
                </button>
                <button type="button" class="sc-nav" onClick={() => { onGuide({ label: m.address, position: m.door, id: m.parcel }); onClose(); }}>Chỉ đường</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div class="suite-tabs" role="tablist">
        {([['flat', 'Chung cư'], ['hotel', 'Khách sạn']] as const).map(([k, n]) => (
          <button type="button" key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{n}</button>
        ))}
      </div>
      {houses.length === 0 ? <Empty>{kind === 'hotel' ? 'Thành phố chưa có khách sạn nào.' : 'Chưa có chung cư nào.'}</Empty> : (
        <ul class="suite-cards">
          {houses.map(h => (
            <li key={h.parcel} class={`suite-card${h.hotel ? ' is-hotel' : ''}`}>
              <button type="button" class="sc-main" onClick={() => onPick({ parcel: h.parcel })}>
                <span class="sc-head">
                  <b class="sc-title">{h.name}</b>
                  <span class={`sc-pill${h.hotel ? ' gold' : ''}`}>{h.hotel ? 'Khách sạn' : `${h.floors} tầng`}</span>
                </span>
                <small>{h.ward} · {h.floors} tầng · còn <b>{h.free}</b> {h.hotel ? 'phòng' : 'căn'}</small>
                <span class="sc-price">từ <b>{money(h.from)}</b>/{h.hotel ? 'đêm' : 'ngày'}</span>
              </button>
              <button type="button" class="sc-nav" onClick={() => { onGuide({ label: h.name, position: h.door, id: h.parcel }); onClose(); }}>Chỉ đường</button>
            </li>
          ))}
        </ul>
      )}
      {v.past.length > 0 && (
        <details class="suite-past">
          <summary>Lịch sử hợp đồng ({v.past.length})</summary>
          <ul class="rows">
            {v.past.map((q, i) => (
              <li key={i}><span>{q.hotel ? 'Phòng' : 'Căn'} {q.code}, {q.address}<small>{day(q.from)} – {day(q.to)} · {q.reason.toLowerCase()}</small></span><b>{money(q.paid)}</b></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function House({ api, id, parcel, game, onPick, onBack, onGuide, onShop, onClose }: Props & { parcel: string; onPick: (code: number) => void; onBack: () => void }) {
  const [v, setV] = useState<HouseView | null>(null), [error, setError] = useState(''), [want, setWant] = useState<'all' | string>('all'), [floor, setFloor] = useState<number | null>(null);
  useEffect(() => { api.suiteHouse(id, parcel).then(setV, e => setError((e as Error).message)); }, []);
  if (!v) return error ? <Failed text={error} /> : <Loading />;
  const kinds = [...new Map(v.units.map(u => [u.kind, u.name])).entries()];
  const fits = v.units.filter(u => want === 'all' || u.kind === want);
  const floors = [...new Set(fits.map(u => u.floor))].sort((a, b) => a - b);
  const at = floor !== null && floors.includes(floor) ? floor : floors.find(f => fits.some(u => u.floor === f && u.state === 'free')) ?? floors[0];
  const list = fits.filter(u => u.floor === at);
  const inside = !!game.room && ['lobby', 'hotel', 'corridor', 'hotelroom'].includes(game.room.style);
  const freeTotal = v.units.filter(u => u.state === 'free').length;
  return (
    <div class="suites">
      <Primer code={v.hotel ? 'hotel' : 'flat'} api={api} id={id} />
      <header class={`suite-hero${v.hotel ? ' is-hotel' : ''}`}>
        <div class="sh-top">
          <span class="sc-pill gold">{v.hotel ? 'Boutique Hotel' : 'Residence'}</span>
          <span class="sh-stat">Còn <b>{freeTotal}</b>/{v.units.length}</span>
        </div>
        <h2>{v.name}</h2>
        <p>{v.address}{v.hotel ? ` · 1 đêm = ${v.nightMinutes} phút` : ' · Thuê hoặc mua lâu dài'}</p>
        {v.hotel && inside && onShop && (
          <button type="button" class="suite-boutique-cta compact" onClick={onShop}>
            <span class="sb-badge">Mua sắm</span>
            <span class="sb-copy"><b>Boutique & Quầy đồ uống</b></span>
            <span class="sb-arrow" aria-hidden="true">→</span>
          </button>
        )}
      </header>
      <div class="chips suite-chips" role="radiogroup" aria-label="Loại phòng">
        {[['all', 'Tất cả'] as const, ...kinds].map(([k, n]) => (
          <button type="button" key={k} role="radio" aria-checked={want === k} onClick={() => setWant(k)}>{n}</button>
        ))}
      </div>
      <div class="floors" role="radiogroup" aria-label="Tầng">
        {floors.map(f => (
          <button type="button" key={f} role="radio" aria-checked={f === at} class={fits.some(u => u.floor === f && u.state === 'free') ? '' : 'full'} onClick={() => setFloor(f)}>Tầng {f + 1}</button>
        ))}
      </div>
      <ul class="units">
        {list.map(u => (
          <li key={u.code}>
            <button type="button" class={`unit-card ${u.state}`} onClick={() => onPick(u.code)}>
              <div class="uc-left">
                <b class="uc-num">{label(u.code)}</b>
                <span class={`uc-tier ${TIER_CLASS(u.kind)}`}>{TIER_SHORT[u.kind] ?? u.name}</span>
              </div>
              <div class="uc-mid">
                <strong>{u.name}</strong>
                <small>{u.area} m² · {u.rooms} phòng</small>
              </div>
              <div class="uc-right">
                {u.state !== 'free'
                  ? <span class={`uc-state ${u.state}`}>{STATE[u.state]}</span>
                  : <>
                    {u.rent !== null && <b class="uc-price">{money(u.rent)}<small>/{v.hotel ? 'đêm' : 'ngày'}</small></b>}
                    {u.price !== null && <span class="uc-buy">Mua {money(u.price)}</span>}
                  </>}
              </div>
            </button>
          </li>
        ))}
      </ul>
      <div class="row suite-foot">
        <button type="button" onClick={onBack}>Tòa khác</button>
        {!inside && <button type="button" class="primary" onClick={() => { onGuide({ label: v.name, position: v.door, id: v.parcel }); onClose(); }}>Chỉ đường</button>}
      </div>
    </div>
  );
}

function One({ api, id, parcel, code, game, onBack, onGuide, onChange, onShop, onClose }: Props & { parcel: string; code: number; onBack: () => void }) {
  const [v, setV] = useState<SuiteView | null>(null), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [term, setTerm] = useState(1), [arranging, setArranging] = useState(false), [ask, setAsk] = useState<null | { text: string; go: () => void }>(null), key = useRef(crypto.randomUUID());
  const load = () => api.suite(id, parcel, code).then(setV, e => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  if (!v) return error ? <Failed text={error} onRetry={() => { setError(''); void load(); }} /> : <Loading />;

  const u = v.unit, hotel = v.hotel;
  const run = async (work: () => Promise<unknown>, done: string) => { setBusy(true); setError(''); setNote(''); setAsk(null); try { await work(); setNote(done); onChange(); await load(); } catch (e) { setError((e as Error).message); void load(); } key.current = crypto.randomUUID(); setBusy(false); };
  const act = (r: SuiteAsk, done: string) => run(() => api.suiteAct(id, parcel, code, r, key.current), done);
  const terms = hotel ? [1, 2, 3, 7] : v.terms.map(t => t.days);
  const part = (d: number) => (hotel ? 1 : v.terms.find(t => t.days === d)?.price ?? 1);
  const pick = terms.includes(term) ? term : terms[0];
  const cost = (daily: number, d: number) => Math.floor(Math.round(daily * d * part(d) * 100) / 100);
  const rent = u.rent ?? 0, deposit = hotel ? 0 : rent * v.depositDays;
  const length = (d: number) => (hotel ? `${d} đêm` : `${d} ngày`);
  const here = game.room?.suite === code, near = here || game.prompt.endsWith(label(code));
  const inHotel = game.room?.style === 'hotel' || game.room?.style === 'hotelroom';
  const Terms = (
    <div class="terms" role="radiogroup" aria-label="Thời hạn">
      {terms.map(d => (
        <button type="button" key={d} role="radio" aria-checked={d === pick} aria-pressed={d === pick} onClick={() => setTerm(d)}>
          {length(d)}{part(d) < 1 && <small>-{Math.round((1 - part(d)) * 100)}%</small>}
        </button>
      ))}
    </div>
  );
  const priceForm = (name: string, now: number | null, what: 'sell' | 'let', suggested: number) => (
    <form class="row suite-form" onSubmit={e => { e.preventDefault(); const q = Math.round(Number(new FormData(e.currentTarget as HTMLFormElement).get('price')) * 100); void act({ do: what, price: q }, what === 'sell' ? 'Đã rao bán.' : 'Đã mở cho thuê.'); }}>
      <label>{name}<input name="price" type="number" min={1} step="0.01" defaultValue={String((now ?? suggested) / 100)} required /></label>
      <button disabled={busy}>{now ? 'Đổi giá' : what === 'sell' ? 'Rao bán' : 'Cho thuê'}</button>
      {now !== null && <button type="button" disabled={busy} onClick={() => void act({ do: what, price: 0 }, 'Đã gỡ biển.')}>Gỡ</button>}
    </form>
  );

  if (arranging) return <Furnish api={api} id={id} parcel={parcel} code={code} onDone={saved => { setArranging(false); if (saved) { setNote('Đã cập nhật nội thất.'); onChange(); void load(); } }} />;
  return (
    <div class="suites one">
      <Primer code={hotel ? 'hotel' : 'flat'} api={api} id={id} />
      <header class={`suite-hero${hotel ? ' is-hotel' : ''}`}>
        <div class="sh-top">
          <span class={`uc-tier ${TIER_CLASS(u.kind)}`}>{TIER_SHORT[u.kind] ?? u.name}</span>
          <span class={`uc-state ${u.state}`}>{STATE[u.state]}</span>
        </div>
        <h2>{hotel ? 'Phòng' : 'Căn'} {label(code)} · {u.name}</h2>
        <p>{v.building}</p>
      </header>
      <dl class="suite-specs">
        <div><dt>Diện tích</dt><dd>{u.area} m²</dd></div>
        <div><dt>Số phòng</dt><dd>{u.rooms}</dd></div>
        <div><dt>Nội thất</dt><dd>{v.qualities[u.quality - 1]}</dd></div>
        {v.owner && <div><dt>Chủ sở hữu</dt><dd>{v.owns ? 'Bạn' : v.owner}</dd></div>}
      </dl>
      {v.lease && (
        <p class="suite-lease-note">
          <b>{v.lease.mine ? 'Đang thuê:' : `Khách ${v.tenant || ''}:`}</b> đến {day(v.lease.ends)} · còn {until(v.lease.ends)}
        </p>
      )}
      {hotel && inHotel && onShop && (
        <button type="button" class="suite-boutique-cta compact" onClick={onShop}>
          <span class="sb-badge">Minibar</span>
          <span class="sb-copy"><b>Gọi đồ ăn, đồ uống & tiện ích</b></span>
          <span class="sb-arrow" aria-hidden="true">→</span>
        </button>
      )}
      {note && <p class="note" role="status">{note}</p>}
      {error && <p class="error" role="alert">{error}</p>}
      {ask && (
        <div class="confirm">
          <p>{ask.text}</p>
          <div class="row">
            <button type="button" onClick={() => setAsk(null)}>Để sau</button>
            <button type="button" class="primary" disabled={busy} onClick={ask.go}>Đồng ý</button>
          </div>
        </div>
      )}
      {!v.lives && !v.owns && !ask && (
        <section class="suite-box">
          {u.state === 'free' && (
            <button type="button" class="wide" disabled={busy} onClick={() => void run(() => api.lookSuite(id, parcel, code), near ? 'Đã mở cửa xem trước 5 phút. Bấm nút tại cửa để vào.' : 'Quầy đã mở cửa xem 5 phút. Lên tới cửa để xem.')}>Xem phòng trước (5 phút)</button>
          )}
          {u.rent !== null && (
            <>
              <h3>{hotel ? 'Đặt phòng' : 'Thuê căn hộ'}</h3>
              {Terms}
              <button type="button" class="primary wide suite-cta" disabled={busy} onClick={() => setAsk({ text: `${hotel ? 'Đặt' : 'Thuê'} ${length(pick)} giá ${money(cost(rent, pick))}${deposit ? `, cọc ${money(deposit)} (hoàn lại khi kết thúc)` : ''}. Tổng thanh toán: ${money(cost(rent, pick) + deposit)}.`, go: () => void act({ do: hotel ? 'book' : 'rent', days: pick, expected: cost(rent, pick) + deposit }, hotel ? 'Đã nhận phòng. Vào cửa được ngay!' : 'Đã ký hợp đồng thuê.') })}>
                {hotel ? 'Đặt ngay' : 'Thuê'} {length(pick)} · {money(cost(rent, pick) + deposit)}
              </button>
            </>
          )}
          {u.price !== null && (
            <>
              <h3>Mua sở hữu</h3>
              <p class="suite-sub">Giấy chứng nhận đứng tên · Phí quản lý {money(v.feePerDay)}/ngày</p>
              <button type="button" class="primary wide suite-cta" disabled={busy} onClick={() => setAsk({ text: `Mua ${v.address} với giá ${money(u.price!)}? Tiền trừ từ ví, thiếu thì từ tài khoản ngân hàng.`, go: () => void act({ do: 'buy', expected: u.price! }, 'Đã mua thành công!') })}>
                Mua · {money(u.price)}
              </button>
            </>
          )}
          {u.state === 'taken' && (
            <button type="button" class="wide" disabled={busy} onClick={() => void run(() => api.ringSuite(id, parcel, code), 'Đã bấm chuông.')}>Bấm chuông</button>
          )}
        </section>
      )}
      {v.lives && (
        <section class="suite-box">
          <h3>Cửa & Khách</h3>
          <div class="row suite-actions">
            <button type="button" aria-pressed={!v.locked} disabled={busy} onClick={() => void act({ do: 'lock', on: !v.locked }, v.locked ? 'Đã mở cửa đón khách.' : 'Đã khóa cửa.')}>{v.locked ? 'Mở đón khách' : 'Khóa cửa'}</button>
            <button type="button" disabled={busy} onClick={() => void run(async () => { const { told } = await api.suiteParty(id, parcel, code); return told; }, 'Tiệc bắt đầu! Đã mời bạn bè.')}>Mở tiệc</button>
            <button type="button" disabled={busy} onClick={() => void run(() => api.suitePark(id, parcel, code), 'Đã đỗ xe trước tòa.')}>Đỗ xe</button>
          </div>
          {v.keys.length > 0 && (
            <ul class="rows">
              {v.keys.map(k => (
                <li key={k.id}><span>{k.name}<small>có chìa khóa</small></span><button type="button" disabled={busy} onClick={() => void act({ do: 'key', name: k.name, on: false }, 'Đã thu hồi chìa.')}>Thu hồi</button></li>
              ))}
            </ul>
          )}
          <form class="row suite-form" onSubmit={e => { e.preventDefault(); const f = e.currentTarget as HTMLFormElement, name = String(new FormData(f).get('name')).trim(); void act({ do: 'key', name, on: true }, `Đã trao chìa cho ${name}.`); f.reset(); }}>
            <label>Trao chìa<input name="name" placeholder="Tên nhân vật" minLength={2} maxLength={40} required /></label>
            <button disabled={busy}>Gửi chìa</button>
          </form>
        </section>
      )}
      {v.lease?.mine && (
        <section class="suite-box">
          <h3>Gia hạn & Trả phòng</h3>
          {Terms}
          <div class="row suite-actions">
            <button type="button" class="primary" disabled={busy} onClick={() => setAsk({ text: `Gia hạn ${length(pick)} với giá ${money(cost(v.lease!.day, pick))}?`, go: () => void act({ do: 'extend', days: pick, expected: cost(v.lease!.day, pick) }, 'Đã gia hạn.') })}>Gia hạn · {money(cost(v.lease.day, pick))}</button>
            <button type="button" disabled={busy} onClick={() => setAsk({ text: `${hotel ? 'Trả phòng' : 'Trả căn hộ'} ngay?${v.lease!.deposit ? ` Hoàn lại cọc ${money(v.lease!.deposit)}.` : ''}`, go: () => void act({ do: 'end' }, 'Đã kết thúc hợp đồng.') })}>{hotel ? 'Trả phòng' : 'Trả căn'}</button>
          </div>
        </section>
      )}
      {v.owns && (
        <section class="suite-box">
          <h3>Quản lý sở hữu</h3>
          {v.paper && <p class="suite-sub">GCN <b>{v.paper.certificate}</b> · {day(v.paper.boughtAt)} · {money(v.paper.price)}</p>}
          {v.fees && (v.fees.days > 0
            ? <button type="button" class="primary wide" disabled={busy} onClick={() => void act({ do: 'fees', expected: v.fees!.amount }, 'Đã nộp phí.')}>Nộp phí {v.fees.days} ngày · {money(v.fees.amount)}</button>
            : <p class="suite-sub">Phí quản lý {money(v.fees.perDay)}/ngày · Đã đóng đủ</p>)}
          {priceForm('Giá bán (RC)', v.salePrice, 'sell', v.suggested.sale)}
          {!v.lease && priceForm('Giá thuê/ngày (RC)', v.rentPrice, 'let', v.suggested.rent)}
          <h3>Nội thất</h3>
          {v.lives && !v.lease && <button type="button" class="primary wide" disabled={busy} onClick={() => { setNote(''); setArranging(true); }}>Kê đồ, mua đồ</button>}
          {v.lives && (
            <div class="chips suite-chips">
              {v.styles.map((s, i) => (
                <button type="button" key={s} aria-pressed={i === v.style} disabled={busy || i === v.style} onClick={() => setAsk({ text: `Đổi phong cách ${s} với giá ${money(v.restyle)}?`, go: () => void act({ do: 'style', style: i, expected: v.restyle }, 'Đã đổi phong cách!') })}>{s}</button>
              ))}
            </div>
          )}
          {v.upgrade !== null && !v.lease && (
            <button type="button" class="wide" disabled={busy} onClick={() => setAsk({ text: `Nâng nội thất lên ${v.qualities[u.quality]} (${money(v.upgrade!)})?`, go: () => void act({ do: 'upgrade', expected: v.upgrade! }, 'Đã nâng cấp nội thất!') })}>Nâng lên {v.qualities[u.quality]} · {money(v.upgrade)}</button>
          )}
        </section>
      )}
      <div class="row suite-foot">
        <button type="button" onClick={onBack}>Cả tòa nhà</button>
        {!near && <button type="button" class="primary" onClick={() => { onGuide({ label: v.address, position: v.door, id: v.parcel }); onClose(); }}>Chỉ đường</button>}
      </div>
    </div>
  );
}

/** Somebody stands at the door. */
export function RingCard({ game, api, id }: { game: Game; api: Api; id: string }) {
  const [who, setWho] = useState<Game['ring']>(null);
  useEffect(() => game.on('ring', setWho), []);
  useEffect(() => { if (!who) return; const t = setTimeout(() => setWho(null), 30000); return () => clearTimeout(t); }, [who]);
  if (!who) return null;
  return (
    <div class="bus-note" role="alertdialog" aria-label="Có khách">
      <p><b>{who.name} bấm chuông</b><span>Trước cửa {who.label}</span></p>
      <button class="primary" onClick={() => { void api.admitGuest(id, who.parcel, who.code, who.who).catch(() => {}); setWho(null); }}>Mở cửa</button>
      <button onClick={() => setWho(null)}>Thôi</button>
    </div>
  );
}
