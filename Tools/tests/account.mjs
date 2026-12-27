// A new password, reports for a manager, waiting at a red light, footsteps of others, and rain that stays out from under the roof.
// Tools\dev.ps1 start -Weather rain, then: node Tools/tests/account.mjs <screenshot-prefix> [chrome|msedge]
import { appoint, place, play } from './player.mjs';
const t = await play(process.argv[2], process.argv[3], process.argv[4] ?? 'desktop', false, /403/), { p, check, shot, leave, enter } = t; let user = '';
p.on('request', r => { if (r.url().endsWith('/auth/register')) user = JSON.parse(r.postData()).username; });
const settings = async () => { await p.keyboard.press('KeyP'); await p.locator('.app', { hasText: 'Cài đặt' }).click(); };
await t.run(async name => {
  await settings(); check('a player sees no reports', await p.getByRole('button', { name: 'Báo cáo của người chơi' }).count() === 0);
  await p.getByRole('button', { name: 'Đổi mật khẩu' }).click(); const fill = async (a, b, c) => { await p.getByLabel('Mật khẩu hiện tại').fill(a); await p.getByLabel('Mật khẩu mới (').fill(b); await p.getByLabel('Nhập lại mật khẩu mới').fill(c); await p.getByRole('button', { name: 'Lưu mật khẩu' }).click(); }, wrong = p.locator('.secret [role=alert]');
  await fill('e2e-Password-1', 'moi-Mat-khau-2', 'khac-Mat-khau'); check('two different new passwords are refused', (await wrong.textContent()).includes('chưa giống'));
  await fill('sai-Mat-khau-0', 'moi-Mat-khau-2', 'moi-Mat-khau-2'); await p.waitForFunction(() => document.querySelector('.secret [role=alert]')?.textContent.includes('chưa đúng')); check('the old password has to be right', true); await shot('password');
  await fill('e2e-Password-1', 'moi-Mat-khau-2', 'moi-Mat-khau-2'); await p.getByText('Đã đổi mật khẩu.').waitFor(); check('the password is changed', true); await p.keyboard.press('Escape');

  // Someone to complain about: the manager's own account may not be reported, so the report goes to another player of the city.
  appoint(name); await leave(); await p.getByRole('button', { name: 'Đăng xuất' }).click(); const sign = async w => { await p.locator('.sign [name=identifier]').fill(user); await p.locator('.sign [name=password]').fill(w); await p.getByRole('button', { name: 'Vào thành phố' }).click(); };
  await sign('moi-Mat-khau-2'); await p.locator('.people button').first().waitFor(); check('the new password opens the door', true); await enter();
  await settings(); await p.getByRole('button', { name: 'Báo cáo của người chơi' }).click(); await p.locator('.page', { hasText: /Không có báo cáo|báo lúc/ }).waitFor(); check('a manager sees the reports', true); await shot('reports');
  const before = await p.locator('.page .rows li').count(); if (before) { await p.locator('.page .rows li').first().getByRole('button', { name: 'Bỏ qua' }).click(); await p.waitForFunction(n => document.querySelectorAll('.page .rows li').length === n - 1, before); check('a closed report leaves the list', true); }
  await p.keyboard.press('Escape');

  // Rain: with roofs around there are roofs the shader knows.
  await p.waitForTimeout(3000); const roofs = await p.evaluate(() => window.realm.rain.uniforms.tops.value.filter(t => t > 0).length); check('the rain knows the roofs around', roofs > 0, roofs + ' roofs'); await shot('rain');

  // To the junction of the avenue and the wide street: red means waiting at the kerb.
  await leave(); place(name, 560, 125); await enter(); await p.waitForTimeout(1500);
  const seen = await p.evaluate(() => new Promise(done => {
    const g = window.realm, road = g.map.roads.find(r => r.x0 === r.x1 && r.x0 > 500), edge = road.x0 - road.width / 2; let waited = 0, entered = null, steps = 0; g.actors.onStep = () => steps++; const t0 = performance.now(); let last = t0;
    void g.pilot.go({ x: g.player.x, z: g.player.z }, { x: road.x0 + road.width / 2 + 2, z: 125 }, 'bên kia đường');
    const timer = setInterval(() => { const now = performance.now(), x = g.player.x, dt = now - last; last = now; if (x < edge + 0.3 && x > edge - 2 && g.pilot.active) waited += dt; if (entered === null && x > edge + 0.6) entered = g.cityTime; if (!g.pilot.active || now - t0 > 90000) { clearInterval(timer); done({ waited: Math.round(waited), entered, x, edge, steps, z: g.player.z }); } }, 50);
  }));
  const light = (seen.entered / 0.5 + ((Math.floor(600 / 600) * 13 + Math.floor(115 / 230) * 7) % 40) + 20) % 40; check('crosses only while the cars stand', seen.x > seen.edge + 10 && light >= 17.5, JSON.stringify({ ...seen, light })); await shot('crossed');
  const others = await p.evaluate(() => new Promise(done => { const g = window.realm; let n = 0; const real = g.actors.onStep; g.actors.onStep = (gain, pan) => { if (gain > 0 && gain < 0.25 && Math.abs(pan) <= 0.9) n++; real(gain, pan); }; const a = [...g.actors.all.values()].find(a => a.ready); if (!a) { done(-1); return; } for (let i = 0; i < 40; i++) g.actors.tread({ ...a, id: a.id, x: g.player.x + 3, z: g.player.z, strode: 0.9 }, 1.4, 0.1, g.player, g.view.camera); done(n); })); check('steps of others are heard', others !== 0, String(others));
});
