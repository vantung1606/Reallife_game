import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { reopen, takeBack } from './game/recover';
import '@fontsource/be-vietnam-pro/latin-400.css'; import '@fontsource/be-vietnam-pro/vietnamese-400.css'; import '@fontsource/be-vietnam-pro/latin-600.css'; import '@fontsource/be-vietnam-pro/vietnamese-600.css'; import './ui/baloo2.css';
import './ui/tokens.css';
import './ui/style.css';
import './ui/mobile/mobile.css';
import './ui/premium.css';
import { followKeyboard } from './ui/mobile/layout';
import { framed, outer } from './ui/mobile/outer';
import { fullScreen } from './ui/mobile/screen';
import { ScreenHelp } from './ui/mobile/screen-help';
import { Game } from './game/game';
import { Api, type CharacterDetail, type CharacterSummary } from './net/api';
import { STARTERS } from './people/wardrobe';
import { Creator } from './ui/creator/creator';
import { Hud } from './ui/hud';
import { Cloud } from './ui/stage/art';
import { newsAtDoor, WhatsNew, type Item } from './ui/whatsnew';
import { Choose, SignIn, Welcome } from './ui/start';
import './ui/cute.css'; // last: dresses everything above
import './ui/map.css';

let game: Game | null = null, loading: Promise<void> = Promise.resolve(), glError = '';
const api = new Api();
try {
  game = new Game(document.getElementById('view') as HTMLCanvasElement, document.getElementById('labels')!);
  loading = game.load();
} catch {
  glError = 'Trình duyệt hoặc thiết bị này chưa bật tăng tốc đồ họa 3D (WebGL). Hãy mở bằng Chrome hoặc Safari bản mới nhất.';
}
type Screen = 'wait' | 'sign' | 'welcome' | 'choose' | 'create' | 'play';

const loadingStage = (p: number) => (p < 0.25 ? 'Đang kết nối máy chủ…' : p < 0.6 ? 'Đang tải bản đồ & tòa nhà…' : p < 0.9 ? 'Đang dựng thành phố NOVA…' : 'Sắp xong rồi…');

