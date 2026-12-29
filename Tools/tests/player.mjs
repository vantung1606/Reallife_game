// Shared by the play-throughs: a browser with one player in the city, and steering along free paths.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(new URL('../../WebClient/package.json', import.meta.url))('playwright-core');
export const letters = n => Array.from({ length: n }, () => String.fromCharCode(97 + Math.random() * 26)).join('');
const root = fileURLToPath(new URL('../../', import.meta.url));
/** The database of the server that runs now; Tools\\dev.ps1 start -Play has one of its own. */
const city = () => { try { return readFileSync(root + '.runtime/city', 'utf8').trim(); } catch { return 'realm'; } };
/** Newcomers live far apart; on the development machine a test may put a character who is not playing somewhere else. */
export function place(name, x, z) { const password = /^REALM_OWNER_PASSWORD=(.*)$/m.exec(readFileSync(root + '.env', 'utf8'))[1].trim(); execFileSync(root + '.runtime/pgsql/bin/psql.exe', ['-h', '127.0.0.1', '-p', '5433', '-U', 'realm_owner', '-d', city(), '-v', 'ON_ERROR_STOP=1', '-v', 'who=' + name, '-v', 'x=' + x, '-v', 'z=' + z, '-q'], { env: { ...process.env, PGPASSWORD: password }, input: "UPDATE realm.characters SET last_x = :x, last_z = :z WHERE name = :'who';" }); }
/** Makes the player of a test character a city manager, on the development machine only. */
export function appoint(name) { const password = /^REALM_OWNER_PASSWORD=(.*)$/m.exec(readFileSync(root + '.env', 'utf8'))[1].trim(); execFileSync(root + '.runtime/pgsql/bin/psql.exe', ['-h', '127.0.0.1', '-p', '5433', '-U', 'realm_owner', '-d', city(), '-v', 'ON_ERROR_STOP=1', '-v', 'who=' + name, '-q'], { env: { ...process.env, PGPASSWORD: password }, input: "INSERT INTO realm.user_roles(user_id, role_code) SELECT user_id, 'moderator' FROM realm.characters WHERE name = :'who' ON CONFLICT DO NOTHING;" }); }
/** Money for a test character on the development machine, booked like the starting grant. */
export function fund(name, cents) { const password = /^REALM_OWNER_PASSWORD=(.*)$/m.exec(readFileSync(root + '.env', 'utf8'))[1].trim(); execFileSync(root + '.runtime/pgsql/bin/psql.exe', ['-h', '127.0.0.1', '-p', '5433', '-U', 'realm_owner', '-d', city(), '-v', 'ON_ERROR_STOP=1', '-v', 'who=' + name, '-v', 'amount=' + cents, '-q'], { env: { ...process.env, PGPASSWORD: password }, input: "SET search_path = realm; WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description) VALUES ('starting_grant', 'test', gen_random_uuid()::text, 'test') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, CASE a.code WHEN 'ISSUANCE' THEN -:amount::bigint ELSE :amount::bigint END, 0 FROM t, ledger_accounts a WHERE a.code = 'ISSUANCE' OR a.id = (SELECT w.ledger_account_id FROM wallets w JOIN characters c ON c.id = w.character_id WHERE c.name = :'who');" }); }
/** Runs a statement for a test character on the development machine; :'who' is the character's name. */
export function record(name, sql) { const password = /^REALM_OWNER_PASSWORD=(.*)$/m.exec(readFileSync(root + '.env', 'utf8'))[1].trim(); execFileSync(root + '.runtime/pgsql/bin/psql.exe', ['-h', '127.0.0.1', '-p', '5433', '-U', 'realm_owner', '-d', city(), '-v', 'ON_ERROR_STOP=1', '-v', 'who=' + name, '-q'], { env: { ...process.env, PGPASSWORD: password }, input: 'SET search_path = realm, public; ' + sql }); }
/** How Chrome draws: the graphics chip on Windows; elsewhere REALM_ANGLE names another way, such as swiftshader on a machine without one. */
export const gpu = [`--use-angle=${process.env.REALM_ANGLE ?? 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.REALM_ANGLE === 'swiftshader' ? ['--enable-unsafe-swiftshader', '--no-sandbox'] : [])];
/** light: the plainest picture, for a second player who is only there to be met. expected: browser errors that the scenario causes on purpose. */
export async function play(prefix, channel = 'chrome', screen = 'desktop', light = false, expected = null) {
const url = (process.env.REALM_URL ?? 'http://127.0.0.1:8090') + '/?stats', browser = await chromium.launch({ channel, headless: true, args: gpu });
const p = await (await browser.newContext({ locale: 'vi-VN', ...(screen === 'phone' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : screen === 'landscape' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : screen === 'tablet' ? { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } }) })).newPage(), problems = [], results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'ok  ' : 'FAIL', name, detail); }, shot = n => p.screenshot({ path: prefix + n + '.png' });
p.setDefaultTimeout(90000);
await p.addInitScript(() => { if (!localStorage.getItem('realm.whatsnew')) localStorage.setItem('realm.whatsnew', 'off'); }); // Only whatsnew.mjs wants to see it.
if (light) { if (screen !== 'phone') await p.setViewportSize({ width: 800, height: 600 }); await p.addInitScript(() => localStorage.setItem('realm.quality', 'low')); }
if (process.env.WIRE) { const t0 = Date.now(), say = (...a) => console.log('     ws', Date.now() - t0, ...a); p.on('websocket', w => { let n = 0; say('open'); w.on('framereceived', f => { if (n++ < 4) say('got', String(f.payload).slice(0, 60)); }); w.on('close', () => say('closed after', n)); w.on('socketerror', e => say('error', e)); }); p.on('response', r => { if (/tickets/.test(r.url())) say('ticket', r.status()); }); }
p.on('pageerror', e => { problems.push(e.message); if (process.env.STACK) console.log(e.stack); }); p.on('console', m => { if (m.type() === 'error' && !m.text().includes('409') && !expected?.test(m.text())) problems.push(m.text().slice(0, 300)); });
/** Steers with the W key along a path found on the room's own furniture list. */
async function rise() { await p.evaluate(() => { window.realm.input.walk = true; }); await p.keyboard.down('KeyW'); await p.waitForFunction(() => window.realm.emote !== 'sit', null, { timeout: 3000 }); await p.keyboard.up('KeyW'); await p.waitForTimeout(400); }
async function walk(x, z, near) {
  if (await p.evaluate(() => window.realm.emote === 'sit')) await rise();
  const path = await p.evaluate(([x, z]) => {
    const g = window.realm, r = g.room, me = g.player, box = { x0: Math.min(me.x, x) - 45, x1: Math.max(me.x, x) + 45, z0: Math.min(me.z, z) - 45, z1: Math.max(me.z, z) + 45 }, C = r ? 0.2 : 1; if (!r && Math.hypot(x - me.x, z - me.z) < 1.5) return [[x, z]];
    // Close to the player the game's own rule decides, because people may stand closer to furniture than the path keeps.
    const near = (a, b) => { if (Math.hypot(a - me.x, b - me.z) > 0.6) return false; const [u, v] = g.motion.collision.resolve(a, b); return Math.hypot(u - a, v - b) < 1e-6; };
    const free = !r ? (a, b) => { if (a < box.x0 || a > box.x1 || b < box.z0 || b > box.z1) return false; if (g.standing?.hits(a, b, 0.5)) return false; const [u, v] = g.outside.resolve(a, b, 0.7); if (u !== a || v !== b) return false; /* parked cars, too, but only where the way begins: asking for every metre takes minutes */ if (Math.hypot(a - me.x, b - me.z) > 9) return true; const [m, n] = g.streets.resolve(a, b); return m === a && n === b; } : (a, b) => near(a, b) || a > r.x0 + 0.32 && a < r.x1 - 0.32 && b > r.z0 + 0.32 && b < r.z1 - 0.32 && !r.solids.some(s => a > s[0] - 0.33 && a < s[2] + 0.33 && b > s[1] - 0.33 && b < s[3] + 0.33);
    const from = new Map([['0,0', null]]), queue = [[0, 0]]; let best = [0, 0], away = 1e9; const at = c => [me.x + c[0] * C, me.z + c[1] * C];
    for (let head = 0; head < queue.length; head++) { const c = queue[head], [a, b] = at(c), d = Math.hypot(a - x, b - z); if (d < away) { away = d; best = c; } if (d < C) break; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [c[0] + i, c[1] + j], k = n.join(); if (!from.has(k) && free(...at(n))) { from.set(k, c); queue.push(n); } } }
    const out = []; for (let c = best; c; c = from.get(c.join())) out.unshift(at(c));
    if (r) return out; // Outside, only the corners matter: go straight wherever the way is clear.
    const clear = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])); for (let k = 0; k <= n; k++) if (!free(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false; return true; }, way = [out[0]]; for (let k = 0; k < out.length - 1;) { let j = out.length - 1; while (j > k + 1 && !clear(out[k], out[j])) j = k + ((j - k) >> 1); way.push(out[j]); k = j; } way.push([x, z]); return way;
  }, [x, z]);
  await p.evaluate(() => { window.realm.input.walk = !!window.realm.room; }); await p.keyboard.down('KeyW');
  const ok = await p.evaluate(([path, near]) => new Promise(done => { let k = 0; window.way = path; const t0 = performance.now(), end = path.at(-1), timer = setInterval(() => { const g = window.realm, me = g.player; while (k < path.length - 1 && Math.hypot(path[k][0] - me.x, path[k][1] - me.z) < 0.3) k++; if (Math.hypot(end[0] - me.x, end[1] - me.z) < near) { clearInterval(timer); done(true); } if (performance.now() - t0 > (window.realm.room ? 20000 : 100000)) { clearInterval(timer); done(false); } g.view.yaw = Math.atan2(me.x - path[k][0], me.z - path[k][1]); }, 16); }), [path, near]);
  await p.keyboard.up('KeyW'); await p.waitForTimeout(350); return ok;
}
/** Answers the task that lies open the way a player finds out: by trying, keeping what was right. Returns the number of tries. */
async function solve() {
  await p.locator('.workcard').waitFor({ timeout: 5000 }); const { ordered, picks: need, options } = await p.evaluate(() => window.realm.task), tried = new Set(); let right = [], tries = 0;
  while (tries < 40) {
    const free = options.map((_, k) => k).filter(k => !right.includes(k)), fresh = free.filter(k => !tried.has(k)), next = [...fresh, ...free.filter(k => tried.has(k))].slice(0, need - right.length); tries++;
    await p.evaluate(() => { window.told = null; window.realm.on('answer', a => { window.told ??= a; }); }); for (const k of next) await p.locator('.picks button').nth(k).click();
    const told = await (await p.waitForFunction(() => window.told, null, { timeout: 5000 })).jsonValue(); if (told.done) return tries;
    if (ordered) { if (told.right.length > right.length) tried.clear(); else tried.add(next[0]); } else for (const k of next) tried.add(k); right = told.right; await p.waitForTimeout(80);
  }
  throw Error('no answer found');
}
async function join(guided = false) {
  const user = 'play' + letters(9); await p.goto(url); await p.getByRole('tab', { name: 'Đăng ký' }).click(); await p.getByLabel('Tên đăng nhập').fill(user); await p.getByLabel('Email').fill(user + '@test.local'); await p.locator('.sign [name=password]').fill('e2e-Password-1'); await p.locator('.sign [name=repeat]').fill('e2e-Password-1'); for (const box of await p.locator('.sign-consent input').all()) await box.check(); await p.locator('.sign form .primary').click();
  await p.getByRole('button', { name: 'Tạo nhân vật' }).click({ timeout: 90000 }); await p.locator('.creator .cc-card').first().waitFor({ timeout: 90000 }); const name = 'Hoa ' + letters(9); await p.getByRole('button', { name: 'Hoàn tất' }).click(); await p.getByLabel('Tên nhân vật').fill(name); await p.getByRole('button', { name: 'Bắt đầu cuộc sống' }).click(); await p.locator('.av-btn').waitFor({ timeout: 90000 }); await p.locator('.arrival h2').waitFor({ timeout: 20000 }); await shot('arrival'); await p.getByRole('button', { name: 'Bắt đầu', exact: true }).click(); await p.locator('.quest, .quest-pin').first().waitFor({ timeout: 25000 });
  // Only the tutorial's own scenario follows the guide; the others send her home, which brings up the short list of keys.
  if (!guided) { const more = p.getByRole('button', { name: 'Mở rộng nhiệm vụ' }); if (await more.count()) await more.click(); await p.getByRole('button', { name: 'Bỏ qua' }).click(); await p.getByRole('button', { name: 'Bỏ hết' }).click(); const known = p.getByRole('button', { name: 'Đã hiểu' }); await p.waitForTimeout(600); if (await known.count()) await known.click(); } await p.evaluate(() => { window.realm.hour = 10; }); return name;
}
async function leave() { await p.locator('.drawer.away').waitFor({ state: 'detached' }); await p.keyboard.press('KeyP'); await p.locator('.app', { hasText: 'Cài đặt' }).click(); await p.getByRole('button', { name: /chọn nhân vật/ }).click(); await p.locator('.people button').waitFor({ timeout: 8000 }); }
async function enter() { await p.locator('.people button').first().click(); await p.locator('.av-btn').waitFor({ timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.banner')); await p.evaluate(() => { window.realm.hour = 10; }); }
/** Leaves the city and comes back on the pavement some metres from the nearest place of a kind. */
async function moveNear(name, kind) {
  const [x, z] = await p.evaluate(kind => { const g = window.realm, l = g.map.lots.filter(l => l.kind === kind && l.building).sort((a, b) => Math.hypot(a.bounds.x0 - g.player.x, a.bounds.z0 - g.player.z) - Math.hypot(b.bounds.x0 - g.player.x, b.bounds.z0 - g.player.z))[0]; return [l.bounds.x0 - 12, l.building.facing > 0 ? l.bounds.z1 + 2 : l.bounds.z0 - 2]; }, kind);
  await leave(); place(name, x, z); await enter(); await p.waitForTimeout(800);
}
/** To the nearest place of a kind (shop, cafe) and inside. Returns the spot in front of its door. */
async function visit(kind) {
  const [x, z, name] = await p.evaluate(kind => { const g = window.realm, l = g.map.lots.filter(l => l.kind === kind && l.building).sort((a, b) => Math.hypot(a.bounds.x0 - g.player.x, a.bounds.z0 - g.player.z) - Math.hypot(b.bounds.x0 - g.player.x, b.bounds.z0 - g.player.z))[0], b = l.building, f = b.footprint; return [(f.x0 + f.x1) / 2, b.facing > 0 ? f.z1 + 2 : f.z0 - 2, l.name]; }, kind), door = [x, z];
  await p.keyboard.down('Shift'); const there = await walk(...door, 0.8); await p.keyboard.up('Shift'); check('walks to ' + name, there); await p.locator('.prompt', { hasText: 'Vào ' + name }).waitFor({ timeout: 3000 }); await shot('door'); await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.realm.room); await p.waitForTimeout(1500); return door;
}
/** alone: the scenario signs up and makes its person itself. */
async function run(scenario, near, guided = false, alone = false) {
  try { const name = alone ? '' : await join(guided); if (near) await moveNear(name, near); await scenario(name); } catch (e) { check('scenario finished', false, e.message.slice(0, 500)); await shot('error').catch(() => {}); }
  check('no browser errors', !problems.length, [...new Set(problems)].slice(0, 5).join(' | ')); await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
}
return { p, check, shot, solve, walk, rise, visit, join, leave, enter, run };
}
