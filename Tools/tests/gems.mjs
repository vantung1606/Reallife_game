// Diamonds in the real game: a quest of the week is claimed, diamonds become money and an outfit, and an order is paid by a bank transfer.
// The last part needs a server that knows an account: Realm__TopUp__BankNumber=970416 Realm__TopUp__BankName=… Realm__TopUp__Account=257678859 Realm__TopUp__Holder=… Realm__TopUp__Secret=… (16 characters or more), also given to this script.
// Usage: node Tools/tests/gems.mjs <screenshot-prefix> [chrome|msedge] [desktop|phone]
import { createHmac } from 'node:crypto';
import { play, record } from './player.mjs';
const [prefix, channel, screen] = process.argv.slice(2), { p, check, shot, run } = await play(prefix, channel, screen), page = p.locator(':is(.phone, .drawer) .page'), url = process.env.REALM_URL ?? 'http://127.0.0.1:8090', secret = process.env.Realm__TopUp__Secret;
const app = async name => { await p.locator('.drawer.away').waitFor({ state: 'detached' }); if (!await p.locator('.launcher').count()) await p.getByRole('button', { name: /^Menu/ }).first().click(); await p.locator('.app', { hasText: name }).click(); };
const number = async s => Number((await p.locator(s).first().textContent()).replace(/[^\d,]/g, '').replace(',', '.'));
await run(async mine => {
  record(mine, `INSERT INTO employment(character_id, job_title, hourly_wage) SELECT id, 'Thử việc', 100 FROM characters WHERE name = :'who';
    WITH e AS (SELECT e.id FROM employment e JOIN characters c ON c.id = e.character_id WHERE c.name = :'who'), t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) SELECT 'salary', 'test:' || e.id, 'shift-00' || k, 'Lương thử' FROM e, generate_series(1, 5) k RETURNING id),
      b AS (INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE WHEN a.code IS NULL THEN 5000 ELSE -5000 END, 0 FROM t, ledger_accounts a WHERE a.code = 'CITY_TREASURY' OR a.id = (SELECT w.ledger_account_id FROM wallets w JOIN characters c ON c.id = w.character_id WHERE c.name = :'who') RETURNING 1)
    INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) SELECT e.id, now() + make_interval(secs => 10 * row_number() OVER ()), now() + make_interval(secs => 10 * row_number() OVER () + 5), 5000, 0, t.id FROM e, t`);
  await app('Kim cương'); await page.locator('.weekly li').first().waitFor(); check('five quests a week', await page.locator('.weekly li').count() === 5); check('starts without diamonds', await number('.treasure b') === 0);
  await page.locator('.weekly li', { hasText: 'Chăm chỉ đi làm' }).getByRole('button').click(); await page.locator('.note', { hasText: 'Bạn nhận được 10' }).waitFor(); check('the reward arrives', await number('.treasure b') === 10); await shot('weekly');
  record(mine, "INSERT INTO gem_entries(user_id, amount, kind, key) SELECT user_id, 90, 'weekly', 'test-' || id FROM characters WHERE name = :'who'");
  await page.getByRole('tab', { name: 'Đổi và mua' }).click(); await page.getByLabel('Số kim cương muốn đổi').fill('5'); await page.getByRole('button', { name: /^Đổi lấy 100 RC/ }).click(); await page.locator('.note', { hasText: 'Đã đổi 5' }).waitFor(); check('diamonds become money', await number('.treasure b') === 95); await shot('spend');
  await page.getByRole('button', { name: 'Mua trang phục nghề và vest' }).click(); await p.locator('.tailor li').first().waitFor(); await shot('tailor'); const n = await p.locator('.tailor li').count(); await p.locator('.tailor li').first().getByRole('button', { name: /kim cương/ }).click(); await p.waitForFunction(n => document.querySelectorAll('.tailor li').length < n, n);
  await p.getByRole('button', { name: 'Mặc bộ này' }).click(); await p.waitForTimeout(1500); check('the outfit that was bought is worn', await p.evaluate(() => /^fit_/.test(window.realm.look.items[0]) && !document.querySelector('.panel .error')), await p.evaluate(() => window.realm.look.items.join())); await shot('worn');
  if (screen === 'phone') await p.locator('.drawer header button').last().click(); else await p.keyboard.press('KeyO');
  await app('Kim cương'); await page.getByRole('tab', { name: 'Nạp' }).click();
  if (!secret) { check('topping up says that it is closed', /chưa mở/.test(await page.textContent())); return; }
  await page.locator('.packs button').first().click(); await page.locator('.order img').waitFor(); await p.waitForTimeout(600); await shot('order'); const code = await page.locator('.order dd b').textContent(), before = await number('.treasure b');
  const body = JSON.stringify({ id: Date.now(), gateway: 'Test', transactionDate: '2026-12-26 11:08:33', accountNumber: process.env.Realm__TopUp__Account, content: `NGUYEN VAN A ${code}`, transferType: 'in', transferAmount: 10000, referenceCode: 'FT1' }), at = Math.floor(Date.now() / 1000);
  const answer = await fetch(url + '/api/v1/payments/sepay', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SePay-Timestamp': String(at), 'X-SePay-Signature': 'sha256=' + createHmac('sha256', secret).update(`${at}.${body}`).digest('hex') }, body }); check('the bank is answered', (await answer.text()) === '{"success":true}');
  await page.locator('.note', { hasText: code }).waitFor({ timeout: 12000 }); check('the transfer brings the diamonds by itself', await number('.treasure b') === before + 50); await shot('paid');
});
