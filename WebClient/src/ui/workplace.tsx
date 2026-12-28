import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Api, type Business, type Work } from '../net/api';
import type { Room } from '../world/interior';
import { Icon, PATHS, type IconName } from './mobile/icons';
import { windows, type Mark } from './window/manager';
import { Empty, Failed, Loading } from './window/states';
import { Tabs, Window } from './window/window';

type Job = Work['jobs'][number];
type Tab = 'about' | 'people' | 'hire' | 'money';
const TABS = [['about', 'Tổng quan'], ['people', 'Nhân viên'], ['hire', 'Tuyển dụng'], ['money', 'Tài chính']] as const;
/** What a place looks like in its title, by the kind of plot. */
const MARKS: Record<string, [IconName, string]> = { cafe: ['cup', '#a4572c'], bar: ['glass', '#a0407c'], shop: ['bag', '#2d7d74'], mall: ['bag', '#2d7d74'], hospital: ['cross', '#c2414b'], school: ['book', '#3a6ea5'], bank: ['bank', '#2c6b4f'], post_office: ['mail', '#b8732a'], police: ['shield', '#3d5a80'], court: ['shield', '#5b4a78'], city_hall: ['city', '#3d6b35'], land_registry: ['map', '#8a5a1f'], fire_station: ['flame', '#c9541f'], utility: ['work', '#5a6468'] };
export function markOf(kind: string | undefined, style: string): Mark { const [icon, color] = MARKS[kind ?? ''] ?? MARKS[style] ?? ['work', '#6b5a1e']; return { d: PATHS[icon], color }; }
/** Places whose window has opened by itself already; the next time only the chip is there. */
const visited = new Set<string>();
/** What a shift pays after tax. */
const net = (j: Job, w: Work) => Math.round(j.wage * (1 - w.taxBps / 10000));