function App() {
  const [screen, setScreen] = useState<Screen>('wait'), [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [people, setPeople] = useState<CharacterSummary[]>([]), [me, setMe] = useState<CharacterDetail | null>(null), [items, setItems] = useState<string[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [arrived, setArrived] = useState(false), [broken, setBroken] = useState(''), [away, setAway] = useState(false), [dark, setDark] = useState<'' | 'opening' | 'ask'>(''), [signNote, setSignNote] = useState(''), playing = useRef('');
  /** Unseen announcement state: shown only after entering the city (never blocking character selection). */
  const [news, setNews] = useState(newsAtDoor), [openNews, setOpenNews] = useState(false), [wish, setWish] = useState<Item | null>(null);
  const list = async (patient = false) => { try { const p = await api.characters(); setPeople(p); setScreen(p.length ? 'choose' : 'welcome'); const back = takeBack(); if (back && p.some(c => c.id === back)) await play(back); } catch (e) { if (patient) throw e; setError((e as Error).message); setScreen('sign'); } };
  /** Without a connection the session is kept, and the question is asked again. */
  const resume = async () => { try { if (await api.resume()) await list(true); else setScreen('sign'); setAway(false); } catch { setAway(true); setTimeout(() => void resume(), 4000); } };
  const g = game!;
  const play = async (id: string, first = false) => { setArrived(first); setBusy(true); setError(''); try { await loading; const [c, w] = await Promise.all([api.character(id), api.wardrobe(id)]), worn = w.outfits.find(o => o.isEquipped)?.items ?? []; await g.enter(api, id, { gender: c.character.displayGender, appearance: c.appearance, items: worn }); setItems(worn); setMe(c); setOpenNews(false); setScreen('play'); playing.current = id; } catch (e) { setError((e as Error).message); } setBusy(false); };
  useEffect(() => { api.onSignedOut = () => { void g.leave(); setScreen('sign'); setNews(newsAtDoor()); setOpenNews(false); setWish(null); }; const off = [g.on('progress', setProgress), g.on('ready', () => { document.documentElement.classList.add('city'); setReady(true); }), g.on('dark', () => setDark(reopen(playing.current) ? 'opening' : 'ask'))]; loading.catch(e => setBroken((e as Error).message)); void resume(); return () => off.forEach(f => f()); }, []);
  useEffect(() => { if (screen !== 'wait') fullScreen.play(screen !== 'sign'); }, [screen]);
  return <>
    {(screen === 'choose' || screen === 'welcome') && <ScreenHelp />}
    {error && <div class="banner error" role="alert">{error} <button onClick={() => setError('')}>Đóng</button></div>}
    {dark && <div class="banner" role="alert">{dark === 'opening' ? 'Thiết bị vừa ngắt phần đồ họa. Đang mở lại thành phố…' : <>Thiết bị vừa ngắt phần đồ họa. Hãy đóng bớt ứng dụng hoặc giảm mức hình ảnh. <button onClick={() => location.reload()}>Mở lại</button></>}</div>}
    {broken ? <div class="banner error" role="alert">Không tải được thành phố. {broken} <button onClick={() => location.reload()}>Tải lại</button></div> : away && <div class="banner" role="status">Không kết nối được máy chủ. Đang thử lại…</div>}
    {!ready && !broken && <div class="progress" role="progressbar" aria-label="Đang dựng thành phố" aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} />{screen !== 'wait' && screen !== 'create' && <span class="progress-pct">{loadingStage(progress)} <b>{Math.round(progress * 100)}%</b></span>}</div>}
    {screen === 'wait' && <main class="sign-shell"><section class="sign sign-card sign-wait"><Cloud size={104} /><h1>REALM</h1><p class="city">{away ? 'Thành phố đang ở ngoài tầm với' : loadingStage(progress)}</p><div class="wait-progress" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} /></div><b class="wait-pct">{Math.round(progress * 100)}%</b><p class="wait-note">{away ? 'Kiểm tra mạng của máy. Phiên đăng nhập vẫn được giữ và trang tự vào lại khi có mạng.' : 'Vui lòng chờ trong giây lát khi kết nối máy chủ.'}</p></section></main>}
    {screen === 'sign' && <SignIn api={api} notice={signNote} onDone={() => { setSignNote(''); setNews(newsAtDoor()); setOpenNews(false); void list(); }} />}
    {screen === 'choose' && <Choose list={people} max={3} busy={busy || !ready} hasNews={news} onOpenNews={() => setOpenNews(true)} onPick={c => play(c.id)} onNew={() => setScreen('create')} onLogout={() => api.logout().catch(() => {}).then(() => { setSignNote(''); setOpenNews(false); setScreen('sign'); })} />}
    {screen === 'choose' && openNews && !busy && <WhatsNew onClose={() => { setOpenNews(false); setNews(newsAtDoor()); }} onTry={n => { setOpenNews(false); setNews(false); setWish(n); if (people.length === 1) void play(people[0].id); }} />}
    {(screen === 'choose' || screen === 'welcome') && wish && !openNews && !busy && <div class="banner" role="status">{screen === 'choose' ? 'Chọn' : 'Tạo'} nhân vật để thử: {wish.title}. <button onClick={() => setWish(null)}>Thôi</button></div>}
    {screen === 'welcome' && <Welcome ready={ready} onStart={() => setScreen('create')} />}
    {screen === 'create' && (ready ? <Creator game={g} api={api} purpose={{ kind: 'new', owned: STARTERS, onDone: id => void play(id, true), onCancel: people.length ? () => setScreen('choose') : undefined }} /> : <main class="sign-shell"><section class="sign sign-card sign-wait"><Cloud size={104} /><h1>REALM</h1><p class="city">{loadingStage(progress)}</p><div class="wait-progress" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} /></div><b class="wait-pct">{Math.round(progress * 100)}%</b></section></main>)}
    {screen === 'play' && me && <Hud wish={wish} onWished={() => setWish(null)} autoNews={news} onNewsSeen={() => setNews(false)} game={g} api={api} me={me} arrived={arrived} items={items} onLook={(c, i) => { setMe(c); setItems(i); }} onLeave={async () => { playing.current = ''; await g.leave(); await list(); }} onDeleted={() => { playing.current = ''; void g.leave(); setMe(null); setPeople([]); setWish(null); setOpenNews(false); setNews(newsAtDoor()); setSignNote('Tài khoản của bạn đã được xóa vĩnh viễn.'); setScreen('sign'); }} />}
  </>;
}
if (glError || !game) {
  render(<main class="sign-shell"><section class="sign sign-card sign-wait"><Cloud size={104} /><h1>REALM</h1><p class="city">Không mở được đồ họa 3D</p><p class="wait-note">{glError}</p><button class="primary" onClick={() => location.reload()}>Thử lại</button></section></main>, document.getElementById('app')!);
} else {
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('stats')) Object.assign(window, { realm: game });
  followKeyboard(); fullScreen.listen(); if (framed) outer.dispatchEvent(new Event('resize'));
  render(<App />, document.getElementById('app')!);
}
