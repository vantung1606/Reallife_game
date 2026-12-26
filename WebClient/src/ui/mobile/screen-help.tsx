import { useState } from 'preact/hooks';
import { useLandscape } from './layout';
import { fullScreen, useFullScreen } from './screen';

const KEY = 'realm.screen.told', told = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };
const Steps = () => <>Bấm nút <b>Chia sẻ</b> của trình duyệt, chọn <b>Thêm vào MH chính</b>, rồi mở REALM từ biểu tượng mới.</>;
/** For phones where a page cannot hide the address bar by itself: how to get rid of it. Shown until closed once. */
export function ScreenHelp() {
  const s = useFullScreen(), [seen, setSeen] = useState(told()); if (!s.touch || s.able || s.installed || seen) return null;
  return <aside class="screen-help" role="note"><p><b>Chơi toàn màn hình</b>{s.iphone ? <Steps /> : 'Trình duyệt này không cho ẩn thanh địa chỉ. Hãy mở trang bằng Chrome.'}</p><button onClick={() => { try { localStorage.setItem(KEY, '1'); } catch { /* shown again next time */ } setSeen('1'); }}>Đã hiểu</button></aside>;
}
/** The player's choices about the screen, in the settings. */
export function ScreenChoices() {
  const s = useFullScreen(), wide = useLandscape(), c = s.choice;
  return <fieldset class="camera" data-screen><legend>Màn hình</legend>
    {s.installed ? <p>REALM đang mở từ biểu tượng riêng nên không có thanh địa chỉ.</p> : s.able ? <label class="check"><input type="checkbox" checked={s.full} onChange={e => { const on = e.currentTarget.checked; s.choice = { ...c, full: on }; void (on ? s.enter() : s.leave()); }} />Toàn màn hình, ẩn thanh địa chỉ</label> : <p>{s.iphone ? <Steps /> : 'Trình duyệt này không cho ẩn thanh địa chỉ. Hãy mở trang bằng Chrome.'}</p>}
    {(s.able || s.installed) && !s.iphone && <label class="check"><input type="checkbox" checked={c.lying} onChange={e => { s.choice = { ...c, lying: e.currentTarget.checked }; }} />Tự xoay ngang khi chơi</label>}
    {!wide && (s.iphone || !c.lying) && <p>Xoay ngang điện thoại để nhìn thành phố rộng hơn.</p>}</fieldset>;
}
/** Brings the whole screen back after it was closed. */
export function FillButton({ children }: { children: preact.ComponentChildren }) { const s = useFullScreen(); return s.touch && s.able && !s.installed && !s.full ? <button class="gear fill" data-screen aria-label="Toàn màn hình" onClick={() => void fullScreen.enter()}>{children}</button> : null; }
