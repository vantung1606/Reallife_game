import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game, Person } from '../game/game';
import { clockText } from '../world/daylight';
import { money, type Api, type CharacterDetail, type Home, type Wallet } from '../net/api';
import { BuildMode } from './build';
import { CityMode } from './city';
import { Creator } from './creator/creator';
import { Actions, Lens } from './mobile/actions';
import { Arrange } from './mobile/arrange';
import { AvatarButton, EmoteActionButton, TopRightBar } from './game-hud';
import { Icon, PATHS } from './mobile/icons';
import { windows } from './window/manager';
import { Chips, useWindowRules, useWindows, Window } from './window/window';
import { PhotoMode } from './mobile/photo';
import { PickedCard } from './mobile/picked';
import { useFavourites } from './favourites';
import { dressControls } from './mobile/handling';
import { useLandscape, useMobile } from './mobile/layout';
import { Stick } from './mobile/stick';
import { useNotices } from './notices';
import { BuildingNews, FeastNews, FestivalNews } from './events';
import { FeatNews } from './growth';
import { EMOTES } from './labels';
import { Minimap, type Target, resolveTarget } from './map';
import { TaxiTrip } from './nav';
import { HomeCard, Phone, type AppName } from './phone';
import { ParcelCard } from './property';
import { QuestCard } from './quest';
import { NextGoal, rewards, useJourney, type JourneyTab } from './journey';
import { Alarm } from './safety';
import { ClaimCard, Leash, WantedCard } from './street';
import { Conversation, type Page } from './talk';
import { Dashboard } from './drive';
import { BikeDashboard } from './bike';
import { Heart } from './community';
import { Chat, TalkButton } from './chat';
import { Age } from './stage/art';
import { BagHub, type BagTab } from './stage/bag';
import { EventHub, useSeasons, waitingIn } from './stage/events';
import { Guidebook, type Tip } from './stage/guide';
import { Mall, type MallTab } from './stage/mall';
import { useReceipts } from './stage/receipts';
import { Party } from './stage/stage';
import { Tour } from './stage/tour';
import { useLevel } from './growth';
import { newsOff, tryOut, WhatsNew, type Item } from './whatsnew';
import { TaskCard } from './task';
import { News, PersonCard, useContacts } from './social';
import { Activity } from './work';
import { FishingHud } from './fishing/hud';
import { CourtNote, CourtScreen, LapClock } from './badminton/hud';
import type { CourtTab } from './badminton/page';
import { CardTableScreen } from './cards/table';
import { BilliardsInvite } from './billiards/page';
import { PoolTableScreen } from './billiards/table2d';
import { useBadminton } from './badminton/parts';
import { ParkWelcome } from './park';
import { BusNote } from './stations';
import { RingCard, type SuiteAim } from './suites';
import './desk.css';
import { FootballInvite, MatchScreen } from './football/hud';
import type { FootballTab } from './football/page';
import { useFootball } from './football/parts';
import { RaceInvite, RaceScreen } from './racing/hud';
import { FarmHud } from './farm/hud';
import { type FarmTab, farmTabOf } from './farm/page';
import { type RacingTab, tabOf } from './racing/page';
import { useRacing } from './racing/parts';

