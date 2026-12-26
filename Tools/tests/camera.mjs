// Every way of looking at the world, in the real game, and settings that survive a reload.
// Usage: node Tools/tests/camera.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const { p, check, shot, run } = await play(...process.argv.slice(2));
const view = () => p.evaluate(() => { const v = window.realm.view, c = v.camera.position; return { mode: v.mode, y: c.y, away: Math.hypot(c.x - window.realm.player.x, c.z - window.realm.player.z), fov: v.camera.fov, x: c.x }; });
await run(async () => {
  await p.waitForTimeout(2500); await shot('follow'); const start = await view(); check('starts behind the player', start.mode === 'follow' && start.away > 1 && start.away < 6, start.away.toFixed(1) + ' m');
  await p.keyboard.press('KeyV'); await p.waitForTimeout(1200); await shot('eyes'); const eyes = await view(); check('looks through the eyes', eyes.mode === 'eyes' && eyes.away < 0.3 && eyes.y > 1.4 && eyes.y < 2);
  const at = await p.evaluate(() => ({ ...window.realm.player })); await p.keyboard.down('KeyS'); await p.waitForTimeout(900); await p.keyboard.up('KeyS'); check('walks in this view', await p.evaluate(a => Math.hypot(window.realm.player.x - a.x, window.realm.player.z - a.z) > 1, at));
  await p.keyboard.press('KeyV'); await p.keyboard.press('KeyK'); await p.waitForTimeout(1500); await shot('cinema'); check('films the player', (await view()).mode === 'cinema'); await p.waitForTimeout(9000); await shot('cinema2'); check('and changes the shot', (await view()).away > 0.5);
  await p.keyboard.press('KeyG'); await p.waitForTimeout(3000); const a = await view(), me = await p.evaluate(() => ({ ...window.realm.player })); await p.keyboard.down('KeyD'); await p.waitForTimeout(1500); await p.keyboard.up('KeyD'); await p.waitForTimeout(500); const b = await view(); await shot('sky'); check('flies over the city', a.mode === 'sky' && a.y > 20 && Math.abs(b.x - a.x) > 20, `${Math.abs(b.x - a.x).toFixed(0)} m`); check('while the player stays put', await p.evaluate(m => Math.hypot(window.realm.player.x - m.x, window.realm.player.z - m.z) < 0.1, me));
  await p.getByRole('button', { name: 'Bay', exact: true }).click(); await p.waitForTimeout(1500); check('and returns', (await view()).away < 8);
  await p.keyboard.press('KeyP'); await p.locator('.app', { hasText: 'Cài đặt' }).click(); await p.locator('.camera .slider', { hasText: 'Góc nhìn rộng' }).locator('input').fill('70'); await p.locator('.camera .check', { hasText: 'Đảo chiều' }).locator('input').check(); await shot('settings'); await p.waitForTimeout(300); check('a wider lens works at once', (await view()).fov === 70);
  check('and is kept', await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('realm.camera')); return s.fov === 70 && s.invertY === true; })); await p.getByRole('button', { name: 'Đặt lại máy quay' }).click(); await p.waitForTimeout(300); check('and can be reset', (await view()).fov === 52);
});
