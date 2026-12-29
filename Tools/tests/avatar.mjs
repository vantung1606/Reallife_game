// The card behind the avatar: it can be seen, pressed and closed on every screen, and every button of it opens something.
// Usage: node Tools/tests/avatar.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone|landscape]
import { play } from './player.mjs';
const [prefix, channel = 'chrome', screen = 'landscape'] = process.argv.slice(2), { p, check, shot, run } = await play(prefix, channel, screen), press = l => (screen === 'desktop' ? l.click() : l.tap()), wait = ms => p.waitForTimeout(ms), card = p.locator('.av-pop');
await p.addInitScript(() => localStorage.setItem('realm.quality', 'tiny'));
await run(async () => {
  await wait(1500); const later = p.getByRole('button', { name: 'Để sau' }); if (await later.count()) await press(later.first()); await wait(400); await press(p.locator('.av-btn')); await wait(600); await shot('card');
  check('the card can be seen', await card.isVisible()); check('it lies inside the screen and on top', await card.evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && [...e.querySelectorAll('.av-pop-acts button')].every(b => { const q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)); }); }));
  await press(card.getByRole('button', { name: 'Đóng' })); await wait(400); check('it closes', await card.count() === 0);
  for (const word of ['Hồ sơ', 'Sức khỏe', 'Cài đặt', 'Tủ đồ']) { await press(p.locator('.av-btn')); await wait(400); await press(card.getByRole('button', { name: word })); await wait(1200); const open = await p.evaluate(() => [...document.querySelectorAll('.win, .drawer, .wardrobe, .creator')].some(e => e.checkVisibility({ visibilityProperty: true }))); await shot(word === 'Tủ đồ' ? 'clothes' : 'page'); check(`${word} opens`, open); if (word === 'Tủ đồ') break; await p.keyboard.press('Escape'); await wait(700); }
});
