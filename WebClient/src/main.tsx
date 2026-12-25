import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '@fontsource/be-vietnam-pro/latin-400.css'; import '@fontsource/be-vietnam-pro/vietnamese-400.css'; import '@fontsource/be-vietnam-pro/latin-600.css'; import '@fontsource/be-vietnam-pro/vietnamese-600.css'; import '@fontsource-variable/phudu';
import './ui/style.css';
import { Game } from './game/game';
import { Api, type CharacterDetail, type CharacterSummary } from './net/api';
import { Creator } from './ui/creator';
import { Hud } from './ui/hud';
import { Choose, SignIn, Welcome } from './ui/start';

const api = new Api(), game = new Game(document.getElementById('view') as HTMLCanvasElement, document.getElementById('labels')!), loading = game.load();
const STARTERS = ['top_polo', 'top_shirt', 'top_hoodie', 'top_blouse', 'top_tee_f', 'top_sport_f', 'top_elegant_f', 'bottom_jeans', 'bottom_chino', 'bottom_jeans_f', 'bottom_shorts_f', 'bottom_sport_f', 'bottom_skirt', 'shoes_01', 'shoes_02', 'shoes_05'];
type Screen = 'wait' | 'sign' | 'welcome' | 'choose' | 'create' | 'play';

function App() {
  const [screen, setScreen] = useState<Screen>('wait'), [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [people, setPeople] = useState<CharacterSummary[]>([]), [me, setMe] = useState<CharacterDetail | null>(null), [items, setItems] = useState<string[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [arrived, setArrived] = useState(false);
  const list = async () => { try { const p = await api.characters(); setPeople(p); setScreen(p.length ? 'choose' : 'welcome'); } catch (e) { setError((e as Error).message); setScreen('sign'); } };
  const play = async (id: string, first = false) => { setArrived(first); setBusy(true); setError(''); try { await loading; const [c, w] = await Promise.all([api.character(id), api.wardrobe(id)]), worn = w.outfits.find(o => o.isEquipped)?.items ?? []; await game.enter(api, id, { gender: c.character.displayGender, appearance: c.appearance, items: worn }); setItems(worn); setMe(c); setScreen('play'); } catch (e) { setError((e as Error).message); } setBusy(false); };
  useEffect(() => { api.onSignedOut = () => { void game.leave(); setScreen('sign'); }; const off = [game.on('progress', setProgress), game.on('ready', () => setReady(true))]; loading.catch(e => setError(`Không tải được thành phố: ${e.message}`)); void api.resume().then(ok => (ok ? list() : setScreen('sign'))); return () => off.forEach(f => f()); }, []);
  return <>
    {error && <div class="banner error" role="alert">{error} <button onClick={() => setError('')}>Đóng</button></div>}
    {!ready && <div class="progress" role="progressbar" aria-label="Đang dựng thành phố" aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div>}
    {screen === 'sign' && <SignIn api={api} onDone={list} />}
    {screen === 'choose' && <Choose list={people} max={3} busy={busy || !ready} onPick={c => play(c.id)} onNew={() => setScreen('create')} onLogout={() => api.logout().catch(() => {}).then(() => setScreen('sign'))} />}
    {screen === 'welcome' && <Welcome ready={ready} onStart={() => setScreen('create')} />}
    {screen === 'create' && (ready ? <Creator game={game} api={api} starters={STARTERS} onDone={id => play(id, true)} onCancel={people.length ? () => { game.showTitle(); setScreen('choose'); } : undefined} /> : <main class="sign"><h1>REALM</h1><p class="city">Đang dựng thành phố…</p></main>)}
    {screen === 'play' && me && <Hud game={game} api={api} me={me} arrived={arrived} items={items} onItems={setItems} onLeave={async () => { await game.leave(); await list(); }} />}
  </>;
}
if (import.meta.env.DEV || new URLSearchParams(location.search).has('stats')) Object.assign(window, { realm: game });
render(<App />, document.getElementById('app')!);
