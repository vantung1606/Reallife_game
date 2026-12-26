import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { reopen, takeBack } from './game/recover';
import '@fontsource/be-vietnam-pro/latin-400.css'; import '@fontsource/be-vietnam-pro/vietnamese-400.css'; import '@fontsource/be-vietnam-pro/latin-600.css'; import '@fontsource/be-vietnam-pro/vietnamese-600.css'; import '@fontsource-variable/phudu';
import './ui/style.css';
import './ui/mobile/mobile.css';
import { followKeyboard } from './ui/mobile/layout';
import { fullScreen } from './ui/mobile/screen';
import { ScreenHelp } from './ui/mobile/screen-help';
import { Game } from './game/game';
import { Api, type CharacterDetail, type CharacterSummary } from './net/api';
import { Creator } from './ui/creator';
import { Hud } from './ui/hud';
import { Choose, SignIn, Welcome } from './ui/start';

const api = new Api(), game = new Game(document.getElementById('view') as HTMLCanvasElement, document.getElementById('labels')!), loading = game.load();
const STARTERS = ['top_polo', 'top_shirt', 'top_hoodie', 'top_blouse', 'top_tee_f', 'top_sport_f', 'top_elegant_f', 'bottom_jeans', 'bottom_chino', 'bottom_jeans_f', 'bottom_shorts_f', 'bottom_sport_f', 'bottom_skirt', 'shoes_01', 'shoes_02', 'shoes_05'];
/** Everybody starts with these: a few old pieces and the whole new wardrobe, as in clothing_items. */
const starters = (all: { code: string; shape?: string }[]) => [...STARTERS, ...all.filter(c => c.shape).map(c => c.code)];
type Screen = 'wait' | 'sign' | 'welcome' | 'choose' | 'create' | 'play';

function App() {
  const [screen, setScreen] = useState<Screen>('wait'), [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [people, setPeople] = useState<CharacterSummary[]>([]), [me, setMe] = useState<CharacterDetail | null>(null), [items, setItems] = useState<string[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [arrived, setArrived] = useState(false), [broken, setBroken] = useState(''), [away, setAway] = useState(false), [dark, setDark] = useState<'' | 'opening' | 'ask'>(''), playing = useRef('');
  const list = async (patient = false) => { try { const p = await api.characters(); setPeople(p); setScreen(p.length ? 'choose' : 'welcome'); const back = takeBack(); if (back && p.some(c => c.id === back)) await play(back); } catch (e) { if (patient) throw e; setError((e as Error).message); setScreen('sign'); } };
  /** Without a connection the session is kept, and the question is asked again. */
  const resume = async () => { try { if (await api.resume()) await list(true); else setScreen('sign'); setAway(false); } catch { setAway(true); setTimeout(() => void resume(), 4000); } };
  const play = async (id: string, first = false) => { setArrived(first); setBusy(true); setError(''); try { await loading; const [c, w] = await Promise.all([api.character(id), api.wardrobe(id)]), worn = w.outfits.find(o => o.isEquipped)?.items ?? []; await game.enter(api, id, { gender: c.character.displayGender, appearance: c.appearance, items: worn }); setItems(worn); setMe(c); setScreen('play'); playing.current = id; } catch (e) { setError((e as Error).message); } setBusy(false); };
  useEffect(() => { api.onSignedOut = () => { void game.leave(); setScreen('sign'); }; const off = [game.on('progress', setProgress), game.on('ready', () => setReady(true)), game.on('dark', () => setDark(reopen(playing.current) ? 'opening' : 'ask'))]; loading.catch(e => setBroken((e as Error).message)); void resume(); return () => off.forEach(f => f()); }, []);
  useEffect(() => fullScreen.play(screen === 'play'), [screen]);
  return <>
    {screen !== 'play' && screen !== 'create' && <ScreenHelp />}
    {error && <div class="banner error" role="alert">{error} <button onClick={() => setError('')}>Đóng</button></div>}
    {dark && <div class="banner" role="alert">{dark === 'opening' ? 'Thiết bị vừa ngắt phần đồ họa. Đang mở lại thành phố…' : <>Thiết bị vừa ngắt phần đồ họa. Hãy đóng bớt ứng dụng hoặc giảm mức hình ảnh. <button onClick={() => location.reload()}>Mở lại</button></>}</div>}
    {broken ? <div class="banner error" role="alert">Không tải được thành phố. {broken} <button onClick={() => location.reload()}>Tải lại</button></div> : away && <div class="banner" role="status">Không kết nối được máy chủ. Đang thử lại…</div>}
    {!ready && !broken && <div class="progress" role="progressbar" aria-label="Đang dựng thành phố" aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div>}
    {screen === 'wait' && away && <main class="sign"><h1>REALM</h1><p class="city">Thành phố đang ở ngoài tầm với</p><p>Kiểm tra mạng của máy. Phiên đăng nhập vẫn được giữ và trang tự vào lại khi có mạng.</p></main>}
    {screen === 'sign' && <SignIn api={api} onDone={() => list()} />}
    {screen === 'choose' && <Choose list={people} max={3} busy={busy || !ready} onPick={c => play(c.id)} onNew={() => setScreen('create')} onLogout={() => api.logout().catch(() => {}).then(() => setScreen('sign'))} />}
    {screen === 'welcome' && <Welcome ready={ready} onStart={() => setScreen('create')} />}
    {screen === 'create' && (ready ? <Creator game={game} api={api} starters={starters(game.pack.info.clothes)} onDone={id => play(id, true)} onCancel={people.length ? () => { game.showTitle(); setScreen('choose'); } : undefined} /> : <main class="sign"><h1>REALM</h1><p class="city">Đang dựng thành phố…</p></main>)}
    {screen === 'play' && me && <Hud game={game} api={api} me={me} arrived={arrived} items={items} onItems={setItems} onLeave={async () => { playing.current = ''; await game.leave(); await list(); }} />}
  </>;
}
if (import.meta.env.DEV || new URLSearchParams(location.search).has('stats')) Object.assign(window, { realm: game });
followKeyboard(); fullScreen.listen();
render(<App />, document.getElementById('app')!);