export function Hud({ game, api, me, items, arrived, wish, onWished, autoNews = false, onNewsSeen, onLook, onLeave, onDeleted }: { /** What the player wanted to try before coming in. */ wish: Item | null; onWished: () => void; /** Whether unseen announcements should open once after entering the city. */ autoNews?: boolean; onNewsSeen?: () => void; /** True right after the character was created. */ arrived: boolean; game: Game; api: Api; me: CharacterDetail; items: string[]; onLook: (c: CharacterDetail, items: string[]) => void; onLeave: () => void; onDeleted: () => void }) {
  const [planning, setPlanning] = useState<{ start: string | null } | null>(null), [building, setBuilding] = useState<{ guide?: string } | null>(null), [inside, setInside] = useState(false), [guests, setGuests] = useState(false), [app, setApp] = useState<AppName | null>(null), [wardrobe, setWardrobe] = useState<boolean | 'vip'>(false), [home, setHome] = useState<Home | null>(null), [homes, setHomes] = useState(0), [welcome, setWelcome] = useState(arrived), [parcel, setParcel] = useState<string | null>(null), [fromMap, setFromMap] = useState(false), [place, setPlace] = useState(''), [clock, setClock] = useState(clockText(game.minute)), [online, setOnline] = useState(1), [state, setState] = useState('connecting'), [wallet, setWallet] = useState<Wallet | null>(null), [gems, setGems] = useState<number | null>(null), [target, setTarget] = useState<Target | null>(null), [quest, setQuest] = useState(game.currentQuest), [reward, setReward] = useState<{ amount: number; title: string; from?: string } | null>(null), [help, setHelp] = useState(false);
  const id = me.character.id, refresh = () => { api.wallet(id).then(setWallet, () => {}); api.diamonds(id).then(d => setGems(d.balance), () => {}); }, phone = (a: AppName, only = false) => { if (windows.isFolded('app')) { windows.unfold('app'); setApp(q => q ?? a); } else setApp(q => (only ? q === a : q) ? null : a); };
  useWindowRules(game); const up = useWindows().active;
  const openBuild = (guide?: string) => { if (game.car || game.bikeId) return; setApp(null); setWardrobe(false); setParcel(null); game.ask('bye'); setBuilding({ guide }); };
  const openCity = (start: string | null = null) => { if (game.car || game.bikeId) return; setApp(null); setWardrobe(false); setParcel(null); game.ask('bye'); setPlanning({ start }); };
  const parcelOut = useRef(false), tripOut = useRef(false), questRef = useRef(quest); questRef.current = quest; const contacts = useContacts(game, api, id), [person, setPerson] = useState<Person | null>(null), meet = (p: Person) => { setPerson(p); if (p.chat) setApp('messages'); };
  const guide = (t: Target | null) => { const to = t && resolveTarget(game, t); setTarget(to); game.guide(to && { ...to.position, label: to.label, place: to.place }); };
  useEffect(() => { void refresh(); let gone = false;
    // A lost answer would leave a newcomer without a welcome, so ask again until it arrives.
    const askHome = (pause: number) => { api.home(id).then(h => { setHome(h); game.home = h?.parcelId ?? null; }, () => { if (!gone) setTimeout(() => { if (!gone) askHome(Math.min(pause * 2, 30000)); }, pause); }); }; askHome(1500); let built = 0;
    const showTrip = (t: typeof game.trips) => {
      if (t.trip) { tripOut.current = true; guide({ label: t.trip.kind === 'ride' && !t.trip.aboard ? `Đón ${t.trip.who}` : t.trip.label, position: { x: t.trip.x, z: t.trip.z }, exact: true }); }
      else if (tripOut.current) { tripOut.current = false; const q = questRef.current?.target; if (q) guide({ label: q.label, position: q }); else guide(null); }
    };
    const off = [game.on('room', r => setInside(!!r?.mine)), game.on('near', n => { if (n?.key && game.room?.mine) setGuests(true); }), game.on('house', () => { if (!game.building) askHome(1500); }), game.on('quest', setQuest), game.on('person', meet), game.on('trips', showTrip), game.on('shift', s => { if (s?.target) guide({ label: s.label, position: s.target }); else if (parcelOut.current) guide(null); parcelOut.current = !!s?.target; }), game.on('reward', setReward), game.on('homes', () => setHomes(++built)), game.on('open', w => { if (w === 'wardrobe') setWardrobe(true); const page = { petrol: 'petrol', garage: 'repair', pets: 'pets', police: 'police' }[w] as AppName | undefined; if (page) { setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp(page); } if (w === 'shop') setMall('food'); if (w === 'taxi' || w === 'lift' || w === 'garden' || w === 'shop') { setShell('panel'); windows.unfold('app'); setApp(w); } }), game.on('place', setPlace), game.on('clock', setClock), game.on('online', setOnline), game.on('money', refresh), game.on('target', p => guide({ label: p.label, position: p })), game.on('state', setState), game.on('parcel', l => { setFromMap(false); setParcel(l.parcelId); }), game.on('key', c => { if (game.building || game.inStudio || game.football?.me) return; if (c === 'KeyB') openBuild(); else if (c === 'Enter') document.querySelector<HTMLInputElement>('.chat input')?.focus(); else if (c === 'KeyE') game.use(); else if (c === 'KeyT') game.greet(); else if (c === 'KeyL') { if (!game.atOwnCar) phone('fun'); } else if (c === 'KeyP') phone('home'); else if (c === 'KeyJ') phone('quests', true); else if (c === 'KeyM' || c === 'KeyF') phone('map', true); else if (c === 'KeyN') openCity(); else if (c === 'KeyO') setWardrobe(w => !w); else if (c === 'KeyI') phone('bag'); else if (c === 'Escape') { game.pickUp(null); } else if (/^Digit[1-9]$/.test(c) && !game.car) { const em = EMOTES[+c.slice(5) - 1]; if (em) game.playEmote(em[0]); } })]; // On a slow machine the city may have answered before this screen began to listen.
    if (game.linked) setState('online'); setQuest(game.currentQuest); setInside(!!game.room?.mine); if (game.place) setPlace(game.place); if (game.trips.trip) showTrip(game.trips); return () => { gone = true; off.forEach(f => f()); }; }, []);
  const racing = !!useRacing(game)?.me, [paddock, setPaddock] = useState<RacingTab>('race'); useEffect(() => game.on('paddock', t => { setPaddock(tabOf(t)); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('racing'); }), []); useEffect(() => { if (racing) { setApp(null); setParcel(null); setPerson(null); setWardrobe(false); } }, [racing]);
  const [farm, setFarm] = useState<{ tab: FarmTab; plot: number | null }>({ tab: 'home', plot: null }), openFarm = (tab: FarmTab, plot: number | null = null) => { setFarm({ tab, plot }); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('farm'); }; useEffect(() => game.on('farmpage', f => openFarm(farmTabOf(f.tab), f.plot)), []); useEffect(() => { if (app !== 'farm') setFarm({ tab: 'home', plot: null }); }, [app]);
  const kicking = !!useFootball(game)?.me, [football, setFootball] = useState<{ tab: FootballTab; pitch: number }>({ tab: 'play', pitch: 0 }); useEffect(() => game.on('ground', g => { setFootball({ tab: g.tab === 'board' || g.tab === 'rent' ? 'play' : (g.tab as FootballTab), pitch: Math.max(0, g.pitch) }); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('football'); }), []);
  const rallying = !!useBadminton(game)?.playing, [courts, setCourts] = useState<{ tab: CourtTab; court: number }>({ tab: 'play', court: 0 }); useEffect(() => game.on('park', g => { setCourts({ tab: g.tab === 'gear' ? 'gear' : 'play', court: g.court }); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp(g.page); }), []); useEffect(() => { if (rallying) { setApp(null); setParcel(null); setPerson(null); setWardrobe(false); } }, [rallying]);
  // Free again: the desk of the station has nothing more to say.
  useEffect(() => { let t = 0; const off = game.on('jailed', j => { clearTimeout(t); if (!j) t = window.setTimeout(() => setApp(q => (q === 'police' ? null : q)), 1300); }); return () => { clearTimeout(t); off(); }; }, []);
  const [gift, setGift] = useState<string | null>(null); useEffect(() => { if (app !== 'market') setGift(null); }, [app]);
  useEffect(() => game.on('app', a => { setShell('panel'); windows.unfold('app'); setApp(a as AppName); }), []);
  const [casino, setCasino] = useState(''); useEffect(() => game.on('casinopage', t => { setCasino(t); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('casino'); }), []); useEffect(() => { if (app !== 'casino') setCasino(''); }, [app]);
  const [suite, setSuite] = useState<SuiteAim | null>(null); useEffect(() => game.on('suitepage', a => { setSuite({ ...a }); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('suites'); }), []); useEffect(() => { if (app !== 'suites') setSuite(null); }, [app]);
  const [busLine, setBusLine] = useState(-1); useEffect(() => game.on('buspage', line => { setBusLine(line); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('bus'); }), []); useEffect(() => { if (app !== 'bus') setBusLine(-1); }, [app]);
  const [poolTable, setPoolTable] = useState(1); useEffect(() => game.on('pooltable', tb => { setPoolTable(tb || 1); setWardrobe(false); setParcel(null); setPerson(null); setShell('panel'); windows.unfold('app'); setApp('billiards'); }), []);
  useEffect(() => { if (kicking) { setApp(null); setParcel(null); setPerson(null); setWardrobe(false); } }, [kicking]);
  // Closing a conversation closes the card behind it, too.
  useEffect(() => { if (app !== 'messages') setPerson(q => (q?.chat ? null : q)); }, [app]);
  useEffect(() => { if (app && app !== 'home') game.saw(app); }, [app, quest?.mission, quest?.step]); useEffect(() => { if (parcel) game.saw('parcel'); }, [parcel, quest?.mission, quest?.step]);
  useEffect(() => { if (!reward) return; const t = setTimeout(() => setReward(null), 6000); return () => clearTimeout(t); }, [reward]);
  // The guide shows the way, and takes only its own sign down again.
  const shown = useRef(''), way = quest?.target; useEffect(() => { if (way) { shown.current = way.label; if (!tripOut.current) guide({ label: way.label, position: way }); } else if (shown.current) { setTarget(t => { if (t?.label === shown.current) { game.guide(null); return null; } return t; }); shown.current = ''; } }, [way?.x, way?.z, quest?.step, quest?.mission]);
  // Whoever walked to a place of their own choice needs no sign to it any more.
  const aim = useRef(target); aim.current = target; useEffect(() => game.on('arrived', () => { const t = aim.current; game.sound.click(); if (t && t.label !== shown.current && !parcelOut.current && !tripOut.current) guide(null); }), []); useEffect(() => game.on('going', g => { const t = aim.current; if (!g && t && t.label !== shown.current && !parcelOut.current && !tripOut.current && Math.hypot(t.position.x - game.player.x, t.position.z - game.player.z) < 2.5) guide(null); }), []);
  const mobile = useMobile(), side = useLandscape(), notices = useNotices(game, api, id), [shell, setShell] = useState<'phone' | 'panel'>('phone'), [bank, setBank] = useState<number | null>(null), cover = (bottom: number, right: number) => game.coverWalk(bottom, right); useEffect(() => dressControls(game.controls), []);
  useEffect(() => { api.bank(id).then(b => setBank(b.balance), () => {}); }, [wallet?.balance]);
  const journey = useJourney(game, api, id), won = rewards(journey.view), [chapter, setChapter] = useState<JourneyTab>('day'), openJourney = (t: JourneyTab = 'day') => { setChapter(t); if (mobile) openPanel('quests'); else phone('quests', true); };
  /** A page somebody has spoken of. */
  const showPage = (page: Page) => { game.ask('bye'); if (page === 'city') openCity(); else if (page === 'path') openJourney('path'); else { const a = page === 'home' ? 'property' : page; windows.unfold('app'); if (mobile) openPanel(a); else setApp(a); } };
  const favourites = useFavourites(api, id), [photo, setPhoto] = useState(false), [bare, setBare] = useState(false), [arranging, setArranging] = useState(false), snap = () => { setApp(null); setWardrobe(false); setParcel(null); setPerson(null); game.pickUp(null); setPhoto(true); }, openShop = () => { setMall('food'); windows.unfold('app'); if (mobile) openPanel('shop'); else setApp('shop'); };
  useEffect(() => { const turn = () => dressControls(game.controls); addEventListener('resize', turn); return () => removeEventListener('resize', turn); }, []);
  const openPanel = (a: AppName) => { windows.unfold('app'); setWardrobe(false); setParcel(null); setPerson(null); if (!app) setShell(a === 'home' ? 'phone' : 'panel'); setApp(a); };
  const seasons = useSeasons(api, id); useReceipts(game, api, id, () => { refresh(); void seasons.load(); }); const level = useLevel(game), [mall, setMall] = useState<MallTab>(), [bag, setBag] = useState<BagTab>(), [tour, setTour] = useState(arrived && !newsOff()); useEffect(() => { if (app !== 'shop') setMall(undefined); if (app !== 'bag') setBag(undefined); }, [app]);
  useEffect(() => { if (tour && inside) setTour(false); }, [inside]);
  const [seated, setSeated] = useState(false); const [ridingBike, setRidingBike] = useState(false); useEffect(() => { api.garage(id).then(g => { game.parked = g.car?.position ?? null; }, () => {}); const offCar = game.on('car', c => setSeated(!!c)), offBike = game.on('bike', b => setRidingBike(!!b)); return () => { offCar(); offBike(); }; }, []);
  const onVehicle = seated || ridingBike, openPage = (a: AppName) => { if (a === 'shop' && ['cafe', 'mall', 'bar', 'hotel', 'hotelroom'].includes(game.room?.style ?? '')) setMall('food'); if (mobile) openPanel(a); else { windows.unfold('app'); setApp(a); } };
  // A moment after the arrival, when the city stands around the player.
  useEffect(() => { if (!wish || welcome) return; const t = setTimeout(() => { onWished(); tryOut(wish, game, guide, openPage); }, 1200); return () => clearTimeout(t); }, [wish, welcome]);
  const card = parcel && <ParcelCard onBack={fromMap ? () => { setParcel(null); setApp('map'); } : undefined} onCover={cover} favourites={favourites} onPlan={() => openCity(parcel)} key={parcel} home={parcel === home?.parcelId} api={api} id={parcel} me={me} balance={wallet?.balance ?? 0} onGuide={p => guide({ label: p.placeName ?? p.address.split(',')[0], position: p.position, id: p.parcelId })} onChange={refresh} onClose={() => setParcel(null)} />;
  const deeds = person && !(person.chat && app === 'messages') && <PersonCard key={person.key} game={game} api={api} id={id} contacts={contacts} person={person} onChat={() => meet({ ...person, chat: true })} onGift={() => { setGift(person.key); setPerson(null); setApp('market'); }} onClose={() => setPerson(null)} onCover={cover} />, free = !onVehicle && !building && !planning, drawn = !!up;
  // Auto-open key controls once for PC players who skipped the tutorial before seeing it.
  useEffect(() => {
    if (!mobile && !welcome && !tour && quest?.status === 'skipped' && !localStorage.getItem('realm.help')) setHelp(true);
  }, [mobile, welcome, tour, quest?.status]);
  // Show unseen WhatsNew only after choosing a character, finishing tour/tutorial, and entering the city.
  const newsShown = useRef(false);
  useEffect(() => {
    if (!autoNews || newsShown.current || welcome || tour || quest?.status === 'active' || app || drawn || !free || wish) return;
    const t = setTimeout(() => { newsShown.current = true; onNewsSeen?.(); setApp('whatsnew'); }, 750);
    return () => clearTimeout(t);
  }, [autoNews, welcome, tour, quest?.status, app, drawn, free, wish]);
  const openMall = (t: MallTab) => { setMall(t); setApp('shop'); }, openBag = (t: BagTab) => { setBag(t); setApp('bag'); }, dress = (vip?: boolean) => { setApp(null); setWardrobe(vip ? 'vip' : true); };
  const tryTip = (t: Tip) => { setApp(null); const { page, act } = t.go; if (act) act(game, guide); else if (page === 'wardrobe') dress(); else if (page === 'build') openBuild(); else if (page === 'tour') setTour(true); else if (page === 'shop') openMall('food'); else if (page) openPage(page); };
  const known = () => { localStorage.setItem('realm.help', '1'); setHelp(false); };
  // Everything stays in place behind the camera and the empty screen, so nothing is forgotten meanwhile.
  const posing = photo && free, dressing = wardrobe && !onVehicle, hidden = bare && mobile && free && !posing;
  return <>{dressing && <Creator game={game} api={api} purpose={{ kind: 'own', id, look: { gender: me.character.displayGender, appearance: me.appearance, items }, onSpent: refresh, onClose: () => setWardrobe(false), first: wardrobe === 'vip' ? 'vip' : undefined, onGems: () => { setWardrobe(false); openPanel('gems'); }, onSave: async look => { const c = await api.changeLook(id, look); onLook(c, look.items); await game.wear(api, id, look); } }} />}
    <div hidden={dressing} class={`hud${mobile ? ' mobile' : ''}${mobile && drawn ? ' covered' : ''}${building || planning ? ' building' : onVehicle ? ' driving' : ''}${posing ? ' posing' : hidden ? ' bare' : ''}${kicking || rallying ? ' playing' : racing ? ' racing' : ''}`}>
    {posing && <PhotoMode game={game} onClose={() => setPhoto(false)} />}{hidden && <button class="round unhide" aria-label="Hiện lại giao diện" onClick={() => setBare(false)}><Icon name="eye" /></button>}
    {building && <BuildMode guide={building.guide} quest={quest} game={game} api={api} id={id} balance={wallet?.balance ?? 0} onHome={setHome} onMoney={() => void refresh()} onClose={() => setBuilding(null)} />}
    {planning && <CityMode game={game} api={api} id={id} balance={wallet?.balance ?? 0} start={planning.start} onMoney={() => void refresh()} onGuide={l => { setPlanning(null); guide({ label: l.name ?? `${l.number} ${l.street}`, position: { x: (l.bounds.x0 + l.bounds.x1) / 2, z: (l.bounds.z0 + l.bounds.z1) / 2 }, id: l.parcelId }); }} onClose={() => setPlanning(null)} />}
    {!inside && <Heart game={game} api={api} id={id} />}{inside && !building && guests && <div class="fix home-bar" role="toolbar" aria-label="Khách trong nhà"><button type="button" class="fix-bye" onClick={() => void api.sendGuestsHome(id).then(() => setGuests(false))}><Icon name="bye" /><span>Tiễn khách</span></button></div>}
    <AvatarButton game={game} name={me.character.name} clock={clock} place={place} online={online} state={state} wallet={wallet} bank={bank} gems={gems} onApp={openPage} onWardrobe={() => setWardrobe(true)} />
    <TopRightBar wallet={wallet} gems={gems} app={app} menuBadge={contacts.waiting + won} freshNotices={notices.fresh} mobile={mobile} events={waitingIn(seasons.view)} newcomer={(level?.level ?? 1) < 8} onApp={a => (mobile ? openPanel(a) : phone(a, a !== 'home'))} onHelp={() => setHelp(v => !v)} /><Age />
    {mobile && free && <><Stick game={game} off={String(side)} /><Actions game={game} /><Lens game={game} onPhoto={snap} onHide={() => setBare(true)} /><TalkButton game={game} api={api} id={id} onPerson={setPerson} waiting={contacts.waiting} onApp={openPanel} onCover={cover} /><PickedCard game={game} favourites={favourites} onParcel={setParcel} /></>}
    <Conversation game={game} onOpen={showPage} onCover={cover} />
    <Activity game={game} api={api} id={id} onShop={openShop} onCover={cover} />
    {free && !dressing && <FishingHud game={game} api={api} id={id} name={me.character.name} onBook={() => (mobile ? openPanel('fishing') : setApp('fishing'))} onCover={cover} />}
    {free && !dressing && <FarmHud game={game} api={api} id={id} onPage={(tab, plot) => openFarm(tab, plot ?? null)} onGuide={guide} />}
    <MatchScreen game={game} api={api} id={id} mobile={mobile} onArrange={() => setArranging(true)} /><TaxiTrip game={game} /><RaceScreen game={game} id={id} mobile={mobile} /><RaceInvite game={game} onOpen={() => { setPaddock('race'); openPage('racing'); }} />
    <CardTableScreen game={game} id={id} contacts={contacts.list} onLobby={() => openPage('cards')} /><PoolTableScreen game={game} /><BilliardsInvite game={game} onOpen={tb => { setPoolTable(tb); openPage('billiards'); }} /><CourtScreen game={game} id={id} mobile={mobile} />{free && !building && !planning && <LapClock game={game} />}<RingCard game={game} api={api} id={id} />{free && <BusNote game={game} api={api} id={id} />}<CourtNote game={game} onOpen={() => { setCourts({ tab: 'play', court: game.badminton?.invite?.court ?? 0 }); if (mobile) openPanel('badminton'); else setApp('badminton'); }} />{!app && !welcome && <ParkWelcome game={game} onOpen={() => (mobile ? openPanel('park') : setApp('park'))} />}
    <FootballInvite game={game} onGo={() => { setFootball({ tab: 'play', pitch: 0 }); if (mobile) openPanel('football'); else setApp('football'); }} />
    <TaskCard game={game} onCover={cover} /><FeatNews wait={!!reward} game={game} onOpen={() => { windows.unfold('app'); setApp('feats'); }} />
    {!building && !planning && <Chips />}
    <Minimap onOpen={() => { if (mobile) openPanel('map'); else { windows.unfold('app'); setWardrobe(false); setParcel(null); setPerson(null); setApp(q => (q === 'map' ? null : 'map')); } }} game={game} target={target} online={online} homes={homes} onClear={() => guide(null)} />
    {state !== 'online' && <div class="banner" role="status">{state === 'replaced' ? <>Nhân vật vừa vào từ một cửa sổ khác. <button onClick={() => location.reload()}>Vào lại tại đây</button></> : 'Đang kết nối thành phố…'}</div>}
    <WantedCard game={game} onDesk={() => { windows.unfold('app'); setShell('panel'); setApp('police'); }} />{!drawn && !building && !planning && <ClaimCard game={game} onRepair={() => (mobile ? openPanel('repair') : setApp('repair'))} onFines={() => (mobile ? openPanel('police') : setApp('police'))} />}{free && (!drawn || up?.id === 'leash') && <Leash game={game} onPets={() => (mobile ? openPanel('pets') : setApp('pets'))} />}
    {/* Before the other news: while somebody needs help, those wait (.alarm ~ .news). */}
    {!drawn && !building && !planning && !welcome && !tour && quest?.status !== 'active' && <Alarm game={game} api={api} id={id} onGuide={guide} />}
    {app === 'whatsnew' && <WhatsNew onClose={() => setApp(null)} onTry={n => { setApp(null); tryOut(n, game, guide, openPage); }} />}<FeastNews game={game} api={api} id={id} quiet={!!wish || drawn || !!app || tour || welcome || quest?.status === 'active'} onChange={refresh} />{!tour && !welcome && quest?.status !== 'active' && <FestivalNews game={game} guided={target?.label} onGuide={guide} />}{!app && !tour && !welcome && quest?.status !== 'active' && <BuildingNews game={game} onGuide={guide} />}
    <News reading={app === 'messages' && person?.chat ? person.key : undefined} game={game} onOpen={meet} onGuide={guide} />
    {deeds}
    {app === 'events' && <EventHub game={game} api={api} id={id} seasons={seasons} wallet={wallet} gems={gems} onChange={refresh} onGuide={guide} onBag={() => openBag('ride')} onWardrobe={() => dress()} onClose={() => setApp(null)} onGo={g => { setApp(null); if (g === 'home') openBuild(); else if (g === 'city') openCity(); else if (g === 'food') openMall('food'); else if (g === 'events') { setApp('events'); } else if (g === 'talk' || g === 'guide') openPage('friends'); else openPage(g); }} />}
    {app === 'shop' && <Mall key={mall} start={mall} game={game} api={api} id={id} wallet={wallet} gems={gems} girl={me.character.displayGender === 'female'} onChange={refresh} onGuide={guide} onClose={() => setApp(null)} onWardrobe={dress} onBag={() => openBag('ride')} onSuites={() => setApp('suites')} onParcel={l => { setApp(null); setFromMap(false); setParcel(l); }} />}
    {app === 'bag' && <BagHub key={bag} start={bag} game={game} api={api} id={id} seasons={seasons} wallet={wallet} gems={gems} onChange={refresh} onGuide={guide} onShop={() => openMall(bag === 'ride' ? 'ride' : 'food')} onWardrobe={() => dress()} onCars={() => setApp('cars')} onEvents={() => setApp('events')} onClose={() => setApp(null)} />}
    {app === 'guidebook' && <Guidebook onTry={tryTip} onClose={() => setApp(null)} />}{tour && home && state === 'online' && !inside && <Tour game={game} home={home} onEnd={() => setTour(false)} />}<Party game={game} />
    {app && !['whatsnew', 'events', 'shop', 'bag', 'guidebook'].includes(app) && <Phone poolTable={poolTable} gift={gift} casino={casino} suite={suite} busLine={busLine} farm={farm} racing={paddock} courts={courts} football={football} journey={journey} chapter={chapter} favourites={favourites} onArrange={mobile ? () => { setApp(null); setArranging(true); } : undefined} notices={notices} touch={mobile ? shell : undefined} onCover={cover} contacts={contacts} person={person} onPerson={setPerson} game={game} api={api} me={me} app={app} clock={clock} wallet={wallet} quest={quest} home={home} target={target} onApp={setApp} onClose={() => setApp(null)} onGuide={guide} onParcel={l => { setFromMap(app === 'map'); setParcel(l); }} onChange={refresh} onBuild={openBuild} onLessons={() => { setChapter('guide'); setApp('quests'); }} onCity={() => openCity()} onWardrobe={() => { setApp(null); setWardrobe(true); }} onVip={() => { setApp(null); setWardrobe('vip'); }} onLeave={onLeave} onDeleted={onDeleted} />}
    {card}
    {!mobile && <Chat game={game} api={api} id={id} onPerson={setPerson} />}<Dashboard game={game} /><BikeDashboard game={game} />
    {free && <EmoteActionButton game={game} />}
    {arranging && free && <Arrange game={game} onClose={() => setArranging(false)} />}
    {welcome && home && !tour && <Window id="arrival" layer="dialog" kind="arrival" title={`Đây là nhà của bạn, ${me.character.name.split(' ').pop()}`} mark={{ d: PATHS.home, color: '#b8432a' }} onClose={() => setWelcome(false)} footer={<><button class="primary" onClick={() => setWelcome(false)}>Bắt đầu</button><button onClick={() => { setWelcome(false); openJourney('path'); }}>Xem lộ trình 10 chương</button></>}><p>Bạn vừa nhận một mảnh đất nhỏ và một căn nhà đơn sơ. Trong ví có {wallet ? money(wallet.balance) : '…'}, vừa đủ vốn mở một tiệm nhỏ. Phần còn lại là do bạn làm nên: đi làm, sửa nhà, mở tiệm, mua đất, rồi đứng lên quy hoạch cả Nova City.</p>{!mobile && <HomeCard home={home} />}</Window>}
    {quest && !(welcome && home) && (quest.status === 'active' ? <QuestCard key={String(mobile)} brief={mobile} game={game} quest={quest} /> : !app && <NextGoal journey={journey} onOpen={() => openJourney(won && !journey.view?.path[journey.view.at]?.ready ? 'day' : 'path')} />)}
    {reward && <p class="reward" role="status"><b>+{money(reward.amount)}</b> {reward.from ?? 'Quà của khu phố'}: {reward.title}</p>}
    {help && !mobile && !welcome && <Window id="help" layer="card" kind="help" title="Cách điều khiển" mark={{ d: PATHS.hand, color: '#3d6b35' }} onClose={known} footer={<button class="primary" onClick={known}>Đã hiểu</button>}><p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> đi lại, giữ <kbd>Shift</kbd> để chạy nhanh, <kbd>C</kbd> đổi sang đi bộ, <kbd>Space</kbd> nhảy, <kbd>X</kbd> đấm.</p><p>Kéo chuột để nhìn quanh. Lăn chuột từ gương mặt lên tới toàn thành phố.</p><p><kbd>V</kbd> nhìn bằng mắt nhân vật, <kbd>K</kbd> xem như phim, <kbd>G</kbd> bay trên thành phố.</p><p>Bấm vào một tòa nhà để xem địa chỉ và mua bán. Đứng trước cửa nhấn <kbd>E</kbd> để vào trong; nhiều nơi đang tuyển người làm. Nhấn <kbd>P</kbd> để mở Quản lý. Gặp cư dân thì nhấn <kbd>T</kbd> để hỏi chuyện.</p></Window>}
  </div></>;
}

