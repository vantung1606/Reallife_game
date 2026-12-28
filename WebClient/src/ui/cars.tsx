import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type Garage, type VehicleCategory, type Wallet } from '../net/api';
import { BIKE_PAINTS } from '../world/bicycle';
import { PAINTS } from '../world/vehicles';
import { Failed, Loading } from './window/states';

const CAR_PAINT_NAMES = ['Trắng', '', 'Đen', 'Bạc', 'Đỏ', 'Xanh dương', 'Xanh rêu', 'Vàng cát'];
const BIKE_PAINT_NAMES = ['Xanh ngọc', 'Đỏ thể thao', 'Xanh đen', 'Bạc ánh kim', 'Cam san hô', 'Xanh rêu', 'Xanh thép', 'Kem ngà'];
const TABS: { id: VehicleCategory; label: string }[] = [
  { id: 'bicycle', label: 'Xe đạp' },
  { id: 'motorbike', label: 'Xe máy' },
  { id: 'car', label: 'Ô tô' },
];

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Vehicle dealership & garage grouped into Xe đạp, Xe máy (coming soon), and Ô tô. */
export function Cars({ game, api, id, wallet, onGuide, onChange, onClose }: {
  game: Game;
  api: Api;
  id: string;
  wallet: Wallet | null;
  onGuide: (p: { label: string; position: { x: number; z: number }; exact?: boolean } | null) => void;
  onChange: () => void;
  onClose: () => void;
}) {
  const [g, setG] = useState<Garage | null>(null);
  const [tab, setTab] = useState<VehicleCategory>('bicycle');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [carColor, setCarColor] = useState(4);
  const [bikeColor, setBikeColor] = useState(0);
  const [selling, setSelling] = useState(false);
  const key = useRef(crypto.randomUUID());

  const take = (next: Garage) => { setG(next); game.parked = next.car?.position ?? null; };
  useEffect(() => {
    api.garage(id).then(take, e => setError(e.message));
    return game.on('lock', locked => setG(q => q?.car ? { ...q, car: { ...q.car, locked } } : q));
  }, []);

  if (!g) return error ? <Failed text={error} /> : <Loading />;

  const act = async (work: (key: string) => Promise<Garage>, text: string) => {
    setBusy(true); setError(''); setDone('');
    try {
      take(await work(key.current));
      setDone(text); setPick(null); setSelling(false);
      key.current = crypto.randomUUID();
      onChange();
    } catch (e) {
      setError((e as Error).message);
      key.current = crypto.randomUUID();
    }
    setBusy(false);
  };

  const switchTab = (next: VehicleCategory) => { setTab(next); setPick(null); setSelling(false); setError(''); setDone(''); };
  const cash = wallet?.balance ?? 0;
  const note = <>{done && <p class="note" role="status">{done}</p>}{error && <p class="error" role="alert">{error}</p>}</>;
  const models = g.models.filter(m => (m.category ?? 'car') === tab);
  const bikeFee = g.bikeDeliveryFee ?? 100;

  return (
    <>
      <div class="veh-tabs" role="tablist" aria-label="Loại phương tiện">
        {TABS.map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            class={tab === t.id ? 'on' : ''}
            onClick={() => switchTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {note}

      {tab === 'bicycle' && g.bike && (
        <>
          <h3 class="name">{g.bike.name}</h3>
          <p>
            <i class="paint" style={{ background: hex(BIKE_PAINTS[g.bike.color] ?? BIKE_PAINTS[0]) }} />{' '}
            {BIKE_PAINT_NAMES[g.bike.color] ?? 'Xanh ngọc'}, {g.bike.inUse ? 'đang đạp' : 'đang dựng'}
          </p>
          <div class="row">
            {g.bike.position && (
              <button class="primary" onClick={() => { onGuide({ label: g.bike!.name, position: g.bike!.position!, exact: true }); onClose(); }}>
                Chỉ đường tới xe
              </button>
            )}
          </div>
          <ul class="rows">
            <li>
              <span>Giao xe đạp tới chỗ bạn<small>Đặt gần vị trí của bạn, phí {money(bikeFee)}</small></span>
              <button disabled={busy || g.bike.inUse || cash < bikeFee} onClick={() => act(k => api.fetchCar(id, 'here', k, 'bicycle'), 'Xe đạp đã được giao gần chỗ bạn.')}>
                Gọi xe
              </button>
            </li>
            <li>
              <span>Đưa xe đạp về nhà<small>Miễn phí</small></span>
              <button disabled={busy || g.bike.inUse} onClick={() => act(k => api.fetchCar(id, 'home', k, 'bicycle'), 'Xe đạp đã về trước nhà bạn.')}>
                Về nhà
              </button>
            </li>
            <li>
              <span>Bán lại cho cửa hàng<small>Nhận {money(g.bike.resale)}</small></span>
              {selling ? (
                <span class="row">
                  <button onClick={() => setSelling(false)}>Thôi</button>
                  <button class="primary" disabled={busy} onClick={() => act(k => api.sellCar(id, k, 'bicycle'), 'Đã bán xe đạp.')}>Bán</button>
                </span>
              ) : (
                <button disabled={g.bike.inUse} onClick={() => setSelling(true)}>Bán xe</button>
              )}
            </li>
          </ul>
          <small>Đứng cạnh xe đạp rồi nhấn <b>E</b> hoặc nút “Lên xe đạp” để chạy. Phím <b>H</b> rung chuông, <b>Space</b> phanh gấp, <b>V</b> đổi góc nhìn.</small>
        </>
      )}

      {tab === 'bicycle' && !g.bike && (
        <>
          <p>Xe đạp thể thao giao ngay cạnh nhà bạn. Có thể sở hữu cùng lúc với ô tô.</p>
          <ul class="rows cars">
            {models.map(m => (
              <li key={m.code} class={pick === m.code ? 'open' : ''}>
                <button aria-expanded={pick === m.code} onClick={() => setPick(pick === m.code ? null : m.code)}>
                  <span>{m.name}<small>{m.description} Tối đa {m.topKmh} km/h, dài {m.length.toLocaleString('vi-VN')} m.</small></span>
                  <b>{money(m.price)}</b>
                </button>
                {pick === m.code && (
                  <div class="order">
                    <div class="paints" role="radiogroup" aria-label="Màu sơn xe đạp">
                      {BIKE_PAINT_NAMES.map((n, i) => (
                        <button
                          key={i}
                          role="radio"
                          aria-checked={bikeColor === i}
                          aria-label={n}
                          title={n}
                          style={{ '--paint': hex(BIKE_PAINTS[i]) }}
                          onClick={() => setBikeColor(i)}
                        />
                      ))}
                    </div>
                    <button
                      class="primary"
                      disabled={busy || cash < m.price}
                      onClick={() => act(k => api.buyCar(id, m.code, bikeColor, k), 'Đã mua xe đạp! Xe đã giao trước cửa nhà bạn.')}
                    >
                      {cash < m.price
                        ? `Còn thiếu ${money(m.price - cash)}`
                        : `Mua màu ${BIKE_PAINT_NAMES[bikeColor].toLowerCase()}, còn lại ${money(cash - m.price)}`}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'motorbike' && (
        <>
          <p>Danh mục xe máy đang được hoàn thiện mô hình 3D. Tạm thời chưa mở bán.</p>
          <ul class="rows cars">
            {models.map(m => (
              <li key={m.code} class="soon">
                <button disabled>
                  <span>
                    {m.name} <em class="soon-pill">Sắp ra mắt</em>
                    <small>{m.description} Dự kiến {m.topKmh} km/h.</small>
                  </span>
                  <b>{money(m.price)}</b>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'car' && g.car && (
        <>
          <h3 class="name">{g.car.name}</h3>
          <p>
            <i class="paint" style={{ background: hex(PAINTS[g.car.color]) }} />{' '}
            {CAR_PAINT_NAMES[g.car.color] || 'Trắng'}, {g.car.inUse ? 'đang có người ngồi' : g.car.locked ? 'đang khóa' : 'đang mở khóa'}
          </p>
          <div class="row">
            {g.car.position && (
              <button class="primary" onClick={() => { onGuide({ label: g.car!.name, position: g.car!.position!, exact: true }); onClose(); }}>
                Chỉ đường tới xe
              </button>
            )}
            <button onClick={() => game.toggleLock()}>{g.car.locked ? 'Mở khóa' : 'Khóa xe'}</button>
          </div>
          <ul class="rows">
            <li>
              <span>Giao xe tới chỗ bạn<small>Đỗ ở lề đường gần nhất, phí {money(g.deliveryFee)}</small></span>
              <button disabled={busy || g.car.inUse || cash < g.deliveryFee} onClick={() => act(k => api.fetchCar(id, 'here', k, 'car'), 'Xe đang đỗ ở lề đường gần bạn.')}>
                Gọi xe
              </button>
            </li>
            <li>
              <span>Đưa xe về nhà<small>Miễn phí</small></span>
              <button disabled={busy || g.car.inUse} onClick={() => act(k => api.fetchCar(id, 'home', k, 'car'), 'Xe đã về chỗ đỗ cạnh nhà.')}>
                Về nhà
              </button>
            </li>
            <li>
              <span>Bán lại cho đại lý<small>Nhận {money(g.car.resale)}</small></span>
              {selling ? (
                <span class="row">
                  <button onClick={() => setSelling(false)}>Thôi</button>
                  <button class="primary" disabled={busy} onClick={() => act(k => api.sellCar(id, k, 'car'), 'Đã bán xe.')}>Bán</button>
                </span>
              ) : (
                <button disabled={g.car.inUse} onClick={() => setSelling(true)}>Bán xe</button>
              )}
            </li>
          </ul>
          <small>Đứng cạnh xe rồi bấm “Lên xe” để lái. Mở khóa thì bạn bè ngồi được ghế bên. Xe để giữa đường quá lâu sẽ bị kéo về nhà.</small>
        </>
      )}

      {tab === 'car' && !g.car && (
        <>
          <p>Xe mới giao tới chỗ đỗ cạnh nhà bạn. Trả bằng tiền mặt.</p>
          <ul class="rows cars">
            {models.map(m => (
              <li key={m.code} class={pick === m.code ? 'open' : ''}>
                <button aria-expanded={pick === m.code} onClick={() => setPick(pick === m.code ? null : m.code)}>
                  <span>{m.name}<small>{m.description} Tối đa {m.topKmh} km/h, dài {m.length.toLocaleString('vi-VN')} m.</small></span>
                  <b>{money(m.price)}</b>
                </button>
                {pick === m.code && (
                  <div class="order">
                    <div class="paints" role="radiogroup" aria-label="Màu sơn">
                      {CAR_PAINT_NAMES.map((n, i) => n && (
                        <button
                          key={i}
                          role="radio"
                          aria-checked={carColor === i}
                          aria-label={n}
                          title={n}
                          style={{ '--paint': hex(PAINTS[i]) }}
                          onClick={() => setCarColor(i)}
                        />
                      ))}
                    </div>
                    <button
                      class="primary"
                      disabled={busy || cash < m.price}
                      onClick={() => act(k => api.buyCar(id, m.code, carColor, k), 'Đã mua. Xe đang ở chỗ đỗ cạnh nhà bạn.')}
                    >
                      {cash < m.price
                        ? `Còn thiếu ${money(m.price - cash)}`
                        : `Mua màu ${CAR_PAINT_NAMES[carColor].toLowerCase()}, còn lại ${money(cash - m.price)}`}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
