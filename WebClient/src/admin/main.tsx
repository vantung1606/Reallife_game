import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './admin.css';
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AdminApi, type AdminMe } from './api';
import { gameClockText, ToastHost, type ToastItem } from './components';
import { Icon, type IconName } from './icons';
import { BuildingsPage } from './pages/BuildingsPage';
import { CityPage } from './pages/CityPage';
import { EconomyPage } from './pages/EconomyPage';
import { FarmPage } from './pages/FarmPage';
import { ServicesPage, TrafficPage, UtilitiesPage } from './pages/InfraPages';
import { OverviewPage } from './pages/OverviewPage';
import { ResidentsPage } from './pages/ResidentsPage';
import { EventsPage, PoliciesPage, SafetyPage } from './pages/SafetyEventPages';
import { AuditPage, PlayersPage, RolesPage, SettingsPage, SimulationPage } from './pages/SystemPages';
import { ZoningPage } from './pages/ZoningPage';

interface NavItem { id: string; label: string; icon: IconName; group: string; scope: string }

const NAV: NavItem[] = [
  { id: 'overview', label: 'Tổng quan', icon: 'dashboard', group: 'Điều hành', scope: 'overview.read' },
  { id: 'city', label: 'Quản lý thành phố', icon: 'city', group: 'Điều hành', scope: 'city.read' },
  { id: 'zoning', label: 'Quy hoạch đô thị', icon: 'map', group: 'Đô thị & Hạ tầng', scope: 'zoning.read' },
  { id: 'buildings', label: 'Công trình & hạ tầng', icon: 'building', group: 'Đô thị & Hạ tầng', scope: 'buildings.read' },
  { id: 'residents', label: 'Dân cư', icon: 'users', group: 'Xã hội & Kinh tế', scope: 'residents.read' },
  { id: 'economy', label: 'Kinh tế & tài chính', icon: 'wallet', group: 'Xã hội & Kinh tế', scope: 'economy.read' },
  { id: 'farm', label: 'Nông trại', icon: 'leaf', group: 'Xã hội & Kinh tế', scope: 'economy.read' },
  { id: 'traffic', label: 'Giao thông', icon: 'car', group: 'Hạ tầng kỹ thuật', scope: 'traffic.read' },
  { id: 'energy', label: 'Điện & năng lượng', icon: 'bolt', group: 'Hạ tầng kỹ thuật', scope: 'utilities.read' },
  { id: 'environment', label: 'Nước & môi trường', icon: 'drop', group: 'Hạ tầng kỹ thuật', scope: 'utilities.read' },
  { id: 'services', label: 'Dịch vụ công cộng', icon: 'heart', group: 'Dịch vụ & An ninh', scope: 'city.read' },
  { id: 'safety', label: 'An ninh & cứu hộ', icon: 'shield', group: 'Dịch vụ & An ninh', scope: 'safety.read' },
  { id: 'policies', label: 'Chính sách & luật', icon: 'scale', group: 'Dịch vụ & An ninh', scope: 'safety.read' },
  { id: 'events', label: 'Sự kiện & thiên tai', icon: 'calendar', group: 'Vận hành', scope: 'events.read' },
  { id: 'simulation', label: 'Thời gian & mô phỏng', icon: 'clock', group: 'Vận hành', scope: 'simulation.read' },
  { id: 'players', label: 'Người chơi & tài khoản', icon: 'user', group: 'Hệ thống', scope: 'players.read' },
  { id: 'audit', label: 'Nhật ký hệ thống', icon: 'list', group: 'Hệ thống', scope: 'audit.read' },
  { id: 'roles', label: 'Phân quyền Admin', icon: 'lock', group: 'Hệ thống', scope: 'audit.read' },
  { id: 'settings', label: 'Cài đặt hệ thống', icon: 'settings', group: 'Hệ thống', scope: 'settings.read' }
];

const GROUPS = ['Điều hành', 'Đô thị & Hạ tầng', 'Xã hội & Kinh tế', 'Hạ tầng kỹ thuật', 'Dịch vụ & An ninh', 'Vận hành', 'Hệ thống'];

