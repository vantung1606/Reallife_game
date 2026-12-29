import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { forgetDraft, requestsFor, resaleOf, type Look, type Piece } from '../build/draft';
import type { BuildSession, Tool } from '../build/session';
import { PATHS } from './mobile/icons';
import { Window } from './window/window';
import type { Quest } from '../net/socket';
import { ApiError, money, type Api, type Catalogue, type GuideRow, type Home, type HomeOffice } from '../net/api';
import { HOUSE_MODELS } from '../world/cottages';
import { Coach } from './coach';
import { GUIDE_OF, GUIDES } from './guides';
import { inline, Levels, Styles, Works } from './house';
import { DOOR_HEX, ROOF_HEX, WALL_HEX } from '../world/cottage';
import { CLOTHS, CLOTH_NAMES, COVERED } from '../world/furniture';
import './build.css';
import { HOME_FLOORS, HOME_PAINTS } from '../world/home-interior';

/** The guide's mission about the own house. */
const HOME_MISSION = 7, touch = matchMedia('(pointer: coarse)').matches;
type Tab = 'things' | 'rooms' | 'inside' | 'outside' | 'style' | 'level' | 'works';
/** On these pages the house is seen from the street. */
const OUTDOORS: Tab[] = ['outside', 'style', 'level', 'works'];
const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'things', name: 'Đồ đạc', icon: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 17v2M18 17v2' }, { id: 'rooms', name: 'Tường, cửa', icon: 'M3 20V5h18v15M3 12h7M14 12h7M10 5v3' }, { id: 'inside', name: 'Màu trong nhà', icon: 'M4 5h13v5H4zM17 7h3v5h-8v3M11 15h2v5h-2z' },
  { id: 'outside', name: 'Bên ngoài', icon: 'M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5' }, { id: 'style', name: 'Kiểu nhà', icon: 'M3 20V11l5-4 5 4v9zM13 20V7l4-4 4 4v13zM7 20v-4h2v4M16 10h2M16 14h2' }, { id: 'level', name: 'Nâng tầng', icon: 'M12 20V5M6 11l6-6 6 6M5 20h14' }, { id: 'works', name: 'Tiến độ', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3.500 2' }
];
const GROUPS: [string, string][] = [['living', 'Phòng khách'], ['bedroom', 'Phòng ngủ'], ['kitchen', 'Bếp'], ['bathroom', 'Phòng tắm'], ['study', 'Làm việc'], ['decor', 'Trang trí']];
const FENCES = ['Như ban đầu', 'Gỗ', 'Sắt', 'Hàng rào cây'], hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`, floorName = (k: number) => (k ? `Tầng ${k + 1}` : 'Trệt');
const WALL_NAMES = ['Kem', 'Vàng nắng', 'Xanh bạc hà', 'Trắng', 'Xanh trời', 'Cam đào', 'Tím nhạt', 'Xanh lá non'], ROOF_NAMES = ['Ngói đỏ', 'Nâu sẫm', 'Xám đá', 'Xanh rêu'], DOOR_NAMES = ['Gỗ', 'Trắng', 'Xanh rêu', 'Xanh biển', 'Đen', 'Đỏ'];
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** The drawing board for one's own house. The world stays in view; panels sit at the bottom on a phone and at the side on a wide screen. */
export function BuildMode({ game, api, id, balance, quest, guide: wanted, onHome, onMoney, onClose }: { /** A guide of the handbook to begin with. */ guide?: string; game: Game; api: Api; id: string; balance: number; quest: Quest | null; onHome: (h: Home) => void; onMoney: () => void; onClose: () => void }) {
  const [session, setSession] = useState<BuildSession | null>(null), [, draw] = useReducer((n: number) => n + 1, 0), [tab, setTab] = useState<Tab>('things'), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [leaving, setLeaving] = useState(false), panel = useRef<HTMLDivElement>(null), current = useRef<BuildSession | null>(null), working = useRef(false);
  const [office, setOffice] = useState<HomeOffice | null>(null), [guides, setGuides] = useState<GuideRow[] | null>(null), [lesson, setLesson] = useState<{ code: string; from: number } | null>(null), closed = useRef(new Set<string>());
  const begin = (home: Home, catalogue: Catalogue, again = false) => { const s = game.startBuilding(home, catalogue, again); if (!s) { setError(game.car ? 'Hãy xuống xe trước.' : 'Chưa mở được bản vẽ. Hãy thử lại.'); return; } s.onChange = () => draw(0); current.current = s; setSession(s); if (s.restored) setNote('Đã mở lại bản vẽ bạn đang làm dở.'); };
  const load = async (again = false) => { const [home, catalogue] = await Promise.all([api.home(id), api.catalogue()]); if (!home) throw new Error('Bạn chưa có nhà.'); onHome(home); begin(home, catalogue, again); };
  useEffect(() => { load().catch(e => setError((e as Error).message)); return () => game.stopBuilding(); }, []);
  // The builders may finish while the owner is drawing.
  useEffect(() => game.on('house', () => { const s = current.current; if (!s || working.current) return; void api.home(id).then(h => { if (!h || current.current !== s) return; if (h.level !== s.home.level || !!h.work !== !!s.home.work || h.style !== s.home.style) { onHome(h); begin(h, s.catalogue, true); if (h.level !== s.home.level) setNote(`Thợ đã xây xong. Nhà bạn giờ là cấp ${h.level}.`); else if (h.style !== s.home.style) setNote(`Thợ đã xây xong. Nhà bạn giờ theo kiểu ${inline(s.catalogue.styles.find(q => q.id === h.style)?.name ?? '')}.`); } }, () => {}); }), []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 6000); return () => clearTimeout(t); }, [note]);
  // The house stands in the middle of what the panel leaves free.
  useEffect(() => { const e = panel.current; if (!e) return; const fit = () => { const r = e.getBoundingClientRect(), wide = r.height > innerHeight * 0.75; game.coverScreen(wide ? innerWidth - r.left : 0, wide ? 0 : innerHeight - r.top); }, o = new ResizeObserver(fit); o.observe(e); addEventListener('resize', fit); fit(); return () => { o.disconnect(); removeEventListener('resize', fit); game.coverScreen(0, 0); }; }, [!!session]);
  useEffect(() => game.on('key', c => { const s = current.current; if (!s) return; if (c === 'KeyR') s.rotate(); else if (c === 'KeyZ') s.undo(); else if (c === 'KeyY') s.redo(); else if (c === 'Delete' || c === 'Backspace') s.remove(); else if (c === 'Escape') { if (s.picked || s.tool !== 'select') s.setTool('select'); else onLeave(); } }), []);
  useEffect(() => { panel.current?.querySelector('nav [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab, !!session]);
  useEffect(() => { if (session) game.saw(tab === 'level' ? 'levels' : 'build'); }, [!!session, tab, quest?.mission, quest?.step]);
  // The conditions for the next level change with every drawing that was paid, so they are asked for again.
  const home = session?.home, askOffice = () => api.homeOffice(id).then(setOffice, () => {}); useEffect(() => { if (home && (tab === 'level' || tab === 'works')) void askOffice(); }, [home, tab, balance]);
  // A page that is opened for the first time explains itself; the mission about the own house has its own words.
  useEffect(() => { api.guides(id).then(setGuides, () => setGuides([])); }, []);
  useEffect(() => { if (wanted && session && guides) setLesson({ code: wanted, from: 0 }); }, [!!session, !!guides]);
  useEffect(() => { const code = GUIDE_OF[tab], row = guides?.find(g => g.code === code); if (!session || lesson || !row || row.status === 'done' || row.status === 'skipped' || closed.current.has(code) || quest?.mission === HOME_MISSION || (code === 'speed' && !home?.work)) return; setLesson({ code, from: code === 'build' ? row.step : Math.max(1, row.step) }); }, [!!session, guides, tab, !!lesson, !!home?.work]);
  const mark = (code: string, status: 'active' | 'done' | 'skipped', step: number) => { setGuides(list => list?.map(g => (g.code === code && g.status !== 'done' ? { ...g, status, step } : g)) ?? list); void api.markGuide(id, code, status, step).catch(() => {}); };
  const onLeave = () => { const s = current.current; if (s?.changed) setLeaving(true); else onClose(); };
  if (!session) return <section class="build loading"><p>{error || 'Đang trải bản vẽ…'}</p>{error && <button onClick={onClose}>Đóng</button>}</section>;
  const s = session, d = s.draft, cost = s.costs, dragging = s.busy, problem = dragging ? null : s.problem, changed = s.changed, piece = s.piece, go = (t: Tab) => { setTab(t); setError(''); s.setTool('select'); s.show(OUTDOORS.includes(t) ? 'outside' : 'inside'); };
  const act = async (work: () => Promise<Home | null>, done: string, next?: Tab) => { setBusy(true); working.current = true; setError(''); try { const h = await work(); if (h) { onHome(h); begin(h, s.catalogue, true); } if (next) { setTab(next); current.current?.show('outside'); } setNote(done); onMoney(); } catch (e) { setError((e as Error).message); if (e instanceof ApiError && ['price_changed', 'not_owned', 'already_building', 'top_level', 'not_ready', 'same_style'].includes(e.code)) await load(true).catch(() => {}); } working.current = false; setBusy(false); };
  const confirm = () => act(async () => { let h: Home | null = null; for (const body of requestsFor(s.catalogue, s.base, s.draft)) h = await api.design(id, body, crypto.randomUUID()); forgetDraft(s.home.parcelId); return h; }, 'Xong. Nhà đã đúng như bản vẽ.');
  return <section class="build" aria-label="Chế độ xây nhà">
    {lesson && <Coach key={lesson.code} guide={GUIDES.find(g => g.code === lesson.code)!} from={lesson.from} onTab={t => { if (tab !== t) go(t as Tab); }} onStep={k => mark(lesson.code, 'active', k)} onEnd={(status, k) => { closed.current.add(lesson.code); mark(lesson.code, status, k); setLesson(null); }} />}
    <header><button class="exit" onClick={onLeave} aria-label="Thoát chế độ xây"><Icon d="M6 6l12 12M18 6 6 18" /></button>
      {s.side === 'inside' && d.floors.length > 1 && <div class="seg" role="radiogroup" aria-label="Tầng">{d.floors.map((_, k) => <button key={k} role="radio" aria-checked={s.floor === k} onClick={() => s.setFloor(k)}>{floorName(k)}</button>)}</div>}
      <div class="seg" role="group" aria-label="Góc nhìn" data-coach="angles"><button onClick={() => game.buildAngle('free')}>Nghiêng</button><button onClick={() => game.buildAngle('top')}>Từ trên</button><button onClick={() => game.buildAngle('side')}>Ngang</button></div>
      <div class="seg" data-coach="undo"><button aria-label="Hoàn tác" title="Hoàn tác (Z)" disabled={!s.canUndo} onClick={() => s.undo()}><Icon d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" /></button><button aria-label="Làm lại" title="Làm lại (Y)" disabled={!s.canRedo} onClick={() => s.redo()}><Icon d="m15 7 5 5-5 5M20 12H10a5 5 0 0 0 0 10h2" /></button></div>
      <button type="button" class="exit" aria-label="Hướng dẫn sửa nhà" title="Hướng dẫn" onClick={() => setLesson({ code: GUIDE_OF[tab] ?? 'build', from: 0 })}><Icon d="M12 17h.01M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.45-1.2 1-1.2 1.8V14M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18" /></button></header>
    {(note || error) && <p class={error ? 'say error' : 'say'} role="status">{error || note}</p>}
    <div class="board" ref={panel}>
      {quest?.mission === HOME_MISSION && <p class="errand"><b>{quest.text}</b> {quest.step > 0 && (touch ? quest.touch : quest.hint)}</p>}
      {s.picked ? <Selected s={s} piece={piece} catalogue={s.catalogue} /> : <><nav role="tablist" data-coach="tabs">{TABS.map(t => <button key={t.id} role="tab" data-coach={`tab-${t.id}`} aria-selected={tab === t.id} onClick={() => go(t.id)}><Icon d={t.icon} />{t.name}</button>)}</nav>
        <div class="tray" key={tab}>{tab === 'things' ? <Things game={game} s={s} /> : tab === 'rooms' ? <Rooms s={s} /> : tab === 'inside' ? <Inside s={s} /> : tab === 'outside' ? <Outside s={s} /> : tab === 'style' ? <Styles game={game} s={s} balance={balance} busy={busy} changed={changed} onOrder={(style, price) => act(() => api.restyleHome(id, style, price, crypto.randomUUID()), 'Thợ đã tới. Giàn giáo đang dựng quanh nhà.', 'works')} /> : tab === 'level' ? <Levels s={s} office={office} balance={balance} busy={busy} changed={changed} onOrder={price => act(() => api.upgradeHome(id, price, crypto.randomUUID()), 'Thợ đã tới. Giàn giáo đang dựng quanh nhà.', 'works')} /> : <Works onPage={go} s={s} api={api} id={id} office={office} onChange={() => { void askOffice(); }} />}</div></>}
      {(changed || dragging) && <footer data-coach="pay">{problem ? <p class="error">{s.draft.floors.length > 1 && `${floorName(problem.floor)}: `}{problem.text}</p> : <p>{[cost.bought && `đồ mới ${money(cost.bought)}`, cost.walls && `tường, cửa ${money(cost.walls)}`, cost.paint && `sơn sửa ${money(cost.paint)}`, cost.sold && `bán đồ được ${money(cost.sold)}`].filter(Boolean).join(', ') || 'Thay đổi này không mất tiền.'}</p>}
        <div class="row"><button disabled={busy} onClick={() => s.discard()}>Bỏ bản vẽ</button><button class="primary" disabled={busy || dragging || !!problem || cost.total > balance} onClick={confirm}>{cost.total > balance ? `Còn thiếu ${money(cost.total - balance)}` : cost.total > 0 ? `Làm luôn, trả ${money(cost.total)}` : cost.total < 0 ? `Làm luôn, nhận ${money(-cost.total)}` : 'Làm luôn'}</button></div></footer>}
    </div>
    {leaving && <Window id="leave-build" layer="dialog" title="Bản vẽ chưa làm" mark={{ d: PATHS.build, color: '#c27c1c' }} onClose={() => setLeaving(false)} footer={<><button class="primary" onClick={onClose}>Giữ lại và thoát</button><button onClick={() => { forgetDraft(s.home.parcelId); onClose(); }}>Bỏ bản vẽ</button></>}><p>Bạn có thể giữ bản vẽ lại để lần sau vẽ tiếp.</p></Window>}
  </section>;
}

function Selected({ s, piece, catalogue }: { s: BuildSession; piece: Piece | null; catalogue: Catalogue }) {
  const item = piece && catalogue.items.find(i => i.code === piece.kind), trouble = s.trouble; if (!piece) return <div class="picked"><h3>{s.picked?.what === 'door' ? 'Lối cửa' : 'Bức tường'}</h3><p>{s.picked?.what === 'door' ? 'Kéo để dời dọc theo tường.' : 'Kéo để dời cả bức tường, cửa đi theo.'}</p><div class="acts"><button onClick={() => s.remove()}>Phá bỏ</button><button class="primary" onClick={() => s.select(null)}>Xong</button></div></div>;
  return <div class="picked" data-coach="piece"><h3>{item?.name ?? piece.kind}{!piece.id && <small>mua mới {money(item?.price ?? 0)}</small>}</h3><p class={trouble ? 'error' : ''}>{trouble ?? item?.description}</p>
    {COVERED.includes(piece.kind) && <Swatches label="Màu vải" names={CLOTH_NAMES} colors={CLOTHS} value={piece.color} onPick={c => s.recolour(c)} />}
    <div class="acts">{piece.kind !== 'picture' && <button onClick={() => s.rotate()}>Xoay</button>}<button onClick={() => s.copy()}>Thêm một cái</button>{piece.id ? <><button onClick={() => s.remove()}>Cất kho</button><button onClick={() => s.remove(true)}>Bán {money(resaleOf(catalogue, piece.kind))}</button></> : <button onClick={() => s.remove()}>Không mua</button>}<button class="primary" onClick={() => s.select(null)}>Xong</button></div></div>;
}
function Portrait({ game, kind, color = 0 }: { game: Game; kind: string; color?: number }) { const [url, setUrl] = useState(''); useEffect(() => { let live = true; void game.portrait(kind, color).then(u => { if (live) setUrl(u); }); return () => { live = false; }; }, [kind, color]); return url ? <img src={url} width={72} height={72} alt="" /> : <i class="blank" />; }
function Things({ game, s }: { game: Game; s: BuildSession }) {
  const stored = s.draft.stored, [group, setGroup] = useState(stored.length ? 'stored' : 'living'), shown = group === 'stored' && !stored.length ? 'living' : group, name = (code: string) => s.catalogue.items.find(i => i.code === code)?.name ?? code;
  return <><div class="chips" role="radiogroup" aria-label="Nhóm đồ">{stored.length > 0 && <button role="radio" aria-checked={shown === 'stored'} onClick={() => setGroup('stored')}>Trong kho ({stored.length})</button>}{GROUPS.map(([k, n]) => <button key={k} role="radio" aria-checked={shown === k} onClick={() => setGroup(k)}>{n}</button>)}</div>
    <ul class="goods" data-coach="goods">{shown === 'stored' ? stored.map(i => <li key={i.key}><button onClick={() => s.fetch(i)}><Portrait game={game} kind={i.kind} color={i.color} /><span>{name(i.kind)}<small>của bạn</small></span></button></li>) : s.catalogue.items.filter(i => i.category === shown).map(i => <li key={i.code}><button title={i.description} onClick={() => s.buy(i.code)}><Portrait game={game} kind={i.code} /><span>{i.name}<small>{money(i.price)}</small></span></button></li>)}</ul></>;
}
const TOOL_TEXT: Record<Tool, string> = { select: 'Chạm một bức tường hay lối cửa để dời hoặc phá.', wall: 'Kéo trên sàn từ chỗ bắt đầu tới chỗ kết thúc.', door: 'Chạm vào bức tường muốn mở cửa.' };
function Rooms({ s }: { s: BuildSession }) {
  const { wall, doorway } = s.catalogue.prices; return <><p>{TOOL_TEXT[s.tool]}</p><div class="tools-row"><button aria-pressed={s.tool === 'wall'} onClick={() => s.setTool(s.tool === 'wall' ? 'select' : 'wall')}><Icon d="M3 6h18v12H3zM3 12h18M9 6v6M15 12v6" />Xây tường<small>{money(wall)} một mét</small></button><button aria-pressed={s.tool === 'door'} onClick={() => s.setTool(s.tool === 'door' ? 'select' : 'door')}><Icon d="M6 21V4h12v17M3 21h18M14.500 12.500v.01" />Mở cửa<small>{money(doorway)} một cửa</small></button></div></>;
}
function Swatches({ label, names, colors, value, onPick }: { label: string; names: readonly string[]; colors: readonly number[]; value: number; onPick: (k: number) => void }) { return <div class="swatches" role="radiogroup" aria-label={label}>{colors.map((c, k) => <button key={k} role="radio" aria-checked={value === k} aria-label={names[k]} title={names[k]} style={{ '--paint': hex(c) }} onClick={() => onPick(k)} />)}</div>; }
function Row({ s, what, title, price, names, colors }: { s: BuildSession; what: keyof Look; title: string; price: number; names: readonly string[]; colors: readonly number[] }) { return <div class="paint-row"><h3>{title}<small>{names[s.draft.look[what]]}{s.draft.look[what] !== s.base.look[what] && `, ${money(price)}`}</small></h3><Swatches label={title} names={names} colors={colors} value={s.draft.look[what]} onPick={k => s.setLook({ [what]: k })} /></div>; }
function Inside({ s }: { s: BuildSession }) { const p = s.catalogue.prices; return <><Row s={s} what="roomColor" title="Tường trong nhà" price={p.roomPaint} names={HOME_PAINTS.map(q => q.name)} colors={HOME_PAINTS.map(q => q.color)} /><Row s={s} what="floorStyle" title="Sàn" price={p.floorCover} names={HOME_FLOORS.map(q => q.name)} colors={HOME_FLOORS.map(q => q.color)} /><small>Bếp và phòng tắm luôn lát gạch.</small></>; }
function Outside({ s }: { s: BuildSession }) {
  const p = s.catalogue.prices, small = s.level < 3 && !s.home.style; return <>{small && <div class="paint-row"><h3>Mẫu nhà nguyên bản<small>{HOUSE_MODELS[s.draft.look.house]}{s.draft.look.house !== s.base.look.house && `, ${money(p.house)}`}</small></h3><div class="chips" role="radiogroup" aria-label="Mẫu nhà nguyên bản">{HOUSE_MODELS.map((n, k) => <button key={k} role="radio" aria-checked={s.draft.look.house === k} onClick={() => s.setLook({ house: k })}>{n}</button>)}</div><small>Mẫu này dùng cho nhà cấp 1 và 2 theo kiểu Nguyên bản. Mục Kiểu nhà có thêm 12 kiểu, giữ được khi nâng tầng.</small></div>}<Row s={s} what="wall" title="Tường ngoài" price={p.wallPaint} names={WALL_NAMES} colors={WALL_HEX} /><Row s={s} what="roof" title="Mái" price={p.roofPaint} names={ROOF_NAMES} colors={ROOF_HEX} /><Row s={s} what="door" title="Cửa" price={p.doorPaint} names={DOOR_NAMES} colors={DOOR_HEX} />
    <div class="paint-row"><h3>Hàng rào{s.draft.look.fence !== s.base.look.fence && <small>{money(p.fence)}</small>}</h3><div class="chips" role="radiogroup" aria-label="Hàng rào">{FENCES.map((n, k) => <button key={k} role="radio" aria-checked={s.draft.look.fence === k} onClick={() => s.setLook({ fence: k })}>{n}</button>)}</div></div></>;
}
