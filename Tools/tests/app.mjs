// The scripts that the Android app lends the page (Android/…/MainActivity.java), run against the game in a browser that has what a page inside an app has.
// Usage: node Tools/tests/app.mjs <screenshot-prefix> [chrome|msedge]
import { readFileSync } from 'node:fs';
import { play, letters } from './player.mjs';
const java = readFileSync(new URL('../../Android/app/src/main/java/com/vantung1606/novacity/MainActivity.java', import.meta.url), 'utf8'), text = name => new RegExp(name + ' = """\\n([\\s\\S]*?)"""').exec(java)[1], LENT = text('LENT'), ESCAPE = text('ESCAPE');
const t = await play(process.argv[2], process.argv[3] ?? 'chrome', 'landscape'), { p, shot } = t, wrong = [], check = (n, ok, d) => { t.check(n, ok, d); if (!ok) wrong.push(n); }, wait = ms => p.waitForTimeout(ms), url = process.env.REALM_URL ?? 'http://127.0.0.1:8090', said = () => p.evaluate(() => window.said), back = async () => { await p.evaluate(ESCAPE); await wait(700); };
p.on('pageerror', e => check('no error on the page', false, e.message));
try {
  // A page inside an app cannot ask for the whole screen; it has it already.
  await p.addInitScript(() => { window.said = []; window.NovaApp = { postMessage: m => window.said.push(JSON.parse(m)) }; Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }); delete Element.prototype.requestFullscreen; });
  await p.addInitScript(LENT); await p.goto(url + '/?stats'); await p.locator('.sign form').waitFor(); check('the page knows that it is an app', await p.evaluate(() => navigator.standalone)); check('no advice about the address bar', !await p.locator('.screen-help').count());
  await p.getByRole('button', { name: 'Tạo tài khoản mới' }).tap(); const user = 'play' + letters(9); for (const [f, v] of [['Tên đăng nhập', user], ['Email', user + '@test.local']]) await p.getByLabel(f).fill(v); for (const f of ['password', 'repeat']) await p.locator(`.sign [name=${f}]`).fill('e2e-Password-1'); await p.locator('.sign form .primary').tap();
  await p.getByRole('button', { name: 'Tạo nhân vật' }).tap(); await p.locator('.creator .cc-card').first().waitFor(); check('forms may stay upright', !(await said()).some(m => m.turn === 'landscape'));
  await p.getByRole('button', { name: 'Hoàn tất' }).tap(); await p.getByLabel('Tên nhân vật').fill('Hoa ' + letters(9)); await p.getByRole('button', { name: 'Bắt đầu cuộc sống' }).tap(); await p.locator('.arrival h2').waitFor(); await wait(600); check('the city asks the app to lie down', (await said()).filter(m => m.turn).at(-1)?.turn === 'landscape', JSON.stringify(await said()));
  await p.getByRole('button', { name: 'Bắt đầu', exact: true }).tap(); await p.locator('.quest').waitFor(); await wait(1500); await shot('city');
  await p.locator('.who').tap(); await p.locator('.state button', { hasText: 'Cài đặt' }).tap(); await p.getByLabel('Tự xoay ngang khi chơi').waitFor(); await wait(400); await shot('settings'); let n = 0; while (await p.getByLabel('Tự xoay ngang khi chơi').count() && n < 3) { await back(); n++; } check('the back key closes a window', !await p.getByLabel('Tự xoay ngang khi chơi').count(), `${n}`);
  // Pictures: a link on the page, and one that a script presses without putting it on the page.
  await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 8; const b = await new Promise(r => c.toBlob(r)), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'một.png'; document.body.append(a); a.click(); a.remove(); const d = document.createElement('a'); d.href = u; d.download = 'hai.png'; d.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }); await wait(1200);
  const saves = (await said()).filter(m => 'save' in m); check('each picture is handed over once', saves.map(m => m.name).sort().join() === 'hai.png,một.png' && saves.every(m => m.save.startsWith('data:image/png;base64,')), saves.map(m => m.name).join());
} catch (e) { check('scenario finished', false, e.message.slice(0, 500)); await shot('stopped'); }
await p.context().browser().close(); console.log(wrong.length ? `${wrong.length} failed` : 'all passed'); process.exit(wrong.length ? 1 : 0);
