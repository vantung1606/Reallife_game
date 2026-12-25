// Shared by the play-throughs: a browser with one player in the city, and steering along free paths.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../WebClient/package.json', import.meta.url))('playwright-core');
export const letters = n => Array.from({ length: n }, () => String.fromCharCode(97 + Math.random() * 26)).join('');
export async function play(prefix, channel = 'chrome', screen = 'desktop') {
const url = (process.env.REALM_URL ?? 'http://127.0.0.1:8090') + '/?stats', browser = await chromium.launch({ channel, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await browser.newContext({ locale: 'vi-VN', ...(screen === 'phone' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }) })).newPage(), problems = [], results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'ok  ' : 'FAIL', name, detail); }, shot = n => p.screenshot({ path: prefix + n + '.png' });
p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error') problems.push(m.text().slice(0, 300)); });
/** Steers with the W key along a path found on the room's own furniture list. */
async function walk(x, z, near) {
  const path = await p.evaluate(([x, z]) => {
    const g = window.realm, r = g.room, me = g.player; if (!r) return [[x, z]]; const C = 0.2, free = (a, b) => a > r.x0 + 0.32 && a < r.x1 - 0.32 && b > r.z0 + 0.32 && b < r.z1 - 0.32 && !r.solids.some(s => a > s[0] - 0.33 && a < s[2] + 0.33 && b > s[1] - 0.33 && b < s[3] + 0.33);
    const from = new Map([['0,0', null]]), queue = [[0, 0]]; let best = [0, 0], away = 1e9; const at = c => [me.x + c[0] * C, me.z + c[1] * C];
    while (queue.length) { const c = queue.shift(), [a, b] = at(c), d = Math.hypot(a - x, b - z); if (d < away) { away = d; best = c; } for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [c[0] + i, c[1] + j], k = n.join(); if (!from.has(k) && free(...at(n))) { from.set(k, c); queue.push(n); } } }
    const out = []; for (let c = best; c; c = from.get(c.join())) out.unshift(at(c)); return out;
  }, [x, z]);
  await p.evaluate(() => { window.realm.input.walk = !!window.realm.room; }); await p.keyboard.down('KeyW');
  const ok = await p.evaluate(([path, near]) => new Promise(done => { let k = 0; const t0 = performance.now(), end = path.at(-1), timer = setInterval(() => { const g = window.realm, me = g.player; while (k < path.length - 1 && Math.hypot(path[k][0] - me.x, path[k][1] - me.z) < 0.3) k++; if (Math.hypot(end[0] - me.x, end[1] - me.z) < near) { clearInterval(timer); done(true); } if (performance.now() - t0 > 40000) { clearInterval(timer); done(false); } g.view.yaw = Math.atan2(me.x - path[k][0], me.z - path[k][1]); }, 16); }), [path, near]);
  await p.keyboard.up('KeyW'); await p.waitForTimeout(350); return ok;
}
async function join() {
  const user = 'play' + letters(9); await p.goto(url); await p.getByRole('button', { name: 'Tạo tài khoản mới' }).click(); await p.getByLabel('Tên đăng nhập').fill(user); await p.getByLabel('Email').fill(user + '@test.local'); await p.getByLabel('Mật khẩu mới').fill('e2e-Password-1'); await p.getByLabel('Nhập lại').fill('e2e-Password-1'); await p.locator('.sign form .primary').click();
  await p.locator('.creator .slider').first().waitFor({ timeout: 40000 }); await p.getByLabel('Tên nhân vật').fill('Hoa ' + letters(9)); await p.getByRole('button', { name: 'Bắt đầu cuộc sống' }).click(); await p.locator('.who').waitFor({ timeout: 20000 }); await p.getByRole('button', { name: 'Đã hiểu' }).click(); await p.evaluate(() => { window.realm.hour = 10; });
}
/** From the start square into the hospital. Returns the spot in front of its door. */
async function hospital() {
  const door = await p.evaluate(() => { const b = window.realm.map.lots.find(l => l.kind === 'hospital').building, f = b.footprint; return [Math.min(f.x1 - 2, Math.max(f.x0 + 2, window.realm.player.x)), b.facing > 0 ? f.z1 + 2 : f.z0 - 2]; });
  check('walks to the building', await walk(...door, 0.8)); await p.locator('.prompt', { hasText: 'Vào Bệnh viện' }).waitFor({ timeout: 3000 }); await shot('door'); await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.realm.room); await p.waitForTimeout(1500); return door;
}
async function run(scenario) {
  try { await join(); await scenario(); } catch (e) { check('scenario finished', false, e.message.slice(0, 500)); await shot('error').catch(() => {}); }
  check('no browser errors', !problems.length, [...new Set(problems)].slice(0, 5).join(' | ')); await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
}
return { p, check, shot, walk, hospital, run };
}
