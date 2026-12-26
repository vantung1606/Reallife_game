// The words of the guide without a plate, the tasks of the day, the path of ten chapters, and the rewards.
// Usage: node Tools/tests/journey.mjs <output prefix> [chrome|msedge] [desktop|phone]
import { play, record } from './player.mjs';
const [prefix = 'journey-', channel = 'chrome', screen = 'desktop'] = process.argv.slice(2), phone = screen === 'phone';
const { p, check, shot, run } = await play(prefix, channel, screen);
await run(async name => {
await p.waitForTimeout(1500);
const bare = () => p.locator('.quest').evaluate(e => { const s = getComputedStyle(e); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.boxShadow === 'none'; });
check('the guide is only words, without a plate', await bare(), await p.locator('.quest').innerText().then(t => t.replaceAll('\n', ' | '))); await shot('1-guide');
const fold = p.getByRole('button', { name: 'Mở rộng nhiệm vụ' }); if (await fold.count()) await fold.click(); await p.waitForTimeout(400); check('and stays so when it is opened', await bare()); await shot('2-guide-open');
await p.getByRole('button', { name: 'Bỏ qua' }).click(); await p.getByRole('button', { name: 'Bỏ hết' }).click(); await p.waitForTimeout(800); const known = p.getByRole('button', { name: 'Đã hiểu' }); if (await known.count()) await known.click();
await p.locator('.quest.next').waitFor({ timeout: 15000 }); check('without the guide the next goal is shown', /Chương 1/.test(await p.locator('.quest.next').innerText()), await p.locator('.quest.next').innerText().then(t => t.replaceAll('\n', ' | '))); await shot('3-next');
const open = () => (phone ? p.locator('.dock button').first() : p.locator('.top button').first()).click(), close = () => p.evaluate(() => (document.querySelector('.drawer header button[aria-label="Đóng"]') ?? document.querySelector('.phone button[aria-label^="Đóng"]'))?.click());
await open(); const tasks = p.locator('.weekly li'); await tasks.first().waitFor(); await p.waitForTimeout(500); check('three tasks and the bonus of today', await tasks.count() === 4); await shot('4-today');
await p.getByRole('tab', { name: 'Lộ trình' }).click(); await p.waitForTimeout(400); check('the path has ten chapters, the first one laid open', await p.locator('.path > li').count() === 10 && await p.locator('.path .body').count() === 1); await shot('5-path');
await p.locator('.path .head').nth(9).click(); await p.waitForTimeout(400); check('a chapter far ahead can be read', /quy hoạch Nova City/.test(await p.locator('.path .body').innerText())); await p.locator('.path .body').scrollIntoViewIfNeeded(); await shot('6-architect');
// What the city would have recorded after an evening of playing.
record(name, `WITH c AS (SELECT id, user_id FROM characters WHERE name = :'who'), e AS (INSERT INTO employment(character_id, job_title, hourly_wage, ended_at) SELECT id, 'Thử việc', 100, now() FROM c RETURNING id, character_id),
  t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) SELECT 'salary', 'test:' || id, 'shift-of-test', 'Lương' FROM c RETURNING id),
  n AS (INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE WHEN a.code IS NULL THEN 10000 ELSE -10000 END, 0 FROM t, ledger_accounts a WHERE a.code = 'CITY_TREASURY' OR a.id = (SELECT w.ledger_account_id FROM wallets w JOIN c ON c.id = w.character_id))
  INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) SELECT e.id, now(), now() + interval '1 minute', 10000, 0, t.id FROM e, t;
  INSERT INTO npc_acquaintances(character_id, npc_id) SELECT c.id, n.id FROM characters c, (SELECT id FROM npc_profiles LIMIT 3) n WHERE c.name = :'who';
  UPDATE tutorial_progress SET done = 7 WHERE character_id = (SELECT id FROM characters WHERE name = :'who');`);
await p.getByRole('tab', { name: 'Hôm nay' }).click(); await close(); await p.waitForTimeout(500); await open(); const take = p.locator('.weekly button.primary'); await take.first().waitFor({ timeout: 15000 });
const cash = () => p.evaluate(async () => (await window.realm.api?.wallet?.(window.realm.id))?.balance ?? null); const before = await cash(); check('two tasks are ready to be paid', await take.count() === 2); await shot('7-ready');
await take.first().click(); await p.locator('.weekly .got').first().waitFor(); check('a reward is taken once', await take.count() === 1, await p.locator('.note').innerText()); const after = await cash(); if (before !== null) check('and the money arrived', after > before, `${before} ${after}`);
await p.getByRole('tab', { name: 'Lộ trình' }).click(); await p.getByRole('button', { name: /sang chương mới/ }).click(); await p.locator('.path > .done').first().waitFor(); check('the first chapter is finished and the second begins', /Đứng vững/.test(await p.locator('.path > .now').innerText()), await p.locator('.note').innerText()); await shot('8-second');
await close(); await p.waitForTimeout(600); await shot('9-street');
}, null, true);
