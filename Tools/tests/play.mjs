// Plays the real game in an installed browser: register, create a character, walk, meet another player, chat, search, buy land.
// Usage: node Tools/tests/play.mjs <screenshot-prefix> [chrome|msedge]      Server: REALM_URL or http://127.0.0.1:8090
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../WebClient/package.json', import.meta.url))('playwright-core');
const [prefix, channel = 'chrome'] = process.argv.slice(2), url = (process.env.REALM_URL ?? 'http://127.0.0.1:8090') + '/?stats';
const browser = await chromium.launch({ channel, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), problems = [], results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'ok  ' : 'FAIL', name, detail); };
const letters = n => Array.from({ length: n }, () => String.fromCharCode(97 + Math.random() * 26)).join('');
const stats = p => p.evaluate(() => JSON.parse(JSON.stringify(window.realm.diagnostics)));
const shot = (p, n) => p.screenshot({ path: `${prefix}${n}.png` });

async function join(gender, look) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'vi-VN' }), p = await context.newPage(), user = 'e2e' + letters(9), name = (gender === 'Nam' ? 'Minh ' : 'Lan ') + letters(9);
  p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error') problems.push(m.text().slice(0, 300)); });
  const t0 = Date.now(); await p.goto(url); await p.getByRole('button', { name: 'Tạo tài khoản mới' }).click(); if (look) { await p.waitForFunction(() => !document.querySelector('.progress')); await p.waitForTimeout(500); await shot(p, 'login'); }
  await p.getByLabel('Tên đăng nhập').fill(user); await p.getByLabel('Email').fill(user + '@test.local'); await p.getByLabel('Mật khẩu mới').fill('e2e-Password-1'); await p.getByLabel('Nhập lại').fill('e2e-Password-1'); await p.locator('.sign form .primary').click();
  await p.locator('.creator .slider').first().waitFor({ timeout: 40000 }); const loaded = Date.now() - t0; await p.getByRole('radio', { name: gender, exact: true }).click();
  if (look) { await p.waitForTimeout(1200); await shot(p, 'creator-body'); await p.getByRole('tab', { name: 'Khuôn mặt' }).click(); await p.waitForTimeout(1500); await shot(p, 'creator-face'); }
  await p.getByLabel('Tên nhân vật').fill(name); await p.getByRole('button', { name: 'Bắt đầu cuộc sống' }).click(); await p.locator('.who').waitFor({ timeout: 20000 }); await p.waitForFunction(() => !document.querySelector('.banner'), null, { timeout: 15000 });
  return { p, name, loaded };
}
try {
  const a = await join('Nữ', true); console.log(`     page to creator: ${a.loaded} ms`); await a.p.getByRole('button', { name: 'Đã hiểu' }).click(); await a.p.waitForTimeout(2500); const time = await a.p.locator('.who time').textContent(), real = Date.now() / 2000 % 1440, [hh, mm] = time.split(':').map(Number); check('city clock follows the server', Math.abs((hh * 60 + mm - real + 2160) % 1440 - 720) < 3, time); check('sound runs after the first click', await a.p.evaluate(() => window.realm.sound.running));
  await a.p.evaluate(() => { window.realm.hour = 21; }); await a.p.waitForTimeout(700); await shot(a.p, 'night'); console.log(`     night: ${(await stats(a.p)).fps} fps`); await a.p.evaluate(() => { window.realm.hour = 10; }); await a.p.waitForTimeout(300); await shot(a.p, 'spawn');
  const before = await stats(a.p); await a.p.keyboard.down('KeyD'); await a.p.waitForTimeout(3000); await a.p.keyboard.up('KeyD'); await a.p.waitForTimeout(600); const after = await stats(a.p), moved = Math.hypot(after.player.x - before.player.x, after.player.z - before.player.z);
  check('player walks at jogging speed', moved > 8 && moved < 13, `${moved.toFixed(1)} m in 3 s, corrections ${after.corrections - before.corrections}`); await a.p.keyboard.down('KeyA'); await a.p.waitForTimeout(900); await shot(a.p, 'walk'); await a.p.keyboard.up('KeyA'); check('residents are visible', after.actors > 3, `${after.actors} in view`);
  const b = await join('Nam', false); await b.p.getByRole('button', { name: 'Đã hiểu' }).click(); await a.p.locator('.tag b', { hasText: b.name }).waitFor({ state: 'attached', timeout: 15000 }); check('players see each other', true);
  await b.p.locator('.chat input').fill('Chào bạn, mình mới tới!'); await b.p.keyboard.press('Enter'); await a.p.locator('.log', { hasText: 'Chào bạn, mình mới tới!' }).waitFor({ timeout: 5000 }); check('nearby chat arrives', true);
  await b.p.close(); await a.p.waitForTimeout(500);
  await a.p.getByRole('button', { name: /Tìm địa chỉ/ }).click(); await a.p.getByPlaceholder(/Số nhà/).fill('khu dan cu'); await a.p.waitForTimeout(900); if (!await a.p.locator('.panel .rows button').count()) await a.p.getByPlaceholder(/Số nhà/).fill('benh vien'); await a.p.locator('.panel .rows button').first().waitFor({ timeout: 5000 }); await a.p.locator('.panel .rows button').first().click(); await a.p.locator('.parcel dl').waitFor(); check('address search opens a parcel', true); await shot(a.p, 'parcel'); await a.p.locator('.parcel .close').click();
  // Small house plots are the cheapest; take the first one still for sale.
  const plots = await a.p.evaluate(() => window.realm.map.lots.filter(l => l.zone === 'R1').sort((m, n) => (m.bounds.x1 - m.bounds.x0) * (m.bounds.z1 - m.bounds.z0) - (n.bounds.x1 - n.bounds.x0) * (n.bounds.z1 - n.bounds.z0)).slice(0, 25).map(l => `${l.number} ${l.street}`)); let bought = '';
  for (const q of plots) { await a.p.getByRole('button', { name: /Tìm địa chỉ/ }).click(); await a.p.getByPlaceholder(/Số nhà/).fill(q); const row = a.p.locator('.panel .rows button').filter({ hasText: q + ',' }).first(); await row.click({ timeout: 5000 }); await a.p.locator('.parcel dl').waitFor(); const buy = a.p.getByRole('button', { name: /Mua với giá/ }); if (await buy.count()) { await buy.click(); await a.p.getByRole('button', { name: 'Mua đất' }).click(); await a.p.locator('.parcel .note').waitFor({ timeout: 8000 }); bought = q; break; } await a.p.locator('.parcel .close').click(); }
  check('buys land and becomes the owner', !!bought && /Chủ sở hữuBạn/.test(await a.p.locator('.parcel dl').textContent()), bought); await shot(a.p, 'bought'); await a.p.locator('.parcel .close').click();
  await a.p.keyboard.press('KeyO'); await a.p.getByRole('button', { name: 'Áo thun nữ' }).click(); await a.p.getByRole('button', { name: 'Mặc bộ này' }).click(); await a.p.waitForTimeout(2500); await a.p.waitForFunction(() => !document.querySelector('.banner')); check('changes clothes and reconnects', true); await a.p.keyboard.press('KeyO');
  for (const [n, label] of [['Mặt', 'face'], ['Phố', 'street'], ['Toàn cảnh', 'city']]) { await a.p.getByRole('button', { name: n, exact: true }).click(); await a.p.waitForTimeout(3000); await shot(a.p, label); const s = await stats(a.p); console.log(`     ${label}: ${s.fps} fps, ${s.calls} draw calls, ${(s.triangles / 1e6).toFixed(2)}M triangles, ${s.geometries} geometries, resolution ${s.ratio.toFixed(2)}`); }
  await a.p.reload(); await a.p.locator('.people button').first().waitFor({ timeout: 15000 }); check('session survives a reload', true);
} catch (e) { check('scenario finished', false, e.message.slice(0, 600)); for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${prefix}error${i}.png` }).catch(() => {}); }
check('no browser errors', !problems.length, [...new Set(problems)].slice(0, 5).join(' | ')); await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
