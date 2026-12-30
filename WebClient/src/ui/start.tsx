import { useState } from 'preact/hooks';
import type { Api, CharacterSummary } from '../net/api';
import { outer } from './mobile/outer';
import { Art, Age, Cloud } from './stage/art';
import { fullScreen, installAndroid } from './mobile/screen';

type View = 'login' | 'register' | 'forgot' | 'reset';

function BrandHead({ subtitle }: { subtitle: string }) {
  return <header class="sign-brand">
    <div class="sign-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32"><path d="M5 26V13l6-3.5V26zm8 0V6l7 4.2V26zm9 0V14.5l5 2.5V26z" /></svg>
    </div>
    <div>
      <h1>REALM</h1>
      <p class="city">{subtitle}</p>
    </div>
    <Age />
  </header>;
}

function LegalFooter() {
  return <footer class="sign-legal" aria-label="Thông tin pháp lý và bảo vệ người chơi">
    <div class="sign-legal-links">
      <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Quyền riêng tư</a>
      <span aria-hidden="true">·</span>
      <a href="/terms.html" target="_blank" rel="noopener noreferrer">Điều khoản &amp; Cộng đồng</a>
      <span aria-hidden="true">·</span>
      <a href="/delete-account.html" target="_blank" rel="noopener noreferrer">Xóa tài khoản</a>
    </div>
    <p>Dành cho người từ 13 tuổi · Hỗ trợ: support@realm.uno</p>
  </footer>;
}

function PasswordInput({ name, autoComplete, minLength, placeholder }: { name: string; autoComplete: string; minLength?: number; placeholder?: string }) {
  const [show, setShow] = useState(false);
  const common = { name, autocomplete: autoComplete, minLength, placeholder, required: true as const };
  return <div class="pass-wrap">{show ? <input type="text" {...common} /> : <input type="password" {...common} />}<button type="button" class="pass-toggle" aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={show} onClick={() => setShow(s => !s)}>{show ? 'Ẩn' : 'Hiện'}</button></div>;
}

function HeroShowcase() {
  return <aside class="sign-hero" aria-label="Giới thiệu REALM">
    <div class="sign-hero-top">
      <Cloud size={72} />
      <div class="sign-hero-copy">
        <p class="sign-kicker">Game đời sống 3D tiếng Việt · Miễn phí trên web</p>
        <h2>Sống, xây nhà &amp; vui chơi cùng bạn bè</h2>
      </div>
    </div>
    <figure class="sign-shot">
      <img src="/share.jpg" width={1200} height={630} alt="Thành phố NOVA với những tòa nhà kẹo pastel tươi sáng" decoding="async" />
    </figure>
    <ul class="sign-features">
      <li><Art name="house" size={30} /><span><b>Xây nhà 3D</b><small>Thiết kế 4 tầng</small></span></li>
      <li><Art name="car" size={30} /><span><b>Đua xe &amp; Bi-a</b><small>Chơi online ngay</small></span></li>
      <li><Art name="music" size={30} /><span><b>Kết bạn &amp; Sự kiện</b><small>Lễ hội, nông trại</small></span></li>
    </ul>
  </aside>;
}

