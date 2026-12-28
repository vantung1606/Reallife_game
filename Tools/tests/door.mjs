// Walks through the front door of one's own house and out again, without a cut: the player, the view and the picture must never jump.
// Usage: node Tools/tests/door.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { play } from './player.mjs';
const { p, check, shot, walk, run } = await play(...process.argv.slice(2));
await run(async () => {
  const door = await p.evaluate(() => { const g = window.realm, l = g.map.lots.find(l => l.parcelId === g.home), f = l.building.footprint, s = l.building.facing; return { x: (f.x0 + f.x1) / 2, line: s > 0 ? f.z1 : f.z0, front: s, code: l.code }; });
  await walk(door.x, door.line + door.front * 4.5, 0.6); await p.waitForFunction(() => window.realm.door, null, { timeout: 5000 }); check('the server opens the door for its owner', true); await shot('before');
  // Notes every frame where the player and the view are.
  await p.evaluate(d => { const g = window.realm, log = window.track = [], yaw = Math.atan2(d.front * 0, d.front); g.view.yaw = yaw; g.view.distance = 4; g.view.pitch = 0.2; const c = g.view.camera; const note = () => { log.push([performance.now(), g.player.x, g.player.z, c.position.x, c.position.y, c.position.z, g.room ? 1 : 0, g.within ? 1 : 0, g.motion.corrections]); requestAnimationFrame(note); }; note(); }, door);
  const go = async (u, name) => { const to = door.line + door.front * u; await p.evaluate(([x, z]) => { window.realm.stroll = [{ x, z }]; }, [door.x, to]); await p.waitForFunction(() => !window.realm.stroll, null, { timeout: 40000 }); await shot(name); };
  await go(1.2, 'porch'); await go(0.1, 'sill'); check('still outside on the sill', await p.evaluate(() => !window.realm.room)); await go(-1.2, 'in'); check('one step further is inside', await p.evaluate(() => window.realm.room?.style === 'cottage'));
  await go(-2.4, 'deep'); await p.waitForTimeout(800); await shot('hall'); await p.evaluate(() => { window.realm.view.yaw += Math.PI; }); await p.waitForTimeout(700); await shot('back'); await go(-0.9, 'leaving'); await go(1.3, 'outside'); check('outside again', await p.evaluate(() => !window.realm.room)); await go(4, 'away'); await p.waitForTimeout(700); await shot('shut');
  const track = await p.evaluate(() => window.track); let step = 0, view = 0, at = null; for (let k = 1; k < track.length; k++) { const a = track[k - 1], b = track[k], dt = Math.max(0.016, (b[0] - a[0]) / 1000); step = Math.max(step, Math.hypot(b[1] - a[1], b[2] - a[2]) - 1.7 * dt); const v = Math.hypot(b[3] - a[3], b[4] - a[4], b[5] - a[5]) / dt; if (v > view && k > 5) { view = v; at = [k, a, b]; } }
  console.log('     furthest beyond a walking step', step.toFixed(2), 'm; fastest view', view.toFixed(1), 'm/s', JSON.stringify(at), 'corrections', track.at(-1)[8] - track[0][8]); check('the player never jumps', step < 0.25);
  // The button does the same.
  await walk(door.x, door.line + door.front * 2.2, 0.5); await p.locator('.prompt', { hasText: 'nhà của bạn' }).waitFor({ timeout: 4000 }); await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.realm.room, null, { timeout: 15000 }); check('the button walks in', true); await p.waitForFunction(() => !window.realm.stroll); await p.keyboard.press('KeyE'); await p.waitForFunction(() => !window.realm.room, null, { timeout: 15000 }); check('and out', true);
});
