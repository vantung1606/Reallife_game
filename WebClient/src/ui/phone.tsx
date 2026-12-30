import { useEffect, useRef, useState } from 'preact/hooks';
import { HealthLine, HealthPage } from './health';
import { Complaints, DeleteAccount, Password } from './account';
import { CAMERA_RANGE, DEFAULT_CAMERA } from '../game/camera-settings';
import type { Game, Person } from '../game/game';
import { hearAnyway, loudAnyway, switchable } from '../game/speaker';
import { Handling } from './mobile/handling';
import { ScreenChoices } from './mobile/screen-help';
import { Handbook } from './coach';
import { Search } from './search';
import { BuildHub } from './buildhub';
import { PATHS } from './mobile/icons';
import { Window } from './window/window';
import { Notices, type useNotices } from './notices';
import { Picture } from './picture';
import { money, type Api, type CharacterDetail, type Home, type Parcel, type Wallet, type Work } from '../net/api';
import { Bank } from './bank';
import { Business } from './business';
import { Cars } from './cars';
import { Diamonds } from './gems';
import { EmergencyPage } from './safety';
import { PetsMenu } from './pets';
import { PolicePage, RepairPage } from './street';
import { Feats } from './growth';
import { SETTINGS, WORKPLACES } from './labels';
import { CityMap, type Target } from './map';
import { Places, type Favourites } from './favourites';
import { Owned } from './property';
import { JourneyPage, rewards, type JourneyState, type JourneyTab } from './journey';
import { Lift } from './lift';
import { QuickTravel, Taxi } from './travel';
import { Friends, Letters, Messages, type useContacts, firstRoom } from './social';
import type { Quest } from '../net/socket';
import { FishingPage, type FishingTab } from './fishing/page';
import { GardenPage } from './garden';
import { FarmPage, type FarmTab } from './farm/page';
import { CardsPage } from './cards/page';
import { BilliardsPage } from './billiards/page';
import { BadmintonPage, type CourtTab } from './badminton/page';
import { ParkPage } from './park';
import { BusPage, PetrolPage } from './stations';
import { Clubs, Market, RankingsPage } from './community';
import { CasinoPage } from './casino';
import { readAgain } from './primer';
import { SuitesPage, type SuiteAim } from './suites';
import { FootballPage, type FootballTab } from './football/page';
import { RacingPage, type RacingTab } from './racing/page';
import { Failed, Loading } from './window/states';

