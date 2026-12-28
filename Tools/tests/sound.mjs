// Sound that wakes with the first touch, comes back after calls and other tabs, and can really be heard: the signal itself is measured.
// Usage: node Tools/tests/sound.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { createRequire } from 'node:module';
import { place, play } from './player.mjs';
const [prefix, channel = 'chrome', screen = 'phone'] = process.argv.slice(2), phone = screen === 'phone', { chromium } = createRequire(new URL('../../WebClient/package.json', import.meta.url))('playwright-core');

/** The page keeps its own diary: asking it anything from here counts as an act of the player, which would wake the sound by itself. */
async function first() {
  const b = await chromium.launch({ channel, headless: true, args: ['--autoplay-policy=document-user-activation-required', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } })).newPage();
  await p.addInitScript(() => { const log = window.diary = []; let last = ''; setInterval(() => { const s = window.realm?.sound, now = s ? (s.speaker.now?.state ?? 'none') : 'loading'; if (now !== last) log.push(last = now); }, 10); for (const e of ['pointerdown', 'pointerup']) addEventListener(e, () => log.push(e), true); });
  await p.goto((process.env.REALM_URL ?? 'http://127.0.0.1:8090') + '/?stats'); await p.locator('.sign').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500); const c = await p.context().newCDPSession(p);
  if (phone) { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 40 }] }); await p.waitForTimeout(200); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await p.mouse.click(200, 40);
  await p.waitForTimeout(700); const diary = await p.evaluate(() => window.diary); await b.close(); return diary;
}
const diary = await first(), t = await play(prefix, channel, screen), { p, check, shot } = t, wait = ms => p.waitForTimeout(ms);
check('silent until the player acts, heard after the first touch', diary.indexOf('none') >= 0 && diary.at(-1) === 'running' && diary.indexOf('running') > diary.indexOf(phone ? 'pointerup' : 'pointerdown'), diary.join(', '));
const c = await p.context().newCDPSession(p), touch = async (x = 200, y = 430) => { if (!phone) return p.mouse.click(x, y); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await wait(60); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const state = () => p.evaluate(() => window.realm.sound.speaker.now?.state ?? 'none'), beds = () => p.evaluate(() => Object.fromEntries(Object.entries(window.realm.sound.beds).map(([k, g]) => [k, +g.gain.value.toFixed(3)])));
// The last thing before the speakers, whatever the game calls it.
await p.addInitScript(() => { const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode) window.last = this; return connect.call(this, to, ...rest); }; });
/** Loudness of what goes to the speakers during some time, in decibels: the middle and the loudest moment, on a phone only what its small speaker can play. what: a sound of the game to play meanwhile. */
const level = (ms, what = '', band = phone ? 300 : 10) => p.evaluate(([ms, what, band]) => new Promise(done => {
  const s = window.realm.sound, end = window.last, c = end.context, a = c.createAnalyser(), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = band; a.fftSize = 2048; end.connect(f).connect(a); if (what) (0, eval)('window.realm.sound.' + what); const d = new Float32Array(a.fftSize), seen = [], until = performance.now() + ms;
  const timer = setInterval(() => { a.getFloatTimeDomainData(d); seen.push(Math.sqrt(d.reduce((n, v) => n + v * v, 0) / d.length)); if (performance.now() < until) return; clearInterval(timer); end.disconnect(f); seen.sort((a, b) => a - b); const db = v => Math.round(20 * Math.log10(v + 1e-9)); done({ usual: db(seen[seen.length >> 1]), loudest: db(seen.at(-1)) }); }, 15);
}), [ms, what, band]);

await t.run(async name => {
  await touch(); await wait(2500); check('running in the city', await state() === 'running'); /* between two cars */ let city = await level(1200); for (let k = 0; k < 6; k++) { const n = await level(1200); if (n.usual < city.usual) city = n; } await shot('city'); check('the city can be heard', city.usual > -50, JSON.stringify(city));
  // Whatever happens has to stand out from the murmur, or it seems to be missing half of the time.
  const over = {}; for (const what of ['click()', 'step(0.15, 0)', 'success()', 'failure()', 'cash()', 'chat()', 'door()', 'bite()', 'splash(1, 5, 0)', 'horn(10, 0)', "siren('police', 20, 0)"]) { over[what.split('(')[0]] = (await level(700, what)).loudest - city.usual; await wait(250); }
  check('everything that happens is clearly louder than the city', Object.values(over).every(n => n >= 6), JSON.stringify(over));
  // Another tab, a locked screen
  const hide = on => p.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await hide(true); await wait(400); const away = await state(); await hide(false); await wait(500); check('rests while the page is hidden and comes back', away === 'suspended' && await state() === 'running', `${away}, ${await state()}`);
  // A call: the system takes the sound away and nobody tells the page
  const menu = async app => { if (phone) await p.locator('.dock button', { hasText: 'Quản lý' }).tap(); else await p.keyboard.press('KeyP'); const l = p.locator('.app', { hasText: app }); if (phone) await l.tap(); else await l.click(); }, note = p.locator('.heard');
  await menu('Cài đặt'); await note.scrollIntoViewIfNeeded(); check('the settings say that it is heard', (await note.innerText()).includes('Tiếng đang bật')); await p.evaluate(() => window.realm.sound.speaker.now.suspend()); await wait(1300); await shot('lost'); check('and that it was taken away', (await note.innerText()).includes('ngắt tiếng'));
  const test = p.getByRole('button', { name: 'Nghe thử' }); if (phone) await test.tap(); else await test.click(); const chime = level(900); check('one touch brings it back', await p.waitForFunction(() => window.realm.sound.running, null, { timeout: 2000 }).then(() => true, () => false)); await chime; await wait(1300); check('the settings know', (await note.innerText()).includes('Tiếng đang bật'));
  if (phone) await test.tap(); else await test.click(); const heard = await level(700); check('the button plays something', heard.loudest > city.usual + 6, JSON.stringify(heard)); await p.keyboard.press('Escape'); await wait(400);
  // Sound that stands still although it is said to run is replaced
  await p.evaluate(() => { const s = window.realm.sound.speaker; window.old = s.now; Object.defineProperty(s.now, 'currentTime', { configurable: true, get: () => 5 }); }); await wait(4500); await touch(); await wait(600); check('dead sound is built anew', await p.evaluate(() => window.old.state === 'closed' && window.realm.sound.speaker.now !== window.old && window.realm.sound.running)); await wait(1500); const again = await level(1500); check('and heard again', again.usual > -50, JSON.stringify(again));
  // The sea and the stream
  for (const [kind, bed, inland] of [['sea', 'sea', [845, 0]], ['stream', 'stream', null]]) {
    const at = await p.evaluate(kind => { const q = window.realm.map.piers.find(q => q.kind === kind), d = q.decks.at(-1); return { x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2 }; }, kind); await t.leave(); place(name, at.x, at.z); await t.enter(); await wait(5000); const b = await beds(), n = await level(2500); check(`water is heard at the ${kind}`, b[bed] > 0.05, `${JSON.stringify(b)} ${JSON.stringify(n)}`);
    if (inland) { await t.leave(); place(name, ...inland); await t.enter(); await wait(3500); const b = await beds(); check('but not in the park', b[bed] < 0.002, JSON.stringify(b)); }
  }
});
