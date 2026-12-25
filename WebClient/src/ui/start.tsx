import { useState } from 'preact/hooks';
import type { Api, CharacterSummary } from '../net/api';

type View = 'login' | 'register' | 'forgot' | 'reset';
export function SignIn({ api, onDone }: { api: Api; onDone: () => void }) {
  const [view, setView] = useState<View>('login'), [error, setError] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const go = (v: View) => { setView(v); setError(''); };
  const submit = async (e: Event) => {
    e.preventDefault(); const f = new FormData(e.currentTarget as HTMLFormElement), v = (k: string) => String(f.get(k) ?? '').trim(), password = String(f.get('password') ?? ''); setError(''); setNote('');
    if ((view === 'register' || view === 'reset') && password !== String(f.get('repeat') ?? '')) { setError('Hai mật khẩu không giống nhau.'); return; }
    setBusy(true);
    try {
      if (view === 'login') { await api.login(v('identifier'), password); onDone(); } else if (view === 'register') { await api.register(v('username'), v('email'), password); onDone(); }
      else if (view === 'forgot') { await api.forgotPassword(v('email')); go('reset'); setNote('Nếu email này có tài khoản, mã đặt lại đã được gửi.'); } else { await api.resetPassword(v('token'), password); go('login'); setNote('Đã đổi mật khẩu. Hãy đăng nhập lại.'); }
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  return <main class="sign">
    <h1>REALM</h1><p class="city">Thành phố NOVA</p>
    <form onSubmit={submit} key={view}>
      {view === 'login' && <><label>Tên đăng nhập hoặc email<input name="identifier" autocomplete="username" required autofocus /></label><label>Mật khẩu<input name="password" type="password" autocomplete="current-password" required /></label></>}
      {view === 'register' && <><label>Tên đăng nhập<input name="username" autocomplete="username" pattern="[A-Za-z0-9_]{3,24}" title="3-24 chữ không dấu, số hoặc gạch dưới" required autofocus /></label><label>Email<input name="email" type="email" autocomplete="email" required /></label></>}
      {view === 'forgot' && <label>Email của tài khoản<input name="email" type="email" autocomplete="email" required autofocus /></label>}
      {view === 'reset' && <label>Mã trong email<input name="token" autocomplete="one-time-code" required autofocus /></label>}
      {(view === 'register' || view === 'reset') && <><label>Mật khẩu mới (ít nhất 10 ký tự)<input name="password" type="password" autocomplete="new-password" minLength={10} required /></label><label>Nhập lại mật khẩu<input name="repeat" type="password" autocomplete="new-password" required /></label></>}
      {note && <p class="note" role="status">{note}</p>}{error && <p class="error" role="alert">{error}</p>}
      <button class="primary" disabled={busy}>{{ login: 'Vào thành phố', register: 'Tạo tài khoản', forgot: 'Gửi mã', reset: 'Đổi mật khẩu' }[view]}</button>
    </form>
    <nav>{view !== 'login' && <button onClick={() => go('login')}>Đã có tài khoản</button>}{view !== 'register' && <button onClick={() => go('register')}>Tạo tài khoản mới</button>}{view === 'login' && <button onClick={() => go('forgot')}>Quên mật khẩu</button>}</nav>
  </main>;
}
/** The first thing a new player reads. */
export function Welcome({ ready, onStart }: { ready: boolean; onStart: () => void }) {
  return <main class="sign"><h1>REALM</h1><p class="city">Chào mừng đến thành phố NOVA</p><p>Bạn bắt đầu như mọi người ở đây: một mảnh đất nhỏ, một căn nhà đơn sơ và một ít tiền trong ví.</p><p>Đi làm, để dành, sửa nhà, kết bạn. Bạn sẽ sống thế nào là do bạn chọn.</p><button class="primary" disabled={!ready} onClick={onStart}>{ready ? 'Tạo nhân vật' : 'Đang dựng thành phố…'}</button></main>;
}
export function Choose({ list, max, onPick, onNew, onLogout, busy }: { list: CharacterSummary[]; max: number; busy: boolean; onPick: (c: CharacterSummary) => void; onNew: () => void; onLogout: () => void }) {
  return <main class="sign"><h1>REALM</h1><p class="city">Bạn là ai hôm nay?</p><ul class="people">{list.map(c => <li key={c.id}><button disabled={busy} onClick={() => onPick(c)}><b>{c.name}</b><span>{c.age} tuổi</span></button></li>)}</ul>{list.length < max && <button class="primary" disabled={busy} onClick={onNew}>Tạo nhân vật mới</button>}<nav><button onClick={onLogout}>Đăng xuất</button></nav></main>;
}