export type AppName = 'guidebook' | 'cards' | 'billiards' | 'whatsnew' | 'clubs' | 'market' | 'rankings' | 'suites' | 'casino' | 'petrol' | 'bus' | 'badminton' | 'park' | 'pets' | 'repair' | 'police' | 'farm' | 'handbook' | 'racing' | 'build' | 'health' | 'reports' | 'football' | 'garden' | 'fishing' | 'fun' | 'lift' | 'taxi' | 'sos' | 'notices' | 'events' | 'feats' | 'gems' | 'home' | 'friends' | 'messages' | 'bag' | 'shop' | 'quests' | 'bank' | 'business' | 'work' | 'map' | 'city' | 'property' | 'cars' | 'profile' | 'settings';
/** Only apps that do something are in the menu, sorted by what a player wants to do. */
const GROUPS: [string, { id: AppName | 'go-home' | 'vip' | 'clothes'; name: string; color: string; icon: string }[]][] = [
  ['Đi lại', [
    { id: 'go-home', name: 'Về nhà', color: '#b8432a', icon: 'M4 11 12 4l8 7M6 10v9h12v-9M12 17v-5M9.500 14 12 11.500 14.500 14' },
    { id: 'taxi', name: 'Taxi', color: '#1c8a56', icon: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6.500 16v2.500M17.500 16v2.500M9.500 7V4.500h5V7M8 14h.01M16 14h.01' },
    { id: 'bus', name: 'Xe buýt', color: '#2f8f83', icon: 'M5 4h14v13H5zM5 11h14M8 17v2.500M16 17v2.500M8 14h.01M16 14h.01' },
    { id: 'map', name: 'Bản đồ', color: '#2f6f8f', icon: 'M9 5 4 7v12l5-2 6 2 5-2V5l-5 2zM9 5v12M15 7v12' },
    { id: 'cars', name: 'Xe', color: '#1f5c66', icon: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M6.500 16v2.500M17.500 16v2.500M7.500 14h.01M16.500 14h.01' },
    { id: 'repair', name: 'Sửa xe', color: '#7a5a2a', icon: PATHS.wrench },
    { id: 'petrol', name: 'Xăng', color: '#d06a2a', icon: 'M5 20V5h8v15M4 20h10M7 8h4v3H7zM13 11h2a2 2 0 0 1 2 2v3.500a1.500 1.500 0 0 0 3 0V9l-3-3' }
  ]],
  ['Kiếm tiền', [
    { id: 'quests', name: 'Nhiệm vụ', color: '#8a3b5c', icon: 'M7 4h10v16H7zM10 9h4M10 12.500h4M10 16h2.500' },
    { id: 'gems', name: 'Kim cương', color: '#1f6f9c', icon: 'M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11-3-6z' },
    { id: 'work', name: 'Việc làm', color: '#b8432a', icon: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2' },
    { id: 'farm', name: 'Nông trại', color: '#4f8230', icon: 'M3 20h18M5 20v-8l4.500-3.500L14 12v8M8 20v-4h3v4M17 20v-9M17 13c0-2 1-3 3-3.200M17 15.500c0-2-1-3-2.500-3.200M17 11c-1.500-1-1.500-3 0-4.500 1.500 1.500 1.500 3.500 0 4.500' },
    { id: 'business', name: 'Kinh doanh', color: '#6b5a1e', icon: 'M4 9l1.500-5h13L20 9M4 9v1.500a2.500 2.500 0 0 0 5 0 2.500 2.500 0 0 0 5 0 2.500 2.500 0 0 0 6 0V9zM5.500 13v7h13v-7M10 20v-4h4v4' },
    { id: 'bank', name: 'Ngân hàng', color: '#2c6b4f', icon: 'M4 10 12 5l8 5M5 10h14M6.5 10v7M10 10v7M14 10v7M17.5 10v7M4 19h16' }
  ]],
  ['Của tôi', [
    { id: 'pets', name: 'Thú cưng', color: '#c2703a', icon: PATHS.paw },
    { id: 'health', name: 'Sức khỏe', color: '#c2414b', icon: 'M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.200 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10M7.500 12.500h2.300l1.200-2.500 2 4.500 1.200-2h2.300' },
    { id: 'bag', name: 'Túi đồ', color: '#a4572c', icon: 'M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2' },
    { id: 'shop', name: 'Mua sắm', color: '#2d7d74', icon: 'M4 5h2l2 10h9l2-7H7M9.500 19h.01M16 19h.01' },
    { id: 'clothes', name: 'Tủ đồ', color: '#6b4a78', icon: 'M9 4 4 7l1.500 4L8 10v10h8V10l2.500 1L20 7l-5-3a3 3 0 0 1-6 0' },
    { id: 'vip', name: 'Thời trang VIP', color: '#5b2f6b', icon: 'M9 4 4 7l2 4 2-1v10h8V10l2 1 2-4-5-3c-.6 1.700-1.600 2.500-3 2.500S9.600 5.700 9 4zM12 12l1.500 2-1.500 2.500-1.500-2.500z' },
    { id: 'suites', name: 'Căn hộ, khách sạn', color: '#2f7d86', icon: 'M5 20V4h9v16M14 9h5v11M3 20h18M8 8h.01M11 8h.01M8 12h.01M11 12h.01M8 16h.01M11 16h.01M16.500 13h.01M16.500 16h.01' },
    { id: 'market', name: 'Chợ người chơi', color: '#b3622a', icon: 'M4 9l2-5h12l2 5M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9 20v-6h6v6' },
    { id: 'rankings', name: 'Bảng xếp hạng', color: '#c08a1e', icon: 'M4 20V12h5v8M9 20V6h6v14M15 20v-6h5v6M3 20h18' },
    { id: 'casino', name: 'Casino', color: '#8f3f63', icon: 'M12 3l2.600 5.600 6 .8-4.400 4.200 1.100 6L12 16.700 6.700 19.600l1.100-6L3.400 9.400l6-.8z' },
    { id: 'build', name: 'Sửa nhà', color: '#a4572c', icon: PATHS.build },
    { id: 'property', name: 'Nhà đất', color: '#c27c1c', icon: 'M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5' },
    { id: 'feats', name: 'Thành tựu', color: '#a8741a', icon: 'M8 3l2.500 6M16 3l-2.500 6M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12M9.500 15l1.800 1.800 3.200-3.600' },
    { id: 'profile', name: 'Hồ sơ', color: '#5b4a78', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20c.6-4 3.6-6 7.5-6s6.900 2 7.500 6' }
  ]],
  ['Vui chơi', [
    { id: 'fun', name: 'Đi chơi', color: '#d9772e', icon: 'M12 21s-6.500-5.500-6.500-11a6.500 6.500 0 0 1 13 0C18.500 15.500 12 21 12 21M12 7.200l1 2 2.200.300-1.600 1.500.400 2.200-2-1-2 1 .400-2.200-1.600-1.500 2.200-.300z' },
    { id: 'cards', name: 'Đánh bài', color: '#246650', icon: 'M4 7.500l8-3.500 5 11.500-8 3.500zM14 5.500h5.500V17l-2 .5M9.500 9.200l2.800 1-1.300 2.700-2.800-1z' },
    { id: 'billiards', name: 'Bi-a 4 tầng', color: '#1f7a5c', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M12 14.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
    { id: 'racing', name: 'Đua xe', color: '#c0392b', icon: 'M4 15l1.800-4.500A3 3 0 0 1 8.600 8.500h6a3 3 0 0 1 2.300 1.100L20 13v3.500h-2M4 15v1.500h2M10 16.500h4M8 18.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400M16 18.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400M3 5h5M2 8h3' },
    { id: 'badminton', name: 'Cầu lông', color: '#2f8f83', icon: 'M9.500 13.500a5.200 5.200 0 1 1 5-8.900 5.200 5.200 0 0 1-5 8.900M9.500 13.500 4 21M7.500 4.500l7 8.500M12.500 3l-6 8M17.500 15.500l2.500 2-2 2.500-2.500-2z' }, { id: 'park', name: 'Công viên', color: '#4f9a4a', icon: 'M12 21v-7M12 14c-3.500 0-5.500-2-5.500-4.500 0-1.700 1-3 2.500-3.500C9.500 4 10.600 3 12 3s2.500 1 3 3c1.500.5 2.500 1.800 2.500 3.500 0 2.500-2 4.500-5.500 4.500M4 21h16' },
    { id: 'football', name: 'Bóng đá', color: '#3f8f3a', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 8.200l3.700 2.700-1.400 4.300H9.700l-1.400-4.300zM12 8.200V3.200M15.700 10.900l4.900-1.500M14.300 15.200l2.900 4M9.700 15.200l-2.900 4M8.300 10.900 3.400 9.400' },
    { id: 'garden', name: 'Vườn nhà', color: '#5c8f2f', icon: 'M12 20v-8M12 12c0-4 2.500-6.500 7-7 .3 4.500-2.500 7-7 7M12 15c-.3-3.300-2.500-5.300-6.500-5.500C5.500 13 8 15 12 15M4 20h16' },
    { id: 'fishing', name: 'Câu cá', color: '#2b8fa3', icon: 'M4 20 15 4M15 4c3.500.5 5 3 5 6.500M20 10.500v3M20 13.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4M8.300 13.800l2 1.400' }
  ]],
  ['Mọi người', [
    { id: 'friends', name: 'Bạn bè', color: '#b04a6b', icon: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500' },
    { id: 'clubs', name: 'Hội nhóm', color: '#7a55b0', icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5s5 2 5 5M13 15c3-2 8-.5 8 4' },
    { id: 'messages', name: 'Tin nhắn', color: '#3a7ca5', icon: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5' },
    { id: 'sos', name: 'Khẩn cấp', color: '#c9341f', icon: 'M12 3l7.500 2.500v6c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500v-6zM12 8v4.500M12 15.500h.01' },
    { id: 'police', name: 'Tiền phạt', color: '#14306e', icon: PATHS.shield },
    { id: 'events', name: 'Sự kiện', color: '#7a3f8f', icon: 'M9 18V6l10-2v11M9 18a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 9 18M19 15a2.500 2.500 0 1 1-2.500-2.500A2.500 2.500 0 0 1 19 15' },
    { id: 'notices', name: 'Thông báo', color: '#8a5a1f', icon: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4' }
  ]],
  ['Khác', [
    { id: 'city', name: 'Thành phố', color: '#3d6b35', icon: 'M4 20V9l5-3v14M9 20V4l6 3v13M15 20v-9l5 2v7M3 20h18' },
    { id: 'whatsnew', name: 'Có gì mới', color: '#d9772e', icon: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM18.500 16l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z' },
    { id: 'guidebook', name: 'Cẩm nang', color: '#e0708e', icon: 'M12 7c-2-1.700-4.500-2-8-1.700V18c3.500-.3 6 0 8 1.700M12 7c2-1.700 4.500-2 8-1.700V18c-3.500-.3-6 0-8 1.700M12 7v12.700' },
    { id: 'handbook', name: 'Sổ tay', color: '#7a5230', icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6' },
    { id: 'settings', name: 'Cài đặt', color: '#4b5b60', icon: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3M15 5v4M9 10v4M15 15v4' }
  ]]
];
const APPS = GROUPS.flatMap(g => g[1]);
interface Props { /** The page about fishing that is open first. */ fishing?: FishingTab; /** Selected pool table when walked up to a table. */ poolTable?: number; /** The page about racing that is open first. */ racing?: RacingTab; /** The page about the farm that is open first, and the plot it is about. */ farm?: { tab: FarmTab; plot: number | null }; /** The page of the badminton counter that is open first, and the court it is about. */ busLine?: number; suite?: SuiteAim | null; casino?: string; /** A friend to give something to. */ gift?: string | null; courts?: { tab: CourtTab; court: number }; /** The page about football that is open first, and the pitch it is about. */ football?: { tab: FootballTab; pitch: number }; journey: JourneyState; /** Where the page of the tasks begins. */ chapter: JourneyTab; favourites: Favourites; /** Moves the buttons of the touch screen. */ onArrange?: () => void; /** On a touch screen: the phone itself, or one of its pages as a panel of its own. */ touch?: 'phone' | 'panel'; onCover?: (bottom: number, right: number) => void; notices: ReturnType<typeof useNotices>; contacts: ReturnType<typeof useContacts>; /** The player whose messages are open, if chat is set. */ person: Person | null; onPerson: (p: Person | null) => void; onCity: () => void; game: Game; api: Api; me: CharacterDetail; app: AppName; clock: string; wallet: Wallet | null; quest: Quest | null; home: Home | null; target: Target | null; onApp: (a: AppName) => void; onClose: () => void; onGuide: (p: Target | null) => void; onParcel: (id: string) => void; onChange: () => void; onWardrobe: () => void; /** The dressing room, open at the VIP collections. */ onVip: () => void; /** The missions of the first days. */ onLessons: () => void; /** Opens the drawing board of the own house. */ /** guide: a guide of the handbook to begin with. */ onBuild: (guide?: string) => void; onLeave: () => void; onDeleted: () => void }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export function Phone(p: Props) {
  const [room, setRoom] = useState<'friends' | 'city' | 'club'>(firstRoom), [query, setQuery] = useState(''); const { app, onApp } = p, here = app === 'lift' ? { name: 'Thang máy' } : app === 'reports' ? { name: 'Báo cáo' } : app === 'build' ? { name: 'Xây dựng' } : APPS.find(a => a.id === app), chat = app === 'messages' && p.person?.chat ? p.person : null, social = { game: p.game, api: p.api, id: p.me.character.id, contacts: p.contacts };
  const first = useRef(app), back = chat ? () => p.onPerson(null) : p.touch === 'panel' ? (app === first.current ? undefined : () => onApp(first.current)) : here ? () => onApp('home') : undefined;
  const [trouble, setTrouble] = useState(''), open = (a: (typeof APPS)[number]['id']) => { if (a === 'city') p.onCity(); else if (a === 'clothes') p.onWardrobe(); else if (a === 'vip') p.onVip(); else if (a === 'go-home') p.api.goHome(p.me.character.id).then(p.onClose, e => setTrouble((e as Error).message)); else onApp(a); };
  const q = norm(query.trim()), shownGroups = q ? GROUPS.map(([t, list]) => [t, list.filter(a => norm(a.name).includes(q))] as const).filter(([, list]) => list.length) : GROUPS;
  const page = <div class={here ? 'page' : 'launcher'} key={app}>
      {trouble && app === 'home' && <p class="error" role="alert">{trouble}</p>}
      {app === 'home' && <div class="phone-search"><input type="search" value={query} placeholder="Tìm nhanh (vd: Bi-a, Nông trại, Sửa xe…)" aria-label="Tìm ứng dụng trong điện thoại" onInput={e => setQuery(e.currentTarget.value)} />{query && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setQuery('')}>×</button>}</div>}
      {app === 'home' && (shownGroups.length ? shownGroups.map(([title, apps]) => <section key={title} class="group"><h3>{title}</h3><div class="apps">{apps.map(a => <button key={a.id} class="app" onClick={() => open(a.id)}><svg viewBox="0 0 24 24" style={{ background: a.color }}><path d={a.icon} /></svg>{a.name}{(n => n > 0 && <b class="badge">{n}</b>)(p.contacts.list.reduce((n, c) => n + (a.id === 'messages' ? c.unread : a.id === 'friends' && c.state === 'incoming' ? 1 : 0), a.id === 'notices' ? p.notices.fresh : a.id === 'quests' ? rewards(p.journey.view) : 0))}</button>)}</div></section>) : <p class="phone-empty">Không tìm thấy mục phù hợp với “{query}”.</p>)}
      {app === 'build' && <BuildHub home={p.home} onHome={() => p.onBuild()} onCity={p.onCity} onGuide={() => onApp('handbook')} />}
      {app === 'quests' && <JourneyPage journey={p.journey} tab={p.chapter} game={p.game} api={p.api} id={p.me.character.id} quest={p.quest} onChange={p.onChange} onGems={() => onApp('gems')} onClose={p.onClose} onGo={g => (g === 'home' ? p.onBuild() : g === 'city' ? p.onCity() : g === 'food' ? onApp('shop') : g !== 'talk' && g !== 'guide' && onApp(g))} />}
      {app === 'bank' && <Bank onCash={() => p.game.saw('ledger')} api={p.api} id={p.me.character.id} wallet={p.wallet} onChange={p.onChange} />}
      {app === 'friends' && <Friends {...social} onOpen={q => { p.onPerson(q); p.onClose(); }} />}
      {app === 'messages' && (chat ? <Letters {...social} key={chat.key} person={chat} /> : <Messages contacts={p.contacts} onOpen={p.onPerson} game={p.game} api={p.api} id={p.me.character.id} room={room} onRoom={setRoom} />)}
      {app === 'business' && <Business game={p.game} api={p.api} id={p.me.character.id} wallet={p.wallet} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'garden' && <GardenPage game={p.game} api={p.api} id={p.me.character.id} onGuide={p.onGuide} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'farm' && <FarmPage game={p.game} api={p.api} id={p.me.character.id} start={p.farm?.tab} plot={p.farm?.plot} onGuide={p.onGuide} onTaxi={() => onApp('fun')} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'racing' && <RacingPage game={p.game} api={p.api} id={p.me.character.id} start={p.racing} contacts={p.contacts.list} onGuide={p.onGuide} onTaxi={() => onApp('fun')} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'cards' && <CardsPage game={p.game} onClose={p.onClose} />}
      {app === 'billiards' && <BilliardsPage game={p.game} api={p.api} id={p.me.character.id} initialTable={p.poolTable} contacts={p.contacts.list} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'badminton' && <BadmintonPage game={p.game} api={p.api} id={p.me.character.id} start={p.courts?.tab} court={p.courts?.court} contacts={p.contacts.list} onGuide={p.onGuide} onTaxi={() => onApp('fun')} onChange={p.onChange} onClose={p.onClose} />}{app === 'park' && <ParkPage game={p.game} api={p.api} id={p.me.character.id} onGuide={p.onGuide} onCourts={() => onApp('badminton')} onClose={p.onClose} />}
      {app === 'football' && <FootballPage game={p.game} api={p.api} id={p.me.character.id} start={p.football?.tab} pitch={p.football?.pitch} contacts={p.contacts.list} onGuide={p.onGuide} onTaxi={() => onApp('fun')} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'fishing' && <FishingPage game={p.game} api={p.api} id={p.me.character.id} name={p.me.character.name} start={p.fishing} onGuide={p.onGuide} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'health' && <HealthPage game={p.game} api={p.api} id={p.me.character.id} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'lift' && <Lift game={p.game} onClose={p.onClose} />}
      {app === 'fun' && <Taxi fun onGuide={p.onGuide} game={p.game} api={p.api} id={p.me.character.id} home={p.home} target={null} onClose={p.onClose} onChange={p.onChange} />}
      {app === 'taxi' && <Taxi onGuide={p.onGuide} game={p.game} api={p.api} id={p.me.character.id} home={p.home} target={p.target} onClose={p.onClose} onChange={p.onChange} />}
      {app === 'pets' && <PetsMenu game={p.game} api={p.api} id={p.me.character.id} wallet={p.wallet} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'clubs' && <Clubs game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onPerson={p.onPerson} onChat={() => { setRoom('club'); onApp('messages'); }} />}{app === 'market' && <Market api={p.api} id={p.me.character.id} onChange={p.onChange} contacts={p.contacts.list} gift={p.gift ?? null} />}{app === 'rankings' && <RankingsPage api={p.api} id={p.me.character.id} />}
      {app === 'casino' && <CasinoPage open={p.casino ?? ''} game={p.game} api={p.api} id={p.me.character.id} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'suites' && <SuitesPage aim={p.suite ?? null} game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onGuide={p.onGuide} onShop={() => onApp('shop')} onClose={p.onClose} />}
      {app === 'petrol' && <PetrolPage game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}{app === 'bus' && <BusPage start={p.busLine ?? -1} game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'repair' && <RepairPage game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'police' && <PolicePage game={p.game} api={p.api} id={p.me.character.id} onChange={p.onChange} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'sos' && <EmergencyPage game={p.game} api={p.api} id={p.me.character.id} onGuide={p.onGuide} onClose={p.onClose} />}
      {app === 'work' && <Jobs {...p} />}
      {app === 'map' && <MapApp {...p} />}
      {app === 'property' && <Property {...p} />}
      {app === 'cars' && <Cars game={p.game} api={p.api} id={p.me.character.id} wallet={p.wallet} onGuide={p.onGuide} onChange={p.onChange} onClose={p.onClose} />}
      {app === 'notices' && <Notices notices={p.notices} onOpen={onApp} />}
      {app === 'gems' && <Diamonds game={p.game} onVip={p.onVip} api={p.api} id={p.me.character.id} onChange={p.onChange} onWardrobe={p.onWardrobe} />}
      {app === 'feats' && <Feats game={p.game} api={p.api} id={p.me.character.id} />}
      {app === 'profile' && <Profile {...p} />}
      {app === 'reports' && <Complaints api={p.api} />}
      {app === 'handbook' && <Handbook api={p.api} id={p.me.character.id} onOpen={code => (code === 'flat' || code === 'hotel' || code === 'casino' || code === 'club' || code === 'market' || code === 'garden' || code === 'billiards' || code === 'park' || code === 'badminton' || code === 'petrol' || code === 'bus' ? (readAgain(code), onApp(code === 'casino' ? 'casino' : code === 'club' ? 'clubs' : code === 'market' ? 'market' : code === 'garden' ? 'garden' : code === 'billiards' ? 'billiards' : code === 'park' ? 'park' : code === 'badminton' ? 'badminton' : code === 'petrol' ? 'petrol' : code === 'bus' ? 'bus' : 'suites')) : code === 'vip' ? p.onVip() : p.onBuild(code))} onLessons={() => p.onLessons()} />}
      {app === 'settings' && <Settings onReports={() => onApp('reports')} api={p.api} id={p.me.character.id} onClose={p.onClose} onTaxi={() => onApp('taxi')} touch={!!p.touch} onArrange={p.onArrange} game={p.game} onLeave={p.onLeave} onDeleted={p.onDeleted} />}
    </div>;
  const look = APPS.find(a => a.id === app), mark = chat ? { d: PATHS.chat, color: '#3a7ca5' } : look ? { d: look.icon, color: look.color } : app === 'build' ? { d: PATHS.build, color: '#a4572c' } : { d: PATHS.grid, color: '#6b4a30' }, large = app === 'casino' || app === 'map' || app === 'taxi' || app === 'fishing' || app === 'football' || app === 'badminton' || app === 'cards' || app === 'billiards' || app === 'park' || app === 'racing' || app === 'garden' || app === 'pets' || app === 'farm';
  const spStatus = app === 'home' ? <span class="sp-status-bar"><time>{p.clock}</time><span>NOVA Mobile</span><svg class="sp-sys-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19v-3M9 19v-6M14 19v-9M19 19V6" /></svg><svg class="sp-sys-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM21 10.5v3M6 10h9v4H6z" /></svg></span> : undefined;
  return <Window id="app" kind={here ? 'phone' : 'phone home'} title={chat ? chat.name : here?.name ?? 'Điện thoại'} status={spStatus} mark={mark} tall={large} wide={large || app === 'home'} foldable onClose={p.onClose} backName={chat ? 'Về danh sách tin nhắn' : 'Về màn hình chính'} onBack={back} onCover={p.onCover}>{page}</Window>;
}

function Jobs({ api, me, game, onGuide, onClose }: Props) {
  const [work, setWork] = useState<Work | null>(null), [error, setError] = useState(''); useEffect(() => { api.work(me.character.id).then(setWork, e => setError(e.message)); }, []);
  if (!work) return error ? <Failed text={error} /> : <Loading />;
  const go = (code: string, title: string) => { const { x, z } = game.player, near = game.map.lots.filter(l => l.building && WORKPLACES[code]?.(l)).map(l => { const f = l.building!.footprint, at = { x: (f.x0 + f.x1) / 2, z: l.building!.facing > 0 ? f.z1 + 1.5 : f.z0 - 1.5 }; return { at, d: Math.hypot(at.x - x, at.z - z) }; }).sort((a, b) => a.d - b.d)[0]; if (near) { onGuide({ label: title, position: near.at }); onClose(); } };
  return <><p>Bậc nghề {work.level}{work.nextLevelXp !== null && `, ${work.xp}/${work.nextLevelXp} điểm để lên bậc`}. Hôm nay đã làm {work.shiftsToday}/{work.maxShifts} ca.</p><ul class="rows">{work.jobs.map(j => <li key={j.code}><span>{j.title}<small>{j.about}</small><small>{money(j.wage)} một ca, {j.tasks} việc, tốn {j.energyCost} thể lực</small>{j.minLevel > work.level && <small class="error">Cần bậc nghề {j.minLevel}</small>}</span><button onClick={() => go(j.code, j.title)}>Chỉ đường</button></li>)}</ul><small>Tới nơi, vào trong rồi bấm “Vào ca”. Làm đúng ngay lần đầu được thưởng tới {work.care}% lương.</small></>;
}
function MapApp({ game, api, target, favourites, onApp, onParcel, onGuide, onClose }: Props) {
  return <><Search api={api} onPick={p => { onParcel(p.parcelId); onGuide({ label: p.placeName ?? p.address.split(',')[0], position: p.position, id: p.parcelId }); }} /><CityMap game={game} target={target} onPick={onParcel} onSpot={onGuide} />{target && <div class="row"><button class="primary" onClick={() => onApp('taxi')}>Đi taxi tới đó</button><button onClick={() => onGuide(null)}>Bỏ chỉ đường tới {target.label}</button></div>}<Places game={game} favourites={favourites} onGuide={onGuide} onClose={onClose} /></>;
}
export function HomeCard({ home }: { home: Home }) {
  return <dl><dt>Địa chỉ</dt><dd>{home.address}</dd><dt>Khu</dt><dd>{SETTINGS[home.setting] ?? home.setting}</dd><dt>Địa hình</dt><dd>{home.terrain}</dd><dt>Diện tích đất</dt><dd>{home.areaM2.toLocaleString('vi-VN')} m²</dd><dt>Giá trị đất</dt><dd>{money(home.referencePrice)}</dd></dl>;
}
function Property({ api, me, home, onGuide, onParcel, onBuild }: Props) {
  const things = home ? [...home.furniture.reduce((m, f) => m.set(f.name, (m.get(f.name) ?? 0) + 1), new Map<string, number>())] : [];
  return <>{home ? <><h3>Nhà của bạn</h3><HomeCard home={home} /><p>Nhà cấp {home.level}. Đất còn trống {Math.round(home.expansion.freeM2)} m², quy hoạch cho xây tối đa {home.expansion.maxFloors} tầng.{home.work && (home.work.kind === 'style' ? ' Thợ đang đổi kiểu nhà.' : ` Thợ đang xây lên cấp ${home.work.level}.`)}</p><button class="primary" onClick={() => onBuild()}>Xây và sửa nhà</button><div class="row"><button onClick={() => onGuide({ label: 'Nhà của bạn', position: home.gate })}>Chỉ đường về nhà</button><button onClick={() => onParcel(home.parcelId)}>Giấy tờ đất</button></div><h3>Đồ đạc trong nhà</h3><ul class="rows">{things.map(([name, n]) => <li key={name}><span>{name}</span><b>{n}</b></li>)}</ul></> : <p>Bạn chưa có nhà.</p>}<Owned api={api} id={me.character.id} onPick={p => onParcel(p.parcelId)} /></>;
}
function Profile({ game, api, me, wallet, home, onWardrobe, onApp }: Props) {
  const id = me.character.id, [work, setWork] = useState<Work | null>(null), [bank, setBank] = useState<number | null>(null), [land, setLand] = useState<Parcel[]>([]); useEffect(() => { api.work(id).then(setWork, () => {}); api.bank(id).then(b => setBank(b.balance), () => {}); api.properties(id).then(setLand, () => {}); }, []);
  const ground = land.reduce((s, l) => s + l.referencePrice, 0), things = home?.furniture.reduce((s, f) => s + f.referencePrice, 0) ?? 0, ready = wallet && bank !== null;
  return <><h3 class="name">{me.character.name}</h3><p>{me.character.age} tuổi{work && `, bậc nghề ${work.level}`}</p><HealthLine game={game} onOpen={() => onApp('health')} /><dl><dt>Tiền mặt</dt><dd>{wallet ? money(wallet.balance) : '…'}</dd><dt>Trong ngân hàng</dt><dd>{bank === null ? '…' : money(bank)}</dd><dt>Đất</dt><dd>{money(ground)}</dd><dt>Đồ đạc</dt><dd>{money(things)}</dd><dt>Tổng tài sản</dt><dd><b>{ready ? money(wallet.balance + bank + ground + things) : '…'}</b></dd></dl><small>Đất và đồ đạc tính theo giá tham khảo.</small><div class="row"><button onClick={onWardrobe}>Tủ quần áo</button><button onClick={() => onApp('feats')}>Thành tựu và danh hiệu</button></div></>;
}

const FLAGS = [['invertY', 'Đảo chiều lên xuống'], ['auto', 'Tự xoay theo hướng đi'], ['collision', 'Tránh tường khi ở ngoài trời']] as const;
function CameraPanel({ game }: { game: Game }) {
  const [s, setS] = useState(game.cameraSettings), change = (next: typeof s) => { game.cameraSettings = next; setS(next); };
  return <fieldset class="camera"><legend>Máy quay</legend>{(Object.entries(CAMERA_RANGE) as [keyof typeof CAMERA_RANGE, (typeof CAMERA_RANGE)['fov']][]).map(([k, [min, max, step, name]]) => <label class="slider" key={k}><span>{name}</span><input type="range" min={min} max={max} step={step} value={s[k]} onInput={e => change({ ...s, [k]: Number(e.currentTarget.value) })} /></label>)}
    {FLAGS.map(([k, name]) => <label class="check" key={k}><input type="checkbox" checked={s[k]} onChange={e => change({ ...s, [k]: e.currentTarget.checked })} />{name}</label>)}<button onClick={() => change(DEFAULT_CAMERA)}>Đặt lại máy quay</button></fieldset>;
}

function Settings({ onReports, touch, game, api, id, onArrange, onLeave, onDeleted, onClose, onTaxi }: { api: Api; id: string; onClose: () => void; onTaxi: () => void; onArrange?: () => void; onReports: () => void; touch: boolean; game: Game; onLeave: () => void; onDeleted: () => void }) {
  const [mix, setMix] = useState(game.sound.mix), [volume, setVolume] = useState(game.sound.volume), [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, []);
  return <><QuickTravel game={game} api={api} id={id} onClose={onClose} onTaxi={onTaxi} />{touch && <ScreenChoices />}{touch && <Handling game={game} onArrange={onArrange} />}<Picture game={game} /><fieldset class="camera"><legend>Âm thanh</legend><p class="heard" role="status">{volume === 0 ? 'Âm lượng đang ở mức 0.' : game.sound.running ? 'Tiếng đang bật.' : 'Máy vừa ngắt tiếng của game, chạm màn hình một cái là có lại.'}<button onClick={() => game.sound.success()}>Nghe thử</button></p>{switchable() && <label class="check"><input type="checkbox" checked={loudAnyway()} onChange={e => hearAnyway(e.currentTarget.checked)} />Vẫn có tiếng khi iPhone gạt sang im lặng</label>}<label class="slider"><span>Âm lượng</span><output>{Math.round(volume * 100)}%</output><input type="range" min={0} max={1} step={0.05} value={volume} onInput={e => { const v = Number(e.currentTarget.value); setVolume(v); game.sound.volume = v; }} /></label>{([['music', 'Nhạc'], ['ambience', 'Tiếng thành phố, thời tiết'], ['effects', 'Bước chân, nút bấm']] as const).map(([k, name]) => <label class="slider" key={k}><span>{name}</span><output>{Math.round(mix[k] * 100)}%</output><input type="range" min={0} max={1} step={0.05} value={mix[k]} onInput={e => { const next = { ...mix, [k]: Number(e.currentTarget.value) }; setMix(next); game.sound.mix = next; }} /></label>)}</fieldset><CameraPanel game={game} /><fieldset class="camera legal-box"><legend>Quyền riêng tư &amp; An toàn</legend><p class="legal-note">Gặp hành vi xúc phạm, tin rác hoặc gian lận? Chạm vào thẻ người chơi để <b>Báo cáo</b> hoặc <b>Chặn</b> ngay trong game.</p><div class="legal-links"><a href="/privacy.html" target="_blank" rel="noopener noreferrer">Chính sách quyền riêng tư</a><a href="/terms.html" target="_blank" rel="noopener noreferrer">Điều khoản sử dụng &amp; Quy tắc cộng đồng</a><a href="/delete-account.html" target="_blank" rel="noopener noreferrer">Hướng dẫn xóa tài khoản (web)</a><a href="/credits.html" target="_blank" rel="noopener noreferrer">Nguồn mô hình và giấy phép</a></div></fieldset><Password api={api} /><DeleteAccount api={api} onDeleted={onDeleted} />{api.officer && <button onClick={onReports}>Báo cáo của người chơi</button>}<button onClick={onLeave}>Về màn hình chọn nhân vật</button></>;
}