/** Any place one can work in, the same window for all of them: what it is, who is there, which work there is, and the money. */
export function Workplace({ game, api, id, room, work, job, courier, sells, onShop, onExam, onCover }: { game: Game; api: Api; id: string; room: Room; work: Work; job: Job; /** Parcels can be taken from here. */ courier?: Job; sells: boolean; onShop: () => void; /** Back to the way through the hospital. */ onExam?: () => void; onCover: (bottom: number, right: number) => void }) {
  const [tab, setTab] = useState<Tab>('about'), [office, setOffice] = useState<Business | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [here, setHere] = useState(game.present), key = `${room.name} ${room.doorX}`, [known] = useState(visited.has(key));
  const lot = game.lotHere, load = () => api.business(id).then(o => { setOffice(o); setError(''); }, e => setError((e as Error).message));
  useEffect(() => { visited.add(key); const t = setInterval(() => setHere(game.present), 2000); if (!lot?.shop) return () => clearInterval(t); void load(); const off = game.on('business', () => void load()); return () => { clearInterval(t); off(); }; }, []);
  const mine = office?.shops.find(s => s.parcelId === lot?.parcelId), today = mine?.days.find(d => d.day === office!.day), left = Math.max(0, work.maxShifts - work.shiftsToday), jobs = courier && courier.code !== job.code ? [job, courier] : [job];
  const refuse = (j: Job) => (!left ? 'Hôm nay đã đủ ca' : j.minLevel > work.level ? `Cần bậc nghề ${j.minLevel}` : ''), take = (j: Job) => game.work(j === job ? 'start' : 'courier');
  const staff = async (n: number) => { if (!mine) return; setBusy(true); try { await api.shopStaff(mine.id, n); await load(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  return <Window id="work" kind="job workplace" layer="card" title={room.name} mark={markOf(lot?.kind, room.style)} status={<><i class="lamp on" />{mine ? 'Cửa hàng của bạn' : left ? 'Đang mở cửa, đang tuyển người' : 'Đang mở cửa'}</>} foldable folded={known && !onExam} onClose={() => { windows.fold('work'); setTab('about'); }} onCover={onCover}
    onBack={onExam} backName="Về phần khám bệnh" tabs={<Tabs list={TABS} value={tab} onPick={setTab} label="Thông tin nơi này" />}
    footer={tab === 'about' && <><button class="primary" disabled={!!refuse(job)} onClick={() => take(job)}>{refuse(job) || 'Vào ca'}</button>{sells && <button onClick={onShop}>Mua đồ</button>}</>}>
    {error && lot?.shop && <Failed text={error} onRetry={() => void load()} />}
    {tab === 'about' && <>
      {mine ? <dl class="tiles"><div><dt>Nhân viên</dt><dd>{mine.staff}/{office!.maxStaff}</dd></div><div><dt>Còn thiếu</dt><dd>{office!.maxStaff - mine.staff} người</dd></div><div><dt>Doanh thu hôm nay</dt><dd>{money(today?.revenue ?? 0)}</dd></div><div><dt>Chi phí hôm nay</dt><dd>{money((today?.wages ?? 0) + (today?.lease ?? 0) + (today?.goods ?? 0))}</dd></div></dl>
        : <dl class="tiles"><div><dt>Lương một ca</dt><dd>{money(job.wage)}</dd></div><div><dt>Ca còn lại</dt><dd>{left}/{work.maxShifts}</dd></div><div><dt>Việc trong ca</dt><dd>{job.tasks} việc</dd></div><div><dt>Tốn thể lực</dt><dd>{job.energyCost}</dd></div></dl>}
      <p><b>{job.title}.</b> {job.about}</p></>}
    {tab === 'people' && <>
      {mine && <div class="hire-card"><i class="portrait"><Icon name="person" /></i><span><b>Nhân viên phục vụ</b><small>{money(office!.wage)} một giờ mở cửa, {office!.perStaff} khách một giờ</small></span><span class="count"><button aria-label="Bớt nhân viên" disabled={busy || !mine.staff} onClick={() => void staff(mine.staff - 1)}>−</button><output>{mine.staff}</output><button aria-label="Thuê thêm nhân viên" disabled={busy || mine.staff >= office!.maxStaff} onClick={() => void staff(mine.staff + 1)}>+</button></span></div>}
      {here.length ? <><h3>Đang có mặt ({here.length})</h3><ul class="faces">{here.map(p => <li key={p.id}><i class="portrait"><Icon name="person" /></i><span>{p.name}<small>{p.sitting ? 'Đang ngồi' : 'Đang đứng'}</small></span></li>)}</ul></> : <Empty>Lúc này không có ai ở đây.</Empty>}</>}
    {tab === 'hire' && <ul class="hires">{jobs.map(j => <li class="hire-card" key={j.code}><i class="portrait"><Icon name={ICONS[j.code] ?? 'work'} /></i><span><b>{j.title}</b><small>{money(j.wage)} một ca, {j.tasks} việc</small><small>{refuse(j) || `Còn nhận ${left} ca hôm nay`}</small></span><button class="primary" disabled={!!refuse(j)} aria-label={j === job ? `Vào ca, ${j.title}` : 'Nhận giao hàng'} onClick={() => take(j)}>{j === job ? 'Nhận việc' : 'Giao hàng'}</button></li>)}</ul>}
    {tab === 'money' && (mine ? <dl class="sums"><dt>Quỹ cửa hàng</dt><dd><b>{money(mine.balance)}</b></dd><dt>Doanh thu hôm nay</dt><dd class="in">{money(today?.revenue ?? 0)}</dd><dt>Tiền hàng đã bán</dt><dd>{money(today?.goods ?? 0)}</dd><dt>Lương nhân viên</dt><dd>{money(today?.wages ?? 0)}</dd><dt>Thuê mặt bằng</dt><dd>{money(today?.lease ?? 0)}</dd><dt>Lãi</dt><dd class={(today?.profit ?? 0) < 0 ? 'out' : 'in'}>{money(today?.profit ?? 0)}</dd></dl>
      : lot?.shop && !office && !error ? <Loading /> : <><dl class="sums"><dt>Lương một ca</dt><dd>{money(job.wage)}</dd><dt>Thuế {work.taxBps / 100}%</dt><dd class="out">−{money(job.wage - net(job, work))}</dd><dt>Bạn nhận</dt><dd class="in"><b>{money(net(job, work))}</b></dd><dt>Thưởng làm đúng ngay</dt><dd>tới {work.care}%</dd><dt>Bậc nghề của bạn</dt><dd>{work.level}</dd></dl><small>{lot?.shop ? 'Sổ sách của cửa hàng này chỉ chủ quán xem được.' : 'Nơi này do thành phố điều hành và trả lương.'}</small></>)}
  </Window>;
}
const ICONS: Record<string, IconName> = { barista: 'cup', bartender: 'glass', courier: 'mail', stocker: 'bag', mail_sorter: 'mail', nurse_aide: 'cross', tutor: 'book', clerk: 'work', office: 'work', packer: 'bag' };