export function SignIn({ api, onDone, notice = '' }: { api: Api; onDone: () => void; notice?: string }) {
  const [view, setView] = useState<View>('login'), [error, setError] = useState(''), [note, setNote] = useState(notice), [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false), [ageOk, setAgeOk] = useState(false);
  const go = (v: View) => { setView(v); setError(''); if (v !== 'login') setNote(''); };
  const submit = async (e: Event) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement), v = (k: string) => String(f.get(k) ?? '').trim(), password = String(f.get('password') ?? '');
    setError(''); setNote('');
    if ((view === 'register' || view === 'reset') && password !== String(f.get('repeat') ?? '')) { setError('Hai mật khẩu không giống nhau.'); return; }
    if (view === 'register' && (!ageOk || !agreed)) { setError('Vui lòng xác nhận độ tuổi và đồng ý Điều khoản & Chính sách quyền riêng tư.'); return; }
    setBusy(true);
    try {
      if (view === 'login') { await api.login(v('identifier'), password); onDone(); }
      else if (view === 'register') { await api.register(v('username'), v('email'), password); onDone(); }
      else if (view === 'forgot') { await api.forgotPassword(v('email')); go('reset'); setNote('Nếu email này có tài khoản, mã đặt lại đã được gửi.'); }
      else { await api.resetPassword(v('token'), password); go('login'); setNote('Đã đổi mật khẩu. Hãy đăng nhập lại.'); }
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  return <main class="sign-shell has-hero">
    <div class="sign-layout">
      <section class="sign sign-card" aria-label="Đăng nhập REALM">
        <BrandHead subtitle="Thành phố NOVA" />
        <p class="sign-mobile-pitch">Game đời sống 3D tiếng Việt · Xây nhà, đua xe, bi-a &amp; kết bạn miễn phí ngay trên web.</p>
        {(view === 'login' || view === 'register') && <div class="sign-tabs" role="tablist" aria-label="Chế độ tài khoản">
          <button type="button" role="tab" aria-selected={view === 'login'} onClick={() => go('login')}>Đăng nhập</button>
          <button type="button" role="tab" aria-selected={view === 'register'} onClick={() => go('register')}>Đăng ký</button>
        </div>}
        <form onSubmit={submit} key={view}>
          {view === 'login' && <><label>Tài khoản hoặc email<input name="identifier" autocomplete="username" placeholder="Tên đăng nhập hoặc email" required /></label><label>Mật khẩu<PasswordInput name="password" autoComplete="current-password" placeholder="Nhập mật khẩu" /></label></>}
          {view === 'register' && <><label>Tên đăng nhập<input name="username" autocomplete="username" placeholder="minh_nova" pattern="[A-Za-z0-9_]{3,24}" title="3-24 chữ không dấu, số hoặc gạch dưới" required /></label><label>Email<input name="email" type="email" autocomplete="email" placeholder="ban@email.com" required /></label></>}
          {view === 'forgot' && <><p class="sign-desc">Nhập email đã đăng ký để nhận mã đặt lại mật khẩu.</p><label>Email của tài khoản<input name="email" type="email" autocomplete="email" placeholder="ban@email.com" required /></label></>}
          {view === 'reset' && <label>Mã trong email<input name="token" autocomplete="one-time-code" placeholder="Nhập mã đặt lại" required /></label>}
          {(view === 'register' || view === 'reset') && <><label>Mật khẩu (≥10 ký tự)<PasswordInput name="password" autoComplete="new-password" minLength={10} placeholder="Ít nhất 10 ký tự" /></label><label>Nhập lại mật khẩu<PasswordInput name="repeat" autoComplete="new-password" placeholder="Nhập lại mật khẩu" /></label></>}
          {view === 'register' && <div class="sign-consent">
            <label class="consent-row"><input type="checkbox" checked={ageOk} onChange={e => setAgeOk(e.currentTarget.checked)} /><span>Tôi xác nhận đủ <strong>13 tuổi trở lên</strong> (dưới 18 tuổi có sự đồng ý của phụ huynh/người giám hộ).</span></label>
            <label class="consent-row"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.currentTarget.checked)} /><span>Tôi đồng ý với <a href="/terms.html" target="_blank" rel="noopener noreferrer">Điều khoản &amp; Quy tắc cộng đồng</a> và <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Chính sách quyền riêng tư</a>.</span></label>
          </div>}
          {note && <p class="note sign-alert" role="status">{note}</p>}
          {error && <p class="error sign-alert" role="alert">{error}</p>}
          <button class="primary sign-submit" disabled={busy || (view === 'register' && (!agreed || !ageOk))}>{{ login: 'Vào thành phố', register: 'Tạo tài khoản', forgot: 'Gửi mã đặt lại', reset: 'Đổi mật khẩu' }[view]}</button>
        </form>
        <nav class="sign-aux" aria-label="Tác vụ tài khoản">
          {view === 'login' && <button type="button" onClick={() => go('forgot')}>Quên mật khẩu?</button>}
          {(view === 'forgot' || view === 'reset') && <button type="button" onClick={() => go('login')}>Quay lại đăng nhập</button>}
        </nav>
        {!fullScreen.installed && <div class="install" data-screen><button type="button" onClick={() => outer.location.assign('/iphone')}>Tải về iPhone</button><button type="button" onClick={() => void installAndroid()}>Tải về Android</button></div>}
        <LegalFooter />
      </section>
      <HeroShowcase />
    </div>
  </main>;
}

/** The first thing a new player reads. */
export function Welcome({ ready, onStart }: { ready: boolean; onStart: () => void }) {
  return <main class="sign-shell">
    <section class="sign sign-card">
      <BrandHead subtitle="Chào mừng đến NOVA" />
      <p class="sign-desc">Bạn bắt đầu như mọi người ở đây: một mảnh đất nhỏ, một căn nhà đơn sơ và một ít tiền trong ví.</p>
      <p class="sign-desc">Đi làm, để dành, sửa nhà, kết bạn. Bạn sẽ sống thế nào là do bạn chọn.</p>
      <button class="primary sign-submit" disabled={!ready} onClick={onStart}>{ready ? 'Tạo nhân vật' : 'Đang dựng thành phố…'}</button>
      <LegalFooter />
    </section>
  </main>;
}

const AVATAR_TONE: Record<CharacterSummary['displayGender'], string> = { female: 'tone-f', male: 'tone-m', unspecified: 'tone-u' };

export function Choose({ list, max, onPick, onNew, onLogout, busy, hasNews = false, onOpenNews }: { list: CharacterSummary[]; max: number; busy: boolean; hasNews?: boolean; onOpenNews?: () => void; onPick: (c: CharacterSummary) => void; onNew: () => void; onLogout: () => void }) {
  return <main class="sign-shell">
    <section class="sign sign-card" aria-label="Chọn nhân vật">
      <BrandHead subtitle="Bạn là ai hôm nay?" />
      <div class="choose-meta">
        <span>Nhân vật của bạn ({list.length}/{max})</span>
        {busy && <span class="choose-loading">Đang chuẩn bị thành phố…</span>}
      </div>
      <ul class="people">
        {list.map(c => <li key={c.id}>
          <button disabled={busy} onClick={() => onPick(c)}>
            <i class={`person-av ${AVATAR_TONE[c.displayGender]}`} aria-hidden="true">{[...c.name.trim()][0]?.toUpperCase() || '?'}</i>
            <span class="person-info"><b>{c.name}</b><small>{c.age} tuổi</small></span>
            <svg class="person-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </li>)}
      </ul>
      {list.length < max && <button class="primary sign-submit" disabled={busy} onClick={onNew}>Tạo nhân vật mới</button>}
      <nav class="choose-aux" aria-label="Tùy chọn khác">
        {onOpenNews && <button type="button" class="news-chip" onClick={onOpenNews}>{hasNews && <i class="dot-new" aria-hidden="true" />}Có gì mới</button>}
        <button type="button" onClick={onLogout}>Đăng xuất</button>
      </nav>
      <LegalFooter />
    </section>
  </main>;
}
