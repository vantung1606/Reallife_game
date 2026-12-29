import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import type { Api, Contact } from '../../net/api';
import { InviteList } from '../invite';
import type { Target } from '../map';
import { Primer } from '../primer';
import './billiards.css';

const FLOOR_NAMES = ['Tầng 1 · Bar', 'Tầng 2 · Phổ thông', 'Tầng 3 · Đấu hạng', 'Tầng 4 · VIP'];
const BOT_LEVELS = [['Dễ', 0], ['Vừa', 1], ['Khó', 2]] as const;

/** Multi-floor Billiards Club table picker: lets players jump straight into any table across all 4 floors. */
export function BilliardsPage({ game, api, id, initialTable, contacts, onGuide, onClose }: {
  game: Game; api?: Api; id: string; initialTable?: number; contacts: Contact[];
  onGuide: (t: Target) => void; onClose: () => void;
}) {
  const [, redraw] = useState(0);
  const b = game.billiards;
  const startTable = initialTable ? b.tables.find(t => t.id === initialTable) : undefined;
  const [floor, setFloor] = useState(startTable?.floor ?? game.room?.floor ?? 0);
  const [picked, setPicked] = useState(initialTable ?? startTable?.id ?? 1);
  const [botLvl, setBotLvl] = useState(1);

  useEffect(() => {
    b.refresh();
    return game.on('billiards', () => redraw(n => n + 1));
  }, [game]);

  useEffect(() => {
    if (!initialTable) return;
    setPicked(initialTable);
    const t = b.tables.find(x => x.id === initialTable);
    if (t) setFloor(t.floor);
  }, [initialTable]);

  const tables = b.tables;
  const onFloor = tables.filter(t => t.floor === floor);
  const sel = tables.find(t => t.id === picked) ?? onFloor[0] ?? tables[0];
  const clubLot = game.map.lots.find(l => l.kind === 'bar');
  const insideClub = !!game.room && ['bar', 'billiards', 'billiards_vip'].includes(game.room.style);

  return (
    <div class="pool-lobby">
      {api && <Primer code="billiards" api={api} id={id} />}
      {!insideClub && clubLot && (
        <div class="pool-way">
          <span><b>CLB Bi-a & Bar</b> · 4 tầng, 13 bàn chơi</span>
          <button type="button" class="primary" onClick={() => {
            const x = (clubLot.bounds.x0 + clubLot.bounds.x1) / 2;
            const z = (clubLot.bounds.z0 + clubLot.bounds.z1) / 2;
            onGuide({ label: clubLot.name ?? 'CLB Bi-a & Bar', position: { x, z }, id: clubLot.parcelId });
            onClose();
          }}>Chỉ đường</button>
        </div>
      )}

      <div class="pool-floors" role="tablist" aria-label="Chọn tầng quán bi-a">
        {FLOOR_NAMES.map((label, f) => {
          const list = tables.filter(t => t.floor === f);
          const freeCount = list.filter(t => t.phase === 'free').length;
          return (
            <button key={f} type="button" role="tab" aria-selected={floor === f} onClick={() => {
              setFloor(f);
              const first = list[0];
              if (first) setPicked(first.id);
            }}>
              <span>T{f + 1}</span>
              <small>{freeCount}/{list.length} trống</small>
            </button>
          );
        })}
      </div>

      <ul class="pool-grid" aria-label={`Danh sách bàn ${FLOOR_NAMES[floor]}`}>
        {onFloor.map(t => (
          <li key={t.id}>
            <button
              type="button"
              class={`pool-card${sel?.id === t.id ? ' picked' : ''}`}
              style={{ width: '100%' }}
              onClick={() => setPicked(t.id)}
            >
              <div class="pool-card-top">
                <b>Bàn {t.id}</b>
                <span class={`pool-badge ${t.phase === 'free' ? 'free' : t.phase === 'wait' ? 'wait' : 'play'}`}>
                  {t.phase === 'free' ? 'Trống' : t.phase === 'wait' ? 'Chờ người' : 'Đang đấu'}
                </span>
              </div>
              <div class={`pool-mini-cloth c${t.cloth}`}>
                <span>{t.phase === 'free' ? t.tier : t.names.filter(Boolean).join(' vs ')}</span>
              </div>
              <span class="pool-card-meta">
                {t.phase === 'free' ? 'Chạm để chọn bàn' : t.phase === 'wait' ? `Chủ bàn: ${t.names[0] ?? ''}` : `${t.spectators} đang xem`}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {sel && (
        <section class="pool-selected" aria-label={`Tùy chọn Bàn ${sel.id}`}>
          <h3>
            <span>Bàn {sel.id} · {FLOOR_NAMES[sel.floor]}</span>
            <span class={`pool-badge ${sel.phase === 'free' ? 'free' : sel.phase === 'wait' ? 'wait' : 'play'}`}>
              {sel.phase === 'free' ? 'Trống' : sel.phase === 'wait' ? 'Đang chờ' : 'Đang đấu'}
            </span>
          </h3>

          {sel.phase === 'free' && (
            <>
              <div class="pool-levels" role="group" aria-label="Độ khó máy">
                {BOT_LEVELS.map(([name, lvl]) => (
                  <button key={lvl} type="button" aria-pressed={botLvl === lvl} onClick={() => setBotLvl(lvl)}>
                    Máy {name}
                  </button>
                ))}
              </div>
              <div class="pool-actions">
                <button type="button" class="primary" onClick={() => { b.open(sel.id, botLvl); onClose(); }}>
                  Đánh với máy
                </button>
                <button type="button" onClick={() => { b.open(sel.id, null); onClose(); }}>
                  Mở bàn online
                </button>
              </div>
            </>
          )}

          {sel.phase === 'wait' && (
            <div class="pool-actions">
              <button type="button" class="primary wide" onClick={() => { b.join(sel.id); onClose(); }}>
                Vào đánh với {sel.names[0] ?? 'người chơi'}
              </button>
            </div>
          )}

          {(sel.phase === 'play' || sel.phase === 'over') && (
            <div class="pool-actions">
              <button type="button" class="primary wide" onClick={() => { b.watch(sel.id); onClose(); }}>
                Xem trực tiếp ({sel.spectators})
              </button>
            </div>
          )}
        </section>
      )}

      {b.room?.phase === 'wait' && (
        <InviteList game={game} contacts={contacts} inside={[id]} onAsk={who => b.ask(who)} find="Mời bạn vào bàn bi-a của bạn ngay." />
      )}
    </div>
  );
}

/** Top banner when a friend invites you to a billiards table. */
export function BilliardsInvite({ game, onOpen }: { game: Game; onOpen: (table: number) => void }) {
  const [, redraw] = useState(0);
  useEffect(() => game.on('billiards', () => redraw(n => n + 1)), [game]);
  const inv = game.billiards.invite;
  if (!inv || game.billiards.room) return null;
  return (
    <section class="fb-invite" role="alertdialog" aria-label="Lời mời đánh bi-a">
      <p><b>{inv.from}</b> mời bạn đánh bi-a tại <b>Bàn {inv.table} (Tầng {inv.floor})</b>.</p>
      <div class="row">
        <button type="button" class="primary" onClick={() => { game.billiards.join(inv.table); onOpen(inv.table); }}>Vào chơi</button>
        <button type="button" onClick={() => game.billiards.dismiss()}>Để sau</button>
      </div>
    </section>
  );
}

