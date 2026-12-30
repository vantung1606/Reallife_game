import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { money, type Wallet } from '../net/api';
import { Feel } from './goods';
import { levelPart, useLevel } from './growth';
import { EMOTES } from './labels';
import { Icon } from './mobile/icons';
import { FillButton } from './mobile/screen-help';
import type { AppName } from './phone';
import { Sky } from './weather';
import { useLayer } from './window/window';
import { Art, Cloud } from './stage/art';

/** Compact readable currency label for game pills (full exact number lives in tooltip & Bank). */
export const shortCash = (cents: number) => {
  const v = cents / 100;
  if (v < 100_000) return Math.floor(v).toLocaleString('vi-VN');
  if (v < 1_000_000) return `${(v / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}N`;
  if (v < 1_000_000_000) return `${(v / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: v < 10_000_000 ? 2 : 1 })} tr`;
  return `${(v / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
};

export const shortGems = (n: number) => {
  if (n < 100_000) return n.toLocaleString('vi-VN');
  if (n < 1_000_000) return `${(n / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}N`;
  return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
};

/** Cute pinned-notepad icon matching Play Together style quests shortcut. */
export function QuestNoteIcon() {
  return (
    <svg class="qnote-svg" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="11" y="13" width="28" height="29" rx="4" transform="rotate(6 25 27)" fill="#d6c29d" />
      <rect x="9" y="10" width="29" height="30" rx="4" transform="rotate(-4 23 25)" fill="#fff8e6" stroke="#c8b08a" stroke-width="1.6" />
      <path d="M15 21h17M15 27h16M15 33h11" transform="rotate(-4 23 25)" stroke="#b3845a" stroke-width="2.6" stroke-linecap="round" />
      <circle cx="24" cy="10" r="4.6" fill="#df4336" stroke="#fff" stroke-width="1.4" />
      <circle cx="22.6" cy="8.6" r="1.3" fill="#ff9e93" />
    </svg>
  );
}

/** Faceted violet/magenta diamond game icon for the currency pill. */
export function GemPillIcon() {
  return (
    <svg class="curr-ic gem-ic" viewBox="0 0 28 28" aria-hidden="true">
      <polygon points="8,4 20,4 26,11 14,25 2,11" fill="#d86ef8" stroke="#64207c" stroke-width="1.6" stroke-linejoin="round" />
      <polygon points="8,4 20,4 17,11 11,11" fill="#f2b8ff" />
      <polygon points="2,11 11,11 14,25" fill="#b446df" />
      <polygon points="26,11 17,11 14,25" fill="#9a2cc4" />
      <polygon points="11,11 17,11 14,25" fill="#e597ff" />
    </svg>
  );
}

/** Crisp green banknote icon with gold star for RC currency pill. */
export function CashPillIcon() {
  return (
    <svg class="curr-ic cash-ic" viewBox="0 0 28 24" aria-hidden="true">
      <rect x="2" y="5" width="24" height="14" rx="3" transform="rotate(-8 14 12)" fill="#52b84a" stroke="#245d21" stroke-width="1.5" />
      <rect x="5" y="7.8" width="18" height="8.4" rx="1.6" transform="rotate(-8 14 12)" fill="#78d468" opacity="0.6" />
      <circle cx="14" cy="12" r="4.2" fill="#ffe156" stroke="#b98916" stroke-width="1" />
      <path d="M14 9.5l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z" fill="#c78d10" />
    </svg>
  );
}

/** Circular Avatar button (top-left on BOTH PC and mobile) opening compact character status popover. */
export function AvatarButton({ game, name, clock, place, online, state, wallet, bank, gems, onApp, onWardrobe }: {
  game: Game; name: string; clock: string; place: string; online: number; state: string;
  wallet: Wallet | null; bank: number | null; gems: number | null;
  onApp: (a: AppName) => void; onWardrobe: () => void;
}) {
  const level = useLevel(game), [face, setFace] = useState(''), [open, setOpen] = useState(false), [energy, setEnergy] = useState(100), [needs, setNeeds] = useState(game.needs);
  useEffect(() => {
    let live = true;
    void game.face().then(f => live && setFace(f));
    const off = [game.on('energy', setEnergy), game.on('needs', setNeeds)];
    return () => { live = false; off.forEach(f => f()); };
  }, []);
  useLayer('state', open, () => setOpen(false));
  const warn = energy < 20 || needs.some(n => n < 20);
  return <>
    <button
      type="button"
      class={`av-btn${warn ? ' warn-dot' : ''}`}
      aria-expanded={open}
      aria-label={`${name}, cấp ${level?.level ?? 1}. Thể lực ${Math.round(energy)}${warn ? ', có nhu cầu đang thấp' : ''}. Mở thông tin nhân vật`}
      title={`${name} · Cấp ${level?.level ?? 1} · Thể lực ${Math.round(energy)}`}
      onClick={() => setOpen(v => !v)}
    >
      <span class="av-ring">
        {face ? <img src={face} alt="" width={52} height={52} /> : <span class="av-fallback">{[...name.trim()][0]?.toUpperCase() || '?'}</span>}
        <svg class="av-xp" viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" r="20" />
          <circle class="full" cx="22" cy="22" r="20" pathLength={1} stroke-dasharray={`${level ? levelPart(level) : 0} 1`} />
        </svg>
      </span>
      <b class="av-lvl">{level?.level ?? 1}</b>
      {warn && <i class="av-alert" aria-hidden="true" />}
    </button>
    {open && <section class="plate av-pop" aria-label="Thông tin nhân vật">
      <button type="button" class="shut" aria-label="Đóng" onClick={() => setOpen(false)}><Icon name="close" /></button>
      <div class="av-pop-head">
        <span class="av-mini">{face ? <img src={face} alt="" width={40} height={40} /> : <Icon name="person" />}</span>
        <div>
          <b>{name}</b>
          <small><time>{clock}</time> <Sky game={game} /> {place || 'NOVA CITY'}</small>
        </div>
      </div>
      <div class={`av-en${energy < 20 ? ' low' : ''}`}>
        <span>Thể lực</span>
        <b>{Math.round(energy)}/100</b>
        <div class="meter"><i style={{ transform: `scaleX(${energy / 100})` }} /></div>
      </div>
      <Feel game={game} />
      <dl class="av-stats">
        <dt>Tiền mặt</dt><dd>{wallet ? money(wallet.balance) : '…'}</dd>
        {bank !== null && <><dt>Ngân hàng</dt><dd>{money(bank)}</dd></>}
        {gems !== null && <><dt>Kim cương</dt><dd>{gems.toLocaleString('vi-VN')}</dd></>}
        <dt>Trực tuyến</dt><dd>{state === 'online' ? `${online} người` : 'Đang nối lại'}</dd>
        {level && <><dt>Cấp {level.level}</dt><dd>{level.next === null ? `${level.xp} XP` : `${level.xp}/${level.next} XP`}</dd></>}
      </dl>
      <div class="av-pop-acts">
        <button type="button" class="primary" onClick={() => { setOpen(false); onApp('profile'); }}>Hồ sơ</button>
        <button type="button" onClick={() => { setOpen(false); onWardrobe(); }}>Tủ đồ</button>
        <button type="button" onClick={() => { setOpen(false); onApp('health'); }}>Sức khỏe</button>
        <button type="button" onClick={() => { setOpen(false); onApp('settings'); }}>Cài đặt</button>
      </div>
    </section>}
  </>;
}

/** Top-right cluster matching Image 4: Gem & RC pills above clean game icon buttons (no text navbar). */
export function TopRightBar({ wallet, gems, app, menuBadge, freshNotices, mobile, events, newcomer, onApp, onHelp }: {
  /** Presents and badges that can be taken. */ events: number; /** Shows the cloud with the book. */ newcomer: boolean;
  wallet: Wallet | null; gems: number | null; app: AppName | null;
  menuBadge: number; freshNotices: number; mobile: boolean;
  onApp: (a: AppName) => void;
  onHelp?: () => void;
}) {
  return <div class="tr-bar">
    <div class="curr-row">
      <button type="button" class="curr-pill" title="Kim cương — nhấn để xem nhiệm vụ tuần & đổi RC" aria-label={`Kim cương: ${gems ?? 0}`} onClick={() => onApp('gems')}>
        <GemPillIcon />
        <span>{gems === null ? '…' : shortGems(gems)}</span>
      </button>
      <button type="button" class="curr-pill" title={wallet ? `Tiền mặt: ${money(wallet.balance)} — nhấn để mở Ngân hàng` : 'Tiền mặt'} aria-label={wallet ? `Tiền mặt ${money(wallet.balance)}` : 'Tiền mặt'} onClick={() => onApp('bank')}>
        <CashPillIcon />
        <span>{wallet ? shortCash(wallet.balance) : '…'}</span>
      </button>
    </div>
    <div class="qicons" role="toolbar" aria-label="Lối tắt nhanh">
      {newcomer && <button type="button" class={`qicon qicon-guide${app === 'guidebook' ? ' on' : ''}`} title="Cẩm nang người mới" aria-label="Cẩm nang người mới" onClick={() => onApp('guidebook')}><Cloud size={42} book /></button>}
      <button type="button" class={`qicon qicon-event${app === 'events' ? ' on' : ''}${events ? ' call' : ''}`} title="Sự kiện và quà mỗi ngày" aria-label={events ? `Sự kiện, ${events} phần quà chờ nhận` : 'Sự kiện'} onClick={() => onApp('events')}><Art name="gift" size={42} />{events > 0 && <b class="badge">{Math.min(99, events)}</b>}</button>
      <button type="button" class={`qicon qicon-bag${app === 'bag' ? ' on' : ''}`} title="Túi đồ & Tủ đồ (I)" aria-label="Túi đồ và Tủ đồ" aria-expanded={app === 'bag'} onClick={() => onApp('bag')}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <path d="M12 13V10a6 6 0 0 1 12 0v3" fill="none" stroke="#6c3e12" stroke-width="2.6" stroke-linecap="round" />
          <rect x="7" y="12" width="22" height="19" rx="5.5" fill="#e59a4a" stroke="#6c3e12" stroke-width="1.8" />
          <rect x="7" y="12" width="22" height="8" rx="4" fill="#f3b664" />
          <rect x="14.5" y="18" width="7" height="5" rx="1.6" fill="#fff3d2" stroke="#854f1a" stroke-width="1.4" />
        </svg>
      </button>
      <button type="button" class={`qicon qicon-shop${app === 'shop' ? ' on' : ''}`} title="Cửa hàng" aria-label="Cửa hàng" aria-expanded={app === 'shop'} onClick={() => onApp('shop')}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <rect x="6" y="16" width="24" height="15" rx="2.5" fill="#fff7e6" stroke="#456b78" stroke-width="1.6" />
          <rect x="10" y="21" width="7" height="10" rx="1" fill="#3a7f8c" />
          <rect x="20" y="21" width="7" height="6" rx="1" fill="#9cd3e0" />
          <path d="M4 16l3-7h22l3 7z" fill="#d94f3d" stroke="#87281c" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M10.5 9l-1 7h5.2l.4-7zm10.2 0 .4 7h5.2l-1-7z" fill="#fff8eb" />
          <rect x="10" y="5" width="16" height="6" rx="2" fill="#cf3d2e" stroke="#87281c" stroke-width="1.2" />
          <text x="18" y="9.8" text-anchor="middle" fill="#fff" font-size="5.6" font-weight="800" font-family="sans-serif">SHOP</text>
        </svg>
      </button>
      <button type="button" class={`qicon qicon-menu${app === 'home' ? ' on' : ''}`} title="Menu & Điện thoại (P)" aria-label="Menu chức năng" aria-expanded={app === 'home'} onClick={() => onApp('home')}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="15.5" fill="#4f3d7a" stroke="#fff" stroke-width="2" />
          <rect x="10.5" y="10.5" width="6.2" height="6.2" rx="1.8" fill="#ffd878" />
          <rect x="19.3" y="10.5" width="6.2" height="6.2" rx="1.8" fill="#fff5e0" />
          <rect x="10.5" y="19.3" width="6.2" height="6.2" rx="1.8" fill="#fff5e0" />
          <rect x="19.3" y="19.3" width="6.2" height="6.2" rx="1.8" fill="#9fd9c4" />
        </svg>
        {menuBadge + freshNotices > 0 && <b class="badge">{Math.min(99, menuBadge + freshNotices)}</b>}
      </button>
      {!mobile && onHelp && <button type="button" class="qicon qicon-help" title="Cách điều khiển (?)" aria-label="Cách điều khiển" onClick={onHelp}>?</button>}
      {mobile && <FillButton><Icon name="full" /></FillButton>}
    </div>
  </div>;
}

/** Single floating action/emote icon button opening a compact 3x3 gesture picker (both PC & mobile). */
export function EmoteActionButton({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  return <div class="emote-fab" aria-label="Hành động và cử chỉ">
    {open && <div class="emotes-pop" role="menu">
      {EMOTES.map(([k, n], i) => (
        <button type="button" key={k} role="menuitem" onClick={() => { game.playEmote(k); setOpen(false); }}>
          <kbd>{i + 1}</kbd>
          <span>{n}</span>
        </button>
      ))}
    </div>}
    <button
      type="button"
      class={`emote-fab-btn${open ? ' on' : ''}`}
      aria-expanded={open}
      aria-label="Hành động & Cử chỉ"
      title="Hành động & Cử chỉ (phím 1–9)"
      onClick={() => setOpen(v => !v)}
    >
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="10.5" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M9.5 16.5c1.1 1.7 2.6 2.5 4.5 2.5s3.4-.8 4.5-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <circle cx="10.5" cy="11.5" r="1.4" fill="currentColor" />
        <circle cx="17.5" cy="11.5" r="1.4" fill="currentColor" />
      </svg>
    </button>
  </div>;
}

