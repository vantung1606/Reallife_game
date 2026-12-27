import { useState } from 'preact/hooks';
import type { Inner } from './page';
import { Good, Hues, InKit, useWork } from './parts';
import { hourOf } from './words';

const NAMES: Record<string, string> = { shirt: 'Áo đấu', keeper: 'Áo thủ môn', bib: 'Áo tập', shorts: 'Quần', socks: 'Tất', boots: 'Giày', gloves: 'Găng', band: 'Băng đội trưởng', wrist: 'Băng cổ tay', bottle: 'Bình nước', bag: 'Túi thể thao' };
/** In the changing room: what is worn on the pitch, and with which number. Colors come from the team. */
export function KitPage({ game, api, id, info, setInfo, onTab }: Inner) {
  const [items, setItems] = useState<readonly string[]>(info.kit.items), [number, setNumber] = useState(info.kit.number), [team, setTeam] = useState(game.football?.room?.hues[0] ?? 0), [back, setBack] = useState(false), [keeper, setKeeper] = useState(false), { busy, run, said } = useWork(), have = info.goods.filter(g => g.kind !== 'ball' && (g.owned || g.until)), changed = number !== info.kit.number || [...items].sort().join() !== [...info.kit.items].sort().join();
  // One thing of a kind; a shirt for matches and one for training are the same place.
  const same = (a: string, b: string) => a === b || (a === 'shirt' || a === 'bib') && (b === 'shirt' || b === 'bib'), toggle = (code: string, kind: string) => setItems(items.includes(code) ? items.filter(c => c !== code) : [...items.filter(c => !same(info.goods.find(g => g.code === c)?.kind ?? '', kind)), code]);
  return <div class="fitting"><div class="mirror-view"><InKit game={game} items={items} team={team} keeper={keeper} number={number} back={back} /><div class="row"><button aria-pressed={back} onClick={() => setBack(!back)}>{back ? 'Xem phía trước' : 'Xem sau lưng'}</button><button aria-pressed={keeper} onClick={() => setKeeper(!keeper)}>{keeper ? 'Đồ thủ môn' : 'Thử đồ thủ môn'}</button></div></div>
    <h3>Số áo</h3><div class="number"><button aria-label="Giảm" onClick={() => setNumber(n => (n > 1 ? n - 1 : 99))}>−</button><b>{number}</b><button aria-label="Tăng" onClick={() => setNumber(n => (n < 99 ? n + 1 : 1))}>+</button><input type="range" aria-label="Số áo" min={1} max={99} value={number} onInput={e => setNumber(+e.currentTarget.value)} /></div>
    <h3>Xem thử theo màu đội</h3><Hues label="Màu đội" value={team} onPick={setTeam} />
    <h3>Đồ của bạn</h3>{have.length ? <ul class="goods own">{have.map(g => <li key={g.code}><button aria-pressed={items.includes(g.code)} onClick={() => toggle(g.code, g.kind)}><Good game={game} code={g.code} team={g.kind === 'boots' || g.kind === 'gloves' || g.kind === 'band' ? 0 : team} /><b>{g.name}</b><small>{g.owned ? NAMES[g.kind] : `Thuê tới ${hourOf(g.until!)}`}</small></button></li>)}</ul> : <p>Bạn chưa có đồ riêng. Khi vào sân, sân cho mượn áo tập, quần, tất và giày.</p>}
    {said}<div class="row sticky"><button class="primary" disabled={busy || !changed} onClick={() => void run(async () => { const kit = await api.saveKit(id, { items: [...items], number }); setInfo({ ...info, kit }); setItems(kit.items); game.football?.dressed(); return 'Đã lưu bộ đồ ra sân.'; })}>{changed ? 'Lưu bộ đồ' : 'Đã lưu'}</button><button onClick={() => onTab('shop')}>Cửa hàng</button></div></div>;
}