function App() {
  const api = useMemo(() => new AdminApi(), []);
  const [authState, setAuthState] = useState<'boot' | 'login' | 'forbidden' | 'ready'>('boot');
  const [me, setMe] = useState<AdminMe | null>(null);
  const [loginId, setLoginId] = useState('');
  const [loginPw, setLoginPw] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState(() => location.hash.replace(/^#\/?/, '') || 'overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('realm.admin.theme') === 'dark' ? 'dark' : 'light'));
  const [now, setNow] = useState(() => new Date());
  const [alerts, setAlerts] = useState<any[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(1);

  const toast = (tone: 'info' | 'success' | 'error', text: string) => {
    const id = toastId.current++;
    setToasts(list => [...list, { id, tone, text }]);
    setTimeout(() => setToasts(list => list.filter(x => x.id !== id)), 4500);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('realm.admin.theme', theme);
  }, [theme]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onHash = () => setTab(location.hash.replace(/^#\/?/, '') || 'overview');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.querySelector('.adm-nav-btn.active')?.scrollIntoView({ block: 'nearest' });
  }, [tab]);

  async function loadMe() {
    try {
      const info = await api.get<AdminMe>('/me');
      setMe(info);
      setAuthState('ready');
    } catch (e: any) {
      if (e.status === 403) setAuthState('forbidden');
      else setAuthState('login');
    }
  }

  useEffect(() => {
    api.onSignedOut = () => { setMe(null); setAuthState('login'); };
    api.resume().then(ok => {
      if (ok) return loadMe();
      setAuthState('login');
    }).catch(() => setAuthState('login'));
  }, []);

  function go(next: string) {
    setTab(next);
    location.hash = `#/${next}`;
    setMobileOpen(false);
    setBellOpen(false);
    setSearchFocus(false);
    setSearchQ('');
  }

  async function handleLogin(e: Event) {
    e.preventDefault();
    setLoginBusy(true); setLoginErr('');
    try {
      await api.login(loginId.trim(), loginPw);
      setLoginPw('');
      await loadMe();
    } catch (ex: any) {
      setLoginErr(ex.message ?? 'Đăng nhập thất bại.');
    } finally {
      setLoginBusy(false);
    }
  }

  if (authState === 'boot') {
    return (
      <div class="adm-auth-wrap">
        <div class="adm-auth-card" style="text-align:center;justify-items:center;">
          <div class="adm-spin" />
          <div style="font-size:13px;color:var(--muted);">Đang kiểm tra phiên đăng nhập quản trị...</div>
        </div>
      </div>
    );
  }

  if (authState === 'forbidden') {
    return (
      <div class="adm-auth-wrap">
        <div class="adm-auth-card">
          <div class="adm-auth-brand">
            <div class="adm-logo" style="background:var(--danger);">!</div>
            <div><h1>Không đủ quyền truy cập</h1><small>City Admin — REALM</small></div>
          </div>
          <p style="font-size:13px;color:var(--text-2);">Tài khoản hiện tại không có vai trò quản trị (`admin`, `super_admin`, `city_admin`, `moderator`, ...).</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a href="/" class="adm-btn">Quay lại game</a>
            <button class="adm-btn primary" onClick={async () => { await api.logout(); setAuthState('login'); }}>Đăng nhập tài khoản khác</button>
          </div>
        </div>
      </div>
    );
  }

  if (authState === 'login' || !me) {
    return (
      <div class="adm-auth-wrap">
        <form class="adm-auth-card" onSubmit={handleLogin}>
          <div class="adm-auth-brand">
            <div class="adm-logo">N</div>
            <div><h1>REALM City Admin</h1><small>Trung tâm điều hành & quản trị thành phố</small></div>
          </div>
          {loginErr && <div class="adm-banner danger" style="margin:0;"><Icon name="alert" size={16} /><div>{loginErr}</div></div>}
          <div class="adm-field">
            <label for="adm-login-id">Tên đăng nhập hoặc Email</label>
            <input id="adm-login-id" class="adm-input" autoComplete="username" value={loginId} onInput={e => setLoginId((e.target as HTMLInputElement).value)} placeholder="admin" required />
          </div>
          <div class="adm-field">
            <label for="adm-login-pw">Mật khẩu</label>
            <input id="adm-login-pw" type="password" class="adm-input" autoComplete="current-password" value={loginPw} onInput={e => setLoginPw((e.target as HTMLInputElement).value)} placeholder="••••••••" required />
          </div>
          <button type="submit" class="adm-btn primary" disabled={loginBusy} style="min-height:46px;">
            {loginBusy ? 'Đang xác thực...' : 'Đăng nhập quản trị'}
          </button>
          <div class="adm-auth-foot">
            <span>Xác thực JWT &amp; RBAC Backend</span>
            <a href="/">← Về giao diện game</a>
          </div>
        </form>
      </div>
    );
  }

  const has = (scope: string) => me.scopes.includes(scope);
  const visibleNav = NAV.filter(n => has(n.scope));
  const current = visibleNav.find(n => n.id === tab) ?? visibleNav[0];
  const activeId = current?.id ?? 'overview';
  const gameMin = (now.getTime() / 1000) * 0.5;
  const searchHits = searchQ.trim()
    ? visibleNav.filter(n => n.label.toLowerCase().includes(searchQ.trim().toLowerCase()))
    : [];

  return (
    <div class="adm-shell">
      <div class={`adm-backdrop ${mobileOpen ? 'open' : ''}`} onClick={() => setMobileOpen(false)} />

      <aside class={`adm-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div class="adm-brand">
          <div class="adm-logo">N</div>
          <div class="adm-brand-text">
            <b>City Admin</b>
            <small>{me.city.code} · Control Center</small>
          </div>
        </div>

        <nav class="adm-nav" aria-label="Điều hướng quản trị">
          {GROUPS.map(g => {
            const items = visibleNav.filter(n => n.group === g);
            if (items.length === 0) return null;
            return (
              <div class="adm-nav-group" key={g}>
                <div class="adm-nav-label">{g}</div>
                {items.map(n => (
                  <button
                    key={n.id}
                    class={`adm-nav-btn ${activeId === n.id ? 'active' : ''}`}
                    aria-current={activeId === n.id ? 'page' : undefined}
                    title={n.label}
                    onClick={() => go(n.id)}
                  >
                    <Icon name={n.icon} size={18} />
                    <span>{n.label}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </nav>

        <div class="adm-sb-foot">
          <a href="/"><Icon name="gamepad" size={18} /><span>Vào game 3D</span></a>
          <button class="adm-collapse-btn" onClick={() => setCollapsed(c => !c)} title="Thu gọn thanh bên">
            <Icon name="collapse" size={18} />
            <span>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
          </button>
        </div>
      </aside>

      <div class="adm-main">
        <header class="adm-header">
          <div class="adm-h-left">
            <button class="adm-icon-btn adm-menu-toggle" onClick={() => setMobileOpen(o => !o)} aria-label="Mở menu" aria-expanded={mobileOpen}>
              <Icon name="menu" size={18} />
            </button>
            <div class="adm-h-city">
              <div class="adm-h-city-top">
                <span class="adm-live-dot" title="Hệ thống đang hoạt động" />
                <b>{me.city.name}</b>
                <span class="adm-code-pill">{me.city.code}</span>
              </div>
              <div class="adm-h-clocks">
                <span class="num">Game: <b>{gameClockText(gameMin)}</b></span>
                <span>·</span>
                <span class="num">Thực: {now.toLocaleTimeString('vi-VN')}</span>
              </div>
            </div>
          </div>

          <div class="adm-h-right">
            <div class="adm-search">
              <Icon name="search" size={16} />
              <input
                placeholder="Tìm module nhanh..."
                value={searchQ}
                onFocus={() => setSearchFocus(true)}
                onBlur={() => setTimeout(() => setSearchFocus(false), 160)}
                onInput={e => setSearchQ((e.target as HTMLInputElement).value)}
              />
              {searchFocus && searchQ.trim() && (
                <div class="adm-search-pop">
                  {searchHits.length === 0 ? (
                    <div style="padding:10px;font-size:12px;color:var(--muted);">Không thấy module phù hợp.</div>
                  ) : searchHits.map(h => (
                    <button key={h.id} onClick={() => go(h.id)}>
                      <span>{h.label}</span>
                      <small style="color:var(--muted);">{h.group}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style="position:relative;">
              <button class="adm-icon-btn" onClick={() => setBellOpen(o => !o)} aria-label="Thông báo hệ thống">
                <Icon name="bell" size={18} />
                {alerts.length > 0 && <span class="adm-badge-dot">{Math.min(99, alerts.length)}</span>}
              </button>
              {bellOpen && (
                <div class="adm-bell-pop">
                  <div class="adm-card-head" style="padding:10px 14px;">
                    <h3>Cảnh báo hệ thống ({alerts.length})</h3>
                  </div>
                  {alerts.length === 0 ? (
                    <div style="padding:16px;font-size:12px;color:var(--muted);text-align:center;">Không có cảnh báo nào.</div>
                  ) : alerts.slice(0, 8).map(a => (
                    <div class="adm-alert-item" key={a.id} style="cursor:pointer;" onClick={() => go(a.module)}>
                      <div><b>{a.title}</b><p>{a.detail}</p></div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button class="adm-icon-btn" onClick={() => setTheme(t => (t === 'light' ? 'dark' : 'light'))} aria-label="Chuyển sáng/tối">
              <Icon name={theme === 'light' ? 'moon' : 'sun'} size={18} />
            </button>

            <div class="adm-user-chip">
              <div class="adm-avatar">{me.account.username.slice(0, 1).toUpperCase()}</div>
              <div class="adm-user-meta">
                <b>{me.account.displayName || me.account.username}</b>
                <small>{me.roles[0] ?? 'admin'}</small>
              </div>
              <button class="adm-btn ghost sm adm-logout-btn" title="Đăng xuất" aria-label="Đăng xuất" onClick={async () => { await api.logout(); setMe(null); setAuthState('login'); }}>
                <Icon name="logout" size={16} />
              </button>
            </div>
          </div>
        </header>

        <main class="adm-content">
          <div class="adm-breadcrumb">
            <span>City Admin</span>
            <span>/</span>
            <span>{current?.group}</span>
            <span>/</span>
            <b>{current?.label}</b>
          </div>

          {activeId === 'overview' && <OverviewPage api={api} onGo={go} onAlerts={setAlerts} />}
          {activeId === 'city' && <CityPage api={api} canWrite={has('city.write')} canRaise={has('utilities.write')} onToast={toast} onCityRenamed={(name, code) => setMe(m => m ? { ...m, city: { name, code } } : m)} />}
          {activeId === 'zoning' && <ZoningPage api={api} canWrite={has('zoning.write')} onToast={toast} />}
          {activeId === 'buildings' && <BuildingsPage api={api} />}
          {activeId === 'farm' && <FarmPage api={api} canWrite={has('economy.write')} onToast={toast} />}
          {activeId === 'residents' && <ResidentsPage api={api} />}
          {activeId === 'economy' && <EconomyPage api={api} canWrite={has('economy.write')} canTreasury={has('treasury.adjust')} onToast={toast} />}
          {activeId === 'traffic' && <TrafficPage api={api} />}
          {activeId === 'energy' && <UtilitiesPage api={api} mode="energy" canRaise={has('utilities.write')} onToast={toast} />}
          {activeId === 'environment' && <UtilitiesPage api={api} mode="environment" canRaise={has('utilities.write')} onToast={toast} />}
          {activeId === 'services' && <ServicesPage api={api} />}
          {activeId === 'safety' && <SafetyPage api={api} canWrite={has('safety.write')} onToast={toast} />}
          {activeId === 'policies' && <PoliciesPage api={api} canSafetyWrite={has('safety.write')} canCityWrite={has('city.write')} onToast={toast} />}
          {activeId === 'events' && <EventsPage api={api} canWrite={has('events.write')} onToast={toast} />}
          {activeId === 'simulation' && <SimulationPage api={api} canWrite={has('simulation.write')} onToast={toast} />}
          {activeId === 'players' && <PlayersPage api={api} canWrite={has('players.write')} canRoles={has('roles.manage')} onToast={toast} />}
          {activeId === 'audit' && <AuditPage api={api} />}
          {activeId === 'roles' && <RolesPage api={api} />}
          {activeId === 'settings' && <SettingsPage api={api} canWrite={has('settings.write')} onToast={toast} />}
        </main>
      </div>

      <ToastHost items={toasts} onDismiss={id => setToasts(list => list.filter(x => x.id !== id))} />
    </div>
  );
}

render(<App />, document.getElementById('admin-root')!);

