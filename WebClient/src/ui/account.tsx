import { useEffect, useState } from 'preact/hooks';
import type { Api, Complaint } from '../net/api';
import { REASONS } from './social';
import { Loading } from './window/states';

/** A new password for one's own account. */
export function Password({ api }: { api: Api }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  const save = async (e: SubmitEvent) => {
    e.preventDefault(); const form = e.currentTarget as HTMLFormElement, v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value; setError('');
    if (v('next') !== v('repeat')) { setError('Hai lần nhập mật khẩu mới chưa giống nhau.'); return; } if (v('next') === v('current')) { setError('Mật khẩu mới phải khác mật khẩu cũ.'); return; }
    setBusy(true); try { await api.changePassword(v('current'), v('next')); setOpen(false); setDone(true); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  if (!open) return <fieldset class="camera"><legend>Tài khoản</legend>{done && <p role="status">Đã đổi mật khẩu. Các máy khác phải đăng nhập lại.</p>}<button onClick={() => { setDone(false); setOpen(true); }}>Đổi mật khẩu</button></fieldset>;
  return <fieldset class="camera"><legend>Đổi mật khẩu</legend><form class="secret" onSubmit={save}>
    <label>Mật khẩu hiện tại<input name="current" type="password" autocomplete="current-password" required /></label>
    <label>Mật khẩu mới (ít nhất 10 ký tự)<input name="next" type="password" autocomplete="new-password" minLength={10} required /></label>
    <label>Nhập lại mật khẩu mới<input name="repeat" type="password" autocomplete="new-password" required /></label>
    {error && <p class="error" role="alert">{error}</p>}
    <div class="row"><button class="primary" disabled={busy}>Lưu mật khẩu</button><button type="button" onClick={() => { setOpen(false); setError(''); }}>Thôi</button></div>
  </form></fieldset>;
}

/** Reports about players, for those who look after the city. */
export function Complaints({ api }: { api: Api }) {
  const [list, setList] = useState<Complaint[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const load = () => api.reports().then(setList, e => setError((e as Error).message)); useEffect(() => { void load(); }, []);
  const close = async (r: Complaint, justified: boolean) => { setBusy(r.id); setError(''); try { await api.closeReport(r.id, justified); } catch (e) { setError((e as Error).message); } await load(); setBusy(''); };
  return <>{error && <p class="error" role="alert">{error}</p>}{!list ? !error && <Loading /> : !list.length ? <p>Không có báo cáo nào đang chờ.</p> : <ul class="rows">{list.map(r => <li key={r.id}>
    <span>{r.reported}<small>{REASONS.find(q => q[0] === r.category)?.[1] ?? r.category}{r.total > 1 && `, đã bị báo ${r.total} lần`}</small>{r.reason && <small>“{r.reason}”</small>}<small>{r.reporter} báo lúc {new Date(r.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</small></span>
    <span class="row"><button disabled={!!busy} onClick={() => void close(r, true)}>Đúng</button><button disabled={!!busy} onClick={() => void close(r, false)}>Bỏ qua</button></span>
  </li>)}</ul>}</>;
}
